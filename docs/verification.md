# Qualificação da primeira versão jogável

Meta: uma partida completa com progressão, escolhas materiais entre Xianxia e Xuanhuan, persistência, mundo evolutivo, uso real em navegador e salto legítimo a milhões de anos. Método de engenharia: Casa, pesquisa de nível 2, revisão independente, contraprovas e medição antes de propor otimizações.

## Evidências executadas

| Escopo | Estado | Prova |
|---|---|---|
| Núcleo integrado | PASSOU | `npm test`, Node 26.13.1 Linux x64: 53/53, sem skips, 3,68 s na execução final. |
| Campanha completa por ações públicas | PASSOU | Seed 42, 80 ações: 11.140.420 anos; fundação, discípulo, ruína revisitável, via Xuanhuan e retorno à Xianxia; replay com save/reload, 141.947 bytes. |
| Longevidade e continuidade | PASSOU | Revisão independente: cinco gerações em 499.999.910 anos, 356 ações legítimas; 10.582 eventos, 128 blocos históricos, 307.354 bytes; ruína própria preservada. |
| Salto e causalidade | PASSOU | 2 milhões de anos, 8 seeds, partição profunda exatamente igual; 60 milhões no teste de mundo isolado. |
| Regressão/fuzz | PASSOU | 480 comandos independentes em 12 seeds, mais 480 no teste autoral; entradas inválidas rejeitadas, invariantes e roundtrip. Revisão final isolada rejeitou 17 estados contraditórios. |
| Maestria e balanceamento | PASSOU | Antes da correção 53 ações sem outra mecânica permitiam chegar ao último estágio. Após o gate, 24 de 24 jornadas em quatro alternativas e duas vias; spam de ataque não domina os duelos avançados (estágio 10: 12/24 vs 24/24 vitórias táticas). |
| Controles reais | PASSOU | `node tests/browser-controls.mjs`: 41/41, Chromium, cliques, teclado, mercado, alquimia, formação, tesouro, técnica, batalha, viagem, morte, reinício, exportação/importação e conflito sequencial entre duas abas; zero exceções e pedidos externos. |
| Jornada longa no navegador | PASSOU | `node tests/browser.mjs`: 40 verificações, 76 ações de progressão por cliques reais, ano 11.140.419, 141.785 bytes e histórico de nove blocos; visita à própria ruína e domínio Xuanhuan, recarga idêntica. |
| Visual e acessibilidade focal | PASSOU | Capturas observadas em 375, 768 e 1440 px; sem overflow horizontal; alvos visíveis mínimos de 44 px; teste de texto ampliado e nome longo; mapa de 15 nós com conexões reais. Ajuste focal de tablet: Atlas 221 → 728 px em 768, sem overflow em cinco larguras e capturas 375/1440 idênticas antes/depois. |
| Enxugar | PASSOU | Sete subprocessos independentes, checksums idênticos; medianas de 1,53 ms (+1 milhão) e 1,86 ms (+10 milhões), save de 146.238 bytes. Nenhuma micro-otimização especulativa. Ver [desempenho](performance.md). |

## Revisões e correções reais

- Gate de ascensão acrescentado após reprodução do percurso que ignorava formação, alquimia, técnicas e combate. Quatro alternativas; domínio e leis exigidos para acesso Xuanhuan, mesmo ao mudar de via tardiamente.
- Combate com intenções, guarda, exposição e foco; contraexemplos de spam e leitura tática.
- Limite de fundações impede ação anunciada como disponível quando o mundo recusaria; custos e mensagens coerentes.
- Datas de eras exatas e compactação de histórico com invariantes; contraprovas para origem, contagens e limiares adulterados.
- Reinício pós-morte exige decisão; importação inválida preserva progresso. Detecção de versão alterada em outra aba impede a sobrescrita no cenário sequencial ensaiado.
- Clique de entrada em combate não deve deixar o inimigo fora da área visível; regressão validada. Ações colapsáveis, navegação e mapa do reino atual reduzem a densidade.
- Código original, sem dados reais; nenhuma dependência de execução externa obrigatória.
- CI inicial executou matriz duplicada por push e PR na mesma branch; restringimos push à main para manter a mesma matriz de quatro testes por PR, sem reduzir cobertura.

## Limites

**NAO_MEDIDO:** diversão e balanceamento longitudinal por jogadores humanos, aparência aprovada pelo mantenedor, navegador móvel físico, leitor de tela, durabilidade sob falha física de disco e simultaneidade atômica de gravações de abas. Armazenamento local não é backup do computador. Use exportações. Ocorrências antigas são compactadas em resumos; não se promete o texto integral de todo evento de meio bilhão de anos. A preparação segura de tribulação é acessível, mas o aprofundamento do seu risco/recompensa continua uma evolução de design.

Os testes estabelecem uma versão inicial jogável e medem efeitos específicos, não que todo conteúdo futuro esteja completo.
