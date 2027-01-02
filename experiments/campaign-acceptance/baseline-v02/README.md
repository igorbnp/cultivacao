# Revisão independente — campanha pública Cultivação 0.2

**Somente baseline público, não V7/V7b nem campanha do notebook.** A avaliação refere-se exclusivamente ao commit `e3c25674e3a8ef80145a87b7c65b6319ca97ba68` da branch `feat/simulador-v02`. Nenhum candidato, save real, main ou arquivo do jogo foi alterado. Sem Codex ou publicação pelo revisor. O nome Lin Qiao é personagem ficcional de teste.

## Reproduzir

Em checkout próprio, com Node 24.24.0:

```sh
git clone --depth=1 --single-branch --branch feat/simulador-v02 https://github.com/igorbnp/cultivacao.git "$CHECKOUT"
git -C "$CHECKOUT" rev-parse HEAD # deve ser e3c25674e3a8ef80145a87b7c65b6319ca97ba68
git -C "$CHECKOUT" status --short
node player-baseline.mjs "$CHECKOUT" > reproduced.jsonl
sha256sum player-baseline.mjs baseline.jsonl reproduced.jsonl
cmp baseline.jsonl reproduced.jsonl # conteúdo idêntico usando a mesma versão do Node
```

Se a branch remota mudar, obtenha o commit indicado em checkout isolado. O script rejeita HEAD diferente e exige argumento de caminho, sem caminho privado fixo. A semente 20270102 foi fixada antes das decisões. Não houve edição do estado ou tentativa de outro seed após observar o resultado. O prefixo de 29 horas foi reproduzido integralmente antes da continuação escolhida após observar os insumos faltantes. Os hashes coincidiram. A execução usa somente `newGame`, `getPlayer`, `command`, `advance`, `serialize` e `deserialize`, além de leitura do mapa e NPCs fisicamente próximos. Os agregados dos NPCs são métricas de avaliação posterior, não conhecimento do jogador para escolher ações.

## Ações, evidência e resultado

A origem pública não permite selecionar família, ofício ou infância: novo jogador sempre cultivador, 18 anos, facção verdant, 35 moedas, 6 alimentos e 1 remédio neste seed. Começo sem acumular níveis como objetivo obrigatório: pretendo aprender um ofício e me sustentar.

| Métrica | Xianxia | Xuanhuan |
|---|---:|---:|
| Comandos enviados, incluindo desativar autopilot | 16 | 16 |
| Aceitos / recusados | 12 / 4 | 12 / 4 |
| Tarefas completadas entre as aceitas | 11 | 11 |
| Recusas sem mutação integral de estado | 4/4 | 4/4 |
| Duração em horas de jogo | 70 | 73 |
| Saúde / energia finais | 100 / 100 | 100 / 100 |
| Moedas finais (início 35) | 18 | 20 |
| Relações finais | vazias | vazias |
| Rank final | 0 | 0 |
| Tarefas autônomas NPC | 348 | 313 |
| Movimentos NPC (métrica do motor) | 1826 | 2353 |
| Trocas NPC | 125 | 114 |
| Práticas NPC | 50 | 34 |
| Serialização/deserialização idêntica | sim | sim |

1. A tentativa de trabalho agrícola foi recusada como ordem inválida. Alternativa: colhi 3 alimentos reais e vendi 2 por 4 moedas; estoque debitado/creditado de forma correspondente.
2. Viajei à escola, onde havia NPCs fisicamente próximos. Tentei conversar e solicitar aprendizagem; ambos os comandos foram recusados. Não houve resposta, confiança, promessa ou mestre.
3. Estudo e treino por local foram aceitos sem vínculo com professor: Xianxia forneceu insight +4 e treino power +4/body +2/mastery +2 por 2 moedas. Xuanhuan forneceu insight +2/mastery +3 e treino power +2/body +3/mastery +1 sem taxa. O efeito final diverge também após fabricar um remédio.
4. Manufatura inicialmente recusada por falta de insumos. Após comprar duas ervas por 16 e um minério por 14, fabriquei um remédio (consumo real, mastery +1) e vendi por 13: prejuízo comercial de 17 moedas **nesta estratégia específica de compra**, não prova de inviabilidade universal do ofício (não testamos coleta própria para essa receita).
5. Alimentei-me e paguei hospedagem de 2 moedas. Os dois jogadores sobreviveram sem rank imposto. A economia e o lugar produziram efeitos mensuráveis; as relações e trajetórias institucionais, não.

Todos os comandos e seus efeitos estão em `baseline.jsonl` (2 linhas, uma por campanha). Os hashes SHA-256 são do estado integral serializado, não do banco de código:

- Xianxia prefixo: `744a445b7c687f1b7e8e76e8709f22be653168c714b0de9100f27b5263ac771d`; final: `6eea40a066b2c78d5cf580184d88d9a5b99b1548e8b36831f6d48d2dcb051e7b`.
- Xuanhuan prefixo: `5452c697953874cd3092c146ff85480ffbe508e010654f9bbaf5148e747273ea`; final: `961039d4a7a77270234699987e44a6e7de489f62fac5c3c8b533e94ad9dd5b79`.

## Avaliação qualitativa independente (jogador simulado)

Liberdade 2/5, profundidade 2/5, imersão 2/5, clareza 4/5, justiça 4/5. O núcleo é uma base territorial causal: ações econômicas e espaciais têm custos; NPCs agem sem comando do jogador. A camada de vida emergente é insuficiente neste baseline: não oferece origem normal/família, conversa livre, mestre que decide, profissão formal, consentimento, carreira, relacionamento ou identidade institucional específica. Os gêneros têm mapas e treino mecanicamente diferentes, mas cotidiano/ofício são iguais nesta amostra. A narrativa não foi inventada para simular os mecanismos ausentes.

**Não medido:** V7/V7b, versões locais, campanhas de anos/milhões de anos, performance de UI, avaliação estética humana, orçamentos de longo prazo, progressão de ranks, outros seeds, todos os tipos de interação, robustez de todos os saves e extensão do contraste entre gêneros. Dois jogos com uma semente compartilhada são estudo focal, não generalização estatística. As notas são do jogador simulado e não equivalem ao aceite humano do produto.
