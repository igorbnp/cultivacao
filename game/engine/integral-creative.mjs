/** Player-authored workshop inventions: original composition, not a requested
 * world patch. One authoritative clock, workshop stock and production ledger.
 * Material and essence units become non-withdrawable finite tool capital.
 */
import {createHash} from 'node:crypto';
import {siteFor} from './integral-locality.mjs';
import {canAddResource,addResource} from './integral-wide-ledger.mjs';
import {emit} from './integral-world.mjs';
export const CREATIVE_KINDS=Object.freeze(['compose-project']);
const ROLES=Object.freeze({frame:{resource:'materials',min:2,max:12},guide:{resource:'materials',min:1,max:6},balance:{resource:'materials',min:1,max:6},seal:{resource:'essence',min:1,max:4},inscription:{resource:'essence',min:1,max:4}});
const BASE=Object.freeze({pottery:{input:1,output:2,wear:2,energy:2},tools:{input:2,output:1,wear:3,energy:2}});
const clone=structuredClone,int=(v,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
const exact=(x,req,opt=[])=>record(x)&&req.every(k=>Object.hasOwn(x,k))&&Object.keys(x).every(k=>req.includes(k)||opt.includes(k));
const id=x=>typeof x==='string'&&/^[\w.:-]{1,128}$/u.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const text=(x,max)=>typeof x==='string'&&x.trim().length>0&&x.length<=max&&!/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(x);
const fail=reason=>({ok:false,reason}),done=(type,data)=>({ok:true,result:{type,...data}});
const card=s=>s.enterprise?.creative;
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const key=x=>JSON.stringify(x);
const sortedParts=parts=>[...parts].sort((a,b)=>a.role.localeCompare(b.role)).map(x=>({role:x.role,amount:x.amount}));
const quantities=parts=>Object.fromEntries(parts.map(p=>[p.role,p.amount]));
export const creativeState=s=>card(s)?.version===1;
export function initCreative(s,revision=0){
 if(!s.enterprise)throw Error('Creative projects require the canonical enterprise ledger.');
 s.enterprise.creative??={version:1,adoptedAt:s.day,adoptedRevision:revision,seq:0,projects:{},requests:{},metrics:{materials:0,essence:0,completed:0,failed:0,interrupted:0,uses:0}};
 return s;
}
export function validCreativeAction(x){
 if(!exact(x,['kind','workshop','name','goal','components','days'],['method','replace'])||x.kind!=='compose-project'||!id(x.workshop)||!text(x.name,80)||!text(x.goal,240)||!int(x.days,2,30)||Object.hasOwn(x,'method')&&!id(x.method)||Object.hasOwn(x,'replace')&&typeof x.replace!=='boolean'||!Array.isArray(x.components)||x.components.length<2||x.components.length>5)return false;
 const parts=[...x.components];if(!parts.every(p=>exact(p,['role','amount'])&&Object.hasOwn(ROLES,p.role)&&int(p.amount,ROLES[p.role].min,ROLES[p.role].max))||new Set(parts.map(p=>p.role)).size!==parts.length)return false;
 const q=quantities(parts);return !!q.frame&&!!(q.guide||q.balance||q.seal&&q.inscription);
}
/** Deterministic design calculation. Free descriptive name/goal never grants
 * effects; material composition, craft, knowledge, effort and workshop do. */
export function deriveCreativeDesign(x,craft,evidence){
 if(!validCreativeAction(x)||!Object.hasOwn(BASE,craft)||!exact(evidence,['craft','study','cultivation','condition','methodPractice'])||!int(evidence.craft,1,10)||!int(evidence.study,0,10)||!int(evidence.cultivation,0,10)||!int(evidence.condition,1,100)||!int(evidence.methodPractice,0)||(!x.method&&evidence.methodPractice!==0)||(x.method&&evidence.methodPractice<30))return null;
 const q=quantities(x.components),costs={materials:0,essence:0};for(const p of x.components)costs[ROLES[p.role].resource]+=p.amount;
 const functions=(q.guide?1:0)+(q.balance?1:0)+(q.seal&&q.inscription?1:0);
 const weight=costs.materials+2*costs.essence,minDays=Math.max(2,Math.ceil(weight/3)+x.components.length-1);
 const difficulty=8+2*functions+(costs.essence?2:0)+Math.floor(Math.max(0,weight-8)/4);
 const technique=x.method?Math.min(4,2+Math.floor(evidence.methodPractice/60)):0;
 const skill=2*evidence.craft+evidence.study+(costs.essence?evidence.cultivation:0)+Math.floor(evidence.condition/25)+Math.min(8,Math.max(0,x.days-minDays))+technique;
 const chance=clamp(50+6*(skill-difficulty),8,92);
 const effects={inputReduction:q.guide&&craft==='tools'?1:0,outputBonus:q.guide&&craft==='pottery'?1:0,wearReduction:q.balance?1:0,energyReduction:q.seal&&q.inscription?1:0};
 const durabilityBase=2*q.frame+(q.guide??0)+(q.balance??0)+3*(q.seal??0)+2*(q.inscription??0);
 return {costs,minDays,difficulty,skill,chance,effects,durabilityBase,energyPerDay:2,wearPerDay:1};
}
function installed(s,w){const p=w?.installedCreativeProject&&card(s)?.projects[w.installedCreativeProject];return p?.artifact?.status==='active'&&p.artifact.remainingUses>0?p:null;}
function localWorkshop(s,aid,wid){
 const a=s.actors[aid],w=s.enterprise?.workshops[wid];return a?.alive&&!a.travel&&w?.owner===aid&&a.site===w.site&&siteFor(s,a)?{a,w}:null;
}
const activeHire=(s,w)=>Object.values(s.enterprise?.contracts??{}).some(c=>c.workshop===w.id&&c.status==='active');
const canPay=(s,w,costs)=>Object.entries(costs).every(([k,n])=>int(w.stock[k],n)&&canAddResource(s,'consumed',k,n));
function evidenceFor(s,a,w,x){
 const m=x.method?s.progression?.methods?.[x.method]:null;
 if(x.method&&(!m||m.owner!==a.id||m.discipline!=='craft'||m.practiceDays<30))return null;
 return {craft:a.skills?.craft??0,study:a.skills?.study??0,cultivation:a.skills?.cultivation??0,condition:w.condition,methodPractice:m?.practiceDays??0};
}
export function prepareCreative(s,aid,x){
 if(!creativeState(s)||!validCreativeAction(x))return fail('Projeto criativo exige o conjunto de regras explícito e componentes válidos.');
 const local=localWorkshop(s,aid,x.workshop);if(!local)return fail('Oficina própria, presença física e personagem vivo exigidos.');
 const {a,w}=local,previous=installed(s,w),evidence=evidenceFor(s,a,w,x),design=evidence&&deriveCreativeDesign(x,w.craft,evidence);
 if(Math.floor((s.day-a.bornAt)/365)<16||w.status!=='active'||a.energy<2||w.condition<1||activeHire(s,w))return fail('Oficina ativa, capacidade de labor e agenda livre de outros trabalhadores exigidas.');
 if(previous&&!x.replace)return fail('Já existe um artefato funcional instalado. Solicite substituição explícita ou use-o até esgotar.');
 if(!design)return fail('Competência de ofício e método conhecido/praticado exigidos.');
 if(x.days<design.minDays)return fail('O desenho exige pelo menos '+design.minDays+' dias físicos.');
 if(!canPay(s,w,design.costs))return fail('Materiais e essência precisam estar na custódia real da oficina.');
 return {ok:true,duration:x.days,site:w.site,projectDesign:design,evidence,replacedProject:previous?.id??null,costs:design.costs,scope:'Protótipo de oficina; o objetivo escrito é descritivo. Efeitos limitados aos componentes. Insumos consumidos no primeiro dia de trabalho, sem garantia de sucesso.'};
}
function runFor(s,requestId){const c=card(s),p=c?.requests[key(requestId)];return p?c.projects[p]:null;}
function newRun(s,t){
 const c=card(s),x=t.action,id='creative-project-'+(++c.seq),w=s.enterprise.workshops[x.workshop];
 const p={id,requestId:t.requestId,actor:t.actor,workshop:x.workshop,site:t.prepared.site,craft:w.craft,action:clone(x),components:sortedParts(x.components),evidence:clone(t.prepared.evidence),design:clone(t.prepared.projectDesign),replacedProject:t.prepared.replacedProject??null,startedAt:t.startDay,lastDay:t.startDay,plannedDays:x.days,worked:0,paid:{materials:0,essence:0},status:'active',finishedAt:null,reason:null,roll:null,artifact:null};
 c.projects[id]=p;c.requests[key(t.requestId)]=id;return p;
}
export function preflightCreativeDay(s,t,nextDay=s.day+1){
 if(!creativeState(s)||!validCreativeAction(t.action)||typeof t.requestId!=='string'||nextDay!==s.day+1||!int(nextDay,t.startDay+1,t.startDay+t.action.days))return fail('Dia de projeto inválido.');
 const x=t.action,p=runFor(s,t.requestId),local=localWorkshop(s,t.actor,x.workshop);
 if(!local||local.w.site!==t.prepared.site||local.w.status!=='active'||local.w.condition<1||local.a.energy<2||activeHire(s,local.w))return fail('A oficina, o trabalhador ou a agenda perderam a capacidade de projeto.');
 if(p){
  if(p.status!=='active'||p.actor!==t.actor||p.workshop!==x.workshop||p.lastDay!==nextDay-1||p.worked>=p.plannedDays)return fail('Dia repetido ou projeto incompatível.');
 }else{
  if(nextDay!==t.startDay+1||!t.prepared.projectDesign||!canPay(s,local.w,t.prepared.projectDesign.costs))return fail('Insumos da oficina não permitem o primeiro dia de projeto.');
 }
 return {ok:true};
}
export function dayCreative(s,t,nextDay=s.day+1){
 const pre=preflightCreativeDay(s,t,nextDay);if(!pre.ok)return {blocked:true,reason:pre.reason};
 const local=localWorkshop(s,t.actor,t.action.workshop),{a,w}=local,c=card(s),p=runFor(s,t.requestId)??newRun(s,t);
 if(p.worked===0){
  for(const [k,n] of Object.entries(p.design.costs)){w.stock[k]-=n;addResource(s,'consumed',k,n);p.paid[k]=n;c.metrics[k]+=n;}
 }
 a.energy-=p.design.energyPerDay;w.condition-=p.design.wearPerDay;p.worked++;p.lastDay=nextDay;
 return {worked:p.worked,requested:p.plannedDays};
}
function semanticRoll(s,p){
 // Labels, request IDs and component ordering do not change the draw.
 const b=createHash('sha256').update(JSON.stringify([s.seed,p.actor,p.workshop,p.site,p.startedAt,p.plannedDays,p.components,p.action.method??null,p.evidence])).digest();
 return 1+b.readUInt32BE(0)%100;
}
function artifactFor(p,roll,day){
 const quality=clamp(1+Math.floor((p.design.chance-roll)/25),1,3),initialUses=clamp(p.design.durabilityBase+4*quality,1,48);
 return {id:'artifact-'+p.id.slice('creative-project-'.length),name:p.action.name.trim(),quality,initialUses,remainingUses:initialUses,effects:clone(p.design.effects),installedAt:day,retiredAt:null,status:'active',uses:[]};
}
export function completeCreative(s,t,blockedReason=null){
 if(!creativeState(s)||!validCreativeAction(t.action)||!t.prepared.projectDesign||typeof t.requestId!=='string')return fail('Contexto de projeto inválido.');
 const c=card(s),p=runFor(s,t.requestId)??newRun(s,t),w=s.enterprise.workshops[p.workshop],a=s.actors[p.actor];
 if(p.status!=='active')return fail('Projeto já encerrado.');
 if(blockedReason||!a?.alive||a.travel||a.site!==p.site||p.worked!==p.plannedDays){
  p.status='interrupted';p.reason=String(blockedReason??'Presença, vida ou dias de labor insuficientes.').slice(0,250);c.metrics.interrupted++;
 }else{
  if(s.day!==p.startedAt+p.plannedDays)return fail('Projeto não atingiu o prazo físico.');
  p.roll=semanticRoll(s,p);
  if(p.roll<=p.design.chance){
   p.status='success';p.artifact=artifactFor(p,p.roll,s.day);
   const old=installed(s,w);
   if(old){if(!p.action.replace||old.id!==p.replacedProject)return fail('Instalação anterior mudou.');old.artifact.status='retired';old.artifact.retiredAt=s.day;}
   w.installedCreativeProject=p.id;c.metrics.completed++;
  }else{p.status='failed';p.reason='O protótipo não atingiu a qualidade necessária.';c.metrics.failed++;}
 }
 p.finishedAt=s.day;
 const result={project:p.id,name:p.action.name,worked:p.worked,requested:p.plannedDays,paid:clone(p.paid),chance:p.design.chance,roll:p.roll,success:p.status==='success',reason:p.reason,...(p.artifact?{artifact:clone(p.artifact)}:{})};
 emit(s,'creative-project-'+p.status,{actor:p.actor,site:p.site,region:w.region,project:p.id,public:false,audience:[p.actor]});
 return done('creative-project-'+p.status,result);
}
/** Existing production calls this before consuming inputs. No separate payout. */
export function creativeRecipe(s,w,base){
 const p=installed(s,w),f=p?.artifact.effects;
 return f?{...base,input:Math.max(1,base.input-f.inputReduction),output:base.output+f.outputBonus,wear:Math.max(1,base.wear-f.wearReduction),energy:Math.max(1,2-f.energyReduction),artifact:p.id}:{...base,energy:2};
}
export function spendCreativeUse(s,w,a,day,source,recipe){
 if(!recipe.artifact)return;
 const p=installed(s,w);if(!p||p.id!==recipe.artifact||!record(source)||!['owner','contract'].includes(source.kind)||typeof source.id!=='string')throw Error('Creative production use invariant.');
 const f=p.artifact;
 if(f.uses.some(u=>u.actor===a.id&&u.day===day))throw Error('Creative tool used twice by one actor in a day.');
 f.uses.push({actor:a.id,day,source:clone(source),input:recipe.input,output:recipe.output,wear:recipe.wear,energy:recipe.energy});
 f.remainingUses--;card(s).metrics.uses++;
 if(f.remainingUses===0){f.status='depleted';f.retiredAt=day;delete w.installedCreativeProject;}
}
export function projectCreative(s,aid){
 const a=s.actors[aid],c=card(s);if(!c||!a)return null;
 return {version:1,projects:Object.values(c.projects).filter(p=>p.actor===aid).map(p=>{
  const w=s.enterprise.workshops[p.workshop],out=clone(p);
  if(out.artifact&&(!a.alive||a.travel||a.site!==w.site||w.owner!==aid)){
   const {id,name,quality,initialUses,effects,installedAt}=out.artifact;out.artifact={id,name,quality,initialUses,effects,installedAt,notice:'Estado atual e desgaste exigem presença na oficina.'};
  }
  return out;
 }),scope:'Projetos próprios; componentes determinam efeitos limitados na produção, não o objetivo escrito.'};
}
export function validateCreative(s){
 try{
 const c=card(s);if(!c)return !Object.values(s.enterprise?.workshops??{}).some(w=>w.installedCreativeProject!==undefined);
 if(c.version!==1||!int(c.adoptedAt,0,s.day)||!int(c.adoptedRevision)||!int(c.seq)||!record(c.projects)||!record(c.requests)||!exact(c.metrics,['materials','essence','completed','failed','interrupted','uses'])||!Object.values(c.metrics).every(v=>int(v)))return false;
 const sum={materials:0,essence:0,completed:0,failed:0,interrupted:0,uses:0},active=new Set(),usedSources=new Set();let count=0;
 for(const [pid,p] of Object.entries(c.projects)){
  count++;const w=s.enterprise.workshops[p.workshop],a=s.actors[p.actor],x=p.action;
  if(!exact(p,['id','requestId','actor','workshop','site','craft','action','components','evidence','design','replacedProject','startedAt','lastDay','plannedDays','worked','paid','status','finishedAt','reason','roll','artifact'])||pid!==p.id||!/^creative-project-[1-9][0-9]*$/.test(pid)||!int(Number(pid.slice(17)),1,c.seq)||!w||!a||p.site!==w.site||p.craft!==w.craft||!validCreativeAction(x)||x.workshop!==p.workshop||c.requests[key(p.requestId)]!==pid||typeof p.requestId!=='string'||!int(p.startedAt,c.adoptedAt,s.day)||!int(p.plannedDays,2,30)||p.plannedDays!==x.days||!int(p.worked,0,p.plannedDays)||p.lastDay!==p.startedAt+p.worked||p.lastDay>s.day||JSON.stringify(p.components)!==JSON.stringify(sortedParts(x.components))||!['active','success','failed','interrupted'].includes(p.status))return false;
  const design=deriveCreativeDesign(x,p.craft,p.evidence);if(!design||p.plannedDays<design.minDays||JSON.stringify(design)!==JSON.stringify(p.design)||!exact(p.paid,['materials','essence'])||Object.keys(p.paid).some(k=>p.paid[k]!== (p.worked?design.costs[k]:0)))return false;
  if(x.method){const m=s.progression?.methods?.[x.method];if(!m||m.owner!==p.actor||m.discipline!=='craft'||m.practiceDays<p.evidence.methodPractice)return false;}
  if(p.replacedProject!==null){const prior=c.projects[p.replacedProject];if(!prior||prior.workshop!==p.workshop||!prior.artifact||prior.finishedAt>p.startedAt||!x.replace)return false;}
  for(const k of ['materials','essence'])sum[k]+=p.paid[k];
  if(p.status==='active'){if(p.finishedAt!==null||p.reason!==null||p.roll!==null||p.artifact!==null||p.worked>=p.plannedDays)return false;continue;}
  if(p.finishedAt!==p.lastDay||!int(p.finishedAt,p.startedAt,s.day))return false;
  if(p.status==='interrupted'){if(p.roll!==null||p.artifact!==null||!text(p.reason,250))return false;sum.interrupted++;continue;}
  if(p.worked!==p.plannedDays||p.finishedAt!==p.lastDay||p.roll!==semanticRoll(s,p)||((p.status==='success')!==(p.roll<=design.chance)))return false;
  if(p.status==='failed'){if(p.artifact!==null||!text(p.reason,250))return false;sum.failed++;continue;}
  if(p.reason!==null)return false;sum.completed++;const f=p.artifact,expected=artifactFor(p,p.roll,p.finishedAt);
  if(!exact(f,['id','name','quality','initialUses','remainingUses','effects','installedAt','retiredAt','status','uses'])||f.id!==expected.id||f.name!==expected.name||f.quality!==expected.quality||f.initialUses!==expected.initialUses||JSON.stringify(f.effects)!==JSON.stringify(expected.effects)||f.installedAt!==p.finishedAt||!int(f.remainingUses,0,f.initialUses)||!Array.isArray(f.uses)||f.uses.length!==f.initialUses-f.remainingUses||!['active','retired','depleted'].includes(f.status))return false;
  if(f.status==='active'){if(!f.remainingUses||f.retiredAt!==null||w.installedCreativeProject!==pid||active.has(w.id))return false;active.add(w.id);}
  else if(!int(f.retiredAt,f.installedAt,s.day)||w.installedCreativeProject===pid||f.status==='depleted'&&(f.remainingUses!==0||f.uses.at(-1)?.day!==f.retiredAt)||f.status==='retired'&&(f.remainingUses===0||!Object.values(c.projects).some(n=>n.status==='success'&&n.replacedProject===pid&&n.finishedAt===f.retiredAt)))return false;
  const used=new Set();let priorUseDay=f.installedAt;const at={...BASE[w.craft],input:Math.max(1,BASE[w.craft].input-f.effects.inputReduction),output:BASE[w.craft].output+f.effects.outputBonus,wear:Math.max(1,BASE[w.craft].wear-f.effects.wearReduction),energy:Math.max(1,2-f.effects.energyReduction)};
  for(const u of f.uses){
   const uid=key([u.actor,u.day]);if(!exact(u,['actor','day','source','input','output','wear','energy'])||!s.actors[u.actor]||!int(u.day,f.installedAt+1,f.retiredAt??s.day)||used.has(uid)||u.day<priorUseDay||!exact(u.source,['kind','id'])||typeof u.source.id!=='string'||['input','output','wear','energy'].some(k=>u[k]!==at[k]))return false;
   const sourceDay=key([u.source.kind,u.source.id,u.day]);if(usedSources.has(sourceDay))return false;usedSources.add(sourceDay);used.add(uid);priorUseDay=u.day;
   if(u.source.kind==='owner'){const r=s.enterprise.runs[key(u.source.id)];if(!r||r.actor!==u.actor||r.workshop!==w.id||!int(r.worked,1,r.requested)||!int(u.day,r.startDay+1,Math.min(r.lastDay,r.startDay+r.worked)))return false;}
   else if(u.source.kind==='contract'){const r=s.enterprise.contracts[u.source.id];if(!r||r.worker!==u.actor||r.workshop!==w.id||!int(r.worked,1,r.days)||!int(u.day,r.startDay+1,Math.min(r.lastDay,r.startDay+r.worked)))return false;}
   else return false;
  }
  sum.uses+=f.uses.length;
 }
 if(count!==c.seq||Object.keys(c.requests).length!==count||Object.values(s.enterprise.workshops).some(w=>w.installedCreativeProject!==undefined&&!active.has(w.id)))return false;
 return Object.keys(sum).every(k=>int(sum[k])&&sum[k]===c.metrics[k]);
 }catch{return false;}
}
export function validateCreativeJournal(st,{recordHasCreative=r=>r.actionSchema===12,slotRecord=()=>false}={}){
 try{
 const c=card(st.world);if(!c)return !st.journal.some(recordHasCreative);
 if(c.adoptedRevision>st.revision||st.journal.some((r,i)=>(i>=c.adoptedRevision)!==recordHasCreative(r)))return false;
 const journal=new Map(st.journal.map(r=>[r.requestId,r])),completions=new Map();
 // A use must be attributable to an actual paid contract or owner production
 // request/stage, not just a self-consistent invented enterprise row.
 const allOutcomes=new Map(Object.values(st.outcomes).flat().map(o=>[o.requestId,o]));
 const tasks=new Map(Object.values(st.pending).filter(Boolean).map(t=>[t.requestId,t]));
 const ownerSources=new Map(),contractSources=new Map();
 for(const r of st.journal){
  const a=r.action,o=allOutcomes.get(r.requestId),t=tasks.get(r.requestId);
  if(a.kind==='hire-worker'&&o?.ok&&o.result?.type==='workshop-worker-hired'){
   const id=o.result.id;if(contractSources.has(id))return false;
   contractSources.set(id,{a,o});
  }
  if(a.kind==='produce-workshop')ownerSources.set(r.requestId,{a,actor:r.actor,start:r.receipt?.queued?.startDay,out:o,task:t});
  if(a.kind==='routine'&&a.step?.kind==='produce-workshop'){
   const steps=o?.result?.steps??t?.steps??[];
   if(!Array.isArray(steps)||steps.length>a.repeat)return false;
   for(const [i,step]of steps.entries()){
    const id='#routine:'+createHash('sha256').update(JSON.stringify([r.requestId,i])).digest('hex');
    ownerSources.set(id,{a:a.step,actor:r.actor,start:step.startDay,out:step});
   }
   if(t?.current){const id='#routine:'+createHash('sha256').update(JSON.stringify([r.requestId,steps.length])).digest('hex');if(t.current.requestId!==id)return false;ownerSources.set(id,{a:a.step,actor:r.actor,start:t.current.startDay,task:t.current});}
  }
 }
 for(const p of Object.values(c.projects))for(const u of p.artifact?.uses??[]){
  if(u.source.kind==='owner'){
   const run=st.world.enterprise.runs[key(u.source.id)],src=ownerSources.get(u.source.id);
   if(!src||src.actor!==u.actor||src.a.workshop!==p.workshop||src.a.days!==run.requested||src.start!==run.startDay)return false;
   if(src.out){if(!src.out.ok||src.out.result?.type!=='workshop-production'||src.out.result.worked!==run.worked||src.out.result.requested!==run.requested||!run.closed)return false;}
   else if(!src.task||src.task.actor!==u.actor||src.task.startDay!==run.startDay||src.task.duration!==run.requested||run.closed)return false;
  }else{
   const contract=st.world.enterprise.contracts[u.source.id],src=contractSources.get(u.source.id);
   if(!src||src.a.workshop!==p.workshop||src.a.worker!==u.actor||src.a.days!==contract.days||src.a.wage!==contract.wage||src.o.endDay!==contract.startDay||src.o.result.escrow!==contract.days*contract.wage)return false;
  }
 }

 for(const [slot,outcomes] of Object.entries(st.outcomes))for(const o of outcomes){
  if(o.kind!=='compose-project')continue;
  const r=journal.get(o.requestId);if(!r||(slotRecord(r)?r.slot:r.actor)!==slot||r.actor!==o.actor||completions.has(o.requestId)||!c.requests[key(o.requestId)]||journal.get(o.requestId)?.action?.kind!=='compose-project')return false;
  completions.set(o.requestId,o);
 }
 for(const r of st.journal.filter(recordHasCreative)){
  const receipt=r.receipt;
  if(!record(receipt)||!Array.isArray(receipt.completedOwn))return false;
  for(const o of receipt.completedOwn.filter(v=>v.kind==='compose-project')){
   if(o.actor!==r.actor||receipt.actor!==r.actor||o.endDay!==receipt.day||JSON.stringify(completions.get(o.requestId))!==JSON.stringify(o))return false;
  }
  if(r.action.kind==='compose-project'){
   if(receipt.actor!==r.actor||receipt.revision!==r.expectedRevision+1||!int(receipt.day,receipt.queued?.startDay,st.world.day)||receipt.queued?.kind!=='compose-project'||receipt.queued?.duration!==r.action.days||!int(receipt.queued?.startDay,0,receipt.day))return false;
   const o=completions.get(r.requestId);if(o&&o.endDay<receipt.day)return false;
  }
 }
 for(const p of Object.values(c.projects)){
  const r=journal.get(p.requestId);if(!r||!recordHasCreative(r)||r.actor!==p.actor||r.receipt?.queued?.startDay!==p.startedAt||JSON.stringify(r.action)!==JSON.stringify(p.action))return false;
  if(p.status==='active'){const t=st.pending[slotRecord(r)?r.slot:r.actor];if(!t||t.requestId!==p.requestId||t.action.kind!=='compose-project'||completions.has(p.requestId))return false;}
  else{
   const o=completions.get(p.requestId);
   const expected={type:'creative-project-'+p.status,project:p.id,name:p.action.name,worked:p.worked,requested:p.plannedDays,paid:p.paid,chance:p.design.chance,roll:p.roll,success:p.status==='success',reason:p.reason,...(p.artifact?{artifact:artifactFor(p,p.roll,p.finishedAt)}:{})};
   if(!o||o.actor!==p.actor||o.kind!=='compose-project'||o.startDay!==p.startedAt||o.endDay!==p.finishedAt||o.ok!==true||JSON.stringify(o.result)!==JSON.stringify(expected))return false;
  }
 }
 for(const r of st.journal.filter(r=>r.action.kind==='compose-project'))if(!c.requests[key(r.requestId)]&&st.pending[slotRecord(r)?r.slot:r.actor]?.requestId!==r.requestId)return false;
 return true;
 }catch{return false;}
}
