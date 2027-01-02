# Cultivação integral — arquitetura de referência e critérios de aceite

**Estado: proposta de arquitetura, não versão jogável.** A base pública observada é `9848a3d`; o motor e a interface 0.1 existentes continuam independentes. Não há transferência confirmada dos experimentos locais V6/V7 para esta cópia cloud. Não se substitui nem se declara migrado um motor que ainda não está presente. As experiências abaixo motivam decisões, mas sua repetição em cloud permanece pendente.

## 1. Objetivo e limites

Uma campanha solo ou com dois protagonistas independentes nasce de um mundo anterior aos jogadores. Personagens começam mortais, com família, profissão, oportunidades desiguais e conhecimento local. Podem permanecer artesãos, comerciantes, estudantes, líderes ou cultivadores. Um confronto de protagonistas requer encontro, história e condições físicas; não é evento obrigatório acionado por dois níveis iguais. A morte não é revertida para cumprir roteiro. O mundo está ativo sem os jogadores.

Escala-alvo de referência: pelo menos 8 mundos, 64 pólis/territórios, 1.024 regiões, 8 bilhões de habitantes representados por coortes demográficas contabilizadas. Uma população agregada **não** significa oito bilhões de agentes individuais. Sítios materializados têm moradores e estoques debitados da região residual. A escala de anos/eras é uma dimensão separada da resolução: não equivale a simular com riqueza cada dia do milhão de anos. Não se promete atingir todos os objetivos em uma onda.

## 2. Lições da bancada anterior (evidência local relatada, ainda não reproduzida nesta cópia)

| Evidência | Decisão decorrente |
|---|---|
| Duelo de 24 turnos terminou em morte; o usuário rejeitou o cenário por não representar duas vidas | Separar o teste tático do aceite de campanha independente. Não dirigir ambos ao encontro. |
| Trabalhar sem salário intermediário e comprar água depois de passar fome tornavam o jogo uma armadilha artificial | Pagamento em espécie e dinheiro por dia efetivamente realizado, compra de cesta antes do consumo, acesso comunitário limitado e rotinas úteis. Nunca conceder recursos para corrigir a narrativa. |
| Mercado regional não representava um local físico | Estoques e ações por sítio; deslocamento sítio-hub-região; ausência de informação ou pessoa deve ser observável. |
| Contrato que prometia trabalho ou entrega aceitou ação genérica mas não produziu efeito correspondente | Só admitir compromissos cuja execução e resultado possuam contrato explícito; narrar recusa ou resolução parcial quando não suportado. |
| Trabalho artesanal acumulado não treinava a habilidade; estudo sem observação gerava progressão decorativa | Progresso por prática observada, diversidade de tarefas e evidência experimental; não confundir XP com domínio. |
| Mestre respondeu sem saber local de essência | Conhecimento tem fonte, testemunha, data e âmbito; ignorância explícita é resultado legítimo. Procurar informação é nova ação, não resposta inventada. |
| Admissão de seita por confiança/material e calendário curto uniforme | Recrutamento, iniciação, ordenação, aprendizado e promoção não são sinônimos. Instituições possuem princípios, calendários e capacidades diferentes. |
| Bancada V4 integrou 100 anos (36.500 dias), 8 mundos, 64 territórios, 1.024 regiões, população inicial agregada ~8,50 bilhões, ~9,95 bilhões após gênese e ~9,02 bilhões ao fim da prova; 742s, pico ~264 MiB, save ~19,6 MB | Escala de população e resolução temporária coexistem, mas custo é problema real; benchmark distinto do salto agregado 0.1. Resultado foi local, não prova atual. Otimização posterior V5c de 10 anos mediu 31,439→21,074 s com digest idêntico, sem novo teste de século. |
| V6 técnicas originais e coleta, V7 decisão NPC e mercado local funcionaram em testes focais relatados | Integrar só após transferência verificada. Mercado V7 era piloto local, não economia universal; os testes não demonstram liberdade semântica irrestrita. |

Referências locais a preservar, sem publicar saves pessoais ou caminhos do computador: V4 `daccbab`, V4b `f22a6b9`, V4c `1ec784e`, V6 `4b21f91172b231ac5ac8611536f87f6450395db3`. V6 campanha fechada rev242/dia6903; V7 código e resultados focais relatados, sem preservação remota confirmada. Estes identificadores são referências de recuperação, não commits cuja presença nesta cópia se assume.

## 3. Autoridade comum e contrato de uma decisão

O controlador admite intenção tipada, valida premissas e autentica ator. O mestre propõe ações e narra fatos públicos; não muda o estado diretamente. O executor determina eventos e consequências. O jogador confirma a ação proposta, podendo rejeitar uma tradução incompatível. Um teste de texto livre não prova que qualquer intenção é expressável no modelo.

```text
Intent { actor, action, expectedRevision, requestId }
Fact { id, proposition, source, observedAt, observedBy, scope, confidence }
Decision { id, owner, system, policyVersion, facts[], goals[], needs[], traits,
           constraints[], alternatives[], chosen, committedAt, publicExplanation? }
Commitment { id, decision, resourcesReserved, parties, site, start, due, stopConditions }
Outcome { id, commitment, elapsed, effects[], failedEffects[], evidence[], audiences[] }
```

Esses tipos são especificação, não APIs existentes na base pública. `source` identifica origem real; relato de NPC é fato sobre a comunicação, não verdade automática sobre seu conteúdo. `observedBy` e escopo distinguem o que ocorreu do que alguém soube. A decisão do jogador preserva somente sua intenção e opções realmente apresentadas, nunca preferências inventadas retrospectivamente. Agente autônomo avalia alternativas concretas antes de agir (inclusive esperar/recusar), registra razão computada e condições. A projeção de terceiros recebe no máximo fatos observáveis, mensagens entregues e explicações públicas autorizadas, não utilidades privadas nem todo o estado mundial.

Uma decisão passa por (1) filtro de condições físicas, autoridade, consentimento, tempo e custo, (2) comparação de alternativas admissíveis por necessidade/objetivos/traços/compromissos, (3) reserva atômica, (4) eventos no relógio comum, (5) fechamento com efeitos reais e memória. Revalidar quando começa e termina. Interrupção conserva o trabalho efetivamente concluído e custos já consumidos. Não há rollback narrativo de tempo, dano ou trabalho legítimo. Projeção e preview são puras; um preview não sorteia o futuro nem revela resultado secreto.

## 4. Tempo, espaço, estado e escala

- **Um relógio e uma autoridade:** fila de eventos ordenada por `(time,priority,sequence)`, RNG persistido (fluxos nomeados versionados quando necessário). Ações simultâneas têm política de desempate explicitada. Dois jogadores submetem intenções sobre a mesma revisão, não possuem dois mundos diferentes. Protagonistas não executam agenda de NPC.
- **Escalas:** mundo → território → região → distrito → sítio → cena. Cada nível agrega o inferior sem duplicação. Sítio ativo detalha pessoas, itens, serviços e objetos somente à medida que aparecem legitimamente. Uma entidade mobilizada mantém ID, origem, custódia e cronologia. NPC não nasce ao acaso como um prêmio de busca: ocupa coorte local real e recebe atributos limitados à origem.
- **Causalidade:** ciclos demográficos e economia regional têm intervalos definidos, fenômenos locais dependem de estoque/tempo/transportes reais. Ação local afeta agregado pela contabilidade; efeito externo chega por deslocamento, mensagem, comércio ou migração. Manter inativa a cena não congela pessoas e instituições relevantes. Não extrapolar uma intervenção local indiscriminadamente para regiões não relacionadas.
- **Contabilidade:** totais = coortes residuais + sítios + indivíduos contabilizados exatamente uma vez; recursos = inicial + produzido − consumido − perdido; transferências, caravanas, escrows, armazéns, tesouros e bens intermediários têm custódia exclusiva. Transformação de materiais especifica entradas/saídas. Quantidades são inteiros seguros/unidade explícita.
- **História:** journal imutável de intenções/recibos, snapshots versionados e resumos com contagens e IDs de marcos. Uma crônica curta não deve mascarar perda de causa relevante. Arquivo pode ser segmentado por época, com manifestos e verificação de cadeia. Operações de recuperação testam corrupção, sequência, repetição, estado parcial e continuidade histórica. Evitar copiar toda a história a cada ação; provar identidade de resultado antes de adotar otimização.
- **Avanço longo:** compromissos com condições de parada observáveis (HP, recursos, interrupção, oportunidade, prazo) se executam até o próximo fato que exige decisão, não apenas até a duração solicitada. Políticas de rotina explicitamente escolhidas automatizam tarefas repetitivas; nunca tomam decisões estratégicas ocultas. Exatos ticks diários só onde necessários; agregação nova deve provar equivalência ou declarar aproximação e tolerância.

## 5. Complexidade por subsistema

| Subsistema | Entradas reais / alternativas | Consequência obrigatória / não fingir |
|---|---|---|
| Famílias e comunidades | parentesco, salário/estoque, consentimento, necessidades; cooperação, dívida, separação, migração | compromissos e transferências; não criar afeto ou acesso remoto pelo sobrenome |
| Conhecimento e NPC | experiência/testemunho, ofício, princípios, custos, tempo, ofertas; ensinar, investigar, negar, adiar | aula efetiva, resposta limitada ou convite reservado; rumor continua distinguível de fato |
| Economia e ecologia | estação, água, reservas, demanda, rota, custos, insolvência; produzir, trocar, poupar, migrar | conservação, escassez, preços e disponibilidade; crises afetam agentes que as vivem, sem onisciência |
| Educação e profissão | prática efetiva, mentor consentido, recursos, diversidade; estudar, trabalhar, experimentar | evidência acumulada, aprendizados limitados; fracasso consome tempo e materiais reais |
| Cultivo e técnica | preparação, conhecimento, ambiente, disciplina, materiais, risco; prática, repouso, pesquisa, retirada | efeitos por métodos verificáveis e avanço falível, nada de renomear a mesma mecânica |
| Seitas e instituições | doutrina, estatuto, membros, capacidade, tesouro, sucessão, autoridade local e interesses distintos | admissão, aprendizado, obrigações, recursos e políticas realmente associados ao grupo. Título não concede território |
| Exploração e rotas | mapa parcialmente conhecido, condição física e suprimentos; rota, retorno, guia, espera | risco e tempo reais, descoberta apenas após observação; mapa não revela todos os segredos de seed |
| Política e conflito | jurisdição, representantes, consentimento, legitimidade, dívida, logística, oposição | decisões públicas e privadas, implementação localizada, autoridade contestável; vitória nunca deduzida de rank sozinho |
| Memória e narrativa | fatos, testemunhas, mudanças causais e pontos de vista | narrativa recuperável por pessoa e história; não converter prosa em mutação nem registrar eventos imaginados como canônicos |

Primeira fase deve aplicar a mesma estrutura de decisão a NPCs, seitas, mercado e ecologia; expandir subsequentemente a cada domínio. Não contar um wrapper de logging como política implementada. O registro de uma decisão não prova inteligência nem profundidade por si só.

## 6. Cultura ficcional com instituições diferenciadas

Xianxia inspira-se em tradições chinesas distintas e historicamente situadas; não é reprodução de religiões vigentes. Xuanhuan também é fantasia original, não apenas novo nome de Qi. A diferença deve mudar recursos, técnicas, conhecimento, relações e incentivos, não só arte/texto. O perfil de gênero pertence à origem do mundo e é versionado; nenhuma troca silenciosa no meio de um save.

Políticas institucionais compõem dimensões: princípios, forma de transmissão, rota de ingresso, calendário local, papéis, critérios de seleção, obrigações, capacidade e autoridade decisória. Exemplos de cobertura (não estatísticas históricas):

| Perfil ficcional | Ingresso | Prática e autoridade |
|---|---|---|
| Escola de ofício | vagas/aprendizado consentido conforme demanda e mestre | avaliação prática, jornada e materiais reais, obrigações de trabalho |
| Linhagem reclusa | convite pessoal, recomendação observada e transmissão restrita | mestre com limite de discípulos, provas sequenciais, possibilidade de recusa duradoura |
| Mosteiro/ordem | distinção entre visitante, noviço, membro pleno; ciclos sazonais e etapas | preceptor, formação, normas locais, retiro e obrigações de sustento |
| Academia regional | cerimônias anuais ou plurianuais conforme recursos e capacidade | avaliação por currículo, disputa de vagas e promoção separada |
| Grande instituição rara | seleção espaçada em décadas, calendário e anúncio locais; exceção individual comprovada | provas e patronos, compromisso longo, administração e conflitos internos |

A frequência universal de 60 dias é explicitamente rejeitada; janelas curtas só se justificam por instituição e circunstância específicas. Datas acima são propostas de design, não regra universal ou afirmação histórica. Um evento excepcional de recrutamento só ocorre por condição real (crise, sucessão, ampliação de capacidade, decisão legítima), sem mecanismo para contornar todo calendário. Recomendações exigem fato observado, patrono presente e consentimento; uma aprovação não automaticamente cria lugar. O exame mede critérios publicados e preserva alternativa de desistência; resultados podem ser falhos. Vagas e cronogramas reservam professor, instalações e recursos sem dupla contagem. Membros de save anterior permanecem segundo a regra histórica, identificados como tais; não gerar retrospectivamente exames jamais realizados. Promoção segue a nova política somente após aplicação voluntária.

## 7. Fontes e uso no design

- [SimPy — Time and Scheduling](https://simpy.readthedocs.io/en/stable/topical_guides/time_and_scheduling.html): ordenação e desempate de eventos; não prova desempenho desta implementação.
- [Concordia — repositório de pesquisa](https://github.com/google-deepmind/concordia): distingue agente, contexto e adjudicação; o modelo não substitui a autoridade econômica/física.
- [Generative Agents — Park et al.](https://arxiv.org/abs/2304.03442): memória, reflexão e planejamento em sandbox de 25 agentes; não prova escala de bilhões.
- [Neighborly](https://github.com/ShiJbey/neighborly), [Felt](https://github.com/mkremins/felt): relações persistentes, história e identificação de narrativas; selecionar eventos causais em vez de log aleatório.
- [Dwarf Fortress — features](https://www.bay12games.com/dwarves/features.html), [Kenshi — about](https://lofigames.com/about-kenshi/): referência de história preexistente e mundo não calibrado somente para o jogador.
- [ODD protocol — Grimm et al.](https://doi.org/10.18564/jasss.4259): documentar entidades/estado, escalas, processos, agendamento, princípios e avaliação; [Pattern-oriented modeling](https://doi.org/10.1126/science.1116681): testar múltiplos padrões, não calibrar apenas um número global.
- [Dao De Jing](https://ctext.org/dao-de-jing), [Zhuangzi](https://ctext.org/zhuangzi), [Baopuzi](https://ctext.org/baopuzi): motivações distintas de prática e transmissão; não derivar regra única para toda tradição.
- [Vinaya Khandhaka 1](https://suttacentral.net/pli-tv-kd1), [Khandhaka 3](https://suttacentral.net/pli-tv-kd3), [Analectas](https://ctext.org/analects), [Liji — Xue Ji](https://ctext.org/liji/xue-ji): distinção entre formação, preceptoria, retiro, ritual e estágios. Extrapolações ficcionais explicitadas na seção 6.

### Referências culturais complementares

- [Stanford Encyclopedia of Philosophy — Religious Daoism](https://plato.stanford.edu/entries/daoism-religion/): diversidade das escolas, comunidades e transmissão; evitar igualar Quanzhen, Zhengyi e práticas internas. [Regras contemporâneas de ordenação Quanzhen](https://mzw.hubei.gov.cn/fzlm/ksxxzlxq/202409/t20240903_5324296.html) e [registros Zhengyi](https://mzw.hubei.gov.cn/fzlm/ksxxzlxq/202409/t20240903_5324298.html): exemplos institucionais modernos, não calendários da China antiga. Os prazos de formação e a duração de um rito não são frequências de seleção.
- [Vinaya — preceptoria](https://www.dhammatalks.org/vinaya/bmc/Section0008.html) e [retiro](https://www.dhammatalks.org/vinaya/bmc/Section0050.html): requisitos e obrigações, com limites de tradição; [SN 56.11](https://suttacentral.net/SN56.11/en/sujato): libertação não equivale a poder marcial. [Chanyuan Qinggui — estudo e tradução de Yifa](https://uhpress.hawaii.edu/title/the-origins-of-buddhist-monastic-codes-in-china-an-annotated-translation-and-study-of-the-chanyuan-qinggui/): normas monásticas chinesas em seu contexto.
- [Elman — história dos exames civis](https://www.princeton.edu/~elman/documents/Elman%2CA%20Cultural%20History%20of%20Civil%20Examinations%20in%20Late%20Imperial%20China.pdf), [Zhu Xi — regras da Academia da Gruta do Cervo Branco](https://mx.nthu.edu.tw/~ptchu/courses/mqwx-2002/033.htm): não confundir admissão acadêmica, instrução e exame estatal.
- [Wuxiaworld — Xianxia](https://www.wuxiaworld.com/page/introduction-to-chinese-webnovel-genres-xianxia) e [Xuanhuan](https://www.wuxiaworld.com/page/introduction-to-chinese-webnovel-genres-xuanhuan): gêneros com sobreposição e liberdade autoral; o projeto propõe mundos e mecanismos originais, não adapta personagens ou enredos das obras.

Estas fontes foram selecionadas como referências de arquitetura/cultura durante a pesquisa anterior. Não se importa código ou tradução das fontes; verificar licenças separadamente antes de incorporar qualquer material. A proposta não permite afirmar que os mecanismos ficcionais sejam historicamente autênticos.

## 8. Sequência de integração e prova

0. **Recuperação:** preservar origin/main e PR 0.2; localizar referências locais autorizadas, obter fonte/testes e manifesto SHA-256, verificar que o bundle contém somente material publicável. Não importar credenciais, histórico de mensagens ou saves reais. Cloud inicia por docs candidatas independentes; não reimplementar à cegas.
1. **Motor base e autoridade:** recuperar V6/V7 comprovados, validar fonte e reconstruir execução limpa no cloud, simulação das decisões antigas sem retcon. Separar migração explícita de save de mudança de regra.
2. **Cultura e NPC:** unir política cultural/calendarização candidatas somente após revisar API, autoridade e tipos, impedir atalhos de admissão/dupla reserva. Testar exames, recusa, vagas, prazos, convite e promoção. Uma política só conta se alterar algo verificável no estado.
3. **Economia e subsistência:** reexecutar pilotagem local com dois personagens controlados por jogadores ou controladores independentes, crise e oposição. Expandir mercados por sítio, medir relação orçamento/custo; não ligar em toda região sem análise de desempenho e invariantes.
4. **Instituições e território:** delegação com representante, deslocamento, tesouro, decisão local legítima e efeito de política. Só então coordenação entre sítios, alianças/oposição, sucessão, portões e logística de mundo. Governo local não é posse do mundo.
5. **Causalidade transversal:** introduzir políticas versionadas nos subsistemas ainda não cobertos, com contraprovas de causa e ignorância. Acompanhar matriz de cobertura abaixo em cada PR. Não requerer LLM para rotinas determinísticas.
6. **Mestre:** adaptador opcional local com gramática tipada, confirmação de ação, projeção estrita, narração apenas do recibo, teste real do transporte local autorizado pelo usuário. Cloud sem um endpoint autorizado fica em modo mock, não simula conexão. Nenhuma credencial em código/save.
7. **Campanha de qualidade:** dois jogadores independentes com origens distantes, decisões privadas e recursos iniciais legítimos; objetivos distintos. Provar pelo menos duas trajetórias divergentes com vidas, escolhas e fracassos, sem forçar ascensão/confronto. Refinar pela evidência, não pelo número de features. Depois disso, testar escala temporal maior com tolerâncias definidas antes de otimizar.

## 9. Matriz de aceite pré-registrada

| Gate | Critério observável | Contraprova | Estado cloud inicial |
|---|---|---|---|
| Escala | 8 mundos, 64 territórios, 1.024 regiões, ≥8B população na geração real | duplicar coorte invalida contagem | NÃO MEDIDO |
| Conservação | balanço demográfico e de cada recurso fecha em toda transferência e após 1/10/100 anos | dupla contagem de sítio/escrow falha | NÃO MEDIDO |
| Tempo | salto único vs partições equivalentes, reload e replay, interrupção no dia real do fato relevante | mensagem distante não interrompe antes da entrega | NÃO MEDIDO |
| Decisão causal | alterar somente uma variável observada muda opção quando ultrapassa critério; alternativas, compromisso e outcome presentes | modificar fato remoto invisível não muda decisão até comunicação legítima | NÃO MEDIDO |
| Privacidade | cada ator recebe apenas sua projeção e fatos legitimamente observados | consulta por ID de rival ou estado de fila alheia recusada | NÃO MEDIDO |
| Cultura | ao menos quatro perfis com calendário, currículo e rota diferentes e efeitos reais; uma linhagem recusada sem patrono | tentativa repetida/atalho direto não ignora calendário, vagas ou consentimento | NÃO MEDIDO |
| Subsistência | percurso legítimo de 30+ dias com trabalho, compras, repouso e deslocamento | salário após dia sem capacidade, banho de recursos ou exaustão ignorada rejeitados | NÃO MEDIDO |
| Aprendizado/cultivo | método original por experiências medidas, transmissão consentida; distinção material Xianxia/Xuanhuan | curso só por prose, nome/repetição de habilidade, prescrição retroativa rejeitados | NÃO MEDIDO |
| Instituições | tesouro e membresia, oposição/consentimento, delegado via rota, política efetiva, sucessão | fundar título não dá posse regional; NPC não se teletransporta nem trabalha em dois lugares | NÃO MEDIDO |
| Livre intenção | ações novas tipadas combináveis, explicação de limite e alternativas observáveis | plano que promete efeito inexistente é recusado ou explicitamente parcial | NÃO MEDIDO |
| Longo jogo | duas histórias independentes com fracassos e progressões reais; confronto só por encontro físico e regras, morte possível e persistente | vitória/dominância programada antecipadamente não conta | NÃO MEDIDO |
| Persistência | save íntegro, fronteira de versão explícita, reação a truncamento, replay idempotente, recuperação de falha | alteração de passado ou restore inválido não altera campanha atual | NÃO MEDIDO |
| Performance | tempo, RSS, save e volume de eventos medidos por 1/10/100 anos; comparação com baseline e digest | extrapolação de benchmark mínimo a eras densas rejeitada | NÃO MEDIDO |

Para cada gate: preservar seed, revisão, contrato, comandos, resultados brutos, falhas e revisão independente. Em uma PR de proposta, os resultados de teste do motor público atual não são provas de V7/V8. Nunca promover uma hipótese a PASS apenas porque a documentação compila.
