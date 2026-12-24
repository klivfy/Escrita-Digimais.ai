import { AI_WRITING_LIMITS, FRAGMENT_FIELDS, FRAGMENT_LABELS, WRITING_EXAMPLE, WRITING_INSTRUCTIONS } from '../config/ai-writing';
import type { FragmentRole } from '../config/ai-writing';
import { checkFragment, FRAGMENT_PROBLEM_LABELS } from '../domain/ai-fragments';
import { isOtherPartyAction, isPlannedAction } from '../domain/classify';
import { generate } from '../domain/engine';
import type { GenerationInput, GenerationResult, LanguageProfile, TicketContext } from '../domain/types';
import { buildRedactedRequest } from './provider';

/**
 * Encaixe da IA na geração de texto. O modelo recebe trechos curtos já mascarados e devolve uma frase para cada um.
 * Cada frase passa pela trava (`checkFragment`); a recusada fica com a redação do motor. Quem monta a mensagem inteira
 * é sempre o motor, com as mesmas regras, alertas e bloqueios de sempre, e o resultado é só uma sugestão para comparar.
 * Sem a política `aiWriting` não há modelo ligado (`infrastructure/edge-ai.ts`) e a tela não muda.
 */

export interface WritingRequest {
  instructions: string;
  example: { input: Record<string, string>; output: Record<string, string> };
  items: Record<string, string>;
}

/** Pronto para uso, falta o navegador baixar o modelo, ou não funciona neste computador. */
export type ModelStatus = 'ready' | 'needs-download' | 'unavailable';

/** Contrato único para qualquer ligação futura (IA do navegador, servidor da empresa). Devolve o texto cru do modelo. */
export interface WritingModel {
  readonly id: string;
  /** Nome mostrado ao analista. */
  readonly label: string;
  status(): Promise<ModelStatus>;
  /** Pede ao navegador que baixe o modelo. Só por clique do analista. */
  prepare(onProgress: (percent: number) => void, signal: AbortSignal): Promise<void>;
  write(request: WritingRequest, signal: AbortSignal): Promise<string>;
}

export interface Fragment {
  key: string;
  role: FragmentRole;
  text: string;
  /** Devolve o contexto com este trecho trocado. */
  apply: (context: TicketContext, text: string) => TicketContext;
}

const PLANNED_PREFIX = /^\[?\s*(?:planejad[oa]s?|previst[oa]s?|pr[óo]ximo passo|a fazer|agendad[oa]s?)\s*\]?\s*[:.-]?\s*/iu;
const eligible = (text: string): boolean => text.trim().length > 0 && text.length <= AI_WRITING_LIMITS.maxFragmentChars && !text.includes('\n');

/** Trechos do contexto que o modelo pode reescrever. Ação de terceiro fica como o analista escreveu. */
export function collectFragments(context: TicketContext): Fragment[] {
  const out: Fragment[] = [];
  for (const [field, role] of FRAGMENT_FIELDS) {
    const text = context[field];
    if (text && eligible(text)) out.push({ key: FRAGMENT_LABELS[role], role, text, apply: (c, t) => ({ ...c, [field]: t }) });
  }
  const seen = { done: 0, planned: 0 };
  (context.actions ?? []).forEach((action, index) => {
    if (!eligible(action) || isOtherPartyAction(action)) return;
    const role = isPlannedAction(action) ? 'planned' : 'done';
    const text = role === 'planned' ? action.replace(PLANNED_PREFIX, '').trim() : action;
    if (!text) return;
    seen[role] += 1;
    out.push({
      key: `${FRAGMENT_LABELS[role]} ${seen[role]}`,
      role,
      text,
      // O prefixo mantém o plano como plano, qualquer que seja a frase aceita.
      apply: (c, t) => ({ ...c, actions: (c.actions ?? []).map((a, i) => (i === index ? (role === 'planned' ? `Planejado: ${t}` : t) : a)) }),
    });
  });
  return out.slice(0, AI_WRITING_LIMITS.maxFragments);
}

/** Lê a resposta do modelo. Só vale um objeto JSON; chave desconhecida ou valor que não é texto é ignorado. */
export function parseWritingResponse(raw: string, keys: readonly string[]): Map<string, string> {
  const out = new Map<string, string>();
  if (raw.length > AI_WRITING_LIMITS.maxResponseChars) return out;
  const body = raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1);
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return out;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return out;
  for (const key of keys) {
    const value: unknown = Object.hasOwn(parsed, key) ? (parsed as Record<string, unknown>)[key] : undefined;
    if (typeof value === 'string') out.set(key, value.replace(/[\u2010\u2011]/g, '-').replace(/[\u00a0\u202f]/g, ' ').trim());
  }
  return out;
}

export interface FragmentOutcome {
  key: string;
  source: string;
  proposal?: string;
  accepted: boolean;
  /** Por que ficou a redação do motor. */
  reason?: string;
}

export interface WritingSuggestion {
  modelId: string;
  modelLabel: string;
  /** Mensagem montada pelo motor com as frases aceitas. */
  result: GenerationResult;
  fragments: FragmentOutcome[];
}

export type WritingOutcome = { ok: true; suggestion: WritingSuggestion } | { ok: false; message: string };

export interface WritingOptions {
  model: WritingModel;
  input: GenerationInput;
  profile: LanguageProfile;
  /** Texto do motor que está na prévia: a sugestão só interessa se for diferente dele. */
  current: GenerationResult;
  now?: Date;
  signal?: AbortSignal;
  timeoutMs?: number;
}

const fail = (message: string): WritingOutcome => ({ ok: false, message });
const KEPT = 'O texto da prévia continua o mesmo.';

/** Pede as frases com prazo. O prazo vale mesmo que o modelo ignore o sinal de cancelamento. */
async function ask(model: WritingModel, request: WritingRequest, timeoutMs: number, outer?: AbortSignal): Promise<string> {
  const controller = new AbortController();
  const cancel = (): void => controller.abort();
  outer?.addEventListener('abort', cancel, { once: true });
  if (outer?.aborted) cancel();
  const timer = setTimeout(cancel, timeoutMs);
  try {
    const stopped = new Promise<never>((_resolve, reject) => {
      const stop = (): void => reject(new Error('interrompido'));
      if (controller.signal.aborted) stop();
      else controller.signal.addEventListener('abort', stop, { once: true });
    });
    return await Promise.race([stopped, model.write(request, controller.signal)]);
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener('abort', cancel);
  }
}

export async function suggestWriting({ model, input, profile, current, now, signal, timeoutMs = AI_WRITING_LIMITS.timeoutMs }: WritingOptions): Promise<WritingOutcome> {
  if (current.blocked) return fail('A geração está bloqueada; a IA não é consultada.');
  let context: TicketContext;
  try {
    context = buildRedactedRequest(input, profile).context;
  } catch {
    return fail(`Há dado sensível no contexto; a IA não é consultada. ${KEPT}`);
  }
  const fragments = collectFragments(context);
  if (fragments.length === 0) return fail('Não há trechos para a IA redigir neste tipo de texto.');

  let answers: Map<string, string>;
  try {
    const raw = await ask(
      model,
      { instructions: WRITING_INSTRUCTIONS, example: WRITING_EXAMPLE, items: Object.fromEntries(fragments.map((f) => [f.key, f.text])) },
      timeoutMs,
      signal,
    );
    answers = parseWritingResponse(raw, fragments.map((f) => f.key));
  } catch {
    return fail(`A IA não respondeu. ${KEPT}`);
  }

  let next = context;
  const outcomes = fragments.map((f): FragmentOutcome => {
    const proposal = answers.get(f.key);
    if (proposal === undefined) return { key: f.key, source: f.text, accepted: false, reason: 'a IA não devolveu este trecho' };
    const problems = checkFragment(f.text, proposal, f.role);
    if (problems.length > 0) {
      const reason = `a frase da IA ${[...new Set(problems.map((p) => FRAGMENT_PROBLEM_LABELS[p.kind]))].join('; ')}`;
      return { key: f.key, source: f.text, proposal, accepted: false, reason };
    }
    next = f.apply(next, proposal);
    return { key: f.key, source: f.text, proposal, accepted: true };
  });
  if (!outcomes.some((o) => o.accepted)) return fail(`Nenhuma frase da IA passou na conferência. ${KEPT}`);

  const result = generate({ ...input, context: next }, profile, { now });
  if (result.blocked) return fail(`A sugestão da IA foi barrada pelas regras da extensão. ${KEPT}`);
  const known = new Set(current.warnings.map((w) => w.code));
  if (result.warnings.some((w) => w.severity !== 'info' && !known.has(w.code))) return fail(`A sugestão da IA criaria um alerta novo e foi descartada. ${KEPT}`);
  if (result.text === current.text) return fail(`A IA não propôs nada diferente. ${KEPT}`);
  return { ok: true, suggestion: { modelId: model.id, modelLabel: model.label, result, fragments: outcomes } };
}
