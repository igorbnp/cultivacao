import test from 'node:test';import assert from 'node:assert/strict';
import {NarrativeStore,renderNarrative,validClaim} from './narrative.mjs';
const fact=(id,day,claim,witnesses=[],parents=[],links=[])=>({form:'fact',id,day,parents,claim:{...claim,at:day},witnesses,links});
const report=(id,day,claim,speaker,recipients,parents=[],links=[])=>({form:'report',id,day,parents,claim,speaker,recipients,links});
const obs=(id,day,factRef,observer,mode='witnessed',source=null,causalParents=[],receiptId='receipt-'+id)=>({form:'observation',id,day,parents:[factRef],factRef,observer,mode,source,receiptId,causalParents});
const add=(s,e)=>{const r=s.append(e);assert.ok(r.ok,r.error);return r};
const meeting={kind:'meeting',people:['p','mentor'],site:'village'};
const commitment=status=>({kind:'commitment',commitment:'teach-1',from:'mentor',to:'p',status,dueDay:5});
function scenario(){
 const s=new NarrativeStore();
 add(s,fact('meet',1,meeting,['p','mentor']));
 add(s,fact('offer',2,commitment('offered'),['p','mentor'],['meet'],[{actor:'p',parent:'meet'},{actor:'mentor',parent:'meet'}]));
 add(s,fact('accepted',3,commitment('accepted'),['p','mentor'],['offer'],[{actor:'p',parent:'offer'},{actor:'mentor',parent:'offer'}]));
 // Private fact: q knows neither the breach nor any causal link.
 add(s,fact('breach',5,commitment('breached'),['p','mentor'],['accepted'],[{actor:'p',parent:'accepted'},{actor:'mentor',parent:'accepted'}]));
 add(s,report('rumor',6,{...commitment('completed'),at:5},'merchant',['q'],['breach']));
 // Even though the engine knows the source, the report recipients don't.
 add(s,obs('delivery',8,'breach','q','delivered','p'));
 return s;
}
const flatten=v=>v.episodes.flatMap(x=>x.events),all=(v,id)=>flatten(v).find(x=>x.id===id);
test('typed causal event memory recalls actual person, promise, breach and verified causes',()=>{
 const s=scenario(),v=s.query({actor:'p',person:'mentor',commitment:'teach-1'});
 assert.ok(v.ok);assert.equal(v.episodes[0].knownStatus,'breached');
 assert.deepEqual(all(v,'breach').parents,['accepted']);assert.deepEqual(all(v,'accepted').parents,['offer']);assert.ok(all(v,'meet'));
 assert.match(renderNarrative(v),/Compromisso teach-1: estado comprovado conhecido breached/);
 assert.ok(!JSON.stringify(v).includes('rumor'));assert.equal(s.query({actor:'p',person:'stranger'}).episodes.length,0);
});
test('rumor remains unverified until explicit delivery; temporal projection never leaks hidden truth/cause',()=>{
 const s=scenario(),before=s.query({actor:'q',commitment:'teach-1',asOf:6});
 assert.equal(before.episodes[0].knownStatus,null);assert.equal(all(before,'rumor').truth.status,'unverified-report');
 assert.equal(all(before,'rumor').parents.length,0);assert.ok(!JSON.stringify(before).includes('breach'));assert.ok(!JSON.stringify(before).includes('merchant-private'));
 const after=s.query({actor:'q',commitment:'teach-1',asOf:8});
 assert.equal(after.episodes[0].knownStatus,'breached');assert.equal(all(after,'rumor').truth.status,'contradicted-report');
 assert.equal(all(after,'rumor').truth.evidence,'breach');assert.equal(all(after,'breach').knownAt,8);assert.deepEqual(all(after,'breach').parents,[]);assert.ok(all(after,'delivery'));
 assert.equal(all(after,'accepted'),undefined);assert.match(renderNarrative(after),/Relato de merchant/);
 assert.deepEqual(s.query({actor:'q',commitment:'teach-1',asOf:6}),before);
});
test('private causal edge requires its own timed proof even if both facts already known',()=>{
 const s=new NarrativeStore();
 add(s,fact('a',1,{kind:'decision',decision:'d1',owner:'mentor',choice:'teach'},['p','q']));
 add(s,fact('b',2,{kind:'decision',decision:'d2',owner:'mentor',choice:'cancel'},['p','q'],['a'],[{actor:'p',parent:'a'}]));
 assert.deepEqual(all(s.query({actor:'q',person:'mentor'}),'b').parents,[]);
 add(s,obs('edge',3,'b','q','delivered','p',['a']));
 assert.deepEqual(all(s.query({actor:'q',person:'mentor',asOf:2}),'b').parents,[]);
 assert.deepEqual(all(s.query({actor:'q',person:'mentor',asOf:3}),'b').parents,['a']);
});
test('verification requires exact temporal proposition, not later facts; verified evidence accompanies claim',()=>{
 const s=new NarrativeStore(),resource={kind:'resource-source',resource:'essence',source:'spring',site:'hill',available:true};
 add(s,fact('old',1,resource,['merchant']));
 add(s,report('claim',2,{...resource,at:1},'merchant',['p']));
 add(s,fact('new',3,{...resource,available:false},['p']));
 assert.equal(all(s.query({actor:'p',topic:'resource-source'}),'claim').truth.status,'unverified-report');
 add(s,obs('old-delivery',4,'old','p','delivered','merchant'));
 const v=s.query({actor:'p',topic:'resource-source'});
 assert.equal(all(v,'claim').truth.status,'verified-report');assert.ok(all(v,'old'));assert.ok(all(v,'old-delivery'));
});
test('negative controls reject malformed/duplicate events, hidden source delivery and fake commitment transitions atomically',()=>{
 const s=scenario(),before=s.digest(),size=s.size;
 for(const e of [
  fact('breach',9,{kind:'life-status',person:'p',alive:true}),
  fact('unknown-parent',9,{kind:'life-status',person:'p',alive:true},[],['notpresent']),
  fact('bad-claim',9,{kind:'dialogue',text:'invented'}),
  fact('bad-transition',9,commitment('completed'),['p'],['breach']),
  fact('bad-date',1,{kind:'life-status',person:'p',alive:true}),
  obs('lie-delivery',9,'accepted','q','delivered','merchant'),
  obs('dup-receipt',9,'breach','q','delivered','p',[],'receipt-delivery'),
  obs('unknown-fact',9,'rumor','p','witnessed'),
  obs('unproven-parent',9,'breach','q','delivered','p',['accepted']),
  report('bad-recipient',9,{...commitment('breached'),at:5},'q',['q']),
 ]){assert.equal(s.append(e).ok,false);assert.equal(s.digest(),before);assert.equal(s.size,size);}
 assert.equal(validClaim({kind:'relationship-score',from:'p',to:'q',score:NaN,at:9}),false);
 assert.equal(s.query({actor:'p',asOf:99}).ok,false);assert.equal(s.query({actor:'p',maxBytes:12}).ok,false);
});
test('duplicate authoritative snapshot, sparse witnesses and projection mutation never alter authority',()=>{
 const s=new NarrativeStore(),e=fact('f',1,{kind:'person-location',person:'p',site:'home'},['p']);add(s,e);
 const before=s.digest();assert.equal(s.append({...e,id:'duplicate'}).ok,false);assert.equal(s.append({...e,id:'conflict',claim:{...e.claim,site:'remote'}}).ok,false);
 const holes=Array(1);assert.equal(s.append(fact('sparse',2,{kind:'person-location',person:'p',site:'home'},holes)).ok,false);
 const q=s.query({actor:'p'});q.episodes[0].events[0].claim.site='fake';e.claim.site='also-fake';const events=s.exportEvents();events[0].claim.site='third-fake';
 assert.equal(s.digest(),before);assert.equal(all(s.query({actor:'p'}),'f').claim.site,'home');
});
test('deterministic replay and whole-episode context byte budget; no fake facts/dialogue in renderer',()=>{
 const s=scenario(),clone=NarrativeStore.replay(s.exportEvents());assert.equal(clone.digest(),s.digest());assert.deepEqual(clone.query({actor:'q'}),s.query({actor:'q'}));
 const maxBytes=256,v=s.query({actor:'p',commitment:'teach-1',maxBytes});assert.ok(Buffer.byteLength(JSON.stringify(v),'utf8')<=maxBytes);assert.equal(v.truncated,true);assert.equal(v.episodes.length,0);
 const larger=s.query({actor:'p',maxBytes:2000,maxEpisodes:2});assert.ok(Buffer.byteLength(JSON.stringify(larger),'utf8')<=2000);assert.ok(larger.episodes.length<=2);
 assert.ok(!renderNarrative(s.query({actor:'q',asOf:6})).includes('breach'));assert.throws(()=>NarrativeStore.replay([...s.exportEvents(),{form:'fact'}]));
});
test('event IDs and observation receipt IDs are distinct namespaces',()=>{
 const s=new NarrativeStore();
 add(s,fact('receipt:r1',1,{kind:'person-location',person:'p',site:'home'},['p']));
 add(s,obs('observe',2,'receipt:r1','q','delivered','p',[],'r1'));
 assert.equal(all(s.query({actor:'q'}),'receipt:r1').claim.site,'home');
 assert.equal(s.append(obs('again',3,'receipt:r1','q','delivered','p',[],'r1')).ok,false);
});
test('exact causal recall returns only known event and explicitly known links; hidden/absent indistinguishable',()=>{
 const s=scenario(),p=s.query({actor:'p',eventId:'breach'});assert.ok(all(p,'accepted'));assert.equal(all(p,'breach').parents[0],'accepted');
 const hidden=s.query({actor:'q',eventId:'breach',asOf:6}),missing=s.query({actor:'q',eventId:'never-existed',asOf:6});assert.deepEqual(hidden,missing);
 const q=s.query({actor:'q',eventId:'breach',asOf:8});assert.ok(all(q,'breach'));assert.equal(all(q,'accepted'),undefined);
});
