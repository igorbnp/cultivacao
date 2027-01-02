/** Proof-only narrative memory. Trusted simulation writes events; model can
 * read actor-scoped projections, never author world facts or observations. */
import {createHash} from 'node:crypto';
const own=Object.hasOwn,rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const int=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,100}$/.test(x)&&!['__proto__','prototype','constructor'].includes(x);
const exact=(x,k)=>rec(x)&&Object.keys(x).length===k.length&&k.every(v=>own(x,v));
const ids=(x,min=0,max=32)=>Array.isArray(x)&&x.length>=min&&x.length<=max&&Array.from(x).every(id)&&new Set(x).size===x.length;
const states=['offered','accepted','completed','breached','cancelled'],resources=['food','water','coin','materials','essence'];
const C={
 'person-location':{fields:['kind','person','site','at'],check:c=>id(c.person)&&id(c.site),key:c=>[c.kind,c.person,c.at],people:c=>[c.person]},
 'meeting':{fields:['kind','people','site','at'],check:c=>ids(c.people,2,2)&&id(c.site),key:c=>[c.kind,...[...c.people].sort(),c.at],people:c=>c.people},
 'commitment':{fields:['kind','commitment','from','to','status','dueDay','at'],check:c=>id(c.commitment)&&id(c.from)&&id(c.to)&&c.from!==c.to&&states.includes(c.status)&&int(c.dueDay),key:c=>[c.kind,c.commitment,c.at],people:c=>[c.from,c.to]},
 'resource-source':{fields:['kind','resource','source','site','available','at'],check:c=>resources.includes(c.resource)&&id(c.source)&&id(c.site)&&typeof c.available==='boolean',key:c=>[c.kind,c.source,c.at],people:()=>[]},
 'relationship-score':{fields:['kind','from','to','score','at'],check:c=>id(c.from)&&id(c.to)&&c.from!==c.to&&int(c.score,-100,100),key:c=>[c.kind,c.from,c.to,c.at],people:c=>[c.from,c.to]},
 'decision':{fields:['kind','decision','owner','choice','at'],check:c=>id(c.decision)&&id(c.owner)&&id(c.choice),key:c=>[c.kind,c.decision,c.at],people:c=>[c.owner]},
 'life-status':{fields:['kind','person','alive','at'],check:c=>id(c.person)&&typeof c.alive==='boolean',key:c=>[c.kind,c.person,c.at],people:c=>[c.person]}
};
export const CLAIM_KINDS=Object.freeze(Object.keys(C));
export const validClaim=c=>rec(c)&&own(C,c.kind)&&exact(c,C[c.kind].fields)&&int(c.at)&&C[c.kind].check(c);
const claimKey=c=>JSON.stringify(C[c.kind].key(c));
const claimValue=c=>JSON.stringify(sorted(c));
function sorted(x){if(Array.isArray(x))return x.map(sorted);if(!rec(x))return x;return Object.fromEntries(Object.keys(x).sort().map(k=>[k,sorted(x[k])]))}
function valueFor(c){const x=structuredClone(c);if(x.kind==='meeting')x.people.sort();return claimValue(x)}
const bytes=x=>Buffer.byteLength(JSON.stringify(x),'utf8');
const fail=(error)=>({ok:false,error});
const histories=new Set(['offered','accepted','completed','breached','cancelled']);
const transition=(prev,next)=>prev===undefined?next==='offered':prev==='offered'?['accepted','cancelled'].includes(next):prev==='accepted'?['completed','breached','cancelled'].includes(next):false;
export class NarrativeStore {
 #events=[];#byId=new Map();#known=new Map();#links=new Map();#factsByKey=new Map();#commitments=new Map();
 get size(){return this.#events.length;}
 get day(){return this.#events.at(-1)?.day??0}
 #grant(actor,eventId,knownAt,proof){let map=this.#known.get(actor);if(!map){map=new Map();this.#known.set(actor,map)}const old=map.get(eventId);if(!old||knownAt<old.knownAt)map.set(eventId,{knownAt,proof});}
 #knows(actor,eventId,asOf){const k=this.#known.get(actor)?.get(eventId);return !!k&&k.knownAt<=asOf;}
 #knowsLink(actor,child,parent,asOf){const day=this.#links.get(actor)?.get(JSON.stringify([child,parent]));return day!==undefined&&day<=asOf;}
 #grantLink(actor,child,parent,day){let map=this.#links.get(actor);if(!map){map=new Map();this.#links.set(actor,map)}const key=JSON.stringify([child,parent]),old=map.get(key);if(old===undefined||day<old)map.set(key,day);}
 #validLinks(e,actors){return Array.isArray(e.links)&&e.links.length<=64&&Array.from(e.links).every(v=>exact(v,['actor','parent'])&&actors.includes(v.actor)&&e.parents.includes(v.parent)&&this.#knows(v.actor,v.parent,e.day))&&new Set(e.links.map(v=>JSON.stringify([v.actor,v.parent]))).size===e.links.length;}

 #eventValid(e){
  const common=['form','id','day','parents'];if(!rec(e)||!id(e.id)||!int(e.day,this.day)||!ids(e.parents,0,16)||this.#byId.has(e.id)||e.parents.some(k=>!this.#byId.has(k)))return 'Invalid chronology, ID or causal parent.';
  if(e.form==='fact'){
   if(!exact(e,[...common,'claim','witnesses','links'])||!validClaim(e.claim)||e.claim.at!==e.day||!ids(e.witnesses)||!this.#validLinks(e,e.witnesses))return 'Invalid fact.';
   const old=this.#factsByKey.get(claimKey(e.claim));if(old)return 'Duplicate or conflicting authoritative snapshot.';
   if(e.claim.kind==='commitment'){
    const prev=this.#commitments.get(e.claim.commitment);
    if(prev&&(prev.claim.from!==e.claim.from||prev.claim.to!==e.claim.to||prev.claim.dueDay!==e.claim.dueDay))return 'Commitment identity/terms changed.';
    if(!transition(prev?.claim.status,e.claim.status))return 'Invalid commitment transition.';
    if(prev&&!e.parents.includes(prev.id))return 'Commitment transition lacks prior causal receipt.';
   }
   return null;
  }
  if(e.form==='report'){
   if(!exact(e,[...common,'claim','speaker','recipients','links'])||!validClaim(e.claim)||e.claim.at>e.day||!id(e.speaker)||!ids(e.recipients,1)||e.recipients.includes(e.speaker)||!this.#validLinks(e,[e.speaker,...e.recipients]))return 'Invalid attributed report.';
   return null;
  }
  if(e.form==='observation'){
   if(!exact(e,[...common,'factRef','observer','mode','source','receiptId','causalParents'])||!id(e.factRef)||!id(e.observer)||!id(e.receiptId)||!['witnessed','delivered'].includes(e.mode)||!e.parents.includes(e.factRef)||!ids(e.causalParents,0,16)||e.parents.length!==1)return 'Invalid observation.';
   const fact=this.#byId.get(e.factRef);if(fact?.form!=='fact')return 'Observation must reference an actual fact.';
   if(e.mode==='witnessed'&&e.source!==null)return 'Witnessed observation has no messenger.';
   if(e.mode==='delivered'&&(!id(e.source)||e.source===e.observer||!this.#knows(e.source,e.factRef,e.day)))return 'Delivery source did not know this fact at delivery time.';
   if(e.causalParents.some(p=>!fact.parents.includes(p)||!this.#knows(e.observer,p,e.day)||e.mode==='delivered'&&!this.#knowsLink(e.source,e.factRef,p,e.day)))return 'Causal link not actually known or delivered.';
   return null;
  }
  return 'Unknown event form.';
 }
 append(input){
  // Never mutate caller state. No partial mutation on invalid sealed input.
  let e;try{e=structuredClone(input)}catch{return fail('Uncloneable event.')}
  const error=this.#eventValid(e);if(error)return fail(error);
  // Receipt uniqueness indexed separately through a private reserved map key.
  if(e.form==='observation'&&this.#receipts.has(e.receiptId))return fail('Duplicate observation receipt.');
  this.#events.push(e);this.#byId.set(e.id,e);
  if(e.form==='fact'){
   this.#factsByKey.set(claimKey(e.claim),e);if(e.claim.kind==='commitment')this.#commitments.set(e.claim.commitment,e);
   for(const actor of e.witnesses)this.#grant(actor,e.id,e.day,{mode:'witnessed',receipt:e.id});for(const link of e.links)this.#grantLink(link.actor,e.id,link.parent,e.day);
  }else if(e.form==='report'){
   for(const actor of [e.speaker,...e.recipients])this.#grant(actor,e.id,e.day,{mode:'reported',receipt:e.id});for(const link of e.links)this.#grantLink(link.actor,e.id,link.parent,e.day);
  }else{
   this.#receipts.add(e.receiptId);this.#grant(e.observer,e.id,e.day,{mode:e.mode,receipt:e.id});
   this.#grant(e.observer,e.factRef,e.day,{mode:e.mode,receipt:e.id});this.#grantLink(e.observer,e.id,e.factRef,e.day);for(const p of e.causalParents)this.#grantLink(e.observer,e.factRef,p,e.day);
  }
  return {ok:true,id:e.id};
 }
 #receipts=new Set();
 exportEvents(){return structuredClone(this.#events);}
 digest(){return createHash('sha256').update(JSON.stringify(this.#events)).digest('hex')}
 static replay(events){if(!Array.isArray(events))throw Error('Expected event array');const s=new NarrativeStore();for(const e of events){const r=s.append(e);if(!r.ok)throw Error(r.error);}return s;}
 #truth(actor,claim,asOf){
  // Only observations of the exact time-indexed proposition can resolve a report.
  const authoritative=this.#factsByKey.get(claimKey(claim));
  if(!authoritative||!this.#knows(actor,authoritative.id,asOf))return {status:'unverified-report'};
  return {status:valueFor(authoritative.claim)===valueFor(claim)?'verified-report':'contradicted-report',evidence:authoritative.id};
 }
 #visible(actor,k,asOf){
  if(!this.#knows(actor,k,asOf))return null;const e=this.#byId.get(k);if(!e||e.day>asOf)return null;
  const grant=this.#known.get(actor).get(k),parents=e.parents.filter(p=>this.#knows(actor,p,asOf)&&this.#knowsLink(actor,e.id,p,asOf));
  if(e.form==='fact')return {id:e.id,form:'fact',day:e.day,knownAt:grant.knownAt,claim:structuredClone(e.claim),proof:structuredClone(grant.proof),parents};
  if(e.form==='report')return {id:e.id,form:'report',day:e.day,knownAt:grant.knownAt,speaker:e.speaker,claim:structuredClone(e.claim),truth:this.#truth(actor,e.claim,asOf),parents};
  return {id:e.id,form:'observation',day:e.day,knownAt:grant.knownAt,factRef:e.factRef,mode:e.mode,...(e.source?{source:e.source}:{}),parents};
 }
 query({actor,asOf=this.day,person,commitment,topic,eventId,maxEpisodes=8,maxBytes=16000}={}){
  if(!id(actor)||!int(asOf,0,this.day)||person!==undefined&&!id(person)||commitment!==undefined&&!id(commitment)||topic!==undefined&&!CLAIM_KINDS.includes(topic)||eventId!==undefined&&!id(eventId)||!int(maxEpisodes,1,64)||!int(maxBytes,256,262144))return fail('Invalid query.');
  const entries=this.#known.get(actor)??new Map(),visible=new Map();
  for(const [k,g] of entries)if(g.knownAt<=asOf){const e=this.#visible(actor,k,asOf);if(e)visible.set(k,e)}
  // Never group by hidden causal root. Exact people/commitment and visible
  // causal chains have priority; no semantic guesses or ungrounded summaries.
  const candidate=[];
  for(const e of visible.values()){
   if(!e.claim||eventId!==undefined&&e.id!==eventId)continue;const c=e.claim,people=C[c.kind].people(c);
   if(person!==undefined&&!people.includes(person)&&e.speaker!==person)continue;
   if(commitment!==undefined&&(c.kind!=='commitment'||c.commitment!==commitment))continue;
   if(topic!==undefined&&c.kind!==topic)continue;
   const priority=(eventId?100:0)+(person?40:0)+(commitment?60:0)+(topic?20:0)+(c.kind==='commitment'?24:0)+(e.form==='fact'?8:0)+(e.form==='report'&&e.truth.status==='unverified-report'?4:0);
   // Recency in known time, but old commitments remain high relevance.
   const score=priority+Math.max(0,20-Math.floor((asOf-e.knownAt)/30));
   candidate.push({e,score});
  }
  candidate.sort((a,b)=>b.score-a.score||b.e.knownAt-a.e.knownAt||a.e.id.localeCompare(b.e.id));
  const chosen=[],used=new Set();
  const output={ok:true,actor,asOf,episodes:chosen,truncated:false};
  let considered=0;
  for(const {e} of candidate){
   if(used.has(e.id))continue;considered++;
   if(chosen.length>=maxEpisodes){output.truncated=true;break;}
   const group=new Map([[e.id,e]]);
   if(e.claim.kind==='commitment'){
    const related=[...visible.values()].filter(v=>v.claim?.kind==='commitment'&&v.claim.commitment===e.claim.commitment);
    for(const v of related.filter(v=>v.form==='fact'))group.set(v.id,v);
    for(const v of related.filter(v=>v.form==='report').sort((a,b)=>b.knownAt-a.knownAt).slice(0,3))group.set(v.id,v);
   }
   for(const v of [...group.values()])if(v.form==='report'&&v.truth.evidence&&visible.has(v.truth.evidence))group.set(v.truth.evidence,visible.get(v.truth.evidence));
   // Bounded visible causal expansion, no hidden parent identifiers.
   let frontier=[...group.values()];for(let depth=0;depth<3;depth++){const next=[];for(const v of frontier)for(const p of v.parents){const parent=visible.get(p);if(parent&&!group.has(p)){group.set(p,parent);next.push(parent)}}frontier=next}
   // Keep the verification observation alongside its fact, if known.
   for(const v of [...group.values()])if(v.form==='fact'&&v.proof.receipt!==v.id&&visible.has(v.proof.receipt))group.set(v.proof.receipt,visible.get(v.proof.receipt));
   const events=[...group.values()].sort((a,b)=>a.day-b.day||a.id.localeCompare(b.id));
   const episode={kind:e.claim.kind==='commitment'?'commitment-history':'causal-episode',events,visibleChainTruncated:events.some(v=>v.parents.some(p=>visible.has(p)&&!group.has(p)))};
   if(e.claim.kind==='commitment'){
    const facts=events.filter(v=>v.form==='fact'&&v.claim?.kind==='commitment'&&v.claim.commitment===e.claim.commitment);
    episode.commitment=e.claim.commitment;episode.knownStatus=facts.at(-1)?.claim.status??null;
   }
   // Whole-episode budget, not truncating an assertion or evidence chain.
   chosen.push(episode);if(bytes(output)>maxBytes-16){chosen.pop();output.truncated=true;continue;}
   for(const v of events)used.add(v.id);
  }
  return output;
 }
}
export function renderNarrative(view){
 if(view?.ok!==true)return 'Memória indisponível.';
 const lines=[];
 for(const episode of view.episodes){if(episode.commitment)lines.push(`Compromisso ${episode.commitment}: estado comprovado conhecido ${episode.knownStatus??'não verificado'}.`);
  for(const e of episode.events){if(e.form==='fact')lines.push(`[${e.id}] Fato conhecido no dia ${e.knownAt}: ${JSON.stringify(e.claim)}`);
   else if(e.form==='report')lines.push(`[${e.id}] Relato de ${e.speaker} no dia ${e.day}; ${e.truth.status}; ${JSON.stringify(e.claim)}`);
   else lines.push(`[${e.id}] Observação recebida no dia ${e.day} (${e.mode}) de ${e.factRef}.`);
   if(e.parents.length)lines.push(`${e.form==='observation'?'Referência verificada':'Causas conhecidas'}: ${e.parents.join(', ')}.`);
  }
 }
 return lines.join('\n');
}
