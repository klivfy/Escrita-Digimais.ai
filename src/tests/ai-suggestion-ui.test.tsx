import axe from 'axe-core';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ModelStatus, WritingModel } from '../application/ai-writing';
import { AppStorage } from '../infrastructure/storage';
import { App } from '../ui/App';
import { NOW } from './helpers';
import { MemoryArea } from './memory-storage';

afterEach(cleanup);

const ASK = 'Sugerir redação com IA';
const SENTENCE = 'O usuário precisa enviar a planilha corrigida.';

function setup(answer: Record<string, string> | null, first: ModelStatus = 'ready', stored: Record<string, unknown> = {}) {
  const user = userEvent.setup();
  const local = new MemoryArea(stored);
  const write = vi.fn(async () => JSON.stringify(answer));
  let state = first;
  const prepare = vi.fn(async (onProgress: (p: number) => void) => { onProgress(40); state = 'ready'; });
  const model: WritingModel | null = answer ? { id: 'simulado', label: 'Modelo simulado', status: async () => state, prepare, write } : null;
  const loadModel = async () => model;
  const view = render(<App storage={new AppStorage(local, new MemoryArea())} copy={vi.fn(async () => true)} now={() => NOW} loadModel={loadModel} />);
  return { user, write, prepare, local, ...view };
}

async function generate(user: ReturnType<typeof userEvent.setup>): Promise<HTMLTextAreaElement> {
  fireEvent.change(screen.getByLabelText(/Tipo de (?:texto|comunicação)/), { target: { value: 'pending' } });
  fireEvent.change(document.getElementById('field-pendingItem')!, { target: { value: 'usuário precisa enviar planilha corrigida' } });
  await user.click(screen.getByRole('button', { name: 'Gerar prévia' }));
  return (await screen.findByLabelText('Prévia editável')) as HTMLTextAreaElement;
}

describe('sugestão da IA na tela', () => {
  it('sem modelo a tela não muda', async () => {
    const { user } = setup(null);
    await generate(user);
    expect(screen.queryByRole('button', { name: ASK })).toBeNull();
  });

  it('só consulta no clique, compara, e a prévia só muda quando o analista escolhe', async () => {
    const { user, write, local, container } = setup({ Pendente: SENTENCE });
    const preview = await generate(user);
    const before = preview.value;
    expect(write).not.toHaveBeenCalled();

    await user.click(await screen.findByRole('button', { name: ASK }));
    expect(await screen.findByRole('heading', { name: 'Sugestão da IA' })).toHaveFocus();
    expect(preview.value).toBe(before);
    const res = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(res.violations.map((v) => v.id)).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Usar a sugestão' }));
    expect(preview.value).not.toBe(before);
    expect(JSON.stringify(await local.get(null))).not.toContain('planilha');

    await user.click(screen.getByRole('button', { name: 'Voltar ao texto da extensão' }));
    expect(preview.value).toBe(before);
  });

  it('frase que inventa é recusada e a prévia continua igual', async () => {
    const { user } = setup({ Pendente: 'O usuário enviará a planilha corrigida amanhã às 10h.' });
    const preview = await generate(user);
    const before = preview.value;
    await user.click(await screen.findByRole('button', { name: ASK }));
    expect((await screen.findAllByText(/Nenhuma frase da IA passou na conferência/)).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Usar a sugestão' })).toBeNull();
    expect(preview.value).toBe(before);
  });

  it('com a prévia já editada não oferece troca, para não apagar a edição', async () => {
    const { user } = setup({ Pendente: SENTENCE });
    const preview = await generate(user);
    fireEvent.change(preview, { target: { value: `${preview.value}\nLinha do analista.` } });
    expect(await screen.findByRole('button', { name: ASK })).toBeDisabled();
  });

  it('com os contadores ligados, conta pedido, uso e desistência sem guardar texto', async () => {
    const { user, local } = setup({ Pendente: SENTENCE }, 'ready', { preferences: { usageCounters: true } });
    await generate(user);
    await user.click(await screen.findByRole('button', { name: ASK }));
    await user.click(await screen.findByRole('button', { name: 'Usar a sugestão' }));
    await user.click(await screen.findByRole('button', { name: 'Voltar ao texto da extensão' }));
    await waitFor(() => expect((local.data.usageCounters as { counts: Record<string, number> }).counts)
      .toMatchObject({ 'ai.asked': 1, 'ai.suggested': 1, 'ai.applied': 1, 'ai.reverted': 1 }));
    expect(JSON.stringify(local.data)).not.toContain(SENTENCE);
  });

  it('o modelo só é baixado por clique, e depois o pedido fica disponível', async () => {
    const { user, prepare } = setup({ Pendente: SENTENCE }, 'needs-download');
    await generate(user);
    const button = await screen.findByRole('button', { name: 'Preparar a IA' });
    expect(prepare).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: ASK })).toBeNull();
    await user.click(button);
    expect(await screen.findByRole('button', { name: ASK })).toBeEnabled();
    expect(prepare).toHaveBeenCalledTimes(1);
  });

  it('computador sem suporte recebe o aviso e a geração continua', async () => {
    const { user } = setup({ Pendente: SENTENCE }, 'unavailable');
    const preview = await generate(user);
    expect(await screen.findByText(/não está disponível neste computador/)).toBeInTheDocument();
    expect(preview.value.length).toBeGreaterThan(0);
  });
});
