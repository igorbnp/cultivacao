/** Opt-in administrative viewpoint selection. Not an in-world title, body,
 * population or resource transfer. Legacy p/q and their hereditary history
 * remain unchanged. Extra slots are stable and can be released/reactivated.
 */
import {SLOT_IDS,actorForSlot,allSlotIds,activeSlotIds,isControlledActor,wasControlledActor,pendingNPCObligation,invalidateCastIndex} from './integral-controller-slots.mjs';
import {sameSite} from './integral-locality.mjs';
const rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),int=(x,a=0,b=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const exact=(o,keys)=>rec(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const fail=reason=>({ok:false,reason}),clone=structuredClone;
const slotID=n=>'cast-'+String(n).padStart(6,'0');
export const MAX_ACTIVE_CAST=16,MAX_CAST_SLOTS=256;
export const CAST_DESCRIPTOR=Object.freeze({version:1,requires:['dynasty'],marker:w=>w.cast?{adoptedAt:w.cast.adoptedAt,adoptedRevision:w.cast.adoptedRevision}:null});
export const isCastAction=x=>['enroll-cast','release-cast'].includes(x?.kind);
export function validCastAction(x){return rec(x)&&(x.kind==='enroll-cast'&&exact(x,['kind','target'])&&id(x.target)||x.kind==='release-cast'&&exact(x,['kind']));}
export function initCast(s,revision){if(!s.controlSlots)throw Error('Cast requires dynasty slot registry.');s.cast??={version:1,adoptedAt:s.day,adoptedRevision:revision,sequence:0,slots:{}};return s.cast;}
const rowFor=(s,aid)=>Object.entries(s.cast?.slots??{}).find(([,row])=>row.actor===aid);
export function prepareCast(s,slot,x,pending){
 if(!s.cast||!validCastAction(x)||!activeSlotIds(s).includes(slot)||pending[slot])return fail('Ponto de vista convidado exige modo ativo e sem tarefa vigente.');
 const author=s.actors[actorForSlot(s,slot)];if(!author?.alive||author.travel)return fail('Seleção exige ponto de vista vivo e estacionário.');
 if(x.kind==='release-cast'){
  const row=s.cast.slots[slot];return row?.status==='active'&&!pendingNPCObligation(s,row.actor,pending)?{ok:true,duration:0,slot,actor:row.actor}:fail('Somente ponto de vista convidado livre de obrigações pode ser liberado.');
 }
 // Selection by physically visible identity; never query unseen remote
 // actor names, living state or commitments via this administrative action.
 const target=s.actors[x.target];
 if(!target?.alive||target.travel||!sameSite(s,author,target)||author.id===target.id||!Object.hasOwn(s.society.contacts[author.id]??{},target.id))return fail('Escolha uma pessoa conhecida e fisicamente presente.');
 const old=rowFor(s,target.id);
 if(isControlledActor(s,target.id)||wasControlledActor(s,target.id)&&!old||old&&old[1].status!=='released')return fail('Pessoa já controlada ou pertence a outra história de controle.');
 if(activeSlotIds(s).filter(k=>s.actors[actorForSlot(s,k)]?.alive).length>=MAX_ACTIVE_CAST||!old&&s.cast.sequence>=MAX_CAST_SLOTS)return fail('Limite do elenco.');
 if(pendingNPCObligation(s,target.id,pending))return fail('Pessoa possui compromisso real; não será apagado para mudar ponto de vista.');
 return {ok:true,duration:0,slot:old?.[0]??slotID(s.cast.sequence+1),actor:target.id,reactivated:!!old};
}
export function applyCast(s,slot,x,revision,pending,outcomes){
 const pre=prepareCast(s,slot,x,pending);if(!pre.ok)return pre;
 const author=actorForSlot(s,slot),event={kind:x.kind==='release-cast'?'released':pre.reactivated?'reactivated':'enrolled',day:s.day,revision,authorSlot:slot,authorActor:author};
 if(x.kind==='release-cast'){
  const row=s.cast.slots[slot];row.status='released';row.history.push(event);invalidateCastIndex(s);
  return {ok:true,result:{type:'cast-released',slot,actor:row.actor,day:s.day}};
 }
 let row=s.cast.slots[pre.slot];
 if(!row){s.cast.sequence++;row=s.cast.slots[pre.slot]={actor:pre.actor,status:'active',history:[]};pending[pre.slot]=null;outcomes[pre.slot]=[];}else row.status='active';
 row.history.push(event);invalidateCastIndex(s);
 return {ok:true,result:{type:pre.reactivated?'cast-reactivated':'cast-enrolled',slot:pre.slot,actor:pre.actor,day:s.day}};
}
/** User administrative summary, separate from the actor's projected knowledge
 * or any model/planner context. Released actors have no condition/location. */
export function castSummary(s,pending){
 if(!s.cast)return null;
 return allSlotIds(s).map(slot=>{const aid=actorForSlot(s,slot),a=s.actors[aid],row=s.cast.slots[slot],status=row?.status??(s.controlSlots?.slots?.[slot]?.retired?'retired':'active');return {slot,actor:aid,name:a.name,status,...(status==='active'?{alive:a.alive,pending:!!pending[slot],...(pending[slot]?{commitment:{kind:pending[slot].action.kind,dueDay:pending[slot].dueDay}}:{})}:{})};});
}
export function validateCast(st,hasCast){
 const s=st.world,c=s.cast;if(!c)return !st.journal.some(r=>hasCast(r)||isCastAction(r.action));
 try{
  if(!s.controlSlots||!exact(c,['version','adoptedAt','adoptedRevision','sequence','slots'])||c.version!==1||!int(c.adoptedAt,0,s.day)||!int(c.adoptedRevision,0,st.revision)||!int(c.sequence,0,MAX_CAST_SLOTS)||!rec(c.slots)||Object.keys(c.slots).length!==c.sequence)return false;
  if(Object.keys(c.slots).some((k,i)=>k!==slotID(i+1)))return false;
  const seenActors=new Set(Object.values(s.controlSlots.slots).flatMap(r=>r.history.map(x=>x.actor)));
  const rows=new Map();
  for(let i=1;i<=c.sequence;i++){const slot=slotID(i),r=c.slots[slot];if(!exact(r,['actor','status','history'])||!id(r.actor)||!s.actors[r.actor]||seenActors.has(r.actor)||!['active','released'].includes(r.status)||!Array.isArray(r.history)||!r.history.length)return false;seenActors.add(r.actor);rows.set(slot,{row:r,position:0,active:false});}
  const all=allSlotIds(s);if(!exact(st.pending,all)||!exact(st.outcomes,all)||activeSlotIds(s).filter(k=>s.actors[actorForSlot(s,k)]?.alive).length>MAX_ACTIVE_CAST)return false;
  let sequence=0;
  for(const r of st.journal){
   const has=hasCast(r),slot=r.slot??r.actor,old=rows.get(slot);
   if(old&&(!has||!old.active||old.row.actor!==r.actor))return false;
   if(!isCastAction(r.action))continue;
   if(!has||r.expectedRevision<c.adoptedRevision)return false;
   const out=r.receipt?.completedOwn?.[0],v=out?.result,q=r.receipt?.queued;
   if(!exact(v,['type','slot','actor','day'])||!int(v.day,c.adoptedAt,s.day)||q?.duration!==0||q.startDay!==v.day||out.actor!==r.actor||out.kind!==r.action.kind||out.requestId!==r.requestId||out.endDay!==v.day||out.startDay!==v.day||out.ok!==true)return false;
   const dest=rows.get(v.slot);if(!dest||dest.row.actor!==v.actor)return false;
   const event=dest.row.history[dest.position++];
   if(!exact(event,['kind','day','revision','authorSlot','authorActor'])||event.authorSlot!==slot||event.authorActor!==r.actor||event.revision!==r.expectedRevision+1||event.day!==v.day)return false;
   if(r.action.kind==='release-cast'){
    if(slot!==v.slot||!dest.active||event.kind!=='released'||v.type!=='cast-released')return false;dest.active=false;
   }else{
    if(r.action.target!==v.actor||dest.active||slot===v.slot||r.receipt.day!==v.day)return false;
    if(dest.position===1){if(v.slot!==slotID(++sequence)||event.kind!=='enrolled'||v.type!=='cast-enrolled')return false;}
    else if(event.kind!=='reactivated'||v.type!=='cast-reactivated')return false;
    dest.active=true;
   }
  }
  if(sequence!==c.sequence)return false;
  return [...rows.entries()].every(([slot,e])=>e.position===e.row.history.length&&e.active===(e.row.status==='active')&&(e.active||st.pending[slot]===null));
 }catch{return false;}
}
