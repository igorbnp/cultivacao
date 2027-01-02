import {createHash} from 'node:crypto';
import {createWorld,advanceWorld,projectWorld,totals,validateWorld,populationTotal,emit} from './integral-world.mjs';
import {initLocality,siteFor,localRoute,projectLocality,validateLocality,reconcileLocality} from './integral-locality.mjs';
import {PROGRESSION_KINDS,validProgressionAction,initProgression,prepareProgression,completeProgression,dayProgression,tickProgression,projectProgression,validateProgression} from './integral-progression.mjs';
import {ENTERPRISE_KINDS,validEnterpriseAction,initEnterprise,prepareEnterprise,completeEnterprise,dayEnterprise,preflightDayEnterprise,tickEnterprise,projectEnterprise,validateEnterprise} from './integral-enterprise.mjs';
import {TECHNIQUE_KINDS,validTechniqueAction,initTechnique,prepareTechnique,completeTechnique,tickTechnique,projectTechnique,validateTechnique} from './integral-technique.mjs';
import {GATHER_KINDS,validGatherAction,initGathering,prepareGather,completeGather,projectGather,validateGather} from './integral-gathering.mjs';
import {GENRE_KINDS,validGenreAction,initGenre,prepareGenre,completeGenre,projectGenre,validateGenre} from './integral-genre.mjs';
import {initSociety,tickSociety,prepareSociety,completeSociety,projectSociety,validateSociety,SOCIETY_KINDS,validSocietyAction,interruptFor,daySociety,householdTransfers,preflightDaySociety,finishSocietyBlocked} from './integral-society.mjs';
import {ADMISSION_KINDS,validAdmissionAction,initAdmissions,admissionsView,prepareAdmission,completeAdmission,dayAdmission,afterAdmissionDay,tickAdmissions,decideAdmissionGrants,projectAdmissions,validateAdmissions} from './integral-admissions.mjs';
import {SOCIAL_CONTINUITY_KINDS,validSocialContinuityAction,initializeSocialContinuity,prepareSocialContinuity,completeSocialContinuity,projectSocialContinuity,validateSocialContinuity,tickSocialContinuity} from './integral-social-continuity.mjs';
import {LOGISTICS_KINDS,validLogisticsAction,initLogistics,prepareLogistics,completeLogistics,prepareLogisticsTravel,beginLogisticsTravel,tickLogistics,interruptLogistics,projectLogistics,projectLogisticsWorld,validateLogistics} from './integral-logistics.mjs';
import {GOVERNANCE_KINDS,validGovernanceAction,prepareGovernance,completeGovernance,projectGovernance,validateGovernance,tickGovernance} from './integral-governance.mjs';
const extendedKinds=[...ADMISSION_KINDS,...SOCIAL_CONTINUITY_KINDS,...LOGISTICS_KINDS,...GOVERNANCE_KINDS];
const integratedState=s=>!!s.admissions;
function initIntegrated(s){initAdmissions(s);initializeSocialContinuity(s);initLogistics(s);return s;}
function tickIntegrated(s){if(!integratedState(s))return;tickAdmissions(s);tickLogistics(s);tickGovernance(s);}
function prepExtended(s,aid,x){if(!integratedState(s))return {ok:false,reason:'Ação disponível somente na campanha integrada.'};return ADMISSION_KINDS.includes(x.kind)?prepareAdmission(s,aid,x):SOCIAL_CONTINUITY_KINDS.includes(x.kind)?prepareSocialContinuity(s,aid,x):LOGISTICS_KINDS.includes(x.kind)?prepareLogistics(s,aid,x):prepareGovernance(s,aid,x);}
function completeExtended(s,t,ctx){const x=t.action;return ADMISSION_KINDS.includes(x.kind)?completeAdmission(s,t.actor,x,t):SOCIAL_CONTINUITY_KINDS.includes(x.kind)?completeSocialContinuity(s,t.actor,x,ctx):LOGISTICS_KINDS.includes(x.kind)?completeLogistics(s,t.actor,x,ctx):completeGovernance(s,t.actor,x,ctx);}
const IDs=['p','q'], clone=x=>structuredClone(x), hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex'), digest=s=>{const {journal,initialHash,stateHash,...body}=s;return hash(body)}, eq=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
const integer=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const str=x=>typeof x==='string'&&x.length>=1&&x.length<=128;
const fail=reason=>({ok:false,reason}), ok=result=>({ok:true,result});
function keys(x,k){return rec(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y))}
export function validAction(x){
 if(!rec(x))return false;
 if(x.kind==='routine')return keys(x,['kind','step','repeat','stop'])&&['work','apprentice','rest','live','cultivate','study','practice-method','produce-workshop'].includes(x.step?.kind)&&validAction(x.step)&&integer(x.repeat,1,24)&&(keys(x.stop,['hpBelow','foodBelow','waterBelow','coinBelow'])||keys(x.stop,['hpBelow','energyBelow','foodBelow','waterBelow','coinBelow']))&&Object.values(x.stop).every(v=>integer(v,0));
 if(x.kind==='live'||x.kind==='rest')return keys(x,['kind','days'])&&integer(x.days,1,x.kind==='live'?36500:90);
 if(x.kind==='travel')return keys(x,['kind','to'])&&str(x.to);
 if(x.kind==='draw-water')return keys(x,['kind','amount'])&&integer(x.amount,1,8);
 if(x.kind==='provision')return keys(x,['kind','enabled'])&&typeof x.enabled==='boolean';
 return extendedKinds.includes(x.kind)&&(validAdmissionAction(x)||validSocialContinuityAction(x)||validLogisticsAction(x)||validGovernanceAction(x))||SOCIETY_KINDS.includes(x.kind)&&validSocietyAction(x)||PROGRESSION_KINDS.includes(x.kind)&&validProgressionAction(x)||ENTERPRISE_KINDS.includes(x.kind)&&validEnterpriseAction(x)||TECHNIQUE_KINDS.includes(x.kind)&&validTechniqueAction(x)||GATHER_KINDS.includes(x.kind)&&validGatherAction(x)||GENRE_KINDS.includes(x.kind)&&validGenreAction(x);
}
// V4 has different physical custody; prior world schemas are deliberately rejected.
const v6Kinds=[...TECHNIQUE_KINDS,...GATHER_KINDS,...GENRE_KINDS];
function validRecordedAction(r){const k=r.action?.kind,step=r.action?.step?.kind;return (r.actionSchema===7||(!extendedKinds.includes(k)&&!extendedKinds.includes(step)&&(r.actionSchema===6||r.actionSchema===5&&!v6Kinds.includes(k)&&!v6Kinds.includes(step)||r.actionSchema===4&&!v6Kinds.includes(k)&&!v6Kinds.includes(step)&&!ENTERPRISE_KINDS.includes(k)&&!ENTERPRISE_KINDS.includes(step))))&&validAction(r.action)}
function routeAt(s,a,to){return localRoute(s,a.id,to)}
function waterAccess(s,a){const r=siteFor(s,a),v=r?.access?.water,reserve=(r?.population??0)*(v?.reserveDays??7);return {allowed:!!v&&v.kind==='communal'&&!a.travel&&a.alive&&(r.welcome?.[a.id]??true),reserve,maxPerDay:v?.maxPerDay??0,available:Math.max(0,Math.min(v?.maxPerDay??0,(r?.stock?.water??0)-reserve))}}
function below(a,x){const z=x.stop;return a.hp<z.hpBelow?'HP threshold':a.energy<(z.energyBelow??0)?'Energy threshold':a.inventory.food<z.foodBelow?'Food threshold':a.inventory.water<z.waterBelow?'Water threshold':a.inventory.coin<z.coinBelow?'Coin threshold':null}
function routineStage(t,pre,day){const i=t.steps.length;return {actor:t.actor,requestId:'#routine:'+hash([t.requestId,i]),action:clone(t.action.step),prepared:clone(pre),startDay:day,dueDay:day+pre.duration,duration:pre.duration}}
function activeTask(t){return t?.action.kind==='routine'?t.current:t}
function prepareUnchecked(st,aid,x){
 const s=st.world,a=s.actors[aid];if(!a?.alive||!validAction(x))return fail('Invalid actor or action.');
 if(a.travel)return fail('Actor in transit.');
 if(integratedState(s)&&x.kind==='send')return fail('Use dispatch-courier: correspondência exige endereço observado, tarifa e prazo de custódia reais.');
 if(integratedState(s)&&(x.kind==='join-sect'||x.kind==='recruit'||x.kind==='learn-method'||x.kind==='study'&&x.mentor))return fail('Use o processo institucional: candidatura, exame, oferta e consentimento; não há adesão ou transmissão instantânea.');
 if(extendedKinds.includes(x.kind))return prepExtended(s,aid,x);
 if(x.kind==='routine'){const stop=below(a,x);if(stop)return fail(stop);const p=prepare(st,aid,x.step);return p.ok&&p.duration*x.repeat<=36500?{ok:true,duration:p.duration,estimatedMaxDays:p.duration*x.repeat,step:p}:fail(p.reason??'Routine duration exceeds bound.');}
 if(x.kind==='live'||x.kind==='rest')return {ok:true,duration:x.days};
 if(x.kind==='provision')return {ok:true,duration:1};
 if(x.kind==='draw-water'){const v=waterAccess(s,a);return v.allowed&&a.energy>=1&&v.available>=x.amount?{ok:true,duration:1,site:a.site}:fail('Actual communal water/reserve unavailable.');}
 if(x.kind==='travel'){
  if(integratedState(s)){const gate=prepareLogisticsTravel(s,aid,x);if(gate!==null)return gate;}
  const r=routeAt(s,a,x.to);if(!r||r.open!==true)return fail('No open physical route.');
  if(a.inventory.food<r.days||a.inventory.water<r.days)return fail('Insufficient daily provisions.');
  return {ok:true,duration:r.days,routeId:r.id,routeKind:r.kind,from:r.from,to:r.to,fromSite:r.fromSite,toSite:r.toSite};
 }
 return GENRE_KINDS.includes(x.kind)?prepareGenre(s,aid,x):GATHER_KINDS.includes(x.kind)?prepareGather(s,aid,x):TECHNIQUE_KINDS.includes(x.kind)?prepareTechnique(s,aid,x):ENTERPRISE_KINDS.includes(x.kind)?prepareEnterprise(s,aid,x):PROGRESSION_KINDS.includes(x.kind)?prepareProgression(s,aid,x):prepareSociety(s,aid,x);
}
function dailyMentor(x,p){if(!x||!p)return null;if(x.kind==='routine')return dailyMentor(x.step,p.step);if(x.kind==='sect-duty')return p.sectDuty?.mentor??null;if(['apprentice','demonstrate-skill','take-exam','examine-recruit'].includes(x.kind))return p.mentor??null;if(x.kind==='accept-mentor')return p.teacher??null;if(x.kind==='contract')return x.target;if(x.kind==='hire-worker')return x.worker;return null;}
function prepare(st,aid,x){const p=prepareUnchecked(st,aid,x);if(!p.ok||!integratedState(st.world))return p;const mentor=dailyMentor(x,p);if(mentor&&IDs.some(k=>{const t=k!==aid&&activeTask(st.pending[k]);return t&&dailyMentor(t.action,t.prepared)===mentor;}))return fail('Mentor já assumiu compromisso concorrente com outra pessoa.');return p;}
function completeRoutine(st,t){
 const a=st.world.actors[t.actor],stage=t.current;
 let result;
 if(stage.societyBlocked)result=finishSocietyBlocked(st.world,stage,stage.societyBlocked);
 if(!result&&(stage.interrupted||!a.alive)&&['work','apprentice'].includes(stage.action.kind)){
  const c=st.world.society.workContracts?.[JSON.stringify(stage.requestId)];
  if(c){c.closed=true;result=ok({type:'work-partial',days:c.paidDays,plannedDays:c.duration,wage:c.coins,rations:{food:c.food,water:c.water},production:clone(c.output),skillsLearned:c.learned,reason:stage.interrupted??'Actor died.'});}
 }
 result??=complete(st,stage);
 if(result.retry){t.dueDay=stage.dueDay;return result;}
 t.steps.push({kind:stage.action.kind,startDay:stage.startDay,endDay:st.world.day,...result});
 const reason=stage.interrupted??(!a.alive?'Actor died.':!result.ok?result.reason:below(a,t.action));
 if(reason||t.steps.length>=t.action.repeat)return ok({type:reason?'routine-interrupted':'routine-completed',reason:reason??null,completedSteps:t.steps.length,steps:clone(t.steps),days:st.world.day-t.startDay});
 const pre=prepare(st,t.actor,t.action.step);
 if(!pre.ok)return ok({type:'routine-interrupted',reason:pre.reason,completedSteps:t.steps.length,steps:clone(t.steps),days:st.world.day-t.startDay});
 if(st.world.day+pre.duration>t.startDay+36500)return ok({type:'routine-interrupted',reason:'Routine horizon bound',completedSteps:t.steps.length,steps:clone(t.steps),days:st.world.day-t.startDay});
 t.current=routineStage(t,pre,st.world.day);t.dueDay=t.current.dueDay;return {retry:true};
}
function completeGatherReceipt(s,aid,x,ctx){const r=completeGather(s,aid,x,ctx);if(!r.ok)return r;const {ok:_,...result}=r;return {ok:true,result};}
function complete(st,t){
 const s=st.world,a=s.actors[t.actor],x=t.action;
 if(x.kind==='routine')return completeRoutine(st,t);
 if(ADMISSION_KINDS.includes(x.kind))return completeAdmission(s,t.actor,x,t);
 if(t.societyBlocked)return finishSocietyBlocked(s,t,t.societyBlocked);
 if(x.kind==='produce-workshop'&&(t.enterpriseBlocked||t.interrupted||!a?.alive))return completeEnterprise(s,t.actor,x,{...clone(t.prepared),startDay:t.startDay,duration:t.duration,dueDay:t.dueDay,requestId:t.requestId,blockedReason:t.enterpriseBlocked??t.interrupted??'Actor died.'});
 if(!a?.alive)return fail('Actor died.');
 if(t.interrupted)return ok({type:'interrupted',cause:t.interrupted,days:s.day-t.startDay});
 if(x.kind==='provision')return ok({type:'provision-preference',enabled:a.traits.autoProvision});
 if(x.kind==='draw-water'){if(!t.progress?.water)return fail('Water no longer available.');emit(s,'water-drawn',{region:a.region,site:a.site,actorId:a.id,amount:t.progress.water,public:false});return ok({type:'water-drawn',amount:t.progress.water,site:a.site});}
 if(x.kind==='live')return ok({type:'lived',days:s.day-t.startDay});
 if(x.kind==='rest'){return ok({type:'rested',energy:a.energy,hp:a.hp,days:s.day-t.startDay,householdTransfers:householdTransfers(s,t.actor,t.startDay+1,s.day)});}
 if(x.kind==='travel'){
  if(a.travel&&integer(a.travel.arrivesAt,s.day+1)){t.dueDay=a.travel.arrivesAt;return {retry:true};}
  return a.site===x.to?ok({type:'arrived',region:a.region,site:a.site,days:s.day-t.startDay}):fail('Travel ended without arrival.');
 }
 const ctx={...clone(t.prepared),startDay:t.startDay,duration:t.duration,dueDay:t.dueDay,requestId:t.requestId};if(extendedKinds.includes(x.kind))return completeExtended(s,t,ctx);return GENRE_KINDS.includes(x.kind)?completeGenre(s,t.actor,x,ctx):GATHER_KINDS.includes(x.kind)?completeGatherReceipt(s,t.actor,x,ctx):TECHNIQUE_KINDS.includes(x.kind)?completeTechnique(s,t.actor,x,ctx):ENTERPRISE_KINDS.includes(x.kind)?completeEnterprise(s,t.actor,x,ctx):PROGRESSION_KINDS.includes(x.kind)?completeProgression(s,t.actor,x,ctx):completeSociety(s,t.actor,x,ctx);
}
function remember(st,t,r){
 const entry={actor:t.actor,requestId:t.requestId,kind:t.action.kind,startDay:t.startDay,endDay:st.world.day,...r};
 st.outcomes[t.actor].push(entry);return entry;
}
function advancePending(st){
 const done=[];const s=st.world;
 while(IDs.filter(k=>s.actors[k].alive).every(k=>st.pending[k])&&IDs.some(k=>s.actors[k].alive)){
  const living=IDs.filter(k=>s.actors[k].alive),soon=Math.min(...living.map(k=>st.pending[k].dueDay)),span=Math.max(1,soon-s.day);
  const blocked=(wrapper,t,reason,day)=>{if(ENTERPRISE_KINDS.includes(t.action.kind))t.enterpriseBlocked=reason.reason??String(reason);else t.societyBlocked=reason;t.interrupted=reason.reason??String(reason);t.dueDay=day;wrapper.dueDay=day;};
  advanceWorld(s,span,{beforeDay:(world,nextDay)=>{
   // Preflight *all* active daily work before any debit/mutation.
   let stopped=false;
   for(const aid of IDs){const wrapper=st.pending[aid],t=activeTask(wrapper);if(!t||!world.actors[aid].alive)continue;
    const check=extendedKinds.includes(t.action.kind)?null:ENTERPRISE_KINDS.includes(t.action.kind)?preflightDayEnterprise(world,t,nextDay):preflightDaySociety(world,t,nextDay);
    if(check?.ok===false){blocked(wrapper,t,check,world.day);stopped=true;}
   }
   if(stopped)return false;
   for(const aid of IDs){const wrapper=st.pending[aid],t=activeTask(wrapper);if(!t||!world.actors[aid].alive)continue;
    const a=world.actors[aid],x=t.action;
    if(x.kind==='draw-water'){const v=waterAccess(world,a),r=siteFor(world,a);if(v.allowed&&v.available>=x.amount&&a.energy>=1&&t.prepared.site===a.site){r.stock.water-=x.amount;a.inventory.water+=x.amount;a.energy--;t.progress={water:x.amount};}}
    else if(x.kind==='provision')a.traits.autoProvision=x.enabled;
    else if(ADMISSION_KINDS.includes(x.kind)){dayAdmission(world,t,nextDay);if(t.admissionInterrupted){t.dueDay=nextDay;wrapper.dueDay=nextDay;}}
    else if(extendedKinds.includes(x.kind)){}
    else if(ENTERPRISE_KINDS.includes(x.kind)){const made=dayEnterprise(world,t,nextDay);if(made?.blocked)blocked(wrapper,t,made,nextDay);}
    else if(PROGRESSION_KINDS.includes(x.kind))dayProgression(world,t);
    else {const paid=daySociety(world,t);if(paid?.blocked)blocked(wrapper,t,paid,nextDay);}
   }
   return true;
  },onDay:(world)=>{
   if(integratedState(world))tickSocialContinuity(world);tickSociety(world,1,{deferLocality:true});tickProgression(world);tickEnterprise(world);tickTechnique(world);tickIntegrated(world);
   for(const k of IDs){const a=world.actors[k],wrapper=st.pending[k],t=activeTask(wrapper);
    if(t&&ADMISSION_KINDS.includes(t.action.kind)){afterAdmissionDay(world,t);if(t.admissionInterrupted){t.dueDay=world.day;wrapper.dueDay=world.day;}}
    if(t?.action.kind==='rest'&&a.alive&&!a.travel&&a.traits.foodMissed===0&&a.traits.waterMissed===0){
     a.energy=Math.min(a.maxEnergy,a.energy+2);a.hp=Math.min(a.maxHp,a.hp+1);
    }
    const reason=wrapper?.action.kind==='routine'?(below(a,wrapper.action)??((interruptFor(world,k).length||interruptLogistics(world,k))?'Addressed message arrived.':null)):t&&['live','rest'].includes(t.action.kind)&&(interruptFor(world,k).length||interruptLogistics(world,k))?'Addressed message arrived.':null;
    if(reason&&t){t.dueDay=world.day;wrapper.dueDay=world.day;t.interrupted=reason;}
   }
   return !living.some(k=>!world.actors[k].alive||st.pending[k].dueDay<=world.day);
  }});
  for(const k of IDs){const t=st.pending[k];if(!t||s.actors[k].alive&&t.dueDay>s.day)continue;
   const r=complete(st,t);if(r.retry)continue;done.push(remember(st,t,r));st.pending[k]=null;
  }
  if(integratedState(s))decideAdmissionGrants(s);
  if(IDs.some(k=>s.actors[k].alive&&!st.pending[k]))break;
 }
 return done;
}
function projection(st,aid,integrated=false){
 const s=st.world,p=st.pending[aid];return {revision:st.revision,day:s.day,year:Math.floor(s.day/365),needsDecision:s.actors[aid].alive&&!p,world:integratedState(s)?projectLogisticsWorld(s,aid):projectWorld(s,aid),communalWater:integratedState(s)&&s.actors[aid].travel?{allowed:false,reserve:null,maxPerDay:0,available:0}:waterAccess(s,s.actors[aid]),locality:projectLocality(s,aid),society:projectSociety(integrated&&!integratedState(s)?admissionsView(s):s,aid),progression:projectProgression(s,aid),enterprise:projectEnterprise(s,aid),technique:projectTechnique(s,aid),gathering:projectGather(s,aid),genre:projectGenre(s,aid),...(integrated||integratedState(s)?{admissions:projectAdmissions(s,aid),socialContinuity:projectSocialContinuity(s,aid),logistics:projectLogistics(s,aid),governance:projectGovernance(s,aid)}:{}),pending:p?{action:clone(p.action),startDay:p.startDay,dueDay:p.dueDay,...(p.action.kind==='routine'?{completedSteps:p.steps.length,completedReceipts:clone(p.steps),current:clone(p.current.action)}:{})}:null,recentOutcomes:clone(st.outcomes[aid].slice(-20))};
}
function pendingValid(p,aid,day){if(p===null)return true;if(p?.actor!==aid||!validAction(p.action)||!integer(p.startDay,0,day)||!integer(p.dueDay,day+1))return false;if(p.action.kind!=='routine')return true;return Array.isArray(p.steps)&&p.steps.length<p.action.repeat&&p.current?.actor===aid&&eq(p.current.action,p.action.step)&&p.current.dueDay===p.dueDay&&integer(p.current.startDay,p.startDay,day)&&integer(p.current.duration,1,36500);}
function validState(st){
 if(!rec(st)||st.version!==4||!integer(st.revision)||!integer(st.prologueYears,0,100)||!Array.isArray(st.journal)||st.revision!==st.journal.length||validateWorld(st.world)!==true||validateLocality(st.world)!==true||validateSociety(st.world)!==true||validateProgression(st.world)!==true||validateEnterprise(st.world)!==true||validateTechnique(st.world)!==true||validateGather(st.world)!==true||validateGenre(st.world)!==true||validateAdmissions(st.world)!==true||validateSocialContinuity(st.world)!==true||validateLogistics(st.world)!==true||validateGovernance(st.world)!==true)return false;
 return IDs.every(k=>st.world.actors[k]&&Array.isArray(st.outcomes[k])&&pendingValid(st.pending[k],k,st.world.day));
}
function check(st){
 if(!validState(st)||digest(st)!==st.stateHash||typeof st.initialHash!=='string')throw Error('Invalid save.');
 let previous=st.initialHash;const seen=new Set();
 for(const [i,r]of st.journal.entries()){
  const {recordHash,...body}=r;if(r.expectedRevision!==i||r.previousHash!==previous||!IDs.includes(r.actor)||!str(r.requestId)||seen.has(r.requestId)||!validRecordedAction(r)||hash(body)!==recordHash)throw Error('Invalid journal.');
  previous=recordHash;seen.add(r.requestId);
 }
 if(st.journal.length&&st.journal.at(-1).stateHash!==st.stateHash)throw Error('Final state mismatch.');
}
export function createCampaign({seed=20270103,save=null,saveJSON,world=null,prologueYears=16,genre,ruleset='v6'}={}){
 if(!['v6','integrated'].includes(ruleset))throw Error('Unknown ruleset');
 let st;
 // A string cannot alias caller-owned mutable objects. Parse and validate it
 // here exactly once, then transfer exclusive ownership of the parsed state
 // to the engine. The ordinary object API still clones untrusted input.
 if(saveJSON!==undefined){
  if(save!==null||world!==null||typeof saveJSON!=='string')throw TypeError('Choose canonical save JSON or an object, not both.');
  try{save=JSON.parse(saveJSON)}catch{throw Error('Invalid save JSON.');}
  if(!rec(save))throw Error('Save JSON is not canonical.');
 }
 if(save){if(genre!==undefined&&save.world?.genreProfile?.id!==genre)throw Error('Genre profile is selected only at fresh genesis; cannot change an existing save.');if(save.version!==4)throw Error('Incompatible save: V4 has site-scoped custody; preserve and open older saves in their original version.');check(save);st=saveJSON===undefined?clone(save):save;}
 else{
  if(!integer(prologueYears,0,100))throw TypeError('Invalid prologue');
  const w=world?clone(world):createWorld({seed,...(genre===undefined?{}:{genre})});initLocality(w);initSociety(w);initProgression(w);initEnterprise(w);initTechnique(w);initGathering(w);initGenre(w,genre??w.genreProfile?.id);if(ruleset==='integrated')initIntegrated(w);
  if(prologueYears)advanceWorld(w,365*prologueYears,{onDay:s=>{if(integratedState(s))tickSocialContinuity(s);tickSociety(s,1,{deferLocality:true});tickProgression(s);tickEnterprise(s);tickTechnique(s);tickIntegrated(s)}});
  st={version:4,revision:0,prologueYears,world:w,pending:{p:null,q:null},outcomes:{p:[],q:[]},journal:[]};
  st.initialHash=st.stateHash=digest(st);check(st);
 }
 const integrated=ruleset==='integrated'||integratedState(st.world);
 function adoptionPreview(){if(!integrated||integratedState(st.world))return st;if(IDs.some(k=>st.pending[k]))return null;return {...st,world:initIntegrated(clone(st.world))};}
 const index=new Map(st.journal.map(r=>[r.requestId,r]));
 function controller(aid){
  if(!IDs.includes(aid))throw Error('Unknown protagonist.');
  return {
   view:()=>projection(st,aid,integrated),
   preview:x=>{if(st.pending[aid])return fail('Task already queued.');const shadow=adoptionPreview();return shadow?clone(prepare(shadow,aid,x)):fail('Migração exige ambas trajetórias sem tarefas antigas pendentes.')},
   submit:(x,rev,requestId)=>{
    if(!str(requestId)||requestId.startsWith('#routine:')||!validAction(x))return fail('Invalid request/action.');
    const prior=index.get(requestId);
    if(prior){if(prior.actor!==aid||prior.expectedRevision!==rev||!eq(prior.action,x))return fail('Conflicting request ID.');return {ok:true,replayed:true,receipt:clone(prior.receipt)}}
    if(rev!==st.revision||st.pending[aid])return fail('Stale revision or busy protagonist.');
    const shadow=adoptionPreview();if(!shadow)return fail('Migração exige ambas trajetórias sem tarefas antigas pendentes.');const pre=prepare(shadow,aid,x);if(!pre.ok||!integer(pre.duration,1,36500))return fail(pre.reason??'Invalid duration.');
    // Keep historical entries immutable; only new body cloned.
    const {journal,...body}=st,d={...clone(body),journal:[...journal]},s=d.world,a=s.actors[aid],t={actor:aid,requestId,action:clone(x),prepared:clone(pre),startDay:s.day,dueDay:s.day+pre.duration,duration:pre.duration};
    if(integrated&&!integratedState(s))initIntegrated(s);
    d.pending[aid]=t;if(x.kind==='routine'){t.steps=[];t.current=routineStage(t,pre.step,s.day);t.dueDay=t.current.dueDay;}
    if(x.kind==='travel')a.travel={routeId:pre.routeId,kind:pre.routeKind,from:pre.from,to:pre.to,fromSite:pre.fromSite,toSite:pre.toSite,departedAt:s.day,arrivesAt:t.dueDay};
    let completed;try{if(x.kind==='travel'&&pre.gatePassage)beginLogisticsTravel(s,aid,pre);completed=advancePending(d);reconcileLocality(s);}catch(e){return fail('Uncommitted transition: '+e.message);}
    d.revision++;
    const receipt={actor:aid,revision:d.revision,day:s.day,queued:{kind:x.kind,duration:t.duration,startDay:t.startDay,...(x.kind==='routine'?{plannedSteps:x.repeat,estimatedMaxDays:pre.estimatedMaxDays}: {})},completedOwn:completed.filter(c=>c.actor===aid)};
    d.stateHash=digest(d);const r={actionSchema:integrated?7:6,actor:aid,requestId,expectedRevision:rev,action:clone(x),receipt:clone(receipt),previousHash:journal.at(-1)?.recordHash??d.initialHash,stateHash:d.stateHash};r.recordHash=hash(r);d.journal.push(r);
    if(!validState(d))return fail('Uncommitted invalid state.');
    let observation;try{observation=projection(d,aid,integrated);}catch(e){return fail('Uncommitted projection: '+e.message)}
    st=d;index.set(requestId,r);return {ok:true,receipt:clone(receipt),observation};
   }
  }
 }
 // Check canonical bytes *after* all loader initialization, not just before
 // validation: future load-time mutations must never become implicit migration.
 if(saveJSON!==undefined&&JSON.stringify(st)!==saveJSON)throw Error('Save JSON is not canonical.');
 return {controller,summary:()=>({seed:st.world.seed,genre:st.world.genreProfile?.id??'xianxia',revision:st.revision,day:st.world.day,year:Math.floor(st.world.day/365),worlds:Object.keys(st.world.worlds).length,polities:Object.keys(st.world.polities).length,regions:Object.keys(st.world.regions).length,sites:Object.keys(st.world.locality?.sites??{}).length,population:populationTotal(st.world),actors:IDs.map(k=>({id:k,alive:st.world.actors[k].alive,pending:!!st.pending[k]}))}),save:()=>clone(st),saveJSON:()=>JSON.stringify(st),lastCommitted:aid=>{if(!IDs.includes(aid))throw Error('Unknown protagonist.');const r=st.journal.findLast(x=>x.actor===aid);if(!r)return null;const {requestId,action,expectedRevision,receipt}=r;return clone({requestId,action,expectedRevision,receipt});}};
}
export function simulateHorizon({seed=20270103,years=100,genre}={}){
 if(!integer(years,1,500))throw Error('Bounded benchmark years 1..500.');
 let s=createWorld({seed,...(genre===undefined?{}:{genre})});initLocality(s);initSociety(s);initProgression(s);initEnterprise(s);initTechnique(s);initGathering(s);initGenre(s,genre??s.genreProfile?.id);const initial=totals(s),populationInitial=populationTotal(s),t=performance.now();advanceWorld(s,365*years,{onDay:v=>{tickSociety(v,1,{deferLocality:true});tickProgression(v);tickEnterprise(v);tickTechnique(v)}});
 if(!validateWorld(s)||!validateLocality(s)||!validateSociety(s)||!validateProgression(s)||!validateEnterprise(s)||!validateTechnique(s)||!validateGather(s)||!validateGenre(s))throw Error('Invalid world after horizon.');
 const final=totals(s),populationFinal=populationTotal(s);const resourceLedger=Object.fromEntries(Object.keys(initial).map(k=>[k,final[k]-initial[k]===s.metrics.created[k]-s.metrics.consumed[k]-s.metrics.lost[k]]));
 return {seed,years,day:s.day,populationInitial,populationFinal,populationLedger:populationFinal-populationInitial===s.metrics.births-s.metrics.deaths,resourceLedger,namedActors:Object.keys(s.actors).length,institutions:Object.keys(s.society.institutions).length,retainedEvents:s.events.length,archive:s.archive,elapsedMs:performance.now()-t,rssBytes:process.memoryUsage().rss,saveBytes:Buffer.byteLength(JSON.stringify(s)),worlds:Object.keys(s.worlds).length,polities:Object.keys(s.polities).length,regions:Object.keys(s.regions).length,sites:Object.keys(s.locality?.sites??{}).length,initial,final,metrics:s.metrics,world:s};
}
