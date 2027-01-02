import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {createHash} from 'node:crypto';
import {createCampaign} from './integral-engine.mjs';import {createWorld,totals,populationTotal,validateWorld} from './integral-world.mjs';import {siteFor,reconcileLocality} from './integral-locality.mjs';
import {LEDGER_RESOURCES,RESOURCE_BUCKETS,COUNTER_KEYS,MAX_LEDGER_DIGITS,adoptWideLedger,validateWorldLedger,ledgerInteger,resourceLedgerDelta,populationLedgerDelta,addResource,addCounter,canAddResource} from './integral-wide-ledger.mjs';
const sha=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const near=Number.MAX_SAFE_INTEGER-1,rest={kind:'rest',days:1},long={kind:'live',days:30};
const runnable=process.platform!=='win32'&&Number(process.versions.node.split('.')[0])>=24;
const {openStore}=runnable?await import('../store.mjs'):{};const {DatabaseSync}=runnable?await import('node:sqlite'):{};
function fill(w,dst,k,excluded){let need=dst.capacity[k]-dst.stock[k];for(const src of Object.values(w.regions)){if(src===dst||src===excluded||need<=0)continue;const n=Math.min(need,src.stock[k]);src.stock[k]-=n;dst.stock[k]+=n;need-=n;}assert.equal(need,0);}
function boundaryWorld(){
 const w=createWorld({seed:20270103,genre:'xianxia'});w.day=359;
 for(const a of [w.actors.p,w.actors.q])for(const k of ['food','water']){siteFor(w,a).stock[k]-=100;a.inventory[k]+=100;}
 // Synthetic stress origin: real physical custody in two migration phases +
 // shipment. The cumulative offsets deliberately model a near-limit ledger,
 // not a claimed 2.4k-year played campaign. No external save is changed.
 const route=Object.values(w.routes).find(r=>r.kind==='road'&&r.open),src=w.regions[route.from],dst=w.regions[route.to],n=10;
 for(const k of ['food','water'])fill(w,dst,k,src);
 src.cohorts.adult-=n;src.population-=n;
 const stock={food:50,water:50,coin:0,materials:0,essence:0};for(const k of ['food','water'])src.stock[k]-=stock[k];
 w.migrationTransit['migration-1']={id:'migration-1',phase:'travel',requested:n,from:src.id,to:dst.id,routeId:route.id,cohorts:{child:0,adult:n,elder:0},stock,departedAt:360-route.days,arrivesAt:360};
 const relief={food:n*route.days,water:n*route.days,coin:0,materials:0,essence:0};for(const k of ['food','water'])dst.stock[k]-=relief[k]; // actual host supplies in relief convoy
 // Refill from existing stock so migration arrival's surplus cannot teleport.
 for(const k of ['food','water'])fill(w,dst,k,src);
 w.migrationTransit['migration-2']={id:'migration-2',phase:'relief',requested:n,from:src.id,to:dst.id,routeId:route.id,cohorts:{child:0,adult:0,elder:0},stock:relief,departedAt:360-route.days,arrivesAt:360};
 w.nextMigration=2;
 // Real shipment in transit, arriving after monthly consumption opens room.
 src.stock.food-=20;w.shipments['cargo-1']={id:'cargo-1',resource:'food',amount:20,from:src.id,to:dst.id,routeId:route.id,departedAt:361-route.days,arrivesAt:361};w.nextShipment=1;
 for(const b of RESOURCE_BUCKETS)for(const k of LEDGER_RESOURCES)w.metrics[b][k]=near;
 for(const k of COUNTER_KEYS)w.metrics[k]=near;
 reconcileLocality(w);assert.ok(validateWorld(w));return w;
}
function act(g,actor,action,id){const c=g.controller(actor);assert.ok(c.preview(action).ok,JSON.stringify(c.preview(action)));const r=c.submit(action,g.summary().revision,id);assert.ok(r.ok,r.reason);return r;}
function conservation(before,after){const a=totals(before),b=totals(after);for(const k of LEDGER_RESOURCES)assert.equal(BigInt(b[k])-BigInt(a[k]),resourceLedgerDelta(before.metrics,after.metrics,k),k);assert.equal(BigInt(populationTotal(after))-BigInt(populationTotal(before)),populationLedgerDelta(before.metrics,after.metrics),'population');}
function comparable(w){w=structuredClone(w);delete w.wideLedger;for(const group of RESOURCE_BUCKETS)for(const k of LEDGER_RESOURCES)w.metrics[group][k]=String(w.metrics[group][k]);for(const k of COUNTER_KEYS)w.metrics[k]=String(w.metrics[k]);for(const e of w.events)if(e.kind==='annual-demography'){e.births=String(e.births);e.deaths=String(e.deaths);}return w;}
function rawDB(file){const db=new DatabaseSync(file,{readOnly:true});try{return db.prepare('SELECT revision,digest,state FROM campaign').get();}finally{db.close();}}

// The first actor's old command is durably accepted before the second would
// advance time. Overflow must not silently round or strand that commitment.
test('actual scheduler crosses MAX_SAFE with explicit wide migration of existing pending task, all five ledgers conserved',()=>{
 const original=boundaryWorld(),old=createCampaign({world:original,prologueYears:0,ruleset:'integrated'}),before=old.save(),p=act(old,'p',long,'legacy-pending');const pending=old.save(),pendingRaw=old.saveJSON();
 assert.equal(pending.pending.p.dueDay,389);assert.equal(pending.journal[0].actionSchema,7);const fail=old.controller('q').submit(long,1,'cross-boundary');assert.equal(fail.ok,false);assert.match(fail.reason,/cumulative ledger arithmetic/);assert.equal(old.saveJSON(),pendingRaw);
 const migrated=createCampaign({saveJSON:pendingRaw,ruleset:'integrated',wideLedger:true});assert.equal(migrated.saveJSON(),pendingRaw);assert.ok(migrated.controller('q').preview(long).ok);assert.equal(migrated.saveJSON(),pendingRaw);
 const r=act(migrated,'q',long,'cross-boundary'),after=migrated.save();assert.equal(after.world.day,389);assert.equal(after.revision,2);assert.deepEqual(after.journal[0],pending.journal[0]);assert.equal(after.journal[1].actionSchema,13);assert.deepEqual(after.journal[1].rulesetFeatures,{wideLedger:1});assert.deepEqual(after.world.wideLedger,{version:1,adoptedAt:359,adoptedRevision:1});assert.equal(after.pending.p,null);assert.equal(after.pending.q,null);assert.ok(after.outcomes.p.some(o=>o.requestId==='legacy-pending'));assert.ok(after.outcomes.q.some(o=>o.requestId==='cross-boundary'));
 conservation(before.world,after.world);assert.ok(validateWorld(after.world));
 for(const k of ['food','water','materials','essence'])assert.ok(ledgerInteger(after.world.metrics.created[k])>BigInt(Number.MAX_SAFE_INTEGER),k);
 for(const k of ['food','water'])assert.ok(ledgerInteger(after.world.metrics.consumed[k])>BigInt(Number.MAX_SAFE_INTEGER),k);
 assert.ok(ledgerInteger(after.world.metrics.lost.food)>BigInt(Number.MAX_SAFE_INTEGER));assert.ok(ledgerInteger(after.world.metrics.lost.water)>BigInt(Number.MAX_SAFE_INTEGER));
 for(const k of ['births','deaths','migrations','migrantArrivals','regionalMonths'])assert.ok(ledgerInteger(after.world.metrics[k])>BigInt(Number.MAX_SAFE_INTEGER),k);
 assert.equal(after.world.metrics.created.coin,String(near));assert.equal(resourceLedgerDelta(before.world.metrics,after.world.metrics,'coin'),0n);
 const annual=after.world.events.findLast(e=>e.kind==='annual-demography');assert.equal(typeof annual.births,'string');assert.equal(typeof annual.deaths,'string');assert.ok(ledgerInteger(annual.births)>BigInt(Number.MAX_SAFE_INTEGER));
 const raw=migrated.saveJSON(),reload=createCampaign({saveJSON:raw});assert.equal(reload.saveJSON(),raw);assert.equal(reload.summary().ledgerEncoding,'wide-v1');assert.deepEqual(reload.controller('q').submit(long,1,'cross-boundary').receipt,r.receipt);assert.equal(reload.saveJSON(),raw);
 const fresh=createCampaign({world:original,prologueYears:0,ruleset:'integrated',wideLedger:true});act(fresh,'p',long,'legacy-pending');act(fresh,'q',long,'cross-boundary');assert.deepEqual(comparable(fresh.save().world),comparable(after.world));
});

test('legacy numeric exact replay matches frozen performance baseline; below-boundary wide physical state identical',()=>{
 const options={seed:20270103,prologueYears:1,ruleset:'integrated',genre:'xianxia'},a=createCampaign(options),b=createCampaign({...options,wideLedger:true});
 for(let i=0;i<4;i++){const actor=i%2?'q':'p',id='wide-baseline-'+i;const x=act(a,actor,rest,id),y=act(b,actor,rest,id);assert.deepEqual(y.receipt,x.receipt);}
 assert.equal(sha(a.saveJSON()),'6720d84bb198440ebdc62ac42900ad710a62e81b41d1cb9dc0d69cab7bde88f6');assert.ok(a.save().journal.every(r=>r.actionSchema===7));assert.ok(b.save().journal.every(r=>r.actionSchema===13&&r.rulesetFeatures.wideLedger===1));assert.deepEqual(comparable(a.save().world),comparable(b.save().world));
 const raw=a.saveJSON(),m=createCampaign({saveJSON:raw,wideLedger:true});assert.equal(m.saveJSON(),raw);assert.ok(!m.controller('p').preview({kind:'nonexistent'}).ok);assert.equal(m.saveJSON(),raw);act(m,'p',rest,'new-wide');assert.deepEqual(m.save().journal.slice(0,a.save().journal.length),a.save().journal);
});

test('strict wide canonical values, all writer paths and bounds; no Number coercion or fake overflow reset',()=>{
 const s=boundaryWorld();adoptWideLedger(s,0);assert.ok(validateWorldLedger(s));for(const group of RESOURCE_BUCKETS)for(const k of LEDGER_RESOURCES){assert.ok(canAddResource(s,group,k,3));assert.equal(addResource(s,group,k,3),String(BigInt(near)+3n));}for(const k of COUNTER_KEYS)assert.equal(addCounter(s,k,3),String(BigInt(near)+3n));
 for(const x of ['01','-1','1e3','+1',' 1','1 ','1\n','1\r','1\u2028','1\u2029','',null,123,'9'.repeat(MAX_LEDGER_DIGITS+1)]){const bad=structuredClone(s);bad.metrics.created.food=x;assert.equal(validateWorldLedger(bad),false);assert.equal(validateWorld(bad),false);}
 for(const x of [null,{version:2,adoptedAt:359,adoptedRevision:0},{version:1,adoptedAt:360,adoptedRevision:0},{version:1,adoptedAt:359,adoptedRevision:-1},{version:1,adoptedAt:359,adoptedRevision:0,extra:true}]){const bad=structuredClone(s);bad.wideLedger=x;assert.equal(validateWorldLedger(bad),false);}
 const huge=structuredClone(s);huge.metrics.created.food='9'.repeat(MAX_LEDGER_DIGITS);assert.ok(validateWorldLedger(huge));assert.equal(canAddResource(huge,'created','food',1),false);assert.throws(()=>addResource(huge,'created','food',1),/digit bound/);assert.equal(huge.metrics.created.food,'9'.repeat(MAX_LEDGER_DIGITS));
 for(const x of [-1,1.5,Infinity,Number.MAX_SAFE_INTEGER+1,'1',1n]){assert.equal(canAddResource(s,'created','food',x),false);assert.throws(()=>addResource(s,'created','food',x),/delta/);}assert.throws(()=>addResource(s,'unknown','food',1),/path/);assert.throws(()=>addCounter(s,'unknown'),/counter/);
});

test('wide schema marker and record boundary validated even after coordinated rehash',()=>{
 const g=createCampaign({seed:12,prologueYears:0,ruleset:'integrated',wideLedger:true});act(g,'p',rest,'first-wide');const raw=g.save();
 function rehash(st){const {journal,initialHash,stateHash,...body}=st;st.stateHash=sha(body);const r=st.journal.at(-1);r.stateHash=st.stateHash;delete r.recordHash;r.recordHash=sha(r);return st;}
 for(const mutate of [s=>s.world.metrics.created.food='01',s=>s.world.metrics.births=0,s=>delete s.world.metrics.consumed.water,s=>s.world.wideLedger.adoptedRevision=2,s=>s.world.wideLedger.adoptedRevision=1,s=>s.journal[0].actionSchema=7,s=>delete s.world.wideLedger,s=>s.world.creative={version:1,adoptedAt:0},s=>s.journal[0].rulesetFeatures={wideLedger:1,mystery:1},s=>s.journal[0].rulesetFeatures={wideLedger:2}]){const st=structuredClone(raw);mutate(st);assert.throws(()=>createCampaign({save:rehash(st)}),/Invalid save|Invalid journal|boundary/);}
});

test('actual SQLite overflow rollback, opt-in resume with queued old task, canonical wide save and idempotency',{skip:runnable?false:'Requires POSIX + Node24'},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cult-wide-')),src=path.join(dir,'legacy.json'),file=path.join(dir,'campaign.sqlite');let store;
 try{const g=createCampaign({world:boundaryWorld(),prologueYears:0,ruleset:'integrated'});act(g,'p',long,'old-pending');const raw=g.saveJSON();fs.writeFileSync(src,raw,{mode:0o600});
 store=await openStore({path:file,importFrom:src,createOnly:true});const old=rawDB(file);assert.equal(old.state,raw);const refused=store.submit('q',long,1,'wide-q');assert.equal(refused.ok,false);assert.deepEqual(rawDB(file),old);store.close();
 store=await openStore({path:file,resumeOnly:true,wideLedger:true});assert.equal(store.preview('q',long).ok,true);assert.deepEqual(rawDB(file),old);const accepted=store.submit('q',long,1,'wide-q');assert.ok(accepted.ok,accepted.reason);const after=rawDB(file),state=JSON.parse(after.state);assert.equal(state.revision,2);assert.equal(typeof state.world.metrics.created.food,'string');assert.ok(ledgerInteger(state.world.metrics.created.food)>BigInt(Number.MAX_SAFE_INTEGER));assert.deepEqual(state.journal[0],g.save().journal[0]);assert.equal(fs.readFileSync(src,'utf8'),raw);store.close();
 store=await openStore({path:file,resumeOnly:true});assert.equal(store.view('q').day,389);assert.deepEqual(store.submit('q',long,1,'wide-q').receipt,accepted.receipt);assert.deepEqual(rawDB(file),after);
 }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true});}
});

test('optional actual recovered V6 legacy trace and explicit wide continuation preserve exact prefix',{skip:!process.env.CULTIVACAO_V6_FIXTURE},()=>{
 const raw=fs.readFileSync(process.env.CULTIVACAO_V6_FIXTURE,'utf8'),legacy=createCampaign({saveJSON:raw,ruleset:'integrated'}),wide=createCampaign({saveJSON:raw,ruleset:'integrated',wideLedger:true});assert.equal(wide.saveJSON(),raw);
 for(let i=0;i<2;i++){const actor=i?'q':'p',id='wide-legacy-'+i;act(legacy,actor,rest,id);act(wide,actor,rest,id);}
 assert.equal(sha(legacy.saveJSON()),'a014e84fe1afdf4f0afdcd0f3ec6a7dff8571ab1c6f01a56f394b98de816a989');assert.deepEqual(wide.save().journal.slice(0,JSON.parse(raw).revision),JSON.parse(raw).journal);assert.deepEqual(comparable(wide.save().world),comparable(legacy.save().world));
});

// Narrow guard for the examined direct top-level metric access pattern;
// not an AST proof against future aliasing or reflective property writes.
test('top-level world metric write sites remain centralized',()=>{
 const dir=new URL('.',import.meta.url),reads=[];
 for(const file of fs.readdirSync(dir).filter(x=>/^integral-.*\.mjs$/.test(x)&&!x.endsWith('.test.mjs')&&!x.endsWith('.long.mjs')&&x!=='integral-wide-ledger.mjs')){
  const body=fs.readFileSync(new URL(file,dir),'utf8');
  for(const line of body.split('\n'))if(/\bs\.metrics\b/.test(line))reads.push([file,line.trim()]);
 }
 assert.equal(reads.length,4);
 assert.equal(reads.filter(([f,l])=>f==='integral-world.mjs'&&l.startsWith("emit(s,'annual-demography',")).length,1);
 assert.equal(reads.filter(([f,l])=>f==='integral-engine.mjs'&&(l.includes('initialMetrics=')||l.includes('resourceLedgerDelta(')||l.includes('populationLedgerDelta('))).length,3);
});
test('four-feature canonical envelope: real old composed pending survives representation-only adoption and overflow',()=>{
 const ruleset='dynasty-livelihood-civic-v1',g=createCampaign({world:boundaryWorld(),prologueYears:0,ruleset});act(g,'p',long,'composed-old');const old=g.save(),raw=g.saveJSON();assert.deepEqual(old.journal[0].rulesetFeatures,{dynasty:1,livelihood:1,civic:1});assert.ok(old.pending.p);
 const refused=g.controller('q').submit(long,1,'composed-wide');assert.equal(refused.ok,false);assert.equal(g.saveJSON(),raw);
 const wide=createCampaign({saveJSON:raw,wideLedger:true});assert.equal(wide.saveJSON(),raw);act(wide,'q',long,'composed-wide');const st=wide.save();
 assert.deepEqual(st.journal[0],old.journal[0]);assert.deepEqual(st.journal[1].rulesetFeatures,{dynasty:1,livelihood:1,civic:1,wideLedger:1});assert.equal(st.journal[1].slot,'q');assert.equal(st.world.day,389);assert.equal(st.pending.p,null);assert.equal(st.pending.q,null);conservation(old.world,st.world);assert.equal(createCampaign({saveJSON:wide.saveJSON()}).saveJSON(),wide.saveJSON());
});
test('representation-only exception does not permit simultaneous behavior-changing feature adoption',()=>{
 const g=createCampaign({world:boundaryWorld(),prologueYears:0,ruleset:'integrated'});act(g,'p',long,'legacy-source');const raw=g.saveJSON(),w=createCampaign({saveJSON:raw,ruleset:'dynasty-livelihood-civic-v1',wideLedger:true});assert.equal(w.controller('q').preview(long).ok,false);assert.equal(w.controller('q').submit(long,1,'no-behavior-retcon').ok,false);assert.equal(w.saveJSON(),raw);
});
