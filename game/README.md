# Cultivação — ponto de entrada textual (candidato integrado)

A partida é uma história **regida pelo motor**, não um roteiro gerado em que o
narrador pode inventar uma recompensa. O texto identifica possibilidades que o
personagem conhece; o motor é a fonte do resultado, custo, presença e tempo.

## Jornada inicial

Requer Node.js 24+ em sistema POSIX, com SQLite incluído em Node. Sem dependências
de terceiros, sem saldo externo e sem conexão de IA por padrão.

Criar a primeira partida no local privado padrão:

```sh
node game/play.mjs --new --genre xianxia
```

Retomar a mesma:

```sh
node game/play.mjs --resume --modo solo
```

Para outra campanha, crie um diretório **fora do clone do Git** e que só seu
usuário possa acessar, então escolha um nome distinto:

```sh
mkdir -p -m 700 "$HOME/.local/share/cultivacao/saves"
node game/play.mjs --new --save "$HOME/.local/share/cultivacao/saves/cosmos.sqlite" --genre xuanhuan
```

A origem padrão é 16 anos de vida decorrida no mundo; ajuste
`--seed` ou `--prologue-years` **ao criar**. O gênero escolhe a estrutura
particular do mundo na origem, não troca o gênero de um save.

No primeiro cenário Xianxia (seed 20270103), por exemplo, você pode digitar `Quero conversar com meu pai para aprender cerâmica` (a identidade só é resolvida se esse parentesco estiver conhecido) ou
`conversar com Lin Bo sobre aprender o ofício`, confirmar `SIM`, e depois
`aprender com Lin Bo por 30 dias`. A presença, o consentimento, os recursos e
as necessidades reais valem sempre. O mestre pode cansar antes dos 30 dias: leia o pagamento e os dias efetivos no diário e escolha outro trabalho, descanso ou retorno posterior. Outro cenário pode não oferecer esse mestre.
`SIM` confirma somente a ação que acabou de ser apresentada. A previsão não é
promessa de sucesso. `:cancelar` não passa tempo.

### Origem histórica: dois grandes clãs

O cenário preparado permite começar como patriarca de um grande clã, sem
fingir ter conquistado esse poder em campanha anterior. A origem padrão é Xianxia,
com seed fixa, personagens veteranos, clãs em mundos diferentes, 32 territórios
de pavilhões licenciados por dois governos por lado (não soberania), 2.000.000
afiliados em coortes **mais** 10.240 NPCs nomeados por clã, ou 2.010.240
afiliados ao todo por clã. O perfil histórico de 15 módulos permanece o padrão;
não é preciso gerar/importar JSON intermediário.

```sh
mkdir -p -m 700 "$HOME/.local/share/cultivacao/saves"
node game/play.mjs --new --scenario two-great-clans --save "$HOME/.local/share/cultivacao/saves/dois-clas.sqlite"
```

Para começar com **todos os 19 módulos disponíveis nesta versão**, escolha
o perfil integral explicitamente, com um save novo. Nenhuma opção adicional
de módulo é necessária:

```sh
node game/play.mjs --new --scenario two-great-clans --full-simulation --modo rival --save "$HOME/.local/share/cultivacao/saves/clas-integral.sqlite"
```

Acrescente `--genre xuanhuan` e escolha outro save para a cosmologia material.
O perfil integral inclui os 15 módulos históricos, mérito regional, séries
ficcionais voluntárias, recuperação de NPCs e resiliência material de seus
meios de vida. A provisão e recuperação têm custos reais, não são garantia de
sobrevivência. `--full-simulation` é uma opção **só de criação**, não uma
migração de campanhas existentes. Para acelerar um teste, acrescente
`--scenario-named 128`; isso reduz apenas os NPCs nomeados, não as coortes.

Na criação em modo rival, a opção integral já declara a autorização de
resposta às séries naquela sessão. Para retomar o save integral em rival,
declare o modo e a opção explícita de séries novamente, sem repetir o perfil:

```sh
node game/play.mjs --resume --modo rival --rivalry-series --save "$HOME/.local/share/cultivacao/saves/clas-integral.sqlite"
```

Dupla (padrão) e elenco também podem criar e retomar esse perfil. O modo solo
simples não oferece decisões independentes de série e não aceita a criação
pelo perfil integral. O perfil não aciona IA externa, não garante conflito,
não altera o modo mortal comum nem prova milhões de anos de jogo.

O modo padrão **deste cenário** é dupla: escolha a sua ação, confirme, use
`:ator q` para escolher pelo outro protagonista e confirme. O relógio só
avança quando as decisões reais necessárias permitem. A rivalidade inicial
não concede contato, autorização de viagem, guerra ou vitória automática.
Digite `ver clã` para consultar os pavilhões próprios e seus relatórios datados;
`ver missões`, `ver portais`, `ver geopolítica`, `ver família` e `:acoes` mostram
outros sistemas. Relatos antigos não são visão ao vivo do território distante.
`:detalhes` expõe os dados brutos da projeção própria.

Retome a partida existente sem repetir a opção de cenário:

```sh
node game/play.mjs --resume --modo dupla --save "$HOME/.local/share/cultivacao/saves/dois-clas.sqlite"
```

O modo rival automatiza o segundo protagonista. Grandes líderes usam política
própria de custódia, continuidade, mérito cívico e diplomacia, não duelo
automático; consulte [RIVAL-PLANNER.md](RIVAL-PLANNER.md). Não é garantia de
vitória, passagem, autoridade ou competência estratégica universal.
Séries ficcionais opcionais exigem `--rivalry-series` também em cada retomada
no modo rival. O jogador confirma a própria proposta e cada rodada; o outro
pode aceitar uma rodada ou retirar-se segundo condição, conhecimento local,
admissão e promessas vigentes. A política não cria novos convites hostis.
O modo solo simples permanece sem séries; dupla ou elenco permitem decidir
cada participante manualmente.
Use `--modo elenco` para controle explícito de personagens convidados. A
opção de tamanho `--scenario-named 128` reduz somente os NPCs individuais
(128 a 20.000 por clã), mantendo as coortes, útil para teste rápido. A escala
padrão pode consumir memória/tempo substanciais: aguarde a mensagem de origem
gravada e os recibos. A opção nunca substitui uma partida existente, não
aceita importação nem retomada e não muda a origem mortal comum. Seed e prólogo
são fixos neste cenário histórico. Para jogar em Xuanhuan, acrescente
`--genre xuanhuan` ao comando de criação acima, com um caminho de save distinto.
A paisagem e a economia são geradas pela ecologia Xuanhuan, as instituições
adotam perfis de pactos, institutos e irmandades, e a exploração envolve veios,
refino e matrizes materiais em vez do ritmo sazonal de fontes espirituais.
As regras compartilhadas de parentesco, transporte e custódia permanecem.
`examinar veios` é a primeira pesquisa local, não garante depósito capaz de
sustentar refino/matriz; será preciso verificar o terreno encontrado.
O gênero de um save já criado não pode ser convertido.

Prova focada: `node --test game/scenario.test.mjs` cria realmente uma origem
menor de 128 nomeados e 2M agregados por clã, verifica custódia, distância e
projeção, executa decisões de ambos até o dia 1, confirma os 15 marcadores no
journal, reabre o SQLite e recusa sobrescrita. A variante Xuanhuan passa por uma
exploração de veio de verdade até o dia 3, encontra grau 1 e não permite
refino/matriz naquele lugar; a variante Xianxia mantém o hash original de
gênese e o motor recusa ações fora do gênero. Os testes adicionais do perfil integral verificam os 19 marcadores no
journal em ambos os gêneros após duas decisões reais de um dia, retomada
exata sem repetir o perfil e recusa de uso em save existente. Este teste não mede a escala
padrão pela entrada textual, nem uma guerra, longevidade ou campanha completa.

#### Reproduzir a prova da entrada integral em escala padrão (opcional)

A prova usa exclusivamente um mundo sintético novo, fora dos seus saves, e
cria o cenário pela entrada de terminal real. Execute **um gênero de cada vez**
em máquina com Node 24+, POSIX, espaço e memória disponíveis; não inicie junto
de uma simulação grande. O padrão é o tamanho completo (10.240 NPCs nomeados
e 2 milhões em coortes por clã); não use a opção de controle reduzido para
afirmar que mediu a escala padrão.

```sh
npm run bench:rpg:full-cli -- xianxia
npm run bench:rpg:full-cli -- xuanhuan
```

Para uma verificação rápida, sem escala máxima:

```sh
npm run bench:rpg:full-cli -- xianxia --small-control
```

O relatório JSON apresenta somente agregados sintéticos e verificações:
gênese real, duas decisões próprias, dia 1/revisão 2, os 19 marcadores
canônicos, integridade e hash nativo do SQLite conferidos internamente,
retomada byte a byte e recusa de sobrescrita ou migração implícita. Os
arquivos temporários criados exclusivamente pela prova são removidos em
término normal ou falha tratada; uma interrupção abrupta pode deixar uma
pasta temporária sintética. Nenhum save real é lido ou alterado. A prova
não mede vitória, campanha completa, sobrevivência prolongada ou milhões
de anos. Não faz parte do conjunto rápido de testes de CI.

### Linhagens e sucessão (opcional)

Crie uma campanha com `--new --dynasty` ou habilite `--dynasty` ao retomar
uma campanha integrada sem compromissos pendentes. A adoção é gravada apenas
na primeira decisão aceita; a partir daí a campanha preserva a opção mesmo sem
passar a flag novamente.

Após a morte, consulte `ver linhagem`. Se houver descendente conhecido
disponível, use `continuar linhagem com [nome ou ID]` e confirme
`CONTINUAR LINHAGEM`. O descendente já existia; sua idade, relações e posses
reais são preservadas e o morto não retorna. Títulos, propriedade e técnicas
não são herdados por mera escolha. Para encerrar definitivamente o controle
dessa linhagem use `encerrar linhagem` e `ENCERRAR LINHAGEM`. Nenhuma dessas
decisões aceita SIM genérico nem pode ser delegada ao mestre de IA. Quando a
linhagem rival exigir decisão, retome em dupla para autorizar manualmente;
o piloto automático não escolhe herdeiro. Veja [DYNASTY.md](DYNASTY.md) e
[HISTORY.md](HISTORY.md) para contratos, provas e limites.

### Elenco controlável

Em modo elenco explícito, selecione até 16 personagens vivos já existentes,
autorize cada compromisso individualmente e acompanhe a fila de decisões.
Use --new --modo elenco --cast ou retome um save adotado com --modo elenco.
Veja [CAST.md](CAST.md) para seleção, observação, liberação, limites e provas.

### Modo solo e dupla

No modo solo, o segundo protagonista recebe uma política limitada de
subsistência que só lê sua própria visão e executa ações reais. Não usa recursos
do primeiro nem inventa atos; para assim que o jogador volta a poder agir. Isso
**não é ainda um rival ambicioso governado por IA**, não demonstra duas sagas
hostis independentes. Caso a política fique sem opção viável, o jogo explica
o bloqueio ao invés de avançar magicamente. `:continuar` retoma apenas um
compromisso autorizado interrompido pelo orçamento de decisões. Para controlar
ambos manualmente use `--modo dupla` e `:ator p` ou `:ator q`. A tela
mostra só o ator selecionado; isto é hotseat local, **não autenticação de rede**.
Ao abrir uma campanha existente ou usar --resume, informe --modo solo ou --modo dupla explicitamente: o arquivo não guarda quem controla o segundo protagonista. As duas origens são fisicamente distantes; o motor não concede contato por
decreto.

### Mestre opcional com IA local

```sh
node game/play.mjs --resume --modo solo --provider ollama --url http://127.0.0.1:11434 --model NOME_DO_MODELO
```

Ou `--provider openai-compatible` e a URL local explícita de seu servidor
(por exemplo `http://127.0.0.1:1234/v1`). Nenhum endpoint é descoberto, contatado
ou escolhido automaticamente. Sem modelo, o interpretador de frases é
determinístico, não uma IA. A IA só traduz uma intenção adicional em uma proposta
de ação ou consulta **à projeção visível** do ator; não decide o resultado. Erro,
ambiguidade ou ação inexistente nunca inventam efeitos. Uma sequência com “e depois” ou ponto e vírgula pode produzir um plano sugerido de até quatro intenções. `:proximo` revalida uma etapa de cada vez; cada `SIM` confirma somente a ação atual. Planos não são gravados, decisões sim. O modelo não modifica
nada antes da confirmação do jogador e não autoriza rotinas.

`:acoes` exibe o contrato textual para ações avançadas. Também aceitamos
`:ação {"kind":"rest","days":2}` com validação estrita do motor. Não tratar a
existência de uma regra no contrato como disponibilidade na situação particular.

### História e ambientação literária

`:historia [assunto]` organiza acontecimentos recentes já conhecidos, sem conferir
ao narrador acesso a segredos. Com modelo local configurado, o modelo pode
selecionar o foco dentre esses registros, não inventar afirmações.
`:narrar [fala] [assunto]` é um pedido explícito de ambientação opcional. O texto
literário aparece separado do resumo factual, não é citação, não é um fato
canônico, não é guardado e nunca concede recursos, informação ou autoridade.
Sem modelo local, há somente a apresentação determinística dos registros.
Consulte [MASTER.md](MASTER.md) para o contrato e as provas.

### Gravação e retomada

Cada ação aceita é persistida antes da confirmação de retorno pelo store.
Se você perde a resposta de uma operação, reabra o save e consulte
`:ultimo` (última decisão própria registrada), além de `:ver` e `:diario`.
Não execute novamente uma intenção cujo resultado ainda desconhece. Os efeitos
não são reexecutados automaticamente ao iniciar. A última decisão do mesmo ator
em outro processo pode não ser a sua ação; por isso não há alegação de
reconciliação automática de clientes concorrentes.

## Resultado esperado e efeito proibido

- Entrada jogável por texto em fluxo de decisões e observações: iniciar, viver
  uma etapa real, retomar a mesma história, examinar seus resultados.
- Proibidos: inventar narrativa causadora de estado, ocultar passagem de tempo
  ou falha, executar sem confirmação, divulgar projeção do outro protagonista
  em solo, duplicar persistência ou testar usando saves reais do usuário.
- O diário textual mostra até os 20 desfechos recentes da projeção. Não afirmar
  que é pesquisa de toda história remota. A última decisão canônica permite
  distinguir a gravação da conclusão do compromisso.
- Sem alegação de qualidade visual (terminal textual), adaptação Windows,
  campanha de milhões de anos, agente de rivalidade estratégica ou integração
  real com modelo local até serem medidos.

## Provas

```sh
node --test game/session.test.mjs game/play.test.mjs
```

Os testes da interface exercitam confirmação, contraprovas de tradução
ambígua, proposta malformada de modelo, rotinas, projeção isolada e apresentação
sem caracteres de controle. O teste do ponto de entrada usa o processo real
e uma campanha sintética persistida, não fixture de resultados ou mock do motor.

Prova do recorte integrado em Linux/Node 24.24.0, seed 20270103,
snapshot congelado: **16/16 grupos PASSARAM** (50,21 s; uma execução).
O protagonista iniciou aos 16 anos, dia 5840. Após diálogo com Lin Bo,
tentou 30 dias de aprendizagem; a disponibilidade do mestre interrompeu
em **12 dias efetivos**, com 36 moedas e 24 materiais produzidos.
O jogador escolheu então 18 dias de trabalho artesanal local. Dia 5871:
90 moedas recebidas por 30 dias produtivos, competência craft ainda 1,
12 dias de aprendizado registrados. Cancelamento e contato com rival
desconhecido permaneceram sem efeito. A mesma campanha foi reaberta e
a projeção permaneceu idêntica. Xuanhuan teve prova hotseat separada
com dois protagonistas distintos e avanço conjunto de um dia; não
prova encontro épico, duas sagas completas ou integração com IA externa.

### Modo rival estratégico (opt-in)

```sh
node game/play.mjs --new --modo rival --genre xianxia
node game/play.mjs --resume --modo rival
```

Você controla p. O segundo protagonista q escolhe compromissos próprios por
uma política determinística (não um modelo de linguagem nem um narrador
onisciente). Ele consulta a própria projeção, o histórico canônico da pessoa
atual e propostas validadas pelo motor. Não vê sua ação, prazo, destino,
inventário ou segredos. As tarefas dele podem continuar para além do retorno
da sua vez. A política pode falhar, perder oportunidades, sofrer fome ou
morrer; nenhuma vitória, descoberta, riqueza ou entrada em instituição é
automática. Mudar de modo ou reiniciar o aplicativo não reexecuta atos já
aceitos nem reinicia os objetivos inferíveis da história.

O modo `solo` anterior permanece uma política de subsistência básica;
`dupla` é controle manual dos dois protagonistas, não autenticação
remota. Escolha modo explicitamente a cada retomada. Caso o rival pause por
falta de compromisso válido, é possível reabrir conscientemente em dupla
para conduzir a situação; não se avança o tempo por omissão fictícia.
O mestre IA local opcional continua restrito à interpretação/narração do
jogador e não alimenta a política do rival.

Consulte [RIVAL-PLANNER.md](RIVAL-PLANNER.md) para escopo, evidências e limites.


### Mandatos cívicos (opcional)

Use `--civic` numa campanha sem linhagem/sustento, ou junto de **ambos**
`--dynasty --livelihood --civic`. A adoção exige nenhuma tarefa pendente e
fica registrada no primeiro compromisso confirmado; retomar depois não exige
repetir flags. Campanhas antigas conservam integralmente o seu histórico.

Como líder de seita, encontre o local e preste serviço real de sua bolsa: `prestar serviço cívico com 5 materiais`. Duas datas e dez unidades são evidência mínima de boa-fé local, não de domínio da população. Em seguida compareça ao conselho competente e use `pedir mandato para ID-DO-SITIO por 30 dias`. `ver mandatos` lista apenas serviços e pedidos conhecidos. Consentimento do representante é necessário. Em posto autorizado, pode retirar uma alocação limitada no conselho (`solicitar auxílio de 5 materiais no mandato petition-3`) e transportá-la ao sítio para `entregar comissão de 5 materiais no mandato petition-3`. Ações têm prévia e confirmação; o desfecho depende do mundo. Mandato tem validade, revogação e responsabilidade por estoque. Não permite cobrar tributo, controlar população ou conquistar região.

Os detalhes de integração e limites estão em `CIVIC-CONTRACT.md`.

### Clãs poderosos e administração territorial

O cenário qualificado de rivalidade tem clãs estabelecidos com dois milhões de afiliados anônimos e 10.240 pessoas nomeadas por clã, 32 pavilhões e licenças de serviço; isso não é uma trajetória já conquistada nem propriedade de toda população. Use a origem direta `--new --scenario two-great-clans --modo rival` com um save novo. O gerador JSON legado permanece para auditoria explícita. `ver clã` mostra relatórios datados; custos, comida e salário são materiais. Consulte CLANS-CONTRACT.md e CLANS-ECONOMY-NEXT.md para limites e provas.
