# Protagonista autônomo — próxima onda do Cultivação

## Objetivo e limites

Não é um bot de apoio que trabalha somente até vencer o prazo da decisão do
jogador. O rival consulta exclusivamente sua própria projeção e escolhe um
compromisso com duração independente. O relógio de campanha já escalona os
dois compromissos: o jogador humano pode recuperar a vez enquanto o rival
continua ocupado. Ele não recebe a ação, saldo, destino, duração pretendida,
ficha, planos ou decisões privadas do protagonista humano.

A política atual é **heurística determinística orientada a objetivos**, com
preparação de meios e replanejamento depois da conclusão/recusa. Não é uma
implementação completa de busca GOAP/A*, não se proclama ótima, nem atribui
a si mesma conquistas. Compromissos são candidatos até o preview real e
recebimento do motor; o rival não escreve saldos, status, relações, títulos,
níveis, conhecimento ou eventos. A derrota e a morte permanecem possíveis.
Ausência de ação viável pausa o ciclo, sem espera automática inventada.

## Fundamento de engenharia

Foram comparados dois conceitos diretamente nas exposições de seus autores:
- Jeff Orkin, GDC 2006, [Three States and a Plan: The AI of F.E.A.R.](https://gdcvault.com/play/1013459/Three-States-and-a-Plan): separar o objetivo do caminho de ações, modificar a estratégia quando a execução fica inviável. Aqui isso inspira os meios necessários à próxima prática, educação, vínculo ou produção; não copiamos uma arquitetura tática de combate nem reivindicamos implementar busca A*.
- Kevin Dill e Dave Mark, GDC 2010, [Improving AI Decision Modeling Through Utility Theory](https://www.gdcvault.com/play/1012410/Improving-AI-Decision-Modeling-Through2d), e GDC 2012, [Embracing the Dark Art of Mathematical Modeling in AI](https://www.gdcvault.com/play/1015683/Experimental-Design-of-Shadow): utilidade dependente do contexto e fatores relevantes, separáveis da execução. Aqui pontuações transparentes mudam por saúde, energia, meios, progresso real, vagas e calendário observado; números são decisões de projeto calibradas por jogo real, não dados científicos.

Autores discutem agentes substantivamente diferentes de um simulador social
de milênios; a adaptação e os resultados aqui são nossos. A escolha inicial
de heurística explicável, em vez de busca global ou modelo pago, reduz
dependência e risco de omniscência. Uma futura pesquisa comparativa deve
medir busca local de estados hipotéticos e políticas concorrentes mantendo
o mesmo motor e projeções autorizadas, sem chamar qualquer hipótese de fato.

## Contrato de integração

O modo `--modo rival` usa `Session` e `store.actorHistory('q',{limit:512})`.
A memória consultiva é reconstruída a cada decisão a partir da projeção
autorizada e de até 512 atos, resultados e ativos da pessoa atual, preservando
as decisões entre aberturas do save. Não há arquivo secundário nem estado
durável paralelo. Os recibos de predecessor, atos do protagonista humano e
resultados sem ligação ao pedido próprio são excluídos. A reconstrução
rejeita histórico de outro ator, data ou revisão. IDs opacos de pedidos
seguem o contrato do motor (inclusive espaços e Unicode, sem usar o
identificador de entidade como restrição). O teste de importação CLI
percorre cinco chaves e preserva protótipos e recibos; a sessão também verifica
a revisão e identidade antes e depois de cada preview e antes do commit.

```js
const q = await store.view('q');
const history = await store.actorHistory('q', {limit:512});
const memory = reconstructRivalMemory(q, history);
const d = await chooseRivalAction(q, {
  memory, preview: action => store.preview('q', action)
});
```

A execução ocorre exclusivamente pela sessão, por solicitação única ao
motor, com revisão esperada e compromisso independente. A memória limita
visitas, cooldowns, ativos e recibos; não é conhecimento ilimitado. Um
resultado parcial ou fracasso conhecido pode mudar a estratégia, mas não
inventa progresso. A história anterior à janela limitada pode perder
influência no planejamento; as conquistas e recursos canônicos não somem.

Candidaturas, exames, mentorias, capital da oficina, saúde, energia e
alimentação são precondições observadas. Quando a recuperação opcional de sustento está adotada, a política pode
aceitar somente a oportunidade explicitamente oferecida pela própria casa,
com verificação das rações faltantes e regras do motor. Compra de insumos antes de ações
longas e preparação de reserva de exame preservam o risco físico real;
trabalho remunerado usa seu contrato diário. Uma reserva suficiente não
é recomprada diariamente à custa do próprio sustento. Uma candidatura
ativa não é repetidamente patrocinada. Oferta recusada não vira execução.

Não há modelo de linguagem neste módulo, nem chamada externa ou uso de
Codex. O mestre opcional local interpreta as ações do jogador; o rival
continua a política determinística e não recebe a consulta humana.

## Evidência experimental e controles

- 30 casos de política: subsistência sem estoque, recusa, reserva de tempo
  e contas, compromisso de exame, recuperação, memória própria sem
  contaminação de resultados alheios, trajetos permitidos, ativos e
  alternativas produtivas. Os casos sintéticos não provam uma vida inteira.
- Primeira trajetória natural (seed 20270103, Xianxia) fracassou no avanço
  de ofício e sem alternativa ficou rank0 durante 120 decisões. Depois da
  correção de fundamentos alternativos, o mesmo cenário chegou ao rank1.
  Na repetição final foram 140 decisões próprias e 122 humanas roteirizadas,
  dia 7620, revisão 262, rank1, HP108, ofício3. Viagem física ao centro,
  três demonstrações de 14 dias, primeira oferta expirou, segunda
  aceita e método próprio aprendido no dia 6983, após 14 dias e 28 moedas.
  Nenhuma filiação ou promoção foi inventada.
- Controle de produção: oficina do mesmo cenário econômico operado pelo
  motor. Política anterior alternou retirada e reposição de 50 moedas,
  receita zero; política corrigida comprou 10 insumos por 80 moedas,
  produziu 20 cerâmicas em 10 dias e vendeu por 155. Isso demonstra
  a correção local; não prova lucro sustentável.
- Trajeto Xuanhuan seed 20270117: 140 decisões próprias / 107 decisões
  humanas roteirizadas, dia 7405, revisão 247. Rank1, HP108, ofício3 e
  51 moedas. Viagem física ao centro, patrocínio pessoal, candidatura,
  exame de 2 dias na data marcada (falhou legitimamente com nota 6 de 7),
  retomada da formação, oficina fundada, insumos comprados, produção
  e venda reais. Nenhuma filiação automática.
- Nas duas trajetórias o jogador humano foi uma política de sustento
  roteirizada, não um segundo agente estratégico. Os cinco livros de bens
  e o balanço populacional fecharam; o save serializado reabriu idêntico.
  Execute `npm run test:rpg:rival-long` para reproduzir no motor atual.
- Controle independente de sobrevivência: diante de 1 moeda, energia 8,
  nenhuma ração, utilizou água e recursos locais, trabalho quando elegível,
  alimentação e descanso efetivos. Após 49 decisões, HP100, energia44,
  91 moedas; nenhuma criação gratuita de bem.
- Controle independente de filiação: participou de 7 dias de serviço
  com consumo real de recursos da instituição, depois 7 dias de estudo
  com 7 créditos debitados e prática e insight efetivos; nenhuma
  promoção direta. Cenário admitido previamente pelo motor, não afirma
  que esta foi uma campanha autônoma completa desde o nascimento.
- Testes da sessão CLI cobrem a duração maior do compromisso de q em
  relação ao de p, ausência de vazamento em saída, retomada do save e
  compatibilidade com os modos anteriores. Um teste opcional usa o
  save sintético de cerimônia indicado por CULTIVACAO_RIVAL_MEMBER_FIXTURE.
  O teste de recuperação usa CULTIVACAO_RIVAL_RECOVERY_FIXTURE, outro
  save sintético jogado com membro esgotado. Ambos passaram pelo CLI
  real; o modo combinado dinastia+sustento também reabriu sem perder
  a sua adoção.

- Respostas locais em encontro explicitamente preparado: identidade
  do outro protagonista nunca é motivo suficiente. Recebida oferta hostil,
  personagem neutro ou inferior retira-se; com relação negativa observada,
  vantagem de grau aparente, saúde, energia, competência e rações próprias,
  pode aceitar um único confronto já oferecido. Não conhece a vida,
  técnica oculta nem a saúde do outro. A elegibilidade de mentor ou
  contato local não depende de IDs originais ou sucessores. Quatro testes do motor verificaram
  retirada e resolução, reconhecimento não letal e ausência de prêmio
  inventado; os três confrontos hostis conservaram bens e população e
  reabriram exatamente. Isso não
  prova inimizade orgânica desde a infância.

## Limites

Ainda não está medido: inimizade duradoura entre protagonistas desde
origens distantes, domínio completo de seitas por agentes concorrentes,
guerras intermundiais autônomas, vida por milhões de anos, otimização de
longo prazo, variedade narrativa por IA ou equilíbrio universal. Os dois
gêneros têm provas delimitadas, não uma garantia de resultados ou cultura
equivalente. A política é um passo de integração, não uma campanha
completa nem um mestre perfeito.


## Política de líderes de grandes clãs (mesmo modo rival)

`--modo rival` escolhe a camada estratégica quando a própria projeção
comprova um líder de estágio 4 ou superior e dois ou mais pavilhões visíveis.
Não depende do nome do personagem, origem preparada ou identidade de um
oponente. Mortal, discípulo ou sucessor sem essa condição continuam com a
política anterior. Cada ação ainda percorre a mesma prévia, confirmação pela
autoridade do motor e recibo canônico. O histórico consultado é apenas o do
ator; nenhuma duração de compromisso ou plano do jogador entra no cálculo.

Prioridades situacionais:

- Sustento próprio e deveres registrados; missão somente por necessidade
  material observada na sede, prova de atividade posterior e encerramento
  explícito. Financia pavilhão com custódia própria; não saca tesouro para si.
- Continuidade institucional: oficial local conhecido antes de expedição;
  designação de sucessor sujeita à resposta da pessoa e ao conselho. Não muda
  controle do jogador, não aceita sucessão pessoal automaticamente.
- Portal levantado fisicamente, autorização separada, credencial de origem
  verificável, calendário, ração calculada para ausência e eventual retorno.
  Sem garantia de regresso: a política não atravessa outro portal sem credencial
  aceita nem presume governo estrangeiro; pode permanecer em outro mundo.
- Serviço cívico em dias distintos, relações locais, endossos independentes
  e petição sob autoridade do conselho; cumpre obrigações de auxílio ou
  orçamento realmente registrado, no sítio correspondente. Não compra
  consentimento nem converte mandato em soberania.
- Audiência e resposta local a ocorrência conhecida, com licença, provisões
  e termos reais. Respeita inspeção, faz propostas ou aceita/recusa; não
  presume consentimento, não fecha uma fronteira por conta do clã.
- Obrigações domésticas e continuidade; não abandona dependentes para uma
  travessia e não cria uma parceria por decreto. Estudo de ecologia segundo
  o gênero e trabalhos locais curtos entre decisões.

Postura inicial diplomática: não propõe duelo hostil nem assume rivalidade
com pessoa desconhecida. Para oferta hostil comum adota retirada própria;
nenhuma declaração de guerra ou óbito é forçada. A resposta opcional a séries ficcionais exige evidências e consentimento
independente, não um nome-alvo.

Prova focada `node --test game/strong-clan-rival.test.mjs`: cenário preparado
reduzido (128 nomeados mais 2 milhões de afiliados agregados por clã), partida
real de terminal até dia 9, segundo líder realmente delega sede, levanta portal,
presta dois serviços materiais em dias distintos, oferece designação (NPC
decide) e observa ciclo próprio; primeiro jogador não vê planos ou recibos
privados. Retomada SQLite reproduz a decisão estratégica. Em mundos iguais,
com o primeiro jogador comprometido por 1 ou 90 dias, a decisão inicial do
segundo é idêntica. Cenário separado redistribui estoques existentes: missão
local emitida, financiamento efetivo do pavilhão e prova de cumprimento
seguidos de encerramento, até dia 3. Controles sintéticos verificam autoridade,
custódia, consentimento e ausência de credencial. Não prova audiência
completa, guerra, regresso, longevidade, escala padrão de 20 mil nomeados ou
competência universal da política.


### Resposta opcional a séries, sem escolher pelo jogador

Com `--modo rival --rivalry-series` explicitamente em cada sessão, o jogador
pode propor, escolher sua rodada ou retirar-se. O segundo decide somente sobre
uma série oferecida/ativa que o inclui, sem ler o compromisso do jogador.
A política não inicia nova série: exige contraparte reconhecida, admissão
territorial real, enmidade dirigida ou conflito conhecido e ausência de
promessa vigente/restrição antes de aceitar uma rodada própria. Sem esses
requisitos, ou em condição física insuficiente, retira-se. Mesmo se ambas
as decisões forem aceitas, a rodada é do motor; retirada de um participante
não causa ferimento da rodada. Não se calcula vitória de antemão.
Sem a opção explícita, o modo rival não aceita nem avança séries.
O modo dupla/elenco mantém o controle independente manual já existente.
O modo solo de subsistência não participa.

Verificação focal: uma pequena campanha preparada com admissão estrangeira
efetivamente registrada, audiência formal proposta e recusada, e convite
explícito do jogador percorreu a interface SQLite. Uma rodada teve duas
escolhas diferentes e resultado concreto; o jogador encerrou a série na
rodada seguinte sem novo dano. Os testes permanentes também verificam a
recusa de uma oferta sem evidência, bloqueio sem autorização explícita,
projeções sintéticas de relações/pactos/restrições e prévia recusada/obsoleta.
Isso não é prova de vitória, morte, hostilidade inevitável ou campanha longa.

### Jornada de credencial de origem

Um dirigente forte que levantou pessoalmente um portal qualificado, atualmente
observado e desperto pode procurar a própria autoridade competente quando ela
não está na fronteira. O planejador consulta apenas o levantamento registrado,
o histórico canônico do próprio ator e as estradas locais visíveis. A lista de
pavilhões conhecidos orienta visitas, não fornece um mapa de ligações ou sede
secreta. A prévia do motor continua necessária em cada deslocamento e pedido.
Após uma assinatura independente, o retorno é físico; credencial não abre
portal, não garante entrada estrangeira e não permite viagem sem a janela e
as provisões conservadoras de ida e eventual volta. Uma expedição institucional
própria já financiada e ainda em prazo conserva seu destino e limite temporal;
a política não compra provisões para desvio nem retira a liberdade do jogador.
Deveres urgentes, exames,
delegação, saúde e dependentes continuam limitando a decisão. Uma tentativa
rejeitada não produz atalho, assentimento ou avanço de tempo.

A prova focal inclui controles contra histórico alheio ou obsoleto, ausência
de despertar, dependentes e estrada recusada. A reprodução longa sintética
com 128 membros nomeados por clã é `npm run bench:rpg:origin-credential`;
não é prova de campanha integral ou de toda topologia possível.
