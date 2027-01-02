# Redução de memória de transações — candidata conservadora

Uma execução ampla encontrou pressão de memória. Exit137 é consistente com pressão de memória no ambiente, mas não prova sozinho a causalidade. O objetivo desta candidata é reduzir pico transitório sem alterar consequências, ordem de registro, SHA canônico ou contrato de persistência.

## Alteração limitada

- NPCs: somente `begin` cria compromisso; `complete` e `interrupt` escrevem estado ativo e encerram resultado. Os leitores (validador, calendário, consulta do ator, gathering/contatos e compatibilidade cast) não atualizam registros terminais. O resultado e ação já eram clonados na geração. Agora o registro fechado é selado recursivamente **no ponto de encerramento**. No carregamento, registros terminais são selados após validar; entrada objeto (não JSON) separa possível alias externo antes de selar.
- A cópia de transação recria o mapa de tarefas na ordem exata original: clone do estado mutável sem histórico de tarefas, clone de tarefas ativas, referência interna aos registros históricos profundamente congelados. Exportação pública `save()` continua clone integral (mutável no chamador e sem acesso à autoridade). Se um futuro escritor tentar alterar registro encerrado, falha imediatamente, não altera estado anterior nem silenciosamente reabre compromisso.
- SHA do corpo e comparação canônica ao importar JSON são calculados em peças nativas `JSON.stringify` de containers conhecidos, em ordem e com escape nativo. Não muda semântica, não comprime nem cria segundo armazenamento. `saveJSON()` permanece a exportação anterior.

## Prova

`node --test game/engine/integral-snapshot-memory.test.mjs`: ordem, texto Unicode e surrogate, omissão de propriedades, lacunas de array, igualdade nativa, selagem/alias, transação dissociada e campanha NPC sintética real pequena. Um benchmark local pareado, não distribuído, comparou duas decisões realmente aceitas e confirmou os mesmos recibos e SHA final em ambos os casos. Linux, Node24, cap2800MiB e coleta explícita nas mesmas fases. Pico RSS 1123,1→1042,8 MiB (-7,15%); CPU total 45,289→41,171s (-9,09%). Uma amostra pareada, **não** distribuição estatística ou garantia de longo prazo. O custo de leitura também teve efeito de cache; não atribuir esse ganho ao algoritmo. Os resultados de desempenho se referem à primeira candidata, não repetidos após o reforço da certificação profunda. Testes focais finais4/4, legado131/131.

Reprodução com *dados sintéticos próprios* e o mesmo comando em cada fonte isolada: `node --max-old-space-size=2800 --expose-gc game/bench-snapshot-memory.mjs CHECKPOINT RECIBOS PREFIXO QUANTIDADE`. Nenhum checkpoint nem histórico de jogo é distribuído. A redução não resolve crescimento durável nem comprova ausência de novo OOM sob concorrência.

## Limite estrutural e próxima fronteira (proposta, não implementada)

O histórico de tarefas NPC e de continuidade pode dominar o tamanho de snapshots em campanhas amplas. A alteração reduz duplicação transitória, não tamanho durável, consulta linear histórica, nem limite de string V8. Não inferir que horizontes maiores ou 1M de anos funcionam somente por menor RSS. Não descartar tarefas/eventos para produzir métrica bonita.

A próxima arquitetura exige **um único estado durável transacional**, composto por:
1. Estado ativo/mutável e manifestos ordenados de blocos de histórico imutável (prefixos selados). Armazenar cada bloco canônico integral de tarefas, continuidade e posteriormente outros históricos, integrado na mesma SQLite/autoridade; índices de ator, ID e intervalo de tempo são acesso derivado, não nova fonte de verdade.
2. SHA dos bytes canônicos, fronteiras / IDs e ordem do bloco, contagens e vínculos de proveniência; carga em demanda só dos blocos necessários. Não confiar em manifesto ou resumo sem verificar conteúdo; primeiro carregamento/migração verifica prefixo inteiro e cadeia de fontes. Ledger físico continua único, não duplica recursos na gravação histórica.
3. Commit atômico do estado ativo + novos blocos + manifesto + revision CAS. Queda antes/depois da transação, bloco truncado/corrompido, repetição/duplicação de IDs, histórico de outro jogador, prazo e origem errados devem falhar fechados. Reabertura e captura de versões preservam histórico, jamais recriam ausente.
4. Migração explícita com versão de envelope nova; nenhum save antigo reescrito silenciosamente. Reproduzir 100% da história antiga em exportação canônica por streaming e comparar hash/contagens/queries antes de aprovar. Exportação/importação de >limite V8 por fluxo ou container versionado, não montar string gigantesca; formato anterior ainda disponível quando representável. Evitar fragmentação de milhares de arquivos, dependência de engine externa ou perda em ZIP.
5. Teste real em um mesmo checkpoint sintético amplo e sequência longa: query de histórico por ator, causa de interrupção, auditoria de fonte, replay, corrupção, SIGKILL/reabertura, medições de RSS, CPU, bytes e I/O. Critério de avaliação: resultado/recibos/ledger exatamente equivalentes, capacidade histórica realmente consultável, melhora medida na trajetória completa. Não aprovar arquitetura de arquivo apenas por benchmark de dados sintéticos.

Esse projeto não deve correr em paralelo ao cenário principal sem capacidade de RAM/tempo; a primeira redução transitória já preserva o checkpoint exato e permite medir antes de ampliar formato.

Cold-review correction: a shallow externally frozen terminal root is not evidence of immutable descendants. Only the module-private root certificate is trusted for internal sharing, after traversing every data property recursively. Uncertified object imports detach and seal before sharing. Regression checks a pre-frozen root and pre-frozen intermediate object with still-mutable descendants; direct sealing traverses them, and rejects accessor or non-plain object records. No new large matched performance measurement was made for this correction.
