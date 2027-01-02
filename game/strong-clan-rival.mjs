/** Prepared or organically established clan leader policy. No rival identity,
 * other controller deadline, global map or simulation state. All proposals are
 * screened by the ordinary rival-planner against actor-scoped engine preview. */
const list=x=>Array.isArray(x)?x:[],num=x=>Number.isSafeInteger(x)&&x>=0?x:0;
const cmp=(a,b)=>String(a)<String(b)?-1:String(a)>String(b)?1:0;
const minRations=a=>Math.min(num(a.inventory.food),num(a.inventory.water));
const known=(v,k)=>Object.hasOwn(v.society?.contacts??{},k);
const local=v=>v.world?.site?.id;
export function expeditionRations(g,day){
 // Own observation of the seasonal gate only. Budget a possible return
 // and time at destination, not a promise of admission or actual return.
 const d=num(g.nominalDays),c=g.calendar;
 if(!d||!Number.isSafeInteger(c?.cycle)||c.cycle<1||!Number.isSafeInteger(c?.window)||c.window<1||c.window>c.cycle||!Number.isSafeInteger(c?.offset))return Number.MAX_SAFE_INTEGER;
 const depart=g.open?day:c.nextOpenDay;
 if(!Number.isSafeInteger(depart)||depart<day)return Number.MAX_SAFE_INTEGER;
 const earliest=depart+d+30,phase=((earliest-c.offset)%c.cycle+c.cycle)%c.cycle,back=phase<c.window?earliest:earliest+c.cycle-phase;
 return back+d-depart+30;
}
export function strongClanLeader(v){
 const a=v.world?.actor,c=v.clans;
 return !!a&&a.rank>=4&&c?.identity?.leader===a.id&&c.identity.id===a.faction&&c.identity.role==='leader'&&list(c.branches).length>=2;
}
/** Advisory itinerary guard only; the engine retains human freedom. */
export function missionTravelAllowed(v,x,pre=null){
 if(x.kind!=='travel')return true;
 const a=v.world?.actor,site=local(v),mission=list(v.clanMission?.records).find(m=>m.actor===a?.id&&m.site===site&&m.purpose==='expedition'&&m.status==='open'&&!m.performed&&m.expiresAt>v.day);
 if(!mission)return true;
 const days=pre?.duration??list(v.world?.routes).find(r=>(r.toSite??r.to)===x.to)?.days;
 return x.to===mission.destination&&!(Number.isSafeInteger(days)&&days>mission.expiresAt-v.day);
}
export function strongClanAllows(v,x,pre=null){
 if(!strongClanLeader(v))return true;
 // A personal quarrel is not a state's command. This policy maintains a
 // diplomatic posture; responds to actual offers by withdrawing, not killing.
 // Future hostility policy requires independent evidence, not a target name.
 if(['offer-rivalry','offer-rivalry-series','rivalry-series-round'].includes(x.kind)||x.kind==='respond-rivalry'&&x.stance!=='withdraw')return false;
 if(x.kind==='travel'){
  const a=v.world.actor,site=local(v),g=list(v.logistics?.gates).find(g=>g.to===x.to);
  if(!missionTravelAllowed(v,x,pre))return false;
  const latest=list(v.geopolitics?.incidents).filter(i=>i.site===site&&i.asOf<=v.day&&i.observedAt<=v.day&&i.visitor===a.id&&['border-arrival','unverified-arrival'].includes(i.kind)).sort((u,w)=>w.observedAt-u.observedAt||cmp(u.id,w.id))[0];
  if(latest&&['observed','inspection','obstructed'].includes(latest.status))return false;
  const localHQ=list(v.clans.branches).find(b=>b.local&&b.site===v.clans.headquarters);
  if(localHQ?.officer===a.id)return false;
  if(g&&v.geopolitics){
   const credential=list(v.geopolitics.credentials).some(c=>c.applicant===a.id&&c.clan===a.faction&&c.gate===g.id&&c.origin===a.region&&c.status==='accepted'&&c.validUntil>=v.day);
   if(!credential)return false;
   if(list(v.socialContinuity?.gestations).some(t=>['pending','awaiting-news'].includes(t.status)))return false;
   const dependents=list(v.socialContinuity?.gestations).filter(t=>t.status==='born'&&v.day-num(t.resolvedAt)<16*365);
   // No unattended expedition if personally known dependent children remain.
   if(dependents.length)return false;
   if(minRations(a)<expeditionRations(g,v.day))return false;
  }
 }
 return true;
}
// A genuinely unanswered local offer may receive one fresh invitation.
 // Use the passage of public world time, never another actor's private agenda.
export const AUDIENCE_RENEWAL_COOLDOWN_DAYS=21;
export function canRequestAudience(v,incident,host,acceptedCount){
 const actor=v.world?.actor?.id,site=local(v),day=v.day;
 if(!actor||!site||!incident?.id||incident.site!==site||incident.visitor!==actor||!['admitted','admitted-after-mediation','monitored'].includes(incident.status)||!Number.isSafeInteger(acceptedCount)||acceptedCount<0)return false;
 const rows=list(v.geopolitics?.audiences).filter(o=>o.incident===incident.id&&o.site===site&&o.visitor===actor&&o.host===host);
 const count=Math.max(acceptedCount,rows.length);
 if(count===0)return true;
 if(count!==1||rows.length!==1)return false;
 const o=rows[0];
 return o.status==='expired'&&o.answeredAt===undefined&&o.receipt===undefined&&Number.isSafeInteger(o.expiresAt)&&Number.isSafeInteger(o.closedAt)&&o.closedAt>o.expiresAt&&day-o.closedAt>=AUDIENCE_RENEWAL_COOLDOWN_DAYS;
}
export function rankStrongClanCandidates(v,m){
 if(!strongClanLeader(v))return [];
 const a=v.world.actor,i=a.inventory,day=v.day,site=local(v),clan=v.clans,geo=v.geopolitics??{},ration=minRations(a);
 if(!a.alive||!v.needsDecision||a.travel||!site)return [];
 const result=[],recent=(kind,check=()=>true,window=30)=>Object.values(m?.commits??{}).some(c=>c.action?.kind===kind&&c.day<=day&&day-c.day<window&&check(c.action));
 const add=(action,score,goal,reason)=>{if(strongClanAllows(v,action)&&!recent(action.kind,x=>JSON.stringify(x)===JSON.stringify(action),1))result.push({action,score,goal,reason});};
 const ownBranches=list(clan.branches),b=ownBranches.find(b=>b.local&&b.site===site&&b.licenseStatus==='active'),report=b?.report;
 const atHQ=clan.headquarters===site&&v.governance?.authority===a.faction;
 const institutions=list(v.society?.institutions).filter(t=>t.site===site&&t.status==='active'),treasury=institutions.find(t=>t.id===a.faction&&t.leader===a.id)?.treasury;
 const people=list(v.world.actors),person=k=>people.find(p=>p.id===k);
 const familyIds=new Set(a.traits?.family??[]);
 const ownPeople=people.filter(p=>p.faction===a.faction&&p.id!==a.id&&!familyIds.has(p.id)&&known(v,p.id)&&num(p.rank)>=2&&p.relation>=10).sort((u,w)=>w.relation-u.relation||num(w.rank)-num(u.rank)||cmp(u.id,w.id));
 const gov=institutions.find(t=>t.kind==='polity'&&t.leader!==a.id&&person(t.leader));
 const localIncidents=list(geo.incidents).filter(x=>x.site===site&&x.observedAt<=day&&x.asOf<=day);
 const myIncident=localIncidents.filter(x=>x.visitor===a.id&&['border-arrival','unverified-arrival'].includes(x.kind)).sort((u,w)=>w.observedAt-u.observedAt||cmp(u.id,w.id))[0];
 const gates=list(v.logistics?.gates).filter(g=>g.qualified&&g.to).sort((u,w)=>cmp(u.id,w.id));
 const candidateGate=gates.find(g=>!Object.hasOwn(m?.sites??{},g.to));
 const localGate=g=>list(v.progression?.surveys).some(z=>z.gate===g.id&&z.actor===a.id&&z.endpoint===a.region);
 const permit=g=>list(v.progression?.permits).some(z=>z.gate===g.id&&z.actor===a.id&&z.endpoint===a.region&&z.status==='active'&&z.expiry>=day);
 const credential=g=>list(geo.credentials).some(z=>z.gate===g.id&&z.applicant===a.id&&z.clan===a.faction&&z.origin===a.region&&z.status==='accepted'&&z.validUntil>=day);
 const mission=list(v.clanMission?.records).find(x=>x.status==='open');
 if(mission&&(mission.performed||day>=mission.expiresAt)&&ration>=1)
   add({kind:'clan-mission-close',mission:mission.id,food:atHQ?Math.min(num(mission.provided?.food),Math.max(0,i.food-8)):0,water:atHQ?Math.min(num(mission.provided?.water),Math.max(0,i.water-8)):0},2280,'prestação de contas','Encerrar missão própria após atividade ou prazo real; devolver somente excesso físico na sede.');
 if(mission&&!mission.performed&&mission.purpose==='office-duty'&&atHQ&&b?.id===mission.branch&&ration>=2&&report){
   for(const k of ['materials','coin','essence']){
    const need=Math.max(0,num(report.monthlyCost?.[k])*3-num(report.stock?.[k])),amount=Math.min(need,Math.max(0,num(treasury?.[k])-1000),1000000);
    if(amount>0)add({kind:'clan-fund-treasury',branch:b.id,resource:k,amount},2270,'execução da missão','Financiar a necessidade concreta da missão já registrada; só o resultado físico prova que foi cumprida.');
   }
 }
 // Actual survival takes precedence over discretionary leadership actions.
 if(ration<8||a.hp<a.maxHp*.5||a.energy<20){
  if(atHQ&&b&&v.clanMission&&ration<6&&!recent('clan-mission-provision',()=>true,30)&&!list(v.clanMission.records).some(t=>t.status==='open')&&report&&['materials','coin'].some(k=>num(report.stock?.[k])<num(report.monthlyCost?.[k])*3))
   add({kind:'clan-mission-provision',purpose:'office-duty',destination:site,days:7},2020,'dever local com provisões','Provisões da missão somente para necessidade administrativa observada; o dever posterior precisa ser comprovado.');
  if(ration>=2&&a.energy<20)add({kind:'rest',days:Math.min(7,ration)},2100,'recuperação','Restabelecer energia com as próprias rações antes de comprometer o clã.');
  return result;
 }
 for(const o of list(v.progression?.contests))if(o.to===a.id&&o.status==='offered'&&o.stake==='hostile'&&o.expiry>=day&&o.site===site&&person(o.from))
   add({kind:'respond-rivalry',offer:o.id,stance:'withdraw'},2260,'preservação de vidas','Responder à oferta hostil conhecida sem converter disputa pessoal em guerra.');
 // Respond only to actual local offers addressed to this actor. Independent
 // decision on material terms, not inferred assent or trust.
 for(const offer of list(geo.audiences).filter(o=>o.host===a.id&&o.hostClan===a.faction&&o.site===site&&o.status==='offered'&&o.expiresAt>=day&&person(o.visitor))){
  const incident=localIncidents.find(x=>x.id===offer.incident),r=ownBranches.find(x=>x.id===offer.branch&&x.local)?.report,market=v.society?.opportunities?.market?.prices;
  const lawful=incident&&['admitted','admitted-after-mediation','monitored'].includes(incident.status)&&!['hostile-attack','evidenced-obstruction'].includes(incident.classification);
  const affordable=lawful&&r&&['food','water'].every(k=>num(r.stock?.[k])-num(offer[k])>=2*num(r.subsistenceQuote?.[k]))&&num(offer.coin)>=num(offer.food)*num(market?.food)+num(offer.water)*num(market?.water);
  if(affordable)add({kind:'geo-answer-audience',audience:offer.id,answer:'accept'},2200,'audiência local','Consentir em hospitalidade finita apenas com reserva material observada; não é tratado de soberania.');
  add({kind:'geo-answer-audience',audience:offer.id,answer:'decline'},affordable?2080:2200,'audiência local','Recusar proposta sem condições verificáveis; nenhum pacto ou entrega é presumido.');
 }
 if(myIncident&&['inspection','obstructed'].includes(myIncident.status)){
  add({kind:'geo-answer-border',incident:myIncident.id,answer:i.coin>=5?'comply':'withdraw'},2190,'admissão estrangeira','Responder à inspeção da jurisdição anfitriã; posição pessoal não confere imunidade.');
 }
 if(b&&report&&report.stock.coin>=5&&report.stock.materials>=2)for(const incident of localIncidents.filter(x=>x.clan!==a.faction&&x.visitor!==a.id)){
  const hostile=['evidenced-obstruction','hostile-attack'].includes(incident.classification)&&incident.status!=='admitted-after-mediation';
  const answer=hostile?'protest':'mediate';
  if(!list(incident.clanResponses).some(r=>r.clan===a.faction&&r.answer===answer))
   add({kind:'geo-clan-response',incident:incident.id,answer},hostile?2170:2070,'resposta institucional','Responder a testemunho local, sem aplicar uma sanção de governo nem iniciar duelo.');
 }
 if(myIncident&&['admitted','admitted-after-mediation','monitored'].includes(myIncident.status)){
  for(const t of institutions.filter(t=>t.kind==='sect'&&t.id!==a.faction&&person(t.leader))){
   const acceptedCount=Object.values(m?.commits??{}).filter(c=>c.day<=day&&c.action?.kind==='geo-request-audience'&&c.action.incident===myIncident.id&&c.action.target===t.leader).length;
   if(!canRequestAudience(v,myIncident,t.leader,acceptedCount))continue;
   const mkt=v.society?.opportunities?.market?.prices,price=num(mkt?.food)+num(mkt?.water),qty=price?Math.min(20,Math.floor(Math.max(0,i.coin-100)/price)):0;
   if(qty>=5)add({kind:'geo-request-audience',incident:myIncident.id,target:t.leader,coin:qty*price,food:qty,water:qty,term:30},2080,'proposta diplomática','Oferecer troca real e compromisso local sujeito a consentimento; não presumir estoque do anfitrião.');
  }
  const recipients=[...new Set([...list(v.socialContinuity?.households).flatMap(h=>list(h.partners)),...ownBranches.filter(x=>!x.local).map(x=>x.officer)])].filter(k=>k!==a.id&&known(v,k));
  if(i.coin>=50)for(const k of recipients.slice(0,3))if(!list(geo.reports).some(r=>r.incident===myIncident.id&&r.target===k)&&!recent('geo-dispatch-report',x=>x.incident===myIncident.id&&x.target===k,365)){
   add({kind:'geo-dispatch-report',incident:myIncident.id,target:k,deadlineDays:3650},2030,'comunicação com a casa','Remeter relato datado a pessoa conhecida; entrega depende do caminho real.');break;
  }
 }
 // Service and finance stay in the physically local custody. A dated
 // remote report is never used to debit a distant stock or allocate food.
 if(b&&report){
   for(const k of ['materials','coin','essence']){
   const need=Math.max(0,num(report.monthlyCost?.[k])*3-num(report.stock?.[k])),amount=Math.min(need,Math.max(0,num(treasury?.[k])-1000),1000000);
   if(atHQ&&amount>0)add({kind:'clan-fund-treasury',branch:b.id,resource:k,amount},2050,'sustento do pavilhão','Financiar reserva insuficiente com tesouraria própria na sede, sem saque pessoal.');
  }
  const food=Math.max(0,num(report.subsistenceQuote?.food)*3-num(report.stock?.food)),water=Math.max(0,num(report.subsistenceQuote?.water)*3-num(report.stock?.water));
  if(food||water)add({kind:'clan-purchase-subsistence',branch:b.id,food:Math.min(1000000,food),water:Math.min(1000000,water)},2040,'sustento do pavilhão','Comprar provisões para necessidade local observada usando moeda do pavilhão.');
  if(b.licenseEndsAt-day<=60&&!recent('clan-renew-license',x=>x.branch===b.id,14))add({kind:'clan-renew-license',branch:b.id},2035,'licença local','Pedir renovação antes do vencimento observado; aprovação não é automática.');
  if(candidateGate&&atHQ&&b.officer===a.id)for(const p of ownPeople.slice(0,3))
   add({kind:'clan-appoint-officer',branch:b.id,officer:p.id},1975,'delegação de sede','Nomear membro local conhecido e disposto antes da própria expedição; não transfere a chefia do clã.');
 }
 // Honor liabilities already incurred by one's own actual local mandate.
 // Never request government grants as personal subsidy or another person's
 // office. Regional old "active-as-known" snapshots are not active mandates.
 for(const p of list(v.civic?.petitions).filter(p=>p.applicant===a.id&&p.institution===a.faction&&p.site===site&&p.status==='active'&&p.endsAt>day&&p.grant)){
   const k=p.grant.resource,fulfilled=list(v.civic?.services).filter(s=>s.actor===a.id&&s.commission===p.id&&s.resource===k&&s.day>=p.grant.day).reduce((n,s)=>n+num(s.amount),0);
   const amount=Math.min(100,Math.max(0,num(p.grant.amount)-fulfilled),Math.max(0,num(i[k])-(['food','water'].includes(k)?8:0)));
   if(amount>0&&['food','water','materials'].includes(k))add({kind:'civic-commission',petition:p.id,resource:k,amount},2140,'prestação de contas cívica','Entregar auxílio público já concedido e registrado; custódia pessoal não transforma despesa em patrimônio.');
 }
 for(const seat of list(v.regional?.seats).filter(s=>s.applicant===a.id&&s.institution===a.faction&&s.status==='active'&&s.endsAt>day&&s.budgets?.[site])){
   const x=seat.budgets[site],amount=Math.min(100,Math.max(0,num(x.amount)-num(x.delivered)-num(x.returned)),i.materials);
   if(amount>0)add({kind:'regional-deliver',seat:seat.id,amount},2140,'prestação de contas regional','Cumprir orçamento já recebido no sítio físico correspondente, sem tomar nova verba ou presumir autoridade distante.');
 }
 // Civic merit requires material services on different days, independent
 // contacts and public adjudication; never purchase fictitious support.
 if(v.civic&&gov&&(!myIncident||['admitted','admitted-after-mediation'].includes(myIncident.status))&&i.coin>=50){
  const petitions=list(v.civic.petitions).filter(p=>p.applicant===a.id&&p.site===site),prior=Math.max(-1,...petitions.map(p=>p.grantedAt??-1));
  const rows=list(v.civic.services).filter(s=>s.actor===a.id&&s.site===site&&s.day>prior&&!s.commission);
  const pending=petitions.find(p=>['offered','active'].includes(p.status)),applicable=!pending&&!recent('civic-petition',x=>x.site===site,30),serviceDays=new Set(rows.map(s=>s.day)).size;
  if(applicable){
   if(serviceDays<2&&i.materials>=50&&!rows.some(x=>x.day===day))add({kind:'civic-service',resource:'materials',amount:5},1900,'serviço territorial','Entregar cinco unidades pessoais ao sítio em dia distinto; mérito não compra o cargo.');
   else if(serviceDays>=2&&rows.reduce((n,x)=>n+num(x.amount),0)>=10){
    const official=person(gov.leader);
    if(!known(v,official.id)||official.relation<15&&!recent('talk',x=>x.target===official.id,5))
     add({kind:'talk',target:official.id,topic:'Serviço comprovado e responsabilidades do conselho local'},1890,'relação com o conselho','Consultar autoridade presente; a confiança da outra pessoa continua independente.');
    const endorsements=list(v.civic.merit?.endorsements).filter(e=>e.applicant===a.id&&e.site===site&&e.expiresAt>=day);
    const resident=people.filter(n=>n.id!==gov.leader&&n.id!==a.id&&!n.faction&&n.relation>=1&&known(v,n.id)&&!endorsements.some(e=>e.resident===n.id)).sort((u,w)=>w.relation-u.relation||cmp(u.id,w.id))[0];
    if(resident&&endorsements.length<2)add({kind:'civic-request-endorsement',site,resident:resident.id},1885,'mérito independente','Solicitar manifestação de morador conhecido; apoio e candidatura não equivalem a mando.');
    if(known(v,gov.leader)&&!endorsements.some(e=>e.status==='oppose')&&!endorsementsWaiting(endorsements))add({kind:'civic-petition',site,term:180},1880,'mandato territorial','Submeter serviços e confiança à decisão do conselho, não tomar território pela força.');
   }
  }
 }
 if(candidateGate){
  const g=candidateGate;
  if(!localGate(g)&&!recent('survey-gate',x=>x.gate===g.id,30))add({kind:'survey-gate',gate:g.id},1950,'exploração de fronteira','Levantar portal fisicamente presente; não supor autorização.');
  if(!g.awakened){
   if(permit(g)&&i.materials>=40&&i.essence>=20&&i.coin>=25&&ration>=62)add({kind:'open-gate',gate:g.id},1960,'investimento de fronteira','Despertar portal autorizado com sessenta dias e insumos próprios; janela não abre automaticamente.');
   else if(localGate(g)&&!list(clan.gatePetitions).some(p=>p.gate===g.id&&p.applicant===a.id&&p.status==='offered')){
    const target=list(clan.gatePetitionTargets).find(t=>t.gate===g.id);
    if(target&&!recent('clan-petition-gate',x=>x.gate===g.id,30))add({kind:'clan-petition-gate',gate:g.id,branch:target.branch},1940,'autorização de fronteira','Usar administração e relatório concretos para petição; governo decide independentemente.');
    else if(gov&&known(v,gov.leader)&&person(gov.leader).relation>=10&&!recent('gate-permit',x=>x.gate===g.id,30))add({kind:'gate-permit',gate:g.id},1910,'autorização de fronteira','Pedir licença pessoal à autoridade conhecida; não confundir com credencial de visita.');
   }
  }else if(localGate(g)&&b&&v.geopolitics&&!credential(g)&&!list(geo.credentials).some(c=>c.gate===g.id&&c.applicant===a.id&&c.status==='offered')&&(g.open||num(g.calendar?.nextOpenDay)-day<=120)&&!recent('geo-request-credential',x=>x.gate===g.id,30))
   add({kind:'geo-request-credential',gate:g.id,branch:b.id,purpose:'audience'},1980,'credencial diplomática','Solicitar credencial de origem para visita real; destino conservará autoridade própria.');
  const trip=expeditionRations(g,day);
  if(g.awakened&&trip<10000&&ration<trip&&atHQ&&i.coin>150&&!recent('basket',()=>true,7)){
   const market=v.society?.opportunities?.market,cart={food:0,water:0};let budget=Math.max(0,i.coin-150);
   for(const k of ['food','water'].sort((u,w)=>i[u]-i[w])){const price=num(market?.prices?.[k]);if(price){cart[k]=Math.min(1000,Math.max(0,trip-i[k]),num(market?.available?.[k]),Math.floor(budget/price));budget-=cart[k]*price;}}
   if(cart.food+cart.water>=10)add({kind:'basket',...cart},1965,'provisões de expedição','Comprar rações próprias para travessia, estada e eventual retorno conforme calendário observado; não prometer caminho de retorno autorizado.');
  }
  if(g.awakened&&g.open&&credential(g)&&ration>=trip&&a.hp>=a.maxHp*.9&&a.energy>=60&&['coin','materials','essence'].every(k=>i[k]>=2*num(g.fee?.[k]))&&!recent('travel',x=>x.to===g.to,90))
   add({kind:'travel',to:g.to},1970,'expedição diplomática','Viajar em janela observada com provisões e taxas; destino e sobrevivência não são garantidos.');
 }
 // A young heir is not a title. Name only existing known eligible adult
 // members; never accept on their behalf or auto-select player succession.
 if(atHQ&&v.clanSuccession&&ownPeople.length&&!list(v.clanSuccession).some(c=>c.clan===a.faction&&list(c.nominations).some(n=>['offered','accepted'].includes(n.status)))&&!recent('clan-offer-successor',()=>true,180))
  for(const p of ownPeople.slice(0,3))add({kind:'clan-offer-successor',target:p.id},1850,'continuidade institucional','Oferecer designação a pessoa conhecida; consentimento e conselho são separados de herança patrimonial.');
 // Scope family to own dated local relationships, never construct children
 // or assign another household member by decree.
 const family=v.socialContinuity,homes=list(family?.households).filter(h=>list(h.partners).includes(a.id)&&h.site===site&&h.stock);
 if(homes.length&&family&&!family.care)add({kind:'care-policy',enabled:true},1840,'continuidade familiar','Autorizar cuidado familiar próprio; compromissos domésticos limitam expedições.');
 const home=homes[0];
 if(!list(family?.households).length&&family&&!list(family.offers).some(o=>o.type==='household'&&o.status==='pending')&&!recent('propose-household',()=>true,90)){
  const partner=people.filter(p=>p.id!==a.id&&!familyIds.has(p.id)&&known(v,p.id)&&p.relation>=35).sort((u,w)=>w.relation-u.relation||cmp(u.id,w.id))[0];
  if(partner)add({kind:'propose-household',target:partner.id},1820,'continuidade familiar','Propor uma casa a pessoa conhecida e com confiança observada; o outro pode recusar.');
 }
 if(home)for(const k of ['food','water'])if(num(home.stock[k])<30&&i[k]>=90)add({kind:'household-contribute',resource:k,amount:Math.min(60,i[k]-60)},1830,'continuidade familiar','Reservar alimentos da própria casa com transferência física; não retirar de tesouraria.');
 // Distinct genre research usable in idle windows, no universal ritual.
 const lastObs=list(v.genre?.record?.observations).findLast(o=>o.site===site);
 if(v.genre?.id==='xuanhuan'&&!lastObs)add({kind:'scan-vein'},1780,'pesquisa material','Estudar veio local antes de propor refino ou matriz.');
 if(v.genre?.id==='xianxia'&&(!lastObs||lastObs.cycle!==Math.floor(day/91)))add({kind:'observe-cycle'},1780,'pesquisa espiritual','Observar ciclo local, sem presumir fonte ativa.');
 // Keep useful short commitments while present for independent decisions;
 // do not make a patriarch disappear for weeks while a council is occupied.
 if((candidateGate||myIncident)&&a.energy>=30)for(const j of list(v.society?.opportunities?.jobs).filter(j=>num(j.daily?.food)>=1&&num(j.daily?.water)>=1).sort((u,w)=>num(w.daily?.coin)-num(u.daily?.coin)||cmp(u.profession,w.profession)).slice(0,2))
   add({kind:'work',profession:j.profession,days:2},1690,'atividade entre decisões','Trabalho local curto com salário e rações reais enquanto a autoridade decide; sem conhecer a agenda de outro protagonista.');
 return result;
}
const endorsementsWaiting=rows=>rows.some(e=>e.status==='offered');
