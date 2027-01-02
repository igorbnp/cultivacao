import test from 'node:test';import assert from 'node:assert/strict';
import {createScenario} from './scenario.mjs';
import {proposeIntent,Session} from './session.mjs';import {createAdapter} from './engine/transport.mjs';
const make=()=>createScenario({named:128,affiliates:2_000_000,genre:'xianxia'});
const reply=x=>new Response(JSON.stringify({done:true,done_reason:'stop',message:{content:JSON.stringify(x)}}),{headers:{'content-type':'application/json'}});
function adapter(fn){return createAdapter({provider:'ollama',baseUrl:'http://127.0.0.1:11434',model:'test-local-no-network',structured:false,maxInputBytes:262144,fetchImpl:async(url,init)=>{assert.equal(url,'http://127.0.0.1:11434/api/chat');assert.equal(init.method,'POST');assert.ok(Buffer.byteLength(init.body)<=262144);return reply(fn(JSON.parse(init.body)));}})}
test('fresh actual prepared campaign, synthetic large own archive: whole rows, exact query, declared omission, visible IDs only',async()=>{
 const g=make(),v=g.controller('q').view(),raw=g.saveJSON(),actual=structuredClone(v);
 // Load simulation only. No synthetic mail is ever entered in the canonical save.
 v.logistics={...v.logistics,received:Array.from({length:1800},(_,k)=>({id:'archive-'+String(k).padStart(4,'0'),from:'q',address:'local',text:'historical message '+k+' '+'x'.repeat(150),cargo:{food:0,water:0,coin:0,materials:0,essence:0},deliveredAt:Math.min(k,v.day),acknowledges:null}))};
 const wanted='archive-0000';let sent=null;const model=adapter(body=>{sent=JSON.parse(body.messages.at(-1).content).projection;assert.equal(sent.masterContext.partial,true);assert.equal(sent.masterContext.selection.total,1800);assert.ok(sent.masterContext.selection.omitted>0);assert.ok(sent.logistics.received.some(r=>r.id===wanted));assert.equal(sent.world.actor.id,'q');assert.deepEqual(sent.clans,actual.clans);assert.deepEqual(sent.geopolitics,actual.geopolitics);assert.deepEqual(sent.logistics.sent,actual.logistics.sent);assert.deepEqual(sent.logistics.collectable,actual.logistics.collectable);
   for(const r of sent.logistics.received)assert.deepEqual(r,v.logistics.received.find(x=>x.id===r.id));
   return {mode:'action',action:{kind:'acknowledge-courier',job:wanted,deadlineDays:10},fields:[]};});
 const out=await proposeIntent('Preciso responder à carta '+wanted+' sem alterar outra obrigação.',v,model);assert.equal(out.mode,'action');assert.equal(out.action.job,wanted);assert.equal(g.saveJSON(),raw);assert.equal(v.logistics.received.length,1800);
 const omitted=v.logistics.received.find(r=>!sent.logistics.received.some(x=>x.id===r.id));assert.ok(omitted&&omitted.id!==wanted);
 const bogus=await proposeIntent('Preciso organizar meus próximos compromissos políticos.',v,{generate:async({validate})=>{const x={mode:'action',action:{kind:'acknowledge-courier',job:omitted.id,deadlineDays:10},fields:[]};assert.equal(validate(x),false);return x;}});assert.equal(bogus.mode,'clarify');
 const observe=await proposeIntent('Gostaria de compreender a correspondência disponível.',v,{generate:async({validate})=>{const x={mode:'observe',action:null,fields:['logistics.received']};assert.equal(validate(x),true);assert.equal(validate({...x,fields:['logistics.received.0']}),false);return x;}});assert.equal(observe.mode,'observe');
});
test('unreducible essential context fails honestly and never contacts model',async()=>{
 const view={day:1,revision:1,world:{actor:{id:'q'}},logistics:{received:[{id:'one',text:'a',deliveredAt:1}],sent:[{id:'essential',text:'z'.repeat(400000)}]}};
 const r=await proposeIntent('Preciso organizar uma decisão administrativa complexa.',view,{generate:async()=>{throw Error('should not call');}});assert.equal(r.mode,'clarify');assert.match(r.reason,/essencial excedeu/);
});
test('ordinary prepared campaign local adapter sees complete own projection without reduction; actual preview remains authoritative',async()=>{
 const g=make(),c=g.controller('p'),v=c.view(),a={kind:'rest',days:1};
 const out=await proposeIntent('Preciso me recompor antes de tomar decisões administrativas.',v,adapter(body=>{const view=JSON.parse(body.messages.at(-1).content).projection;assert.deepEqual(view,v);return {mode:'action',action:a,fields:[]};}));
 assert.deepEqual(out.action,a);assert.ok(c.preview(out.action).ok);
});
test('actual local civic petition stops proposed plan while still offered, without assuming consent',async()=>{
 const g=make(),p=g.controller('p'),q=g.controller('q');let seq=0;const id=()=>('master-plan-'+(++seq));
 function own(x){const v=q.view(),key=id();assert.ok(q.preview(x).ok,JSON.stringify(q.preview(x)));assert.ok(q.submit(x,v.revision,key).ok);while(q.view().pending){const o=p.view();assert.ok(p.submit({kind:'live',days:1},o.revision,id()).ok);}return g.actorHistory('q').outcomes.find(o=>o.requestId===key).result;}
 const gov=q.view().society.institutions.find(i=>i.kind==='polity'&&i.site===q.view().world.site.id).leader;
 if(!q.view().society.contacts[gov])own({kind:'talk',target:gov,topic:'Apresentar intenção de serviço público.'});
 own({kind:'civic-service',resource:'materials',amount:100});own({kind:'civic-service',resource:'materials',amount:100});
 const petition={kind:'civic-petition',site:q.view().world.site.id,term:90};
 // Real scheduled council availability is not fabricated. Wait in lawful
 // one-day commitments until its actual preview becomes available.
 for(let k=0;k<30&&!q.preview(petition).ok;k++)own({kind:'rest',days:1});
 assert.ok(q.preview(petition).ok,JSON.stringify(q.preview(petition)));
 const store={view:k=>g.controller(k).view(),preview:(k,x)=>g.controller(k).preview(x),submit:(k,x,r,key)=>g.controller(k).submit(x,r,key)};
 const s=new Session(store,{mode:'dupla',idFactory:id});s.switchActor('q');
 const x=await s.propose('Pedir mandato para '+q.view().world.site.id+' por 90 dias e depois descansar por um dia');
 assert.equal(x.status,'proposta',JSON.stringify(x));assert.equal((await s.confirm('SIM')).status,'salvo');assert.ok(p.submit({kind:'live',days:1},p.view().revision,id()).ok);assert.equal(q.view().civic.petitions[0].status,'offered');
 const before=g.saveJSON(),next=await s.nextPlan();assert.equal(next.status,'não alterado');assert.match(next.reason,/não equivale a apoio ou mandato/);assert.equal(s.planInfo(),null);assert.equal(g.saveJSON(),before);
});
