# Avaliação do rascunho livre (opção B)

## O que é
O analista cola uma anotação bruta; a extensão a divide em trechos e sugere o campo de cada um (contexto, ação feita, ação planejada, resultado, pendência, ação esperada, pergunta). O analista confere e corrige antes de qualquer campo ser preenchido. O texto colado não é guardado.

## Como funciona
1. **Divisão**: uma linha ou frase por trecho, sem marcadores de lista (`segmentDraft`).
2. **Decisões fixas**: pergunta (interrogação ou palavra interrogativa) e ação ainda por fazer ("vou", "vamos", "planejado") nunca são reclassificadas pelo modelo. Ação sugerida no infinitivo ("trocar o cabo") ou para amanhã também sai como planejada, nunca como feita.
3. **Sinais**: cada trecho vira uma lista de sinais: as palavras, as terminações (o fim do verbo diz se algo foi feito, constatado ou pedido, mesmo em palavra nunca vista), a posição na anotação e as regras de `config/draft-rules.ts`.
4. **Classificador pequeno** (`config/draft-model.json`, cerca de 83 KB, 20 KB comprimido): regressão logística treinada de forma reprodutível por `trainDraftModel` a partir de anotações inteiras rotuladas (`scripts/data/draft-notes.txt`) e de 165 trechos soltos (`scripts/data/draft-corpus.json`), tudo fictício. O peso das regras também sai do treino.
5. **Aprendizado com as suas correções** (opt-in, o mesmo interruptor do aprendizado de redação): contagens `fix.<origem>.<destino>` viram um viés pequeno (máximo de 2 pontos, só com saldo mínimo de 3 correções), que desempata sem vencer um trecho claro.

## Medida atual (24/12/2026, dados fictícios)

| Conjunto | Trechos | Antes | Agora |
|---|---|---|---|
| Segunda leva de outro autor (Qwen3-8B), gerada depois de fechar treino e regras | 47 | 28 (60%) | **39 (83%)** |
| Anotações do estudo de IA, fora do treino | 58 | 29 (50%) | 44 (76%) |
| Primeira leva de outro autor (os erros dela orientaram ajustes) | 62 | 31 (50%) | 56 (90%) |
| Anotações antigas, escritas à parte do corpus | 48 | 48 (100%) | 46 (96%) |
| Anotações bagunçadas antigas | 24 | 21 (87,5%) | 21 (87,5%) |

A primeira medida na leva inicial de outro autor foi 40 de 62 (65%): o treino não conhecia "aguardamos", "pedimos que" nem "verifique". Regras e exemplos foram completados, e por isso esse conjunto deixou de ser medida isenta. A segunda leva foi gerada depois, sem novo ajuste.

O aviso "Revise" ajuda: somando o conjunto do estudo e a segunda leva, a sugestão sem aviso acertou 71 de 78 (91%) e a sugestão com aviso, 12 de 27 (44%).

Erros que continuam: gerúndio ("verificando a conexão") lido como resultado, pendência sem palavra de espera ("chega sexta", "sem a cópia não consigo simular") e constatação que começa com verbo da equipe ("verificamos que o problema está no sistema").

## Por que esses números não bastam
- Tudo é fictício. As anotações de treino foram escritas por um só autor (eu, o assistente), que já conhecia o conjunto do estudo, e as de outro autor vieram de um modelo de linguagem, mais formal do que um analista com pressa.
- São conjuntos pequenos: em 47 trechos, um erro a mais ou a menos muda a taxa em 2 pontos.
- Não há anotações reais. Siglas e nomes internos da equipe podem derrubar o acerto. A medida que decide é a do piloto.

## O que torna isso seguro mesmo errando
- Nada preenche o formulário sem a conferência do analista; trechos de baixa confiança são marcados como "Revise".
- A anotação passa pela detecção de dados sensíveis antes de ser dividida, e dado que bloqueia a geração impede a divisão.
- O formulário nunca é sobrescrito: o conteúdo novo entra depois do que já existe.
- A geração do texto final segue exatamente as mesmas regras de sempre (dados sensíveis, prazo, compromisso implícito, voz da equipe).

## Como medir no piloto (14 dias)
1. Ligar o aprendizado em Configurações.
2. Ligar também os contadores de uso: eles registram `draft_split` (anotações divididas) e `draft_apply` (formulários preenchidos).
3. As correções ficam no aprendizado (`fix.*`), que hoje não é exportado em arquivo. Para o piloto, a leitura é indireta: se `draft_split` for muito maior que `draft_apply`, os analistas estão desistindo depois de ver a divisão. Exportar as chaves `fix.*` é um passo pequeno a incluir se o piloto confirmar o valor da função.
4. Meta sugerida: pelo menos 70% das divisões chegam a preencher o formulário (`draft_apply` sobre `draft_split`). Abaixo de 50%, o rascunho livre atrapalha mais do que ajuda e deve voltar ao desenho.

## Dados reais anonimizados
Para treinar de fato com a linguagem da equipe, o corpus precisa de anotações reais anonimizadas. Isso exige autorização de privacidade da organização e remoção de nomes, matrículas, hosts e dados de acesso. Até lá, o modelo é um ponto de partida genérico.
