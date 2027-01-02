// Physical participants are domain-specific; a target ID is not a reservation.
export function taskParticipants(s,x,p){
 if(!x||!p)return [];
 if(x.kind==='routine')return taskParticipants(s,x.step,p.step);
 const z=s.admissions, out=[];
 const add=(actor,role,mode='exclusive')=>{if(s.actors[actor]&&!out.some(v=>v.actor===actor&&v.mode===mode))out.push({actor,role,mode});};
 switch(x.kind){
 case 'rivalry-series-round':add(p.participant,'fictional-series-participant');break;
 case 'talk':add(x.target,'interlocutor');break;
 case 'apprentice':case 'demonstrate-skill':case 'take-exam':case 'examine-recruit':add(p.mentor,'training-or-examination');break;
 case 'sect-duty':add(p.sectDuty?.mentor,'duty-supervisor');break;
 case 'study':add(p.mentor??x.mentor,'teacher');break;
 case 'request-mentor':case 'accept-mentor':add(p.teacher??x.mentor,'teacher');break;
 case 'interview-witness':if(p.witness===x.witness)add(p.witness,'witness');break;
 case 'contract':add(x.target,'worker');break;
 case 'hire-worker':add(x.worker,'worker');break;
 case 'inquire-admission':add(s.society.institutions[x.institution]?.leader,'leader');break;
 case 'seek-sponsorship':add(x.sponsor,'sponsor');break;
 case 'invite-recruit':add(p.actor,'candidate');break;
 case 'grant-admission':add(z?.applications[x.application]?.actor,'candidate');break;
 case 'accept-admission':break; // reserved seat is an existing offer, not a new interview
 case 'offer-instruction':add(x.student,'student');break;
 case 'accept-instruction':add(s.technique?.offers[x.offer]?.teacher,'teacher');break;
 case 'propose-household':case 'plan-descendant':case 'propose-guardian':case 'share-memory':case 'tell-rumor':add(x.target,'interlocutor');break;
 case 'respond-household':case 'respond-descendant':case 'respond-guardian':add(s.society.continuity?.offers[x.offer]?.from,'interlocutor');break;
 case 'geo-request-audience':add(p.host,'host','presence-check');break;
 case 'geo-answer-audience':add(p.visitor,'visitor','presence-check');break;
 case 'geo-request-credential':add(p.official,'origin-issuer');break;
 case 'geo-answer-credential':add(p.applicant,'applicant','presence-check');break;
 case 'geo-answer-border':add(p.official,'border-official');break;
 case 'regional-request-endorsement':add(p.resident,'constituency');break;
 case 'regional-propose-seat':add(p.official,'official');break;
 case 'regional-budget':case 'regional-return-budget':add(s.regional?.seats[p.seat]?.official,'official','presence-check');break;
 case 'regional-answer-endorsement':add(s.regional?.ballots[p.ballot]?.applicant,'applicant','presence-check');break;
 case 'clan-offer-successor':case 'clan-answer-successor':add(p.target,'succession-participant');break;
 case 'clan-request-license':add(p.official,'official');break;
 case 'clan-petition-gate':case 'clan-renew-license':add(p.official,'official');break;
 case 'clan-appoint-officer':add(p.officer,'local-appointee');break;
 case 'civic-request-endorsement':add(p.resident,'constituency');break;
 case 'civic-answer-endorsement':add(p.applicant,'applicant','presence-check');break;
 case 'civic-petition':add(p.official,'official');break;
 case 'civic-grant':add(s.civic?.petitions[x.petition]?.official,'official','presence-check');break;
 case 'offer-compact':add(s.society.institutions[p.to]?.leader,'representative','presence-check');break;
 case 'answer-compact':add(s.governance?.compacts[x.compact]?.fromLeader,'representative','presence-check');break;
 case 'gate-permit':add(p.governor,'governor','presence-check');break;
 case 'sect-recovery':add(p.leader,'authority','presence-check');break;
 case 'aid':add(x.target,'recipient','presence-check');break;
 }
 return out;
}
export function taskOccupations(s,t){
 if(!t)return [];
 if(t.action?.kind==='routine')return taskOccupations(s,t.current);
 return taskParticipants(s,t.action,t.prepared).map(r=>({...r,sourceRequest:t.requestId,kind:t.action.kind,fromDay:t.startDay+1,throughDay:t.dueDay}));
}
export function reservedParticipants(s,pending,day){
 return [...new Set(Object.values(pending).flatMap(t=>taskOccupations(s,t)).filter(r=>r.mode==='exclusive'&&r.fromDay<=day&&day<=r.throughDay).map(r=>r.actor))];
}
export function overlappingParticipants(s,pending,action,prepared,fromDay,throughDay,excludeActor){
 const refs=taskParticipants(s,action,prepared).filter(r=>r.mode==='exclusive');
 const existing=Object.values(pending).filter(t=>t?.actor!==excludeActor).flatMap(t=>taskOccupations(s,t));
 return refs.find(r=>existing.some(v=>v.mode==='exclusive'&&v.actor===r.actor&&v.fromDay<=throughDay&&fromDay<=v.throughDay))?.actor??null;
}
// Use a day interval once per calendar, not an O(people*applications) scan.
export function scheduledAdmissionIndex(s,pending={},excludeApplication=null){
 const out=new Map(),add=(actor,first,last)=>{if(!actor||!Number.isSafeInteger(first)||!Number.isSafeInteger(last)||last<s.day)return;const list=out.get(actor)??[];list.push({first,last});out.set(actor,list);};
 const z=s.admissions;
 for(const a of Object.values(z?.applications??{}))if(a.id!==excludeApplication&&['scheduled','in-progress'].includes(a.status)){add(a.examiner,a.examDay+1,a.examDay+a.examDuration);add(a.actor,a.examDay+1,a.examDay+a.examDuration);}
 for(const a of Object.values(z?.studies??{}))if(a.status==='active'){add(a.teacher,a.startDay+1,a.startDay+a.days);add(a.actor,a.startDay+1,a.startDay+a.days);}
 for(const a of Object.values(z?.demonstrations??{}))if(a.status==='active'){add(a.mentor,a.startDay+1,a.startDay+a.days);add(a.actor,a.startDay+1,a.startDay+a.days);}
 for(const task of Object.values(pending)){const t=task?.action.kind==='routine'?task.current:task,r=t?.prepared?.appointment;if(t?.action.kind==='apply-admission'&&r){add(r.examiner,r.examDay+1,r.examDay+r.examDuration);add(r.actor,r.examDay+1,r.examDay+r.examDuration);}}
 return out;
}
export function overlapsSchedule(index,ids,first,last){return ids.some(actor=>(index.get(actor)??[]).some(r=>r.first<=last&&first<=r.last));}
