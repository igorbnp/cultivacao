import {macroSuccessionEnabled} from './integral-clan-succession.mjs';
import {addResource,canAddResource} from './integral-wide-ledger.mjs';
import {isControlledActor,wasControlledActor} from './integral-controller-slots.mjs';
/** Integral progression: original fantasy social authority, physical routes,
 * apprentices' methods, delegated local offices and consensual contests.
 * No mastery, assets, votes or territorial ownership created by narrative. */
import * as W from './integral-world.mjs';
import {gateAwakened,activateLogisticsGate} from './integral-logistics.mjs';
import {siteFor,hubSiteId} from './integral-locality.mjs';
export const PROGRESSION_KINDS=Object.freeze(['learn-method','practice-method','nominate-successor','establish-branch','branch-service','council-charter','charter-policy','survey-gate','gate-permit','open-gate','offer-contest','accept-contest','offer-rivalry','respond-rivalry']);
const R=W.RESOURCES,own=Object.hasOwn,clone=structuredClone;
const rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),int=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const id=x=>typeof x==='string'&&/^[\w.:-]{1,100}$/.test(x)&&!['__proto__','prototype','constructor'].includes(x);
const txt=(x,max=120)=>typeof x==='string'&&x.trim().length>0&&x.length<=max;
const disc={spirit:'cultivation',body:'combat',craft:'craft'},enumOf=(...v)=>x=>v.includes(x),qty=(lo,hi)=>n=>int(n,lo,hi),res=k=>R.includes(k);
const schemas={
 'learn-method':{mentor:id,discipline:enumOf(...Object.keys(disc)),name:txt},
 'practice-method':{method:id,days:qty(1,90)},
 'nominate-successor':{target:id},
 'establish-branch':{caretaker:id,name:txt},
 'branch-service':{branch:id,resource:enumOf('food','water','materials'),amount:qty(1,1000000)},
 'council-charter':{branch:id},
 'charter-policy':{charter:id,policy:enumOf('communal-water'),limit:qty(2,8)},
 'survey-gate':{gate:id},
 'gate-permit':{gate:id},
 'open-gate':{gate:id},
 'offer-contest':{target:id,discipline:enumOf(...Object.keys(disc)),stake:enumOf('recognition','friendly')},
 'accept-contest':{offer:id},
 'offer-rivalry':{target:id,discipline:enumOf(...Object.keys(disc))},
 'respond-rivalry':{offer:id,stance:enumOf('engage','withdraw')}
};
export function validProgressionAction(x){return rec(x)&&own(schemas,x.kind)&&Object.keys(x).length===Object.keys(schemas[x.kind]).length+1&&Object.entries(schemas[x.kind]).every(([k,v])=>own(x,k)&&v(x[k]));}
const fail=reason=>({ok:false,reason}),prep=(duration,costs={},extra={})=>({ok:true,duration,costs,...extra}),ok=(type,result={})=>({ok:true,result:{type,...result}});
const living=(s,k)=>s.actors[k]?.alive?s.actors[k]:null,ready=(s,k)=>{const a=living(s,k);return a&&!a.travel?a:null};
const age=(s,a)=>Math.floor((s.day-a.bornAt)/365),same=(a,b)=>a.region===b.region&&(a.site===undefined||a.site===b.site);
const local=(s,a,k)=>{const b=ready(s,k);return b&&b.id!==a.id&&same(a,b)?b:null};
const loc=(s,a)=>siteFor(s,a);
const where=(s,a)=>loc(s,a)?.id??a.site??a.region;
const rel=(s,a,b)=>s.society?.relations?.[a+':'+b]??s.relations?.[a+':'+b]??0;
const adjust=(s,a,b,n)=>{for(const [u,v] of [[a,b],[b,a]])s.society.relations[u+':'+v]=Math.max(-100,Math.min(100,rel(s,u,v)+n));};
const inst=(s,k)=>s.society?.institutions?.[k]?.status==='active'?s.society.institutions[k]:null;
const lead=(s,a)=>{const t=inst(s,a.faction);return t?.leader===a.id&&t.kind==='sect'?t:null};
const government=(s,a)=>inst(s,'government-'+s.regions[a.region]?.polity);
const rank=(a,k)=>int(a.skills?.[k],0,10)?a.skills[k]:0;
const can=(b,c)=>Object.entries(c).every(([k,n])=>int(b[k],n));
const move=(a,b,k,n)=>{if(!int(a[k],n)||!int(b[k],0,Number.MAX_SAFE_INTEGER-n))return false;a[k]-=n;b[k]+=n;return true};
const consume=(s,a,c)=>{if(!can(a,c))return false;for(const [k,n]of Object.entries(c)){if(!canAddResource(s,'consumed',k,n))return false;}for(const [k,n]of Object.entries(c)){a[k]-=n;addResource(s,'consumed',k,n);}return true;};
function event(s,a,kind,detail={},publicEvent=false){W.emit(s,kind,{region:a.region,location:a.region,site:a.site??null,actorId:a.id,...detail,...(!publicEvent?{public:false,audience:[a.id]}:{})});}
export function initProgression(s){return s.progression??={version:1,seq:0,methods:{},branches:{},charters:{},surveys:{},permits:{},contests:{},metrics:{methods:0,branches:0,services:0,charters:0,gates:0,contests:0}};}
const book=s=>s.progression??{methods:{},branches:{},charters:{},surveys:{},permits:{},contests:{}};
const next=(s,prefix)=>prefix+'-'+(++initProgression(s).seq);
const gate=(s,k)=>s.routes[k]?.kind==='world-gate'?s.routes[k]:null;
const endpoint=(s,a,g)=>g&&(g.from===a.region||g.to===a.region)&&a.site===hubSiteId(a.region);
const permitKey=(aid,g)=>aid+'|'+g;
function branchAccess(s,a,b){return b&&inst(s,b.sect)?.leader===a.id&&b.region===a.region&&b.site===where(s,a)&&living(s,b.caretaker)?.faction===b.sect;}
function serviceDivisor(site){return Math.max(1,Math.ceil((site.population??site.cohorts?.adult??100)/100));}
function eligibleGovernor(s,a,g){const b=local(s,a,g?.leader);return b&&b.energy>=10&&rel(s,b.id,a.id)>=20?b:null;}
export function prepareProgression(s,aid,x){
 const a=ready(s,aid);if(!a||!validProgressionAction(x)||a.energy<5)return fail('Personagem ou ação indisponível.');
 const z=book(s),site=loc(s,a),g=government(s,a),t=lead(s,a);
 if(!site)return fail('Local sem estoque canônico.');
 switch(x.kind){
 case 'learn-method':{const m=local(s,a,x.mentor),k=disc[x.discipline],cost=3;
  return age(s,a)>=12&&m&&m.rank>=1&&rank(m,k)>rank(a,k)&&rel(s,m.id,a.id)>=5&&a.inventory.coin>=cost&&!Object.values(z.methods).some(v=>v.owner===aid&&v.discipline===x.discipline&&v.name===x.name.trim())?prep(14,{coin:cost},{mentor:m.id}):fail('Método requer mentor local experiente, confiança, pagamento e tempo.');}
 case 'practice-method':{const m=z.methods[x.method],cost=Math.max(1,Math.ceil(x.days/14)*(a.rank+1)-(m?.effect?.kind==='economy'?Math.floor(x.days/28):0));
  return m?.owner===aid&&a.rank<8&&a.energy>=20&&a.inventory.essence>=cost&&x.days<=90*3**a.rank-(a.cultivation?.[m.discipline]?.days??0)?prep(x.days,{essence:cost}):fail('Método, essência, energia ou limite de estágio insuficiente.');}
 case 'nominate-successor':{const b=local(s,a,x.target);if(macroSuccessionEnabled(s,t))return fail('Liderança de clã exige designação e consentimento; não transfira pelo comando legado.');return t&&b?.faction===t.id&&t.members.includes(b.id)&&b.rank>=1&&rel(s,b.id,a.id)>=15&&!isControlledActor(s,b.id)?prep(7):fail('Sucessão voluntária exige discípulo qualificado, vínculo e presença.');}
 case 'establish-branch':{const b=local(s,a,x.caretaker),cost={materials:12,coin:16,food:8,water:8};
  return t&&b?.faction===t.id&&rel(s,b.id,a.id)>=15&&age(s,a)>=18&&can(a.inventory,cost)&&int(site.stock.coin,0,site.capacity.coin-cost.coin)&&!Object.values(z.branches).some(v=>v.sect===t.id&&v.site===where(s,a)&&v.status==='active')?prep(30,cost):fail('Filial requer líder, associado disposto, local e recursos transportados.');}
 case 'branch-service':{const b=z.branches[x.branch];
  return branchAccess(s,a,b)&&int(a.inventory[x.resource],x.amount)&&int(site.stock?.[x.resource],0,(site.capacity?.[x.resource]??Number.MAX_SAFE_INTEGER)-x.amount)?prep(1,{[x.resource]:x.amount}):fail('Serviço exige filial local, insumos e capacidade real.');}
 case 'council-charter':{const b=z.branches[x.branch],gov=eligibleGovernor(s,a,g);
  return branchAccess(s,a,b)&&gov&&b.influence>=40&&b.services>=3&&b.serviceValue>=serviceDivisor(site)*40&&!Object.values(z.charters).some(c=>c.site===b.site&&c.status==='active')&&can(a.inventory,{coin:12,materials:8})&&int(g.treasury.coin,0,Number.MAX_SAFE_INTEGER-12)?prep(30,{coin:12,materials:8},{governor:gov.id}):fail('Mandato requer governo presente e confiável, serviço proporcional à população, pessoal e meios.');}
 case 'charter-policy':{const c=z.charters[x.charter],b=c&&z.branches[c.branch];return c?.status==='active'&&branchAccess(s,a,b)&&site.progressionCharter===c.id&&site.access?.water?.kind==='communal'&&site.access.water.maxPerDay!==x.limit&&a.inventory.materials>=1?prep(3,{materials:1}):fail('Política exige mandato ativo no local, acesso existente e meios.');}
 case 'survey-gate':{const r=gate(s,x.gate);return endpoint(s,a,r)?prep(3):fail('Portal não está nesta região.');}
 case 'gate-permit':{const r=gate(s,x.gate),known=z.surveys[permitKey(aid,x.gate)],gov=eligibleGovernor(s,a,g);
  return known&&r&&!r.open&&!gateAwakened(s,r.id)&&gov&&a.rank>=2&&s.regions[known.endpoint]?.polity===g.polity&&can(a.inventory,{coin:20})&&int(g.treasury.coin,0,Number.MAX_SAFE_INTEGER-20)?prep(14,{coin:20},{governor:gov.id}):fail('Licença exige visita ao portal, governo competente, confiança e estágio real.');}
 case 'open-gate':{const r=gate(s,x.gate),p=z.permits[permitKey(aid,x.gate)],cost={materials:40,essence:20,coin:25};
  return endpoint(s,a,r)&&!r.open&&!gateAwakened(s,r.id)&&p?.status==='active'&&p.endpoint===a.region&&p.expiry>=s.day&&a.rank>=3&&can(a.inventory,cost)&&int(site.stock.coin,0,site.capacity.coin-25)?prep(60,cost):fail('Abertura exige portal presente, autorização vigente, estágio e materiais reais.');}
 case 'offer-contest':{const b=local(s,a,x.target);return b&&isControlledActor(s,b.id)&&!Object.values(z.contests).some(c=>c.from===aid&&c.to===b.id&&c.status==='offered')?prep(1):fail('Desafio voluntário exige rival encontrado e presente.');}
 case 'offer-rivalry':{const b=local(s,a,x.target);return b&&isControlledActor(s,b.id)&&age(s,a)>=18&&age(s,b)>=18&&a.energy>=15&&b.energy>=15&&!Object.values(z.contests).some(c=>[c.from,c.to].includes(aid)&&[c.from,c.to].includes(b.id)&&c.status==='offered')?prep(1):fail('Rivalidade hostil exige encontro físico, adultos e capacidade; nenhum confronto remoto.');}
 case 'respond-rivalry':{const c=z.contests[x.offer],b=c&&local(s,a,c.from);return c?.to===aid&&c.stake==='hostile'&&c.status==='offered'&&c.expiry>=s.day&&b&&a.energy>=5&&(x.stance==='withdraw'||typeof W.killActor==='function'&&a.energy>=15&&b.energy>=15)?prep(1):fail('Resposta exige oferta presente e válida; confronto exige energia em ambos.');}
 case 'accept-contest':{const c=z.contests[x.offer],b=c&&local(s,a,c.from);return c?.to===aid&&c.stake!=='hostile'&&c.status==='offered'&&c.expiry>=s.day&&b&&a.energy>=15&&b.energy>=15?prep(1):fail('Oferta válida, presença, energia e consentimento são necessários.');}
 }
}
export function completeProgression(s,aid,x,ctx={}){
 const a=ready(s,aid);if(!a)return fail('Personagem indisponível.');
 const p=prepareProgression(s,aid,x);if(!p.ok)return ok('interrupted',{reason:p.reason});
 const z=initProgression(s),site=loc(s,a),t=lead(s,a);
 switch(x.kind){
 case 'learn-method':{const m=local(s,a,x.mentor);if(!move(a.inventory,m.inventory,'coin',3))return ok('interrupted');const k=next(s,'method');
  z.methods[k]={id:k,owner:aid,mentor:m.id,discipline:x.discipline,name:x.name.trim(),learnedAt:s.day,practiceDays:0};z.metrics.methods++;adjust(s,aid,m.id,2);return ok('method-learned',{method:k,name:x.name,discipline:x.discipline});}
 case 'practice-method':{const m=z.methods[x.method];if(!consume(s,a.inventory,p.costs))return ok('interrupted');a.cultivation??={};const c=a.cultivation[m.discipline]??={days:0,insight:0};c.days+=x.days;const crossings=Math.floor((m.practiceDays+x.days)/30)-Math.floor(m.practiceDays/30);const clarityBonus=m.effect?.kind==='clarity'&&crossings>0&&c.techniqueClarityRank!==a.rank?1:0;c.insight+=crossings+clarityBonus;if(clarityBonus)c.techniqueClarityRank=a.rank;m.practiceDays+=x.days;a.energy=Math.max(0,a.energy-Math.ceil(x.days/7));return ok('method-practiced',{method:m.id,days:x.days,total:c.days,insight:c.insight,rank:a.rank,effect:m.effect?.kind??null,clarityBonus,essenceConsumed:p.costs.essence});}
 case 'nominate-successor':{const old=t.leader;t.leader=x.target;if(int(s.society.metrics?.succession,0,Number.MAX_SAFE_INTEGER-1))s.society.metrics.succession++;event(s,a,'voluntary-succession',{institution:t.id,former:old,successor:x.target},true);return ok('successor-appointed',{institution:t.id,former:old,successor:x.target});}
 case 'establish-branch':{const {coin,...physical}=p.costs;if(!consume(s,a.inventory,physical)||!move(a.inventory,site.stock,'coin',coin))return ok('interrupted');const k=next(s,'branch');z.branches[k]={id:k,sect:t.id,region:a.region,site:where(s,a),caretaker:x.caretaker,name:x.name.trim(),influence:0,services:0,serviceValue:0,status:'active',foundedAt:s.day,...(s.admissions?{creator:aid}:{})};z.metrics.branches++;event(s,a,'branch-established',{branch:k},true);return ok('branch-established',{branch:k,name:x.name});}
 case 'branch-service':{const b=z.branches[x.branch];if(!move(a.inventory,site.stock,x.resource,x.amount))return ok('interrupted');const gain=Math.min(20,Math.floor(x.amount/serviceDivisor(site)));b.influence=Math.min(100,b.influence+gain);b.services++;b.serviceValue+=x.amount;z.metrics.services++;return ok('public-service',{branch:b.id,resource:x.resource,amount:x.amount,influence:b.influence,gain});}
 case 'council-charter':{const b=z.branches[x.branch],g=government(s,a);if(!consume(s,a.inventory,{materials:8})||!move(a.inventory,g.treasury,'coin',12))return ok('interrupted');const k=next(s,'charter');z.charters[k]={id:k,branch:b.id,sect:b.sect,site:b.site,region:b.region,governor:p.governor,issuedAt:s.day,status:'active',scope:'local-service-administration',reviewAt:s.day+365,...(s.admissions?{creator:aid}:{})};site.progressionCharter=k;z.metrics.charters++;event(s,a,'charter-issued',{charter:k,site:b.site},true);return ok('local-charter',{charter:k,scope:'local-service-administration',site:b.site});}
 case 'charter-policy':{if(!consume(s,a.inventory,p.costs))return ok('interrupted');const before=site.access.water.maxPerDay;site.access.water.maxPerDay=x.limit;event(s,a,'charter-policy',{charter:x.charter,policy:x.policy,before,after:x.limit},true);return ok('policy-enacted',{charter:x.charter,policy:x.policy,before,after:x.limit,scope:'local communal water ceiling, no resource creation'});}
 case 'survey-gate':{const r=gate(s,x.gate),other=r.from===a.region?r.to:r.from;z.surveys[permitKey(aid,x.gate)]={actor:aid,gate:r.id,endpoint:a.region,other,day:s.day};return ok('gate-surveyed',{gate:r.id,endpoint:a.region,destination:other,open:r.open,days:r.days});}
 case 'gate-permit':{if(!move(a.inventory,government(s,a).treasury,'coin',20))return ok('interrupted');const seen=z.surveys[permitKey(aid,x.gate)];z.permits[permitKey(aid,x.gate)]={actor:aid,gate:x.gate,endpoint:seen.endpoint,governor:p.governor,status:'active',expiry:s.day+365};return ok('gate-permit',{gate:x.gate,expiry:s.day+365});}
 case 'open-gate':{if(!consume(s,a.inventory,{materials:40,essence:20})||!move(a.inventory,site.stock,'coin',25))return ok('interrupted');const r=gate(s,x.gate);z.permits[permitKey(aid,x.gate)].status='used';if(s.logistics)activateLogisticsGate(s,r.id,aid);else {r.open=true;for(const [u,v]of [[r.from,r.to],[r.to,r.from]])if(!s.regions[u].neighbors.includes(v))s.regions[u].neighbors.push(v);}z.metrics.gates++;event(s,a,'gate-opened',{gate:r.id},true);return ok('gate-opened',{gate:r.id,days:r.days,...(s.logistics?{open:r.open,awakened:true}:{})});}
 case 'offer-contest':{const k=next(s,'contest');z.contests[k]={id:k,from:aid,to:x.target,discipline:x.discipline,stake:x.stake,status:'offered',region:a.region,site:where(s,a),offeredAt:s.day,expiry:s.day+30,result:null};return ok('contest-offered',{contest:k,target:x.target,expiry:s.day+30});}
 case 'offer-rivalry':{const k=next(s,'rivalry');z.contests[k]={id:k,from:aid,to:x.target,discipline:x.discipline,stake:'hostile',status:'offered',region:a.region,site:where(s,a),offeredAt:s.day,expiry:s.day+7,result:null};return ok('rivalry-offered',{offer:k,target:x.target,expiry:s.day+7,risk:'abstract fantasy confrontation may be fatal; recipient can withdraw'});}
 case 'respond-rivalry':{const c=z.contests[x.offer],b=local(s,a,c.from);
  if(x.stance==='withdraw'){a.energy-=5;c.status='withdrawn';c.result={withdrawn:aid,day:s.day};return ok('rivalry-withdrawn',{offer:c.id,withdrawn:aid});}
  const k=disc[c.discipline],dice=[1+W.rng(s)%6,1+W.rng(s)%6],score=[a.rank*3+rank(a,k)+dice[0],b.rank*3+rank(b,k)+dice[1]];
  // Both participants choose to engage in this abstract round; injuries are simultaneous and determined from actual ranks/skills and RNG, not narration.
  const damage=[Math.max(1,Math.min(30,5+score[1]-score[0]+b.rank*2)),Math.max(1,Math.min(30,5+score[0]-score[1]+a.rank*2))];
  a.energy-=15;b.energy-=15;a.hp=Math.max(0,a.hp-damage[0]);b.hp=Math.max(0,b.hp-damage[1]);
  if(a.hp===0)W.killActor(s,a.id,'fantasy-rivalry');if(b.hp===0)W.killActor(s,b.id,'fantasy-rivalry');
  c.status='resolved';c.result={participants:[aid,b.id],scores:score,dice,damage,hp:[a.hp,b.hp],alive:[a.alive,b.alive],winner:a.alive===b.alive?null:a.alive?aid:b.id,day:s.day,scope:'single abstract fictional round; no property or authority transfer'};z.metrics.contests++;
  event(s,a,'rivalry-resolved',{offer:c.id,participants:c.result.participants},true);return ok('rivalry-resolved',{offer:c.id,...clone(c.result)});}
 case 'accept-contest':{const c=z.contests[x.offer],b=local(s,a,c.from),k=disc[c.discipline],dice=[1+W.rng(s)%6,1+W.rng(s)%6],scores=[a.rank*3+rank(a,k)+dice[0],b.rank*3+rank(b,k)+dice[1]];
  a.energy-=10;b.energy-=10;c.status='resolved';c.result={winner:scores[0]===scores[1]?null:scores[0]>scores[1]?aid:b.id,participants:[aid,b.id],scores,dice,day:s.day,scope:'consensual abstract contest; no ownership, death or automatic authority'};z.metrics.contests++;return ok('contest-resolved',{contest:c.id,...clone(c.result)});}
 }
}
export function dayProgression(){/* scheduled action costs applied atomically on completion */}
export function tickProgression(s){const z=book(s);for(const b of Object.values(z.branches)){if(b.status==='active'&&(!inst(s,b.sect)||living(s,b.caretaker)?.faction!==b.sect))b.status='suspended';}
 for(const c of Object.values(z.charters)){const b=z.branches[c.branch];if(c.status==='active'&&(!b||b.status!=='active'||s.day>=c.reviewAt)){c.status='expired';const site=s.locality?.sites?.[c.site];if(site?.progressionCharter===c.id)delete site.progressionCharter;}}
 for(const p of Object.values(z.permits))if(p.status==='active'&&p.expiry<s.day)p.status='expired';
 for(const c of Object.values(z.contests))if(c.status==='offered'&&(c.expiry<s.day||!living(s,c.from)||!living(s,c.to)))c.status='expired';}
export function projectProgression(s,aid){const a=s.actors[aid],z=book(s);if(!a)return null;const localSite=where(s,a),present=o=>o.site===localSite&&!a.travel,known=(o,kind,key)=>o.creator===aid||s.events.some(e=>e.kind===kind&&e.actorId===aid&&e[key]===o.id);return {methods:Object.values(z.methods).filter(m=>m.owner===aid).map(v=>clone(v)),branches:Object.values(z.branches).filter(b=>present(b)||(!s.admissions?inst(s,b.sect)?.members.includes(aid):b.caretaker===aid||known(b,'branch-established','branch'))).map(b=>s.admissions&&!present(b)?{id:b.id,sect:b.sect,site:b.site,region:b.region,name:b.name,foundedAt:b.foundedAt,notice:'Registro histórico; atividade e influência atuais desconhecidas.'}:clone(b)),charters:Object.values(z.charters).filter(c=>present(c)||(!s.admissions?inst(s,c.sect)?.members.includes(aid):known(c,'charter-issued','charter'))).map(c=>s.admissions&&!present(c)?{id:c.id,branch:c.branch,sect:c.sect,site:c.site,region:c.region,issuedAt:c.issuedAt,reviewAt:c.reviewAt,scope:c.scope,notice:'Registro de emissão; vigência atual requer confirmação local.'}:clone(c)),visibleGates:Object.values(s.routes).filter(r=>!a.travel&&endpoint(s,a,r)&&r.kind==='world-gate').map(r=>({id:r.id,open:r.open})),surveys:Object.values(z.surveys).filter(v=>v.actor===aid).map(v=>clone(v)),permits:Object.values(z.permits).filter(v=>v.actor===aid).map(v=>clone(v)),contests:Object.values(z.contests).filter(c=>c.from===aid||c.to===aid).map(v=>clone(v))};}
export function validateProgression(s){try{const z=s.progression;if(z===undefined)return true;if(z.version!==1||!int(z.seq)||!['methods','branches','charters','surveys','permits','contests','metrics'].every(k=>rec(z[k]))||!Object.values(z.metrics).every(n=>int(n)))return false;
 for(const [k,m]of Object.entries(z.methods))if(k!==m.id||!s.actors[m.owner]||!s.actors[m.mentor]||!own(disc,m.discipline)||!txt(m.name)||!int(m.practiceDays)||!int(m.learnedAt,0,s.day)||m.effect!==undefined&&(!['clarity','economy'].includes(m.effect.kind)||!id(m.effect.research)||Object.keys(m.effect).length!==2))return false;
 for(const [k,b]of Object.entries(z.branches))if(k!==b.id||!s.society.institutions[b.sect]||s.locality?.sites?.[b.site]?.region!==b.region||!s.actors[b.caretaker]||!txt(b.name)||!int(b.influence,0,100)||!int(b.services)||!int(b.serviceValue)||!int(b.foundedAt,0,s.day)||b.creator!==undefined&&!s.actors[b.creator]||!['active','suspended'].includes(b.status)||b.status==='active'&&(!inst(s,b.sect)||living(s,b.caretaker)?.faction!==b.sect))return false;
 for(const [k,c]of Object.entries(z.charters)){const b=z.branches[c.branch],l=s.locality?.sites?.[c.site];if(k!==c.id||!b||b.site!==c.site||b.sect!==c.sect||b.region!==c.region||!s.actors[c.governor]||!['active','expired'].includes(c.status)||!int(c.issuedAt,0,s.day)||c.creator!==undefined&&!s.actors[c.creator]||!int(c.reviewAt,c.issuedAt+1)||c.status==='active'&&(l?.progressionCharter!==k||b.status!=='active'||s.day>=c.reviewAt))return false;}
 for(const l of Object.values(s.locality?.sites??{}))if(l.progressionCharter&&z.charters[l.progressionCharter]?.status!=='active')return false;
 for(const [k,v]of Object.entries(z.surveys)){const r=gate(s,v.gate);if(k!==permitKey(v.actor,v.gate)||!s.actors[v.actor]||!r||!int(v.day,0,s.day)||v.endpoint===v.other||![r.from,r.to].includes(v.endpoint)||![r.from,r.to].includes(v.other))return false;}
 for(const [k,p]of Object.entries(z.permits))if(k!==permitKey(p.actor,p.gate)||!s.actors[p.actor]||!s.actors[p.governor]||!gate(s,p.gate)||z.surveys[k]?.endpoint!==p.endpoint||!['active','used','expired'].includes(p.status)||!int(p.expiry))return false;
 for(const [k,c]of Object.entries(z.contests)){if(k!==c.id||!wasControlledActor(s,c.from)||!wasControlledActor(s,c.to)||c.from===c.to||!['offered','resolved','expired','withdrawn'].includes(c.status)||!own(disc,c.discipline)||!['recognition','friendly','hostile'].includes(c.stake)||!int(c.offeredAt,0,s.day)||!int(c.expiry,c.offeredAt+1)||s.locality?.sites?.[c.site]?.region!==c.region)return false;if(c.status==='resolved'&&(!rec(c.result)||c.result.participants?.length!==2||!c.result.participants.includes(c.from)||!c.result.participants.includes(c.to)||!Array.isArray(c.result.scores)||c.result.scores.length!==2||!c.result.scores.every(n=>int(n))))return false;if(c.status==='withdrawn'&&(c.stake!=='hostile'||c.result?.withdrawn!==c.to))return false;}
 return true;}catch{return false;}}
