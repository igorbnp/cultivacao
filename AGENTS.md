# Cultivação — Engenharia do projeto

- Este é o repositório público do jogo. Não inclua saves de jogadores reais, nomes pessoais, credenciais, dados da máquina ou material sem licença.
- Núcleo determinístico em `src/world.mjs`, `src/game.mjs` e `src/mechanics.mjs`; UI em `src/app.mjs`, CSS e SVG originais. Não faça a UI depender de estado mutável escondido fora do núcleo. Preserve o contrato de ações e valide saves antes de substituir uma partida.
- O tempo é uma escala de jogo, não tempo real. Preserve a invariância por partição dos saltos de mundo e a causalidade dos eventos. Detalhe antigo é compactado; marcos, causas e ruínas importantes devem continuar consultáveis. Mudança de formato de save precisa de compatibilidade/migração explicitamente testada.
- Para cada alteração: declare resultado e efeito proibido, faça teste com caso válido e contraprova, rode `npm test` e `git diff --check`. Alteração de interface também exige uma jogada real e inspeção de capturas desktop/tablet/mobile; ajuste de desempenho exige uma referência comparável. Não trate aprovação automatizada como aprovação estética.
- Use branches e PRs, revisão de mérito independente, sem force-push. Documente o que foi medido em `docs/verification.md` ou no PR; não reivindique progresso ou otimização sem evidência.
- Leia [arquitetura](docs/architecture.md), [pesquisa](docs/research.md) e [guia de jogo](README.md) antes de mudar as mecânicas centrais. Não introduza dependência sem lacuna demonstrada.
