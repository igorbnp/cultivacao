import {npcAmbitionBusy} from './integral-npc-ambition-state.mjs';
/** Finite civic delegations; additive rules activate only through a civic action.
 * Services transfer inventoried supplies at the actual site, not remote treasury.
 * Council decisions confer a named local mandate, never a change of population ownership. */
import {isControlledActor} from './integral-controller-slots.mjs';
import {emit} from './integral-world.mjs';
const own=(o,k)=>o!=null&&Object.hasOwn(o,k), rec=o=>o!==null&&typeof o==='object'&&!Array.isArray(o), int=(n,a=0,b=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=a&&n<=b,id=x=>typeof x==='string'&&x.length>0&&x.length<=128;
const schema={
 'civic-service':{resource:x=>['food','water','materials'].includes(x),amount:n=>int(n,1,100)},
 'civic-petition':{site:id,term:n=>int(n,30,180)},
 'civic-answer':{petition:id,answer:x=>['accept','decline'].includes(x)},
 'civic-revoke':{petition:id},
 'civic-grant':{petition:id,resource:x=>['food','water','materials'].includes(x),amount:n=>int(n,1,10)},
 'civic-commission':{petition:id,resource:x=>['food','water','materials'].includes(x),amount:n=>int(n,1,100)}
};
export const CIVIC_KINDS=Object.freeze(Object.keys(schema));
export function validCivicAction(x){return rec(x)&&own(schema,x.kind)&&Object.keys(x).length===Object.keys(schema[x.kind]).length+1&&Object.entries(schema[x.kind]).every(([k,v])=>own(x,k)&&v(x[k]));}
const fail=reason=>({ok:false,reason}), pass=extra=>({ok:true,duration:1,...extra}), done=(type,extra={})=>({ok:true,result:{type,...extra}});
const ready=(s,k)=>s.actors[k]?.alive&&!s.actors[k].travel?s.actors[k]:null;
const active=(s,k)=>s.society?.institutions?.[k]?.status==='active'?s.society.institutions[k]:null;
const head=(s,k)=>Object.values(s.society.institutions).find(t=>t.kind==='sect'&&t.status==='active'&&t.leader===k&&t.members.includes(k))??null;
const council=(s,site)=>active(s,'government-'+s.regions[site.region].polity);
const book=s=>s.civic??{version:1,sequence:0,services:[],petitions:{}};
const init=s=>s.civic??={version:1,sequence:0,services:[],petitions:{}};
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
function consent(s,p){const site=s.locality.sites[p.site],c=active(s,p.council),leader=ready(s,p.applicant),official=ready(s,p.official);return validHead(s,p)&&validCouncil(s,p)&&leader?.site===c.site&&official?.site===c.site&&contact(s,p.applicant,p.official)&&contact(s,p.official,p.applicant)&&site&&council(s,site)?.id===c.id;}
export function prepareCivic(s,aid,x){
 const a=ready(s,aid);if(!a||a.energy<5||!s.admissions||!validCivicAction(x))return fail('Exige presença, capacidade e campanha integrada.');
 const z=book(s),t=head(s,aid),site=s.locality.sites[a.site];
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
  if(Object.values(z.petitions).some(p=>p.site===target.id&&livePetition(p)))return fail('Há solicitação ou mandato vigente neste sítio.');
  return pass({site:target.id,council:c.id,official:c.leader,institution:t.id,evidence:ev.ids});
 }
 const p=z.petitions[x.petition];if(!p)return fail('Mandato indisponível.');
 if(x.kind==='civic-answer'||x.kind==='civic-revoke'){
  const c=active(s,p.council);if(!c||aid!==p.official||!validCouncil(s,p)||a.site!==c.site)return fail(s.civic?.adoptedAt!==undefined?'Mandato indisponível.':'Decisão exige conselho competente presente.');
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
export function completeCivic(s,aid,x){const pre=prepareCivic(s,aid,x);if(!pre.ok)return done('civic-interrupted',{reason:pre.reason});const z=init(s);
 if(x.kind==='civic-service')return deliver(s,aid,x,pre,z);
 if(x.kind==='civic-petition'){const p=z.petitions['petition-'+(++z.sequence)]={id:'petition-'+z.sequence,site:pre.site,council:pre.council,official:pre.official,institution:pre.institution,applicant:aid,evidence:pre.evidence,term:x.term,offeredAt:s.day,offerExpiresAt:s.day+14,status:'offered'};privateEvent(s,p,'civic-petition-filed');return done('civic-petition-filed',{petition:p.id,site:p.site,offerExpiresAt:p.offerExpiresAt});}
 const p=z.petitions[x.petition];
 if(x.kind==='civic-answer')return resolve(s,p,x.answer==='accept','explicit-council-consent');
 if(x.kind==='civic-revoke'){p.status='revoked';p.closedAt=s.day;privateEvent(s,p,'civic-mandate-revoked');return done('civic-mandate-revoked',{petition:p.id});}
 if(x.kind==='civic-grant'){const a=s.actors[aid],c=active(s,p.council);c.treasury[x.resource]-=x.amount;a.inventory[x.resource]+=x.amount;p.grant={resource:x.resource,amount:x.amount,day:s.day};privateEvent(s,p,'civic-grant-issued',{resource:x.resource,amount:x.amount});return done('civic-grant-issued',{petition:p.id,...p.grant});}
 return deliver(s,aid,x,{petition:p.id,institution:p.institution},z);
}
function zDelivered(z,p){return z.services.filter(r=>r.commission===p.id&&r.resource===p.grant.resource&&r.day>=p.grant.day).reduce((n,r)=>n+r.amount,0);}
export function tickCivic(s){if(!s.civic)return;for(const p of Object.values(s.civic.petitions)){
 if(!livePetition(p))continue;
 if(!validHead(s,p)||!validCouncil(s,p)){p.status='revoked';p.closedAt=s.day;privateEvent(s,p,'civic-mandate-revoked',{reason:'office-holder-changed'});continue;}
 if(p.status==='active'){if(s.day>=p.endsAt){p.status='expired';p.closedAt=s.day;const delivered=p.grant?zDelivered(s.civic,p):0;p.unfulfilledGrant=p.grant?Math.max(0,p.grant.amount-delivered):0;privateEvent(s,p,'civic-mandate-expired',{unfulfilledGrant:p.unfulfilledGrant});}continue;}
 if(s.day>p.offerExpiresAt){p.status='expired';p.closedAt=s.day;privateEvent(s,p,'civic-petition-expired');continue;}
 if(s.day>p.offeredAt&&!isControlledActor(s,p.official)&&!npcAmbitionBusy(s,p.official)&&consent(s,p)){
  const trust=s.society.relations[p.official+':'+p.applicant]??0;
  resolve(s,p,trust>=15,trust>=15?'verified-local-services-and-trust':'insufficient-directed-trust');
 }
}}
export function projectCivic(s,aid){const a=ready(s,aid),z=book(s);if(!a)return {services:[],petitions:[]};const t=head(s,aid);
 return {services:z.services.filter(r=>r.actor===aid).map(r=>structuredClone(r)),petitions:Object.values(z.petitions).filter(p=>(p.applicant===aid&&t?.id===p.institution)||(p.official===aid&&validCouncil(s,p)&&a.site===active(s,p.council).site)).map(p=>structuredClone(p))};
}
export function validateCivic(s){const z=s.civic;if(z===undefined)return true;if(z?.version!==1||z.adoptedAt!==undefined&&!int(z.adoptedAt,0,s.day)||!int(z.sequence)||!Array.isArray(z.services)||!rec(z.petitions))return false;
 const seen=new Set(),rows=new Map(),claimed=new Set(),previousGrants=new Map();const key=(k,prefix)=>typeof k==='string'&&k.startsWith(prefix)&&String(Number(k.slice(prefix.length)))===k.slice(prefix.length)&&int(Number(k.slice(prefix.length)),1,z.sequence)&&!seen.has(Number(k.slice(prefix.length)));
 for(const r of z.services){if(!rec(r)||!key(r.id,'service-')||!s.actors[r.actor]||!s.society.institutions[r.institution]||!s.locality.sites[r.site]||!int(r.day,0,s.day)||!int(r.amount,1,100)||!['food','water','materials'].includes(r.resource))return false;seen.add(Number(r.id.slice(8)));rows.set(r.id,r);}
 for(const [k,p] of Object.entries(z.petitions).sort((a,b)=>Number(a[0].slice(9))-Number(b[0].slice(9)))){if(!rec(p)||k!==p.id||!key(k,'petition-')||!s.actors[p.applicant]||!s.actors[p.official]||!s.society.institutions[p.institution]||!s.locality.sites[p.site]||s.society.institutions[p.council]?.kind!=='polity'||s.society.institutions[p.council].polity!==s.regions[s.locality.sites[p.site].region].polity||!int(p.term,30,180)||!int(p.offeredAt,0,s.day)||p.offerExpiresAt!==p.offeredAt+14||!['offered','active','declined','expired','revoked'].includes(p.status)||!Array.isArray(p.evidence)||new Set(p.evidence).size!==p.evidence.length)return false;
  seen.add(Number(k.slice(9)));const serviceScope=p.institution+'|'+p.site,prev=previousGrants.get(serviceScope);const ev=p.evidence.map(id=>rows.get(id));if(ev.some(r=>!r||r.commission||r.site!==p.site||r.institution!==p.institution||r.actor!==p.applicant||r.day>p.offeredAt||prev&&r.day<=prev.grantedAt)||new Set(ev.map(r=>r.day)).size<2||ev.reduce((n,r)=>n+r.amount,0)<10)return false;
  if(livePetition(p)){if(claimed.has(p.site)||!validHead(s,p)||!validCouncil(s,p))return false;claimed.add(p.site);}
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
