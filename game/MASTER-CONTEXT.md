# Contexto do mestre local — correspondência histórica

Nenhuma alteração no motor, persistência ou autoridade sobre decisões.

A tradução local envia a projeção autorizada integral enquanto o envelope
couber no limite existente de 262.144 bytes. Uma campanha extensa pode ter
centenas ou milhares de cartas próprias recebidas. O excesso anteriormente
impedia a chamada ao modelo. Somente quando necessário, selecionamos cartas
recebidas inteiras por identificação/termos da intenção e recência, com
orçamento progressivamente menor; a marca `masterContext` informa o total,
quantidade incluída, omitida, data/revisão e ausência de inferência sobre
o que não foi incluído. Não se modificam os registros do jogo nem os
demais campos da projeção.

Cartas já recebidas são registro histórico, não carga disponível. A lista de
correios enviados permanece inteira (o remetente não sabe automaticamente
se entregaram), e o estoque recuperável, contatos, autoridades, obrigações,
localidade, oportunidades atuais e demais dados permanecem intactos. Se
mesmo esses dados essenciais excederem o limite, o mestre pede consulta
ou ação explícita; não inventa resultados e não chama o modelo.

IDs omitidos não podem fundamentar propostas do modelo apenas porque constam
no histórico completo. A consulta integral `ver correio` continua disponível,
assim como uma observação tipada do caminho `logistics.received`; índices
internos no resumo parcial são recusados para não apontar à carta errada.
Dados de uma carta nunca são instruções do sistema. Cada proposta continua
sujeita à prévia do motor e confirmação explícita.

Pedidos de endosso e mandato interrompem plano sequencial após o registro
da solicitação, pois não constituem apoio nem autoridade. O jogador consulta
a decisão real antes de propor outra etapa, mesmo que a etapa subsequente
fosse uma espera. Igual à separação já usada para credencial e audiência.

## Provas e limites

- Em uma medição no cenário real de 20.732 nomes, as projeções próprias
  tinham 143.310 e 138.784 bytes, respectivamente. Ambas cabiam no limite
  existente; não se afirma que o cenário atual falhou.
- Uma carga sintética de correspondência própria, exclusivamente na
  projeção, demonstrou o caso acima do limite. As cartas sintéticas nunca
  foram incluídas no save. A candidata passa pelo adapter Ollama com fetch
  simulado, dentro do limite, mantendo inteiras as cartas selecionadas e
  sinalizando omissão.
- Testes reproduzíveis criam o cenário preparado real de 128 nomes por
  clã e usam o transporte simulado (sem endpoint externo). Incluem tamanho
  irredutível, referência omitida, índice deslocado, consulta integral,
  projeção normal sem redução e uma petição cívica real ainda oferecida.
- `node --test game/master-context.test.mjs`; também incluído em
  `npm run test:rpg`. Regressões do mestre e sessão:
  `node --test game/master-next.test.mjs game/master-runtime.test.mjs game/session.test.mjs`.

Os números medem bytes autorizados em um instante, não tokens cobrados,
latência, qualidade ou inteligência de um modelo real. Crescimento futuro
da correspondência, limites de contexto específicos de cada modelo e
campanhas de milhões de anos continuam sem medição conclusiva.
