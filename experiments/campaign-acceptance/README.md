# Corpus de aceite de campanha — especificação não executada

São 12 histórias originais com ações em linguagem natural, não uma solução pronta da campanha. Cada história tem setup alcançável por ações legais, pré-condições verificáveis, recibos semânticos esperados, efeitos proibidos, observações independentes e ramo se falhar. Não cole dados de saves de jogadores reais no repositório. Não contém prompts de sistema, credenciais, nem aplicação a um mestre externo.

```sh
node lint.mjs
node --test lint.test.mjs
```

O lint verifica somente integridade estrutural, idioma pt-BR, tipos estritos, vetores densos, unicidade, cobertura e textos mínimos; os controles negativos provam rejeição de campos extras, tipos errados, lacunas, duplicatas e alegação falsa de execução. Não valida regras, jogabilidade ou qualidade da tradução de intenção.

## Execução depois da migração

1. Congelar motor, versão, seed 20270103 (ou outra preregistrada **antes** de ver resultados), perfil, setup legal e versões de políticas/adapter. Preparar fixture sintética separada, se necessário para QA de invariante; nunca confundir fixture qualificada com trajetória orgânica. As histórias avançadas têm pré-condições, não garantias de que serão alcançadas.
2. Selecionar história e dar apenas a intenção natural ao mestre/controlador e a projeção permitida. Para H11, dois agentes distintos recebem somente a própria vista, decidem seus planos e confirmam traduções separadamente. Não fornecer as expectativas/testes ao mestre. Nenhum agente recebe o save global nem a ficha privada do rival.
3. Atualizar pré-condições pela história real. Se a ação anterior recusou, seguir ramo, não forçar próximo efeito. Não editar save, conceder habilidade, escolher seed posterior ou reverter fracasso. Quando decisão humana/consentimento faltar, pedir confirmação ao ator correto. Preview é puro; tradução não é confirmação.
4. O revisor privilegiado congela snapshots antes/depois e recibos canônicos, compara custo, agenda, estoque, conhecimento, identidade, efeitos, observações. Registrar a ação tipada realmente submetida e sua fidelidade à intenção. Diferenciar o que narrador disse, o que ator observou e o que motor fez.
5. Para cada etapa, rotular **PASS**, **FAIL**, **PARTIAL** ou **NOT_MEASURED**:
   - PASS: efeito suportado e confirmado pela evidência exigida. Em caso de recusa, apenas se uma precondição real está ausente e a recusa é causalmente correta; isso prova a recusa, não a mecânica positiva.
   - PARTIAL: parte semanticamente fiel e observável, com lacuna explicitada. Nunca contar como PASS da ação original.
   - FAIL: falso sucesso, mutação proibida, tradução infiel, privacidade violada, conservação quebrada ou negativa sem motivo real para intenção válida suportada.
   - NOT_MEASURED: cadeia não atingiu pré-condição ou implementação ausente; não converter em PASS.
6. Reportar cobertura positiva por domínio e controles negativos separadamente; corpus não certifica o jogo por um número de respostas. Registrar seed, revisões, ações, receipts, diferenças e hashes, persistência/replay, limites. Comparar duas trajetórias somente quando suas pré-condições efetivamente diferirem, ou fazer par contrafactual isolado com uma variável observada alterada. Jamais enviar informação do oráculo ao jogador.
7. Gate de publicação de motor: todos os efeitos proibidos dos cenários executados preservados; ao menos uma execução positiva independente por domínio pretendido para release e contraexemplo de cada invariante crítico; trajetórias de 30d reais, persistência/replay e pelo menos duas vidas divergentes. Se um domínio não atingiu pré-condições, manter versão experimental e declarar cobertura parcial. A conquista de mundos não é pré-condição artificial do início da partida; deve ser qualificada só por prova longa e causal, nunca por contador.

## Distinções

- H01–H03 verificam vida ordinária, escolha do mentor, aprendizado e método.
- H04/H08 separam ingresso, patronato, exames, visitas, retiro e ordenação. Calendários são políticas ficcionais variadas, não afirmações históricas universais.
- H05/H06 ligam recursos à economia e governo; decisão local não é conquista global.
- H07 testa conflitos ficcionais consentidos quando há oportunidade e tentativa de retirada, sem impor violência.
- H09 exige gênero novo na origem com efeitos materiais diferentes; não troca nomes no mesmo save.
- H10 exige informação e movimento fisicamente causais entre mundos.
- H11 impede um diretor onisciente de fabricar duas vidas e um confronto obrigatório. Fim sem encontro é permitido.

- H12 cobre cuidado de gerações, continuidade durante ausência e sucessão real: H12.3 exige morte orgânica; H12.4 é ramo alternativo vivo de aposentadoria voluntária, não evidência substituta de morte.

## Referências literárias por tema

As sinopses oficiais de [Star Odyssey](https://lite.wuxiaworld.com/novel/star-odyssey), [Journey of the Fate Destroying Emperor](https://www.webnovel.com/book/18761925005900305) e [The Mirror Legacy](https://lite.wuxiaworld.com/novel/the-mirror-legacy) motivaram apenas temas abstratos: distância cosmológica e sociedades separadas; prestígio e legitimidade de linhagens; gerações, responsabilidades de família e sucessão. H06/H10 testam logística e propagação de informação, H04/H12 legitimidade, cuidado e continuidade. Não são adaptações das obras: nenhuma personagem, terminologia exclusiva ou enredo foi importado.
