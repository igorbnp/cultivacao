# Cultivação · Mundo vivo

RPG de mesa solo ou dupla, em mundo persistente original. As histórias começam em origens mortais e são resolvidas pelo motor: tempo, família, trabalho, deslocamento, aprendizado, instituições e cultivo precisam de causas e recursos existentes. Xianxia e Xuanhuan são cosmologias independentes escolhidas na criação da campanha.

## Jogar a candidata textual 0.3

**Candidata em desenvolvimento, não versão final.** Linux/POSIX, Node.js 24+; sem dependências externas. Para começar uma campanha privada, fora do checkout:

```sh
npm run play -- --new --genre xianxia
```

Retomar a mesma campanha:

```sh
npm run play -- --resume --modo solo
```

O terminal recebe intenções em português, inclusive sequências explícitas: cada etapa é revalidada após a anterior e requer confirmação. A narração opcional de ambiente é identificada como ficção não canônica, nunca como regra ou fato aprendido. Por exemplo, converse com um personagem realmente encontrado, proponha uma aprendizagem e confirme `SIM`; o relógio e a subsistência avançam apenas pelo motor. Use `:ver`, `:diario`, `:acoes` e `:ajuda`. O segundo protagonista tem sua própria trajetória; o modo solo atual usa uma política limitada de subsistência e não um rival estratégico. O modo dupla possibilita controle local separado. Ao continuar uma partida, escolha explicitamente `--modo solo` ou `--modo dupla`; jamais atribuímos ao computador o outro protagonista por uma retomada implícita. A IA local é opcional e traduz intenções para ações, sem decidir resultados. Leia o [manual do RPG](game/README.md).

**Não há promessa de simulação perfeita.** O motor híbrido modela oito mundos, 64 polidades e 1.024 regiões; a maior parte da população é agregada por coortes. Participantes e instituições identificados têm estado próprio. Campanhas de milhões de anos, domínio completo de mundos, guerra entre impérios, criatividade sem limites de regras e integração real com um modelo local são objetivos ainda não aprovados. Acompanhe [arquitetura](docs/architecture-rpg-v03.md), [pesquisa](docs/research-rpg-v03.md) e [resultados da candidata](docs/verification-rpg-v03.md).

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
npm run test:rpg
npm run test:sim:browser
npm run bench:sim
npm run stress:sim
node tests/anti-clicker-v01.mjs
```

Node.js 22 ou posterior para as versões web; o RPG textual exige Node 24+ em POSIX. O último comando é uma contraprova explícita da versão legada, não um critério de aprovação. A prova de interface usa Chromium instalado e perfis temporários, sem acessar partidas reais.

- [Documentação legada 0.1](docs/architecture.md)
- [Pesquisa 0.1](docs/research.md)
- [Provas 0.1](docs/verification.md)
- [Desempenho 0.1](docs/performance.md)
