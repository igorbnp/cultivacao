import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseOriginJourney} from './origin-credential-journey.mjs';
import {strongClanAllows,expeditionRations} from './strong-clan-rival.mjs';

function fixture(){
 const aid='a-new-patriarch',clan='a-clan',site='frontier-site',region='home-r15',day=100,revision=8;
 const v={day,revision,needsDecision:true,world:{actor:{id:aid,alive:true,travel:null,region,faction:clan,rank:6,inventory:{food:1000,water:1000,coin:500,materials:50,essence:50},hp:100,maxHp:100,energy:80,maxEnergy:100,traits:{}},site:{id:site},polity:{id:'home'},actors:[],routes:[{kind:'road',toSite:'observed-branch',region:'home-r14',days:10},{kind:'world-gate',toSite:'foreign-hidden',region:'other-r0',days:120}]},clans:{identity:{id:clan,leader:aid,role:'leader'},headquarters:site,branches:[{id:'branch-1',site:'observed-branch',region:'home-r14',local:false},{id:'branch-2',site,region,officer:'delegate',local:true}]},geopolitics:{credentials:[],incidents:[]},progression:{surveys:[{actor:aid,endpoint:region,gate:'observed-gate'}]},logistics:{gates:[{id:'observed-gate',to:'foreign-hidden',awakened:true,open:true,qualified:true,nominalDays:120,calendar:{cycle:730,window:77,offset:80,nextOpenDay:100},fee:{coin:10,materials:5,essence:5}}]},society:{contacts:{},institutions:[]}};
 const h={actor:aid,day,revision,outcomes:[{actor:aid,kind:'survey-gate',ok:true,endDay:98,result:{type:'gate-surveyed',gate:'observed-gate',endpoint:region,destination:'other-r0',days:120}}]};
 return {v,h};
}
test('typed remembered own survey, observed local charter branch only, no invisible council or portal',async()=>{
 const {v,h}=fixture(),calls=[];
 const d=await chooseOriginJourney(v,{history:h,preview:async x=>{calls.push(x);return {ok:true,duration:10}},allows:strongClanAllows,expeditionRations});
 assert.deepEqual(d.action,{kind:'travel',to:'observed-branch'});assert.deepEqual(calls,[d.action]);
});
test('foreign/stale survey history, no awakening and dependent household do not initiate diplomatic expedition',async()=>{
 const vetoes=[({h})=>h.actor='other',({h})=>h.revision--,({h})=>h.outcomes[0].actor='other',({v})=>v.progression.surveys=[],({v})=>v.logistics.gates[0].awakened=false,({v})=>v.socialContinuity={gestations:[{status:'born',resolvedAt:20}]}];
 for(const veto of vetoes){const pair=fixture();veto(pair);let n=0;const d=await chooseOriginJourney(pair.v,{history:pair.h,preview:async()=>{n++;return {ok:true,duration:1}},allows:strongClanAllows,expeditionRations});assert.equal(d,null);assert.equal(n,0);}
});
test('rejected route cannot be converted to hidden route or unauthorized crossing; preview budget bounded',async()=>{
 const {v,h}=fixture(),calls=[];
 const d=await chooseOriginJourney(v,{history:h,preview:async x=>{calls.push(x);return {ok:false,reason:'road closed'}},allows:strongClanAllows,expeditionRations,maxPreviews:1});
 assert.equal(d,null);assert.deepEqual(calls,[{kind:'travel',to:'observed-branch'}]);
});
test('signed origin alone cannot bypass conservative roundtrip supply, fees or health',async()=>{
 const make=()=>{const f=fixture();f.v.geopolitics.credentials=[{applicant:f.v.world.actor.id,clan:f.v.world.actor.faction,gate:'observed-gate',origin:'home-r15',status:'accepted',validUntil:400}];return f;};
 const invoke=async({v,h})=>{const calls=[];const d=await chooseOriginJourney(v,{history:h,preview:async x=>{calls.push(x);return {ok:true,duration:120}},allows:strongClanAllows,expeditionRations});return {d,calls};};
 const positive=make(),d=await invoke(positive);assert.deepEqual(d.d.action,{kind:'travel',to:'foreign-hidden'});
 for(const change of [v=>v.world.actor.inventory.food=120,v=>v.world.actor.inventory.materials=5,v=>v.world.actor.hp=80,v=>v.world.actor.energy=59,v=>v.logistics.gates[0].open=false]){const f=make();change(f.v);const outcome=await invoke(f);assert.ok(!outcome.calls.some(x=>x.kind==='travel'&&x.to==='foreign-hidden'));}
});
test('an outstanding own expedition preserves its actual destination and deadline',async()=>{
 const f=fixture(),a=f.v.world.actor,site=f.v.world.site.id;
 const invoke=async(duration=10)=>{const calls=[];const d=await chooseOriginJourney(f.v,{history:f.h,preview:async x=>{calls.push(x);return {ok:true,duration}},allows:strongClanAllows,expeditionRations});return {d,calls};};
 f.v.clanMission={records:[{actor:a.id,site,purpose:'expedition',destination:'another-real-road',status:'open',performed:null,expiresAt:f.v.day+15}]};
 assert.deepEqual(await invoke(),{d:null,calls:[]});
 a.inventory.food=a.inventory.water=10;f.v.society.opportunities={market:{prices:{food:1,water:1},available:{food:1000,water:1000}}};
 assert.deepEqual(await invoke(),{d:null,calls:[]},'do not buy supplies for an unrelated route');
 a.inventory.food=a.inventory.water=1000;
 const m=f.v.clanMission.records[0];m.destination='observed-branch';
 assert.deepEqual((await invoke()).d.action,{kind:'travel',to:'observed-branch'});
 const tooLate=await invoke(16);assert.equal(tooLate.d,null);assert.equal(tooLate.calls.length,1);
 m.destination='another-real-road';m.expiresAt=f.v.day;assert.deepEqual((await invoke()).d.action,{kind:'travel',to:'observed-branch'});
 m.expiresAt=f.v.day+15;m.performed={kind:'travel',day:f.v.day-1};assert.ok((await invoke()).d);
 m.performed=null;m.actor='unrelated';assert.ok((await invoke()).d);
});
test('actual funded road mission: engine preserves freedom, strong planner preserves exact expense itinerary',async()=>{
 const {makeMacroWorld}=await import('./fixtures/macro-scenario.mjs'),{createCampaign}=await import('./engine/integral-engine.mjs');
 const {world}=makeMacroWorld({namedPerClan:128}),a=world.actors.p,site=world.locality.sites[a.site];
 for(const k of ['food','water']){site.stock[k]+=a.inventory[k]-3;a.inventory[k]=3;}
 const g=createCampaign({world,prologueYears:0,ruleset:'dynasty-livelihood-clans-v1',wideLedger:true,clanMission:true}),p=g.controller('p'),q=g.controller('q');
 let seq=0;const act=(c,x)=>{const r=c.submit(x,c.view().revision,'mission-route-'+(++seq));assert.ok(r.ok,r.reason);};
 const pair=x=>{act(p,x);while(p.view().pending){const pending=p.view().pending;act(q,{kind:'live',days:pending.dueDay-q.view().day});}};
 const start=p.view(),branch=start.clans.branches.find(b=>b.local),deputy=start.world.actors.find(b=>b.faction===a.faction&&p.preview({kind:'clan-appoint-officer',branch:branch.id,officer:b.id}).ok);
 assert.ok(deputy);pair({kind:'clan-appoint-officer',branch:branch.id,officer:deputy.id});
 const routes=p.view().world.routes.filter(r=>r.kind==='road'&&r.open!==false).sort((a,b)=>b.days-a.days);
 assert.ok(routes.length>=2);const intended=routes[0],other=routes[1],target=r=>r.toSite??r.to;
 pair({kind:'clan-mission-provision',purpose:'expedition',destination:target(intended),days:intended.days+7});
 const v=p.view(),m=v.clanMission.records[0];assert.equal(m.destination,target(intended));assert.equal(m.status,'open');assert.equal(m.performed,null);
 const actual={kind:'travel',to:target(intended)},unrelated={kind:'travel',to:target(other)},bytes=g.saveJSON(),yes=p.preview(actual),stillLegal=p.preview(unrelated);
 assert.ok(yes.ok,yes.reason);assert.ok(stillLegal.ok,stillLegal.reason);assert.ok(strongClanAllows(v,actual,yes));assert.equal(strongClanAllows(v,unrelated,stillLegal),false);assert.equal(g.saveJSON(),bytes);
 pair(actual);assert.equal(p.view().clanMission.records[0].performed.kind,'travel');
});
test('one-day market purchase buys the consumed ration and does not stall at target minus one',async()=>{
 const {v,h}=fixture(),a=v.world.actor;
 a.inventory.food=a.inventory.water=39;v.society.opportunities={market:{purchaseDuration:1,prices:{food:1,water:1},available:{food:1000,water:1000}}};
 const plan=()=>chooseOriginJourney(v,{history:h,preview:async x=>({ok:true,duration:x.kind==='basket'?1:10}),allows:strongClanAllows,expeditionRations});
 const d=await plan();assert.deepEqual(d.action,{kind:'basket',food:2,water:2});
 a.inventory.food+=d.action.food-1;a.inventory.water+=d.action.water-1;v.day++;v.revision++;h.day=v.day;h.revision=v.revision;
 assert.deepEqual((await plan()).action,{kind:'travel',to:'observed-branch'});
 const f=fixture();f.v.world.actor.inventory.food=f.v.world.actor.inventory.water=39;f.v.society.opportunities={market:{purchaseDuration:1,prices:{food:1,water:1},available:{food:1,water:1}}};
 const seen=[];await chooseOriginJourney(f.v,{history:f.h,preview:async x=>{seen.push(x);return {ok:true,duration:10}},allows:strongClanAllows,expeditionRations});assert.ok(!seen.some(x=>x.kind==='basket'),'do not spend on a purchase that adds no net rations');
});
test('actual basket duration and daily needs: one unit is a fixed point, two increase the reserve',async()=>{
 const {makeMacroWorld}=await import('./fixtures/macro-scenario.mjs'),{createCampaign}=await import('./engine/integral-engine.mjs'),{totals}=await import('./engine/integral-world.mjs');
 const {world}=makeMacroWorld({namedPerClan:128}),a=world.actors.p,site=world.locality.sites[a.site],before=totals(world);
 for(const k of ['food','water']){site.stock[k]+=a.inventory[k]-149;a.inventory[k]=149;}assert.deepEqual(totals(world),before);
 const raw=createCampaign({world,prologueYears:0,ruleset:'dynasty-livelihood-clans-v1',wideLedger:true}).saveJSON();
 for(const n of [1,2]){
  const g=createCampaign({saveJSON:raw}),p=g.controller('p'),q=g.controller('q'),x={kind:'basket',food:n,water:n},pre=p.preview(x);
  assert.ok(pre.ok);assert.equal(pre.duration,1);assert.ok(p.submit(x,p.view().revision,'own-basket').ok);
  assert.ok(q.submit({kind:'live',days:1},q.view().revision,'other-day').ok);
  const actor=p.view().world.actor;assert.equal(actor.inventory.food,148+n);assert.equal(actor.inventory.water,148+n);assert.equal(p.view().day,1);
 }
});
