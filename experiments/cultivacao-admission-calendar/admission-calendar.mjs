/** Pure admission scheduling. Trusted engine supplies facts; no world mutation,
 * membership award, resource movement, or inferred NPC consent. */
export const CALENDAR_VERSION=2;
const DAY=365,MAX=Number.MAX_SAFE_INTEGER;
const int=(n,min=0,max=MAX)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const id=x=>typeof x==='string'&&/^[\w.:-]{1,100}$/.test(x)&&!['constructor','__proto__','prototype'].includes(x);
const ledgerId=x=>typeof x==='string'&&/^[\w.:-]{1,256}$/.test(x)&&!['constructor','__proto__','prototype'].includes(x);
const rec=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const fail=(code,reason,extra={})=>({ok:false,code,reason,...extra});
const tierOK=t=>['outer','inner'].includes(t);
const modeOK=m=>['closed','sponsored','periodic'].includes(m);
function add(a,b){if(!int(a)||!int(b)||!int(a+b))throw new RangeError('calendar overflow');return a+b}
function mul(a,b){if(!int(a)||!int(b)||!int(a*b))throw new RangeError('calendar overflow');return a*b}
export function validPolicy(p){
 return rec(p)&&id(p.institution)&&int(p.foundedAt)&&(p.calendarEpoch===undefined||int(p.calendarEpoch,p.foundedAt))&&['xianxia','xuanhuan'].includes(p.genre)&&id(p.identity)&&rec(p.outer)&&rec(p.inner)&&['outer','inner'].every(t=>{
  const r=p[t];return modeOK(r.mode)&&(r.mode==='periodic'?int(r.cycleYears,1,100)&&r.cycleDays===r.cycleYears*DAY&&int(r.phaseDay,0,r.cycleDays-1)&&int(r.windowDays,1,180)&&r.windowDays+r.assessmentDays+r.noticeDays<r.cycleDays:r.cycleYears===0&&r.cycleDays===0&&r.phaseDay===null&&r.windowDays===0)&&int(r.assessmentDays,2,365)&&int(r.examDuration,1,r.assessmentDays)&&int(r.noticeDays,0,365)&&typeof r.recommendation==='boolean'&&typeof r.emergencyAllowed==='boolean'&&(!r.emergencyAllowed||r.emergencyCycleDays===60)&&int(r.personalNoticeDays,1,365);
 });
}
/** Align external culture policy with original calendar; inner promotion
 * must be separately authored rather than silently cloning public recruitment. */
export function fromCulturePolicy(institution,culture,{inner,genre,noticeDays=7,outerExamDuration=2,personalNoticeDays=30}={}){
 if(!institution||!culture?.recruitment||!inner)throw new TypeError('explicit culture / inner policy required');
 const r=culture.recruitment;
 const outer={...r,noticeDays,examDuration:outerExamDuration,personalNoticeDays};
 const p={institution:institution.id,foundedAt:institution.foundedAt,calendarEpoch:culture.calendarEpoch??culture.adoptedAt??institution.foundedAt,genre:genre??(culture.genre==='xuanhuan'?'xuanhuan':'xianxia'),identity:culture.id,outer,inner:structuredClone(inner)};
 if(!validPolicy(p))throw new TypeError('invalid derived admission policy');return p;
}
function assertPolicy(p,tier){if(!validPolicy(p)||!tierOK(tier))throw new TypeError('invalid policy or tier')}
function makeWindow(p,tier,opens,cycle){const r=p[tier],closes=add(opens,r.windowDays),examFrom=add(closes,r.noticeDays),examUntil=add(examFrom,r.assessmentDays);return {kind:'ceremony',id:p.institution+':'+tier+':v2:'+ (p.calendarEpoch??p.foundedAt)+':'+cycle,institution:p.institution,tier,intervalYears:r.cycleYears,opens,closes,examFrom,examUntil,examDuration:r.examDuration}}
/** Internal periodic schedule, not proof any individual knows the date. */
export function nextOpportunity(p,tier,day){
 assertPolicy(p,tier);if(!int(day))throw new TypeError('day');
 const r=p[tier];if(r.mode!=='periodic')return null;
 const first=add(p.calendarEpoch??p.foundedAt,r.phaseDay);
 let cycle=day<first?0:Math.floor((day-first)/r.cycleDays),opens=add(first,mul(cycle,r.cycleDays));
 if(day>=add(opens,r.windowDays)){cycle++;opens=add(first,mul(cycle,r.cycleDays));}
 return {...makeWindow(p,tier,opens,cycle),open:day>=opens};
}
/** Authorized exception is one actual announced event, never an ongoing short cycle. */
export function emergencyOpportunity(p,tier,day,event){
 assertPolicy(p,tier);const r=p[tier];
 if(!int(day)||!r.emergencyAllowed||!rec(event)||!id(event.id)||event.institution!==p.institution||event.tier!==tier||event.authorized!==true||event.announced!==true||!int(event.announcedAt,p.calendarEpoch??p.foundedAt,day)||!int(event.opens,event.announcedAt)||!int(event.closes,event.opens+1)||event.closes-event.opens>60||!int(event.examFrom,event.closes)||!int(event.examUntil,event.examFrom+r.examDuration)||event.examUntil-event.opens>90||!int(event.vacancies,1))return null;
 const crisis=event.cause;
 if(!rec(crisis)||!id(crisis.evidenceId)||!int(crisis.day,Math.max(0,event.announcedAt-60),event.announcedAt)||!(crisis.kind==='documented-institution-crisis'&&id(crisis.namedLossId)&&int(crisis.pressure,70,100)&&crisis.confirmed===true))return null;
 if(day>=event.closes)return null;
 return {kind:'emergency',id:event.id,institution:p.institution,tier,opens:event.opens,closes:event.closes,examFrom:event.examFrom,examUntil:event.examUntil,examDuration:r.examDuration,open:day>=event.opens,cause:crisis.kind};
}
const statuses=['scheduled','in-progress','passed','failed','declined','expired','accepted'];
const validLedgerRecord=a=>rec(a)&&ledgerId(a.id)&&id(a.actor)&&id(a.institution)&&tierOK(a.tier)&&statuses.includes(a.status)&&int(a.expires)&&(!['failed','declined'].includes(a.status)||int(a.resultDay)||int(a.cooldownUntil))&&(a.calendarVersion===CALENDAR_VERSION?ledgerId(a.eventId)&&int(a.examDay)&&int(a.examDuration,1,365)&&id(a.examiner)&&int(a.appliedAt,0,a.examDay):true);
const validAppointment=a=>validLedgerRecord(a)&&id(a.examiner)&&int(a.examDay)&&int(a.examDuration,1,365)&&int(a.examDay+a.examDuration);
const active=a=>['scheduled','in-progress','passed'].includes(a.status);
const overlaps=(a,b,c,d)=>a<d&&c<b;
/** Application requires real canonical eligibility and identity.  The supplied
 * facts are engine-only and must be reconstructed, not accepted from intent. */
export function scheduleApplication({policy:p,tier,route='ceremony',day,actor,facts={},appointments=[],previous=[],examinerIds=[],requestId,emergency}={}){
 try{
 assertPolicy(p,tier);if(!int(day)||!id(actor)||!id(requestId)||!Array.isArray(appointments)||!Array.isArray(previous)||!Array.isArray(examinerIds)||examinerIds.some(k=>!id(k))||!['ceremony','recommendation','emergency'].includes(route)||!appointments.every(validAppointment)||!previous.every(validLedgerRecord))return fail('invalid','Dados de aplicação inválidos.');
 if(day<(p.calendarEpoch??p.foundedAt))return fail('epoch','A política ainda não foi adotada.');
 if(!rec(facts)||facts.active!==true||facts.local!==true||facts.qualified!==true||!int(facts.vacancies,1))return fail('eligibility','Instituição, presença, qualificação ou vaga indisponível.');
 if(tier==='inner'&&facts.member!==true||tier==='outer'&&facts.member!==false)return fail('membership','O estágio exige vínculo compatível.');
 if([...appointments,...previous].some(a=>a.id===requestId))return fail('duplicate','ID de candidatura já utilizado.');
 const scoped=[...new Map([...appointments,...previous].map(a=>[a.id,a])).values()].filter(a=>a.actor===actor&&a.institution===p.institution&&a.tier===tier);
 if(scoped.some(a=>active(a)&&a.expires>=day))return fail('active','Candidatura ativa.');
 const r=p[tier];let w,sponsor=null;
 if(route==='ceremony'){w=nextOpportunity(p,tier,day);if(!w?.open||day+1>w.closes)return fail('window','Inscrições não abertas.',{next:w&&facts.knowsCalendar===true?w:null});if(!Array.isArray(facts.announcedEventIds)||!facts.announcedEventIds.includes(w.id))return fail('unannounced','A cerimônia ainda não foi anunciada de forma verificável.');}
 else if(route==='emergency'){w=emergencyOpportunity(p,tier,day,emergency);if(!w?.open||day+1>w.closes)return fail('emergency','Nenhuma convocação excepcional válida.');}
 else {
  const a=facts.sponsor;
  if(!r.recommendation||!rec(a)||!id(a.id)||a.id===actor||a.present!==true||a.consented!==true||!int(a.trust,25,100)||!Array.isArray(a.evidenceIds)||!a.evidenceIds.length||a.evidenceIds.some(k=>!id(k))||!id(a.consentId)||!int(a.consentedAt,p.calendarEpoch??p.foundedAt,day)||a.actor!==actor||a.institution!==p.institution||a.tier!==tier)return fail('sponsor','Requer patrono local, consentimento e experiência documentada.');
  if(scoped.some(x=>x.route==='recommendation'&&x.sponsorConsentId===a.consentId&&['failed','declined','expired'].includes(x.status)))return fail('sponsor-renewal','Nova recomendação expressa necessária; não se reutiliza consentimento.');
  sponsor=a;const examFrom=add(day,r.personalNoticeDays);w={kind:'recommendation',id:p.institution+':personal:'+requestId,institution:p.institution,tier,opens:day,closes:add(day,2),examFrom,examUntil:add(examFrom,r.assessmentDays),examDuration:r.examDuration,open:true};
 }
 if(scoped.some(a=>a.eventId===w.id))return fail('cohort','Uma tentativa por cerimônia ou convocação; a próxima oportunidade depende da instituição.');
 // Failed regular cohort may not be bypassed by an immediate personal retry
 // unless a genuinely NEW post-failure sponsorship exists and other rules hold.
 if(sponsor&&scoped.some(a=>['failed','declined'].includes(a.status)&&(!int(a.resultDay??a.result?.day??a.cooldownUntil)||sponsor.consentedAt<=(a.resultDay??a.result?.day??a.cooldownUntil))))return fail('sponsor-renewal','O patrono deve decidir novamente após a reprovação.');
 if(route==='emergency'){
 const consumed=new Set([...appointments,...previous].filter(a=>a.eventId===w.id&&a.institution===p.institution&&a.tier===tier).map(a=>a.id));
 if(consumed.size>=emergency.vacancies)return fail('capacity','Limite de candidatos da convocação excepcional atingido.');
 }
 const reserved=appointments.filter(a=>a.status==='scheduled'||a.status==='in-progress');
 const unique=[...new Set(examinerIds)].sort();
 if(!unique.length)return fail('examiner','Não há avaliador qualificado disponível.');
 // Appointment duration is exclusive of end time. No reserve of an examiner for
 // entire multi-year horizon or same-day overlapping assessment.
 for(let start=w.examFrom;start+w.examDuration<=w.examUntil;start+=w.examDuration){
  for(const examiner of unique){
   if(reserved.some(a=>(a.examiner===examiner||a.actor===actor)&&overlaps(start,start+w.examDuration,a.examDay,a.examDay+a.examDuration)))continue;
   return {ok:true,record:{calendarVersion:CALENDAR_VERSION,id:requestId,actor,institution:p.institution,tier,route,eventId:w.id,status:'scheduled',appliedAt:day+1,examiner,examDay:start,examDuration:w.examDuration,expires:start+w.examDuration,windowOpens:w.opens,windowCloses:w.closes,sponsor:sponsor?.id??null,sponsorConsentId:sponsor?.consentId??null,sponsorConsentedAt:sponsor?.consentedAt??null,sponsorEvidenceIds:sponsor?[...sponsor.evidenceIds]:[],result:null}};
  }
 }
 return fail('capacity','Vagas de avaliação esgotadas nesta oportunidade.');
 }catch(e){return fail('invalid',String(e.message??e))}
}
/** Historical records remain unchanged; call only for new calendarVersion 2. */
export function nextRetry(p,record,day){
 if(record?.calendarVersion!==CALENDAR_VERSION)return {kind:'legacy',preservedDate:record?.cooldownUntil??null};
 assertPolicy(p,record.tier);if(!int(day))throw new TypeError('day');
 const regular=nextOpportunity(p,record.tier,day);
 const future=regular?.id===record.eventId?nextOpportunity(p,record.tier,regular.closes):regular;
 return {kind:'institution-opportunity',nextCeremony:future?.opens??null,requiresNewRecommendation:p[record.tier].recommendation,emergencyNotPromised:true};
}
/** Public projection knows only physically received announcements or own app.
 * No remote date, hidden crisis, unobserved vacancy or third-party decision. */
function publicExamResult(r,day){if(!rec(r)||!int(r.day,0,day)||!int(r.score,0,100)||!int(r.threshold,1,100)||typeof r.passed!=='boolean'||r.passed!==(r.score>=r.threshold))return null;const out={day:r.day,score:r.score,threshold:r.threshold,passed:r.passed};for(const k of ['die','skill','discipline','knowledge'])if(int(r[k],0,100))out[k]=r[k];return out}
export function projectCalendar({policy:p,tier,day,knowledge={},announcements=[],ownApplications=[],actor}={}){
 assertPolicy(p,tier);if(!int(day)||!id(actor)||!Array.isArray(announcements)||!Array.isArray(ownApplications))throw new TypeError('projection');
 const base={institution:p.institution,tier,identity:day>=(p.calendarEpoch??p.foundedAt)&&knowledge.knowsIdentity===true?p.identity:null,mode:day>=(p.calendarEpoch??p.foundedAt)&&knowledge.knowsPolicy===true?p[tier].mode:null,intervalYears:day>=(p.calendarEpoch??p.foundedAt)&&knowledge.knowsPolicy===true&&p[tier].mode==='periodic'?p[tier].cycleYears:null,opportunities:[],applications:ownApplications.filter(a=>validLedgerRecord(a)&&(!int(a.appliedAt)||a.appliedAt<=day)&&a.actor===actor&&a.institution===p.institution&&a.tier===tier).map(a=>{const result=int(a.resultReceivedAt,a.result?.day??0,day)?publicExamResult(a.result,day):null;const status=['passed','failed','accepted','declined'].includes(a.status)&&!result?'awaiting-result':a.status;return {id:a.id,status,route:a.route,examDay:a.examDay,expires:a.expires,result}})};
 if(day<(p.calendarEpoch??p.foundedAt)||knowledge.knowsPolicy!==true)return base;
 for(const a of announcements){if(a.institution!==p.institution||a.tier!==tier||!int(a.receivedAt,p.calendarEpoch??p.foundedAt,day)||!int(a.opens,p.calendarEpoch??p.foundedAt)||!int(a.closes,a.opens+1)||a.closes<=day||!ledgerId(a.id)||!['ceremony','emergency'].includes(a.kind)||!int(a.examFrom,a.closes)||!int(a.examUntil,a.examFrom+1))continue;
 // Received canonical announcement only; do not calculate new future windows
 // from unobserved remote events. Projection intentionally omits emergency causes.
 base.opportunities.push({id:a.id,kind:a.kind,opens:a.opens,closes:a.closes,examFrom:a.examFrom,examUntil:a.examUntil,open:day>=a.opens});
 }
 return base;
}
