import {taskParticipants,scheduledAdmissionIndex} from './integral-occupations.mjs';
import {npcAmbitionBusy} from './integral-npc-ambition-state.mjs';
/** Stable remote controller slots, never reused actor identities. Optional
 * dynasty mode uses these shared predicates; legacy saves keep p/q exactly. */
export const SLOT_IDS=Object.freeze(['p','q']);
const rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const int=(n,a=0,b=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const actorId=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,100}$/.test(x)&&!['__proto__','prototype','constructor'].includes(x);
export const allSlotIds=s=>s.cast?[...SLOT_IDS,...Object.keys(s.cast.slots).sort()]:SLOT_IDS;
export const activeSlotIds=s=>s.cast?[...SLOT_IDS,...Object.keys(s.cast.slots).sort().filter(k=>s.cast.slots[k].status==='active')]:SLOT_IDS;
export const actorForSlot=(s,k)=>SLOT_IDS.includes(k)?s.controlSlots?.slots?.[k]?.actor??k:Object.hasOwn(s.cast?.slots??{},k)?s.cast.slots[k].actor:null;
// Derived non-authoritative lookup. A world clone gets a separate WeakMap
// key; the only cast mutations explicitly invalidate it. Millions of NPC
// predicate calls do not allocate all historical slots or scan the cast.
const castIndex=new WeakMap();
export const invalidateCastIndex=s=>{if(s.cast)castIndex.delete(s.cast);};
export function slotForActor(s,aid){
 for(const k of SLOT_IDS)if(actorForSlot(s,k)===aid)return k;
 if(!s.cast)return null;
 let index=castIndex.get(s.cast);
 if(!index){index=new Map(Object.entries(s.cast.slots).filter(([,r])=>r.status==='active').map(([k,r])=>[r.actor,k]));castIndex.set(s.cast,index);}
 return index.get(aid)??null;
}
export const isControlledActor=(s,aid)=>slotForActor(s,aid)!==null;
export const wasControlledActor=(s,aid)=>SLOT_IDS.includes(aid)||SLOT_IDS.some(k=>s.controlSlots?.slots[k]?.history.some(x=>x.actor===aid))||Object.values(s.cast?.slots??{}).some(row=>row.actor===aid);
export const validLineageAction=x=>rec(x)&&(x.kind==='continue-lineage'&&Object.keys(x).length===2&&actorId(x.target)||x.kind==='retire-lineage'&&Object.keys(x).length===1);
export const isLineageAction=x=>x?.kind==='continue-lineage'||x?.kind==='retire-lineage';
export function initControlSlots(s,revision=0){
 if(!s.controlSlots)s.controlSlots={version:1,adoptedAt:s.day,adoptedRevision:revision,slots:Object.fromEntries(SLOT_IDS.map(k=>[k,{actor:k,history:[{actor:k,previous:null,day:s.day,revision}]}]))};
 return s.controlSlots;
}
function hasKnownLineage(s,previous,child){
 return !!child?.traits?.continuityBorn&&child.traits.parents?.includes(previous)&&!!Object.values(s.society?.continuity?.gestations??{}).find(g=>g.child===child.id&&g.status==='born'&&g.knownOutcome?.[previous]);
}
export function pendingNPCObligation(s,aid,pending){
 if(Object.values(s.clanSuccession?.records??{}).some(r=>r.vacancies.some(v=>v.councils.some(c=>c.status==='scheduled'&&c.date>=s.day&&(c.candidate===aid||c.voters.includes(aid))))))return true;
 if(npcAmbitionBusy(s,aid))return true;
 if(s.cast&&(s.regional||s.society?.npcAmbitions)){if((scheduledAdmissionIndex(s,pending).get(aid)??[]).some(r=>r.last>s.day))return true;for(const wrapper of Object.values(pending??{})){const t=wrapper?.action.kind==='routine'?wrapper.current:wrapper;if(taskParticipants(s,t?.action,t?.prepared).some(r=>r.actor===aid&&r.mode==='exclusive'))return true;}}
 if(Object.values(s.society?.contracts??{}).some(c=>c.worker===aid&&c.status==='active')||Object.values(s.enterprise?.contracts??{}).some(c=>c.worker===aid&&c.status==='active'))return true;
 if(Object.values(s.admissions?.applications??{}).some(c=>['scheduled','in-progress'].includes(c.status)&&[c.actor,c.examiner].includes(aid))||Object.values(s.admissions?.studies??{}).some(c=>c.status==='active'&&[c.actor,c.teacher].includes(aid))||Object.values(s.admissions?.demonstrations??{}).some(c=>c.status==='active'&&[c.actor,c.mentor].includes(aid)))return true;
 return Object.values(pending??{}).some(wrapper=>{
  if(!wrapper)return false;const t=wrapper.action.kind==='routine'?wrapper.current:wrapper,p=t?.prepared,x=t?.action;
  return t?.actor===aid||x?.kind==='sect-recovery'&&p?.leader===aid||[p?.mentor,p?.teacher,p?.sectDuty?.mentor,x?.target,x?.worker,x?.mentor].includes(aid);
 });
}
export function eligibleSuccessor(s,slot,target,pending={}){
 if(!SLOT_IDS.includes(slot))return {ok:false,reason:'Linhagem hereditária não se aplica a um ponto de vista convidado.'};
 const previous=actorForSlot(s,slot),old=s.actors[previous],child=s.actors[target];
 if(s.controlSlots?.slots?.[slot]?.retired)return {ok:false,reason:'Linhagem já encerrada definitivamente.'};
 if(!old||old.alive!==false)return {ok:false,reason:'A vida atual precisa terminar antes da continuidade.'};
 if(pending[slot])return {ok:false,reason:'Compromisso antigo precisa ser encerrado.'};
 if(!hasKnownLineage(s,previous,child))return {ok:false,reason:'Escolha descendente direto cuja existência foi conhecida na vida anterior.'};
 if(!child.alive||isControlledActor(s,target)||wasControlledActor(s,target))return {ok:false,reason:'Descendente não disponível para novo controle.'};
 if(child.travel||pendingNPCObligation(s,target,pending))return {ok:false,reason:'Descendente em viagem ou obrigação vigente; não se apaga compromisso para trocar o controle.'};
 return {ok:true,duration:0,previous,target,mode:'viewpoint-only'};
}
export function projectDynasty(s,slot,pending={}){
 const prev=actorForSlot(s,slot),a=s.actors[prev],history=s.controlSlots?.slots[slot]?.history??[{actor:slot,previous:null,day:null,revision:null}];
 const retired=s.controlSlots?.slots?.[slot]?.retired??null;
 const candidates=a&&!a.alive&&!retired?Object.values(s.actors).filter(x=>hasKnownLineage(s,prev,x)).map(x=>{const result=eligibleSuccessor(s,slot,x.id,pending);return {id:x.id,name:x.name,bornAt:x.bornAt,available:result.ok,...(result.ok?{}:{reason:result.reason})};}):[];
 return {slot,actor:prev,generation:history.length,history:history.map(r=>({...r})),status:retired?'retired':a?.alive?'living':candidates.some(c=>c.available)?'succession-available':'line-ended-or-waiting',candidates,...(retired?{retired:{...retired}}:{})};
}
export function adoptSuccessor(s,slot,target,revision,pending={}){
 const rule=eligibleSuccessor(s,slot,target,pending);if(!rule.ok)return rule;
 const c=s.controlSlots;if(!c)throw Error('Dynasty must be adopted before succession.');
 const entry={actor:target,previous:rule.previous,day:s.day,revision};
 c.slots[slot].actor=target;c.slots[slot].history.push(entry);
 return {ok:true,result:{type:'lineage-continued',slot,previous:rule.previous,actor:target,day:s.day,generation:c.slots[slot].history.length}};
}
export function eligibleRetirement(s,slot,pending={}){
 if(!SLOT_IDS.includes(slot))return {ok:false,reason:'Use liberação de elenco para um ponto de vista convidado.'};
 const actor=actorForSlot(s,slot);
 if(s.controlSlots?.slots?.[slot]?.retired)return {ok:false,reason:'Linhagem já encerrada definitivamente.'};
 if(s.actors[actor]?.alive!==false||pending[slot])return {ok:false,reason:'Somente uma vida encerrada e sem tarefa pendente pode aposentar a linhagem.'};
 return {ok:true,duration:0,previous:actor,mode:'retirement-only'};
}
export function retireLineage(s,slot,revision,pending={}){
 const pre=eligibleRetirement(s,slot,pending);if(!pre.ok)return pre;
 const row=s.controlSlots?.slots?.[slot];if(!row)throw Error('Dynasty must be adopted before retirement.');
 row.retired={actor:pre.previous,day:s.day,revision};
 return {ok:true,result:{type:'lineage-retired',slot,actor:pre.previous,retiredAt:s.day,permanent:true}};
}
export function validateControlSlots(s,revision){
 const c=s.controlSlots;if(c===undefined)return true;
 try{
  if(c.version!==1||!int(c.adoptedAt,0,s.day)||!int(c.adoptedRevision,0,revision)||!rec(c.slots)||Object.keys(c.slots).length!==2)return false;
  const used=new Set();
  for(const slot of SLOT_IDS){const row=c.slots[slot];if(!row||!Array.isArray(row.history)||!row.history.length||row.history[0].actor!==slot||row.history[0].previous!==null||row.history[0].day!==c.adoptedAt||row.history[0].revision!==c.adoptedRevision||row.actor!==row.history.at(-1).actor)return false;
   let prior;for(const r of row.history){if(!actorId(r.actor)||used.has(r.actor)||!s.actors[r.actor]||!int(r.day,c.adoptedAt,s.day)||!int(r.revision,c.adoptedRevision,revision))return false;used.add(r.actor);
    if(prior&&(!hasKnownLineage(s,prior.actor,s.actors[r.actor])||r.previous!==prior.actor||s.actors[prior.actor].alive!==false||r.day<prior.day||r.revision<=prior.revision||s.actors[prior.actor].traits.continuityDeathDay!==undefined&&r.day<s.actors[prior.actor].traits.continuityDeathDay))return false;
    prior=r;
   }
   if(row.retired!==undefined){const r=row.retired;if(!rec(r)||Object.keys(r).length!==3||r.actor!==row.actor||s.actors[row.actor]?.alive!==false||!int(r.day,prior.day,s.day)||!int(r.revision,prior.revision+1,revision)||s.actors[row.actor].traits.continuityDeathDay!==undefined&&r.day<s.actors[row.actor].traits.continuityDeathDay)return false;}
  }return true;
 }catch{return false;}
}
