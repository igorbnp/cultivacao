import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,getPlayer,command,advance,serialize,deserialize} from '../simulator/engine.mjs';
import {explainPractice} from '../simulator/rules.mjs';
const routes={
  contemplation:{profileId:'xianxia',steps:[{type:'trade',siteId:'village-west',qty:1,item:'herbs',direction:'buy'},...Array.from({length:2},()=>({type:'train',siteId:'sanctum'})),...Array.from({length:2},()=>({type:'study',siteId:'sanctum'})),{type:'advance',siteId:'sanctum'}]},
  discipline:{profileId:'xianxia',steps:[...Array.from({length:3},()=>({type:'train',siteId:'school'})),{type:'study',siteId:'school'},{type:'advance',siteId:'sanctum'}]},
  forge:{profileId:'xuanhuan',steps:[{type:'gather',siteId:'farm',qty:3,item:'food'},{type:'gather',siteId:'farm',qty:3,item:'food'},{type:'trade',siteId:'market',item:'food',qty:4,direction:'sell'},{type:'trade',siteId:'market',qty:3,item:'ore',direction:'buy'},...Array.from({length:2},()=>({type:'train',siteId:'workshop'})),{type:'study',siteId:'workshop'},{type:'advance',siteId:'workshop'}]},
  cheapForge:{profileId:'xuanhuan',steps:[{type:'trade',siteId:'market',qty:1,item:'ore',direction:'buy'},...Array.from({length:2},()=>({type:'train',siteId:'school'})),...Array.from({length:3},()=>({type:'study',siteId:'school'})),{type:'advance',siteId:'workshop'}]}
};
function campaign(seed,route){
 const def=routes[route],s=newGame({seed,profileId:def.profileId,name:'Andarilho'});
 const origin=structuredClone(getPlayer(s));
 assert.equal(command(s,{type:'autopilot',enabled:false}).ok,true);
 const trace=[];let minHealth=100,minEnergy=100,maxHunger=0,totalCommands=0,maintenance=0;
 const observe=()=>{const p=getPlayer(s);minHealth=Math.min(minHealth,p.health);minEnergy=Math.min(minEnergy,p.energy);maxHunger=Math.max(maxHunger,p.hunger)};
 function go(cmd,need=false){
   const t=s.time,before=structuredClone(getPlayer(s));
   const r=command(s,cmd);
   totalCommands++;
   if(!r.ok)throw Error('rejected '+JSON.stringify(cmd)+': '+r.message);
   const jid=getPlayer(s).job?.id;
   if(jid==null)throw Error('missing job '+cmd.type);
   let cap=0;
   while(getPlayer(s).job?.id===jid&&cap++<200){
     advance(s,1);observe();assert.ok(getPlayer(s).alive,'player died on '+cmd.type);
   }
   assert.ok(cap<200,'job cap '+cmd.type);
   const ev=s.events.find(e=>e.jobId===jid&&['job-complete','job-failed','job-cancelled'].includes(e.kind));
   if(ev?.kind!=='job-complete')throw Error('job '+cmd.type+' ended with '+JSON.stringify(ev));
   assert.deepEqual(deserialize(serialize(s)),s,'roundtrip after '+cmd.type);
   const p=getPlayer(s);trace.push({type:cmd.type,site:cmd.siteId??null,hours:s.time-t,health:p.health,hunger:p.hunger,energy:p.energy,ore:p.inventory.ore,coins:p.inventory.coins,rank:p.progress.rank});
   if(need)maintenance++;
 }
 for(const cmd of def.steps){
   const p=getPlayer(s);
   if(p.hunger>=45&&p.inventory.food>0)go({type:'eat'},true);
   if(p.energy<30)go({type:'rest'},true);
   go(cmd);
 }
 const p=getPlayer(s);assert.equal(p.progress.rank,1,'rank failed');
 return {seed,route,hours:s.time,commands:totalCommands,maintenance,foodUsed:origin.inventory.food-p.inventory.food,
  coinDelta:p.inventory.coins-origin.inventory.coins,oreFinal:p.inventory.ore,health:p.health,hunger:p.hunger,energy:p.energy,
  minHealth,minEnergy,maxHunger,playerMoveTiles:s.metrics.moves-s.metrics.npcMoves,progress:p.progress,npcActions:s.metrics.npcCompleted};
}

const seeds=[1,42,9123,90210];
for(const seed of seeds)for(const route of Object.keys(routes)){
 test(`campaign: ${route} seed=${seed} reaches rank 1 through public actions`,()=>{
   const result=campaign(seed,route);
   assert.equal(result.health,100);
   assert.equal(result.progress.rank,1);
   assert.ok(result.hours>0&&result.hours<=100);
   assert.ok(result.npcActions>0);
   assert.ok(result.coinDelta<0,'the route uses actual resources');
 });
}
for(const seed of seeds){
 test(`control: sanctuary alone cannot advance (seed=${seed})`,()=>{
   const s=newGame({seed,profileId:'xianxia',name:'Contemplativo'});
   assert.equal(command(s,{type:'autopilot',enabled:false}).ok,true);
   const p=()=>getPlayer(s),site=()=>s.world.sites.find(x=>x.id==='sanctum');
   function go(type,repeat=false){
     const cmd={type,...(['train','study','advance'].includes(type)?{siteId:'sanctum'}:{}),...(repeat?{repeat:true}:{})};
     assert.equal(command(s,cmd).ok,true,JSON.stringify(cmd));
     let n=0;while(p().job&&n++<200){advance(s,1);assert.ok(p().alive)}
     assert.ok(n<200);
     assert.deepEqual(deserialize(serialize(s)),s);
   }
   function care(){if(p().hunger>=45){assert.ok(p().inventory.food>0);go('eat')}if(p().energy<35)go('rest')}
   while(p().progress.insight<5){care();go('study')}
   while(p().progress.power<12){care();go('train',true)}
   care();
   assert.ok(p().progress.power>=12);assert.ok(p().progress.insight>=5);
   assert.equal(p().inventory.herbs,0);assert.equal(p().progress.mastery,0);
   assert.deepEqual(explainPractice('xianxia',p(),site(),'advance').needed,{herbs:1});
   const before=structuredClone(p());
   const result=command(s,{type:'advance',siteId:'sanctum'});
   assert.equal(result.ok,false);assert.match(result.message,/erva/);
   assert.deepEqual(p(),before);assert.equal(p().progress.rank,0);
   assert.deepEqual(deserialize(serialize(s)),s);
 });
}
