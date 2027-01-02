import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {cloneTransactionBody,sealImportedNPCTasks,sealTerminalNPCTask,canonicalJSONChunks,exactSnapshotHash,canonicalJSONEquals} from './integral-snapshot-memory.mjs';
import {createCampaign} from './integral-engine.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
test('native JSON exact order, Unicode, property omission, array holes and divided hash',()=>{
 const o={version:4,world:{actors:{'2':{name:'山🌕'},'1':{name:'\ud800'},'01':{a:-0,b:NaN,c:Infinity,d:'\u2028'}},society:{npcAmbitions:{tasks:{a:{txt:'明'.repeat(100000)},b:{array:[,undefined,1,null]},c:undefined},people:{a:{n:1.23e40}}},continuity:{records:{x:{a:false}}}},events:[{text:'é🌕'},null,undefined,{toJSON(k){return k}}]},outcomes:{p:[],q:[]},custom:{toJSON(k){return k}},journal:[{},null]};
 const expected=JSON.stringify(o);assert.equal([...canonicalJSONChunks(o)].join(''),expected);assert.equal(exactSnapshotHash(o),hash(expected));assert.ok(canonicalJSONEquals(o,expected));assert.equal(canonicalJSONEquals(o,expected+' '),false);assert.equal(canonicalJSONEquals(o,' '+expected),false);
});
test('terminal task records share frozen immutable identity internally only; active task and other state are detached',()=>{
 const closed={id:'closed',status:'completed',action:{kind:'work'},result:{list:[{n:1}]}},active={id:'active',status:'active',action:{kind:'talk'},result:null},body={world:{society:{npcAmbitions:{tasks:{closed,active},people:{a:{active:'active'}}},relations:{x:1}},actors:{a:{hp:1}}},pending:{p:null}};
 sealImportedNPCTasks(body.world);assert.ok(Object.isFrozen(closed)&&Object.isFrozen(closed.result.list[0]));const copy=cloneTransactionBody(body);
 assert.equal(JSON.stringify(copy),JSON.stringify(body));const c=copy.world.society.npcAmbitions.tasks;assert.equal(c.closed,closed);assert.notEqual(c.active,active);assert.throws(()=>{c.closed.result.list[0].n=2},TypeError);c.active.action.kind='rest';copy.world.actors.a.hp=2;assert.equal(active.action.kind,'talk');assert.equal(body.world.actors.a.hp,1);delete c.closed;assert.equal(body.world.society.npcAmbitions.tasks.closed,closed);assert.throws(()=>sealTerminalNPCTask(active),/active/);
 // Caller-owned object imports may have aliases. Detach terminal subtrees
 // first so freezing them cannot freeze a legitimate mutable sibling.
 const x={n:1},w={society:{npcAmbitions:{tasks:{t:{status:'completed',result:x}}}},actors:{a:x}};sealImportedNPCTasks(w,{detach:true});assert.equal(Object.isFrozen(x),false);assert.notEqual(w.society.npcAmbitions.tasks.t.result,x);x.n=2;assert.equal(w.society.npcAmbitions.tasks.t.result.n,1);
});
test('shallow external freezes never certify mutable nested state or authorize alias sharing',()=>{
 const nested={entry:{n:1}},shallow=Object.freeze({status:'completed',result:Object.freeze(nested)}),body={world:{society:{npcAmbitions:{tasks:{shallow}}}}};
 const copy=cloneTransactionBody(body),isolated=copy.world.society.npcAmbitions.tasks.shallow;
 assert.notEqual(isolated,shallow);assert.equal(Object.isFrozen(nested.entry),false);
 nested.entry.n=2;assert.equal(isolated.result.entry.n,1);
 sealImportedNPCTasks(body.world,{detach:true});const stored=body.world.society.npcAmbitions.tasks.shallow;
 assert.notEqual(stored,shallow);assert.equal(stored.result.entry.n,2);assert.ok(Object.isFrozen(stored.result.entry));
 nested.entry.n=3;assert.equal(stored.result.entry.n,2);
 const next=cloneTransactionBody(body);assert.equal(next.world.society.npcAmbitions.tasks.shallow,stored);
 assert.throws(()=>{stored.result.entry.n=4},TypeError);
 const direct=Object.freeze({status:'completed',result:{n:5}});sealTerminalNPCTask(direct);assert.ok(Object.isFrozen(direct.result));
 const accessor=Object.freeze({status:'completed',get result(){return {n:1}}});assert.throws(()=>sealTerminalNPCTask(accessor),/Accessor/);
 assert.throws(()=>sealTerminalNPCTask({status:'completed',result:new Map()}),/Non-plain/);
});
test('real small NPC-enabled campaign body digest stays native and external save cannot mutate authority',()=>{
 const g=createCampaign({seed:20270103,prologueYears:0,ruleset:'dynasty-livelihood-v1',npcAmbitions:true,wideLedger:true});for(const slot of ['p','q']){const c=g.controller(slot),r=c.submit({kind:'live',days:20},c.view().revision,'memory-'+slot);assert.ok(r.ok,r.reason);}
 const raw=g.saveJSON(),s=g.save(),{journal,initialHash,stateHash,...body}=s;assert.equal(stateHash,hash(JSON.stringify(body)));assert.ok(Object.values(s.world.society.npcAmbitions.tasks).some(t=>t.status!=='active'));const t=Object.values(s.world.society.npcAmbitions.tasks).find(t=>t.status!=='active');t.result={forged:true};assert.equal(g.saveJSON(),raw);assert.equal(createCampaign({saveJSON:raw}).saveJSON(),raw);
});
