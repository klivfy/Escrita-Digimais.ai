/**
 * Listas fechadas para escrever pendências como pedido ou aviso ("usuário enviar print" vira "precisamos que você envie
 * o print"). Verbo ou responsável fora daqui deixa o texto como o analista escreveu. Ao acrescentar um item, inclua um
 * teste em `src/tests/request-voice.test.ts`. A lógica fica em `domain/request-voice.ts`.
 */

/** Infinitivo para a forma do pedido ("que você envie"), a mesma do imperativo formal ("Por favor, envie"). */
export const REQUEST_VERBS: Record<string, string> = {
  abrir: 'abra', acessar: 'acesse', aguardar: 'aguarde', anexar: 'anexe', aprovar: 'aprove', assinar: 'assine',
  atualizar: 'atualize', autorizar: 'autorize', avisar: 'avise', baixar: 'baixe', clicar: 'clique', conferir: 'confira',
  confirmar: 'confirme', corrigir: 'corrija', deixar: 'deixe', desligar: 'desligue', devolver: 'devolva', digitar: 'digite',
  encaminhar: 'encaminhe', entregar: 'entregue', enviar: 'envie', escolher: 'escolha', excluir: 'exclua', fazer: 'faça',
  fechar: 'feche', fornecer: 'forneça', indicar: 'indique', informar: 'informe', instalar: 'instale', levar: 'leve',
  liberar: 'libere', ligar: 'ligue', mandar: 'mande', manter: 'mantenha', preencher: 'preencha', reenviar: 'reenvie',
  reiniciar: 'reinicie', responder: 'responda', retornar: 'retorne', salvar: 'salve', selecionar: 'selecione',
  solicitar: 'solicite', testar: 'teste', trazer: 'traga', trocar: 'troque', usar: 'use', validar: 'valide', verificar: 'verifique',
};

/** Quem pode dever uma ação, com o artigo. O verbo fica no infinitivo ("Ainda falta o fornecedor trocar o cartucho"). */
export const RESPONSIBLE_PARTIES: Record<string, 'o' | 'a'> = {
  fornecedor: 'o', fornecedora: 'a', fabricante: 'o', gestor: 'o', gestora: 'a', operadora: 'a', 'assistência técnica': 'a',
};

/** Substantivos da lista de voz que soam mal com artigo definido logo depois do verbo ("envie email para..."). */
export const NO_ARTICLE_NOUNS: readonly string[] = ['email', 'contato', 'retorno', 'acesso', 'usuario'];

/** Uma redação por variação; o tamanho acompanha `LEAD_SIZE`. */
export const REQUEST_LEADS = [
  'Para continuar, precisamos que você ', 'Para avançarmos, precisamos que você ',
  'Para seguir com o atendimento, precisamos que você ', 'Neste momento, precisamos que você ',
] as const;
/** Segundo pedido na mesma mensagem. */
export const SECOND_REQUEST_LEAD = 'Por favor, ';
export const WAITING_LEADS = ['Ainda falta ', 'No momento, falta ', 'Para concluir, falta ', 'Por enquanto, falta '] as const;
