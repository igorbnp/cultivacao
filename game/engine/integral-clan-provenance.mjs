/** Bind persisted macro offices and political decisions to the common
 * canonical request/completion index. Historical qualified genesis is an
 * explicitly separate premise; it cannot replace a witnessed player act. */
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function validateClanRegionalJournal(st,provenance,hasFeature){
 const w=st.world;
 if(!w.regional&&!w.clans)return true;
 if(provenance.legacyOnly&&st.journal.length)return false; // no adopted record on a nonempty legacy journal
 try{
  const required=new Set(['regional-endorsement-requested','regional-endorsement-support','regional-endorsement-oppose','regional-endorsement-withdrawn','regional-seat-proposed','regional-seat-granted','regional-seat-declined','regional-seat-revoked','regional-budget-issued','regional-budget-returned','regional-delivery','clan-registered','clan-license-requested','clan-license-granted','clan-license-declined','clan-license-revoked','clan-officer-appointed','clan-renewal-requested','clan-license-renewed','clan-renewal-declined','clan-gate-petitioned','clan-gate-permit-granted','clan-gate-permit-declined','clan-directive-dispatched','clan-directive-accepted','clan-directive-declined','clan-funding-dispatched','clan-funding-deposited','clan-report-dispatched','clan-directive']);
  const byType=new Map(),used=new Set(),policyLast=new Map();
  for(const [id,o]of provenance.outcomes??[]){if(!o.ok||!required.has(o.result?.type))continue;const r=provenance.sources.get(id),feature=r.action.kind.startsWith('regional-')?'regional':'clans';if(!hasFeature(r,feature))return false;const rows=byType.get(o.result.type)??[];rows.push({id,o,r,a:r.action,v:o.result});byType.set(o.result.type,rows);}
  function bind(type,day,actor,pred,optional=false){const rows=(byType.get(type)??[]).filter(x=>!used.has(x.id)&&x.o.endDay===day&&(!actor||x.r.actor===actor)&&pred(x));if(rows.length===0&&optional)return true;if(rows.length!==1)return false;used.add(rows[0].id);return true;}
  for(const b of Object.values(w.regional?.ballots??{})){
   if(!bind('regional-endorsement-requested',b.offeredAt,b.applicant,x=>x.a.kind==='regional-request-endorsement'&&x.a.mandate===b.mandate&&x.a.resident===b.resident&&x.v.ballot===b.id&&x.v.site===b.site&&x.v.required===b.required&&x.v.population===b.population))return false;
   if(b.reason==='explicit-resident-response'&&!bind('regional-endorsement-'+b.answer,b.answeredAt,b.resident,x=>x.a.kind==='regional-answer-endorsement'&&x.a.ballot===b.id&&x.a.answer===b.answer&&x.v.ballot===b.id))return false;
   if(b.status==='withdrawn'&&!bind('regional-endorsement-withdrawn',b.closedAt,b.resident,x=>x.a.kind==='regional-withdraw-endorsement'&&x.a.ballot===b.id&&x.v.ballot===b.id))return false;
  }
  for(const s of Object.values(w.regional?.seats??{})){
   if(!bind('regional-seat-proposed',s.offeredAt,s.applicant,x=>x.a.kind==='regional-propose-seat'&&x.a.region===s.region&&x.a.term===s.term&&x.v.seat===s.id&&eq(x.v.ballots,s.ballots)))return false;
   if(s.reason==='explicit-council-response'){const accepted=s.grantedAt!==undefined;if(!bind(accepted?'regional-seat-granted':'regional-seat-declined',s.answeredAt,s.official,x=>x.a.kind==='regional-answer-seat'&&x.a.seat===s.id&&x.a.answer===(accepted?'accept':'decline')&&x.v.seat===s.id))return false;}
   if(s.status==='revoked'&&!bind('regional-seat-revoked',s.closedAt,s.official,x=>x.a.kind==='regional-revoke-seat'&&x.a.seat===s.id&&x.v.seat===s.id,true))return false;
   for(const b of Object.values(s.budgets)){if(!bind('regional-budget-issued',b.issuedAt,s.applicant,x=>x.a.kind==='regional-budget'&&x.a.seat===s.id&&x.a.site===b.site&&x.a.amount===b.amount&&x.v.seat===s.id&&x.v.site===b.site&&x.v.amount===b.amount))return false;
    for(const r of b.receipts)if(!bind('regional-delivery',r.day,s.applicant,x=>x.a.kind==='regional-deliver'&&x.a.seat===s.id&&x.a.amount===r.amount&&x.v.seat===s.id&&x.v.site===b.site&&x.v.amount===r.amount))return false;
    for(const r of b.returns)if(!bind('regional-budget-returned',r.day,s.applicant,x=>x.a.kind==='regional-return-budget'&&x.a.seat===s.id&&x.a.site===b.site&&x.a.amount===r.amount&&x.v.seat===s.id&&x.v.site===b.site&&x.v.amount===r.amount))return false;
   }
  }
  const z=w.clans;if(z){
   function policy(branch,day,phase,value){const old=policyLast.get(branch);if(!old||day>old.day||day===old.day&&phase>=old.phase)policyLast.set(branch,{day,phase,value});}
   for(const x of byType.get('clan-directive')??[]){if(x.a.kind!=='clan-directive'||x.a.branch!==x.v.branch||x.a.policy!==x.v.policy||!z.branches[x.a.branch])return false;policy(x.a.branch,x.o.endDay,(x.r.slot??x.r.actor)==='q'?2:1,x.a.policy);used.add(x.id);}

   for(const r of Object.values(z.records)){const historical=r.createdAt===z.adoptedAt&&r.branches.some(k=>z.branches[k]?.license.source==='qualified-history');if(!bind('clan-registered',r.createdAt,null,x=>x.a.kind==='clan-register'&&x.v.clan===r.id,historical))return false;}
   for(const b of Object.values(z.branches)){
    const l=b.license,first=b.officerHistory[0];
    if(l.source==='regional'&&!bind('clan-license-requested',l.offeredAt,l.applicant,x=>x.a.kind==='clan-request-license'&&x.a.seat===l.seat&&x.a.site===b.site&&x.a.officer===first.actor&&x.v.branch===b.id))return false;
    if(l.reason==='explicit-council-decision'){const accepted=l.grantedAt!==undefined;if(!bind(accepted?'clan-license-granted':'clan-license-declined',l.answeredAt,l.official,x=>x.a.kind==='clan-answer-license'&&x.a.branch===b.id&&x.a.answer===(accepted?'accept':'decline')&&x.v.branch===b.id))return false;}
    if(b.status==='revoked'&&!bind('clan-license-revoked',l.closedAt,null,x=>x.a.kind==='clan-revoke-license'&&x.a.branch===b.id&&x.v.branch===b.id))return false;
    for(let i=1;i<b.officerHistory.length;i++){const h=b.officerHistory[i];if(!bind('clan-officer-appointed',h.appointedAt,h.by,x=>x.a.kind==='clan-appoint-officer'&&x.a.branch===b.id&&x.a.officer===h.actor&&x.v.branch===b.id&&x.v.officer===h.actor&&x.v.former===b.officerHistory[i-1].actor))return false;}
    for(const r of b.renewals){if(!bind('clan-renewal-requested',r.offeredAt,r.applicant,x=>x.a.kind==='clan-renew-license'&&x.a.branch===b.id&&x.v.branch===b.id))return false;
     if(r.reason==='explicit-government-response'&&!bind(r.status==='accepted'?'clan-license-renewed':'clan-renewal-declined',r.answeredAt,r.official,x=>x.a.kind==='clan-answer-renewal'&&x.a.branch===b.id&&x.a.answer===(r.status==='accepted'?'accept':'decline')&&x.v.branch===b.id))return false;}
   }
   for(const p of Object.values(z.gatePetitions)){if(!bind('clan-gate-petitioned',p.offeredAt,p.applicant,x=>x.a.kind==='clan-petition-gate'&&x.a.branch===p.branch&&x.a.gate===p.gate&&x.v.petition===p.id&&x.v.gate===p.gate))return false;
    if(p.reason==='explicit-government-response'&&!bind(p.status==='accepted'?'clan-gate-permit-granted':'clan-gate-permit-declined',p.answeredAt,p.official,x=>x.a.kind==='clan-answer-gate'&&x.a.petition===p.id&&x.a.answer===(p.status==='accepted'?'accept':'decline')&&x.v.petition===p.id))return false;}
   for(const d of Object.values(z.directives)){if(!bind('clan-directive-dispatched',d.dispatchedAt,d.from,x=>x.a.kind==='clan-send-directive'&&x.a.branch===d.branch&&x.a.policy===d.policy&&x.v.job===d.job&&x.v.branch===d.branch&&x.v.policy===d.policy))return false;
    if(d.status==='accepted'){const explicit=(byType.get('clan-directive-accepted')??[]).find(x=>x.a.job===d.job);policy(d.branch,d.answeredAt,explicit?((explicit.r.slot??explicit.r.actor)==='q'?2:1):0,d.policy);}
    if(d.reason==='explicit-officer-response'&&!bind(d.status==='accepted'?'clan-directive-accepted':'clan-directive-declined',d.answeredAt,d.officer,x=>x.a.kind==='clan-answer-directive'&&x.a.job===d.job&&x.a.answer===(d.status==='accepted'?'accept':'decline')&&x.v.job===d.job))return false;}
   for(const b of Object.values(z.branches)){const p=policyLast.get(b.id);if(p?b.policy!==p.value:b.license.source==='regional'&&b.policy!=='consolidate')return false;}
   for(const t of Object.values(z.transfers)){if(!bind('clan-funding-dispatched',t.dispatchedAt,t.from,x=>['clan-dispatch','clan-dispatch-treasury'].includes(x.a.kind)&&x.a.branch===t.branch&&x.a.resource===t.resource&&x.a.amount===t.amount&&x.v.job===t.job&&x.v.branch===t.branch))return false;
    if(t.status==='deposited'&&!bind('clan-funding-deposited',t.depositedAt,t.officer,x=>x.a.kind==='clan-accept-funding'&&x.a.job===t.job&&x.v.job===t.job&&x.v.resource===t.resource&&x.v.amount===t.amount,true))return false;}

   for(const t of Object.values(z.reportTransit)){if(t.report.day===t.dispatchedAt){if(!bind('clan-report-dispatched',t.dispatchedAt,t.officer,x=>x.a.kind==='clan-report'&&x.a.branch===t.branch&&x.v.job===t.job&&x.v.branch===t.branch&&x.v.reportDay===t.report.day))return false;}else if(t.report.day!==t.dispatchedAt-1)return false;}
  }
  return [...byType.values()].flat().every(x=>used.has(x.id));
 }catch{return false;}
}
