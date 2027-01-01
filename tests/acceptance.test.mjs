// Teste independente de aceite. Não edita estado de partida para conceder progresso.
import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createWorld,advanceWorld,foundSect,trainDisciple,WORLD_LIMITS} from '../src/world.mjs';

const MAX_SAVE_BYTES = 5 * 1024 * 1024;
const WORLD_BUDGET_MS=2000;
const SEEDS=[0,1,2,7,13,42,99,0xffffffff];
const PARTS=[31,99,1001,33333,333333,1632203];
const sum = a => a.reduce((s,n)=>s+n,0);
const bytes = o => Buffer.byteLength(JSON.stringify(o));
const assertEventOrder = events => {
  for(let i=1;i<events.length;i++) assert(events[i-1].year<=events[i].year, 'eventos devem permanecer cronológicos');
};

test('mundo: 2 milhões de anos em 8 seeds; partição idêntica, ruínas e linhagem preservadas', () => {
  const metrics=[];
  assert.equal(sum(PARTS),2_000_000);
  for(const seed of SEEDS) {
    const a=createWorld(seed),b=createWorld(seed);
    for(const w of [a,b]){
      const s=foundSect(w,w.regions[0].id,'Sino Antigo','Fundador de Aceite');
      assert(s);
      assert(trainDisciple(w,s.id,'Discípulo de Aceite'));
    }
    const t=performance.now(),events=advanceWorld(a,sum(PARTS)),ms=performance.now()-t;
    const split=PARTS.flatMap(n=>advanceWorld(b,n));
    assert.deepEqual(a,b,`seed ${seed}: partição altera estado`);
    assert.deepEqual(events,split,`seed ${seed}: partição altera histórico`);
    assert(a.year===2_000_000);
    assertEventOrder(events);
    assert(ms<WORLD_BUDGET_MS,`seed ${seed}: salto demorou ${ms}ms`);
    assert(bytes(a)<MAX_SAVE_BYTES);
    assert(a.sects.length<=WORLD_LIMITS.sects);
    assert(a.ruins.length<=WORLD_LIMITS.ruins);
    const ruin=a.ruins.find(r=>r.playerFounded && r.founder==='Fundador de Aceite');
    assert(ruin && ruin.lineage.some(e=>e.text.includes('Fundador de Aceite')));
    assert(a.metrics.discipleDeaths===1);
    for(const k of ['wars','trade','migrations','calamities','sectCollapses','dynastyChanges','successions'])
      assert(a.metrics[k]>0,`seed ${seed}: não ocorreu ${k}`);
    metrics.push({seed,ms,bytes:bytes(a),events:events.length});
  }
  console.log('world-2M',JSON.stringify(metrics));
});

test('mundo: contraste entre seeds e rejeição de avanço impossível sem mutar o mundo',()=>{
  const world=createWorld(123),same=createWorld(123),different=createWorld(124);
  assert.deepEqual(world,same);
  assert.notDeepEqual(world.regions,different.regions);
  const before=JSON.stringify(world);
  assert.deepEqual(advanceWorld(world,0),[]);
  for(const years of [-1,0.2,NaN,Infinity,WORLD_LIMITS.yearsPerAdvance+1]) {
    assert.throws(()=>advanceWorld(world,years),RangeError);
    assert.equal(JSON.stringify(world),before);
  }
});

import {newGame,act,getView,serialize,deserialize} from '../src/game.mjs';

const playerOf = state => getView(state).player;
function invariant(s) {
  const v=getView(s),p=v.player;
  assert(Number.isSafeInteger(v.year)&&v.year>=0);
  assert(Number.isSafeInteger(p.age)&&p.age>=0);
  assert(Number.isSafeInteger(p.qi)&&p.qi>=0&&p.qi<=p.qiMax);
  assert(Number.isSafeInteger(p.health)&&p.health>=0&&p.health<=p.healthMax);
  assert(Number.isSafeInteger(p.stones)&&p.stones>=0);
  assert(p.age<=p.life);
  assertEventOrder(v.chronicle);
  assert(v.chronicle.every(e=>e.year<=v.year));
  assert(v.inventory.every(i=>Number.isSafeInteger(i.quantity)&&i.quantity>0));
  assert.equal(new Set(v.actions.map(a=>a.id)).size,v.actions.length,'IDs públicos duplicados');
  assert(v.regions.filter(r=>r.current).length===1);
  assert(Buffer.byteLength(serialize(s))<MAX_SAVE_BYTES);
}
function pilot(seed=42,name='Viajante de Aceite') {
  let s=newGame(seed,name);
  const trace=[];
  const view=()=>getView(s);
  const can=id=>view().actions.some(a=>a.id===id&&a.enabled);
  function take(id) {
    assert(can(id), 'ação não habilitada: '+id+' — '+view().actions.find(a=>a.id===id)?.reason);
    const before=serialize(s),oldYear=view().year;
    const r=act(s,id);
    assert.equal(serialize(s),before,'act alterou entrada: '+id);
    assert.equal(r.ok,true,id+' — '+r.message);
    s=r.state;trace.push(id);
    if(id!=='restart')assert(view().year>=oldYear);
    invariant(s);assert.deepEqual(deserialize(serialize(s)),s,'save após '+id);return r;
  }
  function reject(id){
    const before=serialize(s),r=act(s,id);
    assert.equal(r.ok,false,id+' aceitou comando proibido');
    assert.equal(serialize(s),before);
    assert.equal(serialize(r.state),before,'falha concedeu efeitos: '+id);
  }
  function workTo(amount) {
    let i=0;while(view().player.stones<amount){assert(i++<100,'economia travada');take('work')}
  }
  function stageTo(goal) {
    let turns=0;
    while(view().player.stageIndex<goal){
      assert(turns++<40,'progressão travada');
      const v=view(),realm=v.player.stageIndex>=9?2:v.player.stageIndex>=6?1:0;
      if(v.regions.find(r=>r.current).realm<realm){
        const dest=v.regions.find(r=>r.realm===realm&&r.path==='xianxia');
        assert(dest);workTo(25);take('travel:'+dest.id);
      }
      if(v.player.stageIndex===5&&!view().player.technique.includes('Lótus')){
        if(view().actions.some(a=>a.id==='technique:equip:lotus'))take('technique:equip:lotus');
        else {workTo(42);take('technique:learn:lotus');}
      }
      const requiredDao=v.player.path==='Xianxia'?(v.player.stageIndex>=8?3:v.player.stageIndex>=7?2:0):0;
      while(view().player.dao<requiredDao){workTo(25+25*view().player.dao);take('study-dao')}
      for(let i=0;i<3&&can('prepare');i++)take('prepare');
      let attempts=0;
      while(!can('breakthrough')){
        assert(attempts++<30,'tribulação sem pré-condição alcançável');
        const a=view().actions.filter(a=>a.id.startsWith('meditate:')&&a.enabled).at(-1);
        assert(a);take(a.id);assert(!view().dead,'morreu durante progressão deliberada');
      }
      take('breakthrough');assert(!view().dead);
    }
  }
  return {view,can,take,reject,workTo,stageTo,trace,get state(){return s}};
}
const inventory=(v,id)=>v.inventory.find(x=>x.id===id)?.quantity??0;

test('jornada pública Xuanhuan por 10+ milhões de anos, ascendência e ruína própria',()=>{
  const p=pilot(42,'Fundação de Aceite');
  p.reject('path-xuanhuan');p.reject('breakthrough');
  const locked=p.view().regions.find(r=>r.realm===2&&r.path==='xuanhuan');
  assert(locked?.locked);p.reject('travel:'+locked.id);
  p.stageTo(2);p.workTo(260);
  p.take('found-sect');p.take('disciple');
  let own=p.view().sects.find(s=>s.description.includes('Sua linhagem'));
  assert(own?.disciples.length===1);
  assert(own.lineage.length>=2);
  const ownId=own.id,ownRegion=own.region;
  p.stageTo(5);
  p.take('path-xuanhuan');p.workTo(350);
  for(let i=0;i<3;i++)p.take('study-law');
  p.take('form-domain');
  assert.equal(p.view().player.laws,3);assert.equal(p.view().player.domain,1);
  p.stageTo(10);
  const firstMillion=p.view().year;
  assert(firstMillion>=1_000_000);
  assert.equal(p.view().player.path,'Xuanhuan');
  assert(p.can('travel:'+locked.id));
  p.take('meditate:10000000');
  assert(p.view().year>=10_000_000);assert(!p.view().dead);
  p.workTo(50);
  if(!p.view().regions.find(r=>r.id===ownRegion).current)p.take('travel:'+ownRegion);
  const ruin=p.view().ruins.find(r=>r.id==='ruin-'+ownId);
  assert(ruin,'a própria fundação desapareceu do histórico');
  assert(p.can('visit-ruin:'+ruin.id),'a ruína não pode ser visitada por ação pública');
  p.take('visit-ruin:'+ruin.id);p.reject('visit-ruin:'+ruin.id);
  p.workTo(140);p.take('travel:'+locked.id);
  assert(p.view().regions.find(r=>r.id===locked.id).current);
  p.reject('path-xianxia');
  const normal=p.view().regions.find(r=>r.realm===2&&r.path==='xianxia');
  p.take('travel:'+normal.id);
  p.workTo(140);p.take('technique:learn:nexus');
  assert(p.view().player.technique.includes('Nexo'));
  p.take('path-xianxia');
  assert(!p.view().player.technique.includes('Nexo'),'técnica de acesso exclusivo continuou equipada');
  assert.equal(p.view().player.path,'Xianxia');
  p.reject('technique:equip:nexus');
  p.reject('travel:'+locked.id);
  const payload=serialize(p.state);
  assert.deepEqual(deserialize(payload),p.state);
  console.log('long-player',JSON.stringify({seed:42,actions:p.trace.length,firstMillion,year:p.view().year,bytes:Buffer.byteLength(payload),stage:p.view().player.stageIndex,ruins:p.view().ruins.length}));
  console.log('long-player-trace',JSON.stringify(p.trace));
  // Reproduz ações de uma partida íntegra por um segundo jogador, restaurando durante a run.
  let replay=newGame(42,'Fundação de Aceite');
  for(const [i,id] of p.trace.entries()){
    if(i===Math.trunc(p.trace.length/2))replay=deserialize(serialize(replay));
    const r=act(replay,id);
    assert(r.ok,id);replay=r.state;
  }
  assert.deepEqual(replay,p.state,'seed, ações e reload não reproduziram a partida');
});

test('via Xianxia independente, morte por longevidade e continuidade da história',()=>{
  const p=pilot(7);
  // Morrer é permitido, mas não apaga o mundo; não simulamos a morte por injeção.
  while(!p.view().dead)p.take('meditate:10');
  const year=p.view().year;
  assert.equal(p.view().player.age,p.view().player.life);
  p.reject('work');p.take('successor');
  assert.equal(p.view().year,year);
  assert.equal(p.view().player.stageIndex,0);
  assert.equal(p.view().player.age,18);
  assert(!p.view().dead);
  assert(p.view().milestones.some(x=>x.kind==='morte'));
  p.stageTo(6);assert.equal(p.view().player.path,'Xianxia');
  while(p.view().player.qi<p.view().player.qiMax)p.take('meditate:10000');
  p.reject('breakthrough');
  assert(p.view().actions.find(a=>a.id==='breakthrough').reason.toLowerCase().includes('viaje'));
  p.workTo(30);assert(p.can('study-dao'));p.take('study-dao');
  assert.equal(p.view().player.dao,1);
  p.stageTo(10);
  assert.equal(p.view().player.path,'Xianxia');
  p.take('meditate:10000000');
  assert(!p.view().dead);
});

test('mercado, coleta, formações, tesouro, técnicas, alquimia e combate via ações do jogador',()=>{
  const p=pilot(123);
  p.reject('market:sell:core');p.reject('technique:learn:sword');
  let money=p.view().player.stones, herbs=inventory(p.view(),'herb');
  p.take('market:buy:herb');assert.equal(inventory(p.view(),'herb'),herbs+1);
  p.take('market:sell:herb');assert.equal(inventory(p.view(),'herb'),herbs);
  assert(p.view().player.stones<money,'compra e revenda instantâneas não devem gerar lucro');
  p.take('gather:forage');p.take('gather:forage');
  const bonusBefore=p.view().stats.find(x=>x.label==='Cultivo').value;
  p.workTo(40);p.take('formation:build:gathering');
  assert.notEqual(p.view().stats.find(x=>x.label==='Cultivo').value,bonusBefore);
  // Caso os dois arranjos consumam todo o minério, volte a coletar pelo comando público.
  while(!p.can('artifact:build:blade'))p.take('gather:forage');
  p.take('artifact:build:blade');
  assert(p.view().stats.find(x=>x.label==='Tesouro').value.includes('Lâmina'));
  p.stageTo(1);
  p.workTo(50);p.take('technique:learn:sword');
  assert(p.view().player.technique.includes('Espada'));
  p.take('market:buy:core');
  while(inventory(p.view(),'herb')<2)p.take('gather:forage');
  p.take('alchemy:brew:cultivation');
  const qi=p.view().player.qi;
  p.take('alchemy:use:cultivation');assert(p.view().player.qi>qi);
  p.reject('alchemy:use:cultivation');
  p.take('combat:hunt');assert(p.view().combat);
  p.reject('work');p.reject('meditate:1');
  const combatSave=serialize(p.state);
  assert.deepEqual(deserialize(combatSave),p.state);
  p.take('combat:defend');assert(p.view().combat);
  if(p.can('combat:technique'))p.take('combat:technique');
  const stateBeforeReplay=p.state;
  let count=0;while(p.view().combat){assert(count++<30);p.take(p.can('combat:technique')?'combat:technique':'combat:attack')}
  assert(!p.view().dead,'jogador preparado perdeu combate determinístico');
  assert(p.view().stats.find(x=>x.label==='Vitórias').value>0);
  assert(p.view().chronicle.some(e=>e.kind==='combate'&&e.text.includes('Vitória')));
  assert(inventory(p.view(),'core')>0);
  assert.notDeepEqual(p.state,stateBeforeReplay);
  // Outra partida demonstra retirada sem recompensa.
  let escaped=false;
  for(let seed=1;seed<=16&&!escaped;seed++){
    const q=pilot(seed);q.take('combat:hunt');
    let steps=0;while(q.view().combat&&steps++<10)q.take('combat:flee');
    if(!q.view().dead){assert.equal(q.view().player.stones,20);escaped=true}
  }
  assert(escaped,'nenhuma fuga possível nas sementes de aceite');
  // Preparar uma pílula existente mas estar com a fundação cheia é um estado inválido.
  p.workTo(50);
  p.take('market:buy:cultivation');
  while(p.view().player.qi<p.view().player.qiMax)p.take('meditate:10');
  assert(!p.can('alchemy:use:cultivation'));
  const stock=inventory(p.view(),'cultivation');p.reject('alchemy:use:cultivation');
  assert.equal(inventory(p.view(),'cultivation'),stock);
});

test('save rejeita JSON inválido e campos obrigatórios faltantes ou incoerentes',()=>{
  const valid=newGame(1,'Aceite de save'), payload=serialize(valid);
  assert.deepEqual(deserialize(payload),valid);
  assert.throws(()=>deserialize(payload.slice(0,-8)));
  for(const [label,mutate] of [
    ['versão incompatível',s=>s.version=999],
    ['HP negativo',s=>s.player.health=-1],
    ['Qi superior ao limite',s=>s.player.qi=999999999],
    ['ano não seguro',s=>s.world.year=Number.MAX_VALUE],
    ['região inexistente',s=>s.player.regionId='inexistente'],
    ['RNG mundial ausente',s=>delete s.world.rng],
    ['agenda ausente',s=>delete s.world.nextEventYear],
    ['agenda no passado',s=>s.world.nextEventYear=-1],
    ['histórico mundial ausente',s=>delete s.world.metrics],
    ['civilizações ausentes',s=>delete s.world.civilizations],
    ['técnica desconhecida',s=>s.mechanics.technique='nada'],
    ['inventário negativo',s=>s.mechanics.items.herb=-1]
  ]){
    const altered=JSON.parse(payload);mutate(altered);
    assert.throws(()=>deserialize(JSON.stringify(altered)),label);
    assert.equal(serialize(valid),payload,'o save anterior precisa permanecer intacto');
  }
});

test('sequência de comandos de 12 seeds: invariantes e comandos proibidos sem efeito',()=>{
  const started=performance.now();
  let commands=0;
  for(let seed=0;seed<12;seed++){
    const p=pilot(seed);let rng=(seed+1)>>>0;
    invariant(p.state);
    for(let i=0;i<40;i++){
      rng=(Math.imul(rng,1664525)+1013904223)>>>0;
      const actions=p.view().actions.filter(a=>a.enabled&&a.id!=='restart');
      assert(actions.length>0);
      const disabled=p.view().actions.find(a=>!a.enabled);
      if(disabled)p.reject(disabled.id);
      p.reject('não-é-uma-ação');
      p.take(actions[rng%actions.length].id);
      commands++;
      if(i%10===0)assert.deepEqual(deserialize(serialize(p.state)),p.state,'recarregamento na seed '+seed);
    }
  }
  console.log('stress-commands',JSON.stringify({commands,seeds:12,ms:performance.now()-started}));
});


test('tribulação sem preparo tem risco real, custo e memória; preparo permite retomar',()=>{
  const p=pilot(10000);
  while(p.view().player.qi<p.view().player.qiMax)p.take('meditate:10');
  const before=p.view().player;
  const result=p.take('breakthrough');
  assert(result.message.includes('falhou'));
  assert.equal(p.view().player.stageIndex,before.stageIndex);
  assert(p.view().player.qi<before.qi);
  assert(p.view().player.health<before.health);
  assert(p.view().chronicle.some(e=>e.kind==='tribulação'&&e.text.includes('falhou')));
  p.stageTo(1);
  assert(!p.view().dead);
});

test('limite de fundações é explícito, sem perder pedras na tentativa proibida',()=>{
  const p=pilot(9,'Teste de seitas');p.stageTo(2);
  for(let i=0;i<WORLD_LIMITS.playerActive;i++){
    p.workTo(200);p.take('found-sect');
  }
  assert.equal(p.view().sects.filter(s=>s.description.includes('Sua linhagem')).length,WORLD_LIMITS.playerActive);
  p.workTo(200);
  // Contraprova: no estado anterior, a sétima fundação era exibida como disponível
  // mas a operação retornava erro. A disponibilidade deve ser coerente com o estado.
  assert(!p.can('found-sect'),'limite atingido mas ação anunciada como habilitada');
  p.reject('found-sect');
});

test('sucessor não herda técnicas bloqueadas nem artefatos equipados incompatíveis',()=>{
  const p=pilot(71);
  p.stageTo(1);p.workTo(50);p.take('technique:learn:sword');
  assert(p.view().player.technique.includes('Espada'));
  while(!p.view().dead)p.take('meditate:10');
  p.take('successor');assert.equal(p.view().player.stageIndex,0);
  assert(!p.view().player.technique.includes('Espada'));
  p.reject('technique:equip:sword');
});


test('transcender exige maestria além de clicar em meditação e tribulação',()=>{
  const p=pilot(19);p.stageTo(5);
  while(p.view().player.qi<p.view().player.qiMax)p.take('meditate:500');
  assert(!p.can('breakthrough'),'maestria não exigida');
  p.reject('breakthrough');
  p.stageTo(6);assert(p.view().player.technique.includes('Lótus'));
});

test('derrota em combate é possível e não concede a recompensa de vitória',()=>{
  const p=pilot(44);const initial=p.view().player.stones;
  p.take('combat:hunt');
  let turns=0;
  while(p.view().combat){assert(turns++<100);p.take('combat:defend')}
  assert(p.view().dead);
  assert.equal(p.view().player.health,0);
  assert.equal(p.view().player.stones,initial);
  assert.equal(inventory(p.view(),'core'),0);
  assert(p.view().chronicle.some(e=>e.kind==='morte'));
  p.take('successor');assert(!p.view().dead);
});

test('três caminhos alternativos de maestria: formação, alquimia e combate',()=>{
  for(const method of ['formation','alchemy','combat']){
    const p=pilot(19,'Alternativa '+method);p.stageTo(2);p.workTo(100);
    if(method==='formation'){
      while(inventory(p.view(),'ore')<3)p.take('gather:forage');
      p.take('market:buy:core');p.take('formation:build:ward');
    } else if(method==='alchemy'){
      while(inventory(p.view(),'herb')<2)p.take('gather:forage');
      p.take('market:buy:core');p.take('alchemy:brew:cultivation');
    } else {
      p.take('technique:learn:body');
      while(inventory(p.view(),'ore')<3)p.take('gather:forage');
      p.take('artifact:build:blade');
      p.take('combat:hunt');
      for(let turn=0;p.view().combat;turn++){
        assert(turn<50);
        const info=p.view().combat.description.toLowerCase();
        let id=(info.includes('concentra')||info.includes('defensiv'))?'combat:defend':p.can('combat:technique')?'combat:technique':'combat:attack';
        if(p.view().player.health<p.view().player.healthMax*0.4&&p.can('combat:heal'))id='combat:heal';
        p.take(id);
      }
      assert(!p.view().dead);
      assert(p.view().stats.find(x=>x.label==='Vitórias').value>0);
    }
    assert(p.view().milestones.some(e=>e.kind==='maestria'));
    p.stageTo(5);
    while(p.view().player.qi<p.view().player.qiMax)p.take('meditate:500');
    for(let i=0;i<3;i++)if(p.can('prepare'))p.take('prepare');
    assert(p.can('breakthrough'),method+': maestria não reconhecida');
    p.take('breakthrough');
    assert.equal(p.view().player.stageIndex,6);
    assert(!p.view().player.technique.includes('Lótus'),'não pode depender da alternativa de técnica');
  }
});

test('combate tático: três padrões, defesa contra ataque pesado e guarda contra especial',()=>{
  const states=new Map();
  for(let i=0;i<48&&states.size<3;i++){
    const seed=Math.imul(i+1,2654435761)>>>0;
    const p=pilot(seed);
    p.take('combat:hunt');
    states.set(p.view().combat.intent,p.state);
  }
  assert.deepEqual([...states.keys()].sort(),['gather','guard','strike']);
  const charged=states.get('gather'),initial=getView(charged).player.health;
  const guarded=act(charged,'combat:defend'),reckless=act(charged,'combat:attack');
  assert(guarded.ok&&reckless.ok);
  assert.equal(getView(guarded.state).combat.intent,'exposed');
  assert.notEqual(getView(reckless.state).combat?.intent,'exposed');
  assert(initial-getView(guarded.state).player.health<initial-getView(reckless.state).player.health,
    'defesa precisa reduzir concretamente o dano do ataque pesado');
  const persisted=deserialize(serialize(guarded.state));
  const special=act(guarded.state,'combat:technique');
  assert(special.ok);assert.deepEqual(act(persisted,'combat:technique'),special);
  assert(!getView(special.state).combat||getView(special.state).combat.health<getView(guarded.state).combat.health);
  const shield=states.get('guard');
  const basic=act(shield,'combat:attack'),wasted=act(shield,'combat:technique');
  assert(basic.ok&&wasted.ok);
  assert(getView(basic.state).combat.health<getView(wasted.state).combat.health,'especial na guarda deve ser pior do que golpe comum no estado inicial');
});
