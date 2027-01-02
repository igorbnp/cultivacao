# Verificação — candidata RPG textual 0.3

**Critério anterior à entrega:** não declarar uma campanha completa por passar testes de mecanismo. Recursos e população devem reconciliar, o jogador não deve conhecer estado remoto que não observou, previsão e recusas não alteram save, escolhas devem passar pela mesma autoridade do motor, persistência deve sobreviver a falha e retomada. Revisões de código em contexto independente exigiram novas contraprovas e correções.

## Evidência de trajetórias

| Prova | O que realmente foi executado | Limite |
|---|---|---|
| Origem Xianxia, seed 20270107 | Campanha independente com 36 dias no motor V6 original; seguiu no mesmo save durante adoção do motor integrado. Aprendizagem paga, provisões, viagem a pé, oficina com capital real, vendas ao preço efetivo, conhecimento local, calendário da seita, demonstração e aulas pagas. | No ensaio integrado em desenvolvimento: 231 dias totais, rev87/dia6071; Q aprendeu cultivo 1→2 em 14 dias de aulas pagas, esperou a janela institucional vivendo/trabalhando de verdade, apresentou-se por dois dias de exame, recebeu vaga e aceitou-a; ambos mortais e vivos. A saúde de Q caiu devido à decisão de subestimar provisões. A reprodução integral em fonte final confirmou os 231 dias: 11 decisões históricas, 76 novas, 13 recusas; reexecução exata a partir da fronteira v6, ledger e reload exatos. O resultado é reproduzível sem distribuir o save via `integral-xianxia-ceremony.test.mjs`. SHA do resultado nesse replay: `2354b24ba02d91424d900327cbb26dd547e4635cdde584ecd212f8059c07725f`. |
| Origem Xuanhuan, seed 20270107 | Em snapshot integrado antes da última correção de ocupação do mentor: gênese separada, 41 dias, 13 decisões duráveis e 3 recusas, exploração de dois protagonistas em sítios distintos; grau1 insuficiente, nova observação grau2, refinamento de três materiais e uma água em duas essências, custo de tempo/energia. Recarga e replay foram verificados nessa fonte. **RED na fonte final:** ao aplicar as restrições de disponibilidade real, o ensaio adaptativo de formação familiar não alcançou de forma confiável os níveis pretendidos em 80 tentativas delimitadas. A mecânica de refino continua coberta por testes de domínio e uma trajetória anterior, mas a progressão orgânica Xuanhuan final ainda não foi aprovada. | Não representa ascensão, matriz avançada ou era milenar. |
| Interface textual | Gênese completa de 16 anos decorridos; no snapshot anterior, conversa com pai, 30 dias de aprendizagem, salário90, habilidade1→2. A correção de disponibilidade significa que o pai agora interrompe após 12 dias por fadiga, pagando apenas 36. A prova final adaptou a decisão com mais 18 dias de trabalho artesanal: 31 dias com a conversa, 90 moedas de salários somados, habilidade1 e 12 dias reais de aprendizado preservados; não atribuiu habilidade indevida. Falta de contatos remotos, cancelamento e reabertura também são provados. Hotseat Xuanhuan com compromissos concorrentes; projeções separadas. | Política solo auxilia subsistência, não é um rival ambicioso. IA local real não foi conectada. |
| Instituições | Cenários qualificados, scheduler real: informação em conversa, prática testemunhada, calendário, candidaturas, exame com presença, concessão, aceite, sete dias de serviço e estudo, escola criada por jogador e candidato NPC consentindo e comparecendo. | Cenário qualificado não é promoção orgânica de um mortal; não certifica o sistema escolar de todas as eras. |
| Logística | Cenário qualificado, scheduler real: licença, abertura, travessia sazonal e paga, chegada após janela fechar, endereço conhecido, carta/carga entregue e confirmação transportada. Caminho real de 27 decisões, prazo de 120 dias. Outra cosmologia tem custos e requisitos distintos. | Não é campanha que atingiu rank3 organicamente; ver `game/LOGISTICS.md`. |
| Relações/família | Consentimento, gasto real, cuidado, gestação 270 dias, nascimento conservado, guardião, herança física, rumor atribuído, ausência e conhecimento localizado. Teste independente encontrou e corrigiu revelação de nascimento ao progenitor distante. | Sem controle por descendente após morte do protagonista; não há genealogia completa de todos os habitantes. |
| Política | Pacto local de autoridades com contato real, reserva e motivo do NPC, contribuição das duas tesourarias, ausência de serviço se recursos faltam, renúncia; 20 alimentos efetivamente entregues no dia32 de cenário qualificado. | Não é conquista de um mundo; não equivale a controle de território/pessoas. |
| Persistência | SQLite em POSIX, estado canônico integral, duas conexões, CAS, bloqueio de escritor e interrupção real de processo antes/depois de COMMIT. | Não prova queda de energia real, Windows ou milhões de eventos produtivos. Ver `game/STORE.md`. |

## Contraprovas independentes

- Relato de QA encontrou no V6 ingresso direto, estudo com mestre antes de vínculo e ausência de calendário. O candidato integrado bloqueia as rotas antigas de ingresso/ensino e exige conhecimento, demonstração, oferta, consentimento e presença em cada dia de compromisso.
- O pacto inicialmente mostrava resultados novos a ex-líder distante, aceitava registro `fulfilled` sem entrega e duplicava par ativo. Todos foram corrigidos com regressões e revisão independente.
- A revisão social encontrou progenitor remoto recebendo notícia como testemunha e identificação do filho através de várias projeções. Correção exige percepção local e conserva passado sem falsificar testemunho.
- Revisão da interface e storage exercita proposta obsoleta, perda de recibo, concorrência real e tentativa de gravar fora de diretorio privado. Contraprovas são mantidas nos testes, não somente no relatório.

## Execução reproduzível

```sh
npm test
npm run test:rpg
```

O teste histórico opcional recebe `CULTIVACAO_V6_FIXTURE` apontando para o save sintético autorizado de revisão242. Ele foi preservado fora do repositório público; sua ausência em uma execução pública significa que essa verificação específica foi pulada, não que o snapshot real foi fabricado. SHA-256 histórico `32ae70329cc9476cd1e4add1d07540170bbd0dc84589072e5f2eb5a79aaf964b`, dia6903, revisão242. O teste histórico verifica byte-identidade inicial, prefixo e ações futuras sem exames retroativos.

**Resultados locais da candidata:** `npm test` da base: 131/131; `npm run test:rpg` com a fixture histórica autorizada: 95/95, sem skips (Node 24.24.0/Linux). O teste independente Xianxia de 231 dias foi executado separadamente na fonte final; o corpo do teste não utiliza save pronto. O CI público sem fixture omite somente os grupos históricos explicitamente opt-in.

**Não medido como produto pronto:** campanha de duas vidas até encerramento hostil, ascensão/rivalidade secular, governo de mundos e sociedades interplanetárias completos, memória de milhões de anos, modelo de IA local real, campanha em Windows/Android, interfaces visuais aprovadas. Não fundir a candidata ou anunciar versão final por estes ensaios.
