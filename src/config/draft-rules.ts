/**
 * Dados das regras do rascunho livre. A lógica fica em `domain/draft.ts`.
 * Cada regra é um sinal do modelo; o peso dela sai do treino (`domain/draft-train.ts`), junto com o das palavras.
 */

export const DRAFT_CLASSES = ['summary', 'action', 'result', 'pending', 'expected', 'question'] as const;
export type DraftClass = (typeof DRAFT_CLASSES)[number];

export const DRAFT_CLASS_LABELS: Record<DraftClass, string> = {
  summary: 'Contexto',
  action: 'Ação realizada',
  result: 'Resultado observado',
  pending: 'Pendência',
  expected: 'Ação esperada',
  question: 'Pergunta ao destinatário',
};

export const MAX_DRAFT_SEGMENTS = 40;
export const MIN_SEGMENT_CHARS = 2;

export interface DraftRule {
  /** Nome estável: é a chave do peso no modelo treinado. Mudou regra? Treine de novo. */
  id: string;
  /** Classe que a regra costuma indicar; usada para explicar a sugestão. */
  cls: DraftClass;
  pattern: RegExp;
}

/** Início que, por si só, indica pergunta (mesmo sem o ponto de interrogação). */
export const INTERROGATIVE_START = /^(?:qual|quais|quando|quanto|quantos|quantas|como|onde|por que|quem|desde quando|o que)\b/iu;

export const DRAFT_RULES: readonly DraftRule[] = [
  { id: 'fiz', cls: 'action', pattern: /^(?:fiz|feito|realizei|realizado|apliquei|executei|abri|entrei|conferi|testei|validei|resetei|reinstalei|reiniciei|atualizei|configurei|liberei|desbloqueei|troquei|instalei|habilitei|verifiquei|sincronizei|redefini|recriei|ajustei|copiei|desativei|reparei|limpei|orientei|encaminhei|solicitei|enviei|adicionei|removi|gerei|criei|renovei|migrei)\b/iu },
  { id: 'fim-participio', cls: 'action', pattern: /\b(?:feit|criad|gerad|adicionad|removid|aplicad|migrad)[oa]s?\s*$/iu },
  { id: 'inicio-participio', cls: 'action', pattern: /^(?:reinstalad|validad|verificad|reiniciad|atualizad|configurad|reconfigurad|testad|reparad|liberad|conferid|ajustad|analisad|restaurad|redefinid|habilitad|desbloquead|sincronizad)[oa]s?\b/iu },
  { id: 'aguardando', cls: 'pending', pattern: /\b(?:aguard(?:ando|o|a|amos|ar)|n[ãa]o h[áa] (?:resposta|retorno|previs[ãa]o)|sem previs[ãa]o|pendente|pend[êe]ncia|ainda n[ãa]o recebemos|sem retorno|depende d[eao]s?|falta (?:a|o|as|os|confirmar)|fica pendente)\b/iu },
  { id: 'pedido', cls: 'expected', pattern: /^(?:por favor|favor|precisamos (?:que|d[oae]s?)|o usu[áa]rio (?:precisa|deve)|o gestor precisa|necess[áa]rio|pedir ao|solicitar ao|enviar|informar|encaminhar|responder|anexar|confirmar|autorizar|testar|entrar em contato|pedimos (?:que|para|pra)|solicita-se|solicitamos que|verifique|valide|confirme|informe|envie|reinicie|tente|evite|gostaria que)\b/iu },
  { id: 'efeito', cls: 'result', pattern: /\b(?:funcionou|funcionando|normalmente|persiste|continua(?:m)? (?:sem|igual|com)|sem sucesso|com sucesso|n[ãa]o houve melhora|voltou(?:m)? a|ficou est[áa]vel|testes? ok|conex[ãa]o ok|resultado:|mesmo erro|mesma mensagem)\b/iu },
  { id: 'efeito-verbo', cls: 'result', pattern: /\b(?:imprimiu|abriu|conectou|funcionou|travou de novo|caiu de novo|agora (?:abre|funciona|conecta|imprime))\b/iu },
  { id: 'relato', cls: 'summary', pattern: /\b(?:relata|reclama|n[ãa]o consegue|sem acesso|solicita(?:[çc][ãa]o)?|pede|abriu chamado|informa que|dúvida sobre|pedido de|necessidade de)\b/iu },
];

/** Fonte de cada decisão, em português, mostrada ao analista junto de cada trecho. */
export const REASONS = {
  question: 'Parece uma pergunta.',
  planned: 'Fala de algo ainda por fazer.',
  rule: 'Palavras do trecho indicam este campo.',
  model: 'Semelhante a trechos deste campo em exemplos.',
  first: 'Primeiro trecho do rascunho.',
  learned: 'Ajustado pelas suas correções anteriores.',
} as const;
