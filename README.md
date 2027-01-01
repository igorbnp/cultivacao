# Cultivação · Mundo vivo

RPG de simulação em 2D, com tempo autônomo, território procedural, habitantes e recursos materiais. Esta é a reconstrução da versão incremental 0.1; a estrutura e regras da 0.2 não tratam Xianxia como uma etapa a ser convertida em Xuanhuan. O mundo, os personagens, os nomes e as ilustrações são originais.

## Jogar a candidata 0.2 localmente

Depois de baixar este branch:

```sh
python3 -m http.server 8080
```

Abra <http://localhost:8080/simulator/>. No Windows, use `py -m http.server 8080` se o launcher estiver disponível. Não abra os módulos por `file://`. O jogo não exige conta, serviço externo, download de dependências em runtime ou telemetria.

Escolha a cosmologia ao criar a jornada (Xianxia ou Xuanhuan). O objetivo inicial é sobreviver e alcançar um primeiro avanço real de poder; o mapa é navegável pelo teclado e mouse, o tempo pode ser pausado e acelerado. Interaja com locais, habitantes e estoques concretos em vez de escolher ações globais que concedam recompensas imediatamente.

**Escopo:** a 0.2 é o primeiro território vivo. Escalas planetárias/cósmicas, gestão institucional profunda e milhões de anos causalmente simulados são o objetivo futuro, não uma promessa desta fatia. Veja [contrato de arquitetura](docs/architecture-v02.md), [pesquisa de novels e simuladores](docs/research-v02.md) e [provas 0.2](docs/verification-v02.md).

## Versão legada 0.1

A versão incremental inicial continua no [GitHub Pages](https://igorbnp.github.io/cultivacao/) e na raiz local. A chave e o formato de save 0.2 são separados; não há conversão automática de mundos incompatíveis. Exporte a partida desejada para preservação e transferência manual. A versão 0.1 é mantida como referência de origem e contraprova de profundidade, não como equivalente da nova simulação.

## Engenharia

```sh
npm test
npm run test:sim
npm run test:sim:browser
npm run bench:sim
npm run stress:sim
node tests/anti-clicker-v01.mjs
```

Node.js 22 ou posterior. O último comando é uma contraprova explícita da versão legada, não um critério de aprovação. A prova de interface usa Chromium instalado e perfis temporários, sem acessar partidas reais.

- [Documentação legada 0.1](docs/architecture.md)
- [Pesquisa 0.1](docs/research.md)
- [Provas 0.1](docs/verification.md)
- [Desempenho 0.1](docs/performance.md)
