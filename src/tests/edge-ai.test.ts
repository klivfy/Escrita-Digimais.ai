import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WritingRequest } from '../application/ai-writing';
import { createEdgeModel, loadWritingModel, responseSchema } from '../infrastructure/edge-ai';
import type { LanguageModelApi } from '../infrastructure/edge-ai';

afterEach(() => vi.unstubAllGlobals());

const REQUEST: WritingRequest = {
  instructions: 'Reescreva.',
  example: { input: { Feito: 'troquei' }, output: { Feito: 'Trocamos.' } },
  items: { Situação: 'vpn cai', 'Feito 1': 'reinstalei' },
};

function api(over: Partial<LanguageModelApi> = {}, prompt = vi.fn(async () => '{}')) {
  const destroy = vi.fn();
  const create = vi.fn<LanguageModelApi['create']>(async () => ({ prompt, destroy }));
  return { api: { availability: async () => 'available' as const, create, ...over }, create, prompt, destroy };
}
const policy = (value: unknown): void => {
  vi.stubGlobal('chrome', { storage: { managed: { get: async () => (value === undefined ? {} : { aiWriting: value }) } } });
};

describe('política aiWriting', () => {
  it.each([undefined, 'off', 'Edge', true, { enabled: true }])('sem o valor exato "edge" não há modelo: %j', async (value) => {
    policy(value);
    expect(await loadWritingModel()).toBeNull();
  });

  it('sem armazenamento gerenciado ou com erro de leitura fica desligada', async () => {
    vi.stubGlobal('chrome', { storage: {} });
    expect(await loadWritingModel()).toBeNull();
    vi.stubGlobal('chrome', { storage: { managed: { get: async () => { throw new Error('x'); } } } });
    expect(await loadWritingModel()).toBeNull();
  });

  it('com "edge" liga o modelo; sem a API no navegador ele se declara indisponível', async () => {
    policy('edge');
    const model = await loadWritingModel();
    expect(await model?.status()).toBe('unavailable');
    vi.stubGlobal('LanguageModel', api().api);
    expect(await (await loadWritingModel())?.status()).toBe('ready');
  });
});

describe('ligação com a Prompt API do Edge', () => {
  it('traduz a disponibilidade, e erro ou valor desconhecido vira indisponível', async () => {
    const status = (availability: LanguageModelApi['availability']) => createEdgeModel(api({ availability }).api).status();
    expect(await status(async () => 'downloadable')).toBe('needs-download');
    expect(await status(async () => 'downloading')).toBe('needs-download');
    expect(await status(async () => 'unavailable')).toBe('unavailable');
    expect(await status(async () => 'outro' as never)).toBe('unavailable');
    expect(await status(async () => { throw new Error('x'); })).toBe('unavailable');
  });

  it('pede resposta presa às chaves e encerra a sessão a cada pedido', async () => {
    const f = api();
    const signal = new AbortController().signal;
    await createEdgeModel(f.api).write(REQUEST, signal);
    expect(f.create.mock.calls[0]?.[0].initialPrompts?.map((p) => p.role)).toEqual(['system', 'user', 'assistant']);
    expect(f.prompt).toHaveBeenCalledWith(JSON.stringify(REQUEST.items), { responseConstraint: responseSchema(REQUEST.items), signal });
    expect(responseSchema(REQUEST.items)).toMatchObject({ required: ['Situação', 'Feito 1'], additionalProperties: false });
    expect(f.destroy).toHaveBeenCalledTimes(1);
  });

  it('encerra a sessão mesmo quando o modelo falha', async () => {
    const f = api({}, vi.fn(async () => { throw new Error('falhou'); }));
    await expect(createEdgeModel(f.api).write(REQUEST, new AbortController().signal)).rejects.toThrow('falhou');
    expect(f.destroy).toHaveBeenCalledTimes(1);
  });

  it('informa o andamento do download em porcentagem, com ou sem total', async () => {
    const seen: number[] = [];
    const f = api();
    f.create.mockImplementation(async (o) => {
      o.monitor?.({ addEventListener: (_t, listener) => { listener({ loaded: 0.25 }); listener({ loaded: 3, total: 4 }); } });
      return { prompt: f.prompt, destroy: f.destroy };
    });
    await createEdgeModel(f.api).prepare((p) => seen.push(p), new AbortController().signal);
    expect(seen).toEqual([25, 75]);
    expect(f.prompt).not.toHaveBeenCalled();
    expect(f.destroy).toHaveBeenCalledTimes(1);
  });
});
