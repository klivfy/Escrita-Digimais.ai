import { describe, expect, it } from 'vitest';
import { LEAD_SIZE } from '../config/templates';
import { REQUEST_LEADS, WAITING_LEADS } from '../config/request-lists';
import { expectedAsRequest, pendingAsRequest, pendingFromOther } from '../domain/request-voice';
import { codes, gen } from './helpers';

const NONE = undefined;

describe('pendência do próprio usuário vira pedido', () => {
  it.each([
    ['usuário enviar print do erro', 'envie o print do erro'],
    ['Aguardando a usuária enviar a planilha corrigida.', 'envie a planilha corrigida'],
    ['usuário precisa enviar planilha corrigida', 'envie a planilha corrigida'],
    ['usuário não desligar o notebook', 'não desligue o notebook'],
    ['usuário enviar arquivo e informar o ramal', 'envie o arquivo e informe o ramal'],
    ['usuário fechar o sistema, reiniciar computador e testar', 'feche o sistema, reinicie o computador e teste'],
    ['usuário testar se consegue acessar a pasta', 'teste se consegue acessar a pasta'],
    ['falta usuário enviar email para o fornecedor', 'envie email para o fornecedor'],
  ])('%s', (input, expected) => {
    expect(pendingAsRequest(input)?.text).toBe(expected);
  });

  it.each([
    ['nome próprio é outra pessoa', 'usuário João enviar o print'],
    ['verbo fora da lista', 'usuário homologar o sistema'],
    ['segundo verbo fora da lista', 'usuário enviar o print e homologar o sistema'],
    ['par do verbo é incerto', 'usuário fechar o sistema para validar e testar'],
    ['mais de uma frase', 'usuário enviar o print. Depois avaliamos'],
    ['sem verbo no infinitivo', 'retorno do usuário com o print'],
    ['verbo já conjugado', 'usuário enviará o print'],
  ])('mantém o texto do analista: %s', (_reason, input) => {
    expect(pendingAsRequest(input)).toBe(NONE);
  });
});

describe('pendência de outra parte vira espera', () => {
  it.each([
    ['fornecedor trocar cartucho', 'o fornecedor trocar o cartucho'],
    ['aguardando a operadora liberar acesso', 'a operadora liberar acesso'],
    ['equipe de redes liberar porta', 'a equipe de redes liberar a porta'],
    ['equipe de redes liberar a porta', 'a equipe de redes liberar a porta'],
    ['Time do ERP corrigir cadastro', 'o time do ERP corrigir o cadastro'],
    ['Time do ERP corrigir o cadastro', 'o time do ERP corrigir o cadastro'],
  ])('%s', (input, expected) => {
    expect(pendingFromOther(input)?.text).toBe(expected);
  });

  it.each(['retorno do fornecedor', 'colega trocar cartucho', 'Fornecedor Acme trocar cartucho', 'troca do cartucho'])('mantém: %s', (input) => {
    expect(pendingFromOther(input)).toBe(NONE);
  });
});

describe('ação esperada', () => {
  it('infinitivo vira pedido; ação da equipe com o usuário e outras formas ficam', () => {
    expect(expectedAsRequest('deixar ligado até 18h')?.text).toBe('deixe ligado até 18h');
    expect(expectedAsRequest('o usuário deve aguardar a entrega')?.text).toBe('aguarde a entrega');
    expect(expectedAsRequest('o fornecedor deve enviar a peça')).toBe(NONE);
    expect(expectedAsRequest('validar com você amanhã')).toBe(NONE);
    expect(expectedAsRequest('Caso não responda, o chamado será encerrado')).toBe(NONE);
  });
});

describe('no texto gerado', () => {
  const ctx = { pendingItem: 'usuário enviar print do erro', expectedAction: 'mandar print da tela inteira' };

  it('fala com o usuário, sem rótulo de anotação, e avisa da troca', () => {
    const r = gen('pending', ctx);
    expect(r.text).toContain('Para continuar, precisamos que você envie o print do erro. Por favor, mande o print da tela inteira.');
    expect(r.text).not.toMatch(/Usuário|ainda está pendente:/);
    expect(codes(r)).toContain('voice_adjusted');
  });

  it('o mesmo pedido nos dois campos sai uma vez só', () => {
    const r = gen('pending', { pendingItem: 'usuário enviar o print', expectedAction: 'enviar o print' });
    expect(r.text.match(/envie o print/g)).toHaveLength(1);
  });

  it('pendência do fornecedor não vira pedido ao usuário', () => {
    const r = gen('progress_update', { summary: 'impressora parada', pendingItem: 'fornecedor trocar o cartucho' });
    expect(r.text).toContain('Ainda falta o fornecedor trocar o cartucho.');
    expect(r.text).not.toContain('você');
  });

  it('gestor, estilo estruturado e nota técnica mantêm a redação anterior', () => {
    expect(gen('pending', ctx, { recipient: 'manager' }).text).toContain('Usuário enviar print do erro.');
    expect(gen('pending', ctx, { style: 'structured' }).text).toContain('Usuário enviar print do erro.');
    expect(gen('technical_note', { summary: 'falha', actions: ['validei cadastro'], pendingItem: 'fornecedor trocar o cartucho' }).text).toContain('Fornecedor trocar o cartucho.');
  });

  it('há uma frase por variação', () => {
    expect(REQUEST_LEADS).toHaveLength(LEAD_SIZE);
    expect(WAITING_LEADS).toHaveLength(LEAD_SIZE);
  });
});
