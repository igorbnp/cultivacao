# Geopolítica textual: o que o personagem pode saber e fazer

Interface de RPG em português, sem novo motor. Geopolítica é opt-in (`--geopolitics`), inclui as regras cívicas, regionais e de clãs; preserva o save e o consentimento individual. O personagem enxerga apenas ocorrências locais, memória da última observação e relatos oficialmente recebidos. Não é um painel onisciente. `:detalhes` mantém a projeção integral para quem precisa do contrato técnico.

- `ver geopolítica`, `ver credenciais`, `ver notícias políticas`: estado observado e dia de referência, jurisdição, testemunhos e ordens realmente registrados. Distingue informação remota possivelmente desatualizada de observação local.
- `pedir credencial de visita para portal [ID] pelo pavilhão [ID]`: requer liderança, licença, governo e levantamento reais. Pedido não é aceitação. Credencial de origem não garante entrada no destino ou duelo.
- `inspecionar chegada [ID]` (autoridade), `responder à inspeção [ID] com cumprir|retirar-se|recusar` (visitante), `mediar ocorrência [ID]` (clã licenciado local), `restringir estrada [rota] por 30 dias devido à ocorrência [ID]` (governo): todas as propostas passam pela prévia real, discriminam custos e consentimento, e não executam sem SIM. Retirada solicitada não é deslocamento concluído.
- `enviar relato geopolítico [ID] para [pessoa conhecida] em até 2500 dias`: prévia postal revela duração nominal, postagem, combustível, endereço conhecido e dia de referência. A travessia e a entrega dependem do calendário físico, das rotas e da autoridade existente. Remetente não recebe automaticamente confirmação de entrega.
- Uma restrição legal aparece no caminho observável com data de validade conhecida; não altera por si só a janela física do portal. Uma manifestação de clã não se torna ordem governamental. Audiência exige oferta e consentimento humano, transfere recursos reais sob reserva do pavilhão e estabelece compromisso local finito; encerramento não cria combate automático. Rivalidade requer oferta e resposta separadas, pode causar dano ficcional fatal e nunca transfere território automaticamente. Os resultados não narram uma guerra ou combate sem o respectivo fato do motor.

## Prova de uso

`node --test game/geopolitical-ui.test.mjs`: origem adulta preparada com rank e confiança como premissas explícitas, ambos os controladores no ponto de origem. Contato, levantamento, permissão, despertar, travessia e inspeção foram realizados pelo motor antes de abrir a CLI SQLite. O viajante não tem credencial de patriarca: chegada notável não verificada, não se inventa clã ou hostilidade.

No terminal, a pessoa não investida de autoridade teve inspeção recusada, ID inexistente não virou ação e cancelamento não avançou o tempo. Respondeu à própria inspeção com custo real, enviou relato físico a destinatário conhecido, reabriu a sessão e confirmou que o destinatário remoto nada sabia antes da chegada. A notícia recebida preservou o dia de referência e o remetente não adquiriu conhecimento remoto automático. No backend provisório c4bd3e8: chegada dia 357, inspeção dia 358, despacho dia 360, entrega dia 1447; referência dia 359, reabertura exata. Não se trata de um título ou resultado fabricado nem de carreira orgânica desde o estágio mortal.

A campanha de dois grandes clãs usa outras provas materiais do motor. Este teste não mede todos os conflitos institucionais, a qualidade de um narrador de IA real ou a experiência estética.

## Referências de desenho (não são regras copiadas)

- [Atlas Games — Ars Magica: Covenants](https://www.atlas-games.com/product_tables/AG0280): o contexto de uma organização, recursos e disputas internas sustentam aventuras distintas do feito individual. Inspirou separar custódia/autoridade institucional da pessoa, não adotar regras de combate ou ambientação da obra.

A suíte padrão `npm run test:rpg` executa os testes de interface geopolítica auto-contidos (incluindo trajetória física e controles de privacidade/descoberta); somente os três casos adicionais de benchmark com clã reconhecido dependem de checkpoint externo sintético. O teste opcional de clã reconhecido usa `CULTIVACAO_GEO_UI_LAWFUL` apontando para checkpoint sintético real emitido pelo benchmark de travessia/credencial (não inclui o checkpoint nos commits). Percorre admissão, mediação do clã, proposta, consentimento, bloqueio do desafio enquanto pacto vigente, término explícito e confronto consentido. Os nomes/IDs partem da projeção atual.

- [Blades in the Dark — The Faction Game](https://bladesinthedark.com/faction-game): escala de facção e relações de facções são dimensões distintas do feito individual e variam por ações. Aqui a distinção é implementada com autoridade e custódia físicas, não importando seus valores ou sistema.
- [Chaosium — Pendragon: Noble’s Handbook](https://www.chaosium.com/pendragon-noble-s-handbook-hardcover/): compromissos de propriedades, mercado e períodos de inatividade lembram que uma campanha não se reduz à resolução de um confronto. Este RPG mantém calendário e recursos canônicos próprios.

### Validação sobre o backend final

Predecessor congelado `7086931b2a8f3e57cfe2d72cd118731b4d2243f9`, árvore `51708c676c6f6689a69ce51ec3c347f408650e88` (cadeia PR25 corrigida). A opção de geopolítica atravessa criação, importação, transação e reabertura SQLite sem substituir os modos de elenco; `castSummary` continua exclusivamente no conjunto habilitado. A prova de notícia física acima foi repetida com as mesmas datas no backend final.

O checkpoint sintético de clãs reconhecidos foi produzido por decisões reais: Q despertou o portal; P solicitou e recebeu sua credencial da autoridade de origem, atravessou e encontrou o conselho local. A interface não importa ou publica esses bytes como parte do produto. Em cópias independentes da fronteira no dia 406:
- dia 412, admissão, mediação, audiência proposta (sem transferência), consentida (30 moedas por 5 comida e 5 água), compromisso local bloqueou desafio, encerramento explícito, novo desafio com confirmação separada e dano consensual real. Sem ordens políticas automáticas e sem transferência de clãs;
- dia 411, recusa do visitante, protesto do clã, restrição real de estrada pelo governo (ação de revogar do patriarca recusada), mediação, cumprimento e revogação pela autoridade; a mesma estrada voltou a ter prévia admissível. Nenhuma guerra automática;
- a alternativa de recusar audiência é testada separadamente: recusada, sem recibo de troca e sem desafio criado.

A leitura e apresentação são restritas à identidade selecionada, incluindo diário e recibos próprios: uma ação concluída pelo outro participante não aparece no diário deste protagonista somente porque compartilham o relógio. A visão de ocorrências testemunhadas é distinta de diário pessoal. A cena anuncia propostas de credencial, audiência e rivalidade **somente** quando são destinadas à pessoa selecionada, no mesmo sítio físico, ainda dentro do prazo; não expõe propostas remotas, enviadas pelo próprio ator ou vencidas. A prévia continua sendo necessária.
