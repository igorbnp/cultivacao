import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {createCampaign} from './engine/integral-engine.mjs';
import {createWorld} from './engine/integral-world.mjs';
import {siteFor} from './engine/integral-locality.mjs';
const runnable=process.platform!=='win32'&&Number(process.versions.node.split('.')[0])>=24;
const {openStore}=runnable?await import('./store.mjs'):{};
const rest={kind:'rest',days:1};
const sha=(x)=>JSON.stringify(x);
function fixture(){const w=createWorld({seed:20270103,genre:'xianxia'});for(const id of ['p','q']){const a=w.actors[id],site=siteFor(w,a);a.bornAt=-16*365;a.traits.familySupport=false;
 for(const [k,n] of Object.entries({coin:180,materials:60,food:150,water:150})){site.stock[k]-=n;a.inventory[k]+=n;}}
 return createCampaign({world:w,prologueYears:0,ruleset:'integrated'});}
function submit(g,slot,action,id){const c=g.controller(slot);assert.ok(c.preview(action).ok,JSON.stringify(c.preview(action)));const r=c.submit(action,g.summary().revision,id);assert.ok(r.ok,r.reason);return r;}
function historyShape(h,actor){assert.equal(h.actor,actor);assert.ok(h.decisions.every(r=>r.receipt.actor===actor));assert.ok(h.outcomes.every(o=>o.actor===actor&&o.endDay<=h.day));}

test('actual actor history is bounded, actor-scoped, completed-only, and own workshop assets only',()=>{
 const g=fixture(),build={kind:'open-workshop',name:'Oficina privada da garça',craft:'pottery',tenure:'lease'};
 submit(g,'p',build,'private-p-build');assert.equal(g.controller('p').view().pending.requestId,'private-p-build');assert.doesNotMatch(JSON.stringify(g.controller('q').view()),/private-p-build/);const pending=g.actorHistory('p');assert.equal(pending.decisions.length,1);assert.equal(pending.outcomes.length,0);assert.equal(pending.assets.length,0);assert.deepEqual(g.actorHistory('q').decisions,[]);
 submit(g,'q',{kind:'live',days:3},'own-q-live');const p=g.actorHistory('p'),q=g.actorHistory('q');historyShape(p,'p');historyShape(q,'q');assert.equal(p.assets.length,1);assert.deepEqual(Object.keys(p.assets[0]).sort(),['id','openedAt','site']);assert.equal(p.outcomes[0].kind,'open-workshop');assert.equal(q.assets.length,0);assert.doesNotMatch(sha(q),/private-p-build|Oficina privada/);
 submit(g,'p',rest,'private-p-rest');assert.ok(g.controller('p').view().pending);assert.equal(g.actorHistory('p').outcomes.length,1);assert.equal(g.actorHistory('q').outcomes.length,1);submit(g,'q',rest,'own-q-rest');
 const h=g.actorHistory('q',{limit:1});assert.equal(h.decisions.length,1);assert.equal(h.outcomes.length,1);assert.equal(h.decisions[0].requestId,'own-q-rest');assert.equal(h.outcomes[0].requestId,'own-q-rest');assert.equal(h.revision,g.summary().revision);assert.equal(h.day,g.summary().day);
 const before=g.saveJSON();h.decisions[0].action.days=99;h.outcomes[0].result.type='mutation';p.assets[0].site='invented';assert.equal(g.actorHistory('q',{limit:1}).decisions[0].action.days,1);assert.equal(g.saveJSON(),before);
 for(const limit of [0,513,1.5,null,Infinity,'1'])assert.throws(()=>g.actorHistory('q',{limit}),/limit/);assert.throws(()=>g.actorHistory('q',{actor:'p'}),/options/);assert.throws(()=>g.actorHistory('child-unknown'),/slot/);
 const reload=createCampaign({saveJSON:before,ruleset:'integrated'});assert.equal(reload.saveJSON(),before);assert.deepEqual(reload.actorHistory('p'),g.actorHistory('p'));assert.deepEqual(reload.actorHistory('q'),g.actorHistory('q'));
});

test('actual SQLite actor history reopens and refreshes from another process handle with no auxiliary state',{skip:runnable?false:'Requires POSIX + Node24'},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cult-history-')),file=path.join(dir,'campaign.sqlite'),source=path.join(dir,'canonical.json');let a,b;
 try{
  const g=fixture();submit(g,'p',{kind:'open-workshop',name:'Private house',craft:'pottery',tenure:'lease'},'private-build');submit(g,'q',{kind:'live',days:3},'q-live');fs.writeFileSync(source,g.saveJSON(),{mode:0o600});
  a=await openStore({path:file,importFrom:source,createOnly:true});b=await openStore({path:file,resumeOnly:true});const q0=b.actorHistory('q');assert.deepEqual(q0,g.actorHistory('q'));assert.deepEqual(a.actorHistory('p'),g.actorHistory('p'));
  const r1=a.submit('p',rest,q0.revision,'p-pending');assert.ok(r1.ok);const q1=b.actorHistory('q');assert.equal(q1.revision,q0.revision+1);assert.deepEqual(q1.decisions,q0.decisions);assert.deepEqual(q1.outcomes,q0.outcomes);assert.doesNotMatch(sha(q1),/p-pending|private-build|Private house/);
  const ph=a.actorHistory('p');assert.ok(ph.decisions.some(r=>r.requestId==='p-pending'));assert.ok(!ph.outcomes.some(o=>o.requestId==='p-pending'));
  const r2=b.submit('q',rest,q1.revision,'q-resolves');assert.ok(r2.ok);const after=a.actorHistory('p');assert.ok(after.outcomes.some(o=>o.requestId==='p-pending'));assert.equal(after.revision,q1.revision+1);
  const qAfter=b.actorHistory('q');a.close();b.close();a=await openStore({path:file,resumeOnly:true});assert.deepEqual(a.actorHistory('q'),qAfter);assert.deepEqual(a.actorHistory('p'),after);
 }finally{a?.close();b?.close();fs.rmSync(dir,{recursive:true,force:true});}
});

test('optional actual recovered legacy journal projection agrees with canonical authorized source',{skip:(!process.env.CULTIVACAO_V6_FIXTURE||!runnable)?'Optional historical fixture/Node24 omitted':false},async()=>{
 const raw=fs.readFileSync(process.env.CULTIVACAO_V6_FIXTURE,'utf8'),save=JSON.parse(raw),g=createCampaign({saveJSON:raw,ruleset:'dynasty'});assert.equal(g.saveJSON(),raw);
 for(const actor of ['p','q']){const h=g.actorHistory(actor,{limit:64});historyShape(h,actor);assert.deepEqual(h.decisions.map(r=>r.requestId),save.journal.filter(r=>r.actor===actor).slice(-64).map(r=>r.requestId));assert.deepEqual(h.outcomes,save.outcomes[actor].filter(r=>r.actor===actor).slice(-64));assert.deepEqual(h.assets,Object.values(save.world.enterprise?.workshops??{}).filter(w=>w.owner===actor).sort((a,b)=>a.openedAt-b.openedAt||(a.id<b.id?-1:a.id>b.id?1:0)).slice(-64).map(({id,site,openedAt})=>({id,site,openedAt})));}
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cult-history-legacy-'));let store;try{store=await openStore({path:path.join(dir,'campaign.sqlite'),importFrom:process.env.CULTIVACAO_V6_FIXTURE,ruleset:'dynasty'});assert.deepEqual(store.actorHistory('p'),g.actorHistory('p'));assert.deepEqual(store.actorHistory('q'),g.actorHistory('q'));}finally{store?.close();fs.rmSync(dir,{recursive:true,force:true});}
});
