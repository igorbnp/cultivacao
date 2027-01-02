/** Read-only human-facing diplomacy. Sources are actor projection and committed
 * receipts, never canonical hidden incident tables or invented NPC statements. */
const labels={
 'lawful-visitor':'visitante com credencial reconhecida','unverified-visitor':'notável sem credencial confirmada',
 'restricted-arrival':'chegada sob restrição','evidenced-obstruction':'obstrução registrada',
 'consensual-duel':'duelo consensual registrado','hostile-attack':'agressão não consentida registrada',
 'issued-clan-credential':'credencial de clã emitida','clan-charter':'carta de clã',
 'border-arrival':'chegada estrangeira','unverified-arrival':'chegada ainda não identificada politicamente','leader-harm':'dano a liderança estrangeira',
 observed:'observada',inspection:'em inspeção','under-review':'em análise',admitted:'entrada admitida',monitored:'em observação',
 obstructed:'obstruída','admitted-after-mediation':'entrada admitida após mediação','withdrawal-requested':'retirada solicitada (não viagem concluída)',
 inspect:'inspecionar',welcome:'acolher',monitor:'monitorar',comply:'cumprir',withdraw:'pedir retirada',refuse:'recusar',
 mediate:'mediar',protest:'protestar',gate:'portal',road:'estrada',market:'mercado',
 active:'ativa',expired:'expirada',revoked:'revogada',accepted:'aceita',declined:'recusada',
 offered:'oferecida',pending:'pendente',requested:'solicitada',visit:'visita',trade:'comércio',audience:'audiência',challenge:'desafio',
 returned:'retornado',delivered:'recebido','dispatched-as-known':'enviado; recepção não confirmada pelo remetente',
 treasury:'tesouraria',inventory:'inventário próprio',branch:'custódia do pavilhão',
 'host-government':'tesouro do governo local','visitor-inventory':'inventário do visitante','clan-branch':'custódia do pavilhão',
 'visitor-inventory-and-origin-government':'visitante e tesouro do governo de origem',
 'origin-identity':'identificação de origem, não autorização de entrada no destino','host-admission':'admissão pelo governo local','host-review':'avaliação pela autoridade local','local-border-review':'avaliação pela autoridade local','local-clan-response':'manifestação do clã local','host-branch-hospitality':'hospitalidade do pavilhão anfitrião','accepted-as-known':'aceita conforme último registro conhecido'
};
const title=x=>labels[x]??x??'não registrado';
const goods=x=>Object.entries(x??{}).map(([k,v])=>v+' '+({coin:'moedas',materials:'materiais',essence:'essência',food:'comida',water:'água'}[k]??k)).join(', ');
export function restrictionText(r){
 return r?.restricted&&r.restriction? ' — restrição legal '+r.restriction.id+' até dia '+r.restriction.endsAt+'; não é garantia de passagem ao expirar':'';
}
export function geoSceneHint(v){
 const g=v.geopolitics,a=v.world?.actor,site=v.world?.site?.id,day=v.day,lines=[];
 if(g)lines.push('Geopolítica: '+(g.incidents??[]).length+' ocorrência(s) conhecida(s). Use "ver geopolítica" (informações datadas, locais ou recebidas).');
 if(!a?.alive||!site)return lines.length?'\n'+lines.join('\n'):'';
 const inspection=(g?.incidents??[]).find(i=>i.visitor===a.id&&i.site===site&&i.status==='inspection');
 if(inspection)lines.push('Você é o visitante convocado na ocorrência '+inspection.id+'. Consulte a inspeção antes de responder.');
 for(const c of g?.credentials??[])if(c.issuer===a.id&&c.site===site&&c.status==='offered'&&Number.isSafeInteger(c.expiresAt)&&c.expiresAt>=day)lines.push('Pedido de credencial '+c.id+' aguarda sua resposta como emissor local. Use "ver credenciais"; a prévia verifica elegibilidade.');
 for(const x of g?.audiences??[])if(x.host===a.id&&x.site===site&&x.status==='offered'&&Number.isSafeInteger(x.expiresAt)&&x.expiresAt>=day)lines.push('Audiência '+x.id+' aguarda sua resposta como anfitrião local. Use "ver audiências"; a prévia verifica presença e recursos.');
 for(const c of v.progression?.contests??[])if(c.stake==='hostile'&&c.to===a.id&&c.site===site&&c.status==='offered'&&Number.isSafeInteger(c.expiry)&&c.expiry>=day)lines.push('Desafio '+c.id+' aguarda sua resposta. Use "ver desafios"; pode recuar ou consentir separadamente.');
 return lines.length?'\n'+lines.join('\n'):'';
}
export function geoObservation(g,site){
 const lines=['GEOPOLÍTICA CONHECIDA — títulos de clã não conferem governo de um território.'];
 if(!(g?.incidents??[]).length)lines.push('Nenhuma ocorrência geopolítica observada ou recebida.');
 for(const i of g?.incidents??[]){
  const local=site?.id===i.site;
  lines.push(`\n${i.id} • ${title(i.kind)} no dia ${i.observedAt}; local ${i.site}, jurisdição ${i.polity}.`,
   `${local?'Observação local':'Estado conhecido (pode ter mudado)'} no dia ${i.asOf}. Visitante: ${i.visitorName??i.visitor}. ${title(i.classification)}; ${title(i.status)}.`);
  if(i.credential)lines.push('  Credencial registrada: '+title(i.credential.kind)+(i.clan?' do clã '+i.clan:'')+'.'+(i.credential.issuer?' Emissor '+i.credential.issuer+'.':'')+(Number.isSafeInteger(i.credential.verifiedAt)?' Verificada dia '+i.credential.verifiedAt+'.':''));
  else lines.push('  Nenhuma credencial política confirmada; não se presume hostilidade ou título.');
  if(i.review)lines.push(`  Autoridade ${i.review.actor}: ${title(i.review.decision)} no dia ${i.review.day}.`);
  if(i.borderAnswer)lines.push(`  Resposta do visitante ${i.borderAnswer.actor}: ${title(i.borderAnswer.answer)}, dia ${i.borderAnswer.day}.`);
  if(i.harm)lines.push(`  Registro de dano no dia ${i.harm.day}: ${i.harm.actor} → ${i.harm.target}. ${i.harm.kind==='consensual-duel'?'Consentimento registrado.':'Sem consentimento registrado.'}`+(i.harm.death?' Morte registrada.':''));
  if(Array.isArray(i.harm?.effects))for(const e of i.harm.effects)lines.push(`  Efeito registrado no participante ${e.actor}: dano ${e.damage}, saúde ${e.hp}; ${e.alive?'vivo ao término registrado':'morte registrada'}.`);
  if(i.status==='admitted-after-mediation')lines.push('  Mediação e cumprimento registrados. Revogação ou expiração de restrições depende da autoridade e das condições físicas, não de uma ordem do clã.');
  for(const c of i.clanResponses??[])lines.push(`  Clã ${c.clan}: ${title(c.answer)} por ${c.actor}, dia ${c.day}; não equivale a uma ordem governamental.`);
  for(const o of i.orders??[])lines.push(`  Ordem conhecida ${o.id} — ${title(o.scope)} ${o.route}, ${title(o.status)}; até dia ${o.endsAt} (registro do dia ${i.asOf}).`);
 }
 if(g?.orders?.length)lines.push('\nRESTRIÇÕES LOCAIS CONHECIDAS',...g.orders.map(o=>`${o.id}: ${title(o.scope)} ${o.route}, ${title(o.status)}; dia ${o.issuedAt}→${o.endsAt}.`));
 lines.push('\nCREDENCIAIS CONHECIDAS');
 if(!g?.credentials?.length)lines.push('Nenhum pedido ou credencial conhecido.');
 for(const c of g?.credentials??[]){
  lines.push(`${c.id}: ${title(c.status)}; portal ${c.gate}; propósito ${title(c.purpose)}.`+
    (c.applicant?' Solicitante '+c.applicant+'.':'')+(c.issuer?' Emissor '+c.issuer+'.':'')+
    (Number.isSafeInteger(c.offeredAt)?' Pedido apresentado no dia '+c.offeredAt+'.':'')+(Number.isSafeInteger(c.validUntil)?' Validade registrada até dia '+c.validUntil+'.':Number.isSafeInteger(c.expiresAt)&&c.status==='offered'?' Prazo de resposta até dia '+c.expiresAt+'.':''));
 }
 lines.push('\nAUDIÊNCIAS E HOSPITALIDADE');
 if(!g?.audiences?.length)lines.push('Nenhuma audiência própria conhecida.');
 for(const a of g?.audiences??[]){
  lines.push(`${a.id}: ${title(a.status)}; visitante ${a.visitor}, anfitrião ${a.host}; ${a.coin} moedas do visitante por ${a.food} comida e ${a.water} água do pavilhão.`+
   (Number.isSafeInteger(a.asOf)?' Estado conhecido no dia '+a.asOf+'; não confirma vigência atual.':'')+
   (Number.isSafeInteger(a.endsAt)?' Término registrado até dia '+a.endsAt+'.':Number.isSafeInteger(a.expiresAt)?' Resposta até dia '+a.expiresAt+'.':''));
  if(a.status==='active')lines.push('  Compromisso local vigente entre signatários; não implica aliança global nem altera automaticamente relações pessoais.');
 }
 lines.push('\nRELATOS FÍSICOS');
 if(!g?.reports?.length)lines.push('Nenhum relato político próprio enviado ou recebido.');
 for(const r of g?.reports??[])lines.push(`${r.job}: ocorrência ${r.incident}; ${title(r.status)}. Estado conhecido no dia ${r.snapshot?.asOf??r.compiledAt}; despacho dia ${r.dispatchedAt}.`+(Number.isSafeInteger(r.deliveredAt)?' Recebido dia '+r.deliveredAt+'.':''));
 lines.push('A prévia confirma presença, autoridade, custódia e elegibilidade; relato recebido pode estar desatualizado. Nenhum desafio, duelo, conquista ou entrega resulta automaticamente de uma intenção diplomática.');
 return lines.join('\n');
}
export function geoActionLabel(x,person=id=>id){
 switch(x.kind){
  case 'geo-request-credential':return `Solicitar credencial de ${title(x.purpose)} para ${x.gate} pelo pavilhão ${x.branch}; aguarda decisão da autoridade`;
  case 'geo-answer-credential':return `${x.answer==='accept'?'Aceitar':'Recusar'} a credencial ${x.credential}`;
  case 'geo-review-arrival':return `${title(x.decision)} a ocorrência ${x.incident} como autoridade local`;
  case 'geo-answer-border':return `Responder à inspeção ${x.incident}: ${title(x.answer)}`;
  case 'geo-clan-response':return `${title(x.answer)} a ocorrência ${x.incident} em nome do clã; não é decisão governamental`;
  case 'geo-impose-closure':return `Solicitar restrição política de ${title(x.scope)} ${x.route} por ${x.term} dias, ligada a ${x.incident}`;
  case 'geo-lift-closure':return `Revogar a restrição ${x.order}`;
  case 'geo-request-audience':return `Pedir audiência a ${person(x.target)} sobre ${x.incident} por ${x.term} dias; visitante oferece ${x.coin} moedas por ${x.food} comida e ${x.water} água do anfitrião`;
  case 'geo-answer-audience':return `${x.answer==='accept'?'Aceitar':'Recusar'} a audiência ${x.audience}`;
  case 'geo-end-audience':return `Encerrar compromisso local ${x.audience}`;
  case 'offer-rivalry':return `Propor rivalidade a ${person(x.target)} na disciplina ${x.discipline}; aguarda resposta`;
  case 'respond-rivalry':return `${x.stance==='engage'?'Enfrentar':'Recuar do'} desafio ${x.offer}`;
  case 'geo-dispatch-report':return `Enviar relato físico ${x.incident} para ${person(x.target)}, prazo máximo ${x.deadlineDays} dias`;
  default:return null;
 }
}
export function geoPreviewText(action,preview){
 if(action.kind==='offer-rivalry')return '\nRivalidade proposta, não combate imediato. O destinatário poderá recuar ou consentir; confronto ficcional pode ser fatal.';
 if(action.kind==='respond-rivalry')return action.stance==='engage'?'\nAceitar confronto ficcional pode ferir ou matar os dois; não transfere autoridade ou patrimônio.':'\nRecuar é uma resposta, não derrota territorial.';
 const t=preview?.termosDiplomaticos;
 if(!t)return '';
 if(['geo-answer-credential','geo-answer-audience'].includes(action.kind)&&action.answer==='decline'){
   const quoted=['coin','materials','governmentCoin','governmentMaterials','hostFood','hostWater'].filter(k=>Object.hasOwn(t,k)).map(k=>t[k]);
   const zero=quoted.length>0&&quoted.every(n=>n===0);
   return '\nTermos: recusar a proposta não cria '+(action.kind==='geo-answer-credential'?'credencial nem validade':'audiência nem pacto')+'. '+(zero?'Nenhum pagamento ou fornecimento previsto.':'Confira os custos registrados na prévia exata.')+' Os prazos do pedido recusado não passam a vigorar.';
 }

 const numbers=[Number.isSafeInteger(t.coin)?t.coin+' moedas':null,Number.isSafeInteger(t.materials)?t.materials+' materiais':null].filter(Boolean).join(', ');
 const government=[Number.isSafeInteger(t.governmentCoin)?t.governmentCoin+' moedas':null,Number.isSafeInteger(t.governmentMaterials)?t.governmentMaterials+' materiais':null].filter(Boolean).join(', ');
 const conditional=action.kind==='geo-request-credential'?' Custo somente se a autoridade aceitar depois; o pedido não concede a credencial.':action.kind==='geo-request-audience'||t.conditional?' Transferência somente se o anfitrião competente aceitar; pedido não cria pacto.':'';
 const hospitality=Number.isSafeInteger(t.hostFood)&&Number.isSafeInteger(t.hostWater)?' Hospedagem a partir do pavilhão: '+t.hostFood+' comida e '+t.hostWater+' água para o visitante.':'';
 return '\nTermos: '+title(t.scope)+'. '+(t.payer?'Custódia: '+title(t.payer)+'. ':'')+(numbers?'Recursos '+numbers+'. ':'')+(government?'Recursos do governo '+government+'. ':'')+
 (Number.isSafeInteger(t.validityDays)?'Validade máxima '+t.validityDays+' dias, limitada pelas condições verificadas. ':'')+
 (Number.isSafeInteger(t.term)?'Prazo '+t.term+' dias. ':'')+hospitality+conditional;
}
export function geoOutcome(r){
 switch(r.type){
  case 'geo-credential-requested':return `Pedido ${r.credential} apresentado ao emissor ${r.issuer} para ${r.gate} (${title(r.purpose)}). Aguarda consentimento; não autoriza entrada nem duelo.`;
  case 'geo-credential-answered':return `Credencial ${r.credential}: ${title(r.status)}.`+(Number.isSafeInteger(r.validUntil)?' Validade registrada até dia '+r.validUntil+'; a entrada no destino continua sujeita à autoridade local.':'');
  case 'geo-audience-requested':return `Audiência ${r.audience} proposta ao anfitrião ${r.host} no pavilhão ${r.branch}. Aguarda resposta; nenhuma transferência ou pacto ainda comprovado.`;
  case 'geo-audience-answered':return `Audiência ${r.audience}: ${title(r.status)}.`+(r.status==='active'?` Visitante entregou ${r.coin} moedas e recebeu ${r.food} comida e ${r.water} água do pavilhão. Compromisso local até dia ${r.endsAt}; não é paz global.`:'');
  case 'geo-audience-ended':return `Compromisso local ${r.audience} encerrado por signatário; não inicia combate automático.`;
  case 'rivalry-offered':return `Desafio ${r.offer} proposto a ${r.target}, válida resposta até dia ${r.expiry}. Nenhum combate ocorreu com a proposta.`;
  case 'rivalry-withdrawn':return `Participante ${r.withdrawn} recuou do desafio ${r.offer}; não houve confronto.`;
  case 'rivalry-resolved':return `Confronto consentido ${r.offer} registrou ${(r.participants??[]).map((id,i)=>id+': dano '+r.damage[i]+', saúde '+r.hp[i]+(r.alive[i]?'':' (morte registrada)')).join('; ')}. Uma rodada; nenhuma transferência de propriedade ou autoridade.`;
  case 'geo-reviewed':return `Autoridade registrou ${title(r.decision)} para ${r.incident}. Custódia utilizada: ${goods(r.cost)}.`;
  case 'geo-border-answered':return `Resposta ${title(r.answer)} registrada para ${r.incident}; situação ${title(r.status)}.`+(r.status==='withdrawal-requested'?' Nenhuma viagem foi concluída por esta resposta.':'');
  case 'geo-clan-responded':return `Clã ${r.clan} registrou intenção de ${title(r.answer)} sobre ${r.incident}; isto não encerra a ocorrência nem impõe ordem governamental.`;
  case 'geo-closure-issued':return `Restrição ${r.order} emitida por ${r.term} dias sobre a ocorrência ${r.incident}. Custódia usada: ${goods(r.cost)}.`;
  case 'geo-closure-lifted':return `Restrição ${r.order} revogada; condições físicas de passagem continuam independentes.`;
  case 'geo-report-dispatched':return `Relato ${r.job} da ocorrência ${r.incident} despachado (estado conhecido no dia ${r.asOf}); postagem ${r.posting} moedas, trânsito nominal ${r.nominalDays} dias. Recepção ainda não confirmada.`;
  case 'geo-interrupted':case 'geo-report-interrupted':return 'Compromisso diplomático interrompido: '+(r.reason??'motivo não registrado');
  default:return null;
 }
}

export function rivalryObservation(contests){
 const rows=(contests??[]).filter(c=>c.stake==='hostile');
 if(!rows.length)return 'Nenhuma rivalidade própria registrada.';
 return ['RIVALIDADES CONHECIDAS',...rows.map(c=>`${c.id}: ${c.from} → ${c.to}; ${title(c.status)}, resposta até dia ${c.expiry}; disciplina ${c.discipline}.`),'A proposta não é combate. Só o destinatário presente pode responder; confronto pode ser fatal.'].join('\n');
}
