# Sustento da casa e aprendizado — opção v1

A recuperação não é um prêmio automático: requer membro adulto na sede, liderança presente e decidida, necessidade atual e dias efetivos registrados de serviço/estudo. Cada casa tem política própria, com limite por período. Rações faltantes são transferidas do estoque real ou compradas com moeda real de sua tesouraria, sem criar riqueza. Não concede créditos de estudo. A liderança controlada por outra pessoa precisa autorizar previamente. Mudança de autoridade, ausência, morte ou recursos insuficientes interrompem o compromisso; o recibo conserva o que ocorreu.

O mentor particular ocupa seus dias de ensino e recebe ração e pagamento reais somente sob esta política. O custo vem do pagador real; nenhuma renda ou trabalho duplo é inventado. Termos anteriores à adoção não mudam retroativamente.

## Jogar

```sh
node game/play.mjs --new --modo dupla --dynasty --livelihood
node game/play.mjs --resume --modo dupla
```

A adoção sobre campanha existente exige ambos livres de compromissos. A consulta e a prévia são somente leituras; a política entra no estado canônico na primeira decisão aceita. As duas opções podem ser adotadas em qualquer ordem. Comandos:

- `ver recuperação` — direitos adquiridos, disponibilidade, motivo, cotação e histórico próprios.
- `pedir recuperação por 3 dias` — proposta sujeita à confirmação e execução física.
- `autorizar recuperação de [pessoa presente] por 3 dias` — liderança controlada.
- `pedir recuperação por 3 dias com autorização ID` — só uma autorização conhecida.
- `:ultimo` e `:diario` — recibos próprios, não suposições do mestre.

## Compatibilidade e evidência

Schema 8 é a linhagem original; 9 é sustento original; 13 combina as duas políticas com mapa canônico `{dynasty:1,livelihood:1}`, slot e ator real. Os registros antigos não são reescritos. Uma adoção não pode desaparecer de registros posteriores. Não há transferência automática do direito institucional ao descendente.

Os testes exercitam ambos os sentidos de adoção, SQLite, reabertura, recibo idempotente, controle de descendente após nascimento e morte real, manipulação estrutural de mapa/versão/slot e abandono de política. São cenários físicos de fronteira, não campanhas completas de ambos os gêneros. O teste opcional com o checkpoint privado de 304 dias reproduz a recuperação real, retorno a serviço/estudo e salário independente. Não há afirmação de perfeição nem garantia de acesso universal ao sustento.
