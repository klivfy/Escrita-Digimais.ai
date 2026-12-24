import { DRAFT_CLASSES, DRAFT_RULES } from '../config/draft-rules';
import type { DraftClass } from '../config/draft-rules';
import { stripAccents } from './text-utils';

/** Palavras do trecho em minúsculas e sem acento; todo número vira "0", para o modelo não decorar valores. */
export function draftTokens(text: string): string[] {
  return (stripAccents(text.toLocaleLowerCase('pt-BR')).replace(/\d+/g, '0').match(/[a-z]+|0/g) ?? []).filter((w) => w.length <= 24);
}

/**
 * Sinais de um trecho. Além das palavras, usa as terminações (o final do verbo diz se algo foi feito, constatado ou
 * pedido, mesmo quando a palavra nunca apareceu no treino), a posição na anotação e as regras de `DRAFT_RULES`.
 */
export function draftFeatures(text: string, index: number, count: number): string[] {
  const words = draftTokens(text);
  const out = new Set<string>(['base']);
  if (index === 0) out.add('primeiro');
  else if (index === count - 1) out.add('ultimo');
  for (const w of words) {
    out.add(`p:${w}`);
    if (w.length > 4) out.add(`t:${w.slice(-3)}`);
  }
  const first = words[0] ?? '';
  out.add(`i:${first}`);
  out.add(`i2:${first.slice(-2)}`);
  out.add(`i3:${first.slice(-3)}`);
  out.add(`f3:${(words[words.length - 1] ?? '').slice(-3)}`);
  if (words.length <= 2) out.add('curto');
  else if (words.length >= 6) out.add('longo');
  DRAFT_RULES.forEach((rule) => { if (rule.pattern.test(text)) out.add(`r:${rule.id}`); });
  return [...out];
}

export interface DraftModel {
  version: 2;
  classes: DraftClass[];
  /** Peso de cada sinal em cada classe, na ordem de `classes`. */
  weights: Record<string, number[]>;
}

/** Trechos soltos por classe. */
export type DraftCorpus = Record<DraftClass, string[]>;

export interface LabeledSegment {
  text: string;
  cls: DraftClass;
}

const NOTE_CODES: Record<string, DraftClass> = {
  s: 'summary', a: 'action', r: 'result', p: 'pending', e: 'expected', q: 'question',
};

/** Lê o arquivo de anotações rotuladas: uma por linha, trechos separados por " | ", cada um com a letra da classe. */
export function parseLabeledNotes(raw: string): LabeledSegment[][] {
  return raw.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((line) =>
    line.split(' | ').map((part) => {
      const cls = NOTE_CODES[part.slice(0, 1)];
      const text = part.slice(2).trim();
      if (!cls || part[1] !== ' ' || !text) throw new Error(`Trecho sem classe válida: "${part}"`);
      return { text, cls };
    }),
  );
}

const EPOCHS = 60;
const LEARNING_RATE = 0.3;
/** Regularização: segura os pesos para o modelo não decorar o corpus. Escolhida por validação cruzada. */
const L2 = 2;
const MIN_SAMPLES = 2;
/** Um trecho solto não tem posição; entra como meio de anotação e, com peso menor, como primeiro trecho. */
const LOOSE_FIRST_WEIGHT = 0.3;

const round = (n: number): number => Math.round(n * 1000) / 1000;
const zeros = (): number[] => DRAFT_CLASSES.map(() => 0);

interface Sample {
  features: string[];
  target: number;
  weight: number;
}

/** Soma os pesos dos sinais presentes: uma pontuação por classe. */
export function draftScores(weights: Record<string, number[]>, features: readonly string[]): number[] {
  const scores = zeros();
  for (const f of features) {
    const row = Object.hasOwn(weights, f) ? weights[f] : undefined;
    row?.forEach((v, c) => { scores[c] = (scores[c] ?? 0) + v; });
  }
  return scores;
}

export function softmax(scores: readonly number[]): number[] {
  const max = Math.max(...scores);
  const exp = scores.map((s) => Math.exp(s - max));
  const total = exp.reduce((a, b) => a + b, 0);
  return exp.map((v) => v / total);
}

/**
 * Regressão logística multinomial (gradiente completo com passo adaptativo). Determinística: mesma entrada, mesmo
 * arquivo. Sinais que aparecem em um só exemplo são descartados.
 */
export function trainDraftModel(corpus: DraftCorpus, notes: readonly LabeledSegment[][]): DraftModel {
  const samples: Sample[] = [];
  const add = (text: string, cls: DraftClass, index: number, count: number, weight: number): void => {
    samples.push({ features: draftFeatures(text, index, count), target: DRAFT_CLASSES.indexOf(cls), weight });
  };
  for (const note of notes) note.forEach((s, i) => add(s.text, s.cls, i, note.length, 1));
  for (const cls of DRAFT_CLASSES) {
    for (const text of corpus[cls]) {
      add(text, cls, 1, 3, 1);
      add(text, cls, 0, 3, LOOSE_FIRST_WEIGHT);
    }
  }
  const freq = new Map<string, number>();
  for (const s of samples) for (const f of s.features) freq.set(f, (freq.get(f) ?? 0) + 1);
  const kept = [...freq.keys()].filter((f) => (freq.get(f) ?? 0) >= MIN_SAMPLES).sort();
  const ids = new Map(kept.map((f, i) => [f, i]));
  const rows = samples.map((s) => s.features.map((f) => ids.get(f)).filter((i) => i !== undefined));
  const weights = kept.map(zeros);
  const squares = kept.map(zeros);

  for (let epoch = 0; epoch < EPOCHS; epoch += 1) {
    const gradient = kept.map(zeros);
    samples.forEach((s, si) => {
      const row = rows[si] ?? [];
      const scores = zeros();
      for (const f of row) weights[f]?.forEach((v, c) => { scores[c] = (scores[c] ?? 0) + v; });
      const error = softmax(scores).map((p, c) => s.weight * (p - (c === s.target ? 1 : 0)));
      for (const f of row) {
        const g = gradient[f];
        if (g) error.forEach((e, c) => { g[c] = (g[c] ?? 0) + e; });
      }
    });
    weights.forEach((w, f) => {
      const sq = squares[f] ?? [];
      w.forEach((v, c) => {
        const g = (gradient[f]?.[c] ?? 0) + L2 * v;
        sq[c] = (sq[c] ?? 0) + g * g;
        if (g !== 0) w[c] = v - (LEARNING_RATE * g) / Math.sqrt(sq[c] ?? 1);
      });
    });
  }
  return {
    version: 2,
    classes: [...DRAFT_CLASSES],
    weights: Object.fromEntries(kept.map((f, i) => [f, (weights[i] ?? []).map(round)])),
  };
}
