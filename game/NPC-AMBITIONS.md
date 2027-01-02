# Moradores autônomos: objetivos persistentes v1

## Modelo (ODD resumido)

**Finalidade:** personagens identificados não são figurantes esperando o protagonista, nem nomes associados a efeitos arbitrários. Têm intenção, tempo, meio físico, conhecimento limitado e consequências. População de região continua híbrida/agregada; milhões de residentes não são milhões de agentes individuais.

**Estado e escala:** cada morador apto tem uma preferência ficcional estável (investigar, explorar, formar vínculos, estudar), fase de revisão, missão de ida/observação/volta, visitas, tentativas e compromissos. A preferência por identidade/estágio inicial não é prova de realização nem interpretação universal do texto de seu objetivo. Tarefas mantêm registro de fonte separado da decisão de jogador, com identificador reservado, ator/participante, sede, início, duração, conclusão ou interrupção. O mundo físico, inventários, relações, calendário, técnicas, depósitos e famílias existentes são canônicos; não há outro banco de efeitos.

**Processos:** subsistência, compromissos existentes e cuidado de dependentes precedem ambição. Os agentes verificam meios e presença; viagem só por adjacência local real (não portal intermundos), ração de ida/volta, sem pesquisar estoque remoto. Prospecção representa busca local; êxito e falha são reais, apenas descoberta registrada torna o depósito conhecido. Extração, habilidade, prática, pesquisa e experimentos usam os mecanismos existentes. O pesquisador precisa saber e financiar o experimento; não ganha método por desejar. Um compromisso estacionário depende de provisão local real e reavaliação diária; necessidade, saúde, ocupação, deslocamento ou recurso alterado interrompem. Rações de viagem não são fabricadas. Trabalho secundário para financiar projeto exige oferta local real.

**Interação:** conversa presencial estabelece contato e evidência social, não conhecimento global ou amor automático. Ajuda pessoal pressupõe necessidade real observada, meios do doador, disposição do receptor e transferência física. Só relações suficientemente desenvolvidas permitem que o agente proponha lar; a outra pessoa decide por seus próprios meios, preferências e disponibilidade. Recusa tem período de respeito de 90 dias. Descendência exige reserva real já contribuída, consentimento separado e calendário de gestação/cuidado. A morte permanece possível. Crianças dependentes provocam cuidado prioritário em vez de ficar presas atrás do limiar de energia de uma ambição; compras ainda debitam moeda e estoque locais, não ressuscitam ninguém.

**Integração:** nenhum NPC assume p/q; a identidade controlada tem prioridade e proteção. O jogador não toma a força uma pessoa ocupada. Tutoria/exame/contrato previamente aceitos usam prioridade e impedem ocupação dupla. A projeção não expõe todas as intenções privadas: pode ouvir a meta declarada em conversa apropriada ou conhecer sua própria trajetória anterior ao assumir um descendente. Eventos privados têm audiência real. Ativação explícita `--npc-ambitions`, com linhagem e sustento, usa mapa schema13 `{dynasty:1,livelihood:1,npcAmbitions:1}`. Adoção só em fronteira livre; saves anteriores mantêm bytes e interpretação quando desativado.

## Fundamentação

- Grimm et al., [*A standard protocol for describing individual-based and agent-based models*](https://pubs.usgs.gov/publication/70161470) (2006), especifica indivíduos, processos, escala, interação e regras para permitir reprodução. O relatório separa a descrição narrativa das regras e medições.
- Jeff Orkin, [*Three States and a Plan: The AI of F.E.A.R.*](https://gdcvault.com/play/1013459/Three-States-and-a-Plan) (2006), demonstra planejamento condicionado por precondições e efeitos. Aqui os objetivos escolhem tarefas possíveis; a ação é reavaliada ao executar. Não é implementação de A* ou cópia daquele jogo.
- Park et al., [*Generative Agents: Interactive Simulacra of Human Behavior*](https://arxiv.org/abs/2304.03442) (2023), testam observação/memória/planejamento em população de 25 agentes e documentam benefícios e falhas de memória. Optamos por registros de eventos físicos determinísticos; nenhum LLM cria fatos ou transfere bens.
- [Game Developer, agosto de 2012](https://media.gdcvault.com/GD_Mag_Archives/GDM_August_2012.pdf), discussão de utility AI e necessidades concorrentes. A segurança material aqui é restrição explícita, não peso que uma prioridade sedutora possa ultrapassar.

## Evidência e limites

Testes de mundo integral: dois gêneros, 180 dias em cada, população original e todos os moradores identificados; trajetórias iniciadas em origem mortal, sem alterar atributos durante a campanha. Teste de família é cenário explicitamente preparado de duas pessoas adultas em uma aldeia com recursos transferidos de estoque real, sem relação prévia. Contato, ajuda, confiança, proposta, resposta, provisões, descendência e nascimento são produzidos pelo relógio; o caso anterior perdeu a criança porque pais com dinheiro e energia baixa não conseguiam priorizar suprimentos. Correção usa cuidado material, não checkpoint fabricado. Casos de recusa, ocupação simultânea e reabertura verificam invariantes.

O cenário ampliado de dois clãs usa 10.240 membros nomeados por clã e 20.732 personagens no total, com domínios agregados acima de 265 milhões de residentes cada; o benchmark avança 30 dias reais e mede tarefas concluídas, paralelismo e conservação. Não equivale a 1 milhão de NPCs individuais por clã nem a todas as relações sociais possíveis. Os números completos ficam nos logs de verificação.

Não há modelo completo de intriga, crime, tramas políticas, guerras, genealogias de milhões de anos ou interpretação de qualquer objetivo textual. Não há promessa de que todo NPC chegue a um método, lar ou descendência. O estado de tarefa conserva registros completos e cresce com a simulação; arquitetura de arquivos por eras e prova de milhões de anos ainda faltam. Os testes iniciais de 20.732 agentes são 30 dias, não 1 milhão de anos.

### Resultado focal verificado

| Cenário | Dias | Nomeados (total) | Pessoas com ao menos uma conclusão | Tarefas concluídas | Pico simultâneo |
|---|---:|---:|---:|---:|---:|
| Origem Xianxia | 180 | 262 | 183 | 2.021 | 140 |
| Origem Xuanhuan | 180 | 262 | 183 | 2.021 | 140 |
| Dois clãs, fronteira criada | 30 | 20.732 | 19.766 | 51.273 | 8.684 |

Na fronteira de 20.732, foram 9.969 viagens físicas, 18.592 práticas de cultivo, 15.703 conversas, 5.328 prospecções, 1.551 extrações bem-sucedidas, 342 extrações interrompidas e 54 ajudas pessoais. Cinco balanços de recursos, demografia e reabertura exata passaram. O save ficou com 85,78 MB; RSS 1,135 GB; 44,03 s incluindo gênese, validação e reabertura no executor compartilhado. Não extrapolar a duração a horizontes maiores ou outros aparelhos.

No cenário de família preparado, duas pessoas inicialmente sem contato tiveram primeiro encontro no dia 5, cinco ajudas materiais, lar consentido no dia 82, plano de descendência aceito no dia 154, nascimento no dia 424, sobrevivência verificada no dia 480. A contraprova de outra preferência demonstrou recusa independente e respeito ao período de 90 dias; jogador não pôde ocupar a pessoa com tarefa em curso.

```sh
node --test game/engine/integral-npc-ambitions.test.mjs game/npc-ambitions-runtime.test.mjs
# O cenário separado de clãs fornece makeLargeBase:
CULTIVACAO_CLAN_FIXTURE_MODULE=/caminho/fixture.mjs node game/bench-npc-ambitions.mjs 10240
# Introdução curta para observar o mundo autônomo sem esperar prólogo longo:
node game/play.mjs --npc-ambitions --new --prologue-years 0 --modo dupla
```

## Composição no registro comum e contabilidade larga

A extensão registra apenas o descritor confiável `npcAmbitions:1`, dependente de linhagem e sustento. Mapas schema13 permitidos neste incremento: linhagem+sustento+NPC; ambos com cívica opcional e contabilidade decimal larga opcional. A ordem canônica publicada é `dynasty,livelihood,civic,wideLedger,npcAmbitions` (omitindo domínios não adotados), sem reserializar históricos. A autoridade de cada decisão de jogador continua verificada pelo índice comum de proveniência; a origem dos compromissos NPC é o registro autônomo em namespace reservado, nunca uma decisão fictícia de p/q.

A passagem de representação numérica para larga enquanto havia um jogador comprometido e NPCs em tarefas ativas preservou o prefixo exato, os efeitos físicos, as conclusões e a reabertura. Provas também atravessaram o limite seguro de inteiros via coleta/pagamento e manutenção reais, e realizaram serviço cívico e mandato com NPCs ativos (oficial não é retirado de sua tarefa para responder).

A prova ampliada de 20.732 nomeados por 30 dias foi repetida no ledger `wide-v1`: 51.273 conclusões, pico 8.684, 19.766 pessoas com pelo menos uma conclusão, mesmos resultados físicos, cinco balanços em BigInt e população exatos; save 85.778.817 bytes, RSS 1.125.662.720 bytes, 40,987 s incluindo gênese e reabertura. A contabilidade decimal preserva o valor cumulativo, mas não resolve ainda o crescimento do histórico de tarefas.

```sh
node game/play.mjs --npc-ambitions --wide-ledger --new --prologue-years 0 --modo dupla
node game/play.mjs --npc-ambitions --civic --wide-ledger --new --prologue-years 0 --modo dupla
node --test game/engine/integral-npc-registry.test.mjs
```

### Verificação reforçada de fontes

Sem alterar o formato dos registros v1, a validação de resultados exige gramática exata de cada domínio, identidade do participante e data/duração. Conversas são ligadas às memórias físicas de encontro/tópico; a rota deve existir nominalmente com os mesmos extremos/dias e a viagem ativa corresponde à custódia real; compras correspondem exatamente à quantidade e tarifa local imutável. Relatos sobre visitas, ajuda e última tarefa têm fonte recíproca. Pesquisas ligam seus resultados aos experimentos/métodos reais, propostas familiares às ofertas e coleta às descobertas/recibos existentes. Uma política futura de preço variável terá de preservar sua própria cotação histórica em vez de reinterpretar os recibos v1.

Contraprovas independentes com rehash de estado que antes aceitavam título familiar inventado, viagem remota inexistente e compra sem pagamento são rejeitadas. A prova também cobre ajuda falsa, tópico alterado, visita inventada e nível incompatível. Isto testa consistência estrutural, não autenticação contra proprietário que possa reescrever todos os estados e fontes. A mesma trajetória autônoma existente reabre sem alteração de bytes; a repetição de 20.732 em wide-v1 manteve resultados, ledger e 85.778.817 bytes; 44,69 s incluindo gênese/reabertura, RSS 1.148.747.776.

## Integrated composition and physical calendars

NPC ambitions compose with the preceding civic, wide-ledger, creative,
cultural-practice and mystery features in one world. The NPC option preserves
previous schema/history bytes and adopts at a quiescent boundary. The
`--npc-ambitions` option enables dynasty and livelihood; the other explicit
flags continue to work independently.

`integral-occupations.mjs` derives active participant intervals from actual
prepared actions. An exclusive participant (teacher, student, worker,
interlocutor or witness) cannot simultaneously accept another pending
exclusive commitment, and the actual day is withheld from the wage/NPC
planner. A mere beneficiary, addressed courier recipient or distant subject
does not consume the person's physical time. Presence checks are not whole
courses. Scheduled admissions are indexed once per day, including accepted but
not yet completed filing, so new autonomous tasks cannot overlap the known
exam interval. Legacy mystery-only scheduling retains its previous grammar.
A later macro payroll may pass the same reserved daily set to its own
provisioning stage; any actual paid clan duty day is excluded from independent
NPC labor.

This is a calendar and custody constraint, not omniscient availability
forecast: an actor may later die, become absent, or lack supplies. Those
conditions still interrupt actual tasks. The current fixed controller slots
remain separate from individually named autonomous residents.
