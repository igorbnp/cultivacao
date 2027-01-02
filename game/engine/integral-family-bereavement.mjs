/** One canonical death/estate, separate actor-scoped family knowledge.
 * Enabled only with explicitly adopted institutional succession. Old policies
 * and prior-to-adoption deaths retain their historical meaning. */
const rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),int=(n,l=0,h=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=l&&n<=h;
const relevant=(s,h,former)=>[...new Set([...h.members,...h.partners,s.society.continuity.estates[former]?.heir].filter(Boolean))];
const stationed=(s,aid,site)=>s.actors[aid]?.alive&&!s.actors[aid].travel&&s.actors[aid].site===site;
export const scopedFamilyDeath=s=>!!s.clanSuccession;
const deathDay=(s,former)=>s.actors[former]?.traits?.continuityDeathDay;
const historical=(s,former)=>!scopedFamilyDeath(s)||int(deathDay(s,former),0,s.clanSuccession.adoptedAt);
const estate=(s,former)=>s.society.continuity.estates[former];
const book=s=>s.society.continuity.deathKnowledge;
const targetDeath=(harm,former)=>harm?.effects?.some(e=>e.actor===former&&e.alive===false)||harm?.target===former&&harm.death===true;
function reportEvidence(s,r,former,aid){
 const job=s.logistics?.jobs?.[r.job],v=s.geopolitics?.incidents?.[r.incident],h=r.snapshot?.harm;
 return r.recipient===aid&&r.status==='delivered'&&job?.status==='delivered'&&job.to===aid&&r.deliveredAt===job.deliveredAt&&r.deliveredAt<=s.day&&targetDeath(h,former)&&targetDeath(v?.harm,former)&&h.day===deathDay(s,former)&&r.snapshot.site===estate(s,former)?.site;
}
// The event ring deliberately evicts old events. Archive boundaries and
// per-kind counts constrain historical evidence but do not authenticate a
// coherently rewritten save. Retained events are always matched exactly.
function archivedEvent(s,kind,day,receipt){
 const a=s.archive,first=s.events[0]?.id??s.seq+1;
 return int(a?.count,1,s.seq)&&int(a.lastDay,day,s.day)&&int(a.kinds?.[kind],1,a.count)&&(receipt===undefined||int(receipt,1,Math.min(a.count,first-1)));
}
function clanEvidence(s,clan,former,sourceDay,site){
 const t=s.society.institutions[clan],v=s.clanSuccession?.records?.[clan]?.vacancies?.find(v=>v.leader===former&&v.knownAt===sourceDay);
 const retained=s.events.filter(e=>e.kind==='clan-vacancy-known'&&e.former===former&&e.institution===clan);
 return t?.site===site&&!!v?.notice&&v.deathDay===deathDay(s,former)&&(retained.length?retained.length===1&&retained[0].public===true&&retained[0].site===site&&retained[0].day===sourceDay:archivedEvent(s,'clan-vacancy-known',sourceDay));
}
export function familyDeathKnown(s,aid,former){
 if(s.actors[former]?.alive!==false)return false;
 if(historical(s,former)||book(s)?.[former]?.[aid])return true;
 const e=estate(s,former);return !!e?.site&&stationed(s,aid,e.site);
}
export function careHomeEligible(s,h){return h.status==='active'||scopedFamilyDeath(s)&&h.status==='bereaved'&&(h.members.some(k=>{const a=s.actors[k];return a?.alive&&a.traits.continuityBorn&&Math.floor((s.day-a.bornAt)/365)<16;})||Object.values(s.society.continuity.gestations).some(g=>g.household===h.id&&g.status==='pending'));}
function sourceFor(s,aid,former){
 const e=estate(s,former);if(e?.site&&stationed(s,aid,e.site))return {source:'local-estate',id:former,sourceDay:e.createdAt,site:e.site};
 for(const r of Object.values(s.geopolitics?.reports??{}))if(reportEvidence(s,r,former,aid))return {source:'delivered-political-report',id:r.job,sourceDay:r.deliveredAt,site:s.logistics.jobs[r.job].destination};
 for(const [clan,record]of Object.entries(s.clanSuccession?.records??{})){
  const t=s.society.institutions[clan];if(!stationed(s,aid,t?.site))continue;
  const v=record.vacancies.find(v=>v.leader===former&&v.knownAt!==null);
  if(v&&clanEvidence(s,clan,former,v.knownAt,t.site))return {source:'local-clan-notice',id:clan,sourceDay:v.knownAt,site:t.site};
 }
 return null;
}
function observe(s,aid,former,e,emit){
 const c=s.society.continuity,z=c.deathKnowledge??={},by=z[former]??={};
 if(by[aid])return;
 const record={day:s.day,...e},receipt=emit(s,'family-death-notice',{public:false,audience:[aid],actor:aid,former,site:e.site,source:e.source,sourceId:e.id,sourceDay:e.sourceDay});
 by[aid]={...record,receipt:receipt.id};
}
function refreshHouse(s,h,former,emit){
 if(historical(s,former)||!estate(s,former))return;
 const recipients=relevant(s,h,former);
 for(const aid of recipients){
  if(!s.actors[aid]?.alive||book(s)?.[former]?.[aid])continue;
  const e=sourceFor(s,aid,former);if(e)observe(s,aid,former,e,emit);
 }
 if(h.status==='active'&&h.partners.some(aid=>aid!==former&&s.actors[aid]?.alive&&book(s)?.[former]?.[aid])){
  h.status='bereaved';h.departed=former;h.separatedAt=s.day;
 }
}
export function registerFamilyDeath(s,h,former,emit){if(scopedFamilyDeath(s)&&h)refreshHouse(s,h,former,emit);}
export function refreshFamilyDeaths(s,emit){
 if(!scopedFamilyDeath(s))return;
 for(const h of Object.values(s.society.continuity.households))for(const former of h.partners)if(s.actors[former]?.alive===false)refreshHouse(s,h,former,emit);
}
export function projectHouseholdStatus(s,aid,h){
 if(!scopedFamilyDeath(s)||h.status!=='bereaved'||familyDeathKnown(s,aid,h.departed))return h;
 const {departed,separatedAt,...rest}=h;return {...rest,status:'active'};
}
export function projectFamilyDeathNotices(s,aid){
 return Object.entries(book(s)??{}).flatMap(([former,by])=>by[aid]?[{former,day:by[aid].day,source:by[aid].source,sourceDay:by[aid].sourceDay}]:[]);
}
export function validateFamilyDeaths(s){
 const c=s.society.continuity,z=c.deathKnowledge;if(z===undefined)return !(s.archive?.kinds?.['family-death-notice']??0)&&!s.events.some(e=>e.kind==='family-death-notice')&&(!scopedFamilyDeath(s)||Object.values(c.households).every(h=>h.status!=='bereaved'||historical(s,h.departed)));
 if(!scopedFamilyDeath(s)||!rec(z))return false;
 try{
  const events=new Map(s.events.filter(e=>e.kind==='family-death-notice').map(e=>[e.id,e])),seen=new Set(),retainedSeen=new Set(),archivedSources=new Set();let archivedNotices=0;
  for(const [former,by]of Object.entries(z)){
   if(s.actors[former]?.alive!==false||historical(s,former)||!rec(by)||!estate(s,former))return false;
   for(const [aid,r]of Object.entries(by)){
    if(!s.actors[aid]||aid===former||!rec(r)||Object.keys(r).length!==6||!int(r.day,deathDay(s,former),s.day)||!int(r.sourceDay,deathDay(s,former),r.day)||!s.locality.sites[r.site]||seen.has(r.receipt)||!Object.values(c.households).some(h=>h.partners.includes(former)&&relevant(s,h,former).includes(aid)))return false;
    const e=events.get(r.receipt);
    if(e){if(e.day!==r.day||e.actor!==aid||e.former!==former||e.site!==r.site||e.source!==r.source||e.sourceId!==r.id||e.sourceDay!==r.sourceDay||e.public!==false||JSON.stringify(e.audience)!==JSON.stringify([aid]))return false;retainedSeen.add(r.receipt);}
    else {if(!archivedEvent(s,'family-death-notice',r.day,r.receipt))return false;archivedNotices++;}
    seen.add(r.receipt);
    if(r.source==='local-estate'){const x=estate(s,former);if(r.id!==former||r.sourceDay!==x.createdAt||r.site!==x.site)return false;}
    else if(r.source==='local-clan-notice'){if(!clanEvidence(s,r.id,former,r.sourceDay,r.site))return false;if(!s.events.some(e=>e.kind==='clan-vacancy-known'&&e.public===true&&e.former===former&&e.institution===r.id&&e.site===r.site&&e.day===r.sourceDay))archivedSources.add(JSON.stringify([r.id,former,r.sourceDay,r.site]));}
    else if(r.source==='delivered-political-report'){const x=s.geopolitics?.reports?.[r.id];if(!x||!reportEvidence(s,x,former,aid)||x.deliveredAt!==r.sourceDay||s.logistics.jobs[x.job].destination!==r.site)return false;}
    else return false;
   }
  }
  if(events.size!==retainedSeen.size||archivedNotices!==(s.archive?.kinds?.['family-death-notice']??0)||archivedSources.size>(s.archive?.kinds?.['clan-vacancy-known']??0))return false;
  return Object.values(c.households).every(h=>h.status!=='bereaved'||historical(s,h.departed)||h.partners.some(aid=>aid!==h.departed&&z[h.departed]?.[aid]?.day===h.separatedAt));
 }catch{return false;}
}
