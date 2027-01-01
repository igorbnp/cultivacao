// Aceite independente da fatia vertical 0.2 (a base pública 0.1 continua intacta).
// Este arquivo testa efeitos públicos e contraprovas. Alterações artificiais de
// terreno/estoque servem SOMENTE ao oráculo A/B, nunca para reivindicar progresso.
import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createWorld,findPath,passable} from '../simulator/world.mjs';

const GOODS=['food','herbs','ore','remedies','coins'];
const POS = a => ({x:a.x,y:a.y});
const distance=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
const site=(world,id)=>world.sites.find(s=>s.id===id);
const BVE = n=>Number.isSafeInteger(n)&&n>=0;

function assertRoute(world,from,to,path) {
  assert(Array.isArray(path),'rota esperada não encontrada');
  let previous=POS(from);
  for(const step of path){
    assert.equal(distance(step,previous),1,'deslocamento não cardinal/teleporte');
    assert(passable(world,step.x,step.y),'rota atravessa terreno proibido');
    previous=step;
  }
  assert.deepEqual(previous,POS(to));
}

test('mapa determinístico e recursos finitos em sites não sobrepostos',()=>{
  for(const seed of [0,1,42,0xffffffff]){
    const w=createWorld(seed,'xianxia'),same=createWorld(seed,'xianxia');
    assert.deepEqual(w,same);
    assert.equal(w.tiles.length,w.width*w.height);
    assert(w.width>0&&w.height>0);
    assert(new Set(w.sites.map(s=>s.id)).size===w.sites.length);
    assert(new Set(w.sites.map(s=>s.x+':'+s.y)).size===w.sites.length);
    assert(w.sites.length>=10,'faltam os locais funcionais contratados');
    for(const s of w.sites){
      assert(passable(w,s.x,s.y),'site sobre obstáculo: '+s.id);
      for(const key of GOODS){
        assert(BVE(s.stock[key]),s.id+': estoque inválido '+key);
        assert(BVE(s.capacity[key]),s.id+': capacidade inválida '+key);
        assert(s.stock[key]<=s.capacity[key],s.id+': estoque superior à capacidade');
      }
    }
  }
  assert.notDeepEqual(createWorld(42,'xianxia'),createWorld(43,'xianxia'));
});

test('trajeto real cardinal: obstrução contrafactual muda conectividade sem editar mundo original',()=>{
  const w=createWorld(42,'xianxia'),from=site(w,'village-west'),to=site(w,'village-east');
  assert(from&&to);
  const path=findPath(w,from.x,from.y,to.x,to.y);
  assertRoute(w,from,to,path);
  assert.deepEqual(findPath(w,from.x,from.y,from.x,from.y),[]);
  const snapshot=JSON.stringify(w);
  const blocked=structuredClone(w);
  const cut=Math.floor((from.x+to.x)/2);
  assert(cut>Math.min(from.x,to.x)&&cut<Math.max(from.x,to.x));
  for(let y=0;y<blocked.height;y++)blocked.tiles[y*blocked.width+cut]='mountain';
  assert.equal(findPath(blocked,from.x,from.y,to.x,to.y),null,'barreira completa não impediu viagem');
  assert.equal(JSON.stringify(w),snapshot,'consulta ou contraprova alterou o mundo original');
  assert.deepEqual(findPath(w,from.x,from.y,to.x,to.y),path);
});

import {newGame,command,advance,serialize,deserialize,getPlayer} from '../simulator/engine.mjs';
const makeGame=(seed=42,profileId='xianxia')=>newGame({seed,profileId,name:'Personagem de Aceite'});
const activeHumans=s=>s.actors.filter(a=>a.id!=='player'&&a.role!=='beast');
const totalGood=(s,k)=>s.actors.reduce((n,a)=>n+a.inventory[k],0)+s.world.sites.reduce((n,site)=>n+site.stock[k],0)+(s.estate?.[k]??0);
const totalCoins=s=>totalGood(s,'coins');

function accept(s,cmd) {
  const result=command(s,cmd);
  assert.equal(result?.ok,true,JSON.stringify(cmd)+': '+result?.message);
  return result;
}
function reject(s,cmd){
  const before=serialize(s),result=command(s,cmd);
  assert.equal(result?.ok,false,'Comando deveria ser recusado: '+JSON.stringify(cmd));
  assert.equal(serialize(s),before,'Recusa alterou estado: '+JSON.stringify(cmd));
}
function invariant(s) {
  assert(BVE(s.time));
  assert(new Set(s.actors.map(a=>a.id)).size===s.actors.length,'IDs de atores duplicados');
  for(const a of s.actors){
    assert(typeof a.id==='string'&&a.id.length>0);
    assert(typeof a.name==='string');
    assert(Number.isFinite(a.age)&&a.age>=0);
    assert(BVE(a.ageHours));
    assert(Number.isFinite(a.health)&&a.health>=0);
    assert(Number.isFinite(a.hunger)&&a.hunger>=0&&a.hunger<=100);
    assert(Number.isFinite(a.energy)&&a.energy>=0&&a.energy<=100);
    assert(Number.isInteger(a.x)&&Number.isInteger(a.y)&&passable(s.world,a.x,a.y),'ator fora de terreno permitido: '+a.id);
    for(const key of GOODS)assert(BVE(a.inventory[key]),a.id+': recurso inválido '+key);
    if(a.alive===false)assert.equal(a.job,null,'ator morto mantém tarefa');
    if(a.job!==null){
      assert(['moving','working'].includes(a.job.phase));
      assert(Array.isArray(a.job.path));
      let last=POS(a);
      for(const step of a.job.path){
        assert.equal(distance(last,step),1,'tarefa contém teleporte: '+a.id);
        assert(passable(s.world,step.x,step.y));last=step;
      }
    }
  }
  for(const p of s.world.sites)for(const key of GOODS){
    assert(BVE(p.stock[key])&&p.stock[key]<=p.capacity[key],p.id+': estoque inválido '+key);
  }
  assert.equal(new Set(s.events.map(e=>e.id)).size,s.events.length,'IDs de eventos duplicados');
  for(let i=0;i<s.events.length;i++){
    const e=s.events[i];
    assert(BVE(e.time)&&e.time<=s.time);
    if(i)assert(s.events[i-1].time<=e.time,'eventos fora de ordem');
  }
}
function step(s,h=1) {
  const start=s.time;
  const result=advance(s,h);
  assert(result===s,'advance precisa devolver o mesmo estado mutado');
  assert.equal(s.time,start+h,'relógio não avançou intervalo contratado');
}
function saveRoundTrip(s){
  const text=serialize(s),restored=deserialize(text);
  assert.deepEqual(restored,s,'estado mudou em ida e volta do save');
  assert.equal(serialize(restored),text);
  return restored;
}
function completeJob(s,{limit=250,checkMove=true}={}){
  let n=0;
  while(getPlayer(s).job!==null){
    assert(n++<limit,'tarefa sem resolução: '+JSON.stringify(getPlayer(s).job));
    const before=POS(getPlayer(s));step(s);
    if(checkMove)assert(distance(before,getPlayer(s))<=4,'deslocamento maior que orçamento de quatro células/hora');
    assert(getPlayer(s).alive!==false,'jogador morreu na tarefa de teste');
  }
  return n;
}
function walkTo(s,dest) {
  if(distance(getPlayer(s),dest)===0)return 0;
  accept(s,{type:'move',x:dest.x,y:dest.y});
  const duration=completeJob(s);
  assert.deepEqual(POS(getPlayer(s)),POS(dest),'destino não alcançado');
  return duration;
}

test('partida 0.2 cria >=24 NPCs humanos identificáveis, estado determinístico e sem coleta gratuita',()=>{
  const a=makeGame(),b=makeGame();
  invariant(a);assert.deepEqual(a,b);
  assert(activeHumans(a).length>=24,'NPCs insuficientes para o escopo');
  const player=getPlayer(a);
  assert.equal(player.id,'player');assert(player.alive);
  assert.notDeepEqual(makeGame(99).world,a.world);
  saveRoundTrip(a);
  reject(a,{type:'not-a-command'});
  reject(a,{type:'move',x:-1,y:-1});
  reject(a,{type:'move',x:1.5,y:2});
  reject(a,{type:'trade',siteId:'missing',item:'food',qty:1,direction:'buy'});
  const before=serialize(a);step(a,0);assert.equal(serialize(a),before);
  assert.throws(()=>advance(a,-1));
  assert.equal(serialize(a),before);
  assert.throws(()=>advance(a,0.5));
  assert.equal(serialize(a),before);
});

test('destino é uma tarefa física cancelável, sem teleportar ou adiantar o relógio',()=>{
  const s=makeGame(),start=POS(getPlayer(s)),time=s.time;
  const dest=site(s.world,'village-east');
  const route=findPath(s.world,start.x,start.y,dest.x,dest.y);
  assert(route&&route.length>=3);
  const isolated=structuredClone(s);
  const cut=Math.floor((start.x+dest.x)/2);
  for(let y=0;y<isolated.world.height;y++)isolated.world.tiles[y*isolated.world.width+cut]='mountain';
  assert.equal(findPath(isolated.world,start.x,start.y,dest.x,dest.y),null);
  reject(isolated,{type:'move',x:dest.x,y:dest.y});
  accept(s,{type:'move',x:dest.x,y:dest.y});
  assert.deepEqual(POS(getPlayer(s)),start);
  assert.equal(s.time,time);
  assert.equal(getPlayer(s).job.type,'move');
  step(s);
  const partial=POS(getPlayer(s));
  let budget=4,expected=start;
  for(const tile of route){
    const t=s.world.tiles[tile.y*s.world.width+tile.x],cost=t==='road'?1:t==='forest'?3:2;
    if(cost>budget)break;
    budget-=cost;expected=tile;
  }
  assert.deepEqual(partial,expected,'primeira hora não percorreu prefixo válido/custo de terreno');
  assert(distance(start,partial)>0&&distance(start,partial)<=4);
  accept(s,{type:'cancel'});
  assert.equal(getPlayer(s).job,null);
  assert.deepEqual(POS(getPlayer(s)),partial);
  walkTo(s,dest);
  const impossible=s.world.tiles.findIndex(tile=>tile==='water'||tile==='mountain');
  assert(impossible>=0);
  reject(s,{type:'move',x:impossible%s.world.width,y:Math.floor(impossible/s.world.width)});
  invariant(s);
});

test('guardar e retomar durante deslocamento preserva rota, agenda e RNG; partições iguais',()=>{
  const s=makeGame(123),dest=site(s.world,'village-east');
  accept(s,{type:'move',x:dest.x,y:dest.y});step(s);
  assert(getPlayer(s).job,'viagem já terminou antes do save');
  const restored=saveRoundTrip(s);
  step(s,96);
  for(const h of [1,3,24,17,51])step(restored,h);
  assert.deepEqual(restored,s,'partições temporais ou reload alteraram trajetória');
  invariant(s);
  const valid=serialize(s);
  assert.throws(()=>deserialize(valid.slice(0,-2)));
  for(const mutate of [
    x=>x.version=99,
    x=>x.time=-1,
    x=>x.world.tiles.pop(),
    x=>x.actors[0].x=-1,
    x=>x.actors[0].health=-1,
    x=>x.actors[0].inventory.food=-1,
    x=>x.actors[1].id=x.actors[0].id
  ]){
    const wrong=JSON.parse(valid);mutate(wrong);
    assert.throws(()=>deserialize(JSON.stringify(wrong)));
    assert.equal(serialize(s),valid);
  }
});

const actAt=(s,type,siteId,extra={})=>{
  const before=structuredClone(getPlayer(s).inventory),progress=structuredClone(getPlayer(s).progress),now=s.time;
  accept(s,{type,siteId,...extra});
  assert.equal(s.time,now,'enfileirar não pode adiantar o tempo');
  assert.deepEqual(getPlayer(s).inventory,before,'enfileirar produziu/consumiu recursos antes do trabalho');
  assert.deepEqual(getPlayer(s).progress,progress,'enfileirar deu bônus de cultivo instantâneo');
  const elapsed=completeJob(s);
  assert(elapsed>0,'trabalho não tem duração física');
  return elapsed;
};

test('coleta depende de estoque real, com deslocamento e contrafactual de fonte exaurida',()=>{
  const s=makeGame(42);
  const farm=site(s.world,'farm');
  const initial=POS(getPlayer(s)),inventory=getPlayer(s).inventory.food;
  assert(distance(initial,farm)>0);
  accept(s,{type:'gather',siteId:farm.id,item:'food',qty:1});
  assert.deepEqual(POS(getPlayer(s)),initial);
  assert.equal(getPlayer(s).inventory.food,inventory);
  assert(completeJob(s)>0);
  assert.deepEqual(POS(getPlayer(s)),POS(farm));
  assert(getPlayer(s).inventory.food>inventory,'coleta não transferiu qualquer comida');
  const gatherEvent=s.events.findLast(e=>e.actorId==='player'&&e.kind==='job-complete'&&e.type==='gather');
  assert.equal(gatherEvent.effects.inventoryDelta.food,1);
  assert.equal(gatherEvent.effects.stockDelta.food,-1);
  assert.equal(gatherEvent.siteId,farm.id);
  const available=saveRoundTrip(s);
  const empty=structuredClone(available),source=site(empty.world,farm.id);
  // Fixture explicitamente isolada: nenhuma regeneração pode criar comidas
  // de uma fonte cuja capacidade foi reduzida a zero.
  source.stock.food=0;source.capacity.food=0;
  const stockedInv=getPlayer(available).inventory.food,emptyInv=getPlayer(empty).inventory.food;
  actAt(available,'gather',farm.id,{item:'food',qty:1});
  assert(getPlayer(available).inventory.food>stockedInv);
  const result=command(empty,{type:'gather',siteId:farm.id,item:'food',qty:1});
  if(result.ok)completeJob(empty);
  assert.equal(getPlayer(empty).inventory.food,emptyInv,'fonte exaurida criou comidas');
  invariant(available);
});

test('comércio e fabricação transferem recursos só após tarefas físicas, sem criar moeda',()=>{
  const s=makeGame(123),market=site(s.world,'market'),workshop=site(s.world,'workshop');
  walkTo(s,market);
  const initial=structuredClone(getPlayer(s).inventory),initialMoney=totalCoins(s);
  reject(s,{type:'trade',siteId:'market',item:'herbs',qty:0,direction:'buy'});
  reject(s,{type:'trade',siteId:'market',item:'ore',qty:-1,direction:'sell'});
  actAt(s,'trade','market',{item:'herbs',qty:2,direction:'buy'});
  assert.equal(getPlayer(s).inventory.herbs,initial.herbs+2);
  assert(getPlayer(s).inventory.coins<initial.coins);
  const buy=s.events.findLast(e=>e.actorId==='player'&&e.kind==='job-complete'&&e.type==='trade');
  assert.equal(buy.effects.inventoryDelta.herbs,2);
  assert.equal(buy.effects.stockDelta.herbs,-2);
  assert.equal(buy.effects.stockDelta.coins,-buy.effects.inventoryDelta.coins);
  assert.deepEqual({x:buy.x,y:buy.y},POS(market));
  const money=getPlayer(s).inventory.coins;
  actAt(s,'trade','market',{item:'herbs',qty:1,direction:'sell'});
  assert.equal(getPlayer(s).inventory.herbs,initial.herbs+1);
  assert(getPlayer(s).inventory.coins>money);
  assert(getPlayer(s).inventory.coins<initial.coins,'troca de ida/volta imprimiu moeda');
  assert.equal(totalCoins(s),initialMoney,'comércio/atividade concomitante criou ou destruiu moeda sem transferência');
  while(getPlayer(s).inventory.herbs<2)actAt(s,'trade','market',{item:'herbs',qty:1,direction:'buy'});
  while(getPlayer(s).inventory.ore<1)actAt(s,'trade','market',{item:'ore',qty:1,direction:'buy'});
  walkTo(s,workshop);
  const beforeCraft=structuredClone(getPlayer(s).inventory);
  actAt(s,'craft','workshop');
  assert.equal(getPlayer(s).inventory.herbs,beforeCraft.herbs-2);
  assert.equal(getPlayer(s).inventory.ore,beforeCraft.ore-1);
  assert.equal(getPlayer(s).inventory.remedies,beforeCraft.remedies+1);
  assert(getPlayer(s).progress.mastery>0);
  invariant(s);saveRoundTrip(s);
});

test('24+ NPCs agem durante 30 dias sem comando humano e o mundo muda materialmente',()=>{
  const s=makeGame(77),start=structuredClone(s),seen=new Map(),movers=new Set(),changedInventories=new Set();
  const initIds=new Set(activeHumans(start).map(a=>a.id)),begin=performance.now();
  for(let day=0;day<30;day++){
    const before=new Map(s.actors.map(a=>[a.id,{pos:POS(a),stock:JSON.stringify(a.inventory)}]));
    step(s,24);invariant(s);
    for(const event of s.events)seen.set(event.id,event);
    for(const actor of s.actors){
      if(!initIds.has(actor.id))continue;
      const old=before.get(actor.id);
      if(old&&distance(old.pos,actor)>0)movers.add(actor.id);
      if(old&&JSON.stringify(actor.inventory)!==old.stock)changedInventories.add(actor.id);
    }
    if(day%5===0)saveRoundTrip(s);
  }
  assert.equal(s.time-start.time,720);
  assert.equal(totalCoins(s),totalCoins(start),'economia autônoma não conservou moeda');
  for(const key of GOODS){
    const expected=totalGood(start,key)+s.metrics.created[key]-s.metrics.consumed[key];
    assert.equal(totalGood(s,key),expected,'ledger global divergente para '+key);
  }
  assert.notDeepEqual(s.world.sites.map(x=>x.stock),start.world.sites.map(x=>x.stock));
  assert(movers.size>=12,'menos de metade dos NPCs originais se deslocou em 30 dias');
  assert(changedInventories.size>=6,'inventários de NPCs são essencialmente estáticos');
  const terminal=[...seen.values()].filter(e=>e.jobId&&['job-complete','job-failed','job-cancelled'].includes(e.kind));
  assert.equal(new Set(terminal.map(e=>e.jobId)).size,terminal.length,'trabalho terminou mais de uma vez durante 30 dias');
  const npcEvents=[...seen.values()].filter(e=>initIds.has(e.actorId));
  const completions=npcEvents.filter(e=>e.kind==='job-complete');
  assert(completions.length>=12,'NPCs só recebem ordens, mas não completam tarefas');
  const causal=completions.filter(e=>e.effects);
  assert(causal.some(e=>e.type==='gather'&&Object.values(e.effects.inventoryDelta??{}).some(n=>n>0)));
  assert(causal.some(e=>e.type==='trade'&&e.effects.inventoryDelta?.coins!==undefined));
  assert(causal.some(e=>e.type==='eat'&&e.effects.inventoryDelta?.food===-1));
  assert(causal.some(e=>['train','study','advance'].includes(e.type)&&Object.values(e.effects.progressDelta??{}).some(n=>n>0)));
  assert(causal.some(e=>e.type==='craft'&&e.effects.inventoryDelta?.remedies===1));
  assert(activeHumans(s).some(a=>a.alive),'o mundo entrou em extinção total em 30 dias');
  saveRoundTrip(s);
  console.log('autonomia-30d',JSON.stringify({ms:performance.now()-begin,hours:720,humansAtStart:initIds.size,humansAlive:activeHumans(s).filter(a=>a.alive).length,movers:movers.size,stockChanges:changedInventories.size,npcEvents:npcEvents.length,completions:completions.length,bytes:Buffer.byteLength(serialize(s)),eventKinds:[...new Set(npcEvents.map(e=>e.kind))]}));
});

test('cada trabalho possui exatamente um terminal: regressão do golpe fatal seed77/h11',()=>{
  const s=makeGame(77);
  step(s,11);
  const terminal=s.events.filter(e=>e.jobId&&['job-complete','job-failed','job-cancelled'].includes(e.kind));
  assert.equal(new Set(terminal.map(e=>e.jobId)).size,terminal.length,'um trabalho terminou duas vezes');
  const active=s.actors.filter(a=>a.job!==null).length;
  assert.equal(s.metrics.queued,s.metrics.completed+s.metrics.failed+s.metrics.cancelled+active,'ledger das tarefas divergente');
  saveRoundTrip(s);
});

test('perigo físico interrompe coleta na floresta sem conceder recursos',()=>{
  // A nova economia altera a agenda dos animais: seed0 ainda reproduz o perigo.
  const s=makeGame(0),before=getPlayer(s).inventory.herbs;
  accept(s,{type:'gather',siteId:'grove',item:'herbs',qty:1});
  completeJob(s);
  assert.equal(getPlayer(s).inventory.herbs,before);
  assert(s.events.some(e=>e.actorId==='player'&&e.kind==='job-cancelled'&&e.type==='gather'));
  assert(s.events.some(e=>e.targetId==='player'&&e.kind==='job-complete'&&e.type==='attack'&&e.effects?.targetHealthDelta<0));
  assert(getPlayer(s).health<100);
});

function recover(s){
  if(getPlayer(s).hunger>40&&getPlayer(s).inventory.food>0)actAt(s,'eat',null);
  if(getPlayer(s).energy<50)actAt(s,'rest',null);
}
test('Xianxia: aprender e treinar escola fisicamente antes de ascender no santuário',()=>{
  const s=makeGame(123);
  reject(s,{type:'advance',siteId:'sanctum'});
  reject(s,{type:'train',siteId:'workshop'});
  walkTo(s,site(s.world,'school'));
  const tuition=getPlayer(s).inventory.coins;
  for(let i=0;i<3;i++){recover(s);actAt(s,'train','school');}
  assert.equal(getPlayer(s).inventory.coins,tuition-6);
  const lessons=s.events.filter(e=>e.actorId==='player'&&e.type==='train'&&e.kind==='job-complete');
  assert.equal(lessons.length,3);
  for(const e of lessons){assert.equal(e.effects.inventoryDelta.coins,-2);assert.equal(e.effects.stockDelta.coins,2);}
  actAt(s,'study','school');
  assert.equal(getPlayer(s).progress.rank,0);
  assert(getPlayer(s).progress.power>=12);
  assert(getPlayer(s).progress.insight>=4);
  recover(s);
  actAt(s,'advance','sanctum');
  assert.equal(getPlayer(s).progress.rank,1);
  assert(s.events.some(e=>e.actorId==='player'&&e.type==='advance'&&e.kind==='job-complete'&&e.effects?.progressDelta?.rank===1));
  saveRoundTrip(s);
});
test('Xuanhuan: escola e oficina exigem minério material antes do avanço',()=>{
  const s=makeGame(123,'xuanhuan');
  reject(s,{type:'train',siteId:'sanctum'});
  reject(s,{type:'advance',siteId:'sanctum'});
  walkTo(s,site(s.world,'school'));
  for(let i=0;i<2;i++)actAt(s,'train','school');
  for(let i=0;i<3;i++){recover(s);actAt(s,'study','school');}
  assert.equal(getPlayer(s).inventory.ore,0);
  reject(s,{type:'advance',siteId:'workshop'});
  actAt(s,'trade','market',{direction:'buy',item:'ore',qty:1});
  assert.equal(getPlayer(s).inventory.ore,1);
  recover(s);actAt(s,'advance','workshop');
  assert.equal(getPlayer(s).progress.rank,1);
  assert.equal(getPlayer(s).inventory.ore,0);
  saveRoundTrip(s);
});
test('rotina repetida realiza trabalhos reais, pode ser interrompida e não injeta progressão',()=>{
  const s=makeGame(123),p=getPlayer(s);
  walkTo(s,site(s.world,'school'));recover(s);
  const before=structuredClone(p.progress);
  accept(s,{type:'train',siteId:'school',repeat:true});
  assert.deepEqual(p.progress,before);
  step(s,18);
  assert(p.progress.power>before.power);
  assert(s.events.filter(e=>e.actorId==='player'&&e.type==='train'&&e.kind==='job-complete').length>=2);
  if(p.job)accept(s,{type:'cancel'});
  assert.equal(p.job,null);
  const after=structuredClone(p.progress);
  step(s,8);assert.deepEqual(p.progress,after);
  saveRoundTrip(s);
});
test('guarda e ataque são ordens temporais e causam efeitos no adversário real',()=>{
  const s=makeGame(42),p=getPlayer(s);
  accept(s,{type:'guard'});assert.equal(p.guard,0);
  step(s);assert.equal(p.guard,1);
  assert(s.events.some(e=>e.actorId==='player'&&e.type==='guard'&&e.kind==='job-complete'));
  const target=s.actors.filter(a=>a.alive&&a.id!=='player'&&a.role!=='beast').sort((a,b)=>distance(a,p)-distance(b,p))[0];
  const hp=target.health;
  accept(s,{type:'attack',targetId:target.id});
  assert.equal(target.health,hp);
  completeJob(s);
  const hit=s.events.findLast(e=>e.actorId==='player'&&e.targetId===target.id&&e.type==='attack'&&e.kind==='job-complete');
  assert(hit&&hit.effects.targetHealthDelta<0);
  saveRoundTrip(s);
});
test('morte natural e sucessão preservam relógio e continuidade do povo',()=>{
  const s=makeGame(77);accept(s,{type:'autopilot',enabled:false});
  const person=getPlayer(s).personId;
  for(let i=0;i<20&&getPlayer(s).alive;i++)step(s,24);
  assert(!getPlayer(s).alive,'sem comer e sem ordens o personagem não morreu');
  assert(s.events.some(e=>e.personId===person&&e.kind==='death'));
  const heir=activeHumans(s).find(a=>a.alive);assert(heir);
  const now=s.time,identity=heir.personId,point=POS(heir),wealth=GOODS.map(k=>totalGood(s,k));
  accept(s,{type:'successor',targetId:heir.id});
  assert(getPlayer(s).alive);assert.equal(getPlayer(s).personId,identity);
  assert.deepEqual(POS(getPlayer(s)),point);assert.equal(s.time,now);
  assert.deepEqual(GOODS.map(k=>totalGood(s,k)),wealth,'sucessão perdeu recursos');
  assert(s.events.some(e=>e.kind==='successor'));
  saveRoundTrip(s);
});

test('contraprova sintética de cache: rota previamente consultada nunca atravessa barreira posterior',()=>{
  const s=makeGame(42), p=getPlayer(s), dest=site(s.world,'village-east');
  const cut=Math.floor((p.x+dest.x)/2);
  accept(s,{type:'move',x:dest.x,y:dest.y});
  accept(s,{type:'cancel'});
  // O produto tem terreno fixo; esta alteração deliberada testa somente a
  // defesa no executor contra uma rota previamente memorizada.
  for(let y=0;y<s.world.height;y++)s.world.tiles[y*s.world.width+cut]='mountain';
  assert.equal(findPath(s.world,p.x,p.y,dest.x,dest.y),null);
  const result=command(s,{type:'move',x:dest.x,y:dest.y});
  if(result.ok)completeJob(s);
  assert(p.x<cut);
  assert(passable(s.world,p.x,p.y));
});

test('Xianxia contemplativa necessita erva real, distinta da mensalidade da disciplina',()=>{
  const s=makeGame(1),p=getPlayer(s);
  const initialCoins=p.inventory.coins;
  for(let i=0;i<2;i++){recover(s);actAt(s,'train','sanctum');}
  for(let i=0;i<2;i++){recover(s);actAt(s,'study','sanctum');}
  assert.equal(p.inventory.coins,initialCoins);
  assert(p.progress.power>=12&&p.progress.insight>=5&&p.progress.mastery<4);
  reject(s,{type:'advance',siteId:'sanctum'});
  actAt(s,'trade','market',{direction:'buy',item:'herbs',qty:1});
  assert.equal(p.inventory.herbs,1);
  recover(s);actAt(s,'advance','sanctum');
  assert.equal(p.progress.rank,1);assert.equal(p.inventory.herbs,0);
  const completion=s.events.findLast(e=>e.actorId==='player'&&e.kind==='job-complete'&&e.type==='advance');
  assert.equal(completion.effects.inventoryDelta.herbs,-1);
  saveRoundTrip(s);
});

test('trocas válidas nas aldeias e escola movimentam caixas locais sem inflacionar moeda',()=>{
  const s=makeGame(123),p=getPlayer(s),initialCoins=totalCoins(s);
  for(const siteId of ['village-west','school']){
    const dest=site(s.world,siteId);
    walkTo(s,dest);
    const before=p.inventory.food;
    actAt(s,'trade',siteId,{item:'food',qty:1,direction:'buy'});
    assert.equal(p.inventory.food,before+1);
    const trade=s.events.findLast(e=>e.actorId==='player'&&e.kind==='job-complete'&&e.type==='trade');
    assert.equal(trade.siteId,siteId);assert.equal(trade.effects.stockDelta.food,-1);
    assert.equal(trade.effects.stockDelta.coins,-trade.effects.inventoryDelta.coins);
  }
  assert.equal(totalCoins(s),initialCoins);
  saveRoundTrip(s);
});

test('estilos de combate dependem de formação e catalisadores reais, não de cliques',()=>{
  const nearest=s=>s.actors.filter(a=>a.alive&&a.id!=='player'&&a.role!=='beast').sort((a,b)=>distance(a,getPlayer(s))-distance(b,getPlayer(s)))[0];
  const x=makeGame(123),p=getPlayer(x);
  reject(x,{type:'attack',targetId:nearest(x).id,style:'pulse'});
  reject(x,{type:'attack',targetId:nearest(x).id,style:'impact'});
  actAt(x,'study','school');recover(x);
  const a=nearest(x),hp=a.health;
  accept(x,{type:'attack',targetId:a.id,style:'pulse'});
  assert.equal(a.health,hp);completeJob(x);
  const pulse=x.events.findLast(e=>e.actorId==='player'&&e.kind==='job-complete'&&e.type==='attack');
  assert(pulse&&pulse.effects.targetHealthDelta<0);
  saveRoundTrip(x);
  const y=makeGame(123,'xuanhuan'),q=getPlayer(y);
  reject(y,{type:'attack',targetId:nearest(y).id,style:'impact'});
  reject(y,{type:'attack',targetId:nearest(y).id,style:'pulse'});
  actAt(y,'train','school');actAt(y,'train','school');recover(y);
  assert(q.progress.body>=6);
  reject(y,{type:'attack',targetId:nearest(y).id,style:'impact'});
  actAt(y,'trade','market',{item:'ore',qty:1,direction:'buy'});
  const b=nearest(y),bh=b.health;
  accept(y,{type:'attack',targetId:b.id,style:'impact'});
  assert.equal(b.health,bh);assert.equal(q.inventory.ore,1);
  completeJob(y);
  const impact=y.events.findLast(e=>e.actorId==='player'&&e.kind==='job-complete'&&e.type==='attack');
  assert(impact&&impact.effects.targetHealthDelta<0);
  assert.equal(q.inventory.ore,0);
  assert.equal(impact.effects.inventoryDelta.ore,-1);
  saveRoundTrip(y);
});
