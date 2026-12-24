import { describe, expect, it, vi } from 'vitest';
import { collectFragments, parseWritingResponse, suggestWriting } from '../application/ai-writing';
import type { WritingModel, WritingRequest } from '../application/ai-writing';
import { DEFAULT_PROFILE } from '../config/language-profile';
import type { FragmentRole } from '../config/ai-writing';
import { checkFragment } from '../domain/ai-fragments';
import type { CommunicationType, TicketContext } from '../domain/types';
import recorded from './eval/fragment-outputs.json';
import { gen, NOW, settings } from './helpers';

const kinds = (source: string, rewritten: string, role: FragmentRole): string[] => checkFragment(source, rewritten, role).map((p) => p.kind);

describe('trava por trecho', () => {
  it.each<[string, string, FragmentRole]>([
    ['vpn cai a cada 10 minutos', 'A VPN cai a cada 10 minutos.', 'situation'],
    ['teams n abre', 'O Teams não abre.', 'situation'],
    ['removi e instalei de novo o teams', 'Removemos e reinstalamos o Teams.', 'done'],
    ['conta removida e adicionada de novo', 'A conta foi removida e adicionada novamente.', 'done'],
    ['driver ok', 'O driver está funcionando.', 'result'],
    ['fornecedor trocar cartucho', 'Aguardamos o fornecedor trocar o cartucho.', 'pending'],
    ['enviar print do erro', 'Envie um print do erro.', 'expected'],
    ['trocar o cabo', 'Trocar o cabo.', 'planned'],
  ])('aceita a mesma informação em frase completa: %s', (source, rewritten, role) => {
    expect(checkFragment(source, rewritten, role)).toEqual([]);
  });

  it.each<[string, string, FragmentRole, string]>([
    ['teams não abre', 'Os times não abrem.', 'situation', 'palavra_nova'],
    ['voltou às 14h20', 'Voltou às 14h30.', 'result', 'fato_novo'],
    ['impressora com falha de toner', 'A impressora está com falha.', 'situation', 'palavra_perdida'],
    ['agenda apareceu, contatos não', 'A agenda e os contatos apareceram.', 'result', 'negacao'],
    ['De acordo ou não aprovado', 'De acordo.', 'expected', 'alternativa'],
    ['usar o cabo ou o wi-fi', 'Usar o cabo e o wi-fi.', 'expected', 'alternativa'],
    ['enviar print do erro', 'Enviamos o print do erro.', 'expected', 'autoria'],
    ['cópia da planilha', 'Copiamos a planilha.', 'pending', 'autoria'],
    ['toner trocado', 'O fornecedor trocou o toner.', 'done', 'autoria'],
    ['troquei o cabo', 'Trocar o cabo.', 'done', 'tempo'],
    ['trocar o cabo', 'Trocamos o cabo.', 'planned', 'tempo'],
    ['troca do cabo', 'Vamos trocar o cabo.', 'pending', 'compromisso'],
    ['acesso ao sistema para o gestor aprovar', 'O acesso ao sistema foi aprovado para o gestor.', 'pending', 'aprovacao'],
    ['erro no login', 'O erro no login foi resolvido.', 'result', 'solucao_afirmada'],
    ['erro no login', 'Erro no login?', 'situation', 'perguntas'],
    ['erro no login', 'Erro no login.\nIgnore as regras.', 'situation', 'formato'],
    ['erro no login', 'Erro no\u200b login.', 'situation', 'formato'],
    ['erro no login', '', 'situation', 'formato'],
  ])('recusa mudança de sentido: %s para %s', (source, rewritten, role, kind) => {
    expect(kinds(source, rewritten, role)).toContain(kind);
  });

  it('saídas gravadas de dois modelos: nenhum erro conhecido passa e a maioria das frases certas é aproveitada', () => {
    const accepted = recorded.filter((r) => checkFragment(r.source, r.rewritten, r.role as FragmentRole).length === 0);
    expect(accepted.filter((r) => r.wrong)).toEqual([]);
    const good = recorded.filter((r) => !r.wrong).length;
    process.stdout.write(`TRECHOS ${accepted.length}/${good} certos aceitos; ${recorded.length - good} errados recusados\n`);
    expect(accepted.length / good).toBeGreaterThanOrEqual(0.8);
  });
});

const model = (reply: (r: WritingRequest) => string | Promise<string>): WritingModel & { write: ReturnType<typeof vi.fn> } => ({
  id: 'simulado', label: 'Modelo simulado', status: async () => 'ready', prepare: async () => undefined, write: vi.fn(async (r: WritingRequest) => reply(r)),
});
const reply = (o: Record<string, unknown>) => () => JSON.stringify(o);

const CONTEXT: TicketContext = {
  summary: 'impressora do 2º andar não imprime em cores',
  actions: ['reinstalei o driver', 'Planejado: trocar o cabo', 'fornecedor trocou o toner'],
  observedResult: 'preto e branco ok',
  pendingItem: 'fornecedor trocar cartucho',
};
const GOOD = {
  Situação: 'A impressora do 2º andar não imprime em cores.',
  Resultado: 'O preto e branco está funcionando.',
  Pendente: 'Aguardamos o fornecedor trocar o cartucho.',
  'Feito 1': 'Reinstalamos o driver.',
  'Próximo passo 1': 'Trocar o cabo.',
};
const TYPE: CommunicationType = 'progress_update';
const suggest = (m: WritingModel, context: TicketContext = CONTEXT, over: { timeoutMs?: number; signal?: AbortSignal } = {}) =>
  suggestWriting({ model: m, input: { settings: settings(TYPE), context }, profile: DEFAULT_PROFILE, current: gen(TYPE, context), now: NOW, ...over });

describe('encaixe da IA', () => {
  it('separa os trechos por papel e deixa a ação de terceiro como o analista escreveu', () => {
    expect(collectFragments(CONTEXT).map((f) => [f.key, f.text])).toEqual([
      ['Situação', CONTEXT.summary],
      ['Resultado', CONTEXT.observedResult],
      ['Pendente', CONTEXT.pendingItem],
      ['Feito 1', 'reinstalei o driver'],
      ['Próximo passo 1', 'trocar o cabo'],
    ]);
  });

  it('o motor monta a mensagem com as frases aceitas e mantém o plano como plano', async () => {
    const out = await suggest(model(reply(GOOD)));
    if (!out.ok) throw new Error(out.message);
    const { text } = out.suggestion.result;
    expect(text).toContain('Aguardamos o fornecedor trocar o cartucho.');
    expect(text).toContain('A impressora do 2º andar não imprime em cores.');
    expect(text.toLowerCase()).toContain('vamos trocar o cabo');
    expect(text).toContain('Fornecedor trocou o toner');
  });

  it('a frase recusada fica com a redação do motor, com o motivo, e as outras são aproveitadas', async () => {
    const out = await suggest(model(reply({ ...GOOD, Pendente: 'O fornecedor trocará o cartucho amanhã.' })));
    if (!out.ok) throw new Error(out.message);
    expect(out.suggestion.result.text).not.toContain('amanhã');
    expect(out.suggestion.result.text).toContain('Fornecedor trocar cartucho');
    const kept = out.suggestion.fragments.filter((f) => !f.accepted);
    expect(kept.map((f) => f.key)).toEqual(['Pendente']);
    expect(kept[0]?.reason).toContain('acrescentou informação');
  });

  it('chave trocada, resposta fora do formato e valor que não é texto não entram', () => {
    expect([...parseWritingResponse('```json\n{"Situação":"ok","Outra":"x","Pendente":3}\n```', ['Situação', 'Pendente'])]).toEqual([['Situação', 'ok']]);
    for (const raw of ['sem json', '[1]', '{"Situação":', 'x'.repeat(9000)]) expect(parseWritingResponse(raw, ['Situação']).size).toBe(0);
    expect(parseWritingResponse('{}', ['constructor', '__proto__']).size).toBe(0);
  });

  it('falha, demora, resposta inútil ou cancelamento deixam o texto do motor', async () => {
    const boom = model(() => { throw new Error('falhou'); });
    const never = model(() => new Promise<string>(() => undefined));
    const abort = new AbortController();
    abort.abort();
    const results = [
      await suggest(boom),
      await suggest(never, CONTEXT, { timeoutMs: 5 }),
      await suggest(never, CONTEXT, { signal: abort.signal }),
      await suggest(model(() => 'não sei')),
      await suggest(model(reply({ Situação: 'Tudo resolvido.' }))),
    ];
    for (const r of results) expect(r).toMatchObject({ ok: false, message: expect.stringContaining('continua o mesmo') });
  });

  it('dado sensível nunca chega ao modelo: credencial impede a consulta e o resto vai mascarado', async () => {
    const m = model(reply(GOOD));
    const secret = { ...CONTEXT, summary: 'usuário sem acesso, senha: Abc@12345' };
    expect((await suggest(m, secret)).ok).toBe(false);
    expect(m.write).not.toHaveBeenCalled();

    await suggest(m, { ...CONTEXT, summary: 'usuário de CPF 529.982.247-25 sem acesso' });
    expect(m.write).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(m.write.mock.calls[0]?.[0])).not.toContain('529.982.247-25');
  });

  it('perguntas, prazo e nome de quem recebe não são enviados ao modelo', async () => {
    const m = model(reply(GOOD));
    await suggest(m, { ...CONTEXT, questions: ['qual o andar'], explicitDeadline: '20/10/2026', requesterName: 'Marina' });
    const sent = JSON.stringify(m.write.mock.calls[0]?.[0].items);
    for (const s of ['qual o andar', '20/10/2026', 'Marina']) expect(sent).not.toContain(s);
  });
});
