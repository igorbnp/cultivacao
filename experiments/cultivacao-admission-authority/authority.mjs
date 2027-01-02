/** Experimental atomic authority adapter. Policies imported from frozen sibling
 * candidates; no policy duplication, real engine migration, or external effects. */
import {createHash} from 'node:crypto';
import {fromCulturePolicy,scheduleApplication,nextRetry,projectCalendar} from '../cultivacao-admission-calendar/admission-calendar.mjs';
import {culturePolicy,deriveCulturalEvidence,cultureMentoringRule,validateCulture,inRetreat} from '../cultivacao-cultural-profiles/integral-culture.mjs';
const clone=structuredClone,own=Object.hasOwn,rec=x=>!!x&&typeof x==='object'&&!Array.isArray(x),int=(x,a=0,b=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=a&&x<=b,id=x=>typeof x==='string'&&/^[\w.:-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x),overlap=(a,b,c,d)=>a<d&&c<b;
const K=['coin','materials','food','water','essence'],zero=()=>Object.fromEntries(K.map(k=>[k,0])),bag=x=>rec(x)&&K.every(k=>int(x[k])),fail=(code,reason,extra={})=>({ok:false,code,reason,...extra}),ok=(data={})=>({ok:true,...data});
function add(a,b){if(!int(a+b))throw RangeError('overflow');return a+b}
function move(from,to,k,n){if(!int(n)||!int(from[k],n)||!int(to[k]+n))return false;from[k]-=n;to[k]+=n;return true}
const actor=(s,k)=>s.actors[k]?.alive&&!s.actors[k].travel&&own(s.locality?.sites??{},s.actors[k].site)?s.actors[k]:null;
const inst=(s,k)=>s.society.institutions[k]?.status==='active'&&s.society.institutions[k]?.kind==='sect'?s.society.institutions[k]:null;
const local=(a,b)=>a&&b&&a.site===b.site;
const member=(s,t,a)=>a.faction===t.id&&t.members.includes(a.id);
const cred=(s,t,a)=>s.authority.credentials[t.id+'|'+a.id]?.tier??(member(s,t,a)?'grandfathered':null);
const policy=(s,t)=>{const c=culturePolicy(s,t.id);return c?fromCulturePolicy(t,c,{inner:t.innerCalendar}):null};
const occupiedSeat=(s,t,tier)=>t.members.filter(k=>{const a=s.actors[k];return a?.alive&&member(s,t,a)&&(tier==='outer'||k===t.leader||cred(s,t,a)==='inner')}).length;
const reservedSeats=(s,t,tier)=>Object.values(s.authority.seats).filter(r=>r.institution===t.id&&r.tier===tier&&r.status==='reserved'&&r.expires>=s.day).length;
const vacancies=(s,t,tier)=>Math.max(0,t.admissionCapacity[tier]-occupiedSeat(s,t,tier)-reservedSeats(s,t,tier));
const allApps=s=>Object.values(s.authority.applications),activeApp=a=>['scheduled','in-progress'].includes(a.status),activeDuty=d=>['reserved','active'].includes(d.status);
function eligible(s,t,a,tier){
 if(!a||a.site!==t.site||!actor(s,t.leader)||!local(a,actor(s,t.leader))||!int(a.energy,15,100))return false;
 const q=t.requirements[tier];return tier==='outer'&&!a.faction&&!t.members.includes(a.id)&&a.age>=q.minAge&&a.age<=q.maxAge&&(a.skills[q.skill]??0)>=q.minSkill||tier==='inner'&&member(s,t,a)&&cred(s,t,a)!=='inner'&&a.id!==t.leader&&a.rank>=1&&(a.skills[q.skill]??0)>=q.minSkill;
}
function examiners(s,t,tier){const q=t.requirements[tier];return t.examiners.filter(k=>{const n=actor(s,k);return n&&t.members.includes(k)&&n.rank>=1&&n.site===t.site&&(n.skills[q.skill]??0)>=q.minSkill&&n.energy>=20})}
function calendarData(s){const apps=allApps(s),appointments=apps.filter(a=>a.calendarVersion===2);const block=(key,student,teacher,start,days)=>({id:'block-'+key,actor:student,institution:'duty-ledger',tier:'outer',status:'scheduled',examiner:teacher,examDay:start,examDuration:days,expires:start+days});for(const a of apps.filter(activeApp))appointments.push(block('exam-'+a.id,a.examiner,a.actor,a.examDay,a.examDuration));for(const d of Object.values(s.authority.duties).filter(activeDuty)){appointments.push(block('student-'+d.id,d.student,d.teacher,d.startDay,d.days),block('teacher-'+d.id,d.teacher,d.student,d.startDay,d.days));}return {appointments,previous:apps};}
function reservations(s){const out=[];for(const a of allApps(s).filter(activeApp))out.push({id:a.id,people:[a.actor,a.examiner],start:a.examDay,end:a.examDay+a.examDuration});for(const d of Object.values(s.authority.duties).filter(activeDuty))out.push({id:d.id,people:[d.student,d.teacher],start:d.startDay,end:d.endDay});return out}
function busy(s,persons,start,end,exclude=null){return reservations(s).some(r=>r.id!==exclude&&r.people.some(p=>persons.includes(p))&&overlap(start,end,r.start,r.end))}
function earliest(s,persons,start,days,allowed=()=>true){let n=start;while(n<=start+365){const hit=reservations(s).filter(r=>r.people.some(p=>persons.includes(p))&&overlap(n,n+days,r.start,r.end));if(!hit.length){if(allowed(n,n+days))return n;n++;}else n=Math.max(...hit.map(r=>r.end))}return null}
const acts={
 apply:['requestId','institution','tier','route'], 'start-exam':['requestId','application'], 'grant-place':['requestId','application'], 'accept-place':['requestId','seat'],'decline-place':['requestId','seat'],
 'offer-study':['requestId','student','skill','transmission','days','startDay','coinPerDay'],'request-study':['requestId','offer'],'share-skill':['requestId','teacher','skill']
};
function validIntent(x){return rec(x)&&own(acts,x.kind)&&Object.keys(x).length===acts[x.kind].length+1&&acts[x.kind].every(k=>own(x,k))&&id(x.requestId)&&['institution','application','seat','student','offer','teacher','skill'].every(k=>!own(x,k)||id(x[k]))}
function total(s){const out=zero();for(const b of [...Object.values(s.actors).map(a=>a.inventory),...Object.values(s.society.institutions).map(t=>t.treasury),...Object.values(s.authority.duties).map(d=>d.escrow),s.authority.consumed])for(const k of K)out[k]=add(out[k],b[k]);return out}
export function createAuthority(world){const s=clone(world);s.authority={version:1,revision:0,applications:clone(world.legacyApplications??{}),seats:{},duties:{},credentials:clone(world.legacyCredentials??{}),disclosures:clone(world.skillDisclosures??{}),offers:{},requests:{},consumed:zero(),initial:null,receipts:[]};delete s.legacyApplications;delete s.legacyCredentials;delete s.skillDisclosures;s.authority.initial=total(s);if(!validate(s))throw TypeError('invalid authority genesis');return s}
function teachPlan(s,a,n,x,requireFunding=false){
  const aid=a.id;if(!n||!local(a,n)||n.id===aid||!['method','foundations'].includes(x.transmission)||!id(x.skill)||!int(x.days,1,60)||!int(x.startDay,s.day+1,s.day+365)||!int(x.coinPerDay,1,100))return fail('study','Proposta, presença ou duração inválida.');
  if(!int(n.energy,20,100)||n.inventory.food<1||n.inventory.water<1)return fail('needs','Mestre necessita sustento/energia antes de ensinar.');
  const disclosure=s.authority.disclosures[n.id+'|'+a.id+'|'+x.skill],known=disclosure?.level;
  if(!int(n.skills[x.skill],1,100)||!int(known,0,100)||n.skills[x.skill]<=known)return fail('qualification','Habilidade compartilhada ou superioridade conhecida insuficiente.');
  if(requireFunding&&(!int(a.skills[x.skill],0,100)||n.skills[x.skill]<=a.skills[x.skill]))return fail('qualification','A formação não é adequada à habilidade atual; não houve reserva.');
  const e=deriveCulturalEvidence(s,n,a),rule=cultureMentoringRule(s,n,a,{transmission:x.transmission},e);
  if(!rule.allowed)return fail('culture',rule.reason);
  const min=n.terms.coinPerDay;if(x.coinPerDay<min)return fail('counteroffer','Compensação proposta não cobre compromisso.',{counteroffer:{coinPerDay:min,days:Math.min(x.days,n.terms.maxDays),startDay:x.startDay}});
  if(x.days>n.terms.maxDays)return fail('counteroffer','Mestre prefere compromisso limitado.',{counteroffer:{coinPerDay:x.coinPerDay,days:n.terms.maxDays,startDay:x.startDay}});
  const price=x.days*x.coinPerDay;if(requireFunding&&!int(a.inventory.coin,price))return fail('funding','Pagamento não financiado.');
  const allowed=(start,end)=>{if(!n.faction||e.sameFaction)return true;for(let d=start+1;d<=end;d++)if(inRetreat({...s,day:d},n.faction))return false;return true};
  const next=earliest(s,[aid,n.id],x.startDay,x.days,allowed);if(next!==x.startDay)return fail('schedule',!allowed(x.startDay,x.startDay+x.days)?'Recolhimento institucional conhecido impede o período.':'Compromisso já assumido.',{counteroffer:next===null?null:{coinPerDay:x.coinPerDay,days:x.days,startDay:next}});
  return ok({terms:{teacher:n.id,student:aid,site:a.site,skill:x.skill,transmission:x.transmission,startDay:x.startDay,endDay:x.startDay+x.days,days:x.days,coinPerDay:x.coinPerDay,price},reason:rule.reason??'Compromisso compatível com condições atuais.'});
 }
export function plan(s,aid,x){
 try{
 if(!validate(s)||!id(aid)||!validIntent(x)||own(s.authority.requests,x.requestId))return fail('invalid','Pedido ou estado inválido.');
 const a=actor(s,aid);if(!a)return fail('actor','Ator indisponível.');
 const z=s.authority;
 if(x.kind==='share-skill'){
  const n=actor(s,x.teacher);if(!local(a,n)||n.id===aid||!int(a.skills[x.skill],0,100))return fail('disclosure','Habilidade própria e destinatário local necessários.');
  return ok({kind:x.kind,disclosure:{student:aid,teacher:n.id,skill:x.skill,level:a.skills[x.skill],sharedAt:s.day,source:x.requestId}});
 }
 if(x.kind==='apply'){
  const t=inst(s,x.institution);if(!t||!['outer','inner'].includes(x.tier)||!['ceremony','recommendation'].includes(x.route))return fail('institution','Instituição ou via inválida.');
  const p=policy(s,t);if(!p)return fail('legacy','Perfil institucional legada não foi adotado.');
  const sponsor=Object.values(s.sponsorConsents??{}).find(c=>c.actor===aid&&c.institution===t.id&&c.tier===x.tier&&c.consentedAt<=s.day);
  const n=sponsor&&actor(s,sponsor.id),proof=n&&deriveCulturalEvidence(s,n,a);
  const actualSponsor=sponsor&&n&&proof&&member(s,t,n)&&local(a,n)&&Array.isArray(sponsor.evidenceIds)&&sponsor.evidenceIds.length>0&&new Set(sponsor.evidenceIds).size===sponsor.evidenceIds.length&&sponsor.evidenceIds.every(k=>proof.proofs.some(v=>v.eventId===k))?{...sponsor,present:true,consented:true,trust:proof.trust}:undefined;
  const announcements=(s.announcements??[]).filter(v=>v.institution===t.id&&v.tier===x.tier&&v.site===a.site&&v.announcedAt<=s.day).map(v=>v.id);
  const data=calendarData(s),r=scheduleApplication({policy:p,tier:x.tier,route:x.route,day:s.day,actor:aid,requestId:x.requestId,facts:{active:true,local:a.site===t.site,qualified:eligible(s,t,a,x.tier),vacancies:vacancies(s,t,x.tier),member:member(s,t,a),announcedEventIds:announcements,sponsor:actualSponsor},...data,examinerIds:examiners(s,t,x.tier).filter(k=>k!==aid)});
  return r.ok?ok({kind:x.kind,appointment:r.record}):r;
 }
 if(x.kind==='offer-study'){
  const student=actor(s,x.student);if(!student)return fail('student','Estudante indisponível.');
  const p=teachPlan(s,student,a,x);
  return p.ok?ok({kind:x.kind,offer:{id:x.requestId,...p.terms,status:'offered',issuedAt:s.day,expires:Math.min(x.startDay-1,s.day+30)},reason:p.reason}):p;
 }
 if(x.kind==='request-study'){
  const o=z.offers[x.offer],n=o&&actor(s,o.teacher);if(!o||o.student!==aid||o.status!=='offered'||o.expires<s.day||!n)return fail('consent','Oferta expressa vigente do mestre é necessária.');
  const p=teachPlan(s,a,n,o,true);
  return p.ok?ok({kind:x.kind,offer:o.id,...p}):p;
 }
 if(x.kind==='decline-place'){
  const r=z.seats[x.seat];if(!r||r.actor!==aid||r.status!=='reserved'||r.expires<s.day)return fail('seat','Reserva própria disponível necessária.');return ok({kind:x.kind,seat:r.id});
 }
 if(x.kind==='accept-place'){
  const r=z.seats[x.seat],app=r&&z.applications[r.application],t=r&&inst(s,r.institution);
  if(!r||!app||!t||r.actor!==aid||r.status!=='reserved'||r.leader!==t.leader||r.expires<s.day||app.status!=='passed'||app.calendarVersion!==2||!eligible(s,t,a,r.tier)||occupiedSeat(s,t,r.tier)+reservedSeats(s,t,r.tier)>t.admissionCapacity[r.tier])return fail('seat','Vaga ou autorização não vigente.');
  const fee=t.requirements[r.tier].fee;if(!int(a.inventory.materials,fee)||!int(t.treasury.materials+fee))return fail('funding','Contribuição real indisponível.');
  return ok({kind:x.kind,seat:r.id,fee});
 }
 const app=z.applications[x.application],t=app&&inst(s,app.institution);
 if(!app||!t||app.calendarVersion!==2)return fail('application','Candidatura histórica ou indisponível.');
 if(x.kind==='grant-place'){
  const b=actor(s,app.actor);if(t.leader!==aid||!local(a,b)||app.status!=='passed'||app.expires<s.day||!eligible(s,t,b,app.tier)||vacancies(s,t,app.tier)<1||Object.values(z.seats).some(r=>r.application===app.id&&r.status==='reserved'))return fail('authority','Aprovação, autoridade local e vaga real são necessárias.');
  return ok({kind:x.kind,seat:{id:x.requestId,application:app.id,actor:b.id,institution:t.id,tier:app.tier,leader:aid,status:'reserved',issuedAt:s.day,expires:Math.min(app.expires,s.day+7)}});
 }
 if(app.actor!==aid||app.status!=='scheduled'||app.examDay!==s.day||app.appliedAt>s.day||!eligible(s,t,a,app.tier))return fail('exam','Comparecimento válido e candidato qualificado requeridos.');
 const n=actor(s,app.examiner),fee=t.requirements[app.tier].examCost;if(!local(a,n)||!examiners(s,t,app.tier).includes(n.id)||busy(s,[aid,n.id],s.day,s.day+app.examDuration,app.id)||!int(a.inventory.materials,fee))return fail('exam','Avaliador, agenda ou material indisponível.');
 return ok({kind:x.kind,application:app.id,fee});
 }catch(e){return fail('invalid',String(e.message??e))}
}
function log(s,aid,kind,details){s.authority.receipts.push({actor:aid,kind,day:s.day,...details});}
export function commit(s,aid,x,expectedRevision){
 if(!validate(s)||expectedRevision!==s.authority.revision)return fail('stale','Revisão obsoleta ou estado inválido.');
 const p=plan(s,aid,x);if(!p.ok)return p;
 const n=clone(s),z=n.authority,a=n.actors[aid];z.requests[x.requestId]={actor:aid,kind:x.kind,day:n.day};
 switch(x.kind){
 case 'share-skill':{const d=p.disclosure;z.disclosures[d.teacher+'|'+d.student+'|'+d.skill]=d;break}
 case 'apply':z.applications[x.requestId]=p.appointment;break;
 case 'start-exam':{const app=z.applications[p.application];if(!move(a.inventory,z.consumed,'materials',p.fee))return fail('funding','Material indisponível.');app.status='in-progress';app.startedAt=n.day;app.attendedDays=0;app.cost=p.fee;break}
 case 'grant-place':z.seats[x.requestId]=p.seat;break;
 case 'decline-place':z.seats[p.seat].status='declined';break;
 case 'accept-place':{const r=z.seats[p.seat],app=z.applications[r.application],t=n.society.institutions[r.institution];if(!move(a.inventory,t.treasury,'materials',p.fee))return fail('funding','Contribuição indisponível.');if(r.tier==='outer'){a.faction=t.id;t.members.push(aid)}z.credentials[t.id+'|'+aid]={actor:aid,sect:t.id,tier:r.tier,application:app.id,earnedAt:n.day};r.status='accepted';app.status='accepted';break}
 case 'offer-study':z.offers[x.requestId]=p.offer;break;
 case 'request-study':{const terms=p.terms,escrow=zero();if(!move(a.inventory,escrow,'coin',terms.price))return fail('funding','Pagamento indisponível.');z.duties[x.requestId]={id:x.requestId,...terms,status:'reserved',escrow,paidDays:0,lastPaidDay:null,issuedAt:n.day,finishedAt:null,offer:p.offer};z.offers[p.offer].status='accepted';break}
 }
 z.revision++;log(n,aid,x.kind,{requestId:x.requestId});if(!validate(n))return fail('invariant','Compromisso não conservou estado.');return ok({state:n,receipt:clone(p)});
}
function finishDuty(s,d,status){const a=s.actors[d.student];if(!move(d.escrow,a.inventory,'coin',d.escrow.coin))throw Error('refund');d.status=status;d.finishedAt=s.day;log(s,d.student,'study-finished',{duty:d.id,status,paidDays:d.paidDays});if(d.paidDays>0)s.events.push({id:'study-'+d.id,kind:'studied',actor:d.student,mentor:d.teacher,site:d.site,day:d.lastPaidDay,days:d.paidDays,skill:d.skill});}
function examOutcome(s,a){
 const t=inst(s,a.institution),student=actor(s,a.actor),teacher=actor(s,a.examiner),q=t?.requirements[a.tier],legit=eligible(s,t??{},student,a.tier)&&local(student,teacher)&&examiners(s,t,a.tier).includes(teacher.id);
 const die=legit?createHash('sha256').update(JSON.stringify([s.seed,a.actor,a.institution,a.tier,a.examDay])).digest()[0]%6+1:0,skill=legit?student.skills[q.skill]:0,discipline=legit?Math.min(2,Math.floor(student.energy/30)):0,knowledge=legit?Math.min(2,student.skills.study??0):0,score=die+skill+discipline+knowledge,threshold=q?.threshold??100,passed=legit&&score>=threshold;
 
 a.result={day:s.day,die,skill,discipline,knowledge,score,threshold,passed};a.resultDay=s.day;a.resultReceivedAt=s.day;a.status=passed?'passed':'failed';if(passed)a.expires=s.day+30;log(s,a.actor,'exam-assessed',{application:a.id,passed});return a;
}
export function advance(s,days){
 if(!validate(s)||!int(days,0,36500)||!int(s.day+days))throw TypeError('advance');const n=clone(s);
 for(let i=0;i<days;i++){n.day++;const z=n.authority;
  for(const a of allApps(n).filter(a=>a.calendarVersion===2)){if(a.status==='scheduled'&&n.day>a.examDay)a.status='expired';else if(a.status==='in-progress'){
   const t=inst(n,a.institution),student=actor(n,a.actor),teacher=actor(n,a.examiner),q=t?.requirements[a.tier];
   if(!t||!eligible(n,t,student,a.tier)||!local(student,teacher)||!examiners(n,t,a.tier).includes(teacher.id)){
    a.status='failed';a.result={day:n.day,die:0,skill:0,discipline:0,knowledge:0,score:0,threshold:q?.threshold??100,passed:false};a.resultDay=n.day;a.resultReceivedAt=n.day;a.interrupted=true;log(n,a.actor,'exam-interrupted',{application:a.id,attendedDays:a.attendedDays});
   }else{a.attendedDays++;student.energy=Math.max(0,student.energy-1);teacher.energy=Math.max(0,teacher.energy-1);if(n.day===a.examDay+a.examDuration)examOutcome(n,a);}
  }else if(a.status==='passed'&&n.day>a.expires)a.status='expired'}
  for(const o of Object.values(z.offers))if(o.status==='offered'&&n.day>o.expires)o.status='expired';
  for(const r of Object.values(z.seats))if(r.status==='reserved'&&n.day>r.expires)r.status='expired';
  for(const d of Object.values(z.duties).filter(activeDuty)){
   if(n.day<=d.startDay)continue;
   const a=actor(n,d.student),b=actor(n,d.teacher),e=a&&b&&deriveCulturalEvidence(n,b,a),rule=e&&cultureMentoringRule(n,b,a,{transmission:d.transmission},e);
   if(!local(a,b)||a.site!==d.site||!rule?.allowed||a.energy<10||b.energy<20||a.inventory.food<1||a.inventory.water<1||b.inventory.food<1||b.inventory.water<1||b.skills[d.skill]<=a.skills[d.skill]||!int(z.consumed.food+2)||!int(z.consumed.water+2)||!move(d.escrow,b.inventory,'coin',d.coinPerDay)){finishDuty(n,d,'interrupted');continue}
   for(const person of [a,b])for(const k of ['food','water'])if(!move(person.inventory,z.consumed,k,1))throw Error('teaching ration invariant');
   d.status='active';d.paidDays++;d.lastPaidDay=n.day;b.energy=Math.max(0,b.energy-1);a.energy=Math.max(0,a.energy-1);if(n.day>=d.endDay)finishDuty(n,d,'completed');
  }z.revision++;
 }
 if(!validate(n))throw Error('post-advance invariant');return n;
}
/** Actual witnessed interaction updates canonical relationship; not generic
 * player action or free trust from prose. Trusted engine event import only. */
export function witness(s,{sourceEventId,mentor,student}={}){
 if(!validate(s)||!id(sourceEventId)||!id(mentor)||!id(student))return fail('witness','Fonte de interação verificável necessária.');
 const m=actor(s,mentor),a=actor(s,student),proof=m&&a&&deriveCulturalEvidence(s,m,a),observed=proof?.proofs.find(p=>p.eventId===sourceEventId),event=s.events.find(e=>e.id===sourceEventId);
 const key='trust-'+mentor+'-'+sourceEventId;
 if(!local(m,a)||!observed||!event||s.events.some(e=>e.id===key))return fail('witness','Prova efetivamente recebida e não utilizada necessária.');
 const delta=observed.source==='direct-participation'?5:2,n=clone(s),k=mentor+':'+student;n.society.relations[k]=Math.min(100,(n.society.relations[k]??0)+delta);n.events.push({id:key,kind:'witnessed-interaction',actor:student,mentor,site:m.site,day:n.day,sourceEventId,delta});n.authority.revision++;return ok({state:n});
}
export function controllerRevision(s){if(!validate(s))throw TypeError('state');return s.authority.revision}
export function project(s,aid){if(!validate(s)||!own(s.actors,aid))throw TypeError('projection');const a=s.actors[aid];return clone({day:s.day,disclosures:Object.values(s.authority.disclosures).filter(d=>d.teacher===aid||d.student===aid),membership:a.faction?{institution:a.faction,tier:cred(s,s.society.institutions[a.faction],a)}:null,applications:allApps(s).filter(x=>x.actor===aid&&x.appliedAt<=s.day).map(x=>({id:x.id,institution:x.institution,tier:x.tier,status:x.status,examDay:x.examDay??null,expires:x.expires??null,result:x.result&&x.resultReceivedAt<=s.day?Object.fromEntries(['day','score','threshold','passed','die','skill','discipline','knowledge'].filter(k=>own(x.result,k)).map(k=>[k,x.result[k]])):null})),reviews:allApps(s).filter(x=>x.status==='passed'&&s.society.institutions[x.institution]?.leader===aid&&local(actor(s,aid),actor(s,x.actor))).map(x=>({application:x.id,actor:x.actor,tier:x.tier,result:{day:x.result.day,score:x.result.score,threshold:x.result.threshold,passed:true}})),seats:Object.values(s.authority.seats).filter(r=>r.actor===aid||r.leader===aid),offers:Object.values(s.authority.offers).filter(o=>o.student===aid||o.teacher===aid),duties:Object.values(s.authority.duties).filter(d=>d.student===aid||d.teacher===aid).map(({escrow,...d})=>d),inventory:a.inventory,skills:a.skills})}
export function validate(s){try{
 if(!rec(s)||!Array.isArray(s.events)||s.events.some(e=>!rec(e)||typeof e.id!=='string'||!e.id||!int(e.day,0,s.day))||new Set(s.events.map(e=>e.id)).size!==s.events.length||!int(s.day)||!rec(s.actors)||!rec(s.society)||!rec(s.authority)||!int(s.authority.revision)||!bag(s.authority.initial)||!bag(s.authority.consumed)||!validateCulture(s))return false;
 const z=s.authority;for(const[k,a]of Object.entries(s.actors))if(k!==a.id||!own(s.locality?.sites??{},a.site)||!bag(a.inventory)||!int(a.energy,0,100)||!int(a.rank,0,8)||!int(a.age,0,1000000)||!rec(a.skills)||!rec(a.terms)||!int(a.terms.coinPerDay,1,100)||!int(a.terms.maxDays,1,60))return false;
 for(const t of Object.values(s.society.institutions)){if(!bag(t.treasury)||!Array.isArray(t.members)||!Array.isArray(t.examiners)||new Set(t.examiners).size!==t.examiners.length||t.examiners.some(k=>!t.members.includes(k))||new Set(t.members).size!==t.members.length||!rec(t.admissionCapacity)||!int(t.admissionCapacity.outer,1)||!int(t.admissionCapacity.inner,1))return false;for(const tier of ['outer','inner'])if(occupiedSeat(s,t,tier)+reservedSeats(s,t,tier)>t.admissionCapacity[tier])return false;}
 for(const[k,d]of Object.entries(z.disclosures)){if(k!==d.teacher+'|'+d.student+'|'+d.skill||!own(s.actors,d.teacher)||!own(s.actors,d.student)||!int(d.level,0,100)||!int(d.sharedAt,0,s.day)||!id(d.source))return false;}
 for(const[k,o]of Object.entries(z.offers)){if(k!==o.id||!own(s.actors,o.student)||!own(s.actors,o.teacher)||!['offered','accepted','expired'].includes(o.status)||!int(o.issuedAt,0,s.day)||!int(o.expires,o.issuedAt)||!int(o.days,1,60)||!int(o.coinPerDay,1,100)||!int(o.startDay,o.issuedAt+1,o.issuedAt+365)||o.expires!==Math.min(o.startDay-1,o.issuedAt+30)||o.endDay!==o.startDay+o.days||o.price!==o.coinPerDay*o.days)return false;}
 for(const [k,d]of Object.entries(z.duties)){if(k!==d.id||z.offers[d.offer]?.status!=='accepted'||!own(s.actors,d.student)||!own(s.actors,d.teacher)||!own(s.locality.sites,d.site)||!bag(d.escrow)||!int(d.days,1,60)||d.endDay!==d.startDay+d.days||!int(d.paidDays,0,d.days)||(d.paidDays===0?d.lastPaidDay!==null:d.lastPaidDay!==d.startDay+d.paidDays)||!['reserved','active','completed','interrupted'].includes(d.status)||d.escrow.coin!==(activeDuty(d)?(d.days-d.paidDays)*d.coinPerDay:0))return false;}
 for(const [k,r]of Object.entries(z.seats)){const app=z.applications[r.application];if(k!==r.id||!app||r.actor!==app.actor||r.institution!==app.institution||r.tier!==app.tier||!['reserved','accepted','expired','declined'].includes(r.status)||!int(r.issuedAt,0,s.day)||!int(r.expires,r.issuedAt)||r.status==='accepted'&&app.status!=='accepted')return false}
 for(const [k,a]of Object.entries(z.applications)){if(k!==a.id||!own(s.actors,a.actor)||!own(s.society.institutions,a.institution)||!['outer','inner'].includes(a.tier))return false;if(a.calendarVersion===2&&(!own(s.actors,a.examiner)||!int(a.examDay,a.appliedAt)||!int(a.examDuration,1,365)||!['scheduled','in-progress','passed','failed','expired','accepted'].includes(a.status)||a.status==='in-progress'&&(a.startedAt!==a.examDay||!int(a.attendedDays,0,a.examDuration-1)||a.attendedDays!==s.day-a.examDay)||['passed','accepted'].includes(a.status)&&a.attendedDays!==a.examDuration||['passed','failed','accepted'].includes(a.status)&&(!a.result||a.result.score!==a.result.die+a.result.skill+a.result.discipline+a.result.knowledge||a.result.passed!==(a.result.score>=a.result.threshold))))return false}
 const rs=reservations(s);for(let i=0;i<rs.length;i++)for(let j=i+1;j<rs.length;j++)if(rs[i].people.some(p=>rs[j].people.includes(p))&&overlap(rs[i].start,rs[i].end,rs[j].start,rs[j].end))return false;
 const now=total(s);return K.every(k=>now[k]===z.initial[k]);
 }catch{return false}}
