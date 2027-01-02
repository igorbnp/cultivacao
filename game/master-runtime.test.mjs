import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {Session} from './session.mjs';
import {narrativeSelection,renderNarrative,creativeFlavor,renderFlavor} from './master-narrative.mjs';
import {outcome} from './presentation.mjs';
import {createAdapter} from './engine/transport.mjs';
const supported=process.platform!=='win32'&&Number(process.versions.node.split('.')[0])>=24;
const {openStore}=supported?await import('./store.mjs'):{};
const cli=fileURLToPath(new URL('./play.mjs',import.meta.url));
const adapter=fn=>createAdapter({provider:'ollama',baseUrl:'http://127.0.0.1:11434',model:'synthetic-test-transport',structured:false,maxInputBytes:262144,fetchImpl:async(url,init)=>{
 assert.equal(new URL(url).pathname,'/api/chat');
 const request=JSON.parse(init.body),user=JSON.parse(request.messages.at(-1).content);
 assert.doesNotMatch(JSON.stringify(user),/Shen Lian|stateHash/);
 const proposal=await fn(user);
 return new Response(JSON.stringify({done:true,done_reason:'stop',message:{content:JSON.stringify(proposal)}}));
}});

test('actual CLI from mortal origin: natural kinship + two confirmed offline goals; same save through mock local transport plan and grounded history',{timeout:300000,skip:supported?false:'Requires POSIX + Node24'},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'culti-master-runtime-')),file=path.join(dir,'master.sqlite');
 let store;
 try{
  const lines=['Quero conversar com meu pai para aprender cerâmica e depois trabalhar na lavoura durante uma semana.','SIM',':plano',':proximo','SIM',':historia cerâmica',':sair'];
  const run=spawnSync(process.execPath,[cli,'--new','--save',file,'--genre','xianxia','--seed','20270103','--prologue-years','16'],{input:lines.join('\n')+'\n',encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024});
  assert.ifError(run.error);assert.equal(run.status,0,run.stderr);
  assert.match(run.stdout,/Plano de intenções \(frases offline\)/);
  assert.match(run.stdout,/Conversar com Lin Bo/);
  assert.match(run.stdout,/Crônica do que você conhece/);
  assert.match(run.stdout,/DIA 5848/);assert.doesNotMatch(run.stdout,/Shen Lian/);
  store=await openStore({path:file,resumeOnly:true});
  const afterOffline=store.view('p');
  assert.equal(afterOffline.day,5848);assert.equal(afterOffline.world.actor.inventory.coin,14);
  assert.deepEqual(afterOffline.recentOutcomes.map(o=>o.kind),['talk','work']);
  let calls=0;
  const model=adapter(user=>{calls++;assert.equal(user.projection.world.actor.id,'p');return {mode:'plan',action:null,fields:[],steps:[{kind:'work',profession:'artisan',days:3},{kind:'work',profession:'artisan',days:2}]}});
  const master=new Session(store,{mode:'solo',model});
  const offer=await master.propose('Gostaria de fortalecer a renda familiar aos poucos, tomando duas decisões de ofício.');
  assert.equal(offer.status,'proposta');assert.equal(offer.plan.source,'model');assert.equal(calls,1);
  assert.deepEqual(store.view('p'),afterOffline); // proposal was a real read-only runtime path
  await master.confirm('SIM');let v=store.view('p');assert.equal(v.day,5851);assert.equal(v.world.actor.inventory.coin,23);
  const next=await master.nextPlan();assert.equal(next.status,'proposta');assert.equal(next.action.days,2);
  assert.deepEqual(store.view('p'),v);await master.confirm('SIM');
  v=store.view('p');assert.equal(v.day,5853);assert.equal(v.world.actor.inventory.coin,29);
  assert.equal(v.recentOutcomes.filter(o=>o.kind==='work').length,3);
  assert.equal((await master.nextPlan()).status,'não alterado');assert.equal(master.planInfo(),null);
  const prior=structuredClone(v),focus=adapter(user=>{
   assert.ok(user.projection.facts.length>0);
   const f=user.projection.facts.find(f=>f.kind==='outcome'&&f.text.includes('cerâmica'));assert.ok(f);
   return {ids:[f.id],tone:'counsel'};
  });
  const history=await narrativeSelection(v,outcome,{query:'cerâmica',model:focus});
  const rendered=renderNarrative(history);assert.equal(history.source,'model-focus');assert.match(rendered,/Lin Bo/);assert.match(rendered,/conteúdo vem dos registros/);
  const flavor=await creativeFlavor(v,history,{style:'dialogue',formatOutcome:outcome,model:adapter(user=>{
   assert.equal(user.projection.conversation.speaker,'Lin Bo');
   return {style:'dialogue',text:'A paciência é como a argila: pede ritmo e cuidado.'};
  })});
  assert.equal(flavor.ok,true);assert.equal(flavor.canonical,false);assert.match(renderFlavor(flavor),/não é citação/);
  assert.deepEqual(store.view('p'),prior);
  store.close();store=await openStore({path:file,resumeOnly:true});assert.deepEqual(store.view('p'),prior);
  console.log('ACTUAL_MASTER_RUNTIME',JSON.stringify({day:v.day,acceptedOwn:v.recentOutcomes.map(o=>o.kind),coin:v.world.actor.inventory.coin,modelTransport:'MOCK_LOCAL_NO_NETWORK',historySource:history.source,offlineFirst:true}));
 }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true});}
});
