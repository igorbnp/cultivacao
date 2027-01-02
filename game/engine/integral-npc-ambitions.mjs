import {npcRecoveryEnabled,inRecovery,protectedFutureSpan,protectedTaskFits,protectedCertificate,validProtectedCertificate} from './integral-npc-recovery.mjs';
import {sealTerminalNPCTask} from './integral-snapshot-memory.mjs';
import {careHomeEligible} from './integral-family-bereavement.mjs';
import {geopoliticalDepartureBlocked} from './integral-geopolitical-logistics.mjs';
import {scheduledAdmissionIndex,overlapsSchedule} from './integral-occupations.mjs';
/** A conservative deterministic planner for named NPCs. Every nontrivial task
 * follows a real preflight, a persisted duration, and physical completion.
 * The existing actor, local market, gathering, technique, and family systems
 * remain the only authorities for their effects. No world-state director. */
import {npcAmbitionsEnabled,preference} from './integral-npc-ambition-state.mjs';
import {isControlledActor,wasControlledActor} from './integral-controller-slots.mjs';
import {siteFor,siteRoutes,sameSite,hubSiteId} from './integral-locality.mjs';
import {prepareGather,completeGather,validGatherAction,projectGather} from './integral-gathering.mjs';
import {prepareTechnique,completeTechnique,validTechniqueAction} from './integral-technique.mjs';
import {prepareSocialContinuity,completeSocialContinuity,validSocialContinuityAction,observePersonalAid} from './integral-social-continuity.mjs';
import {emit} from './integral-world.mjs';
const rec=x=>x&&typeof x==='object'&&!Array.isArray(x),int=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const goods=['food','water','materials','essence','coin'],age=(s,a)=>Math.floor((s.day-a.bornAt)/365);
const relation=(s,a,b)=>s.society.relations[a+':'+b]??0;
function dailyIndex(s){
 const bySite=new Map(),leaders=new Set(),officers=npcRecoveryEnabled(s)?new Set(Object.values(s.clans?.branches??{}).filter(b=>b.status==='active').map(b=>b.officer)):new Set(),homes=new Map(),dependents=new Set(),research=new Map(),pendingFamily=new Set();
 for(const a of Object.values(s.actors)){if(a.alive&&!a.travel){if(!bySite.has(a.site))bySite.set(a.site,[]);bySite.get(a.site).push(a);}if(a.alive&&age(s,a)<16)for(const id of a.traits.guardians??[])dependents.add(id);if(a.traits.family?.some(k=>s.actors[k]?.alive&&age(s,s.actors[k])<16))dependents.add(a.id);}
 for(const t of Object.values(s.society.institutions))if(t.status==='active')leaders.add(t.leader);
 for(const h of Object.values(s.society.continuity?.households??{}))if(careHomeEligible(s,h))for(const id of h.partners)if(h.status==='active'||!homes.has(id))homes.set(id,h);
 for(const g of Object.values(s.society.continuity?.gestations??{}))if(g.status==='pending')for(const id of g.parents)dependents.add(id);
 for(const r of Object.values(s.technique?.research??{})){if(!research.has(r.owner))research.set(r.owner,[]);research.get(r.owner).push(r);}
 for(const o of Object.values(s.society.continuity?.offers??{}))if(o.status==='pending'){pendingFamily.add(o.from);pendingFamily.add(o.to);}
 return {bySite,leaders,officers,homes,dependents,research,pendingFamily};
}
const careReady=(s,a)=>a?.alive&&!isControlledActor(s,a.id)&&!a.travel&&age(s,a)>=18&&a.hp>=20&&a.energy>=10;
const basicReady=(s,a)=>a?.alive&&!isControlledActor(s,a.id)&&!a.travel&&age(s,a)>=18&&a.hp>=50&&a.energy>=30&&!a.traits.foodMissed&&!a.traits.waterMissed;
const ready=(s,a)=>basicReady(s,a)&&!inRecovery(s,a);
const phase=(s,a)=>{let h=s.seed;for(const c of a.id)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;return h%14};
function person(s,z,a){return z.people[a.id]??={actor:a.id,orientation:preference(s,a),home:a.site,active:null,mission:null,visited:{},attempted:{},nextReview:s.day,lastOutcome:null,lastJourney:null,lastAid:{}};}
function candidate(domain,action,pre,target=null){return pre?.ok?{domain,action,pre,target}:null;}
const hasRations=(a,n)=>a.inventory.food>=n&&a.inventory.water>=n;
const knownLocal=(s,a,b)=>!!s.society.contacts[a.id]?.[b.id]&&sameSite(s,a,b);
function researchCandidate(s,a,index){
 const records=index.research.get(a.id)??[],all=records.filter(r=>r.owner===a.id&&r.site===a.site&&r.status==='active');
 const r=all[0];if(r){const choices=[{kind:'formulate-technique',research:r.id},{kind:'consolidate-research',research:r.id},...['controlled','comparative'].sort((x,y)=>r.trials.filter(t=>t.approach===x&&t.success).length-r.trials.filter(t=>t.approach===y&&t.success).length).map(approach=>({kind:'experiment-technique',research:r.id,approach}))];for(const x of choices){const p=prepareTechnique(s,a.id,x);if(p.ok)return candidate('technique',x,p);}return null;}
 if(records.length)return null;
 const d=['spirit','body','craft'].find(k=>(a.cultivation?.[k]?.insight??0)>=1&&a.rank>=1);if(!d)return null;const x={kind:'start-research',name:'Investigação de '+a.id,discipline:d,focus:'economy'};return candidate('technique',x,prepareTechnique(s,a.id,x));
}
function fieldCandidate(s,a,p,resource){
 const d=projectGather(s,a.id).deposits.find(v=>v.resource===resource&&v.active&&v.remaining>0);
 if(d){const x={kind:'gather',deposit:d.id,days:2};const pre=prepareGather(s,a.id,x);if(pre.ok)return candidate('gather',x,pre);}
 const k=a.site+'|'+resource;if(p.attempted[k]!==undefined&&s.day-p.attempted[k]<180)return null;
 const x={kind:'prospect',resource};return candidate('gather',x,prepareGather(s,a.id,x));
}
function journeyCandidate(s,a,p,index,to=null){
 if(!to&&index.officers.has(a.id))return null;
 if(!to&&(index.leaders.has(a.id)||index.dependents.has(a.id)||index.homes.has(a.id)))return null;
 const r=siteRoutes(s,a.site).filter(r=>r.kind!=='world-gate'&&r.open&&!geopoliticalDepartureBlocked(s,{route:r.macroRouteId??r,fromRegion:a.region,mode:'travel'})&&r.days<=3&&(!to||r.toSite===to)).sort((x,y)=>(p.visited[x.toSite]??-1000000)-(p.visited[y.toSite]??-1000000)||x.days-y.days||x.toSite.localeCompare(y.toSite))[0];if(!r)return null;
 return candidate('journey',{kind:'travel',to:r.toSite},{ok:true,duration:r.days,route:r},null);
}
function localFamily(s,a,p,blocked,api,index){
 if(p.orientation!=='family'||index.pendingFamily.has(a.id))return null;
 const h=index.homes.get(a.id);if(h&&h.site===a.site){
  const partner=s.actors[h.partners.find(k=>k!==a.id)];if(!partner?.alive||isControlledActor(s,partner.id)||!sameSite(s,a,partner))return null;
  if(a.traits.continuityCare!==true){const x={kind:'care-policy',enabled:true};return candidate('social',x,prepareSocialContinuity(s,a.id,x));}
  for(const k of ['food','water'])if(h.stock[k]<16){
   if(a.inventory[k]>10){const x={kind:'household-contribute',resource:k,amount:Math.min(4,16-h.stock[k],a.inventory[k]-8)};return candidate('social',x,prepareSocialContinuity(s,a.id,x));}
   const x={kind:'basket',food:0,water:0,[k]:Math.max(0,13-a.inventory[k])},pre=api.prepare(s,a.id,x);if(pre.ok)return candidate('procure',x,pre);
  }
  if(h.stock.food>=8&&h.stock.water>=8&&relation(s,a.id,partner.id)>=15&&!Object.values(s.society.continuity.gestations).some(g=>g.household===h.id&&['pending','born'].includes(g.status))){const x={kind:'plan-descendant',target:partner.id,name:'Criança de '+a.name.slice(0,35)};return candidate('social',x,prepareSocialContinuity(s,a.id,x),partner.id);}
  return null;
 }
 // A person can consider only physically encountered adults. Conversation
 // establishes contact; affection or family status is never invented.
 const others=(index.bySite.get(a.site)??[]).filter(b=>b.id!==a.id&&ready(s,b)&&sameSite(s,a,b)&&!blocked.has(b.id)&&!a.traits.family?.includes(b.id)&&!b.traits.family?.includes(a.id)&&!index.homes.has(b.id));
 others.sort((b,c)=>relation(s,a.id,c.id)-relation(s,a.id,b.id)||b.id.localeCompare(c.id));
 for(const b of others){
  if(knownLocal(s,a,b)&&!Object.values(s.society.continuity?.offers??{}).some(o=>o.type==='household'&&o.from===a.id&&o.to===b.id&&['declined','expired'].includes(o.status)&&s.day-o.resolvedAt<90)&&relation(s,a.id,b.id)>=13&&relation(s,b.id,a.id)>=13){const x={kind:'propose-household',target:b.id};const c=candidate('social',x,prepareSocialContinuity(s,a.id,x),b.id);if(c)return c;}
  if(knownLocal(s,a,b)&&s.day-(p.lastAid[b.id]??-1000)>=14&&relation(s,b.id,a.id)>=-5&&!b.traits.hostile){for(const k of ['food','water'])if(b.inventory[k]<3){
    if(a.inventory[k]>=12)return candidate('aid',{kind:'personal-aid',target:b.id,resource:k,amount:2},{ok:true,duration:1},b.id);
    const x={kind:'basket',food:0,water:0,[k]:Math.max(0,14-a.inventory[k])},pre=api.prepare(s,a.id,x);if(pre.ok)return candidate('procure',x,pre);
   }}
  if(!knownLocal(s,a,b)||s.day-s.society.contacts[a.id][b.id].seenAt>=14){const x={kind:'talk',target:b.id,topic:'Conhecer a vida e as preocupações locais'};const c=candidate('society',x,api.prepare(s,a.id,x),b.id);if(c)return c;}
 }
 return null;
}
function essentialCareCandidate(s,a,index,api){
 if(!careReady(s,a)||a.traits.continuityCare!==true)return null;const h=index.homes.get(a.id);if(!h||h.site!==a.site)return null;
 const children=h.members.some(id=>s.actors[id]?.alive&&s.actors[id].traits.continuityBorn&&age(s,s.actors[id])<16);
 if(!children)return null;
 // A dependent's supplies are higher priority than ambition cooldown/energy.
 // Both the parent's own reserve and the child's actual household stock matter.
 for(const k of ['food','water'])if(h.stock[k]<3&&a.inventory[k]>=6){const x={kind:'household-contribute',resource:k,amount:Math.min(4,a.inventory[k]-3)},p=prepareSocialContinuity(s,a.id,x);if(p.ok)return {...candidate('social',x,p),essentialCare:true};}
 if(['food','water'].some(k=>h.stock[k]<5&&a.inventory[k]<4)){
  const x={kind:'basket',food:Math.max(0,10-a.inventory.food),water:Math.max(0,10-a.inventory.water)},p=api.prepare(s,a.id,x);if(p.ok)return {...candidate('procure',x,p),essentialCare:true};
 }
 return null;
}
function choose(s,a,p,blocked,api,index){
 const allow=c=>c&&protectedTaskFits(s,a,c)&&(!c.target||protectedTaskFits(s,s.actors[c.target],c))?c:null;
 // Survival is a hard constraint, not merely an additive utility score.
 let c=null,required=0;
 if(p.mission){
  if(a.site===p.mission.destination&&p.mission.phase==='outbound')p.mission.phase='survey';
  if(p.mission.phase==='survey'){
   if(!p.mission.observed){const raw=fieldCandidate(s,a,p,p.mission.resource);c=allow(raw);if(!raw)p.mission.observed=true;}
   if(p.mission.observed){p.mission.phase='return';c=allow(journeyCandidate(s,a,p,index,p.mission.home));}
  }else if(p.mission.phase==='return')c=allow(journeyCandidate(s,a,p,index,p.mission.home));
  if(c)required=c.pre.duration+3;
 }
 if(!c&&!p.mission&&p.orientation==='explore'&&s.day-(p.lastJourney??-1000)>=45){c=allow(journeyCandidate(s,a,p,index));if(c)required=2*c.pre.duration+7;}
 if(!c&&!p.mission&&p.orientation==='family')c=allow(localFamily(s,a,p,blocked,api,index));
 if(!c&&!p.mission&&['research','study','explore'].includes(p.orientation)){
  if(p.orientation==='research')c=allow(researchCandidate(s,a,index));
  if(!c&&a.inventory.materials>=1){const skill=['cultivation','craft','combat'].find(k=>(a.skills[k]??0)<2);if(skill){const x={kind:'study',skill};c=allow(candidate('society',x,api.prepare(s,a.id,x)));}}
  if(!c&&a.inventory.materials<8)c=allow(fieldCandidate(s,a,p,'materials'));
  if(!c&&a.inventory.essence<4)c=allow(fieldCandidate(s,a,p,'essence'));
  if(!c&&a.rank<8&&a.inventory.essence>=1){const x={kind:'cultivate',discipline:'spirit',days:7};c=allow(candidate('society',x,api.prepare(s,a.id,x)));}
 }
 if(!c)return null;if(c.domain==='procure')return c;
 // Travelling actors cannot buy or receive local rations en route. Stationary
 // ambitions can rely on actual daily local provision, with interruption if it fails.
 required=c.domain==='journey'?Math.max(required,c.pre.duration+2):Math.max(1,Math.min(c.pre.duration,2));
 if(!hasRations(a,required)){
  const food=Math.max(0,required+2-a.inventory.food),water=Math.max(0,required+2-a.inventory.water);if(food>1000||water>1000)return null;
  const x={kind:'basket',food,water};
  const pre=api.prepare(s,a.id,x);return pre.ok?allow(candidate('procure',x,{...pre,duration:1})):null;
 }
 return c;
}
function interrupt(z,p,t,s,reason){t.status='interrupted';t.endedAt=s.day;t.result={type:'interrupted',reason};p.active=null;p.lastOutcome={task:t.id,kind:t.action.kind,day:s.day,status:t.status};p.nextReview=s.day+14;z.metrics.interrupted++;sealTerminalNPCTask(t);}
function complete(s,z,p,t,blocked,api){
 const a=s.actors[t.actor],x=t.action;
 if(!a?.alive||isControlledActor(s,a.id)){interrupt(z,p,t,s,'person unavailable');return;}
 if(t.domain==='journey'){
  if(a.travel){t.dueDay=a.travel.arrivesAt;return;}
  if(a.site!==x.to){interrupt(z,p,t,s,'journey did not arrive');return;}
 }else if(!(t.essentialCare?careReady(s,a):basicReady(s,a))||a.site!==t.site||blocked.has(a.id)){interrupt(z,p,t,s,'health, food, location or duty changed');return;}
 if(s.day<t.dueDay)return;
 let result;
 switch(t.domain){
  case 'journey':p.visited[a.site]=s.day;if(p.mission?.phase==='return'&&a.site===p.mission.home){p.mission=null;p.lastJourney=s.day;}result={ok:true,result:{type:'npc-arrived',site:a.site}};break;
  case 'gather':{const g=completeGather(s,a.id,x,{startDay:t.startDay,duration:t.duration,site:t.site,requestId:t.id});result=g.ok?{ok:true,result:g}:g;if(x.kind==='prospect')p.attempted[t.site+'|'+x.resource]=s.day;if(p.mission?.phase==='survey'&&(x.kind==='gather'||x.kind==='prospect'&&!g.found))p.mission.observed=true;break;}
  case 'technique':result=completeTechnique(s,a.id,x,{startDay:t.startDay,duration:t.duration});break;
  case 'procure':result=api.purchase(s,a.id,x);break;
  case 'society':if(t.target&&(!basicReady(s,s.actors[t.target])||!sameSite(s,a,s.actors[t.target])||blocked.has(t.target))){interrupt(z,p,t,s,'other person unavailable');return;}result=api.complete(s,a.id,x,{startDay:t.startDay,duration:t.duration,requestId:t.id});break;
  case 'social':if(t.target&&(!basicReady(s,s.actors[t.target])||!sameSite(s,a,s.actors[t.target])||blocked.has(t.target))){interrupt(z,p,t,s,'other person unavailable');return;}result=completeSocialContinuity(s,a.id,x,{startDay:t.startDay,duration:t.duration,requestId:t.id});break;
  case 'aid':{const b=s.actors[t.target],k=x.resource,n=x.amount;if(!basicReady(s,b)||!sameSite(s,a,b)||blocked.has(b.id)||b.traits.hostile||relation(s,b.id,a.id)<-5||a.inventory[k]<n+8||b.inventory[k]>=3){interrupt(z,p,t,s,'need, consent or surplus changed');return;}a.inventory[k]-=n;b.inventory[k]+=n;if(!observePersonalAid(s,a,b,k,n,t.id))throw Error('NPC aid witness mismatch');p.lastAid[b.id]=s.day;result={ok:true,result:{type:'personal-aid',target:b.id,resource:k,amount:n}};break;}
 }
 if(!result?.ok||['interrupted','society-interrupted'].includes(result.result?.type)){interrupt(z,p,t,s,result?.reason??result?.result?.reason??'preflight changed');return;}
 t.status='completed';t.endedAt=s.day;t.result=structuredClone(result.result);p.active=null;p.lastOutcome={task:t.id,kind:x.kind,day:s.day,status:t.status};p.nextReview=s.day+(p.mission||t.domain==='procure'?1:7);z.metrics.completed++;sealTerminalNPCTask(t);
}
function begin(s,z,p,a,c){
 const id=z.prefix+(++z.sequence),t={id,actor:a.id,domain:c.domain,action:structuredClone(c.action),target:c.target,site:a.site,startDay:s.day,duration:c.pre.duration,dueDay:s.day+c.pre.duration,status:'active',endedAt:null,result:null,...(c.essentialCare?{essentialCare:true}:{})};
 const certificate=protectedCertificate(s,a,c);if(certificate.length)t.protectedWindow=certificate;
 if(c.domain==='journey'){
  const r=c.pre.route;t.route={id:r.id,kind:r.kind,fromSite:r.fromSite,toSite:r.toSite,days:r.days};if(!p.mission)p.mission={home:a.site,destination:r.toSite,phase:'outbound',resource:'materials',observed:false};
  a.travel={routeId:r.id,kind:r.kind,from:r.from,to:r.to,fromSite:r.fromSite,toSite:r.toSite,departedAt:s.day,arrivesAt:t.dueDay};
 }
 z.tasks[id]=t;p.active=id;z.metrics.started++;
}
export function tickNPCambitions(s,occupied,api,futureNPCs){
 if(!npcAmbitionsEnabled(s))return occupied;const z=s.society.npcAmbitions;if(z.lastTick>=s.day)return occupied;z.lastTick=s.day;
 const spent=new Set(occupied),reserved=new Set();
 for(const p of Object.values(z.people))if(p.active){const t=z.tasks[p.active];reserved.add(t.actor);if(t.target)reserved.add(t.target);}
 // All active commitments use one calendar, with explicit resolution before
 // new goals. Existing contracts/player commitments take priority.
 for(const p of Object.values(z.people))if(p.active){const t=z.tasks[p.active];complete(s,z,p,t,occupied,api);spent.add(t.actor);if(t.target)spent.add(t.target);}
 const localActors=Object.values(s.actors),index=dailyIndex(s),appointments=futureNPCs??scheduledAdmissionIndex(s);
 for(const a of localActors){
  if(spent.has(a.id)||reserved.has(a.id)||a.traits.clanDutyDay===s.day&&!protectedFutureSpan(s,a)||!careReady(s,a))continue;
  const care=essentialCareCandidate(s,a,index,api);if(care&&protectedTaskFits(s,a,care)&&(!care.target||protectedTaskFits(s,s.actors[care.target],care))&&!overlapsSchedule(appointments,[a.id],s.day+1,s.day+care.pre.duration)){const p=person(s,z,a);if(!p.active){begin(s,z,p,a,care);spent.add(a.id);reserved.add(a.id);continue;}}
  if(!ready(s,a))continue;
  const p=z.people[a.id];if(p?.active||p&&s.day<p.nextReview||!p&&s.day%14!==phase(s,a)&&!protectedFutureSpan(s,a))continue;
  const q=p??person(s,z,a),block={has:id=>spent.has(id)||reserved.has(id)};const c=choose(s,a,q,block,api,index);
  if(!c){q.nextReview=s.day+(protectedFutureSpan(s,a)?1:7);continue;}
  if(c.target&&(block.has(c.target)||isControlledActor(s,c.target))||overlapsSchedule(appointments,[a.id,c.target],s.day+1,s.day+c.pre.duration))continue;begin(s,z,q,a,c);spent.add(a.id);reserved.add(a.id);if(c.target){spent.add(c.target);reserved.add(c.target);}
 }
 return spent;
}
const exact=(x,keys)=>rec(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const refs=(a,b)=>[a,b].sort();
function routeCertificate(s,t){
 const r=t.route;if(!exact(r,['id','kind','fromSite','toSite','days'])||r.kind==='world-gate'||r.fromSite!==t.site||r.toSite!==t.action.to||r.days!==t.duration||!int(r.days,1,3))return false;
 // Local/district topology is deterministic from the world seed. Macro roads
 // may be currently closed: the immutable edge still proves nominal identity,
 // endpoints and duration, while actual active travel/arrival is separately checked.
 const actual=siteRoutes(s,t.site).find(v=>v.id===r.id&&v.toSite===r.toSite&&v.kind===r.kind&&v.days===r.days);
 if(actual)return true;
 const edge=s.routes[r.id];return !!(edge&&edge.kind==='road'&&r.kind==='road'&&edge.days===r.days&&((hubSiteId(edge.from)===r.fromSite&&hubSiteId(edge.to)===r.toSite)||(hubSiteId(edge.to)===r.fromSite&&hubSiteId(edge.from)===r.toSite)));
}
function validPractice(p,skill){
 if(exact(p,['recorded']))return p.recorded===false;
 if(!rec(p)||p.recorded!==true||p.skill!==skill||!int(p.days,1)||!int(p.required,14,140)||p.required%14!==0||!int(p.variety,0)||typeof p.learned!=='boolean')return false;
 const base=['recorded','skill','days','required','variety','learned'],disc={cultivation:'spirit',combat:'body',craft:'craft'}[skill];
 if(!p.learned)return exact(p,base);
 return exact(p,[...base,...(disc?['discipline','insight']:[]),'from','to','evidence'])&&int(p.from,0,8)&&p.to===p.from+1&&(!disc||p.discipline===disc&&p.insight===1)&&exact(p.evidence,['days','classes'])&&p.evidence.days===p.days&&rec(p.evidence.classes)&&Object.values(p.evidence.classes).every(n=>int(n,1))&&Object.values(p.evidence.classes).reduce((n,v)=>n+v,0)===p.days&&Object.values(p.evidence.classes).filter(n=>n>=7).length===p.variety&&p.variety>=2;
}
function validGatherResult(s,t){
 const x=t.action,v=t.result;if(x.kind==='prospect'){
  if(!exact(v,['ok','type','found','resource','site','days',...(v?.found?['deposit']:[])])||v.ok!==true||v.type!=='prospecting'||typeof v.found!=='boolean'||v.resource!==x.resource||v.site!==t.site||v.days!==2)return false;
  if(!v.found)return true;
  const o=v.deposit,d=s.gathering.deposits[o?.id];if(!d||d.site!==t.site||d.resource!==x.resource||s.gathering.known[t.actor]?.[d.id]?.day!==t.endedAt||!exact(o,['id','kind','name','resource','skill','grade','remaining','capacity','replenishesPer30Days','active','risk',...(d.favoredSeason===undefined?[]:['favoredSeason']),...(d.band===undefined?[]:['band'])]))return false;
  return ['id','kind','name','resource','skill','grade','risk'].every(k=>o[k]===d[k])&&o.capacity===d.cap&&o.replenishesPer30Days===d.regen&&int(o.remaining,0,d.cap)&&typeof o.active==='boolean'&&o.favoredSeason===d.favoredSeason&&o.band===d.band;
 }
 const d=s.gathering.deposits[x.deposit];return !!(d&&d.site===t.site&&exact(v,['ok','type','deposit','resource','amount','days','energy','hpCost','remaining','practice'])&&v.ok===true&&v.type==='resource-gathered'&&v.deposit===x.deposit&&v.resource===d.resource&&v.days===x.days&&int(v.amount,1,x.days*d.grade)&&v.energy===x.days*(d.risk+1)&&v.hpCost===x.days*d.risk&&int(v.remaining,0,d.cap)&&validPractice(v.practice,d.skill));
}
function validTechniqueResult(s,t){
 const x=t.action,v=t.result,r=s.technique.research[v?.research];if(!r||r.owner!==t.actor||r.site!==t.site)return false;
 if(x.kind==='start-research')return exact(v,['type','research','name'])&&v.type==='research-started'&&r.createdAt===t.endedAt&&r.name===x.name&&v.name===x.name&&r.discipline===x.discipline;
 if(x.kind==='experiment-technique'){const trial=r.trials.find(q=>q.day===t.endedAt&&q.approach===x.approach);return !!(trial&&r.id===x.research&&same(v,{type:'experiment-completed',research:r.id,...trial}));}
 if(x.kind==='consolidate-research')return exact(v,['type','research','skill','level','insight'])&&v.type==='research-consolidated'&&r.id===x.research&&r.consolidated&&v.skill===({spirit:'cultivation',body:'combat',craft:'craft'})[r.discipline]&&int(v.level,3,9)&&int(v.insight,2);
 if(x.kind==='formulate-technique'){const m=s.progression.methods[r.method];return exact(v,['type','method','research','name'])&&v.type==='technique-formulated'&&r.id===x.research&&r.status==='formulated'&&r.method===v.method&&m?.owner===t.actor&&m.learnedAt===t.endedAt&&m.name===v.name&&v.name===r.name;}
 return false;
}
function validSocialResult(s,t){
 const x=t.action,v=t.result,c=s.society.continuity;
 if(x.kind==='care-policy')return exact(v,['type','enabled'])&&v.type==='care-policy'&&v.enabled===x.enabled&&t.target===null;
 if(x.kind==='household-contribute'){const h=c.households[v?.household];return !!(h&&h.site===t.site&&h.partners.includes(t.actor)&&h.formedAt<=t.endedAt&&exact(v,['type','household','resource','amount'])&&v.type==='household-contribution'&&v.resource===x.resource&&v.amount===x.amount&&t.target===null);}
 if(x.kind==='propose-household'||x.kind==='plan-descendant'){const o=c.offers[v?.offer];return !!(o&&exact(v,['type','offer','target','npcDecisionPending'])&&v.type==='social-proposed'&&v.target===x.target&&t.target===x.target&&v.npcDecisionPending===true&&o.from===t.actor&&o.to===x.target&&o.site===t.site&&o.day===t.endedAt&&o.type===(x.kind==='propose-household'?'household':'descendant')&&(x.kind!=='plan-descendant'||o.name===x.name.trim()));}
 return false;
}
function validSocietyTask(s,t){const x=t.action;if(x.kind==='talk')return exact(x,['kind','target','topic'])&&t.duration===1&&t.target===x.target&&typeof x.topic==='string'&&x.topic.trim().length>0&&x.topic.length<=300;
 if(x.kind==='study')return exact(x,['kind','skill'])&&t.target===null&&Object.hasOwn(s.actors[t.actor].skills,x.skill)&&[14,28].includes(t.duration);
 if(x.kind==='cultivate')return exact(x,['kind','discipline','days'])&&t.target===null&&t.duration===x.days&&int(x.days,1,90)&&['spirit','body','craft'].includes(x.discipline);return false;
}
function validSocietyResult(s,t,meetings,topics){
 const x=t.action,v=t.result;
 if(x.kind==='talk')return exact(x,['kind','target','topic'])&&t.duration===1&&t.target===x.target&&typeof x.topic==='string'&&exact(v,['type','actor','target','topic','public','audience','scope'])&&v.type==='talked'&&v.actor===t.actor&&v.target===x.target&&v.topic===x.topic.trim()&&v.public===false&&same(v.audience,[t.actor,t.target])&&v.scope==='Actual local NPC conversation'&&meetings.has(JSON.stringify([t.endedAt,t.site,refs(t.actor,t.target)]))&&topics.has(JSON.stringify([t.endedAt,t.actor,refs(t.actor,t.target),v.topic]));
 if(x.kind==='study')return exact(x,['kind','skill'])&&t.target===null&&exact(v,['type','actor','skill','level','mentor'])&&v.type==='studied'&&v.actor===t.actor&&v.skill===x.skill&&Object.hasOwn(s.actors[t.actor].skills,x.skill)&&int(v.level,1,2)&&t.duration===14*v.level&&v.mentor===null;
 if(x.kind==='cultivate')return exact(x,['kind','discipline','days'])&&t.target===null&&t.duration===x.days&&int(x.days,1,90)&&exact(v,['type','actor','discipline','days','required'])&&v.type==='cultivated'&&v.actor===t.actor&&v.discipline===x.discipline&&['spirit','body','craft'].includes(x.discipline)&&[0,1,2,3,4,5,6,7,8].some(rank=>v.required===90*3**rank)&&int(v.days,x.days,v.required);
 return false;
}
function validProcureResult(s,t){
 const x=t.action,v=t.result,site=s.locality.sites[t.site],expected=Object.fromEntries(['food','water'].filter(k=>x[k]>0).map(k=>[k,x[k]]));
 // Prices are immutable site-authored tariffs in this ruleset. A future
 // variable-price policy must persist its historical price certificate.
 const cost=Object.entries(expected).reduce((n,[k,v])=>n+site.trade.buy[k]*v,0);
 return exact(v,['type','actor','goods','coin','forFutureDays'])&&v.type==='npc-procured'&&v.actor===t.actor&&same(v.goods,expected)&&v.forFutureDays===true&&int(cost,1)&&v.coin===cost;
}
// A released viewpoint is again an autonomous citizen. Historical NPC work
// may precede enrollment or follow release, never overlap a controlled interval.
function castNPCOverlap(s,aid,t){const row=Object.values(s.cast?.slots??{}).find(v=>v.actor===aid);if(!row)return false;const end=t.endedAt??s.day+1;let start=null;for(const e of row.history){if(e.kind==='enrolled'||e.kind==='reactivated')start=e.day;else if(e.kind==='released'&&start!==null){if(t.startDay<e.day&&start<end)return true;start=null;}}return start!==null&&start<end;}
export function validateNPCambitions(s){
 const z=s.society?.npcAmbitions;if(z===undefined)return true;
 try{
  if(!s.admissions||!s.controlSlots||s.society.livelihoodPolicy?.version!==1||!rec(z)||z.version!==1||!int(z.adoptedAt,s.society.livelihoodPolicy.adoptedAt,s.day)||!int(z.lastTick,z.adoptedAt,s.day)||typeof z.prefix!=='string'||!/^npc-task-[0-9]+-[0-9]+-[0-9]+:$/.test(z.prefix)||!int(z.sequence)||!rec(z.people)||!rec(z.tasks)||!rec(z.metrics)||z.sequence!==Object.keys(z.tasks).length)return false;
  const memories=Object.values(s.society.continuity?.memory??{}),aidMemories=new Map(memories.filter(m=>m.claim?.kind==='personal-aid').map(m=>[m.claim.task,m.claim.day])),meetings=new Set(memories.filter(m=>m.form==='fact'&&m.claim?.kind==='meeting').map(m=>JSON.stringify([m.day,m.claim.site,[...m.claim.people].sort()]))),topics=new Set(memories.filter(m=>m.form==='report'&&m.claim?.kind==='conversation-topic').map(m=>JSON.stringify([m.day,m.speaker,[...m.witnesses].sort(),m.claim.text]))),active=new Set(),participants=new Map(),visitSource=new Map(),aidSource=new Map(),prospectSource=new Map(),terminal=new Map(),journeyDays=new Map(),count={started:0,completed:0,interrupted:0};
  for(const [aid,p]of Object.entries(z.people)){
   if(aid!==p.actor||!s.actors[aid]||!['research','explore','family','study'].includes(p.orientation)||!s.locality.sites[p.home]||!rec(p.visited)||!rec(p.attempted)||!rec(p.lastAid)||!int(p.nextReview,z.adoptedAt)||p.lastJourney!==null&&!int(p.lastJourney,z.adoptedAt,s.day)||p.active!==null&&(!z.tasks[p.active]||z.tasks[p.active].actor!==aid||z.tasks[p.active].status!=='active'))return false;
   if(p.active){if(isControlledActor(s,aid)||active.has(aid))return false;active.add(aid);}
   if(p.mission&&(!['outbound','survey','return'].includes(p.mission.phase)||!s.locality.sites[p.mission.home]||typeof p.mission.destination!=='string'||!['materials','essence','food'].includes(p.mission.resource)||typeof p.mission.observed!=='boolean'))return false;
   if(Object.entries(p.visited).some(([k,v])=>!s.locality.sites[k]||!int(v,z.adoptedAt,s.day))||Object.entries(p.attempted).some(([k,v])=>!s.locality.sites[k.split('|')[0]]||!['food','water','materials','essence'].includes(k.split('|')[1])||!int(v,z.adoptedAt,s.day))||Object.entries(p.lastAid).some(([k,v])=>!s.actors[k]||!int(v,z.adoptedAt,s.day)))return false;
   if(p.lastOutcome&&(!z.tasks[p.lastOutcome.task]||z.tasks[p.lastOutcome.task].actor!==aid||z.tasks[p.lastOutcome.task].status!==p.lastOutcome.status||z.tasks[p.lastOutcome.task].endedAt!==p.lastOutcome.day))return false;
  }
  for(const [id,t]of Object.entries(z.tasks)){
   if(!exact(t,['id','actor','domain','action','target','site','startDay','duration','dueDay','status','endedAt','result',...(t.domain==='journey'?['route']:[]),...(t.essentialCare===undefined?[]:['essentialCare']),...(t.protectedWindow===undefined?[]:['protectedWindow'])])||!validProtectedCertificate(s,t)||id!==t.id||!id.startsWith(z.prefix)||!int(Number(id.slice(z.prefix.length)),1,z.sequence)||!z.people[t.actor]||!s.actors[t.actor]||!s.locality.sites[t.site]||!int(t.startDay,z.adoptedAt,s.day)||!int(t.duration,1,365)||!int(t.dueDay,t.startDay+t.duration)||!['active','completed','interrupted'].includes(t.status))return false;count.started++;
   if(t.essentialCare!==undefined&&(t.essentialCare!==true||!(t.domain==='procure'||t.domain==='social'&&t.action.kind==='household-contribute')))return false;
   if(t.target!==null&&(!s.actors[t.target]||t.target===t.actor))return false;
   const ordinal=Number(id.slice(z.prefix.length));if(id!==z.prefix+ordinal)return false;
   for(const aid of [t.actor,...(t.target?[t.target]:[])]){
    const slotHistory=Object.values(s.controlSlots.slots).flatMap(v=>v.history).find(v=>v.actor===aid);if(slotHistory&&(t.status==='active'||t.endedAt>slotHistory.day||t.startDay>=slotHistory.day)||castNPCOverlap(s,aid,t))return false;
    const end=t.endedAt??s.day+1;if(t.startDay<(participants.get(aid)??-1))return false;participants.set(aid,end);
   }
   if(t.domain!=='journey'&&t.dueDay!==t.startDay+t.duration)return false;
   if(t.status==='interrupted'&&(!exact(t.result,['type','reason'])||t.result.type!=='interrupted'||typeof t.result.reason!=='string'||!t.result.reason))return false;
   if(t.status==='active'){if(z.people[t.actor].active!==id||t.endedAt!==null||t.result!==null||t.dueDay<=s.day)return false;}else{if(z.people[t.actor].active===id||!int(t.endedAt,t.startDay+1,s.day)||!rec(t.result)||t.status==='completed'&&t.endedAt!==t.dueDay)return false;count[t.status]++;}
   const complete=t.status==='completed',x=t.action;
   if(t.domain==='gather'){if(t.target!==null||!validGatherAction(x)||t.duration!==(x.kind==='prospect'?2:x.days)||complete&&(!s.gathering.receipts[id]||s.gathering.receipts[id].actor!==t.actor||!same(s.gathering.receipts[id].action,x)||!same(s.gathering.receipts[id].result,t.result)||!validGatherResult(s,t)))return false;}
   else if(t.domain==='technique'){if(t.target!==null||!validTechniqueAction(x)||!['start-research','experiment-technique','consolidate-research','formulate-technique'].includes(x.kind)||t.duration!==({'start-research':7,'experiment-technique':14,'consolidate-research':7,'formulate-technique':7})[x.kind]||complete&&!validTechniqueResult(s,t))return false;}
   else if(t.domain==='social'){if(!validSocialContinuityAction(x)||!['care-policy','household-contribute','propose-household','plan-descendant'].includes(x.kind)||t.duration!==1||t.target!==(x.target??null)||complete&&!validSocialResult(s,t))return false;}
   else if(t.domain==='journey'){if(!exact(x,['kind','to'])||x.kind!=='travel'||typeof x.to!=='string'||t.target!==null||!routeCertificate(s,t)||complete&&(!s.locality.sites[x.to]||!exact(t.result,['type','site'])||t.result.type!=='npc-arrived'||t.result.site!==x.to)||t.status==='active'&&(s.actors[t.actor].travel?.toSite!==x.to||s.actors[t.actor].travel.fromSite!==t.site||s.actors[t.actor].travel.routeId!==t.route.id||s.actors[t.actor].travel.departedAt!==t.startDay||s.actors[t.actor].travel.arrivesAt!==t.dueDay))return false;}
   else if(t.domain==='procure'){if(!exact(x,['kind','food','water'])||x.kind!=='basket'||t.duration!==1||t.target!==null||!int(x.food,0,1000)||!int(x.water,0,1000)||!(x.food+x.water)||complete&&!validProcureResult(s,t))return false;}
   else if(t.domain==='society'){if(!validSocietyTask(s,t)||complete&&!validSocietyResult(s,t,meetings,topics))return false;}
   else if(t.domain==='aid'){if(!exact(x,['kind','target','resource','amount'])||x.kind!=='personal-aid'||t.duration!==1||x.target!==t.target||!['food','water'].includes(x.resource)||x.amount!==2)return false;if(complete&&(!exact(t.result,['type','target','resource','amount'])||t.result.type!==x.kind||t.result.target!==x.target||t.result.resource!==x.resource||t.result.amount!==x.amount||aidMemories.get(id)!==t.endedAt))return false;}
   else return false;
   if(t.status!=='active')terminal.set(t.actor,t);
   if(t.status==='completed'&&t.domain==='journey'){
    if(!visitSource.has(t.actor))visitSource.set(t.actor,{});visitSource.get(t.actor)[x.to]=t.endedAt;
    if(!journeyDays.has(t.actor))journeyDays.set(t.actor,new Set());journeyDays.get(t.actor).add(t.endedAt);
   }
   if(t.status==='completed'&&t.domain==='aid'){if(!aidSource.has(t.actor))aidSource.set(t.actor,{});aidSource.get(t.actor)[t.target]=t.endedAt;}
   if(t.status!=='active'&&t.domain==='gather'&&x.kind==='prospect'){
    const k=JSON.stringify([t.actor,t.site+'|'+x.resource,t.endedAt]);prospectSource.set(k,true);
    if(complete&&((z.people[t.actor].attempted[t.site+'|'+x.resource]??-1)<t.endedAt))return false;
   }
  }
  const equalMap=(a,b)=>Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([k,v])=>b[k]===v);
  for(const [aid,p]of Object.entries(z.people)){
   if(!equalMap(p.visited,visitSource.get(aid)??{})||!equalMap(p.lastAid,aidSource.get(aid)??{})||p.lastJourney!==null&&!journeyDays.get(aid)?.has(p.lastJourney))return false;
   for(const [k,v]of Object.entries(p.attempted))if(!prospectSource.has(JSON.stringify([aid,k,v])))return false;
   const t=terminal.get(aid),out=t?{task:t.id,kind:t.action.kind,day:t.endedAt,status:t.status}:null;if(!same(p.lastOutcome,out))return false;
  }
  for(const id of Object.keys(s.gathering?.receipts??{}))if(id.startsWith(z.prefix)&&z.tasks[id]?.status!=='completed')return false;
  return Object.keys(count).every(k=>z.metrics[k]===count[k]);
 }catch{return false;}
}

/** Narration receives only participant-visible or self-owned summaries. */
export function reportNPCAmbition(s,aid){const p=s.society?.npcAmbitions?.people?.[aid];if(!p)return null;return ({research:'Quero desenvolver meu próprio conhecimento e testar métodos.',explore:'Quero conhecer lugares próximos e procurar recursos por mim mesmo.',family:'Quero construir vínculos de confiança e, se houver consentimento, um lar.',study:'Quero aprender um ofício e conquistar meios próprios.'})[p.orientation]??null;}
export function projectOwnNPCAmbitions(s,aid){const z=s.society?.npcAmbitions,p=z?.people?.[aid];return p?{formerOrientation:p.orientation,visited:structuredClone(p.visited),history:Object.values(z.tasks).filter(t=>t.actor===aid&&t.status!=='active').slice(-20).map(t=>({kind:t.action.kind,startDay:t.startDay,endDay:t.endedAt,status:t.status,result:structuredClone(t.result)}))}:null;}
