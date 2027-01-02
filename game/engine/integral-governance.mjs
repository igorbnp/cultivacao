import {isControlledActor} from './integral-controller-slots.mjs';
/** Instituições: tratados são compromissos temporários entre autoridades presentes.
 * Estoque permanece na tesouraria canônica; nenhum título dá posse de pessoas.
 * Novas regras não reinterpretam a história V6. */
import {emit} from './integral-world.mjs';
import {siteFor,sameSite} from './integral-locality.mjs';
const clone=structuredClone, own=(o,k)=>o!=null&&Object.hasOwn(o,k), rec=o=>o!==null&&typeof o==='object'&&!Array.isArray(o), int=(n,a=0,b=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=a&&n<=b, id=x=>typeof x==='string'&&x.length>0&&x.length<=128, choices=(...v)=>x=>v.includes(x), quantity=n=>int(n,1,1000);
const schema={
 'offer-compact':{institution:id,resource:choices('food','water','materials'),amount:quantity,months:n=>int(n,1,12)},
 'answer-compact':{compact:id,answer:choices('accept','decline')},
 'leave-compact':{compact:id}
};
export const GOVERNANCE_KINDS=Object.freeze(Object.keys(schema));
export function validGovernanceAction(x){return rec(x)&&own(schema,x.kind)&&Object.keys(x).length===Object.keys(schema[x.kind]).length+1&&Object.entries(schema[x.kind]).every(([k,v])=>own(x,k)&&v(x[k]));}
const fail=reason=>({ok:false,reason}), pass=extra=>({ok:true,duration:1,...extra}), done=(type,more={})=>({ok:true,result:{type,...more}});
const ready=(s,k)=>s.actors[k]?.alive&&!s.actors[k].travel?s.actors[k]:null;
const inst=(s,k)=>s.society?.institutions?.[k]?.status==='active'?s.society.institutions[k]:null;
const authority=(s,k)=>{const a=ready(s,k);if(!a)return null;const t=Object.values(s.society?.institutions??{}).find(t=>t.status==='active'&&t.leader===k&&t.members.includes(k));return t??null};
const knows=(s,a,b)=>own(s.society?.contacts?.[a],b);
const rel=(s,a,b)=>s.society?.relations?.[a+':'+b]??0;
const book=s=>s.governance??{version:1,sequence:0,compacts:{}};
const init=s=>s.governance??={version:1,sequence:0,compacts:{}};
const visible=(s,a,t)=>{const b=ready(s,t?.leader);return b&&sameSite(s,a,b)&&t.site===a.site&&knows(s,a.id,b.id)};
const controlled=(s,k)=>isControlledActor(s,k);
const has=(t,k,n)=>int(t?.treasury?.[k],n);
const active=c=>['offered','active'].includes(c.status);
function existing(z,a,b,k){return Object.values(z.compacts).some(c=>active(c)&&c.resource===k&&[c.from,c.to].includes(a)&&[c.from,c.to].includes(b))}
function participants(s,c,t){return t&&(c.from===t.id||c.to===t.id);}
function announce(s,c,kind,extra={}){return emit(s,kind,{region:s.locality.sites[c.site]?.region,site:c.site,compact:c.id,...extra,public:false,audience:[...new Set([inst(s,c.from)?.leader,inst(s,c.to)?.leader].filter(k=>k&&ready(s,k)?.site===c.site))]});}
function consentConditions(s,c){const a=inst(s,c.from),b=inst(s,c.to),pa=ready(s,a?.leader),pb=ready(s,b?.leader);return a&&b&&pa&&pb&&a.leader===c.fromLeader&&b.leader===c.toLeader&&pa.site===c.site&&pb.site===c.site&&knows(s,pb.id,pa.id)&&has(a,c.resource,c.amount)&&has(b,c.resource,c.amount);}
export function prepareGovernance(s,aid,x){const a=ready(s,aid),t=authority(s,aid);if(!a||!t||!validGovernanceAction(x)||a.energy<5)return fail('Ação exige autoridade institucional presente e capaz.');const z=book(s);
 if(x.kind==='offer-compact'){
  const b=inst(s,x.institution);if(!b||b.id===t.id||!visible(s,a,b)||a.site!==t.site||!knows(s,b.leader,aid))return fail('É preciso conhecer e encontrar o representante de outra instituição, na sede comum.');
  if(existing(z,t.id,b.id,x.resource)||!has(t,x.resource,x.amount))return fail('Tratado equivalente em andamento ou suas reservas iniciais insuficientes.');
  return pass({from:t.id,to:b.id,site:a.site});
 }
 const c=z.compacts[x.compact];if(!c||!participants(s,c,t))return fail('Compromisso indisponível.');
 if(x.kind==='answer-compact'){
  if(c.status!=='offered'||c.to!==t.id||c.toLeader!==aid||s.day>c.expiresAt||a.site!==c.site)return fail('Convite inexistente, expirado ou destinatário não presente.');
  if(x.answer==='accept'&&!consentConditions(s,c))return fail('Representantes ou reservas mudaram.');
  return pass({compact:c.id});
 }
 if(c.status!=='active'||a.site!==t.site)return fail('Renúncia exige autoridade ativa em sua sede.');return pass({compact:c.id});
}
function answer(s,c,accepted,reason){c.status=accepted?'active':'declined';c.answeredAt=s.day;c.answerReason=reason;if(accepted){c.startAt=s.day;c.nextDue=s.day+30;c.endsAt=s.day+30*c.months;}announce(s,c,accepted?'compact-ratified':'compact-declined',{reason});return done(accepted?'compact-ratified':'compact-declined',{compact:c.id,reason});}
export function completeGovernance(s,aid,x){const p=prepareGovernance(s,aid,x);if(!p.ok)return done('governance-interrupted',{reason:p.reason});const z=init(s),a=ready(s,aid),t=authority(s,aid);
 if(x.kind==='offer-compact'){const b=inst(s,x.institution),key='compact-'+(++z.sequence);const c=z.compacts[key]={id:key,from:t.id,to:b.id,fromLeader:aid,toLeader:b.leader,site:a.site,resource:x.resource,amount:x.amount,months:x.months,offeredAt:s.day,expiresAt:s.day+14,status:'offered',deliveries:[],missed:0};announce(s,c,'compact-offered');return done('compact-offered',{compact:key,expiresAt:c.expiresAt,resource:c.resource,amountPerInstitution:c.amount,months:c.months});}
 const c=z.compacts[x.compact];if(x.kind==='answer-compact')return answer(s,c,x.answer==='accept','explicit-authority-response');
 c.status='withdrawn';c.closedAt=s.day;announce(s,c,'compact-withdrawn',{institution:t.id});return done('compact-withdrawn',{compact:c.id});
}
function decideNPC(s,c){const a=inst(s,c.from),b=inst(s,c.to),site=s.locality.sites[c.site],leader=ready(s,b?.leader);if(!consentConditions(s,c))return answer(s,c,false,'representatives-or-reserves-changed');
 // A faction protects its own operating reserve; drought or scarcity makes relief more valuable;
 // trust is based on real directed relationship history, not raw player rank. Months are bounded.
 const surplus=b.treasury[c.resource]-c.amount, need=site?.pressure??0, trust=rel(s,leader.id,c.fromLeader), desired=leader.goals?.some(g=>/sustent|preserv|guard|assist|socorr/i.test(g))??false;
 const minimum=Math.ceil(c.amount*Math.min(c.months,3));
 const accept=surplus>=minimum&&trust>=5&&(need>=20||trust>=20||desired&&trust>=10);
 return answer(s,c,accept,accept?'reserve-and-trust-and-purpose':surplus<minimum?'reserve-protected':'insufficient-trust-or-purpose');
}
/** Day hook; coincident monthly obligations pay together or neither pays. Nothing is teleported. */
export function tickGovernance(s){if(!s.governance)return;for(const c of Object.values(s.governance.compacts)){
  if(c.status==='offered'){if(s.day>c.expiresAt){c.status='expired';c.closedAt=s.day;announce(s,c,'compact-expired');continue;}if(s.day>c.offeredAt&&!controlled(s,c.toLeader))decideNPC(s,c);continue;}
  if(c.status!=='active')continue;const a=inst(s,c.from),b=inst(s,c.to),site=s.locality.sites[c.site];
  if(!a||!b||!site||a.site!==c.site||b.site!==c.site){c.status='suspended';c.closedAt=s.day;announce(s,c,'compact-suspended',{reason:'authority-or-seat-lost'});continue;}
  if(s.day<c.nextDue)continue;
  const amount=2*c.amount,capacity=site.capacity[c.resource]-site.stock[c.resource],valid=has(a,c.resource,c.amount)&&has(b,c.resource,c.amount)&&capacity>=amount;
  if(valid){a.treasury[c.resource]-=c.amount;b.treasury[c.resource]-=c.amount;site.stock[c.resource]+=amount;c.deliveries.push({day:s.day,amount,resource:c.resource});c.missed=0;announce(s,c,'compact-delivered',{resource:c.resource,amount});}
  else{c.missed++;announce(s,c,'compact-default',{reason:'resources-or-storage-unavailable'});}
  if(c.missed>=2){c.status='breached';c.closedAt=s.day;continue;}
  if(s.day>=c.endsAt){c.status=c.deliveries.length===c.months?'fulfilled':'partially-fulfilled';c.closedAt=s.day;continue;}c.nextDue+=30;
 }}
export function projectGovernance(s,aid){const a=s.actors[aid],t=authority(s,aid);if(!a)return null;const z=book(s);return {authority:t?.id??null,compacts:Object.values(z.compacts).filter(c=>t&&participants(s,c,t)&&a.site===c.site&&t.site===c.site).map(c=>clone(c)),localPartners:t?Object.values(s.society.institutions).filter(b=>b.status==='active'&&b.id!==t.id&&visible(s,a,b)).map(b=>({id:b.id,name:b.name,leader:b.leader})):[]};}
export function validateGovernance(s){const z=s.governance;if(z===undefined)return true;if(z?.version!==1||!int(z.sequence)||!rec(z.compacts))return false;const activeKeys=new Set();const statuses=['offered','active','declined','withdrawn','expired','suspended','breached','fulfilled','partially-fulfilled'];for(const [k,c] of Object.entries(z.compacts)){
 if(k!==c.id||!/^compact-\d+$/.test(k)||!int(Number(k.slice(8)),1,z.sequence)||!s.society.institutions[c.from]||!s.society.institutions[c.to]||c.from===c.to||!s.actors[c.fromLeader]||!s.actors[c.toLeader]||!s.locality.sites[c.site]||!choices('food','water','materials')(c.resource)||!quantity(c.amount)||!int(c.months,1,12)||!int(c.offeredAt,0,s.day)||c.expiresAt!==c.offeredAt+14||!statuses.includes(c.status)||!int(c.missed,0,2)||!Array.isArray(c.deliveries)||c.deliveries.length>c.months)return false;
 if(active(c)){const key=JSON.stringify([[c.from,c.to].sort(),c.resource]);if(activeKeys.has(key))return false;activeKeys.add(key);}
 if(c.status==='fulfilled'&&c.deliveries.length!==c.months||c.status==='partially-fulfilled'&&c.deliveries.length>=c.months)return false;
 if(c.status==='offered'&&(c.deliveries.length||c.answeredAt!==undefined||s.day>c.expiresAt))return false;
 if(c.status==='declined'&&(!int(c.answeredAt,c.offeredAt,s.day)||c.deliveries.length))return false;
 if(['active','withdrawn','suspended','breached','fulfilled','partially-fulfilled'].includes(c.status)){if(!int(c.startAt,c.offeredAt,s.day)||c.startAt!==c.answeredAt||c.endsAt!==c.startAt+30*c.months||!int(c.nextDue,c.startAt+30,c.endsAt)||c.status==='active'&&c.nextDue<=s.day)return false;let prev=c.startAt;for(const d of c.deliveries){if(!int(d.day,prev+1,Math.min(s.day,c.endsAt))||(d.day-c.startAt)%30!==0||d.amount!==2*c.amount||d.resource!==c.resource)return false;prev=d.day;}}
 if(['withdrawn','expired','suspended','breached','fulfilled','partially-fulfilled'].includes(c.status)&&!int(c.closedAt,c.offeredAt,s.day))return false;
 }return true;}
