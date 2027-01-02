import {directPaidDependency} from './integral-public-independence.mjs';
import {npcAmbitionBusy} from './integral-npc-ambition-state.mjs';
/** Finite civic delegations; additive rules activate only through a civic action.
 * Services transfer inventoried supplies at the actual site, not remote treasury.
 * Council decisions confer a named local mandate, never a change of population ownership. */
import {isControlledActor} from './integral-controller-slots.mjs';
import {emit} from './integral-world.mjs';
const own=(o,k)=>o!=null&&Object.hasOwn(o,k), rec=o=>o!==null&&typeof o==='object'&&!Array.isArray(o), int=(n,a=0,b=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=a&&n<=b,id=x=>typeof x==='string'&&x.length>0&&x.length<=128;
const schema={
 'civic-service':{resource:x=>['food','water','materials'].includes(x),amount:n=>int(n,1,100)},
 'civic-request-endorsement':{site:id,resident:id},
 'civic-answer-endorsement':{endorsement:id,answer:x=>['support','oppose'].includes(x)},
 'civic-petition':{site:id,term:n=>int(n,30,180)},
 'civic-answer':{petition:id,answer:x=>['accept','decline'].includes(x)},
 'civic-revoke':{petition:id},
 'civic-grant':{petition:id,resource:x=>['food','water','materials'].includes(x),amount:n=>int(n,1,10)},
 'civic-commission':{petition:id,resource:x=>['food','water','materials'].includes(x),amount:n=>int(n,1,100)}
};
export const CIVIC_KINDS=Object.freeze(Object.keys(schema));
export const CIVIC_MERIT_KINDS=Object.freeze(['civic-request-endorsement','civic-answer-endorsement']);
export function validCivicAction(x){return rec(x)&&own(schema,x.kind)&&Object.keys(x).length===Object.keys(schema[x.kind]).length+1&&Object.entries(schema[x.kind]).every(([k,v])=>own(x,k)&&v(x[k]));}
const fail=reason=>({ok:false,reason}), pass=extra=>({ok:true,duration:1,...extra}), done=(type,extra={})=>({ok:true,result:{type,...extra}});
const ready=(s,k)=>s.actors[k]?.alive&&!s.actors[k].travel?s.actors[k]:null;
const active=(s,k)=>s.society?.institutions?.[k]?.status==='active'?s.society.institutions[k]:null;
const head=(s,k)=>Object.values(s.society.institutions).find(t=>t.kind==='sect'&&t.status==='active'&&t.leader===k&&t.members.includes(k))??null;
const council=(s,site)=>active(s,'government-'+s.regions[site.region].polity);
const book=s=>s.civic??{version:1,sequence:0,services:[],petitions:{}};
const init=s=>s.civic??={version:1,sequence:0,services:[],petitions:{}};
export const CIVIC_MERIT_DESCRIPTOR=Object.freeze({version:1,requires:['civic','geopolitics'],marker:w=>w.civicMerit?{adoptedAt:w.civicMerit.adoptedAt}:null});
export const civicMeritEnabled=s=>!!s.civicMerit;
export function initCivicMerit(s){return s.civicMerit??={version:1,adoptedAt:s.day,sequence:0,endorsements:{},rounds:{}};}
// Admission is not a property of rank, wealth or an opening permit. Only the
// latest observed foreign arrival into this actual jurisdiction qualifies.
export function civicHostAdmitted(s,aid,polity){
 if(!civicMeritEnabled(s))return true;
 const crossing=Object.values(s.geopolitics?.crossings??{}).filter(c=>c.actor===aid&&c.status==='arrived'&&c.originWorld!==c.destinationWorld).sort((a,b)=>b.arrivedAt-a.arrivedAt)[0];
 if(!crossing||crossing.destinationPolity!==polity)return true;
 if(!crossing.incident)return crossing.rankAtDeparture<3&&!crossing.credential;
 const i=s.geopolitics.incidents[crossing.incident];return !!i&&i.visitor===aid&&['admitted','admitted-after-mediation'].includes(i.status);
}


export function initCivicPolicy(s){const c=init(s);c.adoptedAt??=s.day;return c;}

const contact=(s,a,b)=>own(s.society.contacts?.[a],b);
const colocated=(s,k,site)=>ready(s,k)?.site===site;
const livePetition=p=>['offered','active'].includes(p.status);
function validHead(s,p){const t=active(s,p.institution);return t?.leader===p.applicant&&t.members.includes(p.applicant)&&!!s.actors[p.applicant]?.alive;}
function validCouncil(s,p){const c=active(s,p.council);return c?.leader===p.official&&c.members.includes(p.official)&&!!s.actors[p.official]?.alive;}
function privateEvent(s,p,kind,extra={}){emit(s,kind,{region:s.locality.sites[p.site].region,site:p.site,petition:p.id,...extra,public:false,audience:[p.applicant,p.official]});}
function lastClosed(z,t,site){return Math.max(-1,...Object.values(z.petitions).filter(p=>p.institution===t&&p.site===site&&p.grantedAt!==undefined).map(p=>p.grantedAt));}
function serviceEvidence(z,t,site,aid){const since=lastClosed(z,t,site),rows=z.services.filter(r=>r.institution===t&&r.site===site&&r.actor===aid&&r.day>since&&!r.commission);return {ids:rows.map(r=>r.id),days:new Set(rows.map(r=>r.day)).size,quantity:rows.reduce((n,r)=>n+r.amount,0)};}
function stockCheck(a,site,x){return int(a.inventory[x.resource],x.amount)&&int(site.stock[x.resource],0,site.capacity[x.resource]-x.amount);}
function consent(s,p){const site=s.locality.sites[p.site],c=active(s,p.council),leader=ready(s,p.applicant),official=ready(s,p.official);return validHead(s,p)&&validCouncil(s,p)&&leader?.site===c.site&&official?.site===c.site&&contact(s,p.applicant,p.official)&&contact(s,p.official,p.applicant)&&site&&council(s,site)?.id===c.id&&civicHostAdmitted(s,p.applicant,c.polity);}
// Independent from BOTH cultivating institutions: government adviser may
// testify as public adviser (never presented as a civilian plebiscite).
function residentType(s,a,site,official,applicant){if(!a?.alive||directPaidDependency(s,applicant,a.id)||a.site!==site||a.travel||a.traits.homeSite!==site||a.id===official||Math.floor((s.day-a.bornAt)/365)<18||a.faction||Object.values(s.society.institutions).some(t=>t.kind==='sect'&&t.members.includes(a.id)))return null;return Object.values(s.society.institutions).some(t=>t.kind==='polity'&&t.members.includes(a.id))?'public-adviser':'civilian';}
function endorsementsFor(s,p){return Object.values(s.civicMerit.endorsements).filter(e=>e.applicant===p.applicant&&e.institution===p.institution&&e.site===p.site&&e.answeredAt!==undefined&&e.answeredAt<=s.day&&s.day<=e.expiresAt&&e.evidence.every(x=>p.evidence.includes(x))&&(e.answer==='oppose'||!directPaidDependency(s,e.applicant,e.resident,e.offeredAt)&&!directPaidDependency(s,e.applicant,e.resident,e.answeredAt)&&!directPaidDependency(s,e.applicant,e.resident)));}
function endorse(s,e,answer,source){e.status=answer;e.answer=answer;e.answeredAt=s.day;e.answerSource=source;if(s.regionalMerit)e.independenceChecked=true;emit(s,'civic-endorsement-'+answer,{site:e.site,region:s.locality.sites[e.site].region,endorsement:e.id,public:false,audience:[e.applicant,e.resident]});return done('civic-endorsement-'+answer,{endorsement:e.id});}
function assess(s,p){const rows=endorsementsFor(s,p),support=rows.filter(e=>e.answer==='support'),oppose=rows.filter(e=>e.answer==='oppose'),trust=s.society.relations[p.official+':'+p.applicant]??0;const good=consent(s,p)&&trust>=0&&oppose.length===0&&(trust>=15||support.length>=1);return {eligible:!!good,score:good?(trust>=15?2:1)+Math.min(2,support.length):0,trust,support:support.map(e=>e.id),oppose:oppose.map(e=>e.id)};}
function roundFor(s,site){return Object.values(s.civicMerit.rounds).find(r=>r.site===site&&r.status==='open');}
function closeRound(s,r,chosen,reason,source){const z=book(s);r.status='closed';r.closedAt=s.day;if(s.regionalMerit)r.independenceChecked=true;r.chosen=chosen;r.reason=reason;r.source=source;r.assessments={};for(const id of r.candidates){const p=z.petitions[id];if(p.status!=='offered')continue;const a=assess(s,p);r.assessments[id]=a;resolve(s,p,id===chosen,id===chosen?'public-merit-and-council-consent':reason);}return done(chosen?'civic-mandate-granted':'civic-round-declined',{petition:chosen,round:r.id,site:r.site,...(chosen?{endsAt:z.petitions[chosen].endsAt}:{reason})});}
export function prepareCivic(s,aid,x){
 const a=ready(s,aid);if(!a||a.energy<5||!s.admissions||!validCivicAction(x))return fail('Exige presença, capacidade e campanha integrada.');
 const z=book(s),t=head(s,aid),site=s.locality.sites[a.site];
 if(CIVIC_MERIT_KINDS.includes(x.kind)&&!s.civicMerit)return fail('Endosso cívico exige adoção explícita.');
 if(x.kind==='civic-request-endorsement'){
  const target=s.locality.sites[x.site],c=target&&council(s,target),r=ready(s,x.resident),ev=t&&serviceEvidence(z,t.id,x.site,aid),role=target&&c&&r&&residentType(s,r,x.site,c.leader,aid);
  if(!t||!target||a.site!==target.id||!c||!role||!ev||ev.days<2||ev.quantity<10||!contact(s,aid,r.id)||!contact(s,r.id,aid)||!civicHostAdmitted(s,aid,c.polity))return fail('Endosso exige serviços comprovados e morador adulto independente, conhecido e presente, após admissão territorial.');
  if(Object.values(s.civicMerit.endorsements).some(e=>e.applicant===aid&&e.resident===r.id&&e.site===target.id&&s.day<=e.expiresAt))return fail('Manifestação vigente; não se repete a consulta ao mesmo morador.');
  return pass({site:target.id,resident:r.id,role,official:c.leader,institution:t.id,evidence:ev.ids});
 }
 if(x.kind==='civic-answer-endorsement'){
  const e=s.civicMerit.endorsements[x.endorsement];if(!e||e.resident!==aid||e.status!=='offered'||s.day>e.expiresAt||a.site!==e.site||!residentType(s,a,e.site,e.official,e.applicant)||!colocated(s,e.applicant,e.site))return fail('Manifestação indisponível.');return pass({endorsement:e.id,applicant:e.applicant});
 }
 if(x.kind==='civic-service'){
  if(!t||!site||!stockCheck(a,site,x))return fail('Serviço exige líder presente, estoque carregado e capacidade local.');
  return pass({site:site.id,institution:t.id});
 }
 if(x.kind==='civic-petition'){
  // Unknown or remote sites reveal nothing: only service history exposes a candidate.
  const ev=t&&serviceEvidence(z,t.id,x.site,aid);
  if(t&&Object.values(z.petitions).some(p=>p.institution===t.id&&p.site===x.site&&p.grant&&zDelivered(z,p)<p.grant.amount&&!livePetition(p)))return fail('Auxílio anterior sem prestação de contas; conselho não renova automaticamente.');
  if(!ev||ev.days<2||ev.quantity<10)return fail('É necessário prestar serviço local material em dois dias distintos (10 unidades no total).');
  const target=s.locality.sites[x.site],c=target&&council(s,target);
  if(!c||a.site!==c.site||!colocated(s,c.leader,c.site)||!contact(s,aid,c.leader)||!contact(s,c.leader,aid))return fail('Pedido exige comparecimento físico ao conselho conhecido competente.');
  if(!civicHostAdmitted(s,aid,c.polity))return fail('Pedido de autoridade local exige admissão concluída pelo anfitrião.');
  const existing=Object.values(z.petitions).filter(p=>p.site===target.id&&livePetition(p));
  if(s.civicMerit){const r=roundFor(s,target.id);if(existing.some(p=>p.status==='active'||!p.meritRound||p.institution===t.id)||r&&(s.day>=r.closesAt||r.candidates.length>=2))return fail('Mandato ativo ou rodada local sem novas vagas.');}
  else if(existing.length)return fail('Há solicitação ou mandato vigente neste sítio.');
  return pass({site:target.id,council:c.id,official:c.leader,institution:t.id,evidence:ev.ids});
 }
 const p=z.petitions[x.petition];if(!p)return fail('Mandato indisponível.');
 if(x.kind==='civic-answer'||x.kind==='civic-revoke'){
  const c=active(s,p.council);if(!c||aid!==p.official||!validCouncil(s,p)||a.site!==c.site)return fail(s.civic?.adoptedAt!==undefined?'Mandato indisponível.':'Decisão exige conselho competente presente.');
  if(x.kind==='civic-answer'&&p.meritRound){const r=s.civicMerit.rounds[p.meritRound];if(r.status!=='open'||s.day<r.closesAt||x.answer==='accept'&&!assess(s,p).eligible)return fail('A decisão exige rodada fechada para candidaturas e mérito local verificável.');}
  if(x.kind==='civic-answer'&&(p.status!=='offered'||s.day>p.offerExpiresAt||x.answer==='accept'&&!consent(s,p)))return fail('Pedido expirado ou partes indisponíveis.');
  if(x.kind==='civic-revoke'&&p.status!=='active')return fail('Mandato não está vigente.');
  return pass({petition:p.id});
 }
 if(s.civic?.adoptedAt!==undefined&&(p.applicant!==aid||!t||p.institution!==t.id))return fail('Mandato indisponível.');
 if(x.kind==='civic-grant'){
  const c=active(s,p.council);if(p.status!=='active'||s.day>=p.endsAt||!t||p.institution!==t.id||p.applicant!==aid||!consent(s,p)||p.grant||!int(c.treasury[x.resource],20+x.amount)||!int(a.inventory[x.resource],0,Number.MAX_SAFE_INTEGER-x.amount))return fail('Auxílio limitado depende de mandato, conselho presente, reserva e nenhum auxílio anterior.');
  return pass({petition:p.id});
 }
 if(p.status!=='active'||s.day>=p.endsAt||!t||p.institution!==t.id||p.applicant!==aid||a.site!==p.site||!validCouncil(s,p)||!stockCheck(a,site,x))return fail('Comissão exige mandato vigente, jurisdição física e recursos próprios disponíveis.');
 return pass({petition:p.id});
}
function deliver(s,aid,x,p,z){const a=s.actors[aid],site=s.locality.sites[a.site];a.inventory[x.resource]-=x.amount;site.stock[x.resource]+=x.amount;
 const row={id:'service-'+(++z.sequence),actor:aid,institution:p.institution,site:site.id,resource:x.resource,amount:x.amount,day:s.day,...(p.petition?{commission:p.petition}:{})};z.services.push(row);
 emit(s,'civic-service-delivered',{region:site.region,site:site.id,resource:x.resource,amount:x.amount,public:true});
 return done(p.petition?'civic-commission-delivered':'civic-service-delivered',{service:row.id,site:site.id,resource:x.resource,amount:x.amount,...(p.petition?{petition:p.petition}:{})});
}
function resolve(s,p,accept,reason){p.status=accept?'active':'declined';p.answeredAt=s.day;p.reason=reason;if(accept){p.grantedAt=s.day;p.endsAt=s.day+p.term;}else p.closedAt=s.day;privateEvent(s,p,accept?'civic-mandate-granted':'civic-mandate-declined',{reason});return done(accept?'civic-mandate-granted':'civic-mandate-declined',{petition:p.id,site:p.site,...(accept?{endsAt:p.endsAt}:{reason})});}
export function completeCivic(s,aid,x,ctx){const pre=prepareCivic(s,aid,x);if(!pre.ok)return done('civic-interrupted',{reason:pre.reason});const z=init(s);
 if(x.kind==='civic-request-endorsement'){const m=s.civicMerit,key='civic-endorsement-'+(++m.sequence);m.endorsements[key]={id:key,applicant:aid,resident:pre.resident,role:pre.role,official:pre.official,site:pre.site,institution:pre.institution,evidence:pre.evidence,offeredAt:s.day,expiresAt:s.day+21,status:'offered',sourceRequest:ctx.requestId};return done('civic-endorsement-requested',{endorsement:key,site:pre.site,resident:pre.resident,role:pre.role,evidence:pre.evidence,official:pre.official,institution:pre.institution});}
 if(x.kind==='civic-answer-endorsement')return endorse(s,s.civicMerit.endorsements[x.endorsement],x.answer,{kind:'controller',requestId:ctx.requestId});
 if(x.kind==='civic-service')return deliver(s,aid,x,pre,z);
 if(x.kind==='civic-petition'){const p=z.petitions['petition-'+(++z.sequence)]={id:'petition-'+z.sequence,site:pre.site,council:pre.council,official:pre.official,institution:pre.institution,applicant:aid,evidence:pre.evidence,term:x.term,offeredAt:s.day,offerExpiresAt:s.day+14,status:'offered'};if(s.civicMerit){const m=s.civicMerit;let r=roundFor(s,p.site);if(!r){const key='civic-round-'+(++m.sequence);r=m.rounds[key]={id:key,site:p.site,council:p.council,official:p.official,openedAt:s.day,closesAt:s.day+5,status:'open',candidates:[]};}p.meritRound=r.id;p.sourceRequest=ctx.requestId;r.candidates.push(p.id);}privateEvent(s,p,'civic-petition-filed');return done('civic-petition-filed',{petition:p.id,site:p.site,offerExpiresAt:p.offerExpiresAt,...(p.meritRound?{round:p.meritRound,evidence:p.evidence,institution:p.institution,council:p.council,official:p.official,closesAt:s.civicMerit.rounds[p.meritRound].closesAt}:{})});}
 const p=z.petitions[x.petition];
 if(x.kind==='civic-answer'&&p.meritRound)return closeRound(s,s.civicMerit.rounds[p.meritRound],x.answer==='accept'?p.id:null,'explicit-council-decision',{kind:'controller',requestId:ctx.requestId});
 if(x.kind==='civic-answer')return resolve(s,p,x.answer==='accept','explicit-council-consent');
 if(x.kind==='civic-revoke'){p.status='revoked';p.closedAt=s.day;privateEvent(s,p,'civic-mandate-revoked');return done('civic-mandate-revoked',{petition:p.id});}
 if(x.kind==='civic-grant'){const a=s.actors[aid],c=active(s,p.council);c.treasury[x.resource]-=x.amount;a.inventory[x.resource]+=x.amount;p.grant={resource:x.resource,amount:x.amount,day:s.day};privateEvent(s,p,'civic-grant-issued',{resource:x.resource,amount:x.amount});return done('civic-grant-issued',{petition:p.id,...p.grant});}
 return deliver(s,aid,x,{petition:p.id,institution:p.institution},z);
}
function zDelivered(z,p){return z.services.filter(r=>r.commission===p.id&&r.resource===p.grant.resource&&r.day>=p.grant.day).reduce((n,r)=>n+r.amount,0);}
export function tickCivic(s){if(!s.civic)return;
 if(s.civicMerit){const m=s.civicMerit;for(const e of Object.values(m.endorsements)){if(e.status!=='offered')continue;if(s.day>e.expiresAt){e.status='expired';continue;}const a=ready(s,e.resident);if(s.day>e.offeredAt&&a&&!isControlledActor(s,e.resident)&&!npcAmbitionBusy(s,e.resident)&&colocated(s,e.applicant,e.site)&&residentType(s,a,e.site,e.official,e.applicant)){const trust=s.society.relations[e.resident+':'+e.applicant]??0;endorse(s,e,trust>=1?'support':'oppose',{kind:'npc',trust});}}}
 for(const p of Object.values(s.civic.petitions)){
 if(!livePetition(p))continue;
 if(!validHead(s,p)||!validCouncil(s,p)){p.status='revoked';p.closedAt=s.day;privateEvent(s,p,'civic-mandate-revoked',{reason:'office-holder-changed'});continue;}
 if(p.status==='active'){if(s.day>=p.endsAt){p.status='expired';p.closedAt=s.day;const delivered=p.grant?zDelivered(s.civic,p):0;p.unfulfilledGrant=p.grant?Math.max(0,p.grant.amount-delivered):0;privateEvent(s,p,'civic-mandate-expired',{unfulfilledGrant:p.unfulfilledGrant});}continue;}
 if(s.day>p.offerExpiresAt){p.status='expired';p.closedAt=s.day;privateEvent(s,p,'civic-petition-expired');continue;}
 if(!p.meritRound&&s.day>p.offeredAt&&!isControlledActor(s,p.official)&&!npcAmbitionBusy(s,p.official)&&consent(s,p)){
  const trust=s.society.relations[p.official+':'+p.applicant]??0;
  resolve(s,p,trust>=15,trust>=15?'verified-local-services-and-trust':'insufficient-directed-trust');
 }
}
 if(s.civicMerit)for(const r of Object.values(s.civicMerit.rounds)){if(r.status!=='open'||s.day<r.closesAt)continue;const pending=r.candidates.map(k=>s.civic.petitions[k]).filter(p=>p.status==='offered');if(!pending.length){r.status='closed';r.closedAt=s.day;r.chosen=null;r.reason='no-live-candidate';r.source={kind:'expired'};r.assessments={};continue;}if(isControlledActor(s,r.official)||npcAmbitionBusy(s,r.official)||!colocated(s,r.official,active(s,r.council)?.site))continue;const ranked=pending.map(p=>({id:p.id,...assess(s,p)})).filter(x=>x.eligible).sort((a,b)=>b.score-a.score),winner=ranked[0],tie=winner&&ranked[1]?.score===winner.score;closeRound(s,r,winner&&!tie?winner.id:null,tie?'equal-merit-no-consensus':winner?'comparative-council-decision':'insufficient-public-merit-or-admission',{kind:'npc'});}
}
export function projectCivic(s,aid){const a=ready(s,aid),z=book(s);if(!a)return {services:[],petitions:[]};const t=head(s,aid);
 const merit=s.civicMerit?{...(s.regionalMerit?{independenceRequired:true}:{}),endorsements:Object.values(s.civicMerit.endorsements).filter(e=>e.applicant===aid||e.resident===aid).map(e=>structuredClone(e)),rounds:Object.values(s.civicMerit.rounds).filter(r=>r.site===a.site&&r.status==='open').map(r=>({id:r.id,site:r.site,closesAt:r.closesAt,capacity:2,remaining:s.day>=r.closesAt?0:Math.max(0,2-r.candidates.length),accepting:s.day<r.closesAt&&r.candidates.length<2,status:r.status}))}:null;
 return {...(merit?{merit}:{}),services:z.services.filter(r=>r.actor===aid).map(r=>structuredClone(r)),petitions:Object.values(z.petitions).filter(p=>(p.applicant===aid&&t?.id===p.institution)||(p.official===aid&&validCouncil(s,p)&&a.site===active(s,p.council).site)).map(p=>structuredClone(p))};
}
export function validateCivic(s){const z=s.civic;if(z===undefined)return true;if(z?.version!==1||z.adoptedAt!==undefined&&!int(z.adoptedAt,0,s.day)||!int(z.sequence)||!Array.isArray(z.services)||!rec(z.petitions))return false;
 const seen=new Set(),rows=new Map(),claimed=new Map(),previousGrants=new Map();const key=(k,prefix)=>typeof k==='string'&&k.startsWith(prefix)&&String(Number(k.slice(prefix.length)))===k.slice(prefix.length)&&int(Number(k.slice(prefix.length)),1,z.sequence)&&!seen.has(Number(k.slice(prefix.length)));
 for(const r of z.services){if(!rec(r)||!key(r.id,'service-')||!s.actors[r.actor]||!s.society.institutions[r.institution]||!s.locality.sites[r.site]||!int(r.day,0,s.day)||!int(r.amount,1,100)||!['food','water','materials'].includes(r.resource))return false;seen.add(Number(r.id.slice(8)));rows.set(r.id,r);}
 for(const [k,p] of Object.entries(z.petitions).sort((a,b)=>Number(a[0].slice(9))-Number(b[0].slice(9)))){if(!rec(p)||k!==p.id||!key(k,'petition-')||!s.actors[p.applicant]||!s.actors[p.official]||!s.society.institutions[p.institution]||!s.locality.sites[p.site]||s.society.institutions[p.council]?.kind!=='polity'||s.society.institutions[p.council].polity!==s.regions[s.locality.sites[p.site].region].polity||!int(p.term,30,180)||!int(p.offeredAt,0,s.day)||p.offerExpiresAt!==p.offeredAt+14||!['offered','active','declined','expired','revoked'].includes(p.status)||!Array.isArray(p.evidence)||new Set(p.evidence).size!==p.evidence.length)return false;
  seen.add(Number(k.slice(9)));const serviceScope=p.institution+'|'+p.site,prev=previousGrants.get(serviceScope);const ev=p.evidence.map(id=>rows.get(id));if(ev.some(r=>!r||r.commission||r.site!==p.site||r.institution!==p.institution||r.actor!==p.applicant||r.day>p.offeredAt||prev&&r.day<=prev.grantedAt)||new Set(ev.map(r=>r.day)).size<2||ev.reduce((n,r)=>n+r.amount,0)<10)return false;
  if(livePetition(p)){if(!validHead(s,p)||!validCouncil(s,p))return false;const eligibleRound=p.status==='offered'&&p.meritRound&&s.civicMerit?.rounds[p.meritRound]?.status==='open';if(claimed.has(p.site)&&(!eligibleRound||claimed.get(p.site)!==p.meritRound))return false;claimed.set(p.site,eligibleRound?p.meritRound:null);}
  if(p.status==='offered'&&(p.grantedAt!==undefined||p.answeredAt!==undefined||s.day>p.offerExpiresAt))return false;
  if(p.grantedAt!==undefined&&(!int(p.grantedAt,p.offeredAt,s.day)||p.answeredAt!==p.grantedAt||p.endsAt!==p.grantedAt+p.term))return false;
  if(p.status==='active'&&(p.grantedAt===undefined||p.endsAt<=s.day))return false;
  if(p.grantedAt!==undefined)previousGrants.set(serviceScope,p);
  if(prev?.grant&&zDelivered(z,prev)<prev.grant.amount)return false;
  if(p.grant&&(!int(p.grant.amount,1,10)||!['food','water','materials'].includes(p.grant.resource)||!int(p.grant.day,p.grantedAt,Math.min(s.day,p.endsAt-1))))return false;
  if(!livePetition(p)&&!int(p.closedAt,p.offeredAt,s.day))return false;
  if(p.status==='expired'&&p.grantedAt!==undefined&&(p.closedAt!==p.endsAt||p.unfulfilledGrant!==(p.grant?Math.max(0,p.grant.amount-zDelivered(z,p)):0)))return false;
 }
 for(const r of z.services)if(r.commission){const p=z.petitions[r.commission];if(!p||p.site!==r.site||p.institution!==r.institution||p.applicant!==r.actor||!int(r.day,p.grantedAt,p.endsAt-1)||p.closedAt!==undefined&&r.day>p.closedAt)return false;}
 return seen.size===z.sequence;
}

// Structural checks are bounded to the explicitly activated merit policy.
// Earlier mandates and services remain in their original schema/history.
export function validateCivicMerit(s){const m=s.civicMerit;if(!m)return m===undefined;try{
 if(m.version!==1||!int(m.adoptedAt,0,s.day)||!int(m.sequence)||!rec(m.endorsements)||!rec(m.rounds)||!s.civic||!s.geopolitics)return false;
 const z=s.civic,used=new Set(),assigned=new Set(),openSites=new Set(),rows=new Map(z.services.map(r=>[r.id,r]));
 function seq(key,prefix){const n=Number(key.slice(prefix.length));if(!key.startsWith(prefix)||key!==prefix+n||!int(n,1,m.sequence)||used.has(n))return false;used.add(n);return true;}
 for(const [k,e]of Object.entries(m.endorsements)){
  if(k!==e.id||!seq(k,'civic-endorsement-')||!s.actors[e.applicant]||!s.actors[e.resident]||!s.actors[e.official]||e.applicant===e.resident||e.official===e.resident||!s.locality.sites[e.site]||!s.society.institutions[e.institution]||!['civilian','public-adviser'].includes(e.role)||!id(e.sourceRequest)||!int(e.offeredAt,m.adoptedAt,s.day)||e.expiresAt!==e.offeredAt+21||!['offered','support','oppose','expired'].includes(e.status)||!Array.isArray(e.evidence)||new Set(e.evidence).size!==e.evidence.length)return false;
  const es=e.evidence.map(k=>rows.get(k));if(es.some(v=>!v||v.commission||v.actor!==e.applicant||v.site!==e.site||v.institution!==e.institution||v.day>e.offeredAt)||new Set(es.map(v=>v.day)).size<2||es.reduce((a,v)=>a+v.amount,0)<10)return false;
  if(['support','oppose'].includes(e.status)){if(e.answer!==e.status||!int(e.answeredAt,e.offeredAt,Math.min(e.expiresAt,s.day))||!rec(e.answerSource)||!['controller','npc'].includes(e.answerSource.kind)||e.answerSource.kind==='controller'&&!id(e.answerSource.requestId)||e.answerSource.kind==='npc'&&(!Number.isSafeInteger(e.answerSource.trust)||(e.answerSource.trust>=1?'support':'oppose')!==e.answer))return false;}
  else if(e.answeredAt!==undefined||e.answer!==undefined||e.answerSource!==undefined||e.status==='expired'&&s.day<=e.expiresAt)return false;
 }
 for(const [k,r]of Object.entries(m.rounds)){
  if(k!==r.id||!seq(k,'civic-round-')||!s.locality.sites[r.site]||!s.actors[r.official]||s.society.institutions[r.council]?.kind!=='polity'||!int(r.openedAt,m.adoptedAt,s.day)||r.closesAt!==r.openedAt+5||!['open','closed'].includes(r.status)||!Array.isArray(r.candidates)||r.candidates.length<1||r.candidates.length>2||new Set(r.candidates).size!==r.candidates.length)return false;
  const ps=r.candidates.map(k=>z.petitions[k]);if(ps.some(p=>!p||p.meritRound!==r.id||p.site!==r.site||p.council!==r.council||p.official!==r.official||!int(p.offeredAt,r.openedAt,r.closesAt-1)||!id(p.sourceRequest)||assigned.has(p.id))||new Set(ps.map(p=>p.institution)).size!==ps.length||ps[0].offeredAt!==r.openedAt)return false;for(const p of ps)assigned.add(p.id);
  if(r.status==='open'){if(openSites.has(r.site)||r.closedAt!==undefined||r.chosen!==undefined||ps.some(p=>p.grantedAt!==undefined))return false;openSites.add(r.site);continue;}
  if(r.independenceChecked!==undefined&&(r.independenceChecked!==true||!s.regionalMerit||r.closedAt<s.regionalMerit.adoptedAt))return false;
  if(!int(r.closedAt,r.closesAt,s.day)||!rec(r.assessments)||!['npc','controller','expired'].includes(r.source?.kind)||r.source.kind==='controller'&&!id(r.source.requestId)||r.chosen!==null&&!r.candidates.includes(r.chosen)||ps.some(p=>p.status==='offered'))return false;
  if(ps.some(p=>(p.answeredAt===r.closedAt)!==Object.hasOwn(r.assessments,p.id)))return false;
  for(const [pid,a] of Object.entries(r.assessments)){const p=z.petitions[pid];if(!r.candidates.includes(pid)||typeof a.eligible!=='boolean'||!Number.isSafeInteger(a.trust)||!int(a.score,0,4)||!Array.isArray(a.support)||!Array.isArray(a.oppose)||new Set([...a.support,...a.oppose]).size!==a.support.length+a.oppose.length||a.eligible&&(a.trust<0||a.oppose.length||a.trust<15&&!a.support.length||a.score!==(a.trust>=15?2:1)+Math.min(2,a.support.length))||!a.eligible&&a.score!==0)return false;
   const actual=Object.values(m.endorsements).filter(e=>e.applicant===p.applicant&&e.institution===p.institution&&e.site===p.site&&e.answeredAt!==undefined&&e.answeredAt<=r.closedAt&&r.closedAt<=e.expiresAt&&e.evidence.every(v=>p.evidence.includes(v))&&(!r.independenceChecked||e.answer==='oppose'||(!directPaidDependency(s,e.applicant,e.resident,e.offeredAt)&&!directPaidDependency(s,e.applicant,e.resident,e.answeredAt)&&!directPaidDependency(s,e.applicant,e.resident,r.closedAt))));
   if(actual.some(e=>!(e.answer==='support'?a.support:a.oppose).includes(e.id)))return false;
   for(const [ids,status]of [[a.support,'support'],[a.oppose,'oppose']])for(const id of ids){const e=m.endorsements[id];if(!e||r.independenceChecked&&status==='support'&&(directPaidDependency(s,e.applicant,e.resident,e.offeredAt)||directPaidDependency(s,e.applicant,e.resident,e.answeredAt)||directPaidDependency(s,e.applicant,e.resident,r.closedAt))||e.answer!==status||e.applicant!==p.applicant||e.institution!==p.institution||e.site!==p.site||e.answeredAt>r.closedAt||e.expiresAt<r.closedAt||e.evidence.some(v=>!p.evidence.includes(v)))return false;}
  }
  if(r.chosen!==null&&(!r.assessments[r.chosen]?.eligible||z.petitions[r.chosen].grantedAt!==r.closedAt)||ps.some(p=>p.id!==r.chosen&&p.grantedAt!==undefined))return false;
  if(r.source.kind==='npc'){const ranked=Object.entries(r.assessments).filter(([,a])=>a.eligible).sort((a,b)=>b[1].score-a[1].score),want=ranked.length&&ranked[0][1].score!==ranked[1]?.[1].score?ranked[0][0]:null;if(r.chosen!==want)return false;}
  if(r.source.kind==='expired'&&(r.chosen!==null||Object.keys(r.assessments).length))return false;
 }
 if(Object.values(z.petitions).some(p=>p.meritRound&&!assigned.has(p.id)))return false;
 return used.size===m.sequence;
 }catch{return false;}}
export function validateCivicMeritJournal(st,index){const m=st.world.civicMerit;if(!m)return true;try{
 const used=new Set(),services=new Map(),z=st.world.civic;
 for(const [key,o]of index.outcomes??[]){const r=index.sources.get(key),v=o.result;if(o.ok&&v?.type==='civic-service-delivered'&&r.action.kind==='civic-service'){if(services.has(v.service))return false;services.set(v.service,{r,o});}}
 const validService=id=>{const row=z.services.find(r=>r.id===id),v=services.get(id);return row&&v&&v.r.actor===row.actor&&v.o.endDay===row.day&&v.o.result.site===row.site&&v.r.action.resource===row.resource&&v.r.action.amount===row.amount&&v.o.result.amount===row.amount&&v.o.result.resource===row.resource;};
 function source(key,actor,kind,day,pred,type){const r=index.sources.get(key),o=index.outcomes.get(key);if(used.has(key)||!r||r.actor!==actor||r.action.kind!==kind||r.rulesetFeatures?.civicMerit!==1||!o?.ok||o.endDay!==day||o.result?.type!==type||!pred(r.action,o.result))return false;used.add(key);return true;}
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 for(const e of Object.values(m.endorsements)){if(!e.evidence.every(validService)||!source(e.sourceRequest,e.applicant,'civic-request-endorsement',e.offeredAt,(a,v)=>a.site===e.site&&a.resident===e.resident&&v.endorsement===e.id&&v.resident===e.resident&&v.site===e.site&&v.role===e.role&&v.official===e.official&&v.institution===e.institution&&same(v.evidence,e.evidence),'civic-endorsement-requested'))return false;if(e.answerSource?.kind==='controller'&&!source(e.answerSource.requestId,e.resident,'civic-answer-endorsement',e.answeredAt,(a,v)=>a.endorsement===e.id&&a.answer===e.answer&&v.endorsement===e.id,'civic-endorsement-'+e.answer))return false;}
 for(const r of Object.values(m.rounds)){for(const id of r.candidates){const p=z.petitions[id];if(!p.evidence.every(validService)||!source(p.sourceRequest,p.applicant,'civic-petition',p.offeredAt,(a,v)=>a.site===p.site&&a.term===p.term&&v.petition===p.id&&v.round===r.id&&v.institution===p.institution&&v.council===p.council&&v.official===p.official&&v.closesAt===r.closesAt&&same(v.evidence,p.evidence),'civic-petition-filed'))return false;}if(r.source?.kind==='controller'){const a=index.sources.get(r.source.requestId)?.action;if(!a||!r.candidates.includes(a.petition)||(r.chosen===null?a.answer!=='decline':a.petition!==r.chosen||a.answer!=='accept')||!source(r.source.requestId,r.official,'civic-answer',r.closedAt,(a,v)=>v.round===r.id&&v.petition===r.chosen,r.chosen?'civic-mandate-granted':'civic-round-declined'))return false;}}
 for(const [id,o]of index.outcomes??[]){const r=index.sources.get(id);if(r.rulesetFeatures?.civicMerit===1&&o.ok&&['civic-endorsement-requested','civic-endorsement-support','civic-endorsement-oppose','civic-petition-filed','civic-round-declined'].includes(o.result?.type)&&!used.has(id))return false;}
 return true;
 }catch{return false;}}
// Reserve a physical witness/competent governor only on a real due decision;
// existing unrelated commitments have priority and may delay/refuse it.
export function civicMeritDecisionPeople(s){const m=s.civicMerit;if(!m)return [];const out=new Set();for(const e of Object.values(m.endorsements))if(e.status==='offered'&&s.day>e.offeredAt&&s.day<=e.expiresAt&&colocated(s,e.applicant,e.site)&&residentType(s,ready(s,e.resident),e.site,e.official,e.applicant)&&!npcAmbitionBusy(s,e.resident))out.add(e.resident);for(const r of Object.values(m.rounds))if(r.status==='open'&&s.day>=r.closesAt&&colocated(s,r.official,active(s,r.council)?.site)&&!npcAmbitionBusy(s,r.official)&&r.candidates.some(k=>s.civic.petitions[k].status==='offered'))out.add(r.official);return [...out];}
