/** Language conveniences only. No simulation writes or world-state access. */
export const fold=s=>String(s).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim();
export const stripIntent=s=>s.trim().replace(/^(?:(?:eu\s+)?(?:quero|pretendo|vou(?!\s+(?:para|at[eé])(?:\s|$))|gostaria de|desejo|tento))\s+/iu,'');
const numerals=new Map(Object.entries({'um':1,'uma':1,'dois':2,'duas':2,'tres':3,'quatro':4,'cinco':5,'seis':6,'sete':7,'oito':8,'nove':9,'dez':10,'onze':11,'doze':12,'treze':13,'quatorze':14,'catorze':14,'quinze':15,'dezesseis':16,'dezessete':17,'dezoito':18,'dezenove':19,'vinte':20,'trinta':30}));
/** Only explicit numeric quantities and known unit conversions, never guess 'alguns'. */
export function numeric(term){
  const t=fold(term);
  const n=/^[1-9][0-9]*$/.test(t)?Number(t):numerals.get(t);
  return Number.isSafeInteger(n)&&n>0?n:null;
}
export function duration(term){
 const t=fold(term),m=t.match(/^(.+?) (dia|dias|semana|semanas)$/);
 if(!m)return null;
 const n=numeric(m[1]);if(n===null)return null;
 const value=n*(m[2].startsWith('semana')?7:1);
 return Number.isSafeInteger(value)?value:null;
}
/** Resolve only role IDs from the authored genesis contract, and only if
 * they are actually listed in this character's household projection.
 * For later kinship that has no gender/role metadata, ask for the actual name.
 * Never guess gender from a name, list order, or similar-looking identifier. */
export function kinReference(query,view){
 const t=fold(query), role=['meu pai','pai','papai'].includes(t)?'father':['minha mae','mae','mamae'].includes(t)?'mother':null;
 if(!role)return {kind:'ordinary'};
 const actor=view?.world?.actor, members=view?.society?.household?.members;
 if(!actor||!Array.isArray(members)||typeof actor.id!=='string')return {kind:'unavailable'};
 const id=actor.id+'-'+role;
 const matching=members.filter(m=>m?.id===id&&typeof m.name==='string');
 return matching.length===1?{kind:'known',id}:{kind:'unavailable'};
}
/** Split only explicit sequential connectors; direct JSON and letter bodies
 * are indivisible and keep the original punctuation. Up to 4 typed steps. */
export function sequenceParts(text){
 if(typeof text!=='string'||!text.trim()||text.length>4000)return null;
 const input=stripIntent(text);
 if(/^[:{]/u.test(input)||/^(?:enviar|envio) (?:mensagem|carta) /iu.test(input))return null;
 const parts=input.split(/\s*;\s*|\s+e\s+depois\s+|\s*,?\s*em\s+seguida\s+/iu);
 if(parts.length===1||parts.some(x=>!x.trim()))return null;
 return parts.map(x=>x.trim());
}
const refFields=new Set(['case','witness','target','mentor','to','student','sponsor','institution','application','seat','offer','workshop','branch','charter','gate','contract','method','research','deposit','heir','estate','memory','household','gestation','former','child','caretaker','worker','job','compact','region','authorization','petition','mandate','resident','ballot','officer','incident','order','credential','audience','endorsement']);
const identityFields=new Set(['case','witness','id',...refFields,'leader','teacher','examiner','site','toSite','fromSite','route','name','clan']);
const idLike=s=>typeof s==='string'&&/^[\w.:-]{1,128}$/u.test(s);
/** All referenced IDs must already appear in the actor's projected data.
 * We do not read hidden world tables, and we do not treat arbitrary user/NPC
 * prose as an ID source. Future not-yet-created IDs require a fresh plan. */
export function visibleIdentifiers(view){
 const ids=new Set();
 const walk=(value,depth=0)=>{
  if(!value||typeof value!=='object'||depth>18)return;
  if(Array.isArray(value)){for(const item of value)walk(item,depth+1);return}
  for(const [k,v] of Object.entries(value)){
   if(identityFields.has(k)&&idLike(v)&&k!=='name')ids.add(v);
   if(k==='contacts'&&v&&typeof v==='object')for(const id of Object.keys(v))if(idLike(id))ids.add(id);
   if(v&&typeof v==='object'&&!['text','topic','goal','reason','description','notice'].includes(k))walk(v,depth+1);
  }
 };
 walk(view);return ids;
}
export function referencesVisible(action,view){
 if(['rivalry-series-round','withdraw-rivalry-series'].includes(action.kind)&&!(view.rivalrySeries??[]).some(m=>m.id===action.offer&&[m.from,m.to].includes(view.world?.actor?.id)&&['offered','active'].includes(m.status)))return false;
 if(action.kind==='civic-answer-endorsement'&&!(view.civic?.merit?.endorsements??[]).some(e=>e.id===action.endorsement&&e.resident===view.world?.actor?.id&&e.status==='offered'))return false;
 if(action.kind==='civic-request-endorsement'&&!(view.civic?.services??[]).some(r=>r.site===action.site))return false;
 if(action.kind==='clan-mission-close'&&!(view.clanMission?.records??[]).some(m=>m.id===action.mission&&m.status==='open'))return false;
 if(action.kind==='clan-answer-successor'&&!(view.clanSuccession??[]).some(c=>(c.nominations??[]).some(n=>n.id===action.offer&&n.candidate===view.world?.actor?.id&&n.status==='offered')))return false;
 if(action.kind==='clan-testify-death'&&!(view.clanSuccession??[]).some(c=>c.clan===action.clan&&(c.vacancies??[]).some(v=>v.leader===action.leader&&v.knownAt===null)))return false;
 const ids=visibleIdentifiers(view);
 return Object.entries(action).every(([k,v])=>!(refFields.has(k)||['civic-petition','civic-request-endorsement','regional-budget','regional-return-budget','clan-request-license'].includes(action.kind)&&k==='site'||action.kind==='geo-impose-closure'&&k==='route'||action.kind==='clan-testify-death'&&['clan','leader'].includes(k)||action.kind==='clan-mission-provision'&&k==='destination'||action.kind==='clan-mission-close'&&k==='mission')||(typeof v==='string'&&ids.has(v)));
}
export function isDeprecatedAction(x){return ['send','join-sect','recruit','learn-method'].includes(x?.kind)||x?.kind==='study'&&Object.hasOwn(x,'mentor')}
export function isLineageAction(x){return ['continue-lineage','retire-lineage'].includes(x?.kind)}
export function isPlanSafeStep(x){return x?.kind!=='routine'&&!isDeprecatedAction(x)&&!isLineageAction(x)&&!['enroll-cast','release-cast','offer-rivalry-series','rivalry-series-round','withdraw-rivalry-series'].includes(x?.kind)}
