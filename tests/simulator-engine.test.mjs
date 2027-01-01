import assert from 'node:assert/strict';
import test from 'node:test';
import {newGame,command,advance,getPlayer,serialize,deserialize,HOURS_PER_YEAR} from '../simulator/engine.mjs';
import {findPath,passable,GOODS} from '../simulator/world.mjs';

const init=(seed=42,profileId='xianxia')=>newGame({seed,profileId,name:'Andarilho'});
const site=(s,id)=>s.world.sites.find(x=>x.id===id);
const player=s=>getPlayer(s);
const snap=s=>serialize(s);
const humans=s=>s.actors.filter(a=>a.id!=='player'&&a.role!=='beast'&&a.alive);
const totals=s=>Object.fromEntries(GOODS.map(k=>[k,s.world.sites.reduce((n,x)=>n+x.stock[k],0)+
  s.actors.reduce((n,a)=>n+a.inventory[k],0)+s.estate[k]]));
function ledger(s,start) {
  const now=totals(s);
  for(const k of GOODS)assert.equal(now[k],start[k]+s.metrics.created[k]-s.metrics.consumed[k],k+' conservation');
}
function valid(s){assert.deepEqual(deserialize(serialize(s)),s);}
function order(s,cmd){
  const result=command(s,cmd);
  assert.equal(result.ok,true,JSON.stringify(cmd)+': '+result.message);
}
function reject(s,cmd){const before=snap(s);assert.equal(command(s,cmd).ok,false);assert.equal(snap(s),before);}
function finish(s,cmd,limit=120){
  order(s,cmd);
  const id=player(s).job.id;
  for(let i=0;i<limit&&player(s).job?.id===id;i++)advance(s,1);
  assert.notEqual(player(s).job?.id,id,'task did not finish');
  const done=s.events.find(e=>e.jobId===id&&e.kind==='job-complete');
  assert.ok(done,'job '+id+' failed: '+JSON.stringify(s.events.filter(e=>e.jobId===id).slice(-1)));
  valid(s);return done;
}
function recover(s){
  if(player(s).hunger>=48&&player(s).inventory.food>0)finish(s,{type:'eat'});
  if(player(s).energy<=32)finish(s,{type:'rest'});
}
function task(s,cmd){recover(s);return finish(s,cmd);}
function manual(s){order(s,{type:'autopilot',enabled:false});return s;}

test('seed determinism, real actors and movement follows tiles rather than teleporting',()=>{
  const s=manual(init()), twin=manual(init());
  assert.deepEqual(s,twin);
  assert.equal(humans(s).length,24);
  const p=player(s),target=site(s,'village-east'),before={x:p.x,y:p.y};
  const blocked=s.world.tiles.findIndex(t=>t==='mountain');
  reject(s,{type:'move',x:blocked%s.world.width,y:Math.floor(blocked/s.world.width)});
  const route=findPath(s.world,p.x,p.y,target.x,target.y);
  assert.ok(route.length>4);
  const bag={...p.inventory},time=s.time;
  order(s,{type:'move',x:target.x,y:target.y});
  assert.equal(s.time,time);assert.deepEqual({x:p.x,y:p.y},before);assert.deepEqual(p.inventory,bag);
  advance(s,1);
  assert.notDeepEqual({x:p.x,y:p.y},before);
  assert.ok(route.slice(0,4).some(x=>x.x===p.x&&x.y===p.y));
  assert.equal(passable(s.world,p.x,p.y),true);
  assert.notDeepEqual({x:p.x,y:p.y},{x:target.x,y:target.y});
  order(s,{type:'cancel'});assert.equal(p.job,null);
  const pos={x:p.x,y:p.y};advance(s,2);assert.deepEqual({x:p.x,y:p.y},pos);
  valid(s);
});

test('gather is causal, resource-limited, and cancellation stops repeating work',()=>{
  const s=manual(init()),p=player(s),farm=site(s,'farm'),before=p.inventory.food;
  const depleted=structuredClone(s);site(depleted,'farm').stock.food=0;
  reject(depleted,{type:'gather',siteId:'farm',qty:3});
  reject(s,{type:'gather',siteId:'farm',qty:6}); // no tool ore
  reject(s,{type:'gather',siteId:'school'});
  order(s,{type:'gather',siteId:'farm',qty:3,repeat:true});const id=p.job.id;
  assert.equal(p.inventory.food,before);
  while(p.job?.phase==='moving'){advance(s,1);assert.equal(p.inventory.food,before);}
  assert.equal(p.x,farm.x);assert.equal(p.y,farm.y);
  assert.equal(p.inventory.food,before);
  for(let i=0;i<5&&!s.events.some(e=>e.jobId===id&&e.kind==='job-complete');i++)advance(s,1);
  const e=s.events.find(x=>x.jobId===id&&x.kind==='job-complete');
  assert.equal(e.effects.inventoryDelta.food,3);assert.equal(e.effects.stockDelta.food,-3);
  assert.equal(p.inventory.food,before+3);
  assert.ok(p.job?.repeat&&p.job.id!==id);
  order(s,{type:'cancel'});const food=p.inventory.food;advance(s,5);assert.equal(p.inventory.food,food);
  valid(s);
});

test('market trades transfer actual coins and stock; craft consumes actual inputs',()=>{
  const s=manual(init()),p=player(s),start=totals(s);
  for(const [item,qty] of [['herbs',2],['ore',1]]){
    const e=task(s,{type:'trade',siteId:'market',item,qty,direction:'buy'});
    assert.equal(e.effects.inventoryDelta[item],qty);
    assert.equal(e.effects.stockDelta[item],-qty);
    assert.equal(e.effects.inventoryDelta.coins,-e.effects.stockDelta.coins);
    assert.ok(e.effects.inventoryDelta.coins<0);
  }
  const c=task(s,{type:'craft',siteId:'workshop'});
  assert.equal(c.effects.inventoryDelta.herbs,-2);assert.equal(c.effects.inventoryDelta.ore,-1);
  assert.equal(c.effects.inventoryDelta.remedies,1);
  assert.equal(p.x,site(s,'workshop').x);
  const sell=task(s,{type:'trade',siteId:'village-east',item:'remedies',qty:1,direction:'sell'});
  assert.equal(sell.effects.inventoryDelta.remedies,-1);assert.equal(sell.effects.stockDelta.remedies,1);
  assert.equal(sell.effects.inventoryDelta.coins,-sell.effects.stockDelta.coins);
  ledger(s,start);
});

test('distinct paths ascend through actual training, materials and trips',()=>{
  const x=manual(init(7,'xianxia'));
  task(x,{type:'trade',siteId:'market',item:'herbs',qty:2,direction:'buy'});
  for(let i=0;i<2;i++)task(x,{type:'train',siteId:'sanctum'});
  for(let i=0;i<2;i++)task(x,{type:'study',siteId:'sanctum'});
  const advanceX=task(x,{type:'advance',siteId:'sanctum'});
  assert.equal(player(x).progress.rank,1);assert.equal(advanceX.effects.inventoryDelta.herbs,-1);
  const y=manual(init(7,'xuanhuan'));
  for(let i=0;i<4;i++)task(y,{type:'train',siteId:'school'});
  task(y,{type:'trade',siteId:'market',item:'ore',qty:2,direction:'buy'});
  const advanceY=task(y,{type:'advance',siteId:'workshop'});
  assert.equal(player(y).progress.rank,1);assert.equal(advanceY.effects.inventoryDelta.ore,-1);
  assert.notDeepEqual(player(x).progress,player(y).progress);
});

test('lethal attack completes once and other pursuers cancel; profile styles have real costs',()=>{
  // Controlled adjacency/HP fixture, not claimed as a naturally played duel.
  for(const profile of ['xianxia','xuanhuan']){
    const s=manual(init(42,profile)),p=player(s),target=humans(s)[0];target.auto=false;target.x=p.x;target.y=p.y;
    target.health=1;
    if(profile==='xianxia')p.progress.insight=4;else {p.progress.body=6;p.inventory.ore=1;}
    const style=profile==='xianxia'?'pulse':'impact';
    reject(s,{type:'attack',targetId:target.id,style:profile==='xianxia'?'impact':'pulse'});
    order(s,{type:'attack',targetId:target.id,style});
    const id=p.job.id;
    assert.equal(target.health,1);
    advance(s,1);
    assert.equal(target.alive,false);assert.equal(target.health,0);
    const terminal=s.events.filter(e=>e.jobId===id&&['job-complete','job-failed','job-cancelled'].includes(e.kind));
    assert.equal(terminal.length,1);assert.equal(terminal[0].kind,'job-complete');
    if(profile==='xuanhuan')assert.equal(s.metrics.consumed.ore,1);
    assert.ok((target.relations[p.id]??0)<0);
    valid(s);
  }
});

test('30 days without user actions: autonomous work, movement, hunger, learning, and exact replay',()=>{
  const a=init(77,'xianxia'),b=init(77,'xianxia'),start=totals(a);
  advance(a,720);
  for(let i=0;i<30;i++)advance(b,24);
  assert.deepEqual(a,b);
  assert.ok(a.metrics.npcMoves>1000);
  assert.ok(a.metrics.npcGathers>0&&a.metrics.npcTrades>0&&a.metrics.npcMeals>0&&a.metrics.npcPractices>0);
  assert.ok(humans(a).length>=20);
  assert.ok(a.events.some(e=>e.time<=24)&&a.events.some(e=>e.time>=696));
  ledger(a,start);valid(a);
});

test('six year-long worlds maintain hunger, bidirectional recent trade and material ledger',()=>{
  for(const seed of [1,42,99])for(const profile of ['xianxia','xuanhuan']){
    const s=init(seed,profile),start=totals(s);
    advance(s,HOURS_PER_YEAR);
    assert.ok(humans(s).length>=20,seed+' '+profile);
    assert.equal(humans(s).filter(a=>a.hunger>=90).length,0,seed+' '+profile);
    const trades=s.events.filter(e=>e.time>HOURS_PER_YEAR-744&&e.kind==='job-complete'&&e.type==='trade');
    assert.ok(trades.some(e=>e.effects.inventoryDelta.coins>0),seed+' '+profile+' sells');
    assert.ok(trades.some(e=>e.effects.inventoryDelta.coins<0),seed+' '+profile+' buys');
    assert.ok(s.history.count>0);
    assert.ok(s.actors.filter(a=>a.alive&&a.id!=='player'&&a.role==='cultivator').every(a=>a.progress.rank>0),seed+' '+profile+' cultivators advance');
    ledger(s,start);valid(s);
  }
});

test('hourly save after combat and movement remains valid; malformed saves and time rejected',()=>{
  for(const seed of [42,77]){
    const s=manual(init(seed));
    order(s,{type:'train',siteId:'sanctum'});
    for(let i=0;i<36;i++){advance(s,1);valid(s);}
  }
  const s=manual(init(88)),before=snap(s);
  for(const amount of [-1,0.5,Infinity,438001])assert.throws(()=>advance(s,amount));
  assert.equal(snap(s),before);
  for(const alter of [
    x=>x.actors[0].inventory.food=-1,x=>x.actors[0].x=-8,x=>x.actors[0].progress.rank=99,
    x=>x.world.tiles[0]='void',x=>x.world.sites[0].stock.coins=999999999,
    x=>x.actors[1].id='player',x=>x.events[0].id=9,x=>x.metrics.queued=9,
    x=>x.actors[0].lastLodging=999,x=>x.version=1,
  ]){
    const corrupt=structuredClone(s);alter(corrupt);assert.throws(()=>deserialize(serialize(corrupt)));
  }
  order(s,{type:'move',x:site(s,'village-east').x,y:site(s,'village-east').y});
  const corrupt=structuredClone(s);corrupt.actors[0].job.path[0].x=-1;assert.throws(()=>deserialize(serialize(corrupt)));
});

test('death and successor transfer to a living person at the existing location, not reset',()=>{
  const s=manual(init(18)),start=totals(s);
  advance(s,200);assert.equal(player(s).alive,false);
  reject(s,{type:'move',x:1,y:1});
  const heir=humans(s)[0],pos={x:heir.x,y:heir.y},identity=heir.personId,year=s.time;
  order(s,{type:'successor',targetId:heir.id});
  assert.equal(s.time,year);assert.equal(player(s).personId,identity);
  assert.deepEqual({x:player(s).x,y:player(s).y},pos);
  assert.equal(s.lineage.length,1);assert.equal(s.metrics.successions,1);
  ledger(s,start);valid(s);
});
