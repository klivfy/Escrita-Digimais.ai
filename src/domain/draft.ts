import { DRAFT_CLASSES, DRAFT_RULES, INTERROGATIVE_START, MAX_DRAFT_SEGMENTS, MIN_SEGMENT_CHARS, REASONS } from '../config/draft-rules';
import type { DraftClass } from '../config/draft-rules';
import model from '../config/draft-model.json';
import { isPlannedAction } from './classify';
import { draftFeatures, draftScores, softmax } from './draft-train';
import type { DraftModel } from './draft-train';
import { normalizeText, toItems } from './normalize';
import { capitalizeFirst, ensureTerminalPunctuation, stripTerminalPunctuation } from './text-utils';

/**
 * Rascunho livre: separa uma anotação bruta em trechos e sugere em qual campo cada um entra.
 * É apenas uma sugestão: nada preenche o formulário sem o analista conferir a divisão. Nenhum texto é guardado.
 * Pergunta e plano são decididos por regra. O resto sai de um classificador pequeno embarcado no pacote, que pesa
 * palavras, terminações, posição e regras. Sem rede, sem aleatoriedade.
 */

const MODEL = model as DraftModel;

export interface DraftSegment {
  text: string;
  predicted: DraftClass;
  /** Ação ainda por fazer (vira "Planejado:" no campo de ações). */
  planned: boolean;
  /** De 0 a 1: quanto o classificador concentra na classe sugerida. Serve para marcar o que revisar. */
  confidence: number;
  reason: string;
}

export type DraftBias = Partial<Record<DraftClass, number>>;

/** As correções do analista valem até 2 pontos; nesta escala desempatam sem vencer um trecho claro. */
const BIAS_SCALE = 0.5;

const SENTENCE_BOUNDARY = /(?<=[.!?;])\s+/u;

/** Divide a anotação em trechos curtos: um por linha e por frase, sem marcadores de lista. */
export function segmentDraft(raw: string): string[] {
  const out: string[] = [];
  for (const line of toItems(normalizeText(raw))) {
    for (const part of line.split(SENTENCE_BOUNDARY)) {
      const text = part.trim().replace(/[.;,]+$/u, '').trim();
      if (text.length >= MIN_SEGMENT_CHARS && /\p{L}/u.test(text)) out.push(text);
      if (out.length >= MAX_DRAFT_SEGMENTS) return out;
    }
  }
  return out;
}

/** Futuro na primeira pessoa, comum em anotação ('vou validar amanhã'); o motor não o trata como planejado. */
const FIRST_PERSON_FUTURE = /\b(?:vou|irei|farei|vamos|iremos|faremos)\b/iu;

function isQuestion(text: string): boolean {
  return /\?\s*["”')\]]?$/u.test(text) || INTERROGATIVE_START.test(text);
}

const argmax = (xs: readonly number[]): number => xs.reduce((best, v, i) => (v > (xs[best] ?? -Infinity) ? i : best), 0);

/** Substantivo comum em anotação que termina como infinitivo ("celular configurado" não é plano). */
const NOT_INFINITIVE = /^(?:celular|scanner|driver|toner|cooler|server|user|router|container|printer|webinar|exemplar|qualquer|lugar|par|ar)\b/iu;
const INFINITIVE_START = /^\p{L}+(?:ar|er|ir)\b/iu;
const DONE_START = /^(?:j[áa]\s+)?\p{L}+(?:ei|i|ou|amos|emos|imos|ad[oa]s?|id[oa]s?)(?=\s|$)/iu;
const TOMORROW = /(?:^|\s)(?:amanh[ãa]|semana que vem|mais tarde)(?=[\s,.;]|$)/iu;

/** Ação sugerida que ainda não aconteceu: "trocar o cabo", "troco amanhã". Nunca pode sair como feita. */
function isActionToDo(text: string): boolean {
  if (DONE_START.test(text)) return false;
  return (INFINITIVE_START.test(text) && !NOT_INFINITIVE.test(text)) || TOMORROW.test(text);
}

function classifyOne(text: string, index: number, count: number, bias: DraftBias): DraftSegment {
  if (isQuestion(text)) return { text, predicted: 'question', planned: false, confidence: 0.95, reason: REASONS.question };
  if (isPlannedAction(text) || FIRST_PERSON_FUTURE.test(text)) return { text, predicted: 'action', planned: true, confidence: 0.9, reason: REASONS.planned };

  const base = draftScores(MODEL.weights, draftFeatures(text, index, count));
  const scores = base.map((v, c) => v + BIAS_SCALE * (bias[DRAFT_CLASSES[c] ?? 'summary'] ?? 0));
  const best = argmax(scores);
  const predicted = DRAFT_CLASSES[best] ?? 'summary';
  const confidence = Math.round((softmax(scores)[best] ?? 0) * 100) / 100;
  const planned = predicted === 'action' && isActionToDo(text);

  let reason: string = REASONS.model;
  if (argmax(base) !== best) reason = REASONS.learned;
  else if (planned) reason = REASONS.planned;
  else if (DRAFT_RULES.some((r) => r.cls === predicted && r.pattern.test(text))) reason = REASONS.rule;
  else if (index === 0 && predicted === 'summary') reason = REASONS.first;
  return { text, predicted, planned, confidence, reason };
}

export function classifyDraft(raw: string, bias: DraftBias = {}): DraftSegment[] {
  return segmentDraft(raw).map((text, i, all) => classifyOne(text, i, all.length, bias));
}

/** Abaixo disso o trecho é marcado para o analista revisar com atenção. */
export const LOW_CONFIDENCE = 0.6;

export type DraftTarget = DraftClass | 'notes' | 'ignore';

export interface DraftAssignment {
  text: string;
  target: DraftTarget;
  planned: boolean;
}

export interface DraftFields {
  summary?: string;
  actions?: string;
  observedResult?: string;
  pendingItem?: string;
  expectedAction?: string;
  questions?: string;
  notes?: string;
}

const PLANNED_PREFIX = /^\[?\s*(?:planejad[oa]s?|previst[oa]s?|pr[óo]ximo passo|a fazer|agendad[oa]s?)\s*\]?\s*[:.-]?\s*/iu;

const sentenceJoin = (parts: string[]): string =>
  parts.map((p) => ensureTerminalPunctuation(capitalizeFirst(p))).join(' ');

/** Monta o texto de cada campo a partir da conferência do analista. Não altera o conteúdo dos trechos. */
export function assembleDraft(items: readonly DraftAssignment[]): DraftFields {
  const by = (t: DraftTarget): DraftAssignment[] => items.filter((i) => i.target === t);
  const out: DraftFields = {};
  const summary = by('summary').map((i) => i.text);
  if (summary.length) out.summary = sentenceJoin(summary);
  const actions = by('action').map((i) =>
    i.planned ? `Planejado: ${stripTerminalPunctuation(i.text.replace(PLANNED_PREFIX, ''))}` : stripTerminalPunctuation(i.text),
  );
  if (actions.length) out.actions = actions.join('\n');
  const result = by('result').map((i) => i.text);
  if (result.length) out.observedResult = sentenceJoin(result);
  const pending = by('pending').map((i) => i.text);
  if (pending.length) out.pendingItem = sentenceJoin(pending);
  const expected = by('expected').map((i) => i.text);
  if (expected.length) out.expectedAction = sentenceJoin(expected);
  const questions = by('question').map((i) => stripTerminalPunctuation(i.text));
  if (questions.length) out.questions = questions.join('\n');
  const notes = by('notes').map((i) => i.text);
  if (notes.length) out.notes = sentenceJoin(notes);
  return out;
}
