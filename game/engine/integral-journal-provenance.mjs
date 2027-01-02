// Canonical authorization/receipt/outcome linkage shared by feature rulesets.
// This validates structural consistency; it does not authenticate a save
// against an owner who rewrites every dependent record and recomputes hashes.
const SLOT=['p','q'];
const rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const int=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const exact=(x,keys)=>rec(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const meta=x=>['continue-lineage','retire-lineage'].includes(x?.kind);

/** An immutable registry, not a field claimed by the incoming record, decides
 * which receipt grammar and historical owner mapping apply. Old v4–v7-only
 * journals are deliberately not reinterpreted by this stricter contract.
 * When opting into a new feature, pre-existing outcomes must refer to their
 * actual historical requester, but old receipts keep their original grammar.
 */
export function canonicalJournalIndex(st,{
 strictEnabled=st.journal.some(r=>int(r.actionSchema,8,13)),
 strictRecord=r=>int(r.actionSchema,8,13),
 slotRecord=r=>r?.actionSchema===8||r?.actionSchema===13,
 carryLegacyPending=()=>false,
 slots=SLOT,
 metaAction=meta,
}={}){
 if(!strictEnabled)return {legacyOnly:true};
 try{
  const sources=new Map(),outcomes=new Map(),pending=new Map(),strict=[];
  for(const [i,r] of st.journal.entries()){
   if(!rec(r)||typeof r.requestId!=='string'||!r.requestId.length||r.requestId.length>128||sources.has(r.requestId)||!rec(r.action)||r.expectedRevision!==i)return null;
   sources.set(r.requestId,r);
   if(strictRecord(r))strict.push(r);
  }
  for(const slot of slots){
   if(!Array.isArray(st.outcomes[slot]))return null;
   for(const o of st.outcomes[slot]){
    if(!rec(o))return null;
    const r=sources.get(o.requestId),owner=slotRecord(r)?r.slot:r?.actor,actor=r?.action.kind==='continue-lineage'?r.action.target:r?.actor;
    if(!r||owner!==slot||actor!==o.actor||o.kind!==r.action.kind||outcomes.has(o.requestId)||!int(o.endDay,0,st.world.day))return null;
    if(strictRecord(r)&&(o.startDay!==r.receipt?.queued?.startDay||!int(o.endDay,o.startDay,st.world.day)||typeof o.ok!=='boolean'||o.ok&&!rec(o.result)))return null;
    outcomes.set(o.requestId,o);
   }
   const t=st.pending[slot];if(t!==null){
    const r=sources.get(t?.requestId);
    // Behavioral feature adoption is quiescent. A representation-only
    // policy may explicitly allow a proven legacy pending request across that
    // boundary; never infer the exception from untrusted record fields.
    if(!r||!strictRecord(r)&&(!carryLegacyPending(r,st,t,slot)||!Array.isArray(r.receipt?.completedOwn)||r.receipt.completedOwn.length!==0)||(slotRecord(r)?r.slot:r.actor)!==slot||r.actor!==t.actor||!same(r.action,t.action)||r.receipt?.queued?.startDay!==t.startDay||r.receipt?.queued?.duration!==t.duration||outcomes.has(t.requestId)||pending.has(t.requestId)||!int(t.dueDay,st.world.day+1))return null;
    pending.set(t.requestId,t);
   }
  }
  let priorDay=null;
  for(const r of strict){
   const hasSlot=slotRecord(r),slot=hasSlot?r.slot:r.actor,a=r.action,receipt=r.receipt,q=receipt?.queued,own=receipt?.completedOwn,o=outcomes.get(r.requestId),t=pending.get(r.requestId),isMeta=metaAction(a);
   if(!slots.includes(slot)||!exact(receipt,['actor',...(hasSlot?['slot']:[]),'revision','day','queued','completedOwn'])||receipt.actor!==r.actor||hasSlot&&receipt.slot!==slot||!hasSlot&&r.slot!==undefined||receipt.revision!==r.expectedRevision+1||
    !int(receipt.day,priorDay??0,st.world.day)||!exact(q,a.kind==='routine'?['kind','duration','startDay','plannedSteps','estimatedMaxDays']:['kind','duration','startDay'])||q.kind!==a.kind||!int(q.startDay,0,receipt.day)||!int(q.duration,isMeta?0:1,isMeta?0:36500)||
    priorDay!==null&&q.startDay!==priorDay||a.kind==='routine'&&(q.plannedSteps!==a.repeat||!int(q.estimatedMaxDays,q.duration,36500))||
    !Array.isArray(own)||own.length>1||!!o===!!t||own.length===1&&(!o||o.endDay>receipt.day||!same(own[0],o))||o&&(o.endDay<receipt.day||r.expectedRevision===st.revision-1)&&own.length!==1||
    isMeta&&(!hasSlot||!o||own.length!==1||o.startDay!==o.endDay||!o.ok))return null;
   // Actions cannot finish before their beginning even when a later
   // counterpart causes preflight to stop them without advancing a day.
   priorDay=receipt.day;
  }
  return {sources,outcomes,pending,strict,legacyOnly:false};
 }catch{return null;}
}
