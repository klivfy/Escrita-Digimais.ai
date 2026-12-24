import { describe, expect, it } from 'vitest';
import { profileWith, codes, gen } from './helpers';
import { ACTION_NOUNS, ARTICLE_VERBS, PARTICIPLE_OPENERS, PAST_FIRST_PERSON } from '../config/voice-lists';
import { actionToTeam, addArticles, toRecipientVoice, dedupeChanges, startsWithTeamVerb, toTeamVoice } from '../domain/voice';
import { greetingName } from '../domain/planner';

describe('voz da equipe (lista fechada)', () => {
  it('converte pretérito, particípio inicial, futuro e possessivos conhecidos', () => {
    expect(toTeamVoice('resetei a senha').text).toBe('resetamos a senha');
    expect(toTeamVoice('Reinstalado o driver').text).toBe('Reinstalamos o driver');
    expect(toTeamVoice('vou validar amanhã').text).toBe('vamos validar amanhã');
    expect(toTeamVoice('conexão ok no meu teste').text).toBe('conexão ok no nosso teste');
  });

  it('não toca em palavras fora das listas nem em partes de palavras', () => {
    const original = 'Reinstalação do driver; o usuário relatou lentidão';
    expect(toTeamVoice(original)).toEqual({ text: original, changes: [] });
    expect(toTeamVoice('o meuble e a minhoca').changes).toEqual([]);
  });

  it('reconhece verbos comuns de atendimento, no pretérito e no particípio', () => {
    expect(toTeamVoice('selecionei o headset correto').text).toBe('selecionamos o headset correto');
    expect(toTeamVoice('incluí a conta no grupo').text).toBe('incluímos a conta no grupo');
    expect(toTeamVoice('recebi o arquivo').text).toBe('recebemos o arquivo');
    expect(toTeamVoice('Incluído no grupo de acesso').text).toBe('Incluímos no grupo de acesso');
    expect(toTeamVoice('Feita a limpeza').text).toBe('Fizemos a limpeza');
    expect(toTeamVoice('a regra inclui a pasta').changes).toEqual([]);
  });

  it('põe o artigo que falta entre verbo e substantivo conhecidos', () => {
    expect(addArticles('atualizamos driver de som').text).toBe('atualizamos o driver de som');
    expect(addArticles('Resetamos senha AD e limpamos cache').text).toBe('Resetamos a senha AD e limpamos o cache');
    expect(addArticles('substituímos licença vencida').text).toBe('substituímos a licença vencida');
    for (const text of [
      'atualizamos o driver', 'atualizamos drivers', 'criamos conta no portal', 'abrimos chamado no fornecedor',
      'liberamos acesso à pasta', 'verificamos que a rede caiu', 'reiniciamos servidor-01', 'trocamos seu mouse',
    ]) expect(addArticles(text)).toEqual({ text, changes: [] });
  });

  it('ação anotada sem verbo vai para a voz da equipe', () => {
    for (const [from, to] of [
      ['Driver atualizado', 'Atualizamos o driver'], ['senha redefinida', 'redefinimos a senha'],
      ['Toner solicitado', 'Solicitamos o toner'], ['Driver atualizado no notebook', 'Atualizamos o driver no notebook'],
      ['Troca da fonte', 'Trocamos a fonte'], ['substituição do mouse.', 'substituímos o mouse.'],
      ['Reinstalação do cliente de VPN', 'Reinstalação do cliente de VPN'], ['Atualização do driver de som', 'Atualizamos o driver de som'],
    ]) expect(actionToTeam(from as string).text).toBe(to);
  });

  it.each([
    'Senha redefinida pelo usuário', 'Driver atualizado falhou', 'Teste do usuário', 'Troca da fonte não resolveu',
    'Instalação do driver de rede pendente', 'Solicitação enviada ao time', 'Usuário orientado', 'Troca de senha',
    'Atualização do sistema falhou', 'Driver atualizado, mas sem som',
  ])('não vira ação da equipe: %s', (text) => {
    expect(actionToTeam(text)).toEqual({ text, changes: [] });
  });

  it('quem foi orientado vira "você", sem tocar em outra pessoa', () => {
    expect(toRecipientVoice('redefinimos a senha e orientamos usuário a trocar').text).toBe('redefinimos a senha e orientamos você a trocar');
    expect(toRecipientVoice('Orientamos o usuário.').text).toBe('Orientamos você.');
    for (const text of ['orientamos usuário João a trocar', 'orientamos o usuário do financeiro a trocar', 'avisamos o usuário Pedro.']) {
      expect(toRecipientVoice(text)).toEqual({ text, changes: [] });
    }
  });

  it('toda forma da equipe nas listas termina em -mos e respeita a grafia', () => {
    const team = [...Object.values(PAST_FIRST_PERSON), ...Object.values(PARTICIPLE_OPENERS)];
    expect(Object.values(ACTION_NOUNS).filter((v) => !team.includes(v))).toEqual([]);
    expect(ARTICLE_VERBS.filter((v) => !team.includes(v))).toEqual([]);
    for (const form of team) {
      expect(form).toMatch(/[aeií]mos$/u);
      expect(form).not.toMatch(/(?:gu|qu|ç)[ae]mos$/u);
    }
  });

  it('reconhece os verbos da segunda leva de anotações', () => {
    for (const [from, to] of [
      ['falei com o gestor', 'falamos com o gestor'], ['chequei a caixa de spam', 'checamos a caixa de spam'],
      ['efetuei a limpeza', 'efetuamos a limpeza'], ['rodei o antivírus', 'rodamos o antivírus'],
      ['loguei novamente', 'logamos novamente'], ['coletei os logs', 'coletamos os logs'], ['Orientado a reiniciar', 'Orientamos a reiniciar'],
    ]) expect(toTeamVoice(from as string).text).toBe(to);
    expect(toTeamVoice('Comunicado enviado à área').changes).toEqual([]);
  });

  it('particípio com o autor dito não vira ação da equipe', () => {
    for (const text of ['Removido pelo usuário', 'Enviada pela operadora ontem', 'Instalado por terceiros']) {
      expect(toTeamVoice(text)).toEqual({ text, changes: [] });
    }
  });

  it('ações com verbo novo formam frase corrida em vez de lista', () => {
    const r = gen('progress_update', { summary: 'teams sem áudio', actions: ['atualizei o driver de som', 'selecionei o headset correto'] });
    expect(r.text).toContain('Até aqui, atualizamos o driver de som e selecionamos o headset correto.');
  });

  it('particípio só vale no início da frase', () => {
    expect(toTeamVoice('driver reinstalado ontem').text).toBe('driver reinstalado ontem');
  });

  it('registra o que mudou sem duplicar', () => {
    const { changes } = toTeamVoice('testei, testei e testei');
    expect(dedupeChanges(changes)).toEqual([{ from: 'testei', to: 'testamos' }]);
  });

  it('reconhece verbo da equipe no início', () => {
    expect(startsWithTeamVerb('Resetamos a senha')).toBe(true);
    expect(startsWithTeamVerb('Resetei a senha')).toBe(false);
  });
});

describe('estilo natural', () => {
  const ctx = {
    summary: 'usuário sem acesso à VPN desde ontem',
    actions: ['resetei a senha no AD', 'testei conexão com a conta dele', 'Planejado: validar com o usuário amanhã'],
    observedResult: 'conexão ok no meu teste',
    pendingItem: 'aguardando teste do usuário',
  };

  it('fala em nome da equipe, em frases corridas, e avisa do ajuste', () => {
    const r = gen('progress_update', ctx, { techLevel: 'simple' });
    expect(r.blocked).toBe(false);
    expect(r.text).toContain('Até aqui, resetamos a senha no AD e testamos a conexão com a sua conta.');
    expect(r.text).toContain('Em seguida, vamos validar com você amanhã.');
    expect(r.text).toContain('nosso teste');
    expect(r.text).not.toMatch(/\bresetei\b|\bmeu\b/i);
    const w = r.warnings.find((x) => x.code === 'voice_adjusted');
    expect(w?.severity).toBe('info');
    expect(w?.message).toContain('"resetei" para "resetamos"');
    expect(r.quality.clarity).toBeGreaterThanOrEqual(90);
  });

  it('o estilo estruturado preserva exatamente a redação anterior', () => {
    const r = gen('progress_update', ctx, { techLevel: 'simple', style: 'structured' });
    expect(r.text).toContain('O que foi feito:\n1. Resetei a senha no AD.');
    expect(codes(r)).not.toContain('voice_adjusted');
  });

  it('cai na lista numerada quando alguma ação não começa com verbo reconhecido', () => {
    const r = gen('progress_update', { ...ctx, actions: ['resetei a senha', 'Ajuste do cache'] });
    expect(r.text).toMatch(/\n1\. Resetamos a senha\.\n2\. Ajuste do cache\./);
  });

  it('mais de três ações viram lista', () => {
    const r = gen('progress_update', { ...ctx, actions: ['resetei a', 'testei b', 'limpei c', 'validei d'] });
    expect(r.text).toContain('1. Resetamos a.');
  });

  it('frases de ligação variam com a variação e não vazam rótulos secos', () => {
    const a = gen('progress_update', ctx, { variant: 0 }).text;
    const b = gen('progress_update', ctx, { variant: 1 }).text;
    expect(a).not.toBe(b);
    expect(a).not.toContain('Ações realizadas');
  });

  it('textos internos (nota técnica) e destinatário técnico mantêm a redação estruturada', () => {
    const r = gen('technical_note', { actions: ['resetei a senha'], observedResult: 'ok' }, { recipient: 'technical_team' });
    expect(r.text).toContain('Ações realizadas: Resetei a senha.');
    const t = gen('progress_update', ctx, { recipient: 'technical_team' });
    expect(t.text).toContain('Resetei a senha');
  });

  it('rótulos próprios da organização desligam o estilo natural', () => {
    const profile = profileWith({ templates: { labels: { simple: { actions_done: 'Procedimentos' } } } });
    const r = gen('progress_update', ctx, { techLevel: 'simple' }, profile);
    expect(r.text).toContain('Procedimentos:');
    expect(r.text).toContain('Resetei a senha');
  });

  it('pedido de informação: pede com frase de ligação e mantém as perguntas intactas', () => {
    const r = gen('request_information', { summary: 'erro no sistema', questions: ['qual a mensagem do erro', 'quando começou'] });
    expect(r.text).toContain('Para avançarmos, precisamos saber:');
    expect(r.text).toContain('1. Qual a mensagem do erro?');
  });
});

describe('saudação com nome', () => {
  const ctx = { pendingItem: 'envio do arquivo', expectedAction: 'enviar o arquivo atualizado', requesterName: 'maria souza' };

  it('usa só o primeiro nome, nas três formalidades', () => {
    expect(gen('pending', ctx, { formality: 'cordial' }).text.startsWith('Olá, Maria,')).toBe(true);
    expect(gen('pending', ctx, { formality: 'direct' }).text.startsWith('Olá, Maria,')).toBe(true);
    expect(gen('pending', ctx, { formality: 'formal' }).text.startsWith('Prezado(a) Maria,')).toBe(true);
  });

  it('ignora nome com formato suspeito e mantém a saudação do perfil', () => {
    expect(greetingName('João')).toBe('João');
    expect(greetingName('x@y.com')).toBeUndefined();
    expect(greetingName('<b>Maria</b>')).toBeUndefined();
    expect(greetingName('   ')).toBeUndefined();
    const r = gen('pending', { ...ctx, requesterName: 'Ma{ria}' });
    expect(r.text.startsWith('Olá,\n')).toBe(true);
  });

  it('saudação personalizada do perfil não é alterada', () => {
    const profile = profileWith({
      greetings: { ...profileWith({}).greetings, cordial: { ...profileWith({}).greetings.cordial, user: 'Bom dia,' } },
    });
    expect(gen('pending', ctx, {}, profile).text.startsWith('Bom dia,\n')).toBe(true);
  });

  it('estilo estruturado não usa o nome', () => {
    expect(gen('pending', ctx, { style: 'structured' }).text.startsWith('Olá,\n')).toBe(true);
  });

  it('o nome passa pela varredura de dados sensíveis', () => {
    const r = gen('pending', { ...ctx, requesterName: 'maria@empresa.com' });
    expect(r.sensitiveFindings.some((f) => f.field === 'requesterName')).toBe(true);
  });
});

describe('detalhes de naturalidade', () => {
  it('particípio no feminino e no plural também vira voz da equipe', () => {
    expect(toTeamVoice('Validadas as permissões do usuário').text).toBe('Validamos as permissões do usuário');
    expect(toTeamVoice('Reiniciados os serviços').text).toBe('Reiniciamos os serviços');
  });

  it('não escreve "Pendente com: usuário" para o próprio usuário, mas mantém para o gestor', () => {
    const c = { pendingItem: 'envio do arquivo', expectedAction: 'enviar o arquivo' };
    expect(gen('pending', c, { recipient: 'user' }).text).not.toContain('Pendente com');
    expect(gen('pending', c, { recipient: 'manager' }).text).toContain('Pendente com: gestor');
    expect(gen('pending', c, { recipient: 'user', style: 'structured' }).text).toContain('Pendente com: usuário');
  });
});

describe('voz para o destinatário (prosa v2)', () => {
  it('converte referências ao usuário para a segunda pessoa, só em formas conhecidas', async () => {
    const { toRecipientVoice } = await import('../domain/voice');
    const cases: [string, string][] = [
      ['validar com o usuário amanhã', 'validar com você amanhã'],
      ['Com a usuária, testamos o acesso', 'Com você, testamos o acesso'],
      ['o teste do usuário', 'o seu teste'],
      ['as permissões do usuário', 'as suas permissões'],
      ['a senha da usuária', 'a sua senha'],
      ['Aguardando teste do usuário', 'Aguardamos seu teste'],
      ['Aguardando a resposta do usuário', 'Aguardamos a sua resposta'],
      ['testamos a conta dele', 'testamos a sua conta'],
      ['liberado o acesso dela', 'liberado o seu acesso'],
      ['aguardando teste do usuário', 'aguardamos seu teste'],
      ['enviado pelo usuário', 'enviado por você'],
      ['retornar ao usuário', 'retornar a você'],
    ];
    for (const [from, to] of cases) expect(toRecipientVoice(from).text, from).toBe(to);
  });

  it('não converte quando "usuário" é seguido de nome próprio nem palavras fora da lista', async () => {
    const { toRecipientVoice } = await import('../domain/voice');
    for (const t of ['com o usuário João', 'o teste do usuário Pedro', 'a fila do usuário', 'o servidor dele', 'o setor dela']) {
      expect(toRecipientVoice(t), t).toEqual({ text: t, changes: [] });
    }
  });

  it('no texto gerado ao usuário, ele passa a ser "você"; ao gestor ou no estilo estruturado, não', () => {
    const c = {
      summary: 'acesso negado à pasta',
      actions: ['validei as permissões do usuário', 'Planejado: testar com o usuário amanhã'],
      pendingItem: 'aguardando teste do usuário',
    };
    const u = gen('progress_update', c, { recipient: 'user' });
    expect(u.text).toContain('validamos as suas permissões');
    expect(u.text).toContain('vamos testar com você amanhã');
    expect(u.text).toContain('Aguardamos seu teste');
    const m = gen('progress_update', c, { recipient: 'manager' });
    expect(m.text).toContain('permissões do usuário');
    expect(m.text).toContain('com o usuário');
    const s = gen('progress_update', c, { recipient: 'user', style: 'structured' });
    expect(s.text).toContain('Validei as permissões do usuário');
  });

  it('o aviso informa a troca de "o usuário" para "você"', () => {
    const r = gen('progress_update', { summary: 'x', actions: ['testei com o usuário'] }, { recipient: 'user' });
    expect(r.warnings.find((w) => w.code === 'voice_adjusted')?.message).toContain('"com o usuário" para "com você"');
  });

  it('encerramento: a confirmação fala com a pessoa; ao gestor continua em terceira pessoa', () => {
    const c = { summary: 'impressora', actions: ['reinstalei o driver'], observedResult: 'impressão ok', userConfirmation: 'yes' as const };
    expect(gen('closure_resolved', c, { recipient: 'user' }).text).toContain('Você confirmou a solução.');
    expect(gen('closure_resolved', c, { recipient: 'manager' }).text).toContain('O usuário confirmou a solução.');
  });

  it('seções de fatos e de próximos passos formam parágrafos; listas continuam separadas', () => {
    const r = gen('progress_update', { summary: 'lentidão', actions: ['limpei o cache'], observedResult: 'melhorou', pendingItem: 'acompanhar', expectedAction: 'avisar se voltar' }, { recipient: 'user' });
    const paras = r.text.split('\n\n');
    expect(paras.some((p) => p.includes('Resumo') && p.includes('Até aqui') && p.includes('O que observamos'))).toBe(true);
    const list = gen('progress_update', { summary: 'lentidão', actions: ['limpei o cache', 'Limpeza do disco', 'x'], observedResult: 'melhorou' }, { recipient: 'user' });
    expect(list.text).toMatch(/\n1\. /);
  });
});
