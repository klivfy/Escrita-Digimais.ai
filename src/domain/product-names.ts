import { PRODUCT_NAMES } from '../config/product-names';
import type { ClassifiedContext } from './classify';
import type { VoiceChange, VoiceResult } from './voice';

const NAMES = Object.keys(PRODUCT_NAMES).sort((a, b) => b.length - a.length).join('|');
/** Palavra solta: arquivo, endereço, host e caminho ("outlook.exe", "vpn-01", "C:\\vpn") não são tocados. */
const NAME = new RegExp(`(?<![\\p{L}\\p{N}_@#\\\\/.:-])(?:${NAMES})(?![\\p{L}\\p{N}_@\\\\/-]|[.:][\\p{L}\\p{N}\\\\/])`, 'giu');
/** Trecho entre aspas é citação (mensagem de erro, nome de tela) e fica como está. */
const QUOTED = /("[^"]*"|“[^”]*”)/u;

/** Acerta a grafia de nomes conhecidos escritos em minúsculas ("outlook" para "Outlook") e lista cada troca. */
export function fixProductNames(text: string): VoiceResult {
  const changes: VoiceChange[] = [];
  const out = text.split(QUOTED).map((part, i) => (i % 2 === 1 ? part : part.replace(NAME, (name) => {
    const right = PRODUCT_NAMES[name.toLowerCase()];
    // Tudo em maiúsculas é escolha de quem escreveu; só minúsculas ou inicial maiúscula são acertadas.
    if (!right || name === right || name.slice(1) !== name.slice(1).toLowerCase()) return name;
    changes.push({ from: name, to: right });
    return right;
  })));
  return { text: out.join(''), changes };
}

const TEXT_FIELDS = ['summary', 'observedResult', 'pendingItem', 'expectedAction', 'notes', 'approvalObject', 'approvalEffect', 'escalationReason', 'freeIntent'] as const;
const LIST_FIELDS = ['actionsDone', 'actionsPlanned', 'actionsOthers', 'questions'] as const;

/** Aplica a grafia a todos os campos de texto do contexto e devolve as trocas. */
export function applyProductNames(c: ClassifiedContext): VoiceChange[] {
  const changes: VoiceChange[] = [];
  const fix = (text: string): string => {
    const r = fixProductNames(text);
    changes.push(...r.changes);
    return r.text;
  };
  for (const key of TEXT_FIELDS) {
    const value = c[key];
    if (value) c[key] = fix(value);
  }
  for (const key of LIST_FIELDS) c[key] = c[key].map(fix);
  return changes;
}
