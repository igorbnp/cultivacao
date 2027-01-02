import test from 'node:test';import assert from 'node:assert/strict';
import {rankSeriesResponse,chooseRivalWithSeries} from './series-rival-response.mjs';
function projection(){
 const actor='own',other='visitor',site='local',day=100,clan='own-clan',foreign='foreign-clan';
 return {day,revision:12,needsDecision:true,world:{actor:{id:actor,alive:true,faction:clan,travel:null,hp:100,maxHp:100,energy:100,inventory:{food:20,water:20,coin:50,materials:3,essence:3},skills:{cultivation:6,combat:6,craft:6}},site:{id:site},polity:{id:'local-polity'},actors:[{id:other,faction:foreign,rank:6,relation:-25}]},clans:{identity:{id:clan,leader:actor}},society:{contacts:{[other]:{site}},institutions:[{id:clan,site,kind:'sect',status:'active',leader:actor}]},geopolitics:{incidents:[{id:'arrival',kind:'border-arrival',site,polity:'local-polity',visitor:other,clan:foreign,status:'admitted',credential:{id:'signed'},observedAt:10,asOf:day,orders:[]}],audiences:[]},civic:{petitions:[]},rivalrySeries:[{id:'series',site,from:other,to:actor,status:'offered',expiresAt:110,roundLimit:6,rounds:[]}]};
}
test('explicit received local admitted series: independent next own choice; no fresh challenge',()=>{
 const v=projection(),d=rankSeriesResponse(v);assert.deepEqual(d.action,{kind:'rivalry-series-round',offer:'series',round:1,stance:'guard'});
 v.rivalrySeries[0].status='active';v.rivalrySeries[0].rounds=[{round:1}];assert.equal(rankSeriesResponse(v).action.round,2);
 v.rivalrySeries=[];assert.equal(rankSeriesResponse(v),null);
});
test('decline absent or stale evidence, pact, insufficient condition or unknown participant; no foreign series',()=>{
 const vetoes=[v=>v.geopolitics.incidents[0].status='inspection',v=>v.geopolitics.incidents[0].asOf=99,v=>delete v.geopolitics.incidents[0].credential,v=>v.world.actors=[],v=>v.society.contacts={},v=>v.world.actors[0].relation=0,v=>v.geopolitics.incidents[0].orders=[{status:'active'}],v=>v.geopolitics.audiences=[{site:'local',visitor:'visitor',host:'own',status:'active',endsAt:120}],v=>v.world.actor.hp=20,v=>v.world.actor.energy=5,v=>v.world.actor.inventory.food=0];
 for(const veto of vetoes){const v=projection();veto(v);assert.equal(rankSeriesResponse(v)?.action.kind,'withdraw-rivalry-series');}
 const unrelated=projection();unrelated.rivalrySeries[0].to='stranger';assert.equal(rankSeriesResponse(unrelated),null);
});
test('actual preview is sole authority; refused/stale round never implies consent, only scoped withdrawal or stop',async()=>{
 const v=projection(),seen=[],d=await chooseRivalWithSeries(v,{preview:async x=>{seen.push(x);return {ok:x.kind==='withdraw-rivalry-series',duration:1,reason:'independent preview'};}});
 assert.equal(d.action.kind,'withdraw-rivalry-series');assert.deepEqual(seen.map(x=>x.kind),['rivalry-series-round','withdraw-rivalry-series']);
 const stopped=await chooseRivalWithSeries(v,{preview:async()=>({ok:false,reason:'stale'})});assert.equal(stopped.status,'stopped');assert.equal(stopped.action,undefined);
});
