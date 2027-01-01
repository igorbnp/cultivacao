# Desempenho observado — núcleo 0.1

## Método

Executar na raiz: `node tests/performance.mjs --samples=7`. O benchmark copia exclusivamente os três módulos do simulador e a própria bancada para uma pasta temporária isolada, roda sete processos Node independentes e remove somente sua cópia. A mesma semente (42) retorna exatamente o mesmo SHA-256 de estado nos sete processos.

A bancada percorre legalmente a API pública: 65 ações, da criação até o estágio 10 pela via Xuanhuan, com maestria, viagem aos reinos e preparação. A partir do ano 1.140.389 compara dois saltos a partir do mesmo estado imutável: +1 milhão e +10 milhões de anos. Não injeta níveis, Qi ou anos. Todos os estados são serializados e recuperados; a ida e volta deve preservar seus dados.

Medição: Linux x64, Node 26.13.1. Tempos em milissegundos por operação (mediana das médias de cada processo; intervalo mínimo–máximo entre processos). Um aquecimento para cada salto e dez para micro-operações; cinco saltos e cem micro-operações cronometradas por amostra. Criação e preparação são cronometradas uma vez por processo. Coleta de lixo normal, sem limiar de aprovação temporal.

| Operação | Estado inicial: mediana (intervalo), ms | Após salto +10 M: mediana (intervalo), ms |
|---|---:|---:|
| getView | 0,249 (0,240–0,264) | 0,433 (0,422–0,448) |
| act / work | 0,215 (0,204–0,227) | 1,033 (0,991–1,060) |
| act / market:buy:herb | 0,257 (0,214–0,364) | 1,102 (1,031–1,147) |
| serialize | 0,014 (0,014–0,015) | 0,220 (0,204–0,259) |
| deserialize | 0,077 (0,074–0,098) | 0,429 (0,403–0,490) |

Criação: 0,832 ms (0,735–0,872); percurso até estágio 10: 77,34 ms (73,08–83,04). Saltos reais pela API: +1 M **1,532 ms** (1,449–4,091); +10 M **1,856 ms** (1,727–2,237). São tempos do simulador, não o tempo humano de jogar.

| Estado | Ano | Save UTF-8 | Seitas / ruínas | Crônica recente | Eventos acumulados |
|---|---:|---:|---:|---:|---:|
| Inicial | 0 | 12.550 B | 15 / 0 | 1 | 1 |
| Maduro | 1.140.389 | 102.754 B | 47 / 33 | 220 | 479 |
| +1 M | 2.140.389 | 116.817 B | 55 / 40 | 220 | 557 |
| +10 M | 11.140.389 | 146.238 B | 74 / 54 | 220 | 750 |

Pico RSS mediano do subprocesso: 109,29 MiB (105,52–110,48); início mediano 55,53 MiB. Heap usado mediano no fim: 11,33 MiB (11,20–11,39), início 5,70 MiB. RSS inclui runtime, JIT, GC e quatro estados mantidos pela bancada: não atribuir todo esse custo ao jogo nem extrapolar para o navegador.

## Decisão (Enxugar)

O avanço de 10× anos em uma ação não produziu 10× custo. O save cresce com história/entidades até os limites (crônica recente 220, seitas 80 e ruínas 96); não se promete completa imutabilidade de tamanho. A cópia/validação do mundo maior aumenta o tempo das ações, inclusive a compra sem avanço temporal. Mas **não há gargalo material observado no núcleo**: as medianas das micro-operações e dos saltos ficaram abaixo de 2 ms; o maior tempo médio de salto por subprocesso foi de 4,10 ms. Não compensa introduzir cache persistente, mutação ou estruturas mais complexas para reduzir microssegundos sem evidência de latência perceptível. Repetir a bancada quando os limites do mundo, modelo de estado ou simulador mudarem.

**Não medido:** renderização, interação humana, dispositivo móvel, consumo energético, alocação isolada por função, longas sessões com GC sob pressão nem todos os cenários/padrões de ação. Não usar os tempos como barreira de CI.

### Proveniência da execução

- `src/game.mjs`: `f509e33aaca15dc77e21625636c9b161f907c133789ec2ef50cd303905e7a1e6`
- `src/world.mjs`: `c295ba49e44343e0c1781cfe497823a61046a920e92946359990c9ccf68a882e`
- `src/mechanics.mjs`: `30c7b0e0bfef05f87953021b1140a5011972dea53a1bc3a4edf79f12061ac108`
- SHA-256 do save +10 M: `a3e64882e04bf75b00c753e86f5f50377407e4a54cf15d447bf3597b335f453a`

O JSON do comando imprime os hashes, resultados detalhados e tamanho também das visualizações. Se os hashes dos módulos mudarem, os números permanecem observação histórica, não medição da nova revisão.

## Balanceamento tático (não é otimização de tempo)

Em bancada sintética de 100 sementes por estágio e estratégia, sem equipamento e com perigo local 75, o primeiro modelo favorecia repetição do golpe especial. O candidato introduz perfis de inimigos, guarda resistente ao especial e abertura após defesa contra golpe carregado. A estratégia tática usa golpe comum contra guarda, defesa contra carregado e especial quando possível nos demais casos, sem cura/consumíveis.

| Estágio | Vitórias repetição / tática | Dano médio repetição / tática |
|---|---:|---:|
| 0 | 100 / 100 | 33,45 / 17,88 |
| 6 | 93 / 100 | 187,52 / 103,57 |
| 9 | 68 / 100 | 262,47 / 145,99 |

A tática preserva acessibilidade inicial e melhora a sobrevivência avançada. Não demonstra superioridade em todo confronto: um cultivador bem equipado pode decidir atacar de forma mais direta e as ações têm trade-offs. Reproduzir a verificação (600 duelos, além dos testes focais) com `node --test tests/mechanics.test.mjs`.
