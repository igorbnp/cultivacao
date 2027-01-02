# RPG textual 0.3 — arquitetura da candidata

A candidata é uma continuidade do motor integral experimental recuperado de `4b21f91172b231ac5ac8611536f87f6450395db3`, não a versão incremental 0.1 nem o mapa 0.2. Usa um núcleo único para decisões, relógio, matéria e personagens. As duas cosmologias são escolhidas na gênese e não se convertem por rank. A órbita espacial e números demográficos não significam que cada habitante foi individualizado.

## Autoridades e fronteiras

- `game/engine/integral-world.mjs`: população, recursos, dia canônico, trânsito e eventos. `integral-locality.mjs`: estoque regional residual e sítios materializados, disjuntos, sem duplicar pessoas. Coortes nomeadas pertencem à população modelada.
- `integral-engine.mjs`: scheduler de dois protagonistas, ações gramaticalmente válidas, preparação, execução, commit, recibo e journal encadeado. O relógio avança somente através de afazeres reais; não há relógio do narrador ou do subsistema de família.
- `integral-society.mjs` e módulos de domínio: papéis locais, conhecimento adquirido, relações, trabalho pago, cultivo, instituições, pesquisa e oficinas. Extensões integradas são chamadas pelo mesmo scheduler; não introduzem um segundo inventário, um segundo mundo ou mutação a partir de prosa.
- `game/store.mjs`: unidade de persistência atômica local; o estado JSON validado pelo motor continua canônico. Receipts e revisão não substituem a prova física de energia/durabilidade em outra máquina. Ver contrato de armazenamento.
- `game/session.mjs` e `game/play.mjs`: jogador escreve intenção; proposta offline ou por modelo local explícito; vista restrita ao controlador; confirmação deliberada; store efetiva somente ações autorizadas pelo motor. Livre expressão não significa que a IA possa criar moeda, conhecimento, pessoas ou efeitos canônicos. Consulta não altera tempo. Uma proposta inválida não vira ação mais próxima.

## Compatibilidade

O produto textual é separado dos saves do mapa 0.2 e da versão 0.1. Saves integrais V6 preservados são importáveis somente quando o motor consegue validar exatamente o snapshot e o journal. A adoção da nova semântica é para ações futuras; não inserir exames retroativos ou reatribuir origens de relações antigas. Preservar cópia original e comparação de digest. O modo de atualização é explícito; uma campanha já criada não muda de cosmologia.

## Regra de produto

Critérios de profundidade: vida mortal jogada, subsistência com custódia, conhecimento situado, aprendizagem consequente, atividade de instituição com consentimento e calendário próprios, trajetórias distintas, continuidade após fechamento/reabertura, custo material e consequência observável para autoridade e deslocamento. Uma prova de mecanismo com personagem previamente qualificado não é uma trajetória de ascensão. Uma trajetória de 30 dias não prova eras, impérios ou uma guerra final. Os relatórios de verificação devem discriminar essas evidências.

Escala macro proposta: preservar a referência diária no intervalo de sobreposição; só adotar salto temporal após equivalência de fluxo, memória, eventos de parada e identidade em seeds independentes. Não substituir simulação por multiplicação do tempo. Milhões de anos no motor integral, diplomacia de escala cósmica, conflito de impérios, IA real local e criatividade composicional geral continuam objetivos e não são automaticamente certificados por testes menores.
