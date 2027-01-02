import {emergencyCollector,settleEmergencyCollector} from './integral-npc-crisis-collector.mjs';
import {needsAlternateLivelihood} from './integral-npc-livelihood-resilience.mjs';
import {npcRecoveryEnabled,inRecovery,recoverEnergy,clearRecoveryIfRested,protectedFutureSpan} from './integral-npc-recovery.mjs';
import {civicMeritDecisionPeople} from './integral-civic.mjs';
import {geoDecisionPeople} from './integral-geopolitics.mjs';
import {geopoliticalDepartureBlocked} from './integral-geopolitical-logistics.mjs';
import {handleMacroSuccession,macroVacant} from './integral-clan-succession.mjs';
import {clanDecisionPeople} from './integral-clans.mjs';
import {regionalDecisionPeople} from './integral-regional.mjs';
import {addResource} from './integral-wide-ledger.mjs';
import {npcAmbitionsEnabled,npcAmbitionBusy} from './integral-npc-ambition-state.mjs';
import {tickNPCambitions,validateNPCambitions,reportNPCAmbition,projectOwnNPCAmbitions} from './integral-npc-ambitions.mjs';
import {isControlledActor} from './integral-controller-slots.mjs';
/** Integral society: identified actors are a sampled subset of aggregate cohorts.
 * No citizen is materialized twice, and no actor/treasury balance is minted on identification.
 * Actions are queued by the central scheduler; this module never advances time.
 */
import {emit,rng} from './integral-world.mjs';
import {siteFor,sameSite,ensureActorSite,siteRoutes,hubSiteId,reconcileLocality,waterAccess} from './integral-locality.mjs';
import {LIVELIHOOD_KINDS,livelihoodEnabled,validLivelihoodAction,prepareLivelihood,preflightRecovery,dayRecovery,finishLivelihood,projectLivelihood,validateLivelihood} from './integral-livelihood.mjs';
import {validSectDuty,prepareSectDuty,sectDutyOffers,preflightSectDuty,daySectDuty,finishSectDuty,dutyMentors,validateSectDuties} from './integral-sect-duty.mjs';
import {admissionTeacherBusy,admissionOccupiedPeople,initAdmissions} from './integral-admissions.mjs';
import {settleContinuityEstate,observeSocialConversation,visibleKin} from './integral-social-continuity.mjs';
import {recordProfessionalPractice,projectProfessional,validateProfessional} from './integral-professional.mjs';
export const SOCIETY_KINDS=Object.freeze(['seek','talk','work','apprentice','buy','basket','study','cultivate','breakthrough','join-sect','leave-sect','found-sect','recruit','donate','aid','petition','send','family-policy','contract','collect-contract','cancel-contract','sect-duty',...LIVELIHOOD_KINDS]);
const R=['food','water','coin','materials','essence'];
const own=(x,k)=>Object.hasOwn(x,k),rec=x=>x&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const int=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const txt=(x,max=160)=>typeof x==='string'&&x.trim().length>0&&x.length<=max&&!/[\u0000-\u001f\u007f]/u.test(x);
const schema=(x,req,opt=[])=>rec(x)&&req.every(k=>own(x,k))&&Object.keys(x).every(k=>req.includes(k)||opt.includes(k));
const bag=()=>Object.fromEntries(R.map(k=>[k,0]));
const cap=(x,a,b)=>Math.max(a,Math.min(b,x));
const fail=reason=>({ok:false,reason});
const prep=(duration,costs={},data={})=>({ok:true,duration,costs,...data});
const alive=(s,aid)=>s.actors[aid]?.alive?s.actors[aid]:null;
const local=(s,a,b)=>{const n=alive(s,b);return n&&n.id!==a.id&&!n.travel&&!a.travel&&sameSite(s,a,n)?n:null};
const age=(s,a)=>Math.floor(Math.max(0,s.day-a.bornAt)/365);
const move=(from,to,k,n)=>{if(!int(from[k],n)||!int(to[k],0,Number.MAX_SAFE_INTEGER-n))return false;from[k]-=n;to[k]+=n;return true};
const enough=(from,cost)=>Object.entries(cost).every(([k,n])=>int(from[k],n));
function spend(s,from,cost){if(!enough(from,cost))return false;for(const [k,n] of Object.entries(cost)){from[k]-=n;addResource(s,'consumed',k,n)}return true;}
function addEvent(s,kind,d){return emit(s,kind,{location:d.region,...d})}
const roll=s=>1+Math.floor(rng(s)/4294967296*6);
const scores=(s,a,b)=>s.society.relations[a+':'+b]??0;
function relation(s,a,b,n,cause='actual-cooperation'){
 for(const k of [a+':'+b,b+':'+a]){s.society.relations[k]=cap((s.society.relations[k]??0)+n,-100,100);const r=s.society.relationshipMemory[k]??=[];r.push({day:s.day,cause,delta:n});if(r.length>20)r.shift();}
}
const sect=(s,a)=>s.society.institutions[a.faction]?.kind==='sect'&&s.society.institutions[a.faction].status==='active'?s.society.institutions[a.faction]:null;
const lead=(s,a)=>{const t=sect(s,a);return t?.leader===a.id?t:null};
const institution=(s,k)=>s.society.institutions[k]?.status==='active'?s.society.institutions[k]:null;
const skills=(extra={})=>({cultivation:1,combat:1,craft:1,study:1,farming:1,negotiation:1,hauling:1,medicine:1,...extra});
const disciplines={spirit:'cultivation',body:'combat',craft:'craft'};
const roles=['worker','artisan','merchant','teacher','healer','mentor','governor','farmer','miner','family'];
const price={food:2,water:1,materials:4,essence:8};
const professions={worker:'hauling',artisan:'craft',merchant:'negotiation',farmer:'farming',miner:'craft',healer:'medicine'};
const rankReq=r=>90*3**r;
const core=(s,a,d)=>a.cultivation?.[d]??{days:0,insight:0};
function progress(a,d){a.cultivation??={};return a.cultivation[d]??={days:0,insight:0}}
function namedCount(s,site){return Object.values(s.actors).filter(a=>a.site===site&&a.alive).length}
/** Identify a living adult already represented by a local cohort; transfer initial means from local stock. */
function identify(s,region,role,key,{rank=0,name,extra={},siteId}={}){
 if(s.actors[key]?.alive)return s.actors[key];
 if(s.actors[key])key=key+'-'+s.day;if(s.actors[key])return s.actors[key].alive?s.actors[key]:null;
 const r=s.regions[region];if(!r)return null;
 const a={id:key,name:name??(role+' de '+r.name+' '+Object.keys(s.actors).length),region,alive:true,bornAt:s.day-25*365,hp:100,maxHp:100,energy:100,maxEnergy:100,rank,xp:0,skills:skills(extra),inventory:bag(),traits:{profession:role,home:region,family:[],foodMissed:0,waterMissed:0,autoProvision:true,familySupport:true,shareRations:true,identifiedFromCohort:true,countedPopulation:true,cohort:'adult'},knowledge:[],goals:['Sustentar a família','Cumprir o próprio ofício'],faction:null,travel:null};
 ensureActorSite(s,a,siteId);const site=siteFor(s,a);if(!site||site.cohorts?.adult<=namedCount(s,a.site)||site.population<=namedCount(s,a.site))return null;
 for(const k of R){const n=Math.min(site.stock[k],k==='coin'?8:k==='food'||k==='water'?5:1);move(site.stock,a.inventory,k,n);}
 s.actors[key]=a;return a;
}
function makeInstitution(s,{id:key,name,kind,polity,region,leader,members,discipline=null}){
 const t={id:key,name,kind,polity,region,site:s.actors[leader].site,leader,members:[...members],treasury:bag(),discipline,siteInfluence:{[s.actors[leader].site]:kind==='polity'?70:30},influence:{[region]:kind==='polity'?70:30},allies:[],status:'active',foundedAt:s.day,lastMaintenance:s.day,decisions:0};
 s.society.institutions[key]=t;if(s.admissions&&kind==='sect')initAdmissions(s);return t;
}
function contact(s,a,b){s.society.contacts[a.id]??={};s.society.contacts[a.id][b.id]={name:b.name,region:b.region,site:b.site,seenAt:s.day};}
export function initSociety(s){
 if(s.society?.initialized===true)return s;
 s.society={initialized:true,institutions:{},households:{},messages:{},cargo:{},workContracts:{},purchases:{},contracts:{},relationshipMemory:{},contacts:{},relations:{},estates:{},sequence:0,lastTick:s.day,metrics:{named:0,inheritances:0,succession:0,decisions:0,messagesDelivered:0,messagesHeld:0,npcWorkDays:0,contractsCompleted:0}};
 // Register real protagonist households supplied by the world.
 for(const a of Object.values(s.actors)){if(a.traits?.family?.length){const key=[a.id,...a.traits.family].sort().join('|');s.society.households[key]??={members:[a.id,...a.traits.family],region:a.region};for(const kid of a.traits.family){const b=s.actors[kid];if(b){contact(s,a,b);s.society.relations[a.id+':'+b.id]=20;}}}}
 for(const p of Object.values(s.polities)){
  const places=Object.values(s.regions).filter(r=>r.polity===p.id);
  const home=places.find(r=>r.id===p.capital)||places[0];if(!home)continue;
  const g=identify(s,home.id,'governor','gov-'+p.id,{name:'Regente de '+p.name,extra:{negotiation:4,study:3}});
  const h=identify(s,home.id,'teacher','heir-'+p.id,{name:'Conselheiro de '+p.name,extra:{negotiation:3,study:3}});
  if(g&&h){g.traits.family=[h.id];h.traits.family=[g.id];h.bornAt=s.day-18*365;s.society.households['house-'+p.id]={region:home.id,members:[g.id,h.id]};
   const t=makeInstitution(s,{id:'government-'+p.id,name:'Conselho de '+p.name,kind:'polity',polity:p.id,region:home.id,leader:g.id,members:[g.id,h.id]});
   const stock=siteFor(s,g).stock;for(const k of R){const n=Math.min(stock[k],k==='coin'?500:200);move(stock,t.treasury,k,n)}}
  const seat=places.find(r=>r.type==='sect')||places.at(-1),m=identify(s,seat.id,'mentor','master-'+p.id,{name:'Mestre de '+seat.name,rank:2,extra:{cultivation:4,study:3,combat:3}});
  const d=identify(s,seat.id,'teacher','disciple-'+p.id,{name:'Discípulo de '+seat.name,rank:1,extra:{cultivation:2,study:2}});
  if(m&&d){m.goals=['Ensinar discípulos','Preservar a linhagem'];d.mentor=m.id;
   const t=makeInstitution(s,{id:'sect-'+p.id,name:'Seita de '+seat.name,kind:'sect',polity:p.id,region:seat.id,leader:m.id,members:[m.id,d.id],discipline:'spirit'});m.faction=t.id;d.faction=t.id;
   const stock=siteFor(s,m).stock;for(const k of R){const n=Math.min(stock[k],k==='coin'?60:30);move(stock,t.treasury,k,n)}}
 }
 s.society.metrics.named=Object.keys(s.actors).length;return s;
}
function routePath(s,from,to){
 if(from===to)return {path:[],days:0};if(!s.regions[from]||!s.regions[to])return null;
 const dist=new Map([[from,0]]),prior=new Map(),todo=[[from,0]],adj=new Map();
 for(const r of Object.values(s.routes)){if(!r.open||s.logistics&&r.kind==='world-gate')continue;for(const [a,b] of [[r.from,r.to],[r.to,r.from]]){if(!adj.has(a))adj.set(a,[]);adj.get(a).push({to:b,route:r.id,days:r.days});}}
 while(todo.length){todo.sort((a,b)=>a[1]-b[1]||a[0].localeCompare(b[0]));const [cur,d]=todo.shift();if(d!==dist.get(cur))continue;if(cur===to){const path=[];let n=to;while(n!==from){const v=prior.get(n);path.unshift({route:v.route,from:v.from,to:n,days:v.days});n=v.from;}return {path,days:d};}
  for(const e of adj.get(cur)??[]){const nd=d+e.days;if(nd<(dist.get(e.to)??Infinity)){dist.set(e.to,nd);prior.set(e.to,{...e,from:cur});todo.push([e.to,nd])}}
 }return null;
}
// A courier travels actual local paths to a regional hub, then open macro roads.
function localMailPath(s,from,to){
 if(from===to)return {path:[],days:0};
 const todo=[[from,0]],dist=new Map([[from,0]]),prev=new Map();let visited=0;
 while(todo.length&&visited++<4096){todo.sort((a,b)=>a[1]-b[1]||a[0].localeCompare(b[0]));const [u,d]=todo.shift();if(d!==dist.get(u))continue;
  if(u===to){const path=[];let cur=to;while(cur!==from){const e=prev.get(cur);path.unshift(e);cur=e.from;}return {path,days:d};}
  for(const route of siteRoutes(s,u)){const v=route.toSite,days=route.days;if(route.macroRouteId||!v||!int(days,1)||route.open===false)continue;const nd=d+days;if(nd<(dist.get(v)??Infinity)){dist.set(v,nd);prev.set(v,{kind:'site',route:route.id,from:u,to:v,days});todo.push([v,nd]);}}
 }return null;
}
function mailPath(s,a,known){
 if(!known?.site)return null;
 if(a.region===known.region)return localMailPath(s,a.site,known.site);
 const h1=hubSiteId(a.region),h2=hubSiteId(known.region),start=localMailPath(s,a.site,h1),macro=routePath(s,a.region,known.region),end=localMailPath(s,h2,known.site);
 if(!start||!macro||!end)return null;
 return {path:[...start.path,...macro.path.map(e=>({...e,kind:'macro',from:hubSiteId(e.from),to:hubSiteId(e.to)})),...end.path],days:start.days+macro.days+end.days};
}
function willingness(s,a,b,min=0){return b?.alive&&b.energy>=10&&b.traits?.hostile!==true&&scores(s,b.id,a.id)>=min;}
function stationed(s,a){return a?.alive&&!a.travel&&siteFor(s,a)}
function knownRoles(s,a,role){return Object.values(s.actors).filter(b=>b.id!==a.id&&b.alive&&!b.travel&&sameSite(s,a,b)&&(role==='family'?a.traits?.family?.includes(b.id):b.traits?.profession===role||role==='worker'&&['worker','farmer','artisan','miner'].includes(b.traits?.profession)))}
function skillLevel(a,k){return int(a.skills[k],0,10)?a.skills[k]:0}
const professionMap={worker:'gatherer',miner:'gatherer'};
function jobFor(r,profession){return r.jobs?.find(j=>j.profession===(professionMap[profession]??profession));}
function offerFor(s,a,profession){
 const r=siteFor(s,a);if(!r||r.welcome?.[a.id]===false)return null;const j=jobFor(r,profession);if(!j)return null;
 const coin=j.coinWage,food=1,water=1;
 if(!int(coin)||r.capacity[j.outputResource]-r.stock[j.outputResource]+(j.input?.resource===j.outputResource?j.input.amount:0)<1||r.stock.food<food||r.stock.water<water+(j.input?.resource==='water'?j.input.amount:0)||r.stock.coin<coin||j.input&&r.stock[j.input.resource]<j.input.amount+(j.input.resource==='food'?food:0))return null;
 return {id:j.id,profession:j.profession,skill:j.skill,outputResource:j.outputResource,baseOutput:j.baseOutput,input:j.input?structuredClone(j.input):null,coinWage:coin,daily:{food,water,coin},employer:r.id};
}
function apprenticeship(s,a,m,mentorSupport=livelihoodEnabled(s)){
 if(!m||!m.alive||m.travel||!sameSite(s,a,m)||isControlledActor(s,m.id)||m.energy<10||npcAmbitionBusy(s,m.id)||enterpriseWorkers(s).has(m.id)||s.admissions&&Object.values(s.society.contracts??{}).some(c=>c.worker===m.id&&c.status==='active'))return null;
 const j=offerFor(s,a,m.traits?.profession);
 if(!j||skillLevel(m,j.skill)<=skillLevel(a,j.skill)||!(a.traits?.family?.includes(m.id)||scores(s,m.id,a.id)>=5))return null;
 const md=mentorSupport?{food:1,water:1,coin:Math.floor(j.daily.coin/2)}:null;
 if(md){const site=siteFor(s,a);for(const k of ['food','water','coin']){const wages=j.daily[k]+md[k],input=j.input?.resource===k?j.input.amount:0;if(site.stock[k]<wages+input||!int(m.inventory[k],0,Number.MAX_SAFE_INTEGER-md[k]))return null;}}
 return {mentor:m.id,name:m.name,offer:j,skill:j.skill,neededDays:14*(skillLevel(a,j.skill)+1),progress:a.apprenticeship?.[j.skill]??0,...(md?{mentorDaily:md,mentorTerms:'Rações e metade arredondada para baixo do salário do aluno, pagos pelo empregador local apenas durante ensino efetivo.'}:{})};
}
export function localOpportunities(s,aid){
 const a=alive(s,aid);if(!stationed(s,a))return {jobs:[],apprenticeships:[],market:null};
 const r=siteFor(s,a);return {site:r.id,jobs:(r.jobs??[]).map(j=>offerFor(s,a,j.profession)).filter(Boolean),apprenticeships:Object.values(s.actors).map(m=>apprenticeship(s,a,m)).filter(Boolean),market:{prices:{...r.trade.buy},available:Object.fromEntries(R.filter(k=>k!=='coin').map(k=>[k,r.stock[k]])),purchaseDuration:1,timing:'before daily needs',basket:true,dailyFoodWaterCost:r.trade.buy.food+r.trade.buy.water},waterAccess:{...r.access?.water},contractWorkers:Object.values(s.actors).filter(n=>n.id!==a.id&&!isControlledActor(s,n.id)&&n.alive&&!n.travel&&sameSite(s,a,n)&&s.society.contacts[a.id]?.[n.id]&&n.energy>=10).map(n=>({id:n.id,name:n.name,profession:n.traits.profession,qualifiedJobs:(r.jobs??[]).filter(j=>skillLevel(n,j.skill)>=2).map(j=>j.profession)}))};
}
function quotePurchase(s,a,x){
 const r=siteFor(s,a),goods=x.kind==='buy'?{[x.resource]:x.amount}:Object.fromEntries(['food','water','materials','essence'].filter(k=>(x[k]??0)>0).map(k=>[k,x[k]]));
 if(age(s,a)<6||r.welcome?.[a.id]===false||!Object.keys(goods).length)return fail('Compra exige idade e bens');
 let cost=0;
 for(const [k,n] of Object.entries(goods)){
  const unit=r.trade.buy[k];if(!int(unit,1)||!int(n,1,1000)||!int(r.stock[k],n)||!int(a.inventory[k],0,Number.MAX_SAFE_INTEGER-n))return fail('Compra exige estoque e capacidade reais');
  cost+=unit*n;if(!int(cost))return fail('Preço inválido');
 }
 if(!int(a.inventory.coin,cost)||!int(r.stock.coin,0,r.capacity.coin-cost))return fail('Moedas ou capacidade do mercado insuficientes');
 return prep(1,{coin:cost},{region:a.region,site:r.id,goods,timing:'before daily needs',uncoveredNeeds:['food','water'].filter(k=>a.inventory[k]+(goods[k]??0)<1),note:'Basket pays only explicitly listed goods; enable paid provisioning if desired'});
}
function validStake(s,a,x){
 const r=siteFor(s,a);
 switch(x.kind){
 case 'seek':return age(s,a)>=6?prep(1):fail('Infância inicial depende de tutores');
 case 'talk':{const n=local(s,a,x.target);return age(s,a)>=3&&n&&willingness(s,a,n,-10)?prep(1):fail('Interlocutor ausente ou indisposto')}
 case 'work':{
  if(age(s,a)<12||a.energy<10)return fail('Trabalho exige idade e energia');
  const offer=offerFor(s,a,x.profession);return offer?prep(x.days,{}, {offer,skill:offer.skill,daily:offer.daily}):fail('Não existe esta oferta local com pagamento e insumos reais');
 }
 case 'apprentice':{const m=local(s,a,x.mentor),aoffer=apprenticeship(s,a,m);return age(s,a)>=10&&a.energy>=10&&aoffer?prep(x.days,{}, {offer:aoffer.offer,mentor:m.id,skill:aoffer.skill,daily:aoffer.offer.daily,...(aoffer.mentorDaily?{mentorDaily:aoffer.mentorDaily}:{})}):fail('Aprendizagem exige mestre local qualificado e consentimento');}
 case 'buy':case 'basket':return quotePurchase(s,a,x);
 case 'study':{
  if(age(s,a)<6)return fail('Idade insuficiente');
  const lv=skillLevel(a,x.skill);if(lv>=9)return fail('Limite desta formação');
  if(x.mentor){const m=local(s,a,x.mentor);if(!m||isControlledActor(s,m.id)||!willingness(s,a,m)||skillLevel(m,x.skill)<=lv||a.inventory.coin<1)return fail('Mentor ausente, não qualificado ou sem pagamento');return prep(7*(lv+1),{coin:1},{mentor:m.id})}
  return own(a.skills,x.skill)&&lv<2&&a.inventory.materials>=1?prep(14*(lv+1),{materials:1}):fail('Estudo independente exige material e conhecimento inicial');
 }
 case 'cultivate':{
  const n=rankReq(a.rank)-core(s,a,x.discipline).days,cost=Math.ceil(x.days/30)*(a.rank+1);
  return age(s,a)>=12&&a.rank<8&&skillLevel(a,disciplines[x.discipline])>=1&&a.energy>=10&&x.days<=n&&a.inventory.essence>=cost?prep(x.days,{essence:cost}):fail('Prática exige disciplina, estágio e essência reais');
 }
 case 'breakthrough':{
  const c=core(s,a,x.discipline),need=rankReq(a.rank),cost=2*(a.rank+1);
  return a.rank<8&&c.days>=need&&c.insight>=1&&a.energy>=20&&skillLevel(a,disciplines[x.discipline])>=a.rank+1&&a.inventory.essence>=cost?prep(Math.max(3,Math.ceil(need/30)),{essence:cost}):fail('Estudo, prática e recursos insuficientes');
 }
 case 'join-sect':{
  const t=institution(s,x.sect),m=t&&local(s,a,t.leader);
  return !a.faction&&t?.kind==='sect'&&m&&!isControlledActor(s,m.id)&&t.site===a.site&&willingness(s,a,m,-5)&&a.inventory.materials>=1&&t.members.length<50?prep(3,{materials:1}):fail('Admissão não disponível');
 }
 case 'leave-sect':return sect(s,a)&&sect(s,a).leader!==a.id?prep(1):fail('Líder precisa de sucessão; ou personagem independente');
 case 'found-sect':{
  const c={materials:8,coin:12,food:4,water:4,essence:2};
  return age(s,a)>=18&&a.rank>=2&&!a.faction&&enough(a.inventory,c)&&!Object.values(s.society.institutions).some(t=>t.site===a.site&&t.name.toLowerCase()===x.name.trim().toLowerCase()&&t.status==='active')?prep(30,c):fail('Fundação requer experiência, recursos, idade e autonomia');
 }
 case 'recruit':{
  const t=lead(s,a),n=local(s,a,x.target);return t&&a.site===t.site&&n&&!isControlledActor(s,n.id)&&!n.faction&&willingness(s,a,n,8)&&t.members.length<Math.min(100,4+t.treasury.materials)&&t.treasury.food>=2&&t.treasury.water>=2?prep(7):fail('Recrutamento depende de confiança, vagas e subsistência');
 }
 case 'donate':{const t=sect(s,a);return t&&a.site===t.site&&int(a.inventory[x.resource],x.amount)&&int(t.treasury[x.resource],0,Number.MAX_SAFE_INTEGER-x.amount)?prep(1,{[x.resource]:x.amount}):fail('Doação indisponível')}
 case 'aid':{const t=lead(s,a),n=local(s,a,x.target);if(!t||a.site!==t.site||!int(t.treasury[x.resource],x.amount))return fail('Tesouraria está na sede da seita');
  if(x.target===a.site)return ['food','water','materials'].includes(x.resource)&&int(r.stock[x.resource],0,r.capacity[x.resource]-x.amount)?prep(1):fail('Auxílio público exige insumos e espaço reais');
  return n&&n.faction===t.id&&int(n.inventory[x.resource],0,Number.MAX_SAFE_INTEGER-x.amount)?prep(1):fail('Auxílio exige membro presente e tesouraria') }
 case 'petition':{const t=lead(s,a),g=institution(s,'government-'+s.regions[a.region].polity),n=g&&local(s,a,g.leader);return t&&a.site===t.site&&x.region===a.site&&n&&scores(s,n.id,a.id)>=25&&t.members.filter(k=>alive(s,k)?.site===a.site).length>=2&&(t.siteInfluence[a.site]??0)>=40&&t.treasury.materials>=5&&!r.sectController?prep(30):fail('Jurisdição local exige autoridade presente, influência do sítio e manutenção')}
 case 'family-policy':return prep(1);
 case 'contract':{
  const n=local(s,a,x.target),j=offerFor(s,a,x.profession);
  if(!n||isControlledActor(s,n.id)||!s.society.contacts[a.id]?.[n.id]||!j||skillLevel(n,j.skill)<2||!willingness(s,a,n,-5)||x.coinPerDay<Math.max(1,j.coinWage)||(Object.values(s.society.contracts).some(c=>c.worker===n.id&&c.status==='active')||enterpriseWorkers(s).has(n.id)))return fail('Contrato exige trabalhador conhecido, presente, qualificado, livre e remuneração justa');
  const costs={coin:x.coinPerDay*x.days};if(j.input)costs[j.input.resource]=(costs[j.input.resource]??0)+j.input.amount*x.days;
  return enough(a.inventory,costs)?prep(1,costs,{site:a.site,worker:n.id,job:j}):fail('Reserva material do contrato insuficiente');
 }
 case 'collect-contract':case 'cancel-contract':{
  const c=s.society.contracts[x.contract];if(!c||c.owner!==a.id||c.site!==a.site)return fail('Contrato ou custódia não acessível neste sítio');
  if(x.kind==='cancel-contract')return c.status==='active'?prep(1):fail('Contrato já encerrado');
  return c.status!=='active'&&c.status!=='collected'&&R.every(k=>int(a.inventory[k],0,Number.MAX_SAFE_INTEGER-c.escrow[k]-c.output[k]))?prep(1):fail('Contrato ativo ou capacidade insuficiente');
 }
 case 'send':{
  const known=s.society.contacts[a.id]?.[x.target],dest=known?.region,route=dest&&mailPath(s,a,known);
  return known&&route&&a.inventory.coin>=1?prep(1,{coin:1},{destination:dest,destinationSite:known.site,route}):fail('Destinatário conhecido, rota aberta e pagamento necessários');
 }
 default:return fail('Unsupported');
 }
}
const specs={seek:[['kind','role'],[]],talk:[['kind','target','topic'],[]],work:[['kind','profession','days'],[]],apprentice:[['kind','mentor','days'],[]],buy:[['kind','resource','amount'],[]],basket:[['kind','food','water'],['materials','essence']],study:[['kind','skill'],['mentor']],cultivate:[['kind','discipline','days'],[]],breakthrough:[['kind','discipline'],[]],'join-sect':[['kind','sect'],[]],'leave-sect':[['kind'],[]],'found-sect':[['kind','name','discipline'],[]],recruit:[['kind','target'],[]],donate:[['kind','resource','amount'],[]],aid:[['kind','target','resource','amount'],[]],petition:[['kind','region'],[]],send:[['kind','target','text'],[]],'family-policy':[['kind','share','receive'],[]],contract:[['kind','target','profession','days','coinPerDay'],[]],'collect-contract':[['kind','contract'],[]],'cancel-contract':[['kind','contract'],[]]};
export function validSocietyAction(x){
 if(LIVELIHOOD_KINDS.includes(x?.kind))return validLivelihoodAction(x);
 if(x?.kind==='sect-duty')return validSectDuty(x);
 if(!rec(x)||!own(specs,x.kind)||!schema(x,...specs[x.kind]))return false;
 if(x.kind==='family-policy')return typeof x.share==='boolean'&&typeof x.receive==='boolean';
 if(x.kind==='contract'&&(!int(x.days,1,90)||!int(x.coinPerDay,1,100)))return false;
 if(x.kind==='basket')return ['food','water','materials','essence'].every(k=>!own(x,k)||int(x[k],0,1000))&&['food','water','materials','essence'].some(k=>(x[k]??0)>0);
 for(const k of ['target','skill','mentor','sect','region','contract'])if(own(x,k)&&!id(x[k]))return false;
 return !(own(x,'role')&&!roles.includes(x.role)||own(x,'profession')&&!['worker','miner','artisan','farmer','collector','gatherer','cultivator'].includes(x.profession)||own(x,'days')&&!int(x.days,1,['work','apprentice'].includes(x.kind)?90:3650)||own(x,'discipline')&&!own(disciplines,x.discipline)||own(x,'resource')&&!R.includes(x.resource)||own(x,'amount')&&!int(x.amount,1,x.kind==='buy'?1000:1000000)||x.kind==='buy'&&!own(price,x.resource)||own(x,'name')&&!txt(x.name,80)||own(x,'topic')&&!txt(x.topic)||own(x,'text')&&!txt(x.text,500));
}
export function prepareSociety(s,aid,x){const a=alive(s,aid);if(!stationed(s,a)||!validSocietyAction(x))return fail('Ação inválida ou personagem indisponível');if(LIVELIHOOD_KINDS.includes(x.kind))return prepareLivelihood(s,aid,x);return x.kind==='sect-duty'?prepareSectDuty(s,aid,x,offerFor):validStake(s,a,x)}
const visibleDutyOffers=(s,aid)=>sectDutyOffers(s,aid,offerFor).map(o=>s.admissions&&!o.member?{...o,admission:null,canApply:false,requirements:{reason:'Consulte a instituição; admissão exige candidatura e consentimento.'}}:o);
function done(s,a,type,detail={}){addEvent(s,type,{actor:a.id,region:a.region,site:a.site,...detail,...(type==='message-dispatched'?{public:false,audience:[a.id]}:{})});return {ok:true,result:{type,actor:a.id,...detail}}}
function interrupt(s,a,x,reason){return done(s,a,'society-interrupted',{action:x.kind,reason})}
export function completeSociety(s,aid,x,context){
 if(x?.kind==='sect-duty'){if(!int(context?.startDay)||!int(context?.duration,1)||s.day<context.startDay+context.duration)return fail('Dever não completou o tempo');return finishSectDuty(s,{actor:aid,action:x,prepared:context,startDay:context.startDay,duration:context.duration,requestId:context.requestId});}
 const a=alive(s,aid);if(!a||!int(context?.startDay)||!int(context?.duration,1)||s.day<context.startDay+context.duration)return fail('Trabalho não completou tempo');
 if(['buy','basket'].includes(x.kind)){
  const receipt=s.society.purchases?.[JSON.stringify(context.requestId)];
  if(!receipt||receipt.actor!==aid||receipt.startDay!==context.startDay||receipt.site!==a.site)return interrupt(s,a,x,'Compra não realizada');
  if(!receipt.success)return interrupt(s,a,x,receipt.reason??'Mercado indisponível');
  return done(s,a,x.kind==='buy'?'bought':'basket-bought',{...receipt.goods,goods:structuredClone(receipt.goods),...(x.kind==='buy'?{resource:x.resource,amount:x.amount}:{}),coin:receipt.coin,timing:'before daily needs',day:receipt.day,householdTransfers:householdTransfers(s,aid,receipt.day,receipt.day)});
 }
 if(['work','apprentice'].includes(x.kind)){
  const c=s.society.workContracts?.[JSON.stringify(context.requestId)];
  if(!c||c.actor!==aid||c.startDay!==context.startDay||c.duration!==context.duration)return interrupt(s,a,x,'Contrato sem dias realizados');
  c.closed=true;
  return done(s,a,c.paidDays===c.duration?(x.kind==='apprentice'?'apprenticed':'worked'):'work-partial',{profession:c.profession,days:c.paidDays,plannedDays:c.duration,wage:c.coins,rations:{food:c.food,water:c.water},production:c.output,skill:c.skill,skillsLearned:c.learned,mentor:c.mentor??null,...(c.mentorSupport?{mentorSupport:structuredClone(c.mentorSupport)}:{})});
 }
 const p=prepareSociety(s,aid,x);if(!p.ok||p.duration!==context.duration)return interrupt(s,a,x,p.reason??'Condições mudaram');
 const r=siteFor(s,a);
 switch(x.kind){
 case 'seek':{
  let found=knownRoles(s,a,x.role);
  if(!found.length&&!['mentor','governor','family'].includes(x.role)&&namedCount(s,a.site)<8){const key='resident-'+a.site+'-'+x.role;const b=identify(s,a.region,x.role,key,{siteId:a.site,extra:{[professions[x.role]??'study']:2}});if(b)found=[b];}
  for(const b of found)contact(s,a,b);return done(s,a,'sought',{role:x.role,matches:found.map(b=>({id:b.id,name:b.name,profession:b.traits.profession,rank:b.rank}))});
 }
 case 'talk':{const b=local(s,a,x.target);contact(s,a,b);contact(s,b,a);if(s.admissions)observeSocialConversation(s,a,b,x.topic);if(npcAmbitionsEnabled(s)&&!isControlledActor(s,aid)&&context.requestId?.startsWith(s.society.npcAmbitions.prefix))return done(s,a,'talked',{target:b.id,topic:x.topic.trim(),public:false,audience:[a.id,b.id],scope:'Actual local NPC conversation'});const training=apprenticeship(s,a,b),offer=offerFor(s,a,b.traits?.profession);
  return done(s,a,'talked',{target:b.id,topic:x.topic.trim(),observedGoals:!isControlledActor(s,b.id)&&scores(s,a.id,b.id)>=5?(reportNPCAmbition(s,b.id)?[reportNPCAmbition(s,b.id)]:(b.goals??[]).slice(0,1)):[],profession:b.traits.profession,advice:{localJob:offer,apprenticeship:training,sectOpportunities:visibleDutyOffers(s,a.id).filter(o=>o.mentor===b.id),market:localOpportunities(s,a.id).market?.prices,waterAccess:localOpportunities(s,a.id).waterAccess},scope:'Actual available local opportunities, not invented advice or hidden truths'});}

 case 'study':{
  if(p.mentor){const b=local(s,a,p.mentor);if(!move(a.inventory,b.inventory,'coin',1))return interrupt(s,a,x,'Pagamento indisponível');relation(s,a.id,b.id,2);}
  else if(!spend(s,a.inventory,p.costs))return interrupt(s,a,x,'Material indisponível');
  a.skills[x.skill]=skillLevel(a,x.skill)+1;for(const d of Object.keys(disciplines))if(disciplines[d]===x.skill)progress(a,d).insight++;
  return done(s,a,'studied',{skill:x.skill,level:a.skills[x.skill],mentor:p.mentor??null});
 }
 case 'cultivate':{
  if(!spend(s,a.inventory,p.costs))return interrupt(s,a,x,'Essência indisponível');
  const c=progress(a,x.discipline);c.days+=p.duration;a.energy=Math.max(0,a.energy-Math.ceil(p.duration/30));
  return done(s,a,'cultivated',{discipline:x.discipline,days:c.days,required:rankReq(a.rank)});
 }
 case 'breakthrough':{
  if(!spend(s,a.inventory,p.costs))return interrupt(s,a,x,'Essência indisponível');
  const c=progress(a,x.discipline),total=roll(s)+roll(s)+Math.min(5,skillLevel(a,disciplines[x.discipline]))+Math.min(c.insight,2),old=a.rank,threshold=7+Math.floor(old/2);
  c.insight--;a.energy=Math.max(0,a.energy-20);
  if(total>=threshold){a.rank++;c.days=0;a.maxHp+=8;a.hp=Math.min(a.maxHp,a.hp+8);a.maxEnergy+=4;a.energy=Math.min(a.maxEnergy,a.energy+4);}
  else{c.days=Math.floor(c.days*.75);a.hp=Math.max(1,a.hp-8)}
  return done(s,a,'breakthrough',{from:old,to:a.rank,total,threshold,success:a.rank>old});
 }
 case 'join-sect':{const t=institution(s,x.sect);if(!move(a.inventory,t.treasury,'materials',1))return interrupt(s,a,x,'Admissão sem material');a.faction=t.id;t.members.push(a.id);return done(s,a,'joined',{sect:t.id})}
 case 'leave-sect':{const t=sect(s,a);t.members=t.members.filter(k=>k!==a.id);a.faction=null;return done(s,a,'left',{sect:t.id})}
 case 'found-sect':{
  const key='sect-new-'+(++s.society.sequence),t=makeInstitution(s,{id:key,name:x.name.trim(),kind:'sect',polity:s.regions[a.region].polity,region:a.region,leader:a.id,members:[a.id],discipline:x.discipline});
  for(const [k,n] of Object.entries(p.costs))if(!move(a.inventory,t.treasury,k,n))throw Error('Foundation custody invariant');
  a.faction=key;return done(s,a,'founded',{sect:key});
 }
 case 'recruit':{const t=lead(s,a),b=local(s,a,x.target);move(t.treasury,b.inventory,'food',2);move(t.treasury,b.inventory,'water',2);b.faction=t.id;t.members.push(b.id);return done(s,a,'recruited',{sect:t.id,target:b.id})}
 case 'donate':{const t=sect(s,a);if(!move(a.inventory,t.treasury,x.resource,x.amount))return interrupt(s,a,x,'Saldo mudou');return done(s,a,'donated',{sect:t.id,resource:x.resource,amount:x.amount})}
 case 'aid':{const t=lead(s,a);
  if(x.target===a.site){if(!move(t.treasury,r.stock,x.resource,x.amount))return interrupt(s,a,x,'Capacidade mudou');const gain=Math.min(10,Math.floor(x.amount/Math.max(1,Math.ceil(r.population/1000))));t.siteInfluence[r.id]=cap((t.siteInfluence[r.id]??0)+gain,0,100);return done(s,a,'public-aid',{site:r.id,resource:x.resource,amount:x.amount,influenceGain:gain});}
  const b=local(s,a,x.target);if(!move(t.treasury,b.inventory,x.resource,x.amount))return interrupt(s,a,x,'Saldo mudou');relation(s,a.id,b.id,2);return done(s,a,'aided',{target:b.id,resource:x.resource,amount:x.amount})}
 case 'petition':{const t=lead(s,a);if(!spend(s,t.treasury,{materials:5}))return interrupt(s,a,x,'Manutenção indisponível');r.sectController=t.id;return done(s,a,'jurisdiction',{sect:t.id,site:r.id,scope:'Delegated local administration, not automatic conquest'})}
 case 'family-policy':return done(s,a,'family-policy',{share:a.traits.shareRations===true,receive:a.traits.familySupport===true});
 case 'contract':{
  const cId='contract-'+(++s.society.sequence),escrow=bag(),output=bag();
  for(const [k,n]of Object.entries(p.costs))if(!move(a.inventory,escrow,k,n))throw Error('Contract escrow invariant');
  const c={id:cId,owner:a.id,worker:x.target,region:a.region,site:a.site,job:structuredClone(p.job),days:x.days,coinPerDay:x.coinPerDay,worked:0,escrow,output,status:'active',startDay:s.day,lastDay:s.day};
  s.society.contracts[cId]=c;return done(s,a,'contract-signed',{contract:cId,worker:c.worker,site:c.site,days:c.days,costs:p.costs});
 }
 case 'cancel-contract':{const c=s.society.contracts[x.contract];c.status='cancelled';return done(s,a,'contract-cancelled',{contract:c.id,worked:c.worked});}
 case 'collect-contract':{
  const c=s.society.contracts[x.contract],goods=bag();for(const k of R){goods[k]=c.escrow[k]+c.output[k];if(c.escrow[k]&&!move(c.escrow,a.inventory,k,c.escrow[k]))throw Error('Escrow collection invariant');if(c.output[k]&&!move(c.output,a.inventory,k,c.output[k]))throw Error('Output collection invariant');}
  c.status='collected';return done(s,a,'contract-collected',{contract:c.id,goods});
 }
 case 'send':{
  if(!move(a.inventory,r.stock,'coin',1))return interrupt(s,a,x,'Pagamento indisponível');
  const key='message-'+(++s.society.sequence);s.society.messages[key]={id:key,from:a.id,to:x.target,text:x.text.trim(),origin:a.region,destination:p.destination,originSite:a.site,destinationSite:p.destinationSite,path:p.route.path,index:0,location:a.site,departed:s.day,nextDay:s.day+(p.route.path[0]?.days??1),status:'traveling',deliveredAt:null};
  // Do not record payload in world events.
  return done(s,a,'message-dispatched',{message:key,destination:p.destination,estimatedDays:Math.max(1,p.route.days)});
 }
 }
 return fail('Unsupported completion');
}
function succession(s,t,protectedNPCs=[]){
 if(handleMacroSuccession(s,t,protectedNPCs))return;
 const old=t.leader;if(alive(s,old))return;
 if(s.actors[old]?.faction===t.id){s.actors[old].formerFaction=t.id;s.actors[old].faction=null;}
 t.members=t.members.filter(k=>alive(s,k));const candidates=t.members.map(k=>s.actors[k]).sort((a,b)=>b.rank-a.rank||skillLevel(b,'negotiation')-skillLevel(a,'negotiation')||a.id.localeCompare(b.id));
 let n=candidates[0];if(!n&&t.kind==='polity')n=identify(s,t.region,'governor','successor-'+t.id+'-'+s.day,{extra:{negotiation:3}});
 if(n){if(!t.members.includes(n.id))t.members.push(n.id);t.leader=n.id;if(t.kind==='sect')n.faction=t.id;s.society.metrics.succession++;addEvent(s,'succession',{region:t.region,institution:t.id,former:old,successor:n.id})}
 else {t.status='dissolved';for(const r of Object.values(s.locality.sites))if(r.sectController===t.id)r.sectController=null;addEvent(s,'institution-dissolved',{region:t.region,institution:t.id})}
}
function estates(s){
 for(const a of Object.values(s.actors)){
  if(a.alive)continue;const e=s.society.estates[a.id]??={actor:a.id,region:a.region,site:a.site,settled:false};
  if(e.settled)continue;if(s.admissions&&settleContinuityEstate(s,a,e))continue;
  const kin=(a.traits?.family??[]).map(k=>alive(s,k)).filter(b=>b&&b.site===e.site&&!b.travel).sort((a,b)=>a.id.localeCompare(b.id));
  if(kin.length){let moved=0;for(const k of R){const n=a.inventory[k];if(n&&move(a.inventory,kin[0].inventory,k,n))moved+=n;}if(R.every(k=>a.inventory[k]===0)){e.settled=true;e.heir=kin[0].id;s.society.metrics.inheritances++;addEvent(s,'inheritance',{region:e.region,heir:e.heir,former:a.id,amount:moved});}}
 }
}
function processMail(s,m){
 if(m.status==='delivered')return;
 if(m.index<m.path.length&&s.day>=m.nextDay){
  const edge=m.path[m.index],r=edge.kind==='macro'?s.routes[edge.route]:siteRoutes(s,edge.from).find(v=>v.toSite===edge.to&&v.id===edge.route);
  if(!r||r.open===false){m.status='held';m.nextDay=s.day+1;s.society.metrics.messagesHeld++;return;}
  m.location=edge.to;m.index++;m.status='traveling';m.nextDay=s.day+(m.path[m.index]?.days??0);
 }
 if(m.index===m.path.length&&s.day>=m.nextDay){const b=alive(s,m.to);if(b&&!b.travel&&b.site===m.location){m.status='delivered';m.deliveredAt=s.day;s.society.metrics.messagesDelivered++;}else{m.status='held';m.nextDay=s.day+1;}}
}
const roadIndexes=new WeakMap();
// Authored topology is immutable in this lab. Keep references, NOT route-open values.
function directRoad(s,a,b){let idx=roadIndexes.get(s);if(!idx){idx=new Map();for(const r of Object.values(s.routes))if(r.kind==='road'){for(const k of [r.from+'>'+r.to,r.to+'>'+r.from]){if(!idx.has(k))idx.set(k,[]);idx.get(k).push(r);}}roadIndexes.set(s,idx);}return idx.get(a+'>'+b)?.find(r=>r.open)}
const cargoKey=(institution,from,to,resource)=>institution+'|'+from+'|'+to+'|'+resource;
function dispatchCustody(s,t,from,to,resource,amount,direction,pendingCustody){
 const route=directRoad(s,from,to),key=cargoKey(t.id,from,to,resource);if(!route||geopoliticalDepartureBlocked(s,{route,fromRegion:from,mode:'institution',resource})||pendingCustody.has(key))return false;
 const source=direction==='levy'?s.regions[from].stock:t.treasury;if(!int(source[resource],amount))return false;
 source[resource]-=amount;const id='institution-cargo-'+(++s.society.sequence);
 s.society.cargo[id]={id,institution:t.id,from,to,resource,amount,routeId:route.id,departedAt:s.day,arrivesAt:s.day+route.days,direction};pendingCustody.add(key);
 addEvent(s,'institution-cargo-departed',{region:from,institution:t.id,cargo:id,to,resource,amount,arrivesAt:s.day+route.days});return true;
}
function transitCustody(s,c){
 if(c.arrivesAt>s.day)return;const route=s.routes[c.routeId],t=s.society.institutions[c.institution];if(!route?.open){c.arrivesAt=s.day+1;return;}
 const dst=c.direction==='levy'?t.treasury:s.regions[c.to].stock,max=c.direction==='levy'?1000000000:s.regions[c.to].capacity[c.resource];
 const n=Math.min(c.amount,Math.max(0,max-dst[c.resource]));if(n){dst[c.resource]+=n;c.amount-=n;addEvent(s,'institution-cargo-arrived',{region:c.to,institution:c.institution,cargo:c.id,resource:c.resource,amount:n});}
 if(!c.amount)delete s.society.cargo[c.id];else c.arrivesAt=s.day+1;return c.direction==='relief'&&n>0;
}
function monthly(s,t,pendingCustody){
 t.lastMaintenance=s.day;t.decisions++;s.society.metrics.decisions++;
 if(t.kind==='polity'){
  // Explicit capacity bound: seat and directly road-connected regions of its polity.
  // Distant regions need route-network administration, not fictional instantaneous control.
  const capital=s.regions[t.region],governed=[capital,...capital.neighbors.map(k=>s.regions[k]).filter(r=>r.polity===t.polity&&directRoad(s,t.region,r.id))],distressed=governed.filter(r=>(r.pressure??0)>30).sort((a,b)=>(b.pressure??0)-(a.pressure??0)||a.id.localeCompare(b.id));
  for(const r of governed){if((r.pressure??0)>35)continue;for(const k of R){const reserve=Math.floor(r.capacity[k]*.2),n=Math.min(Math.max(0,r.stock[k]-reserve),Math.max(0,Math.floor(r.population/1000)),10000,1000000000-t.treasury[k]);if(n>0){if(r.id===t.region)move(r.stock,t.treasury,k,n);else dispatchCustody(s,t,r.id,t.region,k,n,'levy',pendingCustody);}}}
  for(const r of distressed.slice(0,3))for(const k of ['food','water']){const n=Math.min(t.treasury[k],Math.max(0,r.capacity[k]-r.stock[k]),Math.ceil(r.population/1000),20000);if(n>0){if(r.id===t.region)move(t.treasury,r.stock,k,n);else dispatchCustody(s,t,t.region,r.id,k,n,'relief',pendingCustody);}}
  addEvent(s,'polity-decision',{region:t.region,institution:t.id,governed:governed.length,distressed:distressed.length,policy:distressed.length?'relief-from-treasury':'surplus-levy',scope:'capital-and-direct-roads'});
 }else{
  const r=s.locality.sites[t.site];if(!r)return;for(const k of ['food','water','materials','essence']){const n=Math.min(Math.max(0,r.stock[k]-Math.floor(r.capacity[k]*.2)),k==='materials'?2:4,1000-t.treasury[k]);if(n>0&&r.sectController===t.id)move(r.stock,t.treasury,k,n);}
  const cost=Math.max(1,Math.ceil(t.members.length/3));if(!spend(s,t.treasury,{materials:cost})){for(const k of Object.keys(t.siteInfluence))t.siteInfluence[k]=Math.max(0,t.siteInfluence[k]-3);for(const l of Object.values(s.locality.sites))if(l.sectController===t.id&&(t.siteInfluence[l.id]??0)<20)l.sectController=null;}
  // Voluntary teaching transfers a real material/essence reserve to a present, non-player disciple.
  const m=alive(s,t.leader),student=t.members.map(k=>alive(s,k)).find(a=>a&&a.id!==t.leader&&!isControlledActor(s,a.id)&&a.site===t.site&&a.rank<m?.rank);
  if(!npcAmbitionsEnabled(s)&&student&&t.treasury.essence>0&&m&&m.site===t.site&&(!s.clans||m.traits.clanDutyDay!==s.day)&&!dutyMentors(s).has(m.id)&&skillLevel(student,'cultivation')<skillLevel(m,'cultivation')){spend(s,t.treasury,{essence:1});student.skills.cultivation++;relation(s,m.id,student.id,1);}
  addEvent(s,'sect-decision',{region:t.region,institution:t.id,policy:'maintenance-and-teaching'});
 }
}
/** One paid work day begins with an actual advance of the agreed ration/pay.
 * Existing stocks are the employer; no entitlement is created by narration. */
function purchaseDay(s,t,nextDay){
 if(!t||!['buy','basket'].includes(t.action?.kind)||!id(t.actor)||typeof t.requestId!=='string'||!t.requestId||nextDay!==t.startDay+1||t.dueDay!==nextDay)return null;
 const a=alive(s,t.actor),ss=s.society,key=JSON.stringify(t.requestId);ss.purchases??={};
 if(own(ss.purchases,key))return ss.purchases[key];
 if(!stationed(s,a)||t.prepared?.site&&t.prepared.site!==a.site){return ss.purchases[key]={actor:t.actor,startDay:t.startDay,day:nextDay,region:a?.region??t.prepared?.region,site:a?.site??t.prepared?.site,goods:{},coin:0,success:false,reason:'Mercado inacessível'};}
 const q=quotePurchase(s,a,t.action);if(!q.ok)return ss.purchases[key]={actor:a.id,startDay:t.startDay,day:nextDay,region:a.region,site:a.site,goods:{},coin:0,success:false,reason:q.reason};
 // All stock/cash/capacities prevalidated before any transfer; no partial basket.
 const r=siteFor(s,a);if(!move(a.inventory,r.stock,'coin',q.costs.coin))throw Error('Atomic purchase coin invariant');
 for(const [k,n] of Object.entries(q.goods))if(!move(r.stock,a.inventory,k,n))throw Error('Atomic purchase goods invariant');
 return ss.purchases[key]={actor:a.id,startDay:t.startDay,day:nextDay,region:a.region,site:a.site,goods:q.goods,coin:q.costs.coin,success:true};
}
/** Pure, exact preflight for the NEXT paid labor day. No clock, wage, output,
 * mentor, or contract mutations on failure. Scheduler can stop before metabolism. */
export function preflightDaySociety(s,t,nextDay=s.day+1){
 if(t?.action?.kind==='sect-recovery')return preflightRecovery(s,t,nextDay);
 if(t?.action?.kind==='sect-duty'){if(s.admissions&&s.society.apprenticeshipMentorDay?.[t.action.mentor]===nextDay)return {ok:false,code:'mentor',reason:'Mentor já ensinou durante este dia.'};if(admissionTeacherBusy(s,t.action.mentor,nextDay))return {ok:false,code:'mentor',reason:'O mentor assumiu compromisso de admissão ou ensino.'};return preflightSectDuty(s,t,offerFor,nextDay);}
 if(!t||!['work','apprentice'].includes(t.action?.kind))return {ok:true};
 const block=(code,reason)=>({ok:false,code,reason});
 if(!int(nextDay,t.startDay+1,t.dueDay))return block('timing','Dia fora do contrato');
 const a=alive(s,t.actor),snapshot=t.prepared?.offer,c=s.society.workContracts?.[JSON.stringify(t.requestId)];
 if(c?.closed)return block('closed','Contrato já encerrado');if(c?.lastDay>=nextDay)return {ok:true,duplicate:true};
 if(!a||a.travel||!snapshot||a.site!==snapshot.employer)return block('site','Trabalhador morto, em trânsito ou fora do sítio contratado');
 if(a.energy<1)return block('energy','Energia esgotada: descansar e prover alimentação/água antes de trabalhar');
 if(age(s,a)<(t.action.kind==='apprentice'?10:12))return block('age','Idade insuficiente para o trabalho');
 const r=siteFor(s,a);if(!r)return block('site','Sítio indisponível');const j=jobFor(r,snapshot.profession);
 if(!r||r.welcome?.[a.id]===false||!j||j.id!==snapshot.id)return block('offer','Oferta de trabalho não existe ou autoridade local recusou');
 const coin=j.coinWage,input=j.input??null,output=j.outputResource,md=t.prepared?.mentorDaily;
 if(md&&(!livelihoodEnabled(s)||!t.prepared.mentor||md.food!==1||md.water!==1||md.coin!==Math.floor(snapshot.daily.coin/2)))return block('mentor','Termos de apoio ao mentor inválidos.');
 const pays={food:1+(md?.food??0),water:1+(md?.water??0),coin:coin+(md?.coin??0)};
 if(r.stock.food<pays.food||r.stock.water<pays.water+(input?.resource==='water'?input.amount:0)||r.stock.coin<pays.coin)return block('pay',md?'Empregador não dispõe de salário ou ração diária do trabalhador e apoio acordado ao mentor':'Empregador não dispõe de salário ou ração diária');
 if(input&&r.stock[input.resource]<input.amount+(md?(pays[input.resource]??0):input.resource==='food'?1:0))return block('input','Insumo real do trabalho indisponível');
 if(r.capacity[output]-r.stock[output]+(input?.resource===output?input.amount:0)<1)return block('capacity','Sem capacidade para a produção contratada');
 if(!int(a.inventory.food,0,Number.MAX_SAFE_INTEGER-1)||!int(a.inventory.water,0,Number.MAX_SAFE_INTEGER-1)||!int(a.inventory.coin,0,Number.MAX_SAFE_INTEGER-coin))return block('capacity','Inventário não comporta pagamento');
 if(t.prepared.mentor){if(s.admissions&&(s.society.apprenticeshipMentorDay?.[t.prepared.mentor]===nextDay||s.society.sectDutyMentorDay?.[t.prepared.mentor]===nextDay))return block('mentor','Mentor já trabalhou ou ensinou durante este dia');if(admissionTeacherBusy(s,t.prepared.mentor,nextDay))return block('mentor','Mentor tem compromisso institucional previamente assumido');const m=local(s,a,t.prepared.mentor);if(!m||!apprenticeship(s,a,m,!!md))return block('mentor','Mentor ausente, indisposto ou não mais qualificado');}
 return {ok:true};
}
/** Close an interrupted contract without inventing elapsed labor or discarding
 * actual earned payments. May be called before planned due day. */
export function finishSocietyBlocked(s,t,detail){
 if(t?.action?.kind==='sect-recovery')return finishLivelihood(s,t,detail);
 if(t?.action?.kind==='sect-duty')return finishSectDuty(s,t,detail);
 const a=s.actors[t.actor];if(!a||!['work','apprentice'].includes(t.action?.kind))return fail('Contrato não disponível');
 const c=s.society.workContracts?.[JSON.stringify(t.requestId)],reason=detail?.reason??String(detail??'Condições de trabalho mudaram'),code=detail?.code??'blocked';
 if(c){c.closed=true;c.blocked={code,reason,day:s.day};}
 return done(s,a,'work-partial',{profession:c?.profession??t.prepared?.offer?.profession??t.action.profession,days:c?.paidDays??0,plannedDays:t.duration,wage:c?.coins??0,rations:{food:c?.food??0,water:c?.water??0},production:c?.output??{resource:t.prepared?.offer?.outputResource??null,amount:0},skill:c?.skill??t.prepared?.skill??null,skillsLearned:c?.learned??0,mentor:c?.mentor??t.prepared?.mentor??null,...(c?.mentorSupport?{mentorSupport:structuredClone(c.mentorSupport)}:{}),reason,code});
}
export function daySociety(s,t,nextDay=s.day+1){
 if(t?.action?.kind==='sect-recovery')return dayRecovery(s,t,nextDay);
 if(t?.action?.kind==='sect-duty')return daySectDuty(s,t,offerFor,nextDay,relation);
 if(t?.action?.kind==='family-policy'&&nextDay===t.startDay+1){const a=alive(s,t.actor);if(a&&!a.travel){a.traits.shareRations=t.action.share;a.traits.familySupport=t.action.receive;}return null;}

 if(['buy','basket'].includes(t?.action?.kind))return purchaseDay(s,t,nextDay);
 if(!t||!['work','apprentice'].includes(t.action?.kind)||!id(t.actor)||typeof t.requestId!=='string'||!t.requestId||!int(nextDay,t.startDay+1,t.dueDay))return null;
 const check=preflightDaySociety(s,t,nextDay);if(!check.ok)return {blocked:true,...check};
 const a=alive(s,t.actor);if(!a||a.travel)return null;
 const ss=s.society;(ss.workContracts??={});
 const snapshot=t.prepared?.offer;if(!snapshot)return null;
 const contractKey=JSON.stringify(t.requestId);const c=ss.workContracts[contractKey]??={actor:a.id,startDay:t.startDay,duration:t.duration,region:a.region,site:snapshot.employer,offer:snapshot.id,profession:snapshot.profession,skill:snapshot.skill,mentor:t.prepared.mentor??null,paidDays:0,lastDay:t.startDay,coins:0,food:0,water:0,output:{resource:snapshot.outputResource,amount:0},learned:0,closed:false,...(t.prepared.mentorDaily?{mentorSupport:{food:0,water:0,coin:0},mentorSupportTerms:structuredClone(t.prepared.mentorDaily)}:{})};
 if(c.closed||nextDay<=c.lastDay||c.actor!==a.id)return c;
 c.lastDay=nextDay;
 if(c.site!==a.site||age(s,a)<(c.mentor?10:12)||a.energy<1)throw Error('Daily preflight actor invariant');
 const r=siteFor(s,a),offer=offerFor(s,a,c.profession),mentor=c.mentor?local(s,a,c.mentor):null;
 if(!offer||offer.id!==c.offer||c.mentor&&!apprenticeship(s,a,mentor,!!t.prepared.mentorDaily))throw Error('Daily preflight offer invariant');
 const d=offer.daily;if(!int(a.inventory.food,0,Number.MAX_SAFE_INTEGER-d.food)||!int(a.inventory.water,0,Number.MAX_SAFE_INTEGER-d.water)||!int(a.inventory.coin,0,Number.MAX_SAFE_INTEGER-d.coin))throw Error('Daily preflight inventory invariant');
 if(!move(r.stock,a.inventory,'food',d.food)||!move(r.stock,a.inventory,'water',d.water)||!move(r.stock,a.inventory,'coin',d.coin))throw Error('Daily contract payment invariant');
 if(c.mentorSupport){const m=c.mentorSupportTerms;if(!mentor||!m)throw Error('Mentor support invariant');for(const k of ['food','water','coin']){if(m[k]&&!move(r.stock,mentor.inventory,k,m[k]))throw Error('Mentor support custody invariant');c.mentorSupport[k]+=m[k];}}
 a.energy=Math.max(0,a.energy-1);c.paidDays++;c.food+=d.food;c.water+=d.water;c.coins+=d.coin;
 a.traits.workDays=(a.traits.workDays??0)+1;
 // Produce only a bounded actual useful output from the authored job, after real inputs.
 const input=offer.input;if(input&&r.stock[input.resource]<input.amount)throw Error('Daily input invariant');
 const output=Math.min(offer.baseOutput,Math.max(0,r.capacity[offer.outputResource]-r.stock[offer.outputResource]+(input?.resource===offer.outputResource?input.amount:0)));
 if(output>0){if(input)spend(s,r.stock,{[input.resource]:input.amount});r.stock[offer.outputResource]+=output;addResource(s,'created',offer.outputResource,output);c.output.amount+=output;}
 if(output>0&&!mentor){const progress=recordProfessionalPractice(s,a.id,{skill:c.skill,kind:'labor',source:offer.id+':'+r.kind,output,day:nextDay});if(progress.learned){c.learned++;addEvent(s,'professional-milestone',{actor:a.id,region:a.region,site:a.site,public:false,audience:[a.id],...progress});}}
 if(mentor){mentor.energy=Math.max(0,mentor.energy-1);if(s.admissions)(ss.apprenticeshipMentorDay??={})[mentor.id]=nextDay;a.apprenticeship??={};const k=c.skill;let days=(a.apprenticeship[k]??0)+1;const need=14*(skillLevel(a,k)+1);if(days>=need&&skillLevel(a,k)<skillLevel(mentor,k)){a.skills[k]=skillLevel(a,k)+1;days-=need;c.learned++;relation(s,a.id,mentor.id,3,'apprenticeship-milestone');for(const discipline of Object.keys(disciplines))if(disciplines[discipline]===k)progress(a,discipline).insight++;}a.apprenticeship[k]=days;}
 return c;
}
function enterpriseWorkers(s){return new Set(Object.values(s.enterprise?.contracts??{}).filter(c=>c.status==='active').map(c=>c.worker));}
function advanceContracts(s){
 const occupied=new Set([...enterpriseWorkers(s),...dutyMentors(s),...Object.entries(s.society.apprenticeshipMentorDay??{}).filter(([,day])=>day===s.day).map(([id])=>id)]);
 for(const c of Object.values(s.society.contracts)){
  if(c.status!=='active')continue;if(occupied.has(c.worker)){c.status='interrupted';continue;}const worker=alive(s,c.worker);
  if(!worker||worker.travel||worker.site!==c.site){c.status='interrupted';continue;}
  occupied.add(worker.id);if(c.lastDay>=s.day||s.day<=c.startDay)continue;c.lastDay=s.day;
  if(worker.energy<1){worker.energy=Math.min(worker.maxEnergy,worker.energy+1);continue;}
  const input=c.job.input,unit=c.coinPerDay;if(c.escrow.coin<unit||input&&c.escrow[input.resource]<input.amount){c.status='interrupted';continue;}
  if(!int(worker.inventory.coin,0,Number.MAX_SAFE_INTEGER-unit)||!int(c.output[c.job.outputResource],0,Number.MAX_SAFE_INTEGER-c.job.baseOutput)){c.status='interrupted';continue;}
  if(input)spend(s,c.escrow,{[input.resource]:input.amount});move(c.escrow,worker.inventory,'coin',unit);
  c.output[c.job.outputResource]+=c.job.baseOutput;addResource(s,'created',c.job.outputResource,c.job.baseOutput);worker.energy--;c.worked++;worker.traits.workDays=(worker.traits.workDays??0)+1;
  if(c.worked>=c.days){c.status='complete';s.society.metrics.contractsCompleted++;relation(s,c.owner,c.worker,3,'paid-contract-completion');addEvent(s,'contract-complete',{region:c.region,site:c.site,actor:c.worker,contract:c.id});}
 }
 return occupied;
}
function npcChoices(s,occupied){
 const admissionBusy=admissionOccupiedPeople(s,s.day),ambitions=npcAmbitionsEnabled(s),leaders=ambitions?new Set(Object.values(s.society.institutions).filter(t=>t.status==='active').map(t=>t.leader)):null;
 for(const a of Object.values(s.actors)){
  if(!a.alive||isControlledActor(s,a.id)||s.clans&&a.traits.clanDutyDay===s.day||a.travel||occupied.has(a.id)||a.traits.clanDutyDay===s.day||admissionBusy.has(a.id)||age(s,a)<12)continue;
  const site=siteFor(s,a);if(!site)continue;
  const declared=a.traits.profession,resilience=needsAlternateLivelihood(s,a)&&!leaders?.has(a.id),alternate=resilience?['artisan','farmer','gatherer','collector','worker'].map(k=>offerFor(s,a,k)).filter(Boolean).sort((u,v)=>v.daily.coin-u.daily.coin)[0]:null;
  const access=resilience&&!alternate&&a.inventory.water<2?waterAccess(s,a):null,draw=access?.allowed?Math.min(4-a.inventory.water,access.available):0;
  if(npcRecoveryEnabled(s)){
   clearRecoveryIfRested(s,a);
   if(a.traits.npcRecoveryDay===s.day)continue;
   if(!alternate&&!draw&&inRecovery(s,a)&&!a.traits.foodMissed&&!a.traits.waterMissed){recoverEnergy(s,a);a.traits.lastChoice={day:s.day,kind:'rest-after-work'};continue;}
   // Unfed people do not recover energy from an empty ration. If they still
   // have energy, a lawful paid job may fund future needs.
   if(a.energy<1)continue;
  }else if(a.energy<20){if(!a.traits.foodMissed&&!a.traits.waterMissed)a.energy=Math.min(a.maxEnergy,a.energy+2);a.traits.lastChoice={day:s.day,kind:'rest-after-work'};continue;}

  if(draw>0){move(site.stock,a.inventory,'water',draw);a.energy--;a.traits.lastChoice={day:s.day,kind:'draw-water-for-subsistence',water:draw};continue;}
  if(a.inventory.food>=3&&a.inventory.water>=3&&a.inventory.coin>=10&&s.day%7!==0)continue;
  const emergency=!leaders?.has(a.id)?emergencyCollector(s,a,site):null;if(emergency){settleEmergencyCollector(s,a,site,emergency);continue;}
  const primary=offerFor(s,a,declared),hasAmbition=ambitions&&s.society.npcAmbitions.people[a.id]&&!leaders.has(a.id),secondary=!primary&&hasAmbition?['artisan','farmer','gatherer','worker'].map(k=>offerFor(s,a,k)).filter(Boolean).sort((u,v)=>v.daily.coin-u.daily.coin)[0]:null,offer=primary??alternate??secondary??(['mentor','governor','teacher'].includes(declared)?null:offerFor(s,a,'gatherer'));
  if(!offer)continue;const d=offer.daily;
  if(!int(a.inventory.food,0,Number.MAX_SAFE_INTEGER-d.food)||!int(a.inventory.water,0,Number.MAX_SAFE_INTEGER-d.water)||!int(a.inventory.coin,0,Number.MAX_SAFE_INTEGER-d.coin))continue;
  move(site.stock,a.inventory,'food',d.food);move(site.stock,a.inventory,'water',d.water);move(site.stock,a.inventory,'coin',d.coin);
  const input=offer.input,output=Math.min(offer.baseOutput,Math.max(0,site.capacity[offer.outputResource]-site.stock[offer.outputResource]+(input?.resource===offer.outputResource?input.amount:0)));
  if(output>0){if(input)spend(s,site.stock,{[input.resource]:input.amount});site.stock[offer.outputResource]+=output;addResource(s,'created',offer.outputResource,output);}
  a.energy--;a.traits.workDays=(a.traits.workDays??0)+1;a.traits.lastChoice={day:s.day,kind:'work-for-subsistence',profession:offer.profession,coin:d.coin,food:d.food,water:d.water,output};s.society.metrics.npcWorkDays++;
 }
}
// Actual market settlement for an NPC's completed procurement day. Unlike
// controller purchase actions this happens after today's own needs; the
// rations remain physically in inventory for future days.
function settleNPCpurchase(s,aid,x){const a=alive(s,aid),q=a&&quotePurchase(s,a,x);if(!q?.ok)return fail(q?.reason??'Morador indisponível');const site=siteFor(s,a);if(!move(a.inventory,site.stock,'coin',q.costs.coin))throw Error('NPC market quote changed');for(const [k,n]of Object.entries(q.goods))if(!move(site.stock,a.inventory,k,n))throw Error('NPC market goods changed');return done(s,a,'npc-procured',{goods:structuredClone(q.goods),coin:q.costs.coin,forFutureDays:true});}
export function tickSociety(s,days=1,{deferLocality=false,protectedNPCs=[],futureNPCs}={}){
 if(!s.society?.initialized)initSociety(s);if(s.society.lastTick>=s.day)return s;
 s.society.lastTick=s.day;estates(s);let macroChanged=false,pendingCustody=null;for(const c of Object.values(s.society.cargo))if(transitCustody(s,c))macroChanged=true;
 for(const t of Object.values(s.society.institutions)){if(t.status!=='active')continue;succession(s,t,protectedNPCs);if(t.status!=='active')continue;
  for(const k of t.members){const a=s.actors[k];if(a&&!a.alive&&a.faction===t.id){a.formerFaction=t.id;a.faction=null;}}
  t.members=t.members.filter(k=>alive(s,k)||k===t.leader&&macroVacant(s,t));if(t.kind==='sect')for(const k of t.members){const a=s.actors[k];if(a.site!==t.site||a.travel)continue;for(const r of ['food','water'])if(a.inventory[r]<2&&t.treasury[r]>0)move(t.treasury,a.inventory,r,1);}
  if(s.day-t.lastMaintenance>=30){if(t.kind==='polity'&&!pendingCustody)pendingCustody=new Set(Object.values(s.society.cargo).map(c=>cargoKey(c.institution,c.from,c.to,c.resource)));monthly(s,t,pendingCustody);if(t.kind==='polity')macroChanged=true;}}
 for(const m of Object.values(s.society.messages))processMail(s,m);const occupied=advanceContracts(s);if(s.regional){for(const id of [...clanDecisionPeople(s),...regionalDecisionPeople(s),...geoDecisionPeople(s),...civicMeritDecisionPeople(s)])occupied.add(id);if(s.clans)for(const a of Object.values(s.actors))if(a.traits.clanDutyDay===s.day&&!protectedFutureSpan(s,a))occupied.add(a.id);}for(const id of protectedNPCs)occupied.add(id);if(npcAmbitionsEnabled(s)){for(const id of admissionOccupiedPeople(s,s.day))occupied.add(id);for(const p of Object.values(s.civic?.petitions??{})){const o=s.actors[p.official],a=s.actors[p.applicant];if(p.status==='offered'&&o?.alive&&a?.alive&&!o.travel&&!a.travel&&o.site===a.site&&!npcAmbitionBusy(s,o.id))occupied.add(o.id);}npcChoices(s,tickNPCambitions(s,occupied,{prepare:prepareSociety,complete:completeSociety,purchase:settleNPCpurchase},futureNPCs));}else npcChoices(s,occupied);if(macroChanged&&!deferLocality)reconcileLocality(s);
 s.society.metrics.named=Object.keys(s.actors).length;return s;
}
export function householdTransfers(s,aid,fromDay=s.day,toDay=s.day){return s.events.filter(e=>e.kind==='family-ration'&&e.day>=fromDay&&e.day<=toDay&&(e.from===aid||e.to===aid)).map(e=>({day:e.day,from:e.from,to:e.to,resource:e.resource,amount:e.amount}));}
export function projectSociety(s,aid){
 const a=s.actors[aid],ss=s.society;if(!a||!ss?.initialized)return null;const former=projectOwnNPCAmbitions(s,aid);
 return {...(former?{ownFormerAmbitions:former}:{}),age:age(s,a),rank:a.rank,cultivation:structuredClone(a.cultivation??{}),membership:a.faction??null,household:{members:visibleKin(s,aid).map(k=>({id:k,name:s.actors[k]?.name??k,local:s.actors[k]?.alive&&s.actors[k]?.site===a.site&&!s.actors[k]?.travel})),policy:'Explicit local household support; donor and receiver policies govern future transfers',enabled:a.traits.familySupport===true,share:a.traits.shareRations===true,recentTransfers:householdTransfers(s,aid,Math.max(0,s.day-7),s.day)},professional:projectProfessional(s,aid),opportunities:{...localOpportunities(s,aid),sectDuties:visibleDutyOffers(s,aid),...(livelihoodEnabled(s)?{sectRecovery:projectLivelihood(s,aid)}:{})},contacts:structuredClone(ss.contacts[aid]??{}),localPeople:a.travel?[]:Object.values(s.actors).filter(b=>b.id!==aid&&b.alive&&!b.travel&&sameSite(s,a,b)).map(b=>({id:b.id,name:b.name,role:b.traits.profession,rank:b.rank,relation:scores(s,aid,b.id)})),
  institutions:Object.values(ss.institutions).filter(t=>!a.travel&&t.site===a.site||t.members.includes(aid)).map(t=>s.admissions&&(a.travel||t.site!==a.site)?{id:t.id,name:t.name,kind:t.kind,region:t.region,site:t.site,notice:'Identidade conhecida; tesouraria, liderança, membros e influência exigem inspeção ou relato recebido.'}:({id:t.id,name:t.name,kind:t.kind,region:t.region,site:t.site,leader:t.leader,status:t.status,members:t.members.length,...(t.members.includes(aid)?{treasury:structuredClone(t.treasury),influence:structuredClone(t.influence),siteInfluence:structuredClone(t.siteInfluence)}:{})})),
  contracts:Object.values(ss.contracts).filter(c=>c.owner===aid||c.worker===aid).map(c=>({id:c.id,owner:c.owner,worker:c.worker,site:c.site,days:c.days,worked:c.worked,status:c.status,escrow:structuredClone(c.escrow),output:structuredClone(c.output)})),relationshipMemory:structuredClone(Object.fromEntries(Object.entries(ss.relationshipMemory).filter(([k])=>k.startsWith(aid+':')))),mail:Object.values(ss.messages).filter(m=>m.from===aid||m.to===aid&&m.status==='delivered').map(m=>({id:m.id,from:m.from,to:m.to,text:m.text,...(m.from===aid?{status:'dispatched'}:{status:'received',deliveredAt:m.deliveredAt})}))};
}
export function interruptFor(s,aid){return Object.values(s.society?.messages??{}).filter(m=>m.to===aid&&m.status==='delivered'&&m.deliveredAt===s.day).map(m=>({kind:'addressed-message',id:m.id,from:m.from,day:m.deliveredAt}));}
export function validateSociety(s){if(!validateNPCambitions(s)||!validateSectDuties(s)||!validateProfessional(s)||!validateLivelihood(s))return false;if(s.society?.apprenticeshipMentorDay!==undefined&&(!rec(s.society.apprenticeshipMentorDay)||Object.entries(s.society.apprenticeshipMentorDay).some(([k,v])=>!s.actors[k]||!int(v,0,s.day))))return false;const occupiedEnterprise=enterpriseWorkers(s);if(Object.values(s.society?.contracts??{}).some(c=>c.status==='active'&&occupiedEnterprise.has(c.worker)))return false;
 const z=s.society;if(!z?.initialized||!rec(z.institutions)||!rec(z.messages)||!rec(z.workContracts??{})||!rec(z.purchases??{})||!rec(z.contracts)||!rec(z.relationshipMemory)||!rec(z.cargo)||!rec(z.households)||!rec(z.contacts)||!int(z.lastTick,0,s.day)||!int(z.sequence))return false;
 for(const [id,t] of Object.entries(z.institutions)){if(id!==t.id||!s.regions[t.region]||!s.locality.sites[t.site]||!s.polities[t.polity]||!['sect','polity'].includes(t.kind)||!['active','dissolved'].includes(t.status)||!Array.isArray(t.members)||new Set(t.members).size!==t.members.length||!R.every(k=>int(t.treasury[k]))||t.status==='active'&&(!t.members.includes(t.leader)||!s.actors[t.leader]))return false;for(const k of t.members)if(!s.actors[k])return false;for(const [r,v] of Object.entries(t.influence))if(!s.regions[r]||!int(v,0,100))return false;}
 for(const c of Object.values(z.purchases??{})){if(!s.actors[c.actor]||!s.regions[c.region]||!s.locality.sites[c.site]||!int(c.startDay,0,s.day)||!int(c.day,c.startDay+1,s.day)||!rec(c.goods)||Object.entries(c.goods).some(([k,n])=>!['food','water','materials','essence'].includes(k)||!int(n,1,1000))||!int(c.coin)||typeof c.success!=='boolean')return false;if(!c.success&&(c.coin!==0||Object.keys(c.goods).length))return false;}
 for(const c of Object.values(z.workContracts??{}))if(!s.actors[c.actor]||!s.regions[c.region]||!s.locality.sites[c.site]||!int(c.duration,1,90)||!int(c.startDay,0,s.day)||!int(c.lastDay,c.startDay,s.day)||!int(c.paidDays,0,c.duration)||!int(c.coins)||!int(c.food)||!int(c.water)||!int(c.learned)||typeof c.closed!=='boolean'||!R.includes(c.output?.resource)||!int(c.output.amount)||c.mentorSupport!==undefined&&(!livelihoodEnabled(s)||!c.mentor||!s.actors[c.mentor]||!rec(c.mentorSupportTerms)||c.mentorSupportTerms.food!==1||c.mentorSupportTerms.water!==1||!int(c.mentorSupportTerms.coin)||!rec(c.mentorSupport)||['food','water','coin'].some(k=>!int(c.mentorSupport[k])||c.mentorSupport[k]!==c.paidDays*c.mentorSupportTerms[k])))return false;
 for(const [key,c]of Object.entries(z.contracts))if(key!==c.id||!s.actors[c.owner]||!s.actors[c.worker]||!s.locality.sites[c.site]||!int(c.days,1,90)||!int(c.worked,0,c.days)||!['active','complete','interrupted','cancelled','collected'].includes(c.status)||!R.every(k=>int(c.escrow[k])&&int(c.output[k])))return false;
 for(const [key,c] of Object.entries(z.cargo)){const route=s.routes[c.routeId];if(key!==c.id||!z.institutions[c.institution]||!route||!['levy','relief'].includes(c.direction)||!R.includes(c.resource)||!int(c.amount,1)||!int(c.departedAt,0,s.day)||!int(c.arrivesAt,c.departedAt+route.days)||!((route.from===c.from&&route.to===c.to)||(route.to===c.from&&route.from===c.to)))return false;}
 for(const m of Object.values(z.messages)){if(!s.actors[m.from]||!s.actors[m.to]||!s.regions[m.origin]||!s.regions[m.destination]||!id(m.location)||!id(m.originSite)||!id(m.destinationSite)||!Array.isArray(m.path)||!int(m.index,0,m.path.length)||!int(m.nextDay)||!['traveling','held','delivered'].includes(m.status)||!txt(m.text,500))return false;for(const e of m.path)if(!['macro','site'].includes(e.kind)||e.kind==='macro'&&!s.routes[e.route]||!id(e.from)||!id(e.to)||!int(e.days,1))return false;}
 return true;
}
