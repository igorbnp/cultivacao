# Cultivação 0.2 — o primeiro território vivo

## Contrato antes da implementação

A avaliação do jogador da versão 0.1 invalidou o objetivo de produto: clicar repetidamente para elevar indicadores não é simular um mundo. O erro é estrutural, não estético. Não confundir tamanho do calendário, quantidade de opções, testes unitários verdes ou número de entidades com profundidade de jogo.

**Objetivo 0.2:** primeira fatia vertical jogável de um simulador 2D. Personagem situado num território visível, com tempo autônomo, NPCs que agem sem ele, economia de recursos em locais reais, relações, saúde e progresso dependente da posição e de tarefas concluídas. A primeira versão funciona offline no navegador. A 0.1, seu formato de gravação e link principal permanecem preservados nesta branch; o novo jogo vive em `simulator/`.

**Autoridade:** desenvolver e testar a nova versão em branch; aprovação estética é humana. Não publicar merge/tag automaticamente sem autorização de lançamento. Não usar dados privados, Codex, conteúdo não licenciado, serviços externos ou cópias das novels. Resolução de conflitos e protótipos descartáveis ficam locais.

**Efeito proibido:** recompensa/avanço sem processo real; NPCs decorativos que não mudam o mundo; estoque negativo ou duplicado; mapa que ignora geometria; tempo, reprodução ou inspeção alterarem resultados de modo invisível; perda de saves da 0.1; ocultar limites.

## Ataque à proposta inicial

| Hipótese atacada | Contraexemplo e decisão |
|---|---|
| Uma lista enorme de mecânicas garante profundidade | Ensaio independente no commit 9848a3d: bot passivo chega a estágio 10 / mais de 1M anos em 64/64 partidas, sem observar a maior parte das mecânicas. Todos os seeds de uma via produziram 59/64 ações idênticas. O caminho central deve depender do mundo e admitir alternativas, não de checklist artificial. |
| O mapa é explorável | Em 0.1, de r1 chega-se a r5 mesmo sem aresta direta, por igual custo e duração de lugares mais próximos. Na 0.2, terreno, rota e posição têm autoridade; remover um caminho deve alterar o trajeto ou bloquear destino. |
| NPCs e acontecimentos tornam a crônica emergente | Uma descrição sorteada não basta. Recursos têm proprietário, ações têm precondições, duração e efeito verificáveis; eventos são derivados da transição causal. |
| Simular diariamente milhões de anos é inviável; basta saltar | Saltos que só incrementam ano invalidam a promessa. A simulação detalhada local será provada primeiro (horas, dias; depois anos e sucessões). Resoluções distantes por coortes podem vir depois, com correlação validada e fatos relevantes preservados. Não alegar escala 1M na 0.2 se não demonstrada com causalidade. |
| Xuanhuan é estágio superior de Xianxia | Falso: são gêneros distintos com interseções; cultivo estelar também tem ontologia própria. A escolha cria um mundo, não compra um caminho. Ver evidência em [pesquisa 0.2](research-v02.md). |
| Trocar para Godot ou 3D resolve a superficialidade | Não por si só. Renderer é cliente; a mudança exigida é de modelo. O protótipo 0.2 usa JS headless + Canvas/DOM por distribuição fácil e reutilização da infraestrutura de testes. Godot 2D é candidato futuro se o protótipo provar uma lacuna de ergonomia/renderização. Sem medir, não reescrever em Rust ou portar três plataformas. |

## Estrutura e escalas

- Núcleo sem DOM: mundo procedural e rota cardinal; atributos de terreno, estoque, capacidades, agentes e facções. Comandos são intenções, agendas são processos; relógio em horas inteiras, avanço independente de render e pausável.
- Mecânicas independentes: progressão, ofícios, negociação e combate; dois perfis, Xianxia espiritual e Xuanhuan oriental. Atuar em lugar apropriado e consumir recursos reais; requisito deve mudar o que o jogador tem de fazer. Interfaces de save versionadas, separadas da 0.1.
- Visão espacial: mapa como controle principal, avatar no espaço, NPCs selecionáveis, escala local e relações contextuais. Sem painel universal de atalhos.
- Arquivo: fatos estruturados com atores/lugares/cause IDs e alterações observáveis; textos são apresentados a partir do fato. Uma observação não consome sorte. Essa fatia não pretende guardar a biografia de cada pessoa de um cosmos inteiro.
- Futuro **não implementado ainda**: regiões/mundos/rotas cósmicas, agentes coletivos com demografia e transportes, coortes para população distante, figuras focais com identidade persistente, agenda de eventos com resolução variável e comparação estatística contra o modelo detalhado. Cultivo estelar é terceiro pack futuro, não outro rótulo do nível máximo. Modos mestre de seita e observador das eras compartilharão a história; serão provados por um episódio causal comum antes de aumentar a escala.

## Fatias e gates

| Ordem | Resultado | Prova / limite |
|---|---|---|
| 0 | Contrato, crítica e pesquisa | Revisão independente do v0.1, evidências contrárias e fontes primárias; não alterar main. |
| 1 | Terreno e caminhos | Seeds determinísticos, quatro assentamentos acessíveis, obstáculos/rotas negativas; mapa não altera jogo por leitura. |
| 2 | Tempo, tarefas e NPCs | 24+ atores nomeados, calendário autônomo, pelo menos 30 dias de atividade sem comandos de jogador, necessidades e cadeia econômica; posições e recursos não teletransportam, cancelamento sem recompensa. |
| 3 | Poder e ofício | Dois packs mecanicamente diferentes; troca/produção finitas e combate espacial; pelo menos dois percursos de jogo legítimos sem meditar repetidamente como estratégia única. |
| 4 | Jogo real | Avatar, mover por destino e teclado; pause/velocidade independentes de estado, seleção/contexto, feedback e save/recarga. Revisão manual das capturas e controles. |
| 5 | Engenharia | Suite antiga e nova, contraprovas, revisão de mérito sem autoria, comparação de desempenho, checagem da Casa e branch/PR. |

Metas a verificar (não resultados): uma jornada de 15–30 minutos com propósito e tensão real, 3 cadeias observáveis de NPC, bloqueio/replanejamento, rota e compra/venda causal, duas formas viáveis de progredir, tempo particionado idêntico, save/reload em tarefa ativa, 10–50 anos somente quando há ciclo de vida/sucessão funcional. Meta provisória para comando comum <150 ms e avanço não congelar a UI. Se estes gates não passarem, corrigir a fatia, não expandir para mil anos/cosmos. A diversão longitudinal e aprovação estética precisam de jogador humano.

## Pre-mortem

1. Mecanismos independentes mas sem ligação causal: ensaio A/B mesmo seed, bloquear rota/fonte e conferir estado/decisão, não crônica.
2. Clicar no sprite em vez de no botão: prova do tempo sem ação, tarefas de NPC, movimento/alcance e consequência de destino. Controles só no contexto espacial correspondente.
3. Explosão combinatória de tempo/memória, corrupção em tarefas pendentes: benchmarks separados de prova de profundidade, partição de tempo/reload, invariantes de estoque e identidade. Não generalizar o benchmark da 0.1.
4. Abordagem prematura de gêneros: duas cenas originais diferenciadas por regra e requisito material, não apenas cor/texto. Encerrar a fatia se faltar identidade do jogador ou mundo.

Reversão: a branch e a pasta nova são isoladas, chave v2 própria e sem migração implícita de um universo incompatível. Todos os autores trabalham com base 9848a3d em worktrees próprias; o integrador copia somente saídas declaradas, confere diff e executa os testes.
