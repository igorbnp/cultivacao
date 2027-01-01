# Pesquisa e critérios de aceite — Cultivação 0.1

Data: 2027-01-01. Base documental congelada: `22bf98e8e3a0f58b8931256376247179045b3aff`. Roteamento de engenharia: Casa, risco alto (arquitetura, dados duráveis, contrato público, tela, testes), pesquisa nível 2. O objetivo é um RPG offline em português com decisões significativas e continuidade de mundo por pelo menos um milhão de anos de jogo; não apenas mover o contador.

## 1. Canais complementares

### Canal 1 — contrato, código e ambiente

O contrato inicial do projeto (`docs/architecture.md`) fixa o núcleo serializável, tempo inteiro em anos, eventos mundiais em intervalos adaptativos e limites de crônica; interface independente, sem dependência de execução. Node 26.13.1 e Chromium locais permitem testar o mesmo núcleo e a entrada web. Na base documental não havia implementação executável: nenhum resultado da implementação é inferido de um benchmark sintético.

### Canal 2 — fontes primárias técnicas

- [SimPy, Time and Scheduling](https://simpy.readthedocs.io/en/stable/topical_guides/time_and_scheduling.html): demonstra ordenação temporal determinística; eventos simultâneos exigem critério de desempate estável. Absorver o padrão, não importar o runtime Python para uma UI JS.
- [ECMAScript 2026, Numbers and Dates](https://tc39.es/ecma262/2026/multipage/numbers-and-dates.html): operações com inteiros seguros representam exatamente o milhão de anos; não se deve assumir repetibilidade de `Math.random()` entre implementações. Guardar a seed **e** o estado corrente do RNG persistente.
- [PCG Random, Minimal C Implementation](https://www.pcg-random.org/using-pcg-c-basic.html): demonstra sequência fixada pelo estado inicial e seletor da sequência. Referência algorítmica, não biblioteca incorporada. A reprodução exata dos comandos e o avanço equivalente em partições são os oráculos relevantes.
- [Node.js 26, Test runner](https://nodejs.org/api/test.html): execução isolada de testes ESM sem dependência externa. [fast-check, Model based testing](https://fast-check.dev/docs/guides/model-based-testing/): sequências de comandos reproduzíveis com pré-condições e oráculos; absorver abordagem usando biblioteca padrão e registrar seed/ação em falhas.

### Canal 3 — experimentos e evidência de falhas reais

- [Unciv, discussão #15709 — Combat History API](https://github.com/yairm210/Unciv/discussions/15709): a discussão de projeto separa resultados do combate e mutações do estado e aponta crescimento de saves com histórico completo. Não implica que Cultivação deva descartar todos os eventos: conservar marcos/ruínas e limitar detalhe repetitivo.
- [Unciv, incidente #5756](https://github.com/yairm210/Unciv/issues/5756): relato de gravações interrompidas e saves parciais na aplicação Android. Logo, validar importação antes de trocar a partida; um erro de leitura não deve apagar a anterior. Persistência física em Android continua fora do aceite imediato.
- Experimento local **sintético**, Node 26.13.1, 30 repetições depois de cinco aquecimentos, 1.000.000 de anos, 1.003 eventos a cada 997 anos, atualização inteira idêntica. Percorrer todos os anos: 0,759456 ms médios; iterar apenas eventos agendados: 0,002122 ms; resultado igual em ambos, inclusive salto partido em 333.333 + 666.667 anos. Trata-se de cenário mínimo, sem UI, economia, combate ou narrativas. **PASSOU** a igualdade do efeito computacional; vantagem quantitativa não pode ser extrapolada ao produto. Medição do núcleo real deve ser feita separadamente.

### Canal 4 — perspectivas de geração e balanceamento

- [Shaker, Togelius e Nelson, Procedural Content Generation in Games (2016), cap. 12](https://www.pcgbook.com/chapter12.pdf): avaliar faixa expressiva e percepção do jogador, não apenas volume de conteúdo. Testar seeds, caminhos observáveis e outcomes, separar diversão de correção lógica.
- [Neighborly, projeto de pesquisa e código](https://github.com/ShiJbey/neighborly): simulação de indivíduos, relações e eventos permite criar narrativas a partir de histórias de personagens. [Felt, implementação](https://github.com/mkremins/felt): extrair pequenas histórias conectadas por relações e eventos, em vez de apresentar log aleatório. Inspiram crônicas causais, linhagens, fundadores e ruínas; não são dependências.
- [GDC, Game Balance](https://gdcvault.com/play/1023564/Math-for-Game-Programmers-Balancing): contraste econômico entre custo e utilidade permite detectar dominância antes de ajustes de números. Como aplicação concreta, procurar estratégias sem custo que dominam todas as alternativas, ciclos de compra/venda lucrativos sem tempo/risco, progressão travada ou escolhas cosmológicas sem consequência. Não se reivindica resultado de playtest com humanos a partir da palestra.

## 2. Passagem neutra de alternativas

Pergunta independente do mecanismo proposto: «Qual representação respeita a mesma história sob ações equivalentes, preserva causas duráveis e mantém custo proporcional ao trabalho de mundo, inclusive quando não há acontecimentos?»

| Candidato | Invariância de partição | Custo de salto | Causalidade/narrativa | Limite |
|---|---|---|---|---|
| Tick anual ou diário | Sim, se determinístico | Cresce com o tempo, mesmo vazio | Detalhe fino | 1M anos demanda pelo menos 1M atualizações na variante anual |
| Sorteio único por salto | Não geralmente; quantidade de chamadas muda a história | Barato | Estados podem mudar sem causa | Saltos pequenos vs. grandes precisam produzir efeitos comparáveis |
| Agenda de futuros eventos com ID/ordem estável | Sim, se toda transformação depende de evento e não do particionamento | Proporcional aos eventos processados | Identifica causas e sucessão | Eventos muito densos ainda custam tempo; índices/compactação precisam de limites |
| Macroeventos com agregados + detalhe de cena | Pode ser, se calendário e agregação forem fixos | Adequado ao horizonte das eras | Menos granular que tick por indivíduo | Perde detalhes descartados; preservar marcos notáveis e avisar a limitação |

**Decisão recomendada**: calendário determinístico com eventos/macrociclos, agregado de civilizações e histórico limitado. O teste de partição deve reprovar um mecanismo que processa mais acontecimentos simplesmente porque o jogador clica muitas vezes. A decisão muda se a implementação real mostrar latência/estado excedendo os limites ou se os marcos não sobreviverem ao avanço. Não adotar framework de simulação, PRNG externo ou motor narrativo sem uma lacuna observada. As referências são padrões/radar, não código/assets incorporados. Licenças para incorporação seriam avaliadas separadamente.

## 3. Oráculo de aceite congelado antes da implementação

1. **Partida/autonomia:** início no mortal com ações habilitadas legíveis; comandos corretos mudam estado de forma verificável; inválidos ou desabilitados não criam efeitos; morte tem próximo caminho explícito (sucessão ou reinício).
2. **Tempo e preservação:** trajeto de jogador legítimo, exclusivamente `newGame` / `getView` / `act`, até pelo menos 1.000.000 de anos. Sem editar save, injetar atributos, chamar a simulação interna ou conceder recursos. Separadamente, mundo sozinho deve aceitar 2.000.000 anos e igualdade de estado após partições equivalentes.
3. **Determinismo:** seed e sequência de comandos iguais => estado equivalente; `serialize` / `deserialize` no meio => próxima ação igual, incluindo resultado aleatório. Seed distinta deve mudar mundo.
4. **Sistemas observáveis:** avançar de reino, enfrentar gargalo/tribulação, rotas xianxia e Xuanhuan (decisão explícita com consequências distintas), regiões acessíveis apenas quando elegíveis, seita/linhagem/discípulo, exploração e ruínas, recursos e loja/alquimia/formações/técnicas/tesouros, combate por turnos (incluindo retirada ou derrota), registro cronológico e recuperação do save.
5. **Save:** recusar JSON truncado/incompatível/malformado sem substituir jogo atual; conservar estado completo em ida/volta, inclusive RNG e batalha quando aplicável. Não tratar save local como backup de PC ou garantia contra queda de energia.
6. **Limites mensuráveis de MVP:** perfil local Node, salto isolado de 2M anos com orçamento deliberadamente conservador de 2 segundos, tamanho de save final < 5 MiB, nenhuma unidade impossível (anos não seguros, HP fora de faixa, recurso negativo). Terminar em tempo finito e não materializar todos os anos; resultados serão publicados com medidas brutas.
7. **Controle de interface:** clique via navegador, leitura de estados e teclas, persistência e falha de importação; larguras 375/768/1440 sem rolagem horizontal involuntária. Inspeção visual real além da automação; aprovação de estética pertence ao usuário. Sem dispositivo real/Android/Windows, essas superfícies são **NAO_MEDIDO**.
8. **Limite de honestidade:** correção lógica da fatia inicial não equivale a balanceamento global, profundidade de milhões de anos ou diversão comprovada. Playtest humano longitudinal, diversidade percebida e física de persistência: **NAO_MEDIDO** até evidência.

## 4. Resultado de aceite independente, motor integrado

Comando reproduzível a partir da raiz: `node tests/acceptance.test.mjs` (com Node 26.13.1). Não se carregam saves de terceiros nem se altera o estado para conceder progressão. Todos os comandos de jogo são IDs apresentados por `getView` e executados por `act`; apenas as contraprovas criam cópias sintéticas propositalmente inválidas para testar a importação.

Resultado de 2027-01-01, onda com as três posturas do combate: **14/14 grupos PASSOU**, 2,820979 s de suíte. Revisão focal identificada pelos SHA-256 dos arquivos nessa execução:

- game.mjs: `f509e33aaca15dc77e21625636c9b161f907c133789ec2ef50cd303905e7a1e6`
- world.mjs: `c295ba49e44343e0c1781cfe497823a61046a920e92946359990c9ccf68a882e`
- mechanics.mjs: `30c7b0e0bfef05f87953021b1140a5011972dea53a1bc3a4edf79f12061ac108`
- acceptance.test.mjs: `789de25c7375c078f3fa41e63dea39d9d1c2c939cc592a1e2d014008192ff107`

| Prova | Resultado observado |
|---|---|
| Mundo: 8 seeds (0, 1, 2, 7, 13, 42, 99 e 4294967295), 2M anos em uma chamada ou seis partições | **PASSOU** igualdade profunda do estado e dos eventos, em todas. 461–480 eventos, 0,671060–5,350606 ms na janela de medição, JSON 61.846–76.288 bytes (oráculos < 2s e < 5 MiB). Guerras, comércio, migrações, calamidades, sucessões, ruínas e morte do discípulo observadas em todas. A fundação própria continua na ruína. |
| Partida pública longa, seed 42 | **PASSOU**: 80 decisões, ano 1.140.402 no primeiro milhão, ano 11.140.420 final, vivo, estágio 10, 141.947 bytes de save. Fundação/discípulo, maestria, leis/domínio, viagem para novos reinos, revisita a ruína própria, técnica Nexo e retorno à via Xianxia (Nexo desequipado). Replay idêntico após reload intermediário. O registro de IDs é impresso como `long-player-trace`. |
| Xianxia independente | **PASSOU** morte por longevidade e sucessão no mundo mantido, estudos do Dao, ascensão e 10M de anos sem ativar Xuanhuan. Viajar ao reino recém-desbloqueado é condição para a tribulação seguinte. |
| Quatro formas de maestria espiritual | **PASSOU** Lótus, formação, alquimia ou vitória em combate desde Fundação permitem superar portão; sem maestria a ação de ascender é indisponível. |
| Mecânicas auxiliares | **PASSOU** compra/revenda sem lucro instantâneo, coleta, composição de formação e seu efeito no cultivo, forja, técnica, uso de pílula com aumento real de Qi, pílula sem desperdício quando Qi cheio, caça, luta, vitória e retirada, derrota sem prêmio. |
| Tática | **PASSOU** três posturas observáveis por sementes distintas; a defesa no ataque carregado recebe menos dano e produz uma abertura; o golpe especial contra guarda perde para o golpe comum. Save da criatura exposta conserva o resultado do próximo turno. |
| Fracasso e limites | **PASSOU** seed 10000 com Qi cheio e sem preparação: fracasso da tribulação, Qi 40→28, HP 100→80, experiência na crônica, recuperação e ascensão após preparo. Sétima seita ativa fica desabilitada sem efeito; reinício por sucessão não mantém poder equipado incompatível. |
| Persistência | **PASSOU** igualdade profunda após serializar/deserializar **cada** ação positiva do piloto; 13 casos rejeitados de JSON truncado ou estado incompatível/malformado (incluindo campos essenciais, RNG, agenda, HP, Qi e inventário). Os estados de entrada das ações permanecem intactos. |
| Estresse pela API pública | **PASSOU** 12 seeds × 40 ações, 480 decisões, 1.368,316165 ms no trecho; invariantes de tempo, vida, recursos, IDs de ações e crônica cronológica; ações proibidas não alteram estado. Nenhum comando de avanço interno foi usado nessa prova. |

Contraprova preservada: o teste de maestria foi executado contra game.mjs SHA-256 `00fadf512913954fc340fa06d2ee4f1acdf2132cb8f9de99b2f2030350422d76` antes de existir o portão: **FALHOU**, pois o avanço estava habilitado sem habilidade complementar. O mesmo teste passa na revisão com a regra. No desenvolvimento intermediário a sétima fundação foi reproduzida como habilitada e recusada pelo motor (seed 9); a contraprova final exige desabilitá-la. O estado intermediário da segunda falha não foi conservado em commit congelado, portanto não se apresenta como errata imutável.

### Limites

- Esta é a prova independente de **API de jogo**, não um playtest humano, prova de qualidade artística, teste de dispositivo físico ou garantia de atomicidade do armazenamento do navegador.
- Os tempos são observações em um notebook com o Node indicado. Não transformá-los em promessa de FPS, custo de publicação ou tempo universal.
- O censo e o diário são deliberadamente agregados; detalhe fino de toda vida de todas as criaturas por milhões de anos não é simulável nesse modelo. A versão preserva marcos e ruínas e limita detalhe, em vez de reivindicar memória literal infinita.
- **NAO_MEDIDO** balanceamento longitudinal entre todos os estilos de jogador, variedade percebida depois de muitas partidas, avaliação estética do usuário e resistência à perda física de armazenamento. Testes táticos comprovam diferenças de decisão, não diversão universal.
