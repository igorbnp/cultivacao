import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {createHash} from 'node:crypto';import {spawnSync} from 'node:child_process';
import {Session,proposeIntent} from '../session.mjs';
import {createWorld,totals,populationTotal} from './integral-world.mjs';
import {initSociety} from './integral-society.mjs';
import {siteFor} from './integral-locality.mjs';
import {createCampaign} from './integral-engine.mjs';
import {allSlotIds,activeSlotIds,isControlledActor,wasControlledActor} from './integral-controller-slots.mjs';
import {openStore} from '../store.mjs';
const clone=structuredClone,sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const slots=['p','q','cast-000001','cast-000002'];
function fixture(count=14,ruleset='dynasty-livelihood-v1',cast=true){
 const w=createWorld({seed:20270121,genre:'xianxia'});initSociety(w);
 const p=w.actors.p,site=siteFor(w,p),parent=w.actors['p-father'];
 for(let i=0;i<count;i++){
  const id='guest-'+(i+1),a={...clone(parent),id,name:'Morador '+(i+1),inventory:{food:0,water:0,coin:0,materials:0,essence:0},traits:{...clone(parent.traits),family:[],identifiedFromCohort:true,countedPopulation:true,cohort:'adult',profession:'artisan'},faction:null,travel:null};
  delete a.mentor;a.bornAt=-365*25;a.rank=1;a.energy=100;a.hp=100;a.region=p.region;a.site=p.site;a.traits.homeSite=p.site;a.traits.home=p.region;
  for(const [k,n]of Object.entries({food:50,water:50,coin:20,materials:5})){assert.ok(site.stock[k]>=n);site.stock[k]-=n;a.inventory[k]+=n;}
  w.actors[id]=a;
  for(const other of ['p',...Array.from({length:i},(_,j)=>'guest-'+(j+1))]){
   w.society.contacts[other]??={};w.society.contacts[id]??={};w.society.contacts[other][id]={name:a.name,region:a.region,site:a.site,seenAt:0};w.society.contacts[id][other]={name:w.actors[other].name,region:a.region,site:a.site,seenAt:0};w.society.relations[other+':'+id]=w.society.relations[id+':'+other]=15;
  }
 }
 w.society.metrics.named=Object.keys(w.actors).length;
 for(const id of ['p','q']){const a=w.actors[id],l=siteFor(w,a);for(const [k,n]of Object.entries({food:50,water:50})){l.stock[k]-=n;a.inventory[k]+=n;}}
 return createCampaign({world:w,prologueYears:0,ruleset,cast});
}
function go(g,slot,x,id){const c=g.controller(slot),rev=g.summary().revision,pre=c.preview(x);assert.ok(pre.ok,JSON.stringify({slot,x,pre}));const r=c.submit(x,rev,id);assert.ok(r.ok,JSON.stringify({slot,x,r}));return {r,rev};}
function rest(g,slot,days,id){return go(g,slot,{kind:'rest',days},id);}
const enroll=(g,target,id)=>go(g,'p',{kind:'enroll-cast',target},id);
function ledger(before,after){const a=totals(before),b=totals(after);for(const k of Object.keys(a))assert.equal(b[k]-a[k],after.metrics.created[k]-before.metrics.created[k]-(after.metrics.consumed[k]-before.metrics.consumed[k])-(after.metrics.lost[k]-before.metrics.lost[k]),k);assert.equal(populationTotal(after)-populationTotal(before),after.metrics.births-before.metrics.births-(after.metrics.deaths-before.metrics.deaths));}
function rehash(s){const {journal,initialHash,stateHash,...b}=s;s.stateHash=sha(b);let prev=initialHash;for(const r of journal){r.previousHash=prev;if(r===journal.at(-1))r.stateHash=s.stateHash;const {recordHash,...body}=r;r.recordHash=sha(body);prev=r.recordHash;}return s;}
test('four actual viewpoints authorize independent commitments; exact staggered clock, identity, consent and history',()=>{
 const g=fixture(3),origin=g.save(),p=g.controller('p');
 assert.equal(p.preview({kind:'enroll-cast',target:'q'}).ok,false);assert.equal(p.preview({kind:'enroll-cast',target:'nonexistent'}).ok,false);
 const first=enroll(g,'guest-1','enroll-1'),second=enroll(g,'guest-2','enroll-2');assert.equal(g.summary().day,0);assert.equal(g.castSummary().length,4);assert.deepEqual(g.save().world.actors,origin.world.actors);assert.deepEqual(totals(g.save().world),totals(origin.world));assert.equal(populationTotal(g.save().world),populationTotal(origin.world));
 assert.equal(p.preview({kind:'enroll-cast',target:'guest-1'}).ok,false);assert.equal(g.controller('q').preview({kind:'enroll-cast',target:'guest-3'}).ok,false);
 assert.equal(p.submit({kind:'enroll-cast',target:'guest-1'},first.rev,'enroll-1').replayed,true);
 const c=g.controller(slots[2]),d=g.controller(slots[3]);assert.equal(c.view().world.actor.id,'guest-1');assert.equal(d.view().world.actor.id,'guest-2');assert.equal(c.view().dynasty,undefined);
 assert.deepEqual(g.actorHistory('p').decisions,[]);assert.deepEqual(g.actorHistory(slots[2]).decisions,[]);
 rest(g,'p',7,'p7');rest(g,'q',3,'q3');rest(g,slots[2],1,'c1');assert.equal(g.summary().day,0);rest(g,slots[3],2,'d2');assert.equal(g.summary().day,1);assert.equal(c.view().pending,null);assert.equal(d.view().pending.dueDay,2);assert.equal(p.view().pending.dueDay,7);assert.equal(g.controller('q').view().pending.dueDay,3);
 const checkpoint=g.saveJSON(),again=createCampaign({saveJSON:checkpoint});
 for(const t of [g,again]){rest(t,slots[2],2,'c2');assert.equal(t.summary().day,2);rest(t,slots[3],1,'d1');assert.equal(t.summary().day,3);const q=t.controller('q');assert.equal(q.view().pending,null);assert.equal(t.controller('p').view().pending.dueDay,7);}
 assert.equal(g.saveJSON(),again.saveJSON());
 assert.equal(g.actorHistory(slots[2]).decisions.length,2);assert.ok(g.actorHistory(slots[2]).outcomes.every(o=>o.actor==='guest-1'));assert.ok(!JSON.stringify(g.actorHistory('q')).includes('c1'));assert.ok(!JSON.stringify(p.view()).includes('c1'));
 assert.equal(g.controller('q').submit({kind:'rest',days:1},3,'c1').ok,false);
 // Release is explicit; it does not transfer clan/property or delete actor.
 const rel=go(g,slots[2],{kind:'release-cast'},'release-one');assert.equal(rel.r.receipt.queued.duration,0);assert.equal(g.castSummary().find(s=>s.slot===slots[2]).status,'released');assert.equal(isControlledActor(g.save().world,'guest-1'),false);assert.equal(wasControlledActor(g.save().world,'guest-1'),true);assert.throws(()=>c.view(),/Released/);assert.throws(()=>g.actorHistory(slots[2]),/Released/);
 assert.equal(c.submit({kind:'release-cast'},rel.rev,'release-one').replayed,true);assert.equal(c.submit({kind:'rest',days:1},g.summary().revision,'released-action').ok,false);
 const re=go(g,slots[3],{kind:'enroll-cast',target:'guest-1'},'reactivate-one');assert.equal(re.r.receipt.completedOwn[0].result.slot,slots[2]);assert.equal(c.view().world.actor.id,'guest-1');assert.equal(g.actorHistory(slots[2]).decisions.length,2);
 ledger(origin.world,g.save().world);assert.equal(createCampaign({saveJSON:g.saveJSON()}).saveJSON(),g.saveJSON());
 const saved=g.save();for(const mutate of [s=>s.world.cast.slots[slots[2]].actor='guest-2',s=>s.world.cast.slots[slots[2]].history[0].authorActor='q',s=>s.world.cast.slots[slots[2]].history[0].revision++,s=>s.journal.at(-1).receipt.completedOwn[0].result.slot='cast-000002',s=>s.world.cast.slots[slots[2]].status='released',s=>s.pending['cast-999999']=null]){const broken=clone(saved);mutate(broken);assert.throws(()=>createCampaign({save:rehash(broken)}));}
});
test('behavior adoption requires quiescence, old p/q save preserved; actual legacy progress then cast feature map',()=>{
 const g=fixture(1,'integrated',false);const old=g.saveJSON();const next=createCampaign({saveJSON:old,cast:true,ruleset:'integrated'});assert.equal(next.saveJSON(),old);assert.equal(g.controller('p').preview({kind:'enroll-cast',target:'guest-1'}).ok,false);rest(g,'p',2,'old-pending');
 const pending=g.saveJSON(),blocked=createCampaign({saveJSON:pending,cast:true,ruleset:'integrated'});assert.equal(blocked.controller('q').preview({kind:'rest',days:2}).ok,false);assert.equal(blocked.saveJSON(),pending);
 rest(g,'q',2,'old-complete');const before=g.save(),adopted=createCampaign({saveJSON:g.saveJSON(),cast:true,ruleset:'integrated'});assert.equal(adopted.saveJSON(),g.saveJSON());enroll(adopted,'guest-1','new-viewpoint');const after=adopted.save();assert.deepEqual(after.journal.slice(0,before.revision),before.journal);assert.deepEqual(after.journal.at(-1).rulesetFeatures,{dynasty:1,cast:1});assert.equal(after.world.cast.adoptedRevision,before.revision);assert.equal(createCampaign({saveJSON:adopted.saveJSON()}).saveJSON(),adopted.saveJSON());
});
test('16 active characters author real staggered tasks; no accidental seventeenth slot',()=>{
 const g=fixture(15),start=g.save().world,t0=performance.now();for(let i=1;i<=14;i++)enroll(g,'guest-'+i,'cast-'+i);
 assert.equal(g.castSummary().length,16);assert.equal(g.controller('p').preview({kind:'enroll-cast',target:'guest-15'}).ok,false);assert.equal(g.summary().day,0);const selected=activeSlotIds(g.save().world);for(const [i,s]of selected.entries()){rest(g,s,i===selected.length-1?1:4,'task-'+i);if(i!==selected.length-1)assert.equal(g.summary().day,0);}
 assert.equal(g.summary().day,1);assert.equal(g.castSummary().filter(v=>v.pending).length,15);rest(g,selected.at(-1),3,'follow-last');assert.equal(g.summary().day,4);assert.equal(g.castSummary().filter(v=>v.pending).length,0);
 for(const s of selected)assert.ok(g.actorHistory(s).outcomes.every(o=>o.actor===g.controller(s).view().world.actor.id));
 ledger(start,g.save().world);assert.equal(createCampaign({saveJSON:g.saveJSON()}).saveJSON(),g.saveJSON());
 console.log('CAST16',JSON.stringify({active:selected.length,revision:g.summary().revision,day:g.summary().day,elapsedMs:Math.round(performance.now()-t0),rss:process.memoryUsage().rss,bytes:Buffer.byteLength(g.saveJSON())}));
});
test('durable SQLite reopen and two handles use dynamic slots, stale CAS denies, release view unavailable',async()=>{
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'cast-sqlite-')),from=path.join(d,'source.json'),file=path.join(d,'save.sqlite');
 const g=fixture(1);fs.writeFileSync(from,g.saveJSON(),{mode:0o600});let a,b;
 try{a=await openStore({path:file,importFrom:from,createOnly:true});const en=a.submit('p',{kind:'enroll-cast',target:'guest-1'},0,'enroll-store');assert.ok(en.ok,en.reason);assert.equal(a.castSummary().length,3);b=await openStore({path:file,resumeOnly:true});assert.equal(b.view(slots[2]).world.actor.id,'guest-1');const r=b.submit(slots[2],{kind:'rest',days:2},1,'guest-rest');assert.ok(r.ok,r.reason);assert.equal(a.submit('p',{kind:'rest',days:1},1,'stale-p').ok,false);
 assert.ok(a.submit('p',{kind:'rest',days:2},2,'p-rest').ok);assert.ok(b.submit('q',{kind:'rest',days:2},3,'q-rest').ok);assert.equal(a.view(slots[2]).day,2);assert.ok(a.actorHistory(slots[2]).outcomes.some(o=>o.requestId==='guest-rest'));
 const rev=a.view(slots[2]).revision,release=a.submit(slots[2],{kind:'release-cast'},rev,'released-db');assert.ok(release.ok,release.reason);assert.throws(()=>b.view(slots[2]),/Released/);assert.equal(b.submit(slots[2],{kind:'release-cast'},rev,'released-db').replayed,true);
 }finally{a?.close();b?.close();fs.rmSync(d,{recursive:true,force:true});}
});
test('four slots contend for one daily employer ration; one actual wage, second honest partial, no cloned resources',()=>{
 const base=fixture(2).save().world,p=base.actors.p,site=siteFor(base,p);
 for(const [k,n]of Object.entries({food:1,water:1,coin:3})){p.inventory[k]+=site.stock[k]-n;site.stock[k]=n;}
 const g=createCampaign({world:base,prologueYears:0,cast:true,ruleset:'dynasty-livelihood-v1'}),before=g.save().world;
 enroll(g,'guest-1','enroll-worker1');enroll(g,'guest-2','enroll-worker2');
 const work={kind:'work',profession:'artisan',days:1};
 assert.ok(g.controller(slots[2]).preview(work).ok);assert.ok(g.controller(slots[3]).preview(work).ok);
 go(g,slots[2],work,'worker-one');go(g,slots[3],work,'worker-two');rest(g,'p',1,'p-work');rest(g,'q',1,'q-work');
 assert.equal(g.summary().day,1);const a=g.controller(slots[2]).view().recentOutcomes.at(-1).result,b=g.controller(slots[3]).view().recentOutcomes.at(-1).result;
 assert.equal(a.type,'worked');assert.equal(a.days,1);assert.equal(a.wage,3);assert.equal(b.type,'work-partial');assert.equal(b.days,0);assert.equal(b.wage,0);ledger(before,g.save().world);
});
test('actual CLI elenco: dedicated confirmations, queue and independent observation, durable resume and wrong mode guard',async()=>{
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'cast-cli-')),from=path.join(d,'source.json'),file=path.join(d,'save.sqlite'),g=fixture(2);
 fs.writeFileSync(from,g.saveJSON(),{mode:0o600});const exe=new URL('../play.mjs',import.meta.url).pathname;
 const run=(args,input)=>spawnSync(process.execPath,[exe,...args],{encoding:'utf8',input,timeout:120000,maxBuffer:4*1024*1024});
 let store;
 try{
 const first=run(['--new','--cast','--modo','elenco','--save',file,'--import-from',from],':controlar Morador 1\nSIM\nADICIONAR AO ELENCO\n:elenco\n:observar cast-000001\n:ficha\ndescansar por 4 dias\nSIM\n:ator q\ndescansar por 3 dias\nSIM\n:ator cast-000001\ndescansar por 1 dia\nSIM\n:elenco\n:sair\n');
 assert.equal(first.status,0,first.stderr);assert.match(first.stdout,/ADICIONAR AO ELENCO/);assert.match(first.stdout,/Confirmação explícita necessária/);assert.match(first.stdout,/OBSERVAÇÃO ADMINISTRATIVA/);assert.match(first.stdout,/OBSERVAÇÃO ADMINISTRATIVA[\s\S]*?"id": "p"/);assert.match(first.stdout,/compromisso rest até dia 4/);assert.match(first.stdout,/cast-000001.*Morador 1/);
 store=await openStore({path:file,resumeOnly:true});try{assert.equal(store.view('p').day,1);assert.equal(store.view('p').pending.dueDay,4);assert.equal(store.view('q').pending.dueDay,3);assert.equal(store.view(slots[2]).pending,null);}finally{store.close();store=null;}
 const bytes=fs.readFileSync(file),bad=run(['--resume','--modo','solo','--save',file],':sair\n');assert.notEqual(bad.status,0);assert.match(bad.stderr,/Retome explicitamente com --modo elenco/);assert.deepEqual(fs.readFileSync(file),bytes);
 const resume=run(['--resume','--modo','elenco','--actor','cast-000001','--save',file],':liberar\nSIM\nLIBERAR DO ELENCO\n:elenco\n:observar cast-000001\n:sair\n');assert.equal(resume.status,0,resume.stderr);assert.match(resume.stdout,/LIBERAR DO ELENCO/);assert.match(resume.stdout,/Confirmação explícita necessária/);assert.match(resume.stdout,/cast-000001.*liberado/);assert.match(resume.stdout,/Released cast viewpoint/);
 store=await openStore({path:file,resumeOnly:true});assert.equal(store.view('p').day,3);assert.equal(store.view('p').pending.dueDay,4);assert.equal(store.castSummary().find(x=>x.slot===slots[2]).status,'released');assert.equal(store.lastCommitted(slots[2]).action.kind,'release-cast');
 }finally{store?.close();fs.rmSync(d,{recursive:true,force:true});}
});
test('actual Session meta confirmation cannot be supplied by model/SIM, exact release lost ACK recovered',async()=>{
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'cast-ack-')),from=path.join(d,'source.json'),file=path.join(d,'save.sqlite'),g=fixture(1);fs.writeFileSync(from,g.saveJSON(),{mode:0o600});let store;
 try{
 store=await openStore({path:file,importFrom:from,createOnly:true});assert.ok(store.submit('p',{kind:'enroll-cast',target:'guest-1'},0,'guest-enroll').ok);
 const rejected=await proposeIntent('Mudar a composição do elenco de modo abstrato',store.view('p'),{generate:async()=>({mode:'action',action:{kind:'enroll-cast',target:'guest-1'},fields:[]})});assert.equal(rejected.mode,'clarify');
 let calls=0;const bridge={view:(...a)=>store.view(...a),preview:(...a)=>store.preview(...a),castSummary:()=>store.castSummary(),submit:(...a)=>{const r=store.submit(...a);calls++;if(calls===1){assert.ok(r.ok);throw Error('lost after commit');}return r;}};
 const s=new Session(bridge,{mode:'elenco',actor:slots[2],idFactory:()=> 'release-ack'});const p=await s.propose('liberar ponto de vista');assert.equal(p.confirmation,'LIBERAR DO ELENCO');await assert.rejects(s.confirm('SIM'),/Confirmação/);assert.equal(calls,0);
 await assert.rejects(s.confirm('LIBERAR DO ELENCO'),/lost after commit/);assert.throws(()=>store.view(slots[2]),/Released/);const r=await s.confirm('LIBERAR DO ELENCO');assert.equal(r.status,'recuperado');assert.equal(s.actor,'p');assert.equal(calls,2);assert.equal(store.view('p').revision,2);
 }finally{store?.close();fs.rmSync(d,{recursive:true,force:true});}
});

test('selected guest pending survives representation-only wide adoption, exact receipts and old records',()=>{
 const g=fixture(1);enroll(g,'guest-1','wide-guest-enroll');const guest=slots[2];rest(g,guest,2,'wide-guest-pending');rest(g,'p',2,'wide-p-pending');
 const before=g.save(),raw=g.saveJSON();assert.ok(before.pending[guest]);assert.deepEqual(before.journal.at(-1).rulesetFeatures,{dynasty:1,livelihood:1,cast:1});
 const wide=createCampaign({saveJSON:raw,wideLedger:true});assert.equal(wide.saveJSON(),raw);assert.ok(wide.controller('q').preview({kind:'rest',days:2}).ok);assert.equal(wide.saveJSON(),raw);
 rest(wide,'q',2,'wide-q-trigger');const after=wide.save();assert.equal(wide.summary().day,2);assert.equal(after.pending[guest],null);assert.deepEqual(after.journal.slice(0,before.revision),before.journal);assert.deepEqual(after.journal.at(-1).rulesetFeatures,{dynasty:1,livelihood:1,wideLedger:1,cast:1});assert.equal(after.world.wideLedger.adoptedRevision,before.revision);
 const h=wide.actorHistory(guest);assert.equal(h.actor,'guest-1');assert.equal(h.outcomes.at(-1).requestId,'wide-guest-pending');assert.ok(!JSON.stringify(wide.actorHistory('q')).includes('wide-guest-pending'));const final=wide.saveJSON(),reopened=createCampaign({saveJSON:final});assert.equal(reopened.saveJSON(),final);assert.equal(reopened.controller(guest).submit({kind:'rest',days:2},1,'wide-guest-pending').replayed,true);
 for(const k of Object.keys(totals(before.world)))assert.equal(BigInt(totals(after.world)[k])-BigInt(totals(before.world)[k]),BigInt(after.world.metrics.created[k])-BigInt(before.world.metrics.created[k])-BigInt(after.world.metrics.consumed[k])+BigInt(before.world.metrics.consumed[k])-BigInt(after.world.metrics.lost[k])+BigInt(before.world.metrics.lost[k]));
});
