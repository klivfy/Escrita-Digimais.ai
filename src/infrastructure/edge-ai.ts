import type { ModelStatus, WritingModel, WritingRequest } from '../application/ai-writing';

/**
 * Ligação com o modelo de linguagem embutido no Edge (Prompt API, objeto global `LanguageModel`). O modelo roda no
 * próprio computador; a extensão não faz chamada de rede nem pede permissão nova. Quem baixa o modelo é o navegador, e
 * só depois de um clique do analista em "Preparar". Desligada por padrão: só a política `aiWriting: "edge"` a libera.
 * Documentação: learn.microsoft.com/microsoft-edge/web-ai/prompt-api
 */

type Availability = 'unavailable' | 'downloadable' | 'downloading' | 'available';

interface PromptMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface DownloadMonitor {
  addEventListener(type: 'downloadprogress', listener: (event: { loaded: number; total?: number }) => void): void;
}

interface LanguageModelSession {
  prompt(input: string, options: { responseConstraint: object; signal: AbortSignal }): Promise<string>;
  destroy(): void;
}

/** Só a parte da Prompt API que usamos. */
export interface LanguageModelApi {
  availability(): Promise<Availability>;
  create(options: { initialPrompts?: PromptMessage[]; signal?: AbortSignal; monitor?: (m: DownloadMonitor) => void }): Promise<LanguageModelSession>;
}

export const EDGE_MODEL_ID = 'ia-do-edge';

const STATUS: Record<Availability, ModelStatus> = {
  available: 'ready',
  downloadable: 'needs-download',
  downloading: 'needs-download',
  unavailable: 'unavailable',
};

/** Obriga a resposta a ser um JSON com exatamente as chaves pedidas, todas texto. */
export function responseSchema(items: Record<string, string>): object {
  const keys = Object.keys(items);
  return {
    type: 'object',
    properties: Object.fromEntries(keys.map((k) => [k, { type: 'string' }])),
    required: keys,
    additionalProperties: false,
  };
}

export function createEdgeModel(api: LanguageModelApi | undefined): WritingModel {
  return {
    id: EDGE_MODEL_ID,
    label: 'IA do Edge, neste computador',
    async status() {
      if (!api) return 'unavailable';
      try {
        return STATUS[await api.availability()] ?? 'unavailable';
      } catch {
        return 'unavailable';
      }
    },
    async prepare(onProgress, signal) {
      if (!api) throw new Error('IA do Edge indisponível');
      const session = await api.create({
        signal,
        monitor: (m) => m.addEventListener('downloadprogress', (e) => {
          const ratio = e.total ? e.loaded / e.total : e.loaded;
          onProgress(Math.min(100, Math.max(0, Math.round(ratio * 100))));
        }),
      });
      session.destroy();
    },
    async write(request: WritingRequest, signal: AbortSignal) {
      if (!api) throw new Error('IA do Edge indisponível');
      // Uma sessão por pedido: nenhum texto de um chamado fica no contexto do próximo.
      const session = await api.create({
        signal,
        initialPrompts: [
          { role: 'system', content: request.instructions },
          { role: 'user', content: JSON.stringify(request.example.input) },
          { role: 'assistant', content: JSON.stringify(request.example.output) },
        ],
      });
      try {
        return await session.prompt(JSON.stringify(request.items), { responseConstraint: responseSchema(request.items), signal });
      } finally {
        session.destroy();
      }
    },
  };
}

/** Lê a política `aiWriting`. Só o valor exato "edge" liga a IA; ausente, inválido ou erro de leitura mantém desligada. */
export async function loadWritingModel(): Promise<WritingModel | null> {
  try {
    const managed = typeof chrome !== 'undefined' ? chrome.storage?.managed : undefined;
    if (!managed) return null;
    const data = (await managed.get('aiWriting')) as { aiWriting?: unknown };
    if (data.aiWriting !== 'edge') return null;
    return createEdgeModel((globalThis as { LanguageModel?: LanguageModelApi }).LanguageModel);
  } catch {
    return null;
  }
}
