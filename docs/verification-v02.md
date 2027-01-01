# Verificação 0.2

Relatório da candidata 0.2; resultados locais no snapshot integrado. Um resultado de teste de contrato não equivale a aprovação estética ou de diversão. A versão 0.1 continua publicada e seus testes permanecem ativos.

## Contraprovas antes de construir

- `node tests/anti-clicker-v01.mjs`: reproduziu 64/64 ascensões a pelo menos um milhão de anos via bot passivo na base 9848a3d. As 32 sementes Xianxia usaram exatamente 59 ações; as 32 da via chamada Xuanhuan, 64. Nenhuma exploração, combate, comércio ou gestão necessários. Este é um resultado **contra** a profundidade da versão 0.1.
- Terreno: módulo 0.2, 10/10 grupos. Stress de 1.000 mapas encontrou 14 minas sem afloramento montanhoso; após correção, zero em 1.000. A contraprova foi incorporada à suíte.
- Regras iniciais testadas separadamente, antes de integração: 14/14 grupos; estoque e moedas conservados em ciclos de compra/venda, rejeição atômica, custos de alquimia e caminhos de poder separados. Teste isolado não comprova integração.

## Bordas atacadas na integração

- Ataque letal em snapshot inicial: o ator que arremata uma vítima teve o próprio job contado como cancelado e concluído, produzindo gravação recusada pelo validador. Oráculo mínimo: gerar seed 77, avançar 24 horas, salvar e carregar. Teste permanente deve detectar duas terminações de um job e validar o save produzido pelo próprio motor.
- Escassez com comida disponível: repouso recuperava a vitalidade perdida de inanição e coleta era recusada quando fome alta. Em 6 cenários de 1 ano (3 seeds × 2 packs), 7–11 NPCs em fome persistente apesar de comida em sítios reais. A contabilidade de todos os bens estava correta, mas isso **não** provava uma economia viva. O ensaio A/B deve mostrar que uma fonte verdadeiramente exaurida tem consequência (sem inventar comida/moeda), mas fontes acessíveis permitem sobrevivência e recirculação.
- Ascensão contemplativa inicial chegou ao teto local em 4/4 seeds, menos de 8 dias, apenas santuário/reclusão e cuidados básicos, sem atividade econômica. O oráculo exige escolha material entre via contemplativa e via institucional, sem grind obrigatório. Avaliar as duas vias legítimas, além da tentativa passiva.
- O cache de rotas assume terreno fixo; por injeção sintética (não uma mecânica de jogo na 0.2) a primeira versão devolveu uma rota antiga, mas o executor recusou atravessar o obstáculo real. Se o terreno se tornar mutável, invalidar o cache fará parte do contrato do mundo.

## Evidência no motor congelado

Motor `e24aeb2018d8b3fe387eff3b3a2fe1dc962fd7585fcaa2a50a2b3c8df4821674`, regras `7fa7b32e5b2809eafe036b146f37c1fb7dc4af39c93997702dbb732197642ff7 (apenas linha vazia EOF removida em integração; comportamento idêntico ao 7ac926de)`, mundo `f91486656401b8243af9c801078843d1089cdcb270eb778edd2a1bab0104240f`.

- **131/131** testes no checkout integrado Node 26.13.1 (53 legados; 10 geografia, 20 regras, 9 motor, 19 aceite independente e 20 campanhas/contraprovas), sem skips. `npm test`. A contagem de testes antigos é regressão de compatibilidade da 0.1, não prova de escala causal da 0.2.
- 16 campanhas reais pela API pública, 4 seeds × 4 caminhos, 4/4 controles sem herb bloqueados antes da primeira ascensão. Regras iniciais permitiam chegar ao teto local sem atividade material; agora contemplação demanda ervas, escola cobra taxa conservada em caixa local, Xuanhuan usa afinidade com matéria e catalisadores. Os caminhos chegam ao primeiro nível sem manipular estado. Intervalos medidos no snapshot intermediário: contemplativo 34–38 h, 6 comandos, −8 moedas; disciplina 37–46 h, 5–6 comandos, −6 moedas; Xuanhuan escolar 70–84 h, 8 comandos, −13 moedas; oficina/comércio 46–55 h, 8–9 comandos, −27 moedas. Esses tempos são do jogo, não minutos reais. Revalidado por suite com motor final.
- Revisor independente 14/14 × 30 dias, 56 idas/voltas de save, 25 humanos vivos incluindo jogador, 5 bens conservados e terminações de jobs únicas. Saves 1,337–1,589 MB (bytes decimais).
- O ator que executa ataque letal não conta mais duas terminações; 7 grupos RED iniciais passaram. Rejeição de save inválido e roundtrip do save produzido em combate/viagem, sem duplicação de recursos. Não é garantia antifraude: efeitos históricos adulterados não são prova criptográfica.
- Comércio: após o primeiro conserto da fome ainda houve estagnação monetária em 29/40 mundos de holdout; o problema era concentração de moeda nos mineradores e consumo de recursos gratuitos pelos ricos. Agentes especialistas passaram a comprar comida quando útil; condições reais de coleta, comércio em vilas/escola e gastos de ofício recirculam moeda. O teste final independente do integrador em 6 mundos (3 seeds × 2) mostrou 24 NPCs humanos vivos, fome grave 0, compras no último mês 23–44 e vendas 64–107, residual zero nos 5 bens e cultivadores/sábios presentes no teto local, saves válidos. As regras continuaram a permitir falta extrema: zerar todos estoques e capacidade de comida em fixture sintética no snapshot da correção causou mortes, sem moeda/comida artificial.
- A agenda Xianxia foi atacada novamente: cultivadores estudavam indefinidamente ao buscar domínio que o santuário não concede. O motor final corrigiu prioridade de Qi e compreensão e busca de catalisadores. Não promover avanço só pelo tempo de simulação.

- **52/52** avaliações de stress opt-in (32 regressões/holdouts e 20 observações anuais de 2 mundos durante 10 anos), 72,781 s no ambiente de desenvolvimento paralelo. Todos os gates pré-fixados: população humana ≥20, jogador vivo, sem fome grave persistente por 72h, compra e venda efetivas no último mês, ambas classes de NPC acadêmico com pelo menos um avanço, conservação dos 5 bens, save e limites. Exemplo Xuanhuan42 no ano 10: 24 NPCs humanos, 8 acadêmicos rank4, mês final 17 compras/91 vendas, 12.942 transações NPC acumuladas, 332.004 eventos arquivados e 2.908 recentes, save 813.014 caracteres. Não significa que cada mercado individual esteja sempre líquido: aldeias mantiveram fluxo quando o mercado central se esvaziou. `npm run stress:sim` reproduz. Cronologia local de dez anos não prova milhões.

## Entrada real do jogador

`npm run test:sim:browser`: 32/32 grupos no checkout integrado pelo coordenador; após corrigir mensagem contextual residual ao iniciar nova jornada, 33/33 no agente autor da UI com o mesmo motor final; Chromium, perfil temporário, nenhuma exceção JavaScript ou requisição a terceiros. Inclui movimentação física, trabalho e comércio com duração, NPCs autônomos em avanço 16×, pausa, controle WASD, mapa clicável/zoom, ordem repetível, cancelamento, contexto de pessoa e locais, poderes distintos, exportação/importação literal e save legado intacto. Conflito sequencial de duas abas detectado e recuperado; duas gravações exatamente simultâneas NAO_MEDIDO. Inspeção visual 6 combinações de 2 perfis e 375/768/1440 px, contexto visível e focável, sem overflow; alvo de toque 44px. Visual é provisório e não aprovado por jogador.

## Enxugar / bancada

`npm run bench:sim`, 5 repetições independentes de estado novo, seed 42 Xianxia, Node26.13.1, notebook de desenvolvimento. Cada horizonte produziu hash de save idêntico entre repetições. Ambiente com outros agentes ativos; estes números não são latência universal.

| Horizonte | Mediana | Pior das 5 repetições | Save (bytes) | Eventos recentes |
|---|---:|---:|---:|---:|
| 24 h | 8,37 ms | 22,44 ms | 159.234 | 445 |
| 720 h / 30 d | 37,10 ms | 48,08 ms | 1.436.492 | 5.138 |
| 8.760 h / 1 ano | 1.669,36 ms | 1.873,83 ms | 646.553 | 2.300 |

Browser 16× após 30 dias em snapshot intermediário: 11 gravações de 1,20–1,39 MB, custo síncrono de escrita 2,5–3,1 ms, sem long tasks observadas em 5s. Não trocar por armazenamento complexo ou reduzir durabilidade sem evidência de gargalo. A medida não separou cada fase de serialização/renderização e não comprova p95 em hardware externo.

## Limites e próxima etapa

- Território local 56×34, 10 sítios e 24 NPCs humanos iniciais + 2 criaturas + avatar; não é cosmos, nem simulação individual de toda uma população histórica. Simulação por hora; não há salto multiescala de milhões de anos. NPCs que morrem podem ser substituídos por coorte externa finita, sem modelo completo de nascimentos/hereditariedade.
- A crônica retém eventos recentes, agregado de contagens antigas e linhagem focal; a história de cada NPC por décadas não é preservada integralmente. Escala macrocósmica e histórico durável são etapa própria.
- As escolhas de ascensão têm custos e diferentes soluções, mas teto local/ritmo de 4 patamares não é progressão final. Não existe ainda gestão completa de seitas ou ensino individual de mestres.
- Mapa visual, jogabilidade longitudinal real, diversão, distribuição desktop/Android, hardware variado, recuperação de perda física ou gravações perfeitamente concorrentes: NAO_MEDIDO. O aceite humano decide se a direção do jogo serve.
