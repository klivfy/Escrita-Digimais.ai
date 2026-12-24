/**
 * Trava da redação por trecho: compara a anotação de um fato com a frase proposta pelo modelo de escrita.
 * Soma às conferências de `checkFacts` o que só dá para exigir num trecho curto: nenhuma palavra de conteúdo nova ou
 * perdida, a mesma alternativa ("ou"), o mesmo autor da ação e o mesmo tempo (feito, por fazer). Na dúvida, recusa: o
 * trecho recusado sai com a redação do motor. Pura; não chama modelo nem altera texto.
 */
import { AI_WRITING_LIMITS, NEUTRAL_WORDS, NON_ACTION_WE, NOTE_ABBREVIATIONS, SYNONYM_GROUPS } from '../config/ai-writing';
import type { FragmentRole } from '../config/ai-writing';
import { checkFacts } from './ai-guard';
import type { FactProblemKind } from './ai-guard';
import { isOtherPartyAction, isPlannedAction } from './classify';
import { stripAccents } from './text-utils';

export type FragmentProblemKind = FactProblemKind | 'formato' | 'palavra_nova' | 'palavra_perdida' | 'alternativa' | 'autoria' | 'tempo';

export interface FragmentProblem {
  kind: FragmentProblemKind;
  detail: string;
}

/** Motivo de cada recusa, na linguagem de quem lê a tela. */
export const FRAGMENT_PROBLEM_LABELS: Record<FragmentProblemKind, string> = {
  fato_novo: 'trouxe número, nome ou sigla que não estava na anotação',
  fato_removido: 'perdeu número, nome ou sigla da anotação',
  compromisso: 'mudou um compromisso',
  aprovacao: 'afirmou uma aprovação',
  solucao_afirmada: 'afirmou que o caso foi resolvido',
  negacao: 'mudou uma negação',
  perguntas: 'trocou afirmação por pergunta',
  formato: 'veio fora do formato esperado',
  palavra_nova: 'acrescentou informação',
  palavra_perdida: 'deixou informação de fora',
  alternativa: 'tirou uma das alternativas',
  autoria: 'mudou quem fez a ação',
  tempo: 'trocou o que já foi feito pelo que falta fazer',
};

const plain = (s: string): string => stripAccents(s.toLocaleLowerCase('pt-BR'));
const wordsOf = (s: string): string[] => plain(s).match(/[\p{L}\p{N}]+/gu) ?? [];

/** Abre as abreviações usuais de anotação ("n abre" vira "não abre") para a comparação não acusar mudança. */
export function expandNote(text: string): string {
  return text.replace(/(?<![\p{L}\p{N}_/.-])\p{Ll}{1,3}(?![\p{L}\p{N}_/.-])/gu, (w) => (Object.hasOwn(NOTE_ABBREVIATIONS, w) ? (NOTE_ABBREVIATIONS[w] ?? w) : w));
}

const MIN_CONTENT = 4;
const isContent = (w: string): boolean => w.length >= MIN_CONTENT && !NEUTRAL_WORDS.has(w) && !/\d/.test(w);

function commonPrefix(a: string, b: string): number {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  return i;
}

/** Mesma palavra em outra flexão: começo comum longo, com ou sem o "re" de repetição. */
function sameWord(a: string, b: string): boolean {
  const near = (x: string, y: string): boolean => commonPrefix(x, y) >= Math.max(MIN_CONTENT, Math.min(x.length, y.length) - 3);
  const bare = (w: string): string => (w.startsWith('re') && w.length > 6 ? w.slice(2) : w);
  return near(a, b) || near(bare(a), bare(b));
}

function covered(word: string, others: readonly string[]): boolean {
  if (others.some((o) => o === word || sameWord(word, o))) return true;
  return SYNONYM_GROUPS.some((g) => g.some((s) => word.startsWith(s)) && others.some((o) => g.some((s) => o.startsWith(s))));
}

/** Verbo em "nós" ou "eu" que afirma ação da equipe. */
const FIRST_PERSON = /^\p{L}{2,}(?:amos|emos|imos|ei)$/u;
const firstPersonActions = (words: readonly string[]): number => words.filter((w) => FIRST_PERSON.test(w) && !NON_ACTION_WE.has(w)).length;
const PAST_START = /(?:amos|emos|imos|ei|ou|eu|iu|aram|eram|iram)$/u;
const INFINITIVE = /^\p{L}{2,}(?:ar|er|ir)$/u;
const alternatives = (s: string): number => (plain(s).match(/(?<!\p{L})ou(?!\p{L})/gu) ?? []).length;

export function checkFragment(source: string, rewritten: string, role: FragmentRole): FragmentProblem[] {
  const text = rewritten.trim();
  const limit = Math.max(AI_WRITING_LIMITS.minGrowthChars, source.length * AI_WRITING_LIMITS.maxGrowth);
  if (!text || /[\n\r{}<>*#`|]|\p{Cf}/u.test(text) || text.length > limit) return [{ kind: 'formato', detail: 'vazio, longo demais ou com marcação' }];

  const note = expandNote(source);
  const from = wordsOf(note);
  const to = wordsOf(text);
  const fromPlain = ` ${from.join(' ')} `;
  const toPlain = ` ${to.join(' ')} `;
  // Só mudou a caixa ("vpn" para "VPN"): o fato é o mesmo.
  const has = (haystack: string, fact: string): boolean => haystack.includes(` ${wordsOf(fact).join(' ')} `);
  const problems: FragmentProblem[] = checkFacts(note, text).filter(
    (p) => !(p.kind === 'fato_novo' && has(fromPlain, p.detail)) && !(p.kind === 'fato_removido' && has(toPlain, p.detail)),
  );

  for (const w of new Set(to.filter(isContent))) if (!covered(w, from)) problems.push({ kind: 'palavra_nova', detail: w });
  // "instalei de novo" pode virar "reinstalamos": o "re" guarda a repetição.
  const repeats = to.some((w) => w.startsWith('re') && w.length > 6 && from.some((o) => sameWord(w.slice(2), o)));
  for (const w of new Set(from.filter((x) => isContent(x) && !(repeats && x === 'novo')))) if (!covered(w, to)) problems.push({ kind: 'palavra_perdida', detail: w });
  if (alternatives(note) !== alternatives(text)) problems.push({ kind: 'alternativa', detail: 'alternativas diferentes' });

  const first = to[0] ?? '';
  if (role === 'done') {
    if (isOtherPartyAction(text)) problems.push({ kind: 'autoria', detail: 'ação passou a ser de outra parte' });
    if (isPlannedAction(text) || INFINITIVE.test(first)) problems.push({ kind: 'tempo', detail: 'ação feita virou plano' });
  } else {
    if (firstPersonActions(to) > firstPersonActions(from)) problems.push({ kind: 'autoria', detail: 'ação passou a ser da equipe' });
    if (role === 'planned' && PAST_START.test(first) && !PAST_START.test(from[0] ?? '')) problems.push({ kind: 'tempo', detail: 'plano virou ação feita' });
  }
  return problems;
}
