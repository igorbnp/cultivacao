import {test} from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {spawnSync} from 'node:child_process';import {createHash} from 'node:crypto';import {fileURLToPath} from 'node:url';
import {openStore} from './store.mjs';
import {createCampaign} from './engine/integral-engine.mjs';
import {reconstructRivalMemory,chooseRivalAction} from './rival-planner.mjs';
const exe=fileURLToPath(new URL('./play.mjs',import.meta.url)),run=(args,input=':sair\n')=>spawnSync(process.execPath,[exe,...args],{input,encoding:'utf8',timeout:120000,maxBuffer:4*1024*1024});
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const cmd=(days)=>`:ação {"kind":"live","days":${days}}\nSIM\n:sair\n`;
test('actual CLI help and independent rival mode preserves same save; q commitment can outlast p',async()=>{
 const info=run(['--help']);assert.equal(info.status,0,info.stderr);assert.match(info.stdout,/solo\|dupla\|rival/);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cult-rival-cli-'));fs.chmodSync(dir,0o700);const save=path.join(dir,'campaign.sqlite');
 let store;
 try{
  const first=run(['--new','--modo','rival','--seed','20270103','--genre','xianxia','--prologue-years','0','--save',save],cmd(1));
  assert.equal(first.status,0,first.stderr);assert.match(first.stdout,/Rival: segundo protagonista/);assert.doesNotMatch(first.stdout,/Shen Lian|Trabalho autônomo secreto/);
  store=await openStore({path:save,resumeOnly:true});const p=store.view('p'),q=store.view('q'),h=store.actorHistory('q',{limit:512});
  assert.equal(p.day,1);assert.equal(p.pending,null);assert.ok(q.pending);assert.equal(q.pending.action.kind,'rest');assert.equal(q.pending.dueDay,7);
  const req=h.decisions.at(-1).requestId;assert.ok(!h.outcomes.some(o=>o.requestId===req));
  store.close();store=null;
  const before=sha(save),bad=run(['--resume','--save',save]);assert.notEqual(bad.status,0);assert.equal(sha(save),before);
  const wrong=run(['--resume','--modo','rival','--actor','q','--save',save]);assert.notEqual(wrong.status,0);assert.equal(sha(save),before);
  const second=run(['--resume','--modo','rival','--save',save],cmd(6));assert.equal(second.status,0,second.stderr);assert.doesNotMatch(second.stdout,/Shen Lian/);
  store=await openStore({path:save,resumeOnly:true});assert.equal(store.view('p').day,7);assert.equal(store.view('q').pending,null);
  assert.ok(store.actorHistory('q',{limit:512}).outcomes.some(o=>o.requestId===req&&o.ok===true));
  store.close();store=null;
  const beforeSwitch=sha(save),solo=run(['--resume','--modo','solo','--save',save]);assert.equal(solo.status,0,solo.stderr);assert.match(solo.stdout,/Solo: segundo protagonista/);assert.equal(sha(save),beforeSwitch);
  const manual=run(['--resume','--modo','dupla','--actor','q','--save',save]);assert.equal(manual.status,0,manual.stderr);assert.match(manual.stdout,/Shen Lian/);
 }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true});}
});
const fixture=process.env.CULTIVACAO_RIVAL_MEMBER_FIXTURE;
test('optional independently played ceremony boundary: CLI rival chooses 7-day sect service while p waits one day',{skip:!fixture?'Provide authorized synthetic ceremony save for this strategic proof.':false},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cult-rival-ceremony-cli-'));fs.chmodSync(dir,0o700);const save=path.join(dir,'campaign.sqlite');let store;
 try{
  const first=run(['--new','--modo','rival','--save',save,'--import-from',fixture],cmd(1));assert.equal(first.status,0,first.stderr);
  store=await openStore({path:save,resumeOnly:true});
  const p=store.view('p'),q=store.view('q'),req=store.actorHistory('q',{limit:512}).decisions.at(-1);
  assert.equal(p.pending,null);assert.ok(q.pending);assert.equal(req.action.kind,'sect-duty');assert.equal(req.action.track,'service');assert.equal(req.action.days,7);assert.equal(q.pending.dueDay-q.day,6);
 }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true});}
});
test('rival works with combined dynasty+livelihood and retains feature grammar on resume',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cult-rival-combined-'));fs.chmodSync(dir,0o700);const save=path.join(dir,'campaign.sqlite');let store;
 try{
  const first=run(['--new','--modo','rival','--dynasty','--livelihood','--seed','20270103','--prologue-years','0','--save',save],cmd(1));
  assert.equal(first.status,0,first.stderr);assert.match(first.stdout,/Rival: segundo protagonista/);
  store=await openStore({path:save,resumeOnly:true});
  const p=store.view('p'),q=store.view('q');assert.ok(p.dynasty);assert.ok(q.dynasty);assert.ok(q.society.opportunities.sectRecovery);
  assert.equal(p.day,1);assert.ok(q.pending&&q.pending.dueDay===7);store.close();store=null;
  const second=run(['--resume','--modo','rival','--save',save],cmd(6));assert.equal(second.status,0,second.stderr);
  store=await openStore({path:save,resumeOnly:true});assert.equal(store.view('p').day,7);assert.ok(store.view('q').dynasty);assert.ok(store.view('q').society.opportunities.sectRecovery);assert.equal(store.view('q').pending,null);
 }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true});}
});
const recoveryFixture=process.env.CULTIVACAO_RIVAL_RECOVERY_FIXTURE;
test('optional played depletion boundary: actual earned recovery selected via rival mode',{skip:!recoveryFixture?'Provide authorized synthetic depleted member fixture.':false},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cult-rival-recovery-'));fs.chmodSync(dir,0o700);const save=path.join(dir,'campaign.sqlite');let store;
 try{
  const first=run(['--new','--modo','rival','--livelihood','--save',save,'--import-from',recoveryFixture],cmd(1));assert.equal(first.status,0,first.stderr);
  store=await openStore({path:save,resumeOnly:true});const q=store.view('q'),h=store.actorHistory('q',{limit:512});
  const req=h.decisions.at(-1);assert.equal(req.action.kind,'sect-recovery');assert.ok(req.action.days>=1&&req.action.days<=7);
  assert.ok(q.pending?.action.kind==='sect-recovery'||h.outcomes.some(o=>o.requestId===req.requestId&&o.result.type==='sect-recovered'));
 }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true});}
});
test('actual accepted opaque request IDs remain usable across imported canonical history and CLI resume',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cult-rival-opaque-id-'));fs.chmodSync(dir,0o700);const source=path.join(dir,'source.json'),save=path.join(dir,'campaign.sqlite');let store;
 try{
  const g=createCampaign({seed:20270103,prologueYears:0,ruleset:'dynasty-livelihood-v1'});
  const keys=['pedido com espaço','__proto__','constructor','任務🌱','x'.repeat(128)];
  for(const [i,key] of keys.entries()){
   assert.ok(g.controller('q').submit({kind:'rest',days:1},i*2,key).ok);
   assert.ok(g.controller('p').submit({kind:'rest',days:1},i*2+1,'p-opaque-'+i).ok);
  }
  const q=g.controller('q').view(),h=g.actorHistory('q'),m=reconstructRivalMemory(q,h);
  assert.deepEqual(h.decisions.map(d=>d.requestId),keys);
  for(const key of keys){assert.ok(Object.hasOwn(m.commits,key));assert.equal(m.commits[key].action.kind,'rest');assert.ok(m.seen.includes(key));}
  assert.equal(Object.getPrototypeOf(m.commits),Object.prototype);assert.equal(Object.prototype.action,undefined);
  const d=await chooseRivalAction(q,{memory:m,preview:x=>g.controller('q').preview(x)});assert.equal(d.status,'action');
  fs.writeFileSync(source,g.saveJSON(),{mode:0o600});
  const first=run(['--new','--modo','rival','--save',save,'--import-from',source],cmd(1));
  assert.equal(first.status,0,first.stderr);
  store=await openStore({path:save,resumeOnly:true});assert.equal(store.view('p').day,keys.length+1);assert.equal(store.view('p').pending,null);assert.equal(store.actorHistory('q').decisions.length,keys.length+1);
 }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true});}
});
