import type { DraftClass } from '../../config/draft-rules';

/**
 * Anotações fictícias, escritas à parte do corpus de treino, com a classe esperada de cada trecho (em ordem).
 * Servem para medir o classificador do rascunho livre. Dados fictícios; nenhum chamado real.
 * Atenção: o analista real escreve de outro jeito. Esta medida é um piso técnico, não a taxa de acerto em produção.
 */
export interface DraftEvalCase {
  note: string;
  expected: DraftClass[];
}

export const DRAFT_EVAL: DraftEvalCase[] = [
  {
    note: 'usuário sem acesso ao sistema de ponto desde segunda.\nresetei a senha e testei o login.\nlogin ok no meu teste.\naguardando o usuário confirmar.',
    expected: ['summary', 'action', 'result', 'pending'],
  },
  {
    note: 'impressora do financeiro não imprime. limpei a fila de impressão. reinstalei o driver. continua sem imprimir. vou trocar o cabo amanhã.',
    expected: ['summary', 'action', 'action', 'result', 'action'],
  },
  {
    note: 'cliente relata erro ao abrir o outlook\nqual mensagem aparece?\nacontece em outro computador?\nprecisamos do print da tela',
    expected: ['summary', 'question', 'question', 'expected'],
  },
  {
    note: 'solicitação de instalação do pacote office no notebook novo\ninstalei o pacote\nverifiquei as licenças\ntudo funcionando normalmente',
    expected: ['summary', 'action', 'action', 'result'],
  },
  {
    note: 'conta bloqueada após tentativas de login\ndesbloqueei a conta no AD\no usuário precisa trocar a senha no primeiro acesso\npendente retorno do usuário',
    expected: ['summary', 'action', 'expected', 'pending'],
  },
  {
    note: 'wi-fi cai na sala 2. troquei o ponto de acesso. a rede ficou estável no teste. falta acompanhar por dois dias.',
    expected: ['summary', 'action', 'result', 'pending'],
  },
  {
    note: 'gestor pede liberação do site de fornecedor\nliberei no proxy\nfavor testar o acesso e responder',
    expected: ['summary', 'action', 'expected'],
  },
  {
    note: 'usuária não consegue salvar na pasta da rede\nconferi as permissões\nmesmo erro de permissão\nencaminhar para a infraestrutura',
    expected: ['summary', 'action', 'result', 'expected'],
  },
  {
    note: 'monitor não é reconhecido pelo computador\ntroquei o cabo hdmi\no monitor ainda não é detectado\naguardando peça de reposição',
    expected: ['summary', 'action', 'result', 'pending'],
  },
  {
    note: 'teams sem câmera nas reuniões\nhabilitei a câmera nas configurações\no problema não ocorre mais\nconfirmar com o usuário se voltou a funcionar',
    expected: ['summary', 'action', 'result', 'expected'],
  },
  {
    note: 'relato de lentidão no sistema financeiro\nquando o problema começou?\nacontece em todos os horários?\naguardando resposta do usuário',
    expected: ['summary', 'question', 'question', 'pending'],
  },
  {
    note: 'notebook reinicia sozinho\natualizei a bios\nreiniciou duas vezes durante o teste\nvamos substituir a bateria',
    expected: ['summary', 'action', 'result', 'action'],
  },
];

/** Anotações mais bagunçadas: abreviações, sem verbo claro, mistura de assuntos. Medem a robustez, não o caso feliz. */
export const DRAFT_EVAL_HARD: DraftEvalCase[] = [
  {
    note: 'SAP lento\nliguei pro usuário às 10h\nele disse que travou de novo\nreboot feito\nacompanhar até sexta',
    expected: ['summary', 'action', 'result', 'action', 'pending'],
  },
  {
    note: 'acesso negado na pasta RH\nadicionei o usuário no grupo\nagora abre\nobs: usuário novo no setor',
    expected: ['summary', 'action', 'result', 'summary'],
  },
  {
    note: 'não imprime\nfila travada\nlimpei a fila\nimprimiu',
    expected: ['summary', 'result', 'action', 'result'],
  },
  {
    note: 'pedido de nova senha do portal\ngerada senha temporária\nusuário deve trocar no primeiro login',
    expected: ['summary', 'action', 'expected'],
  },
  {
    note: 'internet lenta no 2º andar\ntestei com cabo, velocidade normal\nwifi com problema\nencaminhar para redes',
    expected: ['summary', 'action', 'result', 'expected'],
  },
  {
    note: 'bloqueio no firewall\nregra criada\nteste ok\nfalta o usuário validar',
    expected: ['summary', 'action', 'result', 'pending'],
  },
];

/**
 * Anotações do estudo de IA (docs/AVALIACAO-RASCUNHO.md), escritas antes do treino atual e deixadas fora dele.
 * Quem escreveu o corpus de treino já conhecia estas anotações, mas elas não entram no treino nem serviram para
 * escolher pesos. Não use para calibrar: perde o valor de medida.
 */
export const DRAFT_EVAL_STUDY: DraftEvalCase[] = [
  { note: "user ligou dizendo q o teams n abre\nremovi e botei de novo\nsegue fechando sozinho\nmandei pro N2", expected: ['summary', 'action', 'result', 'action'] },
  { note: "nobreak do caixa 3 apitando\nbateria velha\npeça comprada\nchega sexta", expected: ['summary', 'result', 'action', 'pending'] },
  { note: "Colaboradora nova do RH, precisa de e-mail e pasta\nconta criada\npasta mapeada no notebook\nela já acessou tudo", expected: ['summary', 'action', 'action', 'result'] },
  { note: "sistema de crédito fora do ar pra agência inteira\nreiniciamos o serviço de aplicação\nvoltou às 14h20\nfornecedor ficou de mandar a causa", expected: ['summary', 'action', 'result', 'pending'] },
  { note: "token do banco não valida\nhorário do celular estava errado\nacertei a hora automática\nvalidou de primeira", expected: ['summary', 'result', 'action', 'result'] },
  { note: "excel trava na planilha de metas\ntem 80 mil linhas com fórmula\npedi pra ela mandar uma cópia\nsem a cópia não consigo simular", expected: ['summary', 'result', 'action', 'pending'] },
  { note: "VPN derruba a cada 10 minutos\nem casa usa wifi ou cabo\nsó cai na VPN ou a internet toda\nmandar print do erro quando cair", expected: ['summary', 'question', 'question', 'expected'] },
  { note: "mouse sem fio falhando\npilha nova colocada\nmesma falha\ntroca do equipamento vai pro almoxarifado amanhã", expected: ['summary', 'action', 'result', 'action'] },
  { note: "bitlocker pediu chave de recuperação no boot\nrecuperada no portal e digitada junto com ele\nwindows subiu normal\nele vai observar até quarta", expected: ['summary', 'action', 'result', 'pending'] },
  { note: "gerente quer relatório de impressão do mês\nextraí do servidor\narquivo tá na pasta da área\ngostaria q ela conferisse os totais", expected: ['summary', 'action', 'result', 'expected'] },
  { note: "celular corporativo não sincroniza agenda\nconta removida e adicionada\nagenda apareceu mas contatos não\nvou ver com o pessoal do exchange", expected: ['summary', 'action', 'result', 'action'] },
  { note: "ramal 4032 mudo\ncabo rompido atrás da mesa\npassamos cabo novo\nlinha voltou\nassinar a ordem de serviço, por gentileza", expected: ['summary', 'result', 'action', 'result', 'expected'] },
  { note: "usuário diz que sumiram arquivos da área de trabalho\nestava logado com perfil temporário\ncorrigi o perfil no registro\narquivos de volta\npreciso que ele confira se tá tudo lá", expected: ['summary', 'result', 'action', 'result', 'expected'] },
  { note: "certificado A3 vencido\nrenovação é com o fornecedor\nsem previsão ainda\nele já abriu protocolo?", expected: ['summary', 'pending', 'pending', 'question'] },
];

/**
 * Anotações fictícias escritas por outro autor (Qwen3-8B, rodado localmente em 24/12/2026), para a medida não depender
 * só do estilo de quem escreveu o treino. As classes foram conferidas à mão antes de medir; trecho ambíguo saiu.
 * Fora do treino, mas os erros da primeira medida (40 de 62) orientaram regras e exemplos novos: hoje só mede regressão.
 */
export const DRAFT_EVAL_OTHER_AUTHOR: DraftEvalCase[] = [
  { note: "usuario nao consegue acessar o erp desde ontem\ntentei redefinir senha e verificar link de acesso\nnão resolveu problema de login\nvou verificar se há falha no servidor", expected: ['summary', 'action', 'result', 'action'] },
  { note: "usuário relatou que o leitor de crachá não está reconhecendo os crachás\nchamamos o fornecedor para verificar a configuração do leitor\no leitor estava com firmware desatualizado\naguardamos a atualização do firmware para resolver o problema", expected: ['summary', 'action', 'result', 'pending'] },
  { note: "a câmera não está reconhecendo o movimento\nfoi verificado o funcionamento do sensor\no problema persiste mesmo após a reinicialização\naguardamos a resposta do fornecedor sobre a substituição\né necessário confirmar se o cabo de alimentação está conectado", expected: ['summary', 'action', 'result', 'pending', 'expected'] },
  { note: "email devolvido pelo provedor, sem resposta do destinatário\nverificamos a entrega do e-mail e confirmamos que não foi aberto\nsolicita-se ao cliente que valide o endereço de e-mail fornecido\naguardamos a confirmação para reenviar o conteúdo com segurança", expected: ['summary', 'action', 'expected', 'pending'] },
  { note: "usuário reclamou de disco cheio no notebook\ntentei liberar espaço com limpeza de arquivos temporários\nnão deu certo, ainda tem 90% de uso\nprecisa apagar dados antigos ou fazer backup\nvocê tem backup dos arquivos importantes?", expected: ['summary', 'action', 'result', 'expected', 'question'] },
  { note: "usuário precisa de assinatura digital\nconfigurar certificado no sistema\ncertificado não está reconhecido\naguardar resposta do provedor\nvalidar dados do usuário", expected: ['summary', 'action', 'result', 'pending', 'action'] },
  { note: "usuário reclamou de app travar no celular\ntentei reiniciar o app mas não funcionou\nparece ser problema de atualização pendente", expected: ['summary', 'action', 'result'] },
  { note: "relatório não está gerando corretamente\ntentamos verificar a configuração do sistema\ndados não estão sendo filtrados conforme esperado\naguardamos resposta do suporte da base de dados\nverifique se os parâmetros de filtragem estão corretos", expected: ['summary', 'action', 'result', 'pending', 'expected'] },
  { note: "a filial relatou intermitência na internet durante a manhã\njá foi verificado o roteador principal e a conexão com o provedor\na velocidade está dentro do esperado, mas há instabilidades em certos horários\naguardamos a resposta do provedor sobre a causa da instabilidade\npedimos que a filial mantenha um registro das falhas para análise futura", expected: ['summary', 'action', 'result', 'pending', 'expected'] },
  { note: "o usuário tá reclamando que o antivírus bloqueia o programa dele\njá verificamos se o programa está na lista de exceções do antivírus\nnão está, então precisamos adicionar manualmente\nvou criar um ticket pra adicionar o programa na lista de exceções\naguardamos a confirmação do técnico pra fechar o caso\npedimos pra o usuário testar novamente depois da alteração", expected: ['summary', 'action', 'result', 'action', 'pending', 'expected'] },
  { note: "login do colaborador desligado não está funcionando\nchamamos o suporte de acesso\nnão há resposta do técnico\naguardamos retorno do técnico\nverificamos novamente amanhã", expected: ['summary', 'action', 'pending', 'pending', 'action'] },
  { note: "usuario relata scanner nao reconhece etiquetas\nchamamos tecnico para verificar cabos e conexoes\ntecnico descobre cabo de alimentacao solto\nprecisa aguardar substituicao do cabo\nusuario deve verificar se tudo esta funcionando", expected: ['summary', 'action', 'result', 'pending', 'expected'] },
  { note: "chamei o suporte da empresa de software para verificar a licença\neles confirmaram que a licença está válida até dezembro\nmas não conseguiram identificar o modelo exato do produto\nvou enviar um e-mail solicitando mais informações", expected: ['action', 'result', 'result', 'action'] },
  { note: "arquivo foi apagado e não está no backup\nbackup foi verificado e confirmado que o arquivo não está presente", expected: ['summary', 'result'] },
];

/**
 * Segunda leva do mesmo autor externo, gerada e rotulada depois de o treino e as regras estarem fechados. É a medida
 * mais honesta que temos. Não use para calibrar: se os erros daqui virarem regra, gere outra leva.
 */
export const DRAFT_EVAL_UNSEEN: DraftEvalCase[] = [
  { note: "usuario reclamou de internet lenta na filial\nchamamos o suporte da operadora pra verificar\nconexao foi normalizada depois de 30 minutos\nprecisamos aguardar resposta do cliente sobre o custo", expected: ['summary', 'action', 'result', 'pending'] },
  { note: "usuario compartilhou planilha com todos da equipe\nnão viu alterações após 24 horas\npreciso verificar se alguém editou\nvocê pode confirmar se a planilha foi atualizada?", expected: ['summary', 'result', 'action', 'question'] },
  { note: "certificado de ssl vencido, impacta segurança da aplicação\nverificando data de validade e protocolo em uso\nnecessário revalidar certificado antes do próximo dia 1\nrecomenda-se contato com provedor de ssl para renovação", expected: ['summary', 'action', 'pending', 'expected'] },
  { note: "usuário relatou que o headset não emite som durante as chamadas\nverificamos a conexão do dispositivo e o volume do sistema\nnão há falhas no hardware, mas o driver do áudio está desatualizado\npedimos que o usuário atualize o driver do áudio no site do fabricante\naguardamos a atualização e a confirmação do funcionamento", expected: ['summary', 'action', 'result', 'expected', 'pending'] },
  { note: "usuário esqueceu a senha e tá reclamando do sistema\nvamos redefinir a senha via portal de autenticação\nsenha foi alterada com sucesso, mas usuário não consegue acessar\nprecisamos verificar se o token foi gerado corretamente\nconfirme se você recebeu o código por e-mail ou sms", expected: ['summary', 'action', 'result', 'action', 'expected'] },
  { note: "sistema de rh não está respondendo\nverificando conexão na rede\nservidor parece estar sobrecarregado\naguardando resposta do suporte do servidor\nreiniciar serviço em 15 minutos\nprecisa confirmar se está acessível", expected: ['summary', 'action', 'result', 'pending', 'action', 'expected'] },
  { note: "monitor piscando sem parar\nchamamos o suporte remoto\nnão detectamos problemas no hardware\nprecisamos de acesso ao sistema\nverifique se o driver esta atualizado", expected: ['summary', 'action', 'result', 'pending', 'expected'] },
  { note: "usuario não consegue acessar a pasta de rede do setor financeiro\njá verificamos a permissão de leitura e escrita do usuário\nnão há erro de conexão com o servidor\nprecisamos confirmar se o caminho da pasta foi alterado recentemente\nvocê pode verificar se o endereço da pasta está correto?", expected: ['summary', 'action', 'result', 'action', 'question'] },
  { note: "usuario relatou que notebook novo não ligava\nverificamos conexão elétrica e fonte de alimentação\naparelho acendeu mas tela ficou preta\nsolicita envio de fotos do problema para análise\naguardamos resposta do cliente para prosseguir", expected: ['summary', 'action', 'result', 'expected', 'pending'] },
  { note: "usuario relatou erro na impressão da nota fiscal\nverificamos que o problema está no sistema de emissão\na nota foi reemitida com sucesso após ajuste no servidor\naguardamos confirmação do cliente sobre a correção", expected: ['summary', 'result', 'result', 'pending'] },
];
