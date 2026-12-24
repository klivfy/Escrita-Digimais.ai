import { describe, expect, it } from 'vitest';
import { fixProductNames } from '../domain/product-names';
import { gen } from './helpers';

describe('grafia de produtos e siglas', () => {
  it.each([
    ['outlook travando ao abrir anexo', 'Outlook travando ao abrir anexo'],
    ['Sem acesso à vpn.', 'Sem acesso à VPN.'],
    ['Onedrive e sharepoint não sincronizam', 'OneDrive e SharePoint não sincronizam'],
    ['instalar o power bi', 'instalar o Power BI'],
    ['wifi caindo', 'Wi-Fi caindo'],
  ])('%s', (input, expected) => {
    expect(fixProductNames(input).text).toBe(expected);
  });

  it.each([
    'outlook.exe não abre', 'acesso a teams.microsoft.com', 'host vpn-01 fora', 'pasta C:\\vpn', 'suporte@outlook.com',
    'mensagem "vpn não conectada"', 'aviso “teams indisponível”', 'OUTLOOK parado', 'Outlook parado', 'trocar o excelente equipamento',
  ])('não toca: %s', (input) => {
    expect(fixProductNames(input)).toEqual({ text: input, changes: [] });
  });

  it('no texto gerado, corrige e mostra a troca; no estilo estruturado, não', () => {
    const ctx = { summary: 'outlook travando', actions: ['reparei o perfil do outlook'], observedResult: 'abrindo normalmente' };
    const r = gen('solution_confirmation', ctx);
    expect(r.text).toContain('Outlook travando. Até aqui, reparamos o perfil do Outlook.');
    expect(r.warnings.find((w) => w.code === 'voice_adjusted')?.message).toContain('"outlook" para "Outlook"');
    expect(gen('solution_confirmation', ctx, { style: 'structured' }).text).toContain('perfil do outlook');
  });
});
