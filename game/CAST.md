# Elenco controlável (opt-in cast v1)

Um ponto de vista é uma autorização administrativa do jogador, não um título, vínculo familiar, recurso, novo corpo ou nova pessoa. O elenco possui p/q originais e até 16 personagens vivos selecionados no total. Outros NPCs continuam no mundo; o relógio não aguarda todos os seus milhares de escolhas.

```sh
node game/play.mjs --new --modo elenco --cast --dynasty
node game/play.mjs --resume --modo elenco
```

Use a própria cena para encontrar uma pessoa, conhecê-la através de conversa real, e então:

- :controlar NOME ou ID — propor seleção do conhecido fisicamente presente. Confirme ADICIONAR AO ELENCO (não SIM). A pessoa já existe; não ganha posses, posição, parentesco ou poder. Se houver trabalho, ensino, exame, viagem ou compromisso vigente que seria apagado pelo controle, a seleção é recusada.
- :elenco — painel administrativo de nomes, slots e compromissos já autorizados; o jogador pode observar a fila, mas o modelo narrador recebe apenas a visão da pessoa atual.
- :observar ID — observar um ponto de vista selecionado sem mudar o atual, sem autorizar ação, sem passar dias.
- :ator ID — selecionar o ponto de vista; p, q ou cast-000001 etc.
- :liberar — retirar o ponto de vista convidado atual, se estiver livre de tarefas e compromissos. Confirme LIBERAR DO ELENCO. O morador continua vivo/autônomo, com a mesma posição. O jogo seleciona outro ponto de vista disponível. Uma seleção posterior da mesma pessoa reaproveita o mesmo slot, não uma cópia.
- SIM confirma somente ações físicas previamente propostas. O relógio avança quando todos os pontos de vista vivos selecionados têm compromisso autorizado, até a primeira conclusão. Não há ação automática em nome de um personagem manual.
- Os modos solo, dupla e rival não mudam. Se um save tem convidados ativos, é necessário retomar explicitamente em modo elenco; versões de dois protagonistas não podem assumir seus compromissos.

A primeira adoção sobre save anterior exige nenhum compromisso vigente (mudança de comportamento, não simples representação). Usar cast v1 implica a camada dinástica original p/q. Registro schema13 acrescenta a feature cast:1 no mapa canônico; os esquemas históricos não são reescritos. A visão administrativa é uma API separada. Histórico de decisões e resultados continua pela identidade imutável do protagonista, não pelas outras perspectivas; adições/liberações são recibos administrativos e não fatos in-world. Repetir o mesmo ID recupera o recibo original, inclusive após liberação, sem outras mudanças.

## Limites

Primeira fatia vertical: convidados ativos/released, não sucessão hereditária de convidados (p/q mantêm a dinastia original). Convidado morto deixa de bloquear o relógio e possui memorial; não é ressuscitado nem substituído automaticamente. Limite inicial 16 vivos simultaneamente e 256 slots históricos nunca reutilizados por outra pessoa. Pessoas remotas não podem ser selecionadas por consulta a ID oculto. NPCs existentes seguem o motor canônico; novas ambições, clãs macro e políticas múltiplas de IA precisarão portar explicitamente suas novas obrigações à checagem de seleção. Não há modelo automático de controle de vários convidados, nem alegação de multijogador remoto/segurança de contas: o usuário tem autorização local para o elenco escolhido.

Testes reais da fatia: 4 slots em durações escalonadas, adoção de histórico7 em envelope13, 16 ativos com 17º recusado, SQLite em dois handles e CAS, liberação/reabertura/reseleção, replay e validação estrutural, duas tarefas concorrentes por uma ração com pagamento único e interrupção real, CLI 3 slots, confirmação específica e perda de ACK de liberação recuperada. Veja integral-cast.test.mjs.

### Composed regional, mystery, clan and NPC occupation domains
The cast shares the already-authoritative physical participant/exam calendar. An enrolled or released viewpoint cannot erase an existing exclusive occupation or scheduled institutional obligation; autonomous NPC task intervals may precede enrollment or follow release, not overlap controlled intervals. Guest workshop projects, cultural study, physical mystery survey, and actually appointed clan branch inspection are tested in an eleven-feature campaign. A selected clan member does not become a clan chief or receive a title through enrollment. The sixteen-slot technical stress is not a multi-character story acceptance claim.
