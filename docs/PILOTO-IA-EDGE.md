# Piloto da sugestão de redação com a IA do Edge

Objetivo: descobrir, com 10 anotações reais anonimizadas, se a sugestão da IA do Edge deixa o texto melhor sem mudar o que o analista informou. A função vem desligada e só aparece com a política `aiWriting` em `edge`.

## 1. Requisitos do computador
Fonte: [Prompt API no Edge](https://learn.microsoft.com/microsoft-edge/web-platform/prompt-api), página de 23/11/2026. A API ainda é prévia para desenvolvedores e pode mudar.

- Edge 158 ou mais novo, em Windows 10 ou 11 (ou macOS 13.3 ou mais novo).
- 20 GB livres no disco do perfil do Edge e 3 GB de memória de vídeo. O Edge apaga o modelo se sobrarem menos de 5 GB.
- Rede sem limite de dados para o primeiro download, feito pelo próprio Edge.
- "On-device AI" ligada nas configurações do Edge, em Copilot e IA.
- As políticas do Edge não podem bloquear o modelo: `GenAILocalFoundationalModelSettings` precisa estar ausente ou em `0`, e `ComponentUpdatesEnabled` não pode estar desligada.

## 2. Preparar uma máquina de teste
1. Instale a versão 1.0.0.8 ou mais nova da extensão pelo zip instalável. O ID em `edge://extensions` deve ser `khilafnebmdhmlpkajikadidlgbcepdn`.
2. Em `edge://flags`, procure "Prompt API", escolha Enabled e reinicie o Edge.
3. Em `edge://on-device-internals`, confira se "Device performance class" está em Medium ou acima.
4. Defina a política da extensão. No Prompt de Comando como administrador (se o ID for outro, troque nos comandos):

```
reg add "HKLM\SOFTWARE\Policies\Microsoft\Edge\3rdparty\Extensions\khilafnebmdhmlpkajikadidlgbcepdn\policy" /v aiWriting /t REG_SZ /d edge /f
```

5. Em `edge://policy`, clique em "Recarregar políticas" e confira se `aiWriting` aparece com o valor `edge`. Feche e abra o painel da extensão.
6. Gere um texto. Abaixo da prévia aparece "Preparar a IA". Clique e espere o download terminar.
7. O botão passa a ser "Sugerir redação com IA".

Se aparecer "não está disponível neste computador", refaça os passos 2 e 3 e os requisitos da seção 1. A leitura da política foi testada em Chromium; o caminho do registro no Edge ainda precisa ser confirmado nesta máquina.

Para desligar, apague o valor e recarregue as políticas:

```
reg delete "HKLM\SOFTWARE\Policies\Microsoft\Edge\3rdparty\Extensions\khilafnebmdhmlpkajikadidlgbcepdn\policy" /v aiWriting /f
```

## 3. As 10 anotações
- Use anotações reais de tipos diferentes, já sem nome, matrícula, telefone, e-mail, nome de máquina, endereço IP e número de chamado.
- Guarde o arquivo em pasta interna. **Este repositório é público: nenhuma anotação real entra aqui.**

## 4. Leitura
Para cada anotação, gere o texto, peça a sugestão e preencha uma linha. Quem lê não deve ser quem escreveu a anotação.

| Nº | Tipo | Melhor: IA, extensão ou igual | A IA mudou o sentido? (sim ou não) | Frases recusadas pela trava | Alguma recusa foi injusta? | Segundos até a sugestão |
|---|---|---|---|---|---|---|
| 1 | | | | | | |

A prévia mostra o motivo de cada frase recusada. Se a IA mudar o sentido e a trava deixar passar, anote a frase com dados trocados: ela vira caso de teste.

## 5. Critério
- **Segue:** o texto da IA é melhor em pelo menos 7 das 10 e nenhum muda o sentido.
- **Ajusta e repete com 10 anotações novas:** de 4 a 6 melhores, ou uma recusa injusta frequente.
- **Para:** qualquer mudança de sentido que passe pela trava volta a função para revisão antes de novo uso. Menos de 4 melhores encerra o piloto com este modelo.

Com os contadores ligados, `scripts/analyze-usage.mjs` mostra quantos pedidos houve e quantas sugestões foram usadas ou desfeitas, sem nenhum texto.

## 6. O que saber antes de ampliar
- O modelo roda no computador, segundo a documentação da Microsoft. A extensão continua sem rede e sem permissão nova.
- A documentação do Edge não cita o português entre idiomas avaliados. Por isso a leitura humana é o que decide.
- A Microsoft atribui a quem oferece a função o dever de cumprir regras de identificação de conteúdo feito por IA. A organização decide se o texto enviado ao usuário precisa desse aviso.
- Exigir uma opção em `edge://flags` serve para teste, não para a equipe toda. Ampliar depende de a API sair da prévia.
