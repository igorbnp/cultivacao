# Mestre de mesa fundamentado — candidato posterior ao 0.3

Base exata local: `c73e2df675b554059247266b9438b87227c1f227`.
Esta fatia modifica a interação com o motor integrado, não suas regras de mundo,
seus relógios ou seus saves. Não é uma nova release, não substitui PR #12 sem
revisão e não comprova todos os requisitos do RPG.

## Resultado esperado e efeitos proibidos

- Uma intenção cotidiana redigida naturalmente deve virar uma proposta
  mecanicamente compreensível, ou uma dúvida honesta, não um menu de ações.
- Uma sequência de intenções deve ganhar uma forma de plano que avança com
  novas decisões do jogador, não uma rotina automática escondida.
- O mestre apresenta a informação e a história que o protagonista realmente
  conhece. Não deduz segredo, causa oculta, emoção ou promessa de um NPC.
- A camada literária opcional não tem autoridade, não entra no save, não é
  reintroduzida no contexto do próximo comando, e não substitui o resumo factual.
  Não alegamos que uma validação textual prova toda a semântica de uma frase.
- Outro protagonista continua independente; somente seu controller autorizado
  é usado pelo planejador estratégico, e o jogador não recebe motivos privados.
- A retomada de uma partida não pode alterar inadvertidamente a autoridade
  sobre o segundo protagonista.

## Fluxo concreto

1. Frases offline são resolvidas por gramática conservadora: verbos comuns,
   duração explícita em dias/semanas, identidade familiar fundada no id de
   origem *e* na lista visível de parentes, nomes de competências/profissões.
   `Quero conversar com meu pai para aprender cerâmica` não inventa uma pessoa
   ou concede aprendizado: resolve o interlocutor conhecido e o assunto de
   uma ação de conversa. Para parentes posteriores sem papel conhecido, exige
   o nome em vez de inferir gênero/vínculo da ordem da lista.
2. Se a frase não é coberta, um modelo local configurado explicitamente pode
   retornar somente JSON tipado (ação, observação, plano, dúvida ou não
   suportado). IDs precisam constar na projeção; roteiros/rotinas e ações
   antigas incompatíveis não entram no plano. Dúvidas usam campos fechados,
   não uma suposta nova fala de NPC. O usuário pode usar o fallback JSON
   explícito do motor para outras regras.
3. Para “e depois”, “em seguida” ou ponto e vírgula, até quatro passos sugeridos
   podem ser armazenados **na sessão**, nunca no estado de mundo. A primeira
   etapa é pré-visualizada por sua revisão real. Cada `SIM` confirma apenas
   uma ação. `:proximo` exige desfecho registrado da etapa anterior, revisa
   as referências, disponibilidade e custos atuais e pede nova confirmação.
   Resultado parcial/recusado, estado concorrente ou referência perdida
   interrompem o plano. Uma pergunta factual não executa nem apaga o
   compromisso pendente. Falha do interpretador cancela a proposta anterior
   ainda não enviada; uma confirmação de resultado incerto conserva o ID
   para tentativa idempotente e bloqueia novo plano.
4. A narrativa factual agrupa somente recibos próprios recentes,
   acontecimentos locais observados e memórias testemunhadas ou atribuídas
   já projetadas. Uma seleção por modelo recebe IDs + resumos autorizados,
   no máximo 24 KB de itens completos antes do envelope; o resultado do
   modelo é somente IDs conhecidos e um tom de apresentação. Um boato continua
   atribuído e não confirmado; itens privados, futuros e de outro ator não
   aparecem. A data/revisão limita o alcance da apresentação.
5. `:narrar` é um pedido opcional separado de ambientação. `:narrar fala`
   só dramatiza uma conversa realmente registrada. A fala e a atmosfera
   aparecem **depois** dos registros, como não canônicas. A validação rejeita
   números, controles e termos de efeitos mecânicos/promessas mais óbvios;
   uma resposta inválida é omitida. Esse filtro é conservador e imperfeito:
   não demonstra ausência de toda alucinação. Por isso nenhuma prosa livre
   é tratada como conhecimento, estado, comando ou fala canônica. Não é
   persistida e não é usada pelo interpretador de intenções. O modelo local
   nunca controla o motor.
6. O adapter opcional do rival aceita `choose(q,{memory,preview})` e
   `reconstruct(q,history)`; o histórico é obtido pelo contrato
   `store.actorHistory('q',{limit:512})` e precisa corresponder à identidade
   imutável atual, revision e day da projeção. Caso não exista esse contrato,
   o modo reconstruível é recusado, sem reset silencioso. O adapter não
   fornece a duração ou a intenção do jogador p. A integração do planner
   estratégico efetivo e do actorHistory pertence à próxima composição,
   não está reivindicada como concluída neste snapshot.

## Fundamentos e escolhas

Esta fatia reutiliza a pesquisa já registrada no experimento de memória
narrativa (não importa um segundo mundo ou log):

- [Felt (Kreminski et al.)](https://mkremins.github.io/publications/Felt_SimpleStorySifter.pdf)
  fundamenta separar ocorrências de fatos selecionados por significado.
- [Neighborly, repositório dos autores](https://github.com/ShiJbey/neighborly)
  usa relações e transições de vida como matéria-prima da história generativa.
  Aqui são somente as transições já registradas pelo motor.
- [Concordia, publicação DeepMind](https://deepmind.google/research/publications/64717/)
  e [código](https://github.com/google-deepmind/concordia) inspiram separar
  observações individuais, mestre e autoridade de resolução.
- [Generative Agents (Park et al., 2023)](https://arxiv.org/abs/2304.03442)
  inspira seleção por relevância/recência, sem confundir a reflexão de um
  modelo com observação ou conhecimento canônico.

Comparamos texto livre como autoridade (rejeitado: não verificável) com
gramática fechada de uma ação (útil, mas frustrante em objetivos compostos).
Escolhemos planejamento tipado e confirmação por etapa mais apresentação
literária separada, porque permite expressão sem executar o futuro por
decreto. Não reproduzimos os motores ou textos dessas referências. Não
reivindicamos equivalência científica ou superioridade em qualidade narrativa.

## Provas e limites

```sh
node --test game/session.test.mjs game/master-next.test.mjs game/master-runtime.test.mjs game/play.test.mjs
```

Os testes focais contrariam IDs invisíveis, ações antigas, arrays esparsos,
rotinas, dados faltantes, fuga de confirmação, fatos forjados, memória
atribuída, estado futuro, interrupção parcial, tradução falha e alteração
não autorizada do controller. O teste de runtime cria uma campanha mortal
com SQLite pelo ponto de entrada textual real, joga as intenções offline,
reabre o mesmo save e testa o caminho efetivo de transporte de modelo por
`fetchImpl` sintético, sem chamar qualquer API ou endpoint. Isso mede a
integração do protocolo, não a inteligência, latência ou qualidade de um
LLM local verdadeiro. Os recortes de história são limitados aos dados já
projetados; não são um índice histórico de milhões de anos. O plano sugerido
não sobrevive ao reinício e o formato de save não foi modificado.

O fallback determinístico cobre apenas uma parte das intenções humanas em
português. A liberdade mecânica fora das operações do motor ainda requer
novas regras canônicas, e a qualidade de uma campanha de longa duração,
rivalidade, narrativa de dezenas de gerações e interação com modelo real
continuam **NAO_MEDIDO** por esta fatia.

## Contrato obrigatório na composição com dinastias

Este snapshot ainda usa o motor pré-dinastia. Na composição futura, o slot
`p|q` não identifica a pessoa: propostas e planos vinculam também
`view.world.actor.id`. Mudança da identidade invalida a proposta e impede
reenvio ao sucessor. Modelos, planos genéricos e o planner autônomo não podem
propor `continue-lineage` ou `retire-lineage`. O fluxo explícito da dinastia
deve ser integrado separadamente com as confirmações exatas
**CONTINUAR LINHAGEM** e **ENCERRAR LINHAGEM**, nunca SIM; a prova de sucessão,
permissões e replay pertence ao motor dinástico. Não atribuir ao sucessor
decisões, memórias ou recibos que só eram conhecidos pelo predecessor.
