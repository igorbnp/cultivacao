# Cultivação · Crônicas da ascensão

Um RPG de simulação de eras inspirado nos gêneros xianxia e xuanhuan. Nasça mortal, desenvolva seu cultivo e deixe um legado em um mundo que continua mudando enquanto você medita. A criação, as regiões, os personagens, os eventos e as ilustrações são originais.

## Jogar

[Jogar no navegador](https://igorbnp.github.io/cultivacao/) (edição publicada no GitHub Pages).

O jogo roda em navegadores modernos, sem servidor de aplicação, conta, downloads de dependências ou telemetria. Depois de baixar o repositório:

```sh
python3 -m http.server 8080
```

Abra <http://localhost:8080>. No Windows, se o Python foi instalado pelo launcher, use `py -m http.server 8080`. Não abra `index.html` como `file://`: os módulos JavaScript e a gravação por origem precisam de HTTP.

Escolha seu nome e a semente, leia **Como jogar** e comece. A mesma semente e as mesmas escolhas reproduzem o mundo. Prepare as tribulações e preste atenção à longevidade. As seitas e os discípulos não ficam congelados durante longas reclusões. Você pode continuar a linhagem depois da morte, ou criar um novo mundo. A via Xuanhuan é opcional.

Exporte o save periodicamente. O progresso automático fica no armazenamento do navegador, associado à origem; não é sincronizado entre dispositivos. Importação e restauração usam versões validadas do estado.

## Sistemas da versão inicial

- Cultivo, longevidade, estágios, saúde, tribulações, ascensão e sucessão.
- Mundo procedural em três planos, com regiões ligadas, civilizações e economia que evolui por acontecimentos.
- Seitas, discípulos, relações, fundações, ruínas, linhagens e crônica.
- Mercado, coleta, alquimia, técnicas, tesouros e formações.
- Combate tático por turnos, habilidade, foco, defesa, cura e retirada.
- Xuanhuan: leis cósmicas, domínio, técnicas e regiões exclusivas; a via Xianxia continua disponível.
- Interface adaptada a telas estreitas, com modo de texto maior, mapa, tutorial e grupos recolhíveis.

O projeto é uma primeira versão jogável, não o jogo definitivo. A densidade narrativa, o balanceamento de longo prazo e novas cosmologias devem evoluir com partidas humanas e novas provas. O motor usa acontecimentos e compactação das eras, não a simulação individual de cada dia ou de cada integrante das populações. Não há dependência de IA em execução.

## Engenharia e provas

```sh
npm test
npm run test:browser
npm run test:controls
npm run bench
```

A suíte de núcleo exige Node.js 22 ou posterior. O ensaio real de navegador usa Chromium instalado (configure `CHROMIUM` se necessário) e salva capturas e arquivos sintéticos em um perfil temporário, sem acessar seu histórico de navegação.

- [Arquitetura, escopo e critérios](docs/architecture.md)
- [Pesquisa e referências](docs/research.md)
- [Provas da entrega](docs/verification.md)
- [Desempenho medido](docs/performance.md)
