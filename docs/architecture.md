# Arquitetura 0.1
- Estado serializável, RNG determinístico e simulação independente de interface.
- Tempo inteiro em anos; eventos mundiais em intervalos adaptativos, não ticks diários. Processamento limitado, crônica resumida e persistência de marcos/ruínas.
- UI estática, offline, em português, sem serviços externos, sem dependências de execução.
- Progressão com custos e trade-offs, vida mortal e chance de fracasso, reinos, seitas/linhagens/discípulos, rivais, técnicas, tesouros, alquimia, formações, economia, combate por turnos, crônica.
- Critérios da fatia jogável: controle de ações, consequência observável, persistência/reload, morte/continuação ou reinício, saltos de eras, partida determinística por seed, pelo menos uma jornada legítima até 1 milhão de anos e captura desktop/mobile. Limites explicitados; UI provisória sujeita a aprovação estética.

## Decisões e critérios de qualificação

| Alternativa | Motivo da decisão |
|---|---|
| Simular cada dia | Rejeitada para a escala desejada: 1 milhão de anos exigiria aproximadamente 365 milhões de iterações, antes de qualquer agente. |
| Discretizar acontecimentos | Escolhida: permite saltar para o próximo evento programado, manter causas/consequências e reprodutibilidade. A densidade de acontecimentos precisa ser limitada e medida. |
| Motor 3D / bibliotecas pesadas | Adiados: o objetivo desta entrega é profundidade da simulação, acessibilidade e portabilidade; custo de dependências sem benefício de jogo ainda não demonstrado. |
| JavaScript modular, interface HTML/CSS | Escolhido para execução em navegadores modernos, testes do núcleo diretamente por Node e distribuição pública em GitHub; sem dependências em runtime. |

Fontes consultadas: [SimPy: ambientes e tempo de eventos](https://simpy.readthedocs.io/en/stable/topical_guides/environments.html); [Procedural Content Generation in Games](https://www.pcgbook.com/); [Worldseed: separação de simulação e interface](https://github.com/ryanmye/worldseed); [Web Storage](https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API). Inspiração de arquitetura, não dependência nem cópia de código. Uma reavaliação seria necessária caso a granularidade perdesse eventos importantes ao longo de um salto, a latência fosse perceptível ou a persistência falhasse.

### Contrato da entrega (modo Casa)
- Foco: RPG xianxia original, com transição opcional para xuanhuan; a escolha precisa mudar mecânicas, e não apenas palavras.
- Dados: somente mundos fictícios, sem dados pessoais, dependências externas obrigatórias, telemetria ou assets de terceiros.
- Crítico: nenhuma ação inválida modifica o estado anterior; save reimportável, preservação em erro, progressão e tempo determinísticos. Longevidade deve ter consequências, não um contador decorativo.
- Jogabilidade: exploração e mapa de reinos, cultivo e tribulações, técnicas, itens, formações, alquimia, economia, combate, seitas, discípulos, linhagens, morte e história emergente. Testes por ações de jogador, não modificar estado para reivindicar progresso.
- Meta de desempenho: uma simulação independente de 1 milhão de anos deve terminar em menos de 2 s no notebook de desenvolvimento; tamanho do save abaixo de 2 MiB, sem crescimento ilimitado de entidades em memória. Medir também 10 milhões de anos e documentar limites. O teto não implica que todo dispositivo obtenha o mesmo resultado.
- Interface: todos os controles disponíveis pelo teclado; visual observado em 375, 768 e 1440 px; sem scroll horizontal. Aprovação estética humana não substituída por teste.
- Reversão: branch de implementação isolada da base pública; integração apenas após testes e revisão independente.
- Premortem: simulação divergente por divisão do salto (teste metamórfico); morte ou transição de reino inconsistente (jogadas reais); save corrompido ou bloqueio por tempo/volume (invariantes e contraprovas); navegação que esconde controles (captura + interação).
