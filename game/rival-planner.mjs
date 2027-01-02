/**
 * Independent protagonist policy. Only the rival's authorized projection and
 * actual preview/receipt callbacks are inputs. No world save, human action,
 * deadline, hidden NPC stats, model prose or other protagonist state is needed.
 * This is a planner, not authority: every action still goes through the game.
 */
import {strongClanLeader,strongClanAllows,rankStrongClanCandidates,expeditionRations} from "./strong-clan-rival.mjs";
import {chooseOriginJourney} from "./origin-credential-journey.mjs";
const VERSION=1, MAX_SITES=256, MAX_RECORDS=48, MAX_COOLDOWNS=96;
const R=['food','water','coin','materials','essence'];
const int=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const clone=structuredClone, rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const id=x=>typeof x==='string'&&/^[\w.:-]{1,128}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
// Engine request identifiers are opaque nonempty strings of <=128 UTF-16
// code units, not entity IDs. Define own data keys even for '__proto__'.
const requestId=x=>typeof x==='string'&&x.length>=1&&x.length<=128;
const setCommit=(o,k,v)=>Object.defineProperty(o,k,{value:v,enumerable:true,writable:true,configurable:true});
const sorted=(a,f)=>[...a].sort(f);
const cmp=(a,b)=>String(a)<String(b)?-1:String(a)>String(b)?1:0;
const list=x=>Array.isArray(x)?x:[];
const num=x=>int(x)?x:0;
const discSkill={craft:'craft',spirit:'cultivation',body:'combat'};
const rankReq=rank=>90*3**rank;
const ration=a=>Math.min(num(a.inventory?.food),num(a.inventory?.water));
const localSite=v=>v.world.site?.id??null;
const ownActor=v=>v?.world?.actor;
const actionKey=x=>[x.kind,x.target??x.mentor??x.institution??x.application??x.offer??x.seat??x.workshop??x.to??x.method??x.skill??x.profession??x.role??x.branch??x.gate??x.incident??x.audience??x.mission??x.endorsement??x.petition??x.resident??x.resource??x.discipline??''].join('|');
function requireProjection(view){const a=ownActor(view);if(!a||!id(a.id)||!int(view.day)||!int(view.revision)||!rec(a.inventory)||!R.every(k=>int(a.inventory[k]))||!rec(a.skills)||!int(a.rank,0,8)||!int(a.hp)||!int(a.energy))throw TypeError('Invalid individual game projection.');return a;}
export function newRivalMemory(actor='q'){
 if(!id(actor))throw TypeError('Invalid protagonist.');
 return {version:VERSION,actor,observedRevision:-1,observedDay:-1,sites:{},assetSites:{},lastSite:null,cooldowns:{},commits:{},seen:[],goal:null,source:'observation'};
}
function trim(o,max,key){const rows=Object.entries(o);if(rows.length<=max)return;rows.sort((a,b)=>key(a[1])-key(b[1])||cmp(a[0],b[0]));for(const [k]of rows.slice(0,rows.length-max))delete o[k];}
function readMemory(input,aid){
 if(input===undefined||input===null)return newRivalMemory(aid);
 if(input.version!==VERSION||input.actor!==aid||!rec(input.sites)||!rec(input.cooldowns)||!rec(input.commits)||!Array.isArray(input.seen)||!int(input.observedRevision,-1)||!int(input.observedDay,-1))throw TypeError('Invalid rival memory.');
 const out=newRivalMemory(aid);out.observedRevision=input.observedRevision;out.observedDay=input.observedDay;out.lastSite=id(input.lastSite)?input.lastSite:null;out.source=input.source==='canonical-history'?'canonical-history':'observation';
 for(const [k,v]of Object.entries(input.assetSites??{}))if(id(k)&&rec(v)&&id(v.site)&&int(v.day))out.assetSites[k]={site:v.site,day:v.day};trim(out.assetSites,64,v=>v.day);
 // Memory is advisory, bounded; it cannot authorize an action or create facts.
 for(const [k,v]of Object.entries(input.sites))if(id(k)&&rec(v)&&int(v.visits,1)&&int(v.lastDay))out.sites[k]={visits:v.visits,lastDay:v.lastDay,roads:list(v.roads).filter(id).slice(0,24)};
 for(const [k,v]of Object.entries(input.cooldowns))if(k.length<256&&k.includes('|')&&!['__proto__','constructor','prototype'].includes(k)&&rec(v)&&int(v.until)&&typeof v.reason==='string')out.cooldowns[k]={until:v.until,reason:v.reason.slice(0,120)};
 for(const [k,v]of Object.entries(input.commits))if(requestId(k)&&rec(v)&&rec(v.action)&&typeof v.action.kind==='string'&&int(v.day))setCommit(out.commits,k,{action:clone(v.action),day:v.day,site:id(v.site)?v.site:null});
 out.seen=input.seen.filter(requestId).slice(-MAX_RECORDS);out.goal=typeof input.goal==='string'?input.goal.slice(0,80):null;
 trim(out.sites,MAX_SITES,v=>v.lastDay);trim(out.cooldowns,MAX_COOLDOWNS,v=>v.until);trim(out.commits,MAX_RECORDS,v=>v.day);return out;
}
function cooldown(m,x,day,reason,days=7){m.cooldowns[actionKey(x)]={until:day+days,reason};trim(m.cooldowns,MAX_COOLDOWNS,v=>v.until);}
function observed(view,memory){
 const a=requireProjection(view),m=readMemory(memory,a.id);
 if(view.revision<m.observedRevision||view.day<m.observedDay)throw Error('Rival memory belongs to a later campaign state.');
 const site=localSite(view);
 if(site&&view.revision!==m.observedRevision){
  const last=m.sites[site];m.sites[site]={visits:Math.max(1,(last?.visits??0)+(m.lastSite===site?0:1)),lastDay:view.day,roads:last?.roads??[]};m.lastSite=site;
  // lastSite is derived from the latest actual location, not another actor.
 }
 for(const [k,v]of Object.entries(m.cooldowns))if(v.until<=view.day)delete m.cooldowns[k];
 for(const o of list(view.recentOutcomes)){
  if(o.actor!==a.id||!requestId(o.requestId)||m.seen.includes(o.requestId))continue;
  if(o.actor===a.id&&o.ok&&o.result?.type==='arrived'&&id(o.result.site)&&int(o.endDay,0,view.day)&&(!m.sites[o.result.site]||m.sites[o.result.site].lastDay<o.endDay)){const old=m.sites[o.result.site];m.sites[o.result.site]={visits:(old?.visits??0)+1,lastDay:o.endDay,roads:old?.roads??[]};}
  const c=Object.hasOwn(m.commits,o.requestId)?m.commits[o.requestId]:null,r=o.result??{},failed=o.ok!==true||typeof r.type==='string'&&r.type.includes('interrupted')||r.type==='work-partial'&&num(r.days)===0||r.type==='sought'&&!list(r.matches).length||r.type==='prospecting'&&r.found===false;
  if(c&&failed)cooldown(m,c.action,view.day,String(o.reason??r.reason??r.type??'not completed').slice(0,120),['seek','prospect'].includes(c.action.kind)?30:7);
  if(c&&r.type==='breakthrough'&&r.success===false)cooldown(m,c.action,view.day,'Observed unsuccessful breakthrough.',7);
  m.seen.push(o.requestId);
 }
 for(const w of list(view.enterprise?.workshops))if(w.owner===a.id&&id(w.id)&&id(w.site))m.assetSites[w.id]={site:w.site,day:view.day};trim(m.assetSites,64,v=>v.day);
 m.seen=m.seen.slice(-MAX_RECORDS);m.observedDay=view.day;m.observedRevision=view.revision;trim(m.sites,MAX_SITES,v=>v.lastDay);return m;
}
/**
 * Reconstruct advisory goals/cooldowns/known journeys from the SAME durable
 * canonical campaign, not a mutable session sidecar. Caller supplies the
 * actor-scoped history projection, never the raw world or other actor.
 */
export function reconstructRivalMemory(view,history){
 const a=requireProjection(view);
 if(!rec(history)||history.actor!==a.id||history.revision!==view.revision||history.day!==view.day||
 !Array.isArray(history.decisions)||!Array.isArray(history.outcomes)||!Array.isArray(history.assets)||
 history.decisions.length>512||history.outcomes.length>512||history.assets.length>512)throw Error('Actor history does not match current projection.');
 const m=newRivalMemory(a.id),decisions=new Map();
 m.source='canonical-history';m.observedRevision=view.revision;m.observedDay=view.day;
 const addSite=(site,day,visit=true)=>{if(!id(site)||!int(day,0,view.day))return;const prior=m.sites[site];m.sites[site]={visits:Math.max(1,(prior?.visits??0)+(visit?1:0)),lastDay:Math.max(day,prior?.lastDay??0),roads:prior?.roads??[]};};
 if(id(a.traits?.homeSite))addSite(a.traits.homeSite,Math.max(0,Math.min(view.day,a.bornAt??0)));
 for(const d of history.decisions){
  if(!rec(d)||!requestId(d.requestId)||!rec(d.action)||typeof d.action.kind!=='string'||d.receipt?.actor!==a.id||d.receipt.queued?.kind!==d.action.kind||!int(d.expectedRevision,0,view.revision)||!int(d.receipt.queued?.startDay,0,view.day)||decisions.has(d.requestId))throw Error('Invalid or foreign decision in actor history.');
  decisions.set(d.requestId,d);
  setCommit(m.commits,d.requestId,{action:clone(d.action),day:d.receipt.queued.startDay,site:null});
 }
 let previous=null;const seen=new Set();
 for(const o of sorted(history.outcomes,(x,y)=>(x.endDay??0)-(y.endDay??0)||cmp(x.requestId,y.requestId))){
  if(!rec(o)||o.actor!==a.id||!requestId(o.requestId)||seen.has(o.requestId)||!int(o.endDay,0,view.day)||typeof o.ok!=='boolean')throw Error('Invalid or foreign outcome in actor history.');
  seen.add(o.requestId);const r=o.result??{},d=decisions.get(o.requestId);
  if(o.ok&&r.type==='arrived'&&id(r.site)){
   addSite(r.site,o.endDay);
   // Two successive actually completed journeys establish a known route
   // between those observed stops. No inferred first leg from a truncated log.
   if(previous&&previous!==r.site&&m.sites[previous]){
    m.sites[previous].roads=[...new Set([...m.sites[previous].roads,r.site])].slice(-24);
    m.sites[r.site].roads=[...new Set([...m.sites[r.site].roads,previous])].slice(-24);
   }
   previous=r.site;
  }
  const failed=!o.ok||typeof r.type==='string'&&r.type.includes('interrupted')||r.type==='work-partial'&&num(r.days)===0||r.type==='sought'&&!list(r.matches).length||r.type==='prospecting'&&r.found===false;
  if(d&&(failed||r.type==='breakthrough'&&r.success===false)){
   const wait=['seek','prospect'].includes(d.action.kind)?30:7;
   if(o.endDay+wait>view.day)cooldown(m,d.action,o.endDay,String(o.reason??r.reason??r.type??'not completed').slice(0,120),wait);
  }
  m.seen.push(o.requestId);
 }
 for(const w of history.assets){
  if(!rec(w)||!id(w.id)||!id(w.site)||!int(w.openedAt,0,view.day)||Object.hasOwn(m.assetSites,w.id)||Object.keys(w).some(k=>!['id','site','openedAt'].includes(k)))throw Error('Unexpected data in own static asset history.');
  m.assetSites[w.id]={site:w.site,day:w.openedAt};
 }
 const here=localSite(view);if(here){addSite(here,view.day,false);m.lastSite=here;}
 m.seen=m.seen.slice(-MAX_RECORDS);trim(m.sites,MAX_SITES,v=>v.lastDay);trim(m.commits,MAX_RECORDS,v=>v.day);trim(m.assetSites,64,v=>v.day);
 return m;
}
export function recordRivalCommit(memory,view,decision,receipt,key){
 const a=requireProjection(view),m=readMemory(memory,a.id);
 if(!requestId(key)||decision?.status!=='action'||!rec(decision.action)||receipt?.actor!==a.id||receipt.queued?.kind!==decision.action.kind||receipt.revision!==view.revision+1)throw Error('Rival commitment does not match actual accepted receipt.');
 setCommit(m.commits,key,{action:clone(decision.action),day:view.day,site:localSite(view)});m.goal=decision.goal;
 trim(m.commits,MAX_RECORDS,v=>v.day);return m;
}
function marketBasket(view,desired,reserveCoin=0){
 const a=ownActor(view),market=view.society?.opportunities?.market;if(!market)return null;
 const goods={food:0,water:0};let bill=0;
 for(const k of ['food','water','materials','essence']){
  const want=Math.max(0,Math.ceil(desired[k]??0)-num(a.inventory[k])),available=num(market.available?.[k]),price=market.prices?.[k];
  if(!want)continue;
  if(!int(price,1)||available<want||want>1000)return null;
  goods[k]=want;bill+=want*price;
 }
 if(!Object.values(goods).some(Boolean)||!int(bill,1)||a.inventory.coin-bill<reserveCoin)return null;
 return {kind:'basket',...goods};
}
function affordableRecovery(view,limit){
 const a=ownActor(view);for(let n=Math.min(90,limit);n>ration(a);n--){const b=marketBasket(view,{food:n+1,water:n+1});if(b)return b;}return null;
}
function costsOf(pre){
 const c=pre?.costs??pre?.cost??{};return {coin:num(c.coin)+num(pre?.coinPerDay)*num(pre?.duration),food:num(c.food),water:num(c.water),materials:num(c.materials),essence:num(c.essence)};
}
const paidKinds=new Set(['work','apprentice','sect-duty']);
function safeDuration(view,action,pre){
 const a=ownActor(view),d=pre.duration;
 if(!int(d,1,36500))return false;
 if(action.kind==='travel'&&strongClanLeader(view)&&!strongClanAllows(view,action,pre))return false;
 if(paidKinds.has(action.kind))return d<=a.energy;
 if(action.kind==='clan-mission-provision'&&strongClanLeader(view))return ['food','water'].every(k=>a.inventory[k]+num(pre.quote?.provided?.[k])>=d);
 if(action.kind==='sect-recovery')return d<=7&&pre.sect===a.faction&&pre.estimated?.ok===true&&['food','water'].every(k=>int(pre.estimated.shortage?.[k],0,d)&&a.inventory[k]+pre.estimated.shortage[k]>=d);
 if(action.kind==='respond-rivalry'&&action.stance==='withdraw')return d===1&&a.hp-3*(Math.max(0,1-a.inventory.food)+Math.max(0,1-a.inventory.water))>12;
 if(action.kind==='draw-water')return a.inventory.food>=1&&a.inventory.water+num(action.amount)>=1;
 if(action.kind==='basket'){
  const x=action;return view.world.age<16||a.inventory.food+num(x.food)>=1&&a.inventory.water+num(x.water)>=1;
 }
 if(view.world.age<12&&action.kind==='rest'&&a.traits?.familySupport===true)return true;
 const cost=costsOf(pre);
 return a.inventory.food>=d+cost.food&&a.inventory.water>=d+cost.water&&a.inventory.coin>=cost.coin;
}
function prepareSupplyFor(view,action,pre,reserveRations=0){
 if(paidKinds.has(action.kind)||action.kind==='basket'||!int(pre?.duration,1,36500))return null;
 const c=costsOf(pre),n=pre.duration+1+reserveRations;
 return marketBasket(view,{food:n+c.food,water:n+c.water,materials:c.materials,essence:c.essence},c.coin);
}
function profile(v){
 const a=ownActor(v),origin=a.traits?.origin??'unknown';
 // Stable starting bias, not knowledge of the other protagonist. All profiles
 // may adapt to local means and failures. The merchant origin favors a forge.
 return origin==='merchant'?{id:'merchant-forge',discipline:'craft',skill:'craft',capital:80,name:'Oficina do Horizonte'}:{id:'artisan-lineage',discipline:'craft',skill:'craft',capital:65,name:'Oficina das Nuvens'};
}
function ownWorkshops(v){const a=ownActor(v);return list(v.enterprise?.workshops).filter(w=>w.owner===a.id&&w.stock&&w.site===localSite(v));}
function ownSectNearby(v){const loc=localSite(v);return list(v.society?.institutions).filter(t=>t.kind==='sect'&&t.site===loc&&t.status==='active');}
function nextExam(v){const aid=ownActor(v).id;return sorted(list(v.admissions?.applications).filter(o=>(o.actor===aid||o.examiner===aid&&o.npcCandidate===true)&&o.status==='scheduled'&&int(o.examDay,v.day)),(a,b)=>a.examDay-b.examDay||cmp(a.id,b.id)).map(o=>({...o,role:o.actor===aid?'candidate':'examiner'}))[0];}
function knownContact(v,k){return id(k)&&Object.hasOwn(v.society?.contacts??{},k);}
function anchor(person,aid){return person&&id(person.id)&&person.id!==aid;}
export function rankRivalCandidates(view,{memory=null}={}){
 const a=requireProjection(view),m=observed(view,memory),p=profile(view),strong=strongClanLeader(view),age=num(view.world.age),day=view.day,inv=a.inventory,site=localSite(view);
 if(!a.alive||!view.needsDecision||!site||a.travel)return {memory:m,profile:p.id,goal:'indisponível',candidates:[]};
 const candidates=[],seen=new Set(),exam=nextExam(view),horizon=exam?exam.examDay-day:36500,examReserve=exam&&horizon>0&&horizon<=30?Math.max(1,num(exam.examDuration))+1:0;
 function add(action,score,goal,reason,{ignoreCooldown=false}={}){
  if(!rec(action)||typeof action.kind!=='string'||action.days!==undefined&&!int(action.days,1,36500))return;
  const key=JSON.stringify(action);
  if(!ignoreCooldown&&m.cooldowns[actionKey(action)]?.until>day)return;
  if(seen.has(key)){if(strong){const prior=candidates.find(c=>JSON.stringify(c.action)===key);if(prior&&score>prior.score)Object.assign(prior,{score,goal,reason});}return;}
  seen.add(key);candidates.push({action,score,goal,reason});
 }
 const buy=(desired,score,goal,reason,reserveCoin=0)=>{const x=marketBasket(view,desired,reserveCoin);if(x)add(x,score,goal,reason);};
 const opportunities=view.society?.opportunities??{},jobs=list(opportunities.jobs).filter(j=>num(j.daily?.food)>=1&&num(j.daily?.water)>=1&&num(j.daily?.coin??j.coinWage)>=0);
 const energyReserve=exam&&horizon<=30?Math.max(20,num(exam.examDuration)+10):12;
 const dailyLimit=Math.min(30,Math.max(1,a.energy-energyReserve),Math.max(1,horizon));
 const livelihoodNeed=inv.coin<p.capital||ration(a)<7;
 if(age<12){
  if(age>=10&&a.energy>=18)for(const o of list(opportunities.apprenticeships))add({kind:'apprentice',mentor:o.mentor,days:Math.min(14,dailyLimit)},900,'infância e formação','Aprender de tutor conhecido com ração real.');
  if(a.traits?.familySupport===true)add({kind:'rest',days:Math.min(7,Math.max(1,horizon))},600,'infância e saúde','Viver sob apoio familiar já representado.');
  return {memory:m,profile:p.id,goal:'infância',candidates:sorted(candidates,(x,y)=>y.score-x.score||cmp(JSON.stringify(x.action),JSON.stringify(y.action)))};
 }
 if(exam){
  if(horizon===0)add({kind:exam.role==='examiner'?'examine-recruit':'take-exam',application:exam.id},strong?2500:1500,'admissão','Comparecer no dia efetivamente reservado.',{ignoreCooldown:true});
  else if(horizon<=30&&(ration(a)<examReserve||exam.role==='candidate'&&inv.materials<1)){const target=Math.max(examReserve+1,ration(a));buy({food:target,water:target,...(exam.role==='candidate'?{materials:1}:{})},1120,'admissão','Reservar provisões e material uma vez; não recomprar diariamente uma refeição já consumida.');}
 }
 for(const r of list(view.admissions?.seats).filter(r=>r.actor===a.id&&r.status==='reserved'&&r.expires>day)){
  if(inv.materials<1)buy({food:2,water:2,materials:1},1130,'admissão','Pagar contribuição de ingresso da vaga efetivamente oferecida.');
  else add({kind:'accept-admission',seat:r.id},1200,'admissão','Aceitar vaga própria reservada; não há filiação automática.');
 }
 for(const o of list(view.admissions?.offers).filter(o=>o.student===a.id&&o.status==='offered'&&o.expires>day)){
  if(horizon>=o.days&&inv.coin>=o.days*o.coinPerDay)add({kind:'accept-mentor',offer:o.id},1000,'mentoria','Cumprir formação realmente oferecida e remunerada.');
 }
 // Only a received, unexpired offer from a physically observed person may
 // trigger a response. Identity ('p') by itself is never a feud; remote
 // contacts and concealed opponent skill/health are not consulted.
 for(const o of list(view.progression?.contests).filter(o=>o.to===a.id&&o.status==='offered'&&o.expiry>day&&o.site===localSite(view)&&id(o.id)&&Object.hasOwn(discSkill,o.discipline))){
  const other=list(view.world.actors).find(person=>person.id===o.from&&int(person.rank,0,8));
  if(!other||view.world.age<18||horizon<1)continue;
  const skill=num(a.skills[discSkill[o.discipline]]),enemy=typeof other.relation==='number'&&Number.isFinite(other.relation)&&other.relation<-5;
  if(o.stake==='hostile'&&a.energy>=5){
   const engage=enemy&&a.hp>=Math.max(80,a.maxHp*0.8)&&a.energy>=40&&a.rank>=other.rank+1&&skill>=2&&ration(a)>=2;
   add({kind:'respond-rivalry',offer:o.id,stance:engage?'engage':'withdraw'},engage?1145:1160,'rivalidade',engage?'Aceitar o desafio hostil já recebido, com vantagem visível e reserva própria; o resultado não é garantido.':'Recusar confronto hostil real, preservando a vida e recursos.');
  }else if(['friendly','recognition'].includes(o.stake)&&a.hp>=75&&a.energy>=35&&a.rank>=other.rank&&skill>=2&&ration(a)>=2){
   add({kind:'accept-contest',offer:o.id},860,'reconhecimento','Competição local voluntária para reconhecimento, sem transferência de propriedade ou autoridade.');
  }
 }
 // Physiology is a priority barrier, not a grant of food, healing or time.
 const recovery=opportunities.sectRecovery;
 if(a.faction&&recovery?.eligible===true&&recovery.sect===a.faction&&recovery.action?.kind==='sect-recovery'&&int(recovery.action.days,1,7)&&recovery.action.days<=horizon&&!examReserve){
  const x=recovery.action;
  add({kind:'sect-recovery',days:x.days,...(id(x.authorization)?{authorization:x.authorization}:{})},1150,'saúde','Usar recuperação efetivamente adquirida e oferecida pela instituição; o motor revalida tesouraria, vínculo e provisões.');
 }
 if(a.hp<75||a.energy<32){
  const need=Math.min(30,Math.max(7,Math.ceil((Math.max(65,a.maxEnergy-20)-a.energy)/2),a.maxHp-a.hp),Math.max(1,horizon)),n=Math.min(need,Math.max(0,ration(a)-examReserve));
  if(n>0)add({kind:'rest',days:n},1100,'saúde','Recuperar com os dias e rações que realmente possui.');
  if(n<need){const x=examReserve?marketBasket(view,{food:need+examReserve+1,water:need+examReserve+1}):affordableRecovery(view,need);if(x)add(x,1090,'saúde','Comprar a recuperação que pode realmente custear, mesmo parcial.');}
 }
 if(ration(a)<2){
  buy({food:10,water:10},a.energy<32||!jobs.length?790:250,'sustento','Reservar as próximas refeições quando o trabalho com ração não basta.');
  if(inv.food>0&&inv.water<1&&view.communalWater?.allowed&&view.communalWater.available>0)add({kind:'draw-water',amount:Math.min(8,view.communalWater.available)},800,'sustento','Usar acesso comunal observado, respeitando reserva.');
 }
 const skill=p.skill,level=num(a.skills[skill]),pathProgress=d=>a.cultivation?.[d]??view.society?.cultivation?.[d]??{days:0,insight:0},craftProgress=pathProgress(p.discipline);
 const discipline=num(craftProgress.insight)>0?p.discipline:sorted(Object.keys(discSkill).filter(d=>num(pathProgress(d).insight)>0&&num(a.skills[discSkill[d]])>=a.rank+1),(u,v)=>num(pathProgress(v).days)-num(pathProgress(u).days)||cmp(u,v))[0]??p.discipline,c=pathProgress(discipline),cultivationLevel=num(a.skills[discSkill[discipline]]),need=rankReq(a.rank);
 const workshops=ownWorkshops(view),nearSects=ownSectNearby(view),knownSects=list(view.admissions?.institutions);
 const matureWorkshop=workshops.some(w=>num(w.accounts?.revenue)>=70),cultivationScore=a.rank===0?950:matureWorkshop?1020:!Object.keys(m.assetSites).length&&num(view.enterprise?.market?.competition?.availableLots)>0?760:840;
 const workBase=exam&&horizon>0&&horizon<=30?1010:livelihoodNeed?620:280;
 for(const j of jobs)if(a.energy>=13&&(!examReserve||a.energy>=energyReserve+1)){
  const wage=num(j.daily?.coin??j.coinWage),same=j.skill===skill;
  add({kind:'work',profession:j.profession,days:dailyLimit},workBase+wage*8+(same?26:0),'sustento e capital','Ofício local paga salário e subsistência por dia produtivo.');
 }
 for(const o of list(opportunities.apprenticeships))if(a.energy>=15&&(!examReserve||a.energy>=energyReserve+1)){
  const d=Math.min(dailyLimit,Math.max(1,num(o.neededDays)-num(o.progress)));
  add({kind:'apprentice',mentor:o.mentor,days:d},workBase+70+(o.skill===skill&&level<2?240:0),'formação profissional','Aprendizado local depende de mestre e dias efetivos.');
 }
 // Accepted membership creates obligations and a distinct publicly
 // observed subsidized route. Service wages belong to the sect, not actor.
 for(const duty of list(opportunities.sectDuties).filter(d=>d.member===true&&d.sect===a.faction)){
  if(a.energy<16)continue;const credit=num(duty.credit),budget=Math.min(14,Math.max(1,a.energy-12),Math.max(1,horizon));
  if(credit<14&&(inv.coin>=30||ration(a)>=7))for(const service of list(duty.service)){
   const x=service.action;if(x?.kind==='sect-duty'&&x.track==='service'&&id(x.mentor)&&typeof x.profession==='string'&&num(service.rations?.food)>=1&&num(service.rations?.water)>=1)add({...clone(x),days:Math.min(7,budget,14-credit)},(credit<7?1060:910)+num(service.treasuryWage),'serviço de linhagem','Cumprir serviço aceito, gerar crédito e sustento reais; salário vai à instituição.');
  }
  const study=duty.study?.action,progress=pathProgress(duty.discipline),remaining=Math.max(0,need-num(progress.days));
  if(study?.kind==='sect-duty'&&study.track==='study'&&credit>0&&remaining>0&&id(study.mentor))add({...clone(study),days:Math.min(credit,budget,remaining)},1050,'estudo da linhagem','Usar crédito de serviço e provisões reais da casa para estudo, não ganho automático.');
 }
 // First formation and breakthrough form a real multistep goal. Do not
 // silently proclaim success when an action was merely accepted.
 if(a.rank===0&&level<2){
  if(inv.materials<1)buy({food:Math.max(2,ration(a)),water:Math.max(2,ration(a)),materials:1},880,'fundamentos','Adquirir material de estudo real.');
  else add({kind:'study',skill},960,'fundamentos','Formação independente em ofício antes da prática avançada.');
 }
 if(a.rank<8&&cultivationLevel>=a.rank+1&&num(c.insight)>0){
  const remaining=Math.max(0,need-num(c.days)),d=Math.min(30,remaining,Math.max(1,horizon));
  const essence=(a.rank+1)*(d?Math.ceil(d/30):2);
  if(inv.essence<essence)buy({food:Math.max(2,ration(a)),water:Math.max(2,ration(a)),essence},cultivationScore+5,'cultivo','Obter essência material para a próxima etapa, sem presumir avanço.');
  else if(remaining>0)add({kind:'cultivate',discipline,days:d},cultivationScore,'cultivo','Completar a prática ainda exigida e enfrentar o tempo real.');
  else add({kind:'breakthrough',discipline},cultivationScore+20,'cultivo','Tentar transformação real; avaliação e risco pertencem ao motor.');
 }
 // Acquired methods matter; practice is a canonical way to build new
 // understanding instead of forcing solitary retries.
 for(const method of list(view.progression?.methods).filter(o=>o.owner===a.id&&Object.hasOwn(discSkill,o.discipline))){const progress=pathProgress(method.discipline),d=Math.min(28,Math.max(0,need-num(progress.days)),Math.max(1,horizon));if(d>0&&a.rank<8&&num(a.skills[discSkill[method.discipline]])>=a.rank+1){const essence=Math.ceil(d/14)*(a.rank+1);if(inv.essence<essence)buy({food:2,water:2,essence},880,'prática de método','Reunir meio real para técnica aprendida.');else add({kind:'practice-method',method:method.id,days:d},900+(matureWorkshop?130:0),'prática de método','Aplicar método próprio aprendido e registrar prática efetiva.');}}
 // Rank-one rival chooses a new physical center BEFORE tying up local
 // capital, so exploration is not dominated by an unchanged village loop.
 const hubCount=Object.keys(m.sites).filter(k=>k.endsWith('-d0-v0')).length,knownAssets=Object.keys(m.assetSites).length;
 const explorationWanted=a.rank===1&&!a.faction&&!nearSects.length&&hubCount<2&&(!workshops.length||matureWorkshop)&&(!knownAssets||matureWorkshop||inv.coin>=80);
 if(explorationWanted){
  const routes=list(view.world.routes).filter(r=>int(r.days,1)&&r.kind!=='world-gate'&&id(r.toSite??r.to));
  // A concrete quest is not novelty tourism. If a center is visible, stay
  // on that target; absence of 2 days' rations does not justify leaving in
  // the opposite direction simply because a side road is one day shorter.
  const centers=routes.filter(r=>typeof r.name==='string'&&r.name.startsWith('Centro')||(r.toSite??r.to).endsWith('-v0'));
  const currentHub=view.world.site?.kind==='hub'||site.endsWith('-v0');
  const backtrack=routes.filter(r=>Object.hasOwn(m.sites,r.toSite??r.to));
  const pool=centers.length?centers:!currentHub&&backtrack.length?backtrack:routes;
  const candidate=sorted(pool,(x,y)=>{
   const u=x.toSite??x.to,v=y.toSite??y.to;
   if(!currentHub&&!centers.length&&backtrack.length)return (m.sites[u]?.lastDay??0)-(m.sites[v]?.lastDay??0)||x.days-y.days||cmp(u,v);
   const novelty=(m.sites[u]?1:0)-(m.sites[v]?1:0);
   return novelty||Number(!u.endsWith('-d0-v0'))-Number(!v.endsWith('-d0-v0'))||x.days-y.days||cmp(u,v);
  })[0];
  if(candidate){const to=candidate.toSite??candidate.to,score=(centers.length?940:820);
   if(ration(a)<candidate.days)buy({food:candidate.days+1,water:candidate.days+1},score+5,'exploração','Preparar água e comida para o centro escolhido; trabalhar antes da partida se necessário.');
   else add({kind:'travel',to},score,'exploração','Investigar centro visível ou retornar por caminho já percorrido, sem desvio arbitrário de objetivo.');
  }
 }
 // Institutional intent is bounded by actual local observation and published
 // windows, not by guessing remote sect IDs or repeating opaque previews.
 if(a.rank>=1&&!a.faction){
  for(const t of nearSects){
   const k=knownSects.find(z=>z.institution===t.id),leader=list(view.society.localPeople).find(n=>n.id===t.leader);
   if(!leader||!anchor(leader,a.id))continue;
   if(!knownContact(view,t.leader))add({kind:'talk',target:t.leader,topic:'Quero compreender os ensinamentos e deveres desta casa.'},985,'busca de linhagem','Conhecer a liderança aqui presente, antes de pedir ingresso.');
   else if(!k?.known||(!list(k?.opportunities).length&&k?.mode==='periodic'))add({kind:'inquire-admission',institution:t.id},930,'busca de linhagem','Pedir pessoalmente regras e calendário da instituição.');
   if(k?.known){
    const active=list(view.admissions?.applications).some(o=>o.actor===a.id&&o.institution===t.id&&['scheduled','in-progress','passed'].includes(o.status));
    if(active)continue;
    if(list(k.opportunities).some(o=>o.open))add({kind:'apply-admission',institution:t.id,tier:'outer',route:'ceremony'},980,'admissão','Solicitar candidatura durante anúncio conhecido.');
    if(k.mode==='sponsored'||k.mode==='closed'){
     const sponsor=list(view.admissions?.sponsors).find(z=>z.institution===t.id&&z.actor===a.id&&int(z.consentedAt,0,day)&&day-z.consentedAt<=365);
     const d=list(view.admissions?.demonstrations).find(v=>v.mentor===leader.id&&v.status==='completed');
     if(!sponsor&&d&&num(leader.relation)>=25)add({kind:'seek-sponsorship',institution:t.id,sponsor:leader.id,tier:'outer'},925,'busca de linhagem','Solicitar recomendação sustentada pela prática e vínculo observado.');
     else if(inv.materials<1&&!d)buy({food:2,water:2,materials:1},870,'busca de linhagem','Adquirir material de demonstração para liderança conhecida.');
     else if(inv.materials>=1&&(!d||num(leader.relation)<25)&&list(view.admissions?.demonstrations).filter(v=>v.mentor===leader.id&&v.status==='completed'&&v.lastAttendedDay>=day-180).reduce((n,v)=>n+num(v.attendedDays),0)<42)add({kind:'demonstrate-skill',mentor:leader.id,skill:'cultivation',days:14},875,'busca de linhagem','Demonstrar capacidade real ao mestre conhecido; sem prometer aceitação.');
     if(sponsor)add({kind:'apply-admission',institution:t.id,tier:'outer',route:'recommendation'},975,'admissão','Usar recomendação efetivamente registrada.');
    }
   }
  }
 }
 // Mentoring creates an alternative to repeated solitary training. A
 // demonstration and actual earned offer are required by the engine.
 if(a.rank>=1&&(!a.faction||!list(view.progression?.methods).length))for(const person of list(view.society?.localPeople).filter(n=>anchor(n,a.id)&&n.rank>=1)){
  if(!knownContact(view,person.id)){add({kind:'talk',target:person.id,topic:'Gostaria de aprender sobre seu caminho.'},865,'mentoria','Criar contato real com mestre local.');continue;}
  const d=list(view.admissions?.demonstrations).find(z=>z.mentor===person.id&&z.skill==='cultivation'&&z.status==='completed');
  if(inv.materials<1&&!d)buy({food:2,water:2,materials:1},838,'mentoria','Adquirir material de demonstração próximo ao mestre observado.');
  else if(inv.materials>=1&&(!d||num(person.relation)<25)&&list(view.admissions?.demonstrations).filter(v=>v.mentor===person.id&&v.status==='completed'&&v.lastAttendedDay>=day-180).reduce((n,v)=>n+num(v.attendedDays),0)<42)add({kind:'demonstrate-skill',mentor:person.id,skill:'cultivation',days:14},845,'mentoria','Demonstrar uma competência observável.');
  else if(d){add({kind:'request-mentor',mentor:person.id,skill:'cultivation',days:14,transmission:'method'},830,'mentoria','Solicitar método após demonstração; consentimento e meios são verificados.');}
 }
 // Deliberate investment instead of endless wage farming. Existing shop
 // remains real property with finite finished goods, wear, inputs and demand.
 if(age>=16&&(a.rank>=1||level>=2&&num(craftProgress.insight)===0)&&!workshops.length&&inv.coin>=44&&!Object.keys(m.assetSites).length){
  if(inv.materials<14)buy({food:Math.max(8,ration(a)),water:Math.max(8,ration(a)),materials:14},800,'empresa','Comprar capital material para oficina própria.',30);
  else if(num(view.enterprise?.market?.competition?.availableLots)>0)add({kind:'open-workshop',name:p.name,craft:'pottery',tenure:'own'},820,'empresa','Investir capital em oficina de propriedade real, não arrendamento forçado.');
 }
 // Return to a remembered asset only by an actually visible direct road when
 // no current institutional objective requires remaining. Never inspect remote stock.
 if(!workshops.length&&!nearSects.length&&Object.keys(m.assetSites).length&&(hubCount>=2||a.rank>=2))for(const path of list(view.world.routes)){const to=path.toSite??path.to;if(Object.values(m.assetSites).some(z=>z.site===to))add({kind:'travel',to},830,'empresa','Voltar fisicamente ao ativo anteriormente observado.');}
 for(const w of workshops){
  const craft=w.craft,market=view.enterprise?.market,finished=num(w.finished?.[craft]),inputPer=craft==='tools'?2:1;
  if(finished>0&&num(market?.orders?.[craft])>0)add({kind:'sell-goods',workshop:w.id,amount:Math.min(1000,finished)},955,'empresa','Vender bens realmente produzidos ao comprador local.');
  const price=Math.max(1,num(market?.inputPrice)),workingCapital=price*10;
  if(num(w.accounts?.revenue)>0&&w.stock.coin>=workingCapital+15&&inv.coin<120)add({kind:'withdraw-workshop',workshop:w.id,resource:'coin',amount:Math.min(50,w.stock.coin-workingCapital)},860,'empresa','Retirar excedente após vendas, deixando capital de giro para nova produção.');
  if(w.condition<20&&w.stock.materials>=2)add({kind:'repair-workshop',workshop:w.id},905,'empresa','Manter o espaço de produção em condição física.');
  if(w.status==='paused'&&w.tenure==='lease'&&w.stock.coin>=12)add({kind:'renew-lease',workshop:w.id},900,'empresa','Renovar contrato existente com recursos reais.');
  if(w.stock.materials>=inputPer&&w.condition>=2&&w.status==='active'&&a.energy>=20){
   const days=Math.min(10,Math.floor(w.stock.materials/inputPer),Math.floor(w.condition/(craft==='tools'?3:2)),Math.floor((a.energy-12)/2),Math.max(1,horizon));
   if(days>0)add({kind:'produce-workshop',workshop:w.id,days},940,'empresa e formação','Produção de vários dias com desgaste e insumos reais.');
  }
  if(w.stock.materials<10){
   if(inv.materials>(exam?1:0))add({kind:'fund-workshop',workshop:w.id,resource:'materials',amount:Math.min(14-w.stock.materials,inv.materials-(exam?1:0))},930,'empresa','Transferir matéria-prima existente para custódia da oficina.');
   else if(w.stock.coin>=price&&num(market?.inputPrice)>0)add({kind:'buy-input',workshop:w.id,amount:Math.min(14,Math.floor(w.stock.coin/price))},925,'empresa','Comprar insumo com o próprio caixa antes de sacar fundos.');
   else if(inv.coin>=90&&w.stock.coin<workingCapital)add({kind:'fund-workshop',workshop:w.id,resource:'coin',amount:Math.min(workingCapital-w.stock.coin,inv.coin-60)},915,'empresa','Capitalizar oficina somente para a próxima produção, sem gastar a reserva pessoal mínima.');
  }
 }
 // Independent ambition after sufficient development, not instant world
 // conquest. Admission relationship and political authority remain canonical.
 // RED in natural play: failed first breakthrough consumed the only insight.
 // Recover via a real second productive evidence class (workshop) or a
 // different studied foundation, rather than repeating futile wage farming.
 if(a.rank===0&&level>=2&&num(craftProgress.insight)===0&&num(pathProgress('spirit').insight)===0&&num(a.skills.cultivation)<2){
  if(inv.materials>=1)add({kind:'study',skill:'cultivation'},810,'reorientação após falha','Aprender fundamento alternativo para recuperar possibilidade real de cultivo.');
  else buy({food:2,water:2,materials:1},815,'reorientação após falha','Comprar material de estudo após tentativa fracassada.');
 }
 if(a.rank>=2&&!a.faction&&age>=18){
  if(inv.materials>=8&&inv.coin>=12&&ration(a)>=34&&inv.essence>=2)add({kind:'found-sect',name:'Casa do Horizonte Interior',discipline},825,'fundação de linhagem','Fundar tradição própria somente quando estágio, idade e bens existem.');
  else if(inv.coin>=80)buy({food:34,water:34,materials:8,essence:2},770,'fundação de linhagem','Reunir meios para fundação física.',12);
 }
 if(a.rank>=2&&view.governance?.authority===a.faction&&nearSects.some(t=>t.id===a.faction&&t.leader===a.id)){
  for(const person of list(view.society?.localPeople).filter(n=>anchor(n,a.id)&&!n.faction&&knownContact(view,n.id)&&num(n.relation)>=25))add({kind:'invite-recruit',target:person.id},880,'instituição e influência','Convidar pessoa conhecida; consentimento, exame e vaga ainda serão verificados.');
  for(const app of list(view.admissions?.applications).filter(o=>o.examiner===a.id&&o.npcCandidate===true))if(app.status==='scheduled'&&app.examDay===day)add({kind:'examine-recruit',application:app.id},1190,'instituição e influência','Avaliar candidato presente e compromissos do calendário.');else if(app.status==='passed')add({kind:'grant-admission',application:app.id},1080,'instituição e influência','Oferecer vaga real após avaliação.');
  const local=nearSects.find(t=>t.id===a.faction);
  if(num(local.treasury?.food)>=60)for(const partner of list(view.governance?.localPartners).filter(t=>!list(view.governance?.compacts).some(c=>c.status==='active'&&[c.from,c.to].includes(t.id))))add({kind:'offer-compact',institution:partner.id,resource:'food',amount:6,months:3},830,'instituição e influência','Negociar pacto local com contrapartida de bens efetivos.');
 }
 const observations=list(view.genre?.record?.observations).filter(o=>o.site===site),lastObs=observations.at(-1);
 if(a.rank>=1&&view.genre?.id==='xuanhuan'){
  if(view.genre.actions?.includes('scan-vein')&&!lastObs)add({kind:'scan-vein'},810,'investigação material','Observar ressonância local desta cosmologia antes de usar técnicas.');
  else if(lastObs?.grade>=2&&level>=2&&inv.essence<2*(a.rank+1)&&inv.materials>=3&&inv.water>=1)add({kind:'refine-crystal'},830,'investigação material','Refinar veio realmente identificado, consumindo insumos físicos.');
 }
 if(a.rank>=1&&view.genre?.id==='xianxia'){
  if(view.genre.actions?.includes('observe-cycle')&&!lastObs)add({kind:'observe-cycle'},780,'investigação espiritual','Registrar um ciclo local sem presumir fonte ativa.');
  else if(lastObs?.active&&lastObs.cycle===Math.floor(day/91)&&level>=2&&inv.essence<2*(a.rank+1)&&inv.materials>=1&&inv.water>=2)add({kind:'distill'},830,'investigação espiritual','Utilizar uma fonte efetivamente observada no ciclo ativo.');
 }
 if(ration(a)>0&&a.energy<a.maxEnergy-12)add({kind:'rest',days:Math.min(14,ration(a),Math.max(1,horizon))},400,'recuperação','Recuperar energia sem dias ou recursos inventados.');
 // Waiting is legitimate for a real scheduled obligation, never an
 // unconditional substitute for unimplemented plans.
 if(exam&&horizon>0&&ration(a)>0)add({kind:'live',days:Math.min(horizon,ration(a),30)},200,'aguardar exame','Esperar somente por compromisso agendado de fato.');
 if(strong)for(const c of rankStrongClanCandidates(view,m))add(c.action,c.score,c.goal,c.reason);
 const ordered=sorted(strong?candidates.filter(c=>strongClanAllows(view,c.action)):candidates,(x,y)=>y.score-x.score||cmp(JSON.stringify(x.action),JSON.stringify(y.action)));
 return {memory:m,profile:strong?'strong-clan':p.id,goal:ordered[0]?.goal??'sem decisão viável',candidates:ordered};
}
/**
 * Emergency actions are considered only when no safe ordinary plan was
 * admitted. Hunger/danger remain real: a conservative HP floor is required,
 * no meal/energy is invented, any extraction is only an actual engine result.
 */
function emergencyChoices(view,m){
 const a=ownActor(view),inv=a.inventory,site=localSite(view),out=[];
 if(view.world.age<12||!a.alive||!site||a.travel||a.hp<=15)return out;
 const add=(action,why)=>{if(!m.cooldowns[actionKey(action)])out.push({action,goal:'resgate material',reason:why});};
 if(a.energy>=10)for(const j of list(view.society?.opportunities?.jobs).filter(j=>num(j.daily?.food)>=1&&num(j.daily?.water)>=1&&num(j.daily?.coin)>0).sort((x,y)=>num(y.daily?.coin)-num(x.daily?.coin)))add({kind:'work',profession:j.profession,days:Math.min(5,Math.max(1,a.energy-4))},'Trabalho remunerado por vários dias pode criar reserva suficiente para recuperação, preservando energia mínima.');
 if(inv.water<3&&a.energy>=1&&view.communalWater?.allowed===true&&num(view.communalWater.available)>0)add({kind:'draw-water',amount:Math.min(8,view.communalWater.available)},'Buscar água local disponível apesar da falta de alimento; a perda de saúde continua real.');
 const deposits=list(view.gathering?.deposits).filter(d=>d.resource==='food'&&d.active===true&&num(d.remaining)>0&&id(d.id));
 if(inv.food<2){
  for(const d of sorted(deposits,(x,y)=>num(x.risk)-num(y.risk)||cmp(x.id,y.id))){
   const days=Math.min(3,Math.floor(a.energy/(num(d.risk)+1)),num(d.remaining));
   if(days>0)add({kind:'gather',deposit:d.id,days},'Coletar provisão de fonte já conhecida, assumindo os dias/risco real da extração.');
  }
  if(!deposits.length&&a.energy>=4&&list(view.gathering?.prospect).includes('food'))add({kind:'prospect',resource:'food'},'Procurar fonte local não garantida, quando não há dinheiro nem provisão para viver.');
 }
 return out;
}
function emergencySafe(view,action,pre){
 if(!int(pre?.duration,1,36500))return false;
 const a=ownActor(view);if(paidKinds.has(action.kind))return pre.duration<=a.energy;
 const d=pre.duration,f=Math.max(0,d-a.inventory.food),w=Math.max(0,d-a.inventory.water-(action.kind==='draw-water'?num(action.amount):0)),worst=3*(f+w)+num(pre.risk);
 return a.hp-worst>12&&a.energy>=num(pre.energy);
}
/**
 * Select at most a bounded number of actually admitted actions. Callback
 * receives ACTION ONLY, must already be scoped to this protagonist by caller.
 * No fallback time skip on refusal. Optional model policy is intentionally not
 * wired: a future model can rank the same candidate list but cannot add effects.
 */
export async function chooseRivalAction(view,{memory=null,history=null,preview,maxPreviews=28}={}){
 if(typeof preview!=='function'||!int(maxPreviews,1,64))throw TypeError('Actor-scoped preview required.');
 const plan=rankRivalCandidates(view,{memory}),m=plan.memory,exam=nextExam(view),horizon=exam?exam.examDay-view.day:36500,examReserve=exam&&horizon>0&&horizon<=30?Math.max(1,num(exam.examDuration))+1:0,attempts=[];
 let count=0;
 const check=async action=>{if(++count>maxPreviews)return null;const p=await preview(clone(action));if(!rec(p)||typeof p.ok!=='boolean')throw Error('Invalid authoritative preview.');return p;};
 // Existing urgent duties and legal responses take priority. Journey uses
 // a bounded subset of the same scoped preview budget, never extra calls.
 if(strongClanLeader(view)&&history&&(!exam||horizon>180)&&!(plan.candidates[0]?.score>=2080)&&maxPreviews>2){
   const d=await chooseOriginJourney(view,{memory:m,history,preview:check,maxPreviews:Math.min(10,maxPreviews-2),allows:strongClanAllows,expeditionRations});
   if(d?.status==='action'){m.goal=d.goal;return {...d,profile:plan.profile};}
 }
 const reserve=Math.min(5,Math.max(0,maxPreviews-1));
 for(const c of plan.candidates){
  if(count>=maxPreviews-reserve)break;
  const pre=await check(c.action);
  if(!pre?.ok){const reason=String(pre?.reason??'preview refused').slice(0,120);attempts.push({kind:c.action.kind,reason});if(m.source!=='canonical-history'&&['request-mentor','seek-sponsorship','apply-admission','open-workshop','travel'].includes(c.action.kind))cooldown(m,c.action,view.day,reason,3);continue;}
  if(!int(pre.duration,1,36500))continue;
  if(exam&&!['take-exam','examine-recruit'].includes(c.action.kind)&&pre.duration>horizon)continue;
  const a=ownActor(view),cost=costsOf(pre),nonpaid=!paidKinds.has(c.action.kind)&&c.action.kind!=='basket';
  const preserves=!examReserve||!nonpaid||a.inventory.food-pre.duration-cost.food>=examReserve&&a.inventory.water-pre.duration-cost.water>=examReserve;
  const examRisk=horizon===0&&['take-exam','examine-recruit'].includes(c.action.kind)&&a.hp-3*(Math.max(0,pre.duration-a.inventory.food)+Math.max(0,pre.duration-a.inventory.water))>=40;
  if(safeDuration(view,c.action,pre)&&preserves||examRisk){
   m.goal=c.goal;
   return {status:'action',action:clone(c.action),goal:c.goal,reason:c.reason,preview:{duration:pre.duration,...(!safeDuration(view,c.action,pre)&&examRisk?{riskAccepted:true}:{})},memory:m,attempts,profile:plan.profile};
  }
  const goods=prepareSupplyFor(view,c.action,pre,examReserve);
  if(goods&&(!exam||horizon>=1)&&count<maxPreviews){const provision=await check(goods);if(provision?.ok&&safeDuration(view,goods,provision)){
   m.goal=c.goal;return {status:'action',action:goods,goal:c.goal,reason:'Preparar meios para: '+c.reason,preview:{duration:provision.duration},memory:m,attempts,profile:plan.profile};}}
 }
 for(const c of emergencyChoices(view,m)){
  if(count>=maxPreviews)break;
  const pre=await check(c.action);
  if(pre?.ok&&(!exam||pre.duration<=horizon)&&emergencySafe(view,c.action,pre)){
   m.goal=c.goal;return {status:'action',action:clone(c.action),goal:c.goal,reason:c.reason,preview:{duration:pre.duration,riskAccepted:true},memory:m,attempts,profile:plan.profile};
  }
 }
 return {status:'stopped',goal:plan.goal,reason:'Nenhum compromisso estratégico e materialmente viável foi encontrado neste turno; preservar a decisão.',attempts,memory:m,profile:plan.profile};
}
