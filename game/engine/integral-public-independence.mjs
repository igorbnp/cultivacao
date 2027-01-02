// Explicit prospective public-interest rule. A direct paid dependency is a
// conflict of interest, not a universal claim about the person's motives.
export const REGIONAL_MERIT_DESCRIPTOR=Object.freeze({version:1,requires:['regional','civicMerit'],marker:w=>w.regionalMerit?{adoptedAt:w.regionalMerit.adoptedAt}:null});
export const regionalMeritEnabled=s=>!!s.regionalMerit;
export function initRegionalMerit(s){return s.regionalMerit??={version:1,adoptedAt:s.day};}
const int=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
export function directPaidDependency(s,applicant,resident,day=s.day){
 if(!regionalMeritEnabled(s))return false;
 const pair=(owner,worker)=>owner===applicant&&worker===resident||owner===resident&&worker===applicant;
 // A completed contract records the last paid working day. Historical
 // acceptance remains valid; a new public authority cannot rely on a vote
 // made during a directly funded obligation.
 const covers=c=>int(c.startDay,0,day)&&day<=(c.status==='active'?s.day:c.lastDay??c.startDay);
 for(const c of Object.values(s.society?.contracts??{}))if(pair(c.owner,c.worker)&&covers(c))return true;
 for(const c of Object.values(s.enterprise?.contracts??{})){const w=s.enterprise.workshops[c.workshop];if(w&&pair(w.owner,c.worker)&&covers(c))return true;}
 return false;
}
export function validateRegionalMeritMarker(s){const m=s.regionalMerit;return m===undefined||m.version===1&&int(m.adoptedAt,0,s.day)&&!!s.regional&&!!s.civicMerit;}

// Old civic decisions remain valid, but a new regional delegation must not
// bootstrap its public authority from a civic endorsement paid by the applicant.
export function independentMandateBasis(s,m){
 if(!m?.meritRound)return true;
 const r=s.civicMerit?.rounds[m.meritRound],q=r?.assessments?.[m.id];if(!q?.eligible)return false;
 if(q.trust>=15)return true;
 return q.support.some(id=>{const e=s.civicMerit.endorsements[id];return e?.answer==='support'&&!directPaidDependency(s,e.applicant,e.resident,e.offeredAt)&&!directPaidDependency(s,e.applicant,e.resident,e.answeredAt)&&!directPaidDependency(s,e.applicant,e.resident,r.closedAt);});
}
function same(a,b){return JSON.stringify(a)===JSON.stringify(b);}
export function validateRegionalMerit(s){if(!validateRegionalMeritMarker(s))return false;const enabled=regionalMeritEnabled(s);try{
 for(const e of Object.values(s.civicMerit?.endorsements??{}))if(e.independenceChecked!==undefined&&(!enabled||e.independenceChecked!==true||!int(e.answeredAt,s.regionalMerit.adoptedAt,s.day)||directPaidDependency(s,e.applicant,e.resident,e.answeredAt)))return false;
 for(const b of Object.values(s.regional?.ballots??{}))if(b.independenceChecked!==undefined&&(!enabled||b.independenceChecked!==true||!int(b.answeredAt,s.regionalMerit.adoptedAt,s.day)||directPaidDependency(s,b.applicant,b.resident,b.answeredAt)))return false;
 for(const p of Object.values(s.regional?.seats??{})){
  const q=p.publicMerit;if(p.meritSource!==undefined&&(!enabled||typeof p.meritSource!=='string'||!int(p.offeredAt,s.regionalMerit.adoptedAt,s.day)))return false;
  if(!q){if(p.reason==='verified-public-merit-and-council-consent'||p.meritSource&&p.answeredAt!==undefined)return false;continue;}
  if(!enabled||!int(q.day,s.regionalMerit.adoptedAt,s.day)||q.day!==p.answeredAt||typeof q.qualified!=='boolean'||Object.hasOwn(q,'trust')||typeof q.admissible!=='boolean'||!['npc','controller'].includes(q.source?.kind)||q.source.kind==='controller'&&typeof q.source.requestId!=='string'||!Array.isArray(q.support)||!Array.isArray(q.opposition))return false;
  const ids=q.support.map(r=>r.ballot);if(new Set([...ids,...q.opposition]).size!==ids.length+q.opposition.length||[...ids,...q.opposition].some(id=>!p.ballots.includes(id)))return false;
  for(const r of q.support){const b=s.regional.ballots[r.ballot],m=s.civic.petitions[b?.mandate];if(!b||!m||b.answer!=='support'||b.answeredAt>q.day||r.mandate!==b.mandate||r.site!==b.site||r.district!==s.locality.sites[b.site].district||r.required!==b.required||r.units!==b.units||r.endsAt!==m.endsAt||r.units<r.required)return false;
   if(q.qualified&&(!independentMandateBasis(s,m)||r.endsAt-q.day<30||directPaidDependency(s,b.applicant,b.resident,b.offeredAt)||directPaidDependency(s,b.applicant,b.resident,b.answeredAt)||directPaidDependency(s,b.applicant,b.resident,q.day)))return false;
  }
  for(const k of q.opposition){const b=s.regional.ballots[k];if(!b||b.answer!=='oppose'||b.answeredAt>q.day)return false;}
  if(q.qualified&&(!q.admissible||ids.length<2||ids.length<=q.opposition.length||new Set(q.support.map(r=>r.district)).size<2))return false;
  if(p.grantedAt!==undefined&&(!q.qualified||!same(ids,p.ratifiedSupport)||!same(q.opposition,p.ratifiedOpposition)||p.endsAt!==Math.min(p.grantedAt+p.term,...q.support.map(r=>r.endsAt))))return false;
  if(p.reason==='verified-public-merit-and-council-consent'&&(q.source.kind!=='npc'||!q.qualified||p.grantedAt!==q.day))return false;
  if(q.source.kind==='npc'&&q.qualified!==(p.grantedAt!==undefined))return false;
 }
 return true;
 }catch{return false;}}
export function validateRegionalMeritJournal(st,index){if(!regionalMeritEnabled(st.world))return true;const s=st.world;
 try{for(const [key,o]of index.outcomes??[]){const r=index.sources.get(key),x=r.action,v=o.result;if(!o.ok||r.rulesetFeatures?.regionalMerit!==1)continue;
  if(x.kind==='civic-request-endorsement'&&v?.type==='civic-endorsement-requested'&&directPaidDependency(s,r.actor,x.resident,o.endDay))return false;
  if(x.kind==='civic-answer-endorsement'&&['civic-endorsement-support','civic-endorsement-oppose'].includes(v?.type)){const e=s.civicMerit.endorsements[x.endorsement];if(!e?.independenceChecked||directPaidDependency(s,e.applicant,e.resident,o.endDay))return false;}
  if(x.kind==='regional-request-endorsement'&&v?.type==='regional-endorsement-requested'&&directPaidDependency(s,r.actor,x.resident,o.endDay))return false;
  if(x.kind==='regional-answer-endorsement'&&['regional-endorsement-support','regional-endorsement-oppose'].includes(v?.type)){const b=s.regional.ballots[x.ballot];if(!b?.independenceChecked||directPaidDependency(s,b.applicant,b.resident,o.endDay))return false;}
  if(x.kind==='regional-propose-seat'&&v?.type==='regional-seat-proposed'){const p=s.regional.seats[v.seat];if(!p||p.meritSource!==key||v.meritSource!==key)return false;}
  if(x.kind==='regional-answer-seat'&&['regional-seat-granted','regional-seat-declined'].includes(v?.type)){const p=s.regional.seats[x.seat];if(p?.publicMerit?.source.kind!=='controller'||p.publicMerit.source.requestId!==key)return false;}
 }
 for(const p of Object.values(s.regional.seats)){if(p.meritSource){const r=index.sources.get(p.meritSource),o=index.outcomes.get(p.meritSource);if(!r||r.actor!==p.applicant||r.rulesetFeatures?.regionalMerit!==1||r.action.kind!=='regional-propose-seat'||!o?.ok||o.result?.seat!==p.id)return false;}
  if(p.publicMerit?.source.kind==='controller'){const key=p.publicMerit.source.requestId,r=index.sources.get(key),o=index.outcomes.get(key);if(!r||r.actor!==p.official||r.rulesetFeatures?.regionalMerit!==1||r.action.kind!=='regional-answer-seat'||r.action.seat!==p.id||!o?.ok||o.endDay!==p.answeredAt)return false;}}
 return true;}catch{return false;}}
