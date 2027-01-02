/** Original fictional institutional cultures, informed by historical texts.
 * No spiritual merit, ethnicity or real religious identity is inferred. */
import {createHash} from 'node:crypto';
const YEAR=365;
const P={
 'hidden-lineage':['Linhagem do Sopro Velado',['Daoist-inspired'],'transmission-lineage','private-transmission','cultivation',['observação dos ciclos','disciplina interior','transmissão gradual'],5,15,28,365,'new-evidence','closed',0,0,180,false,null,['guardar transmissão consentida','sustentar a casa','tutela deliberada'],'Preservar a linhagem por transmissão responsável'],
 'mountain-retreat':['Retiro das Nuvens Quietas',['Daoist-inspired'],'retreat-community','retreat','cultivation',['contemplação','prática corporal','aprendizagem gradual'],0,10,14,365,'retreat-end','periodic',5,24,120,false,[270,90],['respeitar recolhimento','dividir tarefas','cuidar de aprendizes'],'Conciliar prática interior e proteção da comunidade'],
 'ritual-community':['Casa dos Registros Celestes',['Daoist-inspired'],'ritual-community','community','study',['leitura ritual','serviço comunitário','prática observacional'],0,10,14,180,'new-evidence','periodic',3,18,90,true,null,['ritos voluntários','serviço registrado','sustentar a casa'],'Transmitir práticas e responder a responsabilidades locais'],
 'monastic-order':['Mosteiro do Sino Silencioso',['Buddhist-inspired'],'monastic-community','retreat','study',['ética e atenção','estudo textual','disciplina comunitária'],0,15,28,365,'retreat-end','periodic',3,30,365,false,[150,90],['responsabilidades mútuas de tutor e noviço','serviço comunitário','não coerção'],'Reduzir sofrimento e formar praticantes responsáveis'],
 'lay-circle':['Círculo das Lanternas Compartilhadas',['Buddhist-inspired'],'lay-learning-circle','community','medicine',['escuta e reflexão','generosidade concreta','disciplina sem isolamento'],0,10,7,120,'new-evidence','sponsored',0,0,90,false,null,['auxílio voluntário','doação não equivale a mérito','respeitar vida familiar'],'Apoiar aprendizagem e bem-estar entre leigos'],
 'classical-academy':['Academia dos Pavilhões de Jade',['Confucian-inspired'],'academy','term','study',['leitura e discussão','ritos sociais','serviço público'],0,10,14,180,'term-or-evidence','periodic',2,21,90,false,null,['estudo recíproco','responsabilidade social','discernimento'],'Formar pessoas aptas a aprender e servir com discernimento'],
 'household-school':['Escola da Casa das Ameixeiras',['Confucian-inspired'],'household-school','community','craft',['estudo familiar','artes e ofícios','responsabilidade intergeracional'],5,15,14,180,'new-evidence','sponsored',0,0,120,false,null,['consentimento entre tutor e aluno','deveres familiares negociados','ensino pela prática'],'Preservar aprendizado e vínculos com autonomia'],
 'three-path-hall':['Salão das Três Vias',['Daoist-inspired','Buddhist-inspired','Confucian-inspired'],'mixed-hall','term','study',['debate entre perspectivas','prática interior','serviço e aprendizagem'],0,10,14,180,'term-or-evidence','periodic',7,30,180,true,null,['conviver com diferenças','serviço comprovado','não apagar divergências'],'Cultivar cooperação sem eliminar diferenças'],
 'resonant-covenant':['Pacto das Sete Ressonâncias',['original-xuanhuan'],'resonant-covenant','private-transmission','craft',['observação de fluxos','disciplina de ofício','relações de pacto'],5,15,28,365,'new-evidence','closed',0,0,180,false,null,['manter instrumentos','cumprir pactos consentidos','compartilhar riscos conhecidos'],'Dominar ressonância preservando pactos'],
 'lattice-institute':['Instituto das Redes Estelares',['original-xuanhuan'],'research-institute','term','craft',['experimentação verificável','engenharia fantástica de ressonância','registro de resultados'],0,10,14,180,'term-or-evidence','periodic',4,28,120,true,null,['insumos reais','resultados reproduzíveis','autoria de métodos'],'Investigar as leis fictícias do mundo e transmitir resultados'],
 'frontier-brotherhood':['Irmandade do Horizonte de Ferro',['original-xuanhuan','mixed-local-customs'],'frontier-association','community','hauling',['subsistência','proteção mútua consentida','treino de campo'],5,10,14,120,'new-evidence','sponsored',0,0,90,true,null,['contratos de auxílio','manter provisões','respeitar consentimento'],'Manter comunidades de fronteira e meios de sobrevivência']
};
export const CULTURE_PROFILES=Object.freeze(Object.keys(P));
const X=['hidden-lineage','mountain-retreat','ritual-community','monastic-order','lay-circle','classical-academy','household-school','three-path-hall'];
const H=['resonant-covenant','lattice-institute','frontier-brotherhood','three-path-hall','classical-academy','hidden-lineage','ritual-community','lay-circle'];
const active=(s,id)=>s.society?.institutions?.[id]?.kind==='sect'&&s.society.institutions[id].status==='active'?s.society.institutions[id]:null;
const hash=(s,id)=>createHash('sha256').update(String(s.seed)+'|institution-culture-v1|'+id).digest();
const clone=structuredClone,validNumber=v=>Number.isSafeInteger(v);
function materialize(key,genre,h,foundedAt){
 const [identity,traditions,kind,mode,practiceSkill,curriculum,foundationsTrust,methodTrust,evidenceDays,inviteCooldown,inviteTrigger,recruitMode,cycleYears,windowDays,assessmentDays,emergencyAllowed,retreat,obligations,goal]=P[key];
 const cycleDays=cycleYears*YEAR,targetDay=retreat?(retreat[0]+retreat[1]+7)%YEAR:30+h[3]%180,relativeDay=((targetDay-(foundedAt??0)%YEAR)+YEAR)%YEAR,phaseDay=cycleDays?(h.readUInt16BE(1)%cycleYears)*YEAR+relativeDay:null;
 return {version:1,id:key,identity,traditions:clone(traditions),kind,genre,origin:'Original fictional policy adopted in this version; no earlier identity reconstructed.',teaching:{mode,practiceSkill,curriculum:clone(curriculum),foundationsTrust,methodTrust,evidenceDays,inviteCooldown,inviteTrigger},recruitment:{mode:recruitMode,cycleYears,cycleDays,windowDays,phaseDay,assessmentDays,recommendation:true,emergencyAllowed,emergencyCycleDays:emergencyAllowed?60:null},calendar:{retreatStart:retreat?.[0]??null,retreatDays:retreat?.[1]??0},obligations:clone(obligations),goal};
}
const rec=x=>x&&typeof x==='object'&&!Array.isArray(x);
const int=(v,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const validProfile=x=>rec(x)&&Object.keys(x).length===5&&x.version===1&&CULTURE_PROFILES.includes(x.id)&&['xianxia','xuanhuan','legacy-unprofiled'].includes(x.genre)&&int(x.adoptedAt)&&['creation','migration'].includes(x.source);
/** Explicit trusted lifecycle operation: never called from projection. */
export function assignCultureProfile(s,id,{genre,source,profile}={}){
 const t=active(s,id);if(!t||t.cultureProfile!==undefined||!int(s.day)||!int(t.foundedAt,0,s.day)||!['creation','migration'].includes(source)||source==='creation'&&t.foundedAt!==s.day||!['xianxia','xuanhuan','legacy-unprofiled'].includes(genre)||profile!==undefined&&!CULTURE_PROFILES.includes(profile))return null;
 const h=hash(s,id),pool=genre==='xuanhuan'?H:X;
 t.cultureProfile={version:1,id:profile??pool[h[0]%pool.length],genre,adoptedAt:s.day,source};
 return clone(t.cultureProfile);
}
export function culturePolicy(s,id){
 const institution=active(s,id);if(!institution||!validProfile(institution.cultureProfile))return null;
 const saved=institution.cultureProfile;if(saved.adoptedAt>s.day||saved.adoptedAt<institution.foundedAt)return null;
 const calendarEpoch=saved.adoptedAt,p=materialize(saved.id,saved.genre,hash(s,id),calendarEpoch);
 return {...p,adoptedAt:saved.adoptedAt,source:saved.source,calendarEpoch};
}
export function recruitmentWindow(s,id){
 const p=culturePolicy(s,id),t=active(s,id);if(!p||!t||!validNumber(t.foundedAt)||!validNumber(s.day)||s.day<t.foundedAt)return null;
 const r=p.recruitment;if(!r.cycleDays)return {mode:r.mode,open:false,nextOpen:null,closes:null,reason:'No automatic public cohort; actual sponsorship/personal recommendation required.'};
 const age=Math.max(0,s.day-p.calendarEpoch),offset=age-r.phaseDay;
 if(offset<0)return {mode:r.mode,open:false,nextOpen:p.calendarEpoch+r.phaseDay,closes:null,reason:'Calendar window not yet reached.'};
 const elapsed=offset%r.cycleDays,start=s.day-elapsed;
 return {mode:r.mode,open:elapsed<r.windowDays,nextOpen:elapsed<r.windowDays?start:start+r.cycleDays,closes:elapsed<r.windowDays?start+r.windowDays:null,reason:'Fictional calendar; actual capacity, qualification and consent still required.'};
}
export function inRetreat(s,id){
 const p=culturePolicy(s,id);if(!p?.calendar.retreatDays)return false;
 const day=((s.day%YEAR)+YEAR)%YEAR,start=p.calendar.retreatStart,end=start+p.calendar.retreatDays;
 return end<=YEAR?day>=start&&day<end:day>=start||day<end-YEAR;
}
/** Short emergency window policy is never an automatic invitation. A canonical
 * institution decision/announcement must separately authorize it. */
export function emergencyRecruitment(s,id,{tier,lossEventId}={}){
 const p=culturePolicy(s,id),t=active(s,id),site=t&&s.locality?.sites?.[t.site],capacity=t?.admissionCapacity?.[tier];
 const fail=reason=>({eligible:false,cycleDays:null,vacancies:0,reason,requiresAnnouncement:true});
 if(!p?.recruitment.emergencyAllowed||!site||!['outer','inner'].includes(tier)||!int(capacity,1,1000000)||typeof lossEventId!=='string'||!lossEventId)return fail('No actual exceptional policy/capacity/loss reference.');
 const live=t.members.filter(k=>s.actors[k]?.alive&&s.actors[k].faction===id),inner=live.filter(k=>k===t.leader||Object.values(s.admissions?.credentials??{}).some(c=>c.actor===k&&c.sect===id&&c.tier==='inner'));
 const vacancies=Math.max(0,capacity-(tier==='inner'?inner.length:live.length));
 const event=(s.events??[]).find(e=>e.id===lossEventId),lossId=event?.actor??event?.actorId,actor=s.actors?.[lossId];
 const actualLoss=event&&['death','actor-died','actor-death'].includes(event.kind)&&int(event.day,Math.max(0,s.day-60),s.day)&&actor?.alive===false&&(t.members.includes(lossId)||actor.formerFaction===id||event.formerFaction===id)&&(!int(actor.diedAt)||actor.diedAt===event.day);
 const pressure=site.pressure;
 if(!actualLoss||!int(pressure,70,100)||vacancies<1)return fail('Missing actual recent canonical loss, severe local pressure or capacity vacancy.');
 return {eligible:true,cycleDays:60,vacancies,cause:{kind:'documented-institution-crisis',confirmed:true,evidenceId:lossEventId,namedLossId:lossId,day:event.day,pressure},reason:'Actual severe local scarcity, named loss and capacity vacancy; requires an authorized announcement.',requiresAnnouncement:true};
}
export function mentorCulture(s,npc){const n=s.actors?.[npc];return n?.faction?culturePolicy(s,n.faction):null;}
const SKILLS=new Set(['study','cultivation','craft','medicine','hauling','combat','farming','negotiation','masonry']);
function pair(s,n,a){const m=s.actors?.[n?.id],student=s.actors?.[a?.id];return m&&student&&m.id!==student.id&&m.alive===true&&student.alive===true&&!m.travel&&!student.travel&&typeof m.site==='string'&&m.site===student.site&&s.locality?.sites?.[m.site]?{n:m,a:student}:null}
const acts=new Set(['apprenticed','admission-demonstrated','mentorship-completed','sect-duty-completed','method-practiced']);
function actualProof(s,n,a,event){
 if(!event||!int(event.id,1)&&typeof event.id!=='string'||(event.actor??event.actorId)!==a.id||!acts.has(event.kind)||!int(event.day,Math.max(0,s.day-180),s.day)||!int(event.days??event.duration,1,180)||typeof event.site!=='string')return null;
 if(event.site===n.site&&(event.mentor===n.id||Array.isArray(event.participants)&&event.participants.includes(n.id)))return {event,receivedAt:event.day,source:'direct-participation'};
 const receipt=s.society?.npcEvidence?.[n.id]?.[event.id];
 if(!receipt||receipt.eventId!==event.id||receipt.recipient!==n.id||receipt.actor!==a.id||!['witnessed','record-delivered'].includes(receipt.mode)||!int(receipt.receivedAt,event.day,s.day)||typeof receipt.site!=='string'||!s.locality?.sites?.[receipt.site])return null;
 if(receipt.mode==='witnessed'&&receipt.site!==event.site)return null;
 return {event,receivedAt:receipt.receivedAt,source:receipt.mode};
}
export function deriveCulturalEvidence(s,n,a){
 const current=pair(s,n,a);if(!current)return null;({n,a}=current);
 const raw=s.society?.relations?.[n.id+':'+a.id];const trust=raw===undefined?0:raw;if(!int(trust,-100,100))return null;
 const family=n.traits?.family?.includes(a.id)===true||a.traits?.family?.includes(n.id)===true;
 const sameFaction=!!n.faction&&n.faction===a.faction&&s.society?.institutions?.[n.faction]?.members?.includes(n.id)===true&&s.society.institutions[n.faction].members.includes(a.id);
 const days=new Set(),skills={},proofs=[];
 for(const event of s.events??[]){const proof=actualProof(s,n,a,event);if(!proof)continue;const count=event.days??event.duration;const skill=event.skill??({spirit:'cultivation',body:'combat',craft:'craft'})[event.discipline];for(let day=Math.max(0,s.day-180,event.day-count+1);day<=event.day;day++){days.add(day);if(SKILLS.has(skill))(skills[skill]??=new Set()).add(day);}proofs.push({eventId:'event-'+event.id,receivedAt:proof.receivedAt,source:proof.source});}
 return {trust,family,sameFaction,workDays:days.size,skillDays:Object.fromEntries(Object.entries(skills).map(([k,v])=>[k,v.size])),proofs};
}
function verifiedEvidence(s,n,a,e){
 if(!rec(e)||!int(e.trust,-100,100)||typeof e.family!=='boolean'||typeof e.sameFaction!=='boolean'||!int(e.workDays)||!rec(e.skillDays)||Object.entries(e.skillDays).some(([k,v])=>!SKILLS.has(k)||!int(v,0,e.workDays)))return null;
 const actual=deriveCulturalEvidence(s,n,a);if(!actual||actual.trust!==e.trust||actual.family!==e.family||actual.sameFaction!==e.sameFaction||actual.workDays!==e.workDays||Object.keys(actual.skillDays).length!==Object.keys(e.skillDays).length||Object.entries(actual.skillDays).some(([k,v])=>e.skillDays[k]!==v))return null;
 return actual;
}
export function cultureMentoringRule(s,n,a,offer,evidence){
 const current=pair(s,n,a),verified=current&&verifiedEvidence(s,n,a,evidence);
 if(!current||!verified||!rec(offer)||!['foundations','method'].includes(offer.transmission))return {allowed:false,reason:'Presença física, declaração e evidência verificadas são obrigatórias.',culture:null};
 ({n,a}=current);evidence=verified;
 const p=mentorCulture(s,n.id);if(!p)return n.faction?{allowed:false,reason:'Instituição legada requer perfil explicitamente adotado.',culture:null}:{allowed:true,reason:null,culture:null};
 const t=p.teaching,method=offer.transmission==='method';
 if(inRetreat(s,n.faction)&&!evidence.sameFaction)return {allowed:false,reason:'Instituição em recolhimento; orientação externa indisponível agora.',culture:p.id};
 const min=method?t.methodTrust:t.foundationsTrust;
 if(evidence.trust<min&&!evidence.family&&!evidence.sameFaction)return {allowed:false,reason:method?'Transmissão interna exige vínculo demonstrado; conhecimento comum não implica acesso a método.':'A casa exige relação anterior antes da tutela.',culture:p.id};
 if(method&&(evidence.workDays<t.evidenceDays||(evidence.skillDays[t.practiceSkill]??0)<Math.ceil(t.evidenceDays/2)))return {allowed:false,reason:'Transmissão exige prática demonstrada e evidência no currículo da casa, não apenas pagamento ou vínculo.',culture:p.id,required:{days:t.evidenceDays,skill:t.practiceSkill,skillDays:Math.ceil(t.evidenceDays/2)}};
 return {allowed:true,culture:p.id,reason:p.goal,goal:p.goal,curriculum:clone(t.curriculum)};
}
export function mentorInvitationWindow(s,n,a,e,prior=[]){
 const current=pair(s,n,a),verified=current&&verifiedEvidence(s,n,a,e);
 if(!current||!verified||!Array.isArray(prior)||prior.some(v=>!rec(v)||!int(v.issuedAt,0,s.day)||!['offered','accepted','completed','interrupted','expired'].includes(v.status)))return {eligible:false,reason:'Physical presence, valid evidence and invitation history required.'};
 ({n,a}=current);e=verified;
 const p=mentorCulture(s,n.id),t=p?.teaching??{inviteCooldown:120,inviteTrigger:'new-evidence',evidenceDays:14,foundationsTrust:0};
 if(n.faction&&!p)return {eligible:false,reason:'Legacy institution requires explicit cultural adoption.'};
 if(prior.some(v=>['offered','accepted'].includes(v.status)||s.day-v.issuedAt<t.inviteCooldown))return {eligible:false,reason:'Prior opportunity still recent or unresolved.'};
 if(p&&inRetreat(s,n.faction))return {eligible:false,reason:'Current institutional retreat.'};
 const contact=s.society?.contacts?.[n.id]?.[a.id],knownAt=contact?.seenAt??-1;
 const freshRecord=e.proofs.some(v=>v.receivedAt>=s.day-1&&v.receivedAt<=s.day),freshContact=contact?.site===n.site&&int(knownAt,Math.max(0,s.day-1),s.day)&&e.trust>=5;
 const calendar=p?recruitmentWindow(s,n.faction):null,termStart=calendar?.open&&calendar.nextOpen===s.day;
 const retreatEnd=!!p?.calendar.retreatDays&&(s.day%YEAR)===(p.calendar.retreatStart+p.calendar.retreatDays)%YEAR;
 const trigger=t.inviteTrigger==='retreat-end'?retreatEnd||freshRecord&&e.sameFaction:t.inviteTrigger==='term-or-evidence'?termStart||freshRecord||freshContact:freshRecord||freshContact;
 if(!trigger)return {eligible:false,reason:'No new witnessed/delivered evidence, actual contact or institutional boundary.'};
 if(e.workDays<t.evidenceDays&&!e.sameFaction&&!e.family)return {eligible:false,reason:'Insufficient demonstrated practice for this house.'};
 if(p&&t.mode==='private-transmission'&&(e.skillDays[t.practiceSkill]??0)<Math.ceil(t.evidenceDays/2))return {eligible:false,reason:'No evidence in the house curriculum for selective transmission.'};
 if(e.trust<t.foundationsTrust&&!e.sameFaction&&!e.family)return {eligible:false,reason:'Institutional relationship threshold not met.'};
 return {eligible:true,reason:retreatEnd?'Retreat concluded; teacher may review candidates.':termStart?'Institutional term began.':'New verified local participation/delivery/contact prompted individual review.',culture:p?.id??null};
}
export function validateCulture(s){try{return Object.values(s.society?.institutions??{}).every(t=>t.cultureProfile===undefined||validProfile(t.cultureProfile)&&int(t.cultureProfile.adoptedAt,t.foundedAt,s.day));}catch{return false;}}
