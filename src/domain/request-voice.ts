import { NOUNS } from '../config/voice-lists';
import { NO_ARTICLE_NOUNS, REQUEST_VERBS, RESPONSIBLE_PARTIES } from '../config/request-lists';
import { stripAccents, stripTerminalPunctuation } from './text-utils';
import type { VoiceChange } from './voice';

/**
 * Pendência anotada com quem age e verbo no infinitivo ("usuário enviar print do erro", "fornecedor trocar cartucho")
 * vira oração de pedido ou de espera. Só listas fechadas; na dúvida devolve undefined e o texto segue como foi escrito.
 */

export interface Clause {
  /** Continuação das frases de `REQUEST_LEADS` ou `WAITING_LEADS`, sem ponto final. */
  text: string;
  change: VoiceChange;
}

const WAITING = '(?:(?:aguardando|aguardamos|falta|faltando)\\s+)?';
const USER_SUBJECT = new RegExp(`^${WAITING}(?:[oa]\\s+)?(?:usu[áa]ri[oa]|voc[êe])\\s+(?:(?:precisa|deve)\\s+)?(?=\\p{Ll})`, 'iu');
const PARTY = Object.keys(RESPONSIBLE_PARTIES).join('|');
const PARTY_SUBJECT = new RegExp(`^${WAITING}(?:[oa]\\s+)?(${PARTY}|(?:equipe|time)\\s+d[aeo]\\s+[\\p{L}\\p{N}]+)\\s+(?=\\p{Ll})`, 'iu');
const LEADING_VERB = /^(não\s+)?(\p{L}+)(?=\s|$)/iu;
/** Mais de uma frase, ou enumeração: não cabe numa oração só. */
const SEVERAL_SENTENCES = /[.!?;:]\s|\n/u;
const TO_RECIPIENT = /(?<!\p{L})você(?!\p{L})/iu;
const LOOKS_INFINITIVE = /^\p{L}{2,}(?:ar|er|ir)$/iu;

const requestVerb = (word: string): string | undefined => {
  const key = word.toLocaleLowerCase('pt-BR');
  return Object.prototype.hasOwnProperty.call(REQUEST_VERBS, key) ? REQUEST_VERBS[key] : undefined;
};

/** "print do erro" vira "o print do erro" quando o substantivo conhecido vem logo depois do verbo. */
function withArticle(rest: string): string {
  const noun = /^\s+(\p{L}+)/u.exec(rest)?.[1];
  if (!noun) return rest;
  const key = stripAccents(noun).toLocaleLowerCase('pt-BR');
  const info = Object.prototype.hasOwnProperty.call(NOUNS, key) ? NOUNS[key] : undefined;
  if (!info || info.plural || NO_ARTICLE_NOUNS.includes(key)) return rest;
  return ` ${info.gender === 'm' ? 'o' : 'a'}${rest}`;
}

interface Verb {
  negation: string;
  verb: string;
  rest: string;
}

/** Oração que começa por infinitivo da lista, em uma única frase. */
function leadingVerb(text: string): Verb | undefined {
  const clean = stripTerminalPunctuation(text);
  const m = LEADING_VERB.exec(clean);
  const verb = m?.[2];
  if (!m || !verb || !requestVerb(verb) || SEVERAL_SENTENCES.test(clean)) return undefined;
  return { negation: m[1] ? 'não ' : '', verb: verb.toLocaleLowerCase('pt-BR'), rest: clean.slice(m[0].length) };
}

/**
 * Flexiona também os verbos ligados por "e", "ou" ou vírgula ("enviar o print e informar o ramal"). Se um deles não
 * estiver na lista, ou se houver outro infinitivo antes (que pode ser o verdadeiro par), desiste da frase inteira.
 */
function inflectRest(rest: string): string | undefined {
  const word = /((?:,|(?<!\p{L})(?:e|ou))\s+(?:não\s+)?)?(?<!\p{L})(\p{L}+)(?!\p{L})/giu;
  let out = '';
  let last = 0;
  let otherInfinitive = false;
  for (const m of rest.matchAll(word)) {
    const [whole, link, token = ''] = m;
    if (!LOOKS_INFINITIVE.test(token)) continue;
    if (!link) {
      otherInfinitive = true;
      continue;
    }
    const verb = requestVerb(token);
    if (!verb || otherInfinitive) return undefined;
    const end = m.index + whole.length;
    out += `${rest.slice(last, m.index)}${link}${verb}`;
    const after = rest.slice(end);
    // Só o artigo entra aqui; o restante é copiado na próxima volta.
    out += withArticle(after).slice(0, withArticle(after).length - after.length);
    last = end;
  }
  return out + rest.slice(last);
}

function toRequest(from: string, clause: string): Clause | undefined {
  // "Validar com você" é ação da equipe, não pedido a quem lê.
  if (TO_RECIPIENT.test(clause)) return undefined;
  const v = leadingVerb(clause);
  const rest = v && inflectRest(v.rest);
  if (!v || rest === undefined) return undefined;
  const verb = `${v.negation}${requestVerb(v.verb) ?? v.verb}`;
  return { text: `${verb}${withArticle(rest)}`, change: { from: `${from}${v.negation}${v.verb}`, to: verb } };
}

/** Pendência que é ação do próprio destinatário: "usuário enviar print do erro" para "envie o print do erro". */
export function pendingAsRequest(text: string): Clause | undefined {
  const m = USER_SUBJECT.exec(text.trim());
  return m ? toRequest(`${m[0].trim()} `, text.trim().slice(m[0].length)) : undefined;
}

/** Ação esperada do destinatário escrita no infinitivo: "enviar o arquivo" para "envie o arquivo". */
export function expectedAsRequest(text: string): Clause | undefined {
  return toRequest('', text.trim());
}

/** Pendência de outra parte: "fornecedor trocar cartucho" para "o fornecedor trocar cartucho". */
export function pendingFromOther(text: string): Clause | undefined {
  const m = PARTY_SUBJECT.exec(text.trim());
  const party = m?.[1]?.replace(/\s+/g, ' ');
  const v = m && leadingVerb(text.trim().slice(m[0].length));
  if (!m || !party || !v) return undefined;
  const key = party.toLocaleLowerCase('pt-BR');
  const article = RESPONSIBLE_PARTIES[key] ?? (key.startsWith('equipe') ? 'a' : 'o');
  const subject = `${article} ${party.charAt(0).toLocaleLowerCase('pt-BR')}${party.slice(1)}`;
  return {
    text: `${subject} ${v.negation}${v.verb}${withArticle(v.rest)}`,
    change: { from: `${m[0].trim()} ${v.negation}${v.verb}`, to: `falta ${subject} ${v.negation}${v.verb}` },
  };
}
