/** Opt-in independent ecological/economic audit. Run: node tests/simulator-world-stress.mjs.
 * Uses only seeded public simulations. No fixture writes or external services.
 * Three regression seeds and ten disjoint holdout seeds per profile, plus a decade
 * in seed 42. Retained event window is 744 game hours (roughly one month).
 */
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {newGame,advance,HOURS_PER_YEAR,LIMITS,serialize} from '../simulator/engine.mjs';
import {GOODS} from '../simulator/world.mjs';

const profiles=['xianxia','xuanhuan'];
const regressions=[1,42,99];
const holdout=Array.from({length:10},(_,i)=>200+i);
const errors=[];
let assessments=0;
const started=performance.now();
const total=s=>Object.fromEntries(GOODS.map(k=>[k,s.estate[k]+s.actors.reduce((n,a)=>n+a.inventory[k],0)+s.world.sites.reduce((n,a)=>n+a.stock[k],0)]));
const humans=s=>s.actors.filter(a=>a.alive&&a.id!=='player'&&a.role!=='beast');
const assertGoal=(condition,id,message)=>{if(!condition)errors.push({id,message});};
function inspect(s,baseline,phase,seed,checkHours=72){
  const t=performance.now(),h=humans(s),hungry=new Set(h.filter(a=>a.hunger>=90).map(a=>a.id));
  const trades=s.events.filter(e=>e.kind==='job-complete'&&e.actorId!=='player'&&e.type==='trade');
  const productive=new Set(s.events.filter(e=>e.kind==='job-complete'&&e.actorId!=='player'&&['gather','trade','craft','train','study','advance'].includes(e.type)).map(e=>e.type));
  const year=s.time/HOURS_PER_YEAR,id=`${phase}/${s.profileId}/${seed}/${s.time}`;
  const report={id,year,time:s.time,alive:h.length,playerAlive:s.actors.find(a=>a.id==='player').alive,
    hungry:hungry.size,buys:trades.filter(e=>e.effects.inventoryDelta.coins<0).length,
    sells:trades.filter(e=>e.effects.inventoryDelta.coins>0).length,productive:[...productive].sort(),
    ranks:h.filter(a=>['cultivator','scholar'].includes(a.role)).map(({id,role,progress})=>({id,role,rank:progress.rank})),
    market:s.world.sites.filter(x=>['market','village'].includes(x.kind)).map(({id,stock})=>({id,stock:{...stock}})),
    archive:{count:s.history.count,first:s.history.firstTime,last:s.history.lastTime,estate:{...s.estate}},
    population:{migrations:s.metrics.migrations,deaths:s.metrics.deaths,migrationPool:s.migrationPool},
    aggregateTrades:s.metrics.npcTrades,eventsRetained:s.events.length,saveChars:serialize(s).length};
  for(let n=0;n<checkHours;n++){
    advance(s,1);
    for(const id of hungry){const a=s.actors.find(a=>a.id===id);if(!a?.alive||a.hunger<90)hungry.delete(id);}
  }
  report.hungry72=hungry.size;
  const end=total(s);
  report.ledger=Object.fromEntries(GOODS.map(k=>[k,end[k]-baseline[k]-s.metrics.created[k]+s.metrics.consumed[k]]));
  report.inspectMs=Math.round(performance.now()-t);
  assessments++;
  assertGoal(h.length>=20,id,'fewer than 20 living NPCs');
  assertGoal(report.playerAlive,id,'idle player died under normal resource conditions');
  assertGoal(report.hungry72===0,id,'persistent starvation in accessible normal world');
  assertGoal(report.buys>0&&report.sells>0,id,'no bidirectional commerce in retained month');
  assertGoal(Object.values(report.ledger).every(v=>v===0),id,'conservation mismatch');
  assertGoal(report.saveChars<=LIMITS.saveChars,id,'save exceeds advertised cap');
  // Progression must not be vacuous: both represented academic roles should
  // have at least one actual breakthrough after a full year. Rank-ceiling
  // characters need not keep practicing solely to inflate activity counts.
  if(year>=1)for(const role of ['cultivator','scholar']){
    const members=report.ranks.filter(a=>a.role===role);
    if(members.length)assertGoal(members.some(a=>a.rank>0),id,`${role} never achieved a breakthrough`);
  }
  console.log(JSON.stringify(report));
}
for(const profileId of profiles)for(const seed of [...regressions,...holdout]){
  const s=newGame({seed,profileId}),baseline=total(s);
  for(const horizon of regressions.includes(seed)?[720,HOURS_PER_YEAR]:[HOURS_PER_YEAR]){
    const t=performance.now();advance(s,horizon-s.time);
    console.log(JSON.stringify({phase:'advance',profileId,seed,horizon,ms:Math.round(performance.now()-t)}));
    inspect(s,baseline,regressions.includes(seed)?'regression':'holdout',seed);
  }
}
for(const profileId of profiles){
  const seed=42,s=newGame({seed,profileId}),baseline=total(s);
  for(let year=1;year<=10;year++){
    const t=performance.now();advance(s,HOURS_PER_YEAR*year-s.time);
    console.log(JSON.stringify({phase:'advance-decade',profileId,seed,year,ms:Math.round(performance.now()-t)}));
    inspect(s,baseline,'decade',seed);
  }
}
console.log(JSON.stringify({phase:'summary',assessments,errors,durationMs:Math.round(performance.now()-started)}));
assert.equal(errors.length,0,`${errors.length} stress goals failed; inspect JSON evidence above.`);
