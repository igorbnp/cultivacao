/** Regional investigation: physical independent evidence, actual people and
 * local resource custody. The answer is never supplied by narrative/model. */
import {createHash} from 'node:crypto';
import {canAddResource,addResource} from './integral-wide-ledger.mjs';
import {siteFor,hubSiteId} from './integral-locality.mjs';
import {emit} from './integral-world.mjs';
import {admissionOccupiedPeople} from './integral-admissions.mjs';
import {isControlledActor} from './integral-controller-slots.mjs';
export const MYSTERY_KINDS=Object.freeze(['survey-ruins','inspect-trace','interview-witness','test-hypothesis','recover-relic']);
const hypotheses=Object.freeze({xianxia:['meridian-store','pilgrim-refuge','spirit-observatory'],xuanhuan:['astral-relay','mineral-store','resonance-laboratory']});
const labels=Object.freeze({'meridian-store':'depósito de meridianos','pilgrim-refuge':'refúgio de peregrinos','spirit-observatory':'observatório espiritual','astral-relay':'estação astral','mineral-store':'depósito mineral','resonance-laboratory':'laboratório ressonante'});
const int=(v,a=0,b=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=a&&v<=b,rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),own=(x,k)=>!!x&&Object.hasOwn(x,k),key=x=>JSON.stringify(x),clone=structuredClone;
const id=x=>typeof x==='string'&&/^[\w.:-]{1,128}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const exact=(x,keys)=>rec(x)&&Object.keys(x).length===keys.length&&keys.every(k=>own(x,k));
const fail=reason=>({ok:false,reason}),ok=(type,data)=>({ok:true,result:{type,...data}});
const digest=(s,k)=>createHash('sha256').update(key([s.seed,s.genreProfile?.id??'xianxia',k])).digest();
const book=s=>s.mystery;
export const mysteryEnabled=s=>book(s)?.version===1;
export const MYSTERY_DESCRIPTOR=Object.freeze({version:1,marker:w=>w.mystery?{adoptedAt:w.mystery.adoptedAt,adoptedRevision:w.mystery.adoptedRevision}:null});
export function initMystery(s,revision=0){s.mystery??={version:1,adoptedAt:s.day,adoptedRevision:revision,cases:{},surveys:{},knowledge:{},runs:{}};return s;}
export function validMysteryAction(x){if(!rec(x)||!MYSTERY_KINDS.includes(x.kind))return false;switch(x.kind){
 case 'survey-ruins':return exact(x,['kind']);
 case 'inspect-trace':case 'recover-relic':return exact(x,['kind','case'])&&id(x.case);
 case 'interview-witness':return exact(x,['kind','case','witness'])&&id(x.case)&&id(x.witness);
 case 'test-hypothesis':return exact(x,['kind','case','hypothesis'])&&id(x.case)&&Object.hasOwn(labels,x.hypothesis);
}return false;}
const roadIndex=new WeakMap();
function localRoads(s,region){if(!roadIndex.has(s)){const byRegion=new Map();for(const r of Object.values(s.routes))if(r.kind==='road')for(const [from,to]of [[r.from,r.to],[r.to,r.from]]){const v=byRegion.get(from)??[];v.push({route:r.id,region:to,site:hubSiteId(to),days:r.days});byRegion.set(from,v);}roadIndex.set(s,byRegion);}return clone(roadIndex.get(s).get(region)??[]);}
function definition(s,origin){
 const reg=s.locality.sites[origin]?.region;if(!reg||origin!==hubSiteId(reg))return null;
 const h=digest(s,origin),genre=s.genreProfile?.id??'xianxia';if(h[0]%4!==0)return null;
 // Only static local road topology, never remote stock, live closure or NPC location.
 const edges=localRoads(s,reg);
 edges.sort((a,b)=>Buffer.compare(digest(s,origin+a.route),digest(s,origin+b.route)));if(edges.length<2)return null;
 const options=hypotheses[genre],truth=options[h[1]%3],red=options.filter(x=>x!==truth),pair=(x,y)=>[x,y].sort(),order=h[2]%2;
 return {id:'ruin-'+reg,origin,region:reg,genre,truth,leads:edges.slice(0,2),originCompatible:pair(truth,red[order]),traceCompatible:pair(truth,red[1-order]),cacheCapacity:{materials:2+h[3]%3,essence:1+h[4]%2}};
}
function known(s,aid,cid){return book(s)?.knowledge[aid]?.[cid]??null;}
function person(s,aid){const a=s.actors[aid];return a?.alive&&!a.travel&&siteFor(s,a)&&s.day-a.bornAt>=12*365?a:null;}
function clue(c,site,source,day,witness=null){
 const origin=site===c.origin,idx=c.leads.findIndex(l=>l.site===site);if(!origin&&idx<0)return null;
 const text=c.genre==='xianxia'?(origin?'Orientação das pedras e sulcos de fluxo interrompido.':idx===0?'Sedimentos e desgaste no marco de jade da estrada.':'Encaixes e marcas de passagem no pavilhão de pedra.'):(origin?'Fragmentos da estrutura e alinhamento de contatos ressonantes.':idx===0?'Liga mineral e padrão de acoplamento no marco da estrada.':'Vestígios de fixação e inscrição de frequência no pavilhão.');
 return {site,source,day,witness,description:text,compatible:clone(origin?c.originCompatible:c.traceCompatible)};
}
function directTrace(k,c){return k.clues.some(o=>o.source==='direct'&&o.site!==c.origin);}
const clueScope=source=>source==='witness'?'Relato de observação conjunta: não demonstra certeza histórica.':'Observação física direta.';
const hypothesisScope=status=>status==='inconclusive'?'A evidência direta independente ainda é insuficiente; nenhuma resposta secreta foi revelada.':status==='contradicted'?'A hipótese contradiz vestígios examinados. Reavalie sua interpretação.':'A interseção dos vestígios físicos sustenta esta hipótese; a custódia requer retorno ao local.';
const candidates=k=>Object.keys(labels).filter(h=>k.clues.every(c=>c.compatible.includes(h)));
function witnessReady(s,a,n,day=s.day+1){return n?.alive&&!n.travel&&!isControlledActor(s,n.id)&&n.id!==a.id&&n.site===a.site&&s.day-n.bornAt>=12*365&&int(n.skills?.study,1)&&n.energy>=5&&!n.traits.hostile&&!n.traits.foodMissed&&!n.traits.waterMissed&&(s.society.relations[n.id+':'+a.id]??0)>=-5&&own(s.society.contacts[a.id],n.id)&&s.society.sectDutyMentorDay?.[n.id]!==day&&s.society.apprenticeshipMentorDay?.[n.id]!==day&&!admissionOccupiedPeople(s,day).has(n.id)&&!Object.values(s.society.contracts??{}).some(c=>c.status==='active'&&c.worker===n.id)&&!Object.values(s.enterprise?.contracts??{}).some(c=>c.status==='active'&&c.worker===n.id);}
export function prepareMystery(s,aid,x,observedDay=s.day+1){
 const a=person(s,aid),z=book(s);if(!z||!validMysteryAction(x)||!a)return fail('Investigação exige personagem presente e habilitação das regras de mistério.');
 const site=siteFor(s,a),c=x.case&&z.cases[x.case],k=c&&known(s,aid,c.id);let duration,energy,materials=0;
 if(x.kind==='survey-ruins'){if(site.id!==hubSiteId(site.region)||own(z.surveys,key([aid,site.id])))return fail('Levantamento requer centro regional ainda não investigado.');duration=3;energy=4;}
 else {
  if(!c||!k)return fail('Siga uma pista conhecida por seu próprio levantamento.');
  const lead=c.leads.some(l=>l.site===a.site);
  switch(x.kind){
   case 'inspect-trace':if(!lead||k.clues.some(o=>o.site===a.site&&o.source==='direct'))return fail('Rastro direto requer visita a um dos locais documentados, ainda não examinado.');duration=2;energy=3;break;
   case 'interview-witness':if(!lead||!witnessReady(s,a,s.actors[x.witness],observedDay)||k.clues.some(o=>o.site===a.site&&o.witness===x.witness))return fail('Testemunho requer pessoa conhecida, disposta e presente ao rastro; não há relato remoto.');duration=1;energy=1;break;
   case 'test-hypothesis':if(!hypotheses[c.genre].includes(x.hypothesis)||k.verifiedAt!==null||k.attempts.some(o=>o.hypothesis===x.hypothesis&&o.evidenceCount===k.clues.length))return fail('Hipótese conhecida do gênero; tentativa repetida sem nova evidência ou já verificada.');duration=2;energy=3;materials=1;break;
   case 'recover-relic':if(a.site!==c.origin||k.verifiedAt===null||c.claim||!Object.values(c.cache.remaining).some(n=>n>0))return fail('Recuperação exige conclusão verificada, presença na origem e custódia física ainda disponível.');duration=3;energy=5;break;
  }
 }
 if(a.energy<energy||a.inventory.materials<materials||!int(a.skills.study,1)||!canAddResource(s,'consumed','materials',materials))return fail('Energia, competência de estudo ou material de análise insuficiente.');
 return {ok:true,duration,site:a.site,energy,costs:{materials},...(x.kind==='interview-witness'?{witness:x.witness}:{}),scope:'Observações podem ser inconclusivas; hipóteses não são fatos. O tempo e as necessidades são reais.'};
}
function addCase(s,def,aid,requestId){const site=s.locality.sites[def.origin],initial={};for(const [r,n]of Object.entries(def.cacheCapacity)){initial[r]=Math.min(site.stock[r],n);site.stock[r]-=initial[r];}
 const c={...def,createdAt:s.day,createdBy:aid,createdRequest:requestId,cache:{initial,remaining:clone(initial)},claim:null};book(s).cases[c.id]=c;return c;}
function finish(s,t,result){const z=book(s),a=s.actors[t.actor];z.runs[key(t.requestId)]={requestId:t.requestId,actor:t.actor,action:clone(t.action),startDay:t.startDay,endDay:s.day,site:t.prepared.site,result:clone(result.result)};
 emit(s,result.result.type,{actorId:a.id,region:a.region,site:a.site,case:result.result.case??null,public:false,audience:[a.id]});return result;}
export function completeMystery(s,t){
 const z=book(s),a=person(s,t.actor),x=t.action;if(!z||!a||a.site!==t.prepared.site||s.day!==t.startDay+t.duration||typeof t.requestId!=='string'||own(z.runs,key(t.requestId)))return fail('Investigação não permaneceu física e válida até o término.');
 const p=prepareMystery(s,t.actor,x,s.day);if(!p.ok||p.duration!==t.duration)return fail(p.reason??'Condições mudaram.');
 a.energy-=p.energy;const paid=p.costs.materials;if(paid){a.inventory.materials-=paid;addResource(s,'consumed','materials',paid);}
 const site=a.site;
 if(x.kind==='survey-ruins'){
  const def=definition(s,site),survey={actor:a.id,site,day:s.day,requestId:t.requestId,found:!!def,case:def?.id??null};z.surveys[key([a.id,site])]=survey;
  if(!def)return finish(s,t,ok('ruin-survey-empty',{site,days:t.duration,found:false}));
  const c=z.cases[def.id]??addCase(s,def,a.id,t.requestId),first=clue(c,site,'direct',s.day);
  (z.knowledge[a.id]??={})[c.id]={foundAt:s.day,clues:[first],attempts:[],verifiedAt:null};
  return finish(s,t,ok('ruin-discovered',{case:c.id,site,days:t.duration,clue:first,leads:clone(c.leads),hypotheses:hypotheses[c.genre].map(id=>({id,label:labels[id]}))}));
 }
 const c=z.cases[x.case],k=known(s,a.id,c.id);
 if(x.kind==='inspect-trace'||x.kind==='interview-witness'){
  const source=x.kind==='inspect-trace'?'direct':'witness';if(source==='witness')s.actors[x.witness].energy--;
  const evidence=clue(c,site,source,s.day,x.witness??null);k.clues.push(evidence);
  return finish(s,t,ok(source==='direct'?'ruin-trace-inspected':'ruin-witness-report',{case:c.id,clue:evidence,candidates:candidates(k),scope:clueScope(source)}));
 }
 if(x.kind==='test-hypothesis'){
  const sufficient=directTrace(k,c),status=!sufficient?'inconclusive':x.hypothesis===c.truth&&candidates(k).length===1?'verified':'contradicted';
  if(status==='verified')k.verifiedAt=s.day;
  const attempt={hypothesis:x.hypothesis,evidenceCount:k.clues.length,day:s.day,status,requestId:t.requestId};k.attempts.push(attempt);
  return finish(s,t,ok('ruin-hypothesis-tested',{case:c.id,...clone(attempt),materials:paid,scope:hypothesisScope(status)}));
 }
 const goods=clone(c.cache.remaining);for(const [r,n]of Object.entries(goods)){if(!int(a.inventory[r]+n))throw Error('Custódia não comporta relíquia');a.inventory[r]+=n;c.cache.remaining[r]=0;}
 c.claim={actor:a.id,day:s.day,requestId:t.requestId,goods};
 return finish(s,t,ok('ruin-relic-recovered',{case:c.id,site,goods,day:s.day}));
}
export function mysteryCustody(s){const sum={food:0,water:0,coin:0,materials:0,essence:0};for(const c of Object.values(book(s)?.cases??{}))for(const [r,n]of Object.entries(c.cache.remaining))sum[r]+=n;return sum;}
export function projectMystery(s,aid){
 const a=s.actors[aid],z=book(s);if(!a||!z)return {cases:[],surveys:[],scope:'Levantamento regional local; não há informação antecipada.'};
 const cases=Object.entries(z.knowledge[aid]??{}).map(([cid,k])=>{const c=z.cases[cid],present=a.alive&&!a.travel&&a.site===c.origin;return {id:cid,origin:c.origin,leads:clone(c.leads),hypotheses:hypotheses[c.genre].map(id=>({id,label:labels[id]})),clues:clone(k.clues),attempts:clone(k.attempts),verified:k.verifiedAt!==null,candidates:candidates(k),...(k.verifiedAt!==null?{conclusion:c.truth}:{}),...(present&&k.verifiedAt!==null?{cacheAvailable:!c.claim&&Object.values(c.cache.remaining).some(n=>n>0)}:{}),...(c.claim?.actor===aid?{ownRecovery:clone(c.claim)}:{})};});
 return {cases,surveys:Object.values(z.surveys).filter(v=>v.actor===aid).map(v=>clone(v)),scope:'Pistas próprias por presença física; relatos atribuídos não são fatos confirmados.'};
}
export function validateMystery(s){
 try{const z=book(s);if(!z)return true;if(!exact(z,['version','adoptedAt','adoptedRevision','cases','surveys','knowledge','runs'])||z.version!==1||!int(z.adoptedAt,0,s.day)||!int(z.adoptedRevision)||!['cases','surveys','knowledge','runs'].every(k=>rec(z[k])))return false;
 for(const [cid,c]of Object.entries(z.cases)){const def=definition(s,c.origin);if(!def||!exact(c,[...Object.keys(def),'createdAt','createdBy','createdRequest','cache','claim'])||cid!==def.id||Object.entries(def).some(([k,v])=>key(c[k])!==key(v))||!int(c.createdAt,z.adoptedAt,s.day)||!s.actors[c.createdBy]||!exact(c.cache,['initial','remaining'])||!exact(c.cache.initial,['materials','essence'])||!exact(c.cache.remaining,['materials','essence']))return false;
  const src=z.runs[key(c.createdRequest)];if(!src||src.actor!==c.createdBy||src.endDay!==c.createdAt||src.result?.case!==cid||src.result.type!=='ruin-discovered')return false;
  for(const r of ['materials','essence'])if(!int(c.cache.initial[r],0,def.cacheCapacity[r])||c.cache.remaining[r]!== (c.claim?0:c.cache.initial[r]))return false;
  if(c.claim){const r=z.runs[key(c.claim.requestId)];if(!exact(c.claim,['actor','day','requestId','goods'])||!s.actors[c.claim.actor]||!int(known(s,c.claim.actor,cid)?.verifiedAt,c.createdAt,c.claim.day)||r?.site!==c.origin||!int(c.claim.day,c.createdAt,s.day)||key(c.claim.goods)!==key(c.cache.initial)||r?.actor!==c.claim.actor||r.endDay!==c.claim.day||r.result?.case!==cid||r.result.type!=='ruin-relic-recovered'||key(r.result.goods)!==key(c.claim.goods))return false;}
 }
 for(const [k,v]of Object.entries(z.surveys)){if(!exact(v,['actor','site','day','requestId','found','case'])||k!==key([v.actor,v.site])||!s.actors[v.actor]||!int(v.day,z.adoptedAt,s.day)||!s.locality.sites[v.site]||v.found!==!!definition(s,v.site)||v.case!==(definition(s,v.site)?.id??null)||z.runs[key(v.requestId)]?.actor!==v.actor||v.found&&!known(s,v.actor,v.case))return false;}
 const clueSources=new Map();for(const r of Object.values(z.runs))if(r.result?.clue){const k=key([r.actor,r.result.case,r.result.clue]);if(clueSources.has(k))return false;clueSources.set(k,r);}
 for(const [aid,cases]of Object.entries(z.knowledge)){if(!s.actors[aid]||!rec(cases))return false;for(const [cid,k]of Object.entries(cases)){const c=z.cases[cid];if(!c||!exact(k,['foundAt','clues','attempts','verifiedAt'])||!Array.isArray(k.clues)||!k.clues.length||!Array.isArray(k.attempts)||k.foundAt!==z.surveys[key([aid,c.origin])]?.day||k.clues[0]?.site!==c.origin||k.clues[0]?.source!=='direct'||k.clues[0]?.day!==k.foundAt)return false;
  const seen=new Set();let previousDay=k.foundAt;for(const o of k.clues){const identity=key([o.site,o.source,o.witness]);if(seen.has(identity)||!['direct','witness'].includes(o.source)||!int(o.day,previousDay,s.day)||o.source==='direct'&&o.witness!==null||o.source==='witness'&&!s.actors[o.witness]||key(o)!==key(clue(c,o.site,o.source,o.day,o.witness)))return false;seen.add(identity);previousDay=o.day;
   const src=clueSources.get(key([aid,cid,o]));if(!src||src.site!==o.site||src.endDay!==o.day||src.action.kind!==(o.site===c.origin?'survey-ruins':o.source==='direct'?'inspect-trace':'interview-witness')||o.source==='witness'&&src.action.witness!==o.witness)return false;
  }
  const attemptsSeen=new Set();let lastAttemptDay=k.foundAt,verified=false;for(const v of k.attempts){const r=z.runs[key(v.requestId)],history={clues:k.clues.slice(0,v.evidenceCount)};const attemptKey=key([v.hypothesis,v.evidenceCount]);if(!exact(v,['hypothesis','evidenceCount','day','status','requestId'])||verified||attemptsSeen.has(attemptKey)||!int(v.day,lastAttemptDay,s.day)||!int(v.evidenceCount,1,k.clues.length)||v.evidenceCount!==k.clues.filter(o=>o.day<=v.day).length||!int(v.day,k.foundAt,s.day)||history.clues.some(o=>o.day>v.day)||r?.actor!==aid||r.endDay!==v.day||r.result.materials!==1||r.result.case!==cid||r.action.hypothesis!==v.hypothesis||r.result.status!==v.status||r.result.evidenceCount!==v.evidenceCount||v.status!==(!directTrace(history,c)?'inconclusive':v.hypothesis===c.truth&&candidates(history).length===1?'verified':'contradicted'))return false;attemptsSeen.add(attemptKey);lastAttemptDay=v.day;if(v.status==='verified')verified=true;}
  if(k.verifiedAt!==(k.attempts.find(v=>v.status==='verified')?.day??null))return false;
 }}
 for(const [id,r]of Object.entries(z.runs)){
  if(!exact(r,['requestId','actor','action','startDay','endDay','site','result'])||id!==key(r.requestId)||!s.actors[r.actor]||!validMysteryAction(r.action)||!int(r.startDay,z.adoptedAt,s.day)||!int(r.endDay,r.startDay+1,s.day)||!s.locality.sites[r.site]||!rec(r.result))return false;
  const x=r.action,o=r.result,cid=x.case??o.case,k=cid&&known(s,r.actor,cid),c=cid&&z.cases[cid],elapsed=r.endDay-r.startDay;
  if(x.kind==='survey-ruins'){
   const v=z.surveys[key([r.actor,r.site])];if(elapsed!==3||!v||v.requestId!==r.requestId||v.day!==r.endDay||o.site!==r.site||o.days!==3)return false;
   if(v.found){if(!exact(o,['type','case','site','days','clue','leads','hypotheses'])||o.type!=='ruin-discovered'||o.case!==v.case||!k||key(o.clue)!==key(k.clues[0])||key(o.leads)!==key(c.leads)||key(o.hypotheses)!==key(hypotheses[c.genre].map(id=>({id,label:labels[id]}))))return false;}
   else if(key(o)!==key({type:'ruin-survey-empty',site:r.site,days:3,found:false}))return false;
  }else{
   if(!k||o.case!==x.case)return false;
   if(x.kind==='inspect-trace'||x.kind==='interview-witness'){
    const witness=x.kind==='interview-witness',index=k.clues.findIndex(v=>key(v)===key(o.clue));if(!exact(o,['type','case','clue','candidates','scope'])||o.scope!==clueScope(o.clue.source)||index<1||elapsed!==(witness?1:2)||o.type!==(witness?'ruin-witness-report':'ruin-trace-inspected')||o.clue.site!==r.site||o.clue.day!==r.endDay||o.clue.source!==(witness?'witness':'direct')||o.clue.witness!==(witness?x.witness:null)||key(o.candidates)!==key(candidates({clues:k.clues.slice(0,index+1)})))return false;
   }else if(x.kind==='test-hypothesis'){
    const a=k.attempts.find(v=>v.requestId===r.requestId);if(!exact(o,['type','case','hypothesis','evidenceCount','day','status','requestId','materials','scope'])||o.scope!==hypothesisScope(o.status)||elapsed!==2||!a||o.type!=='ruin-hypothesis-tested'||!hypotheses[c.genre].includes(x.hypothesis)||Object.entries(a).some(([k,v])=>o[k]!==v)||o.materials!==1)return false;
   }else if(x.kind==='recover-relic'){
    if(!exact(o,['type','case','site','goods','day'])||elapsed!==3||r.site!==c.origin||c.claim?.requestId!==r.requestId||o.type!=='ruin-relic-recovered'||o.day!==r.endDay||o.site!==r.site||key(o.goods)!==key(c.claim.goods))return false;
   }
  }
 }
 return true;}catch{return false;}
}
export function validateMysteryJournal(st,provenance,hasMystery){
 try{
 const z=book(st.world);if(!z)return !st.journal.some(hasMystery);
 if(!provenance||z.adoptedRevision>st.revision||z.adoptedRevision>0&&z.adoptedRevision===st.revision)return false;
 if(provenance.legacyOnly)return st.journal.length===0&&Object.keys(z.runs).length===0;
 const {sources,outcomes}=provenance;
 for(const r of st.journal.filter(r=>MYSTERY_KINDS.includes(r.action.kind))){
  if(!hasMystery(r))return false;const expected={'survey-ruins':3,'inspect-trace':2,'interview-witness':1,'test-hypothesis':2,'recover-relic':3}[r.action.kind],q=r.receipt.queued,o=outcomes.get(r.requestId);
  if(q.duration!==expected||q.startDay<z.adoptedAt||o&&o.endDay>q.startDay&&(o.endDay===r.receipt.day)!==r.receipt.completedOwn.some(o=>o.requestId===r.requestId))return false;
 }
 for(const r of Object.values(z.runs)){
  const src=sources.get(r.requestId),o=outcomes.get(r.requestId);if(!src||!hasMystery(src)||src.actor!==r.actor||key(src.action)!==key(r.action)||src.receipt.queued.startDay!==r.startDay||!o||!o.ok||o.endDay!==r.endDay||key(o.result)!==key(r.result))return false;
 }
 for(const o of outcomes.values())if(MYSTERY_KINDS.includes(o.kind)&&o.ok&&!own(z.runs,key(o.requestId)))return false;
 return true;}catch{return false;}
}
