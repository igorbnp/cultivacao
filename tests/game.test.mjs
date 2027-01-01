import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,act,getView,serialize,deserialize} from '../src/game.mjs';

const available=(s,id)=>getView(s).actions.find(a=>a.id===id);
function click(s,id) {
  const snapshot=serialize(s), result=act(s,id);
  assert.equal(serialize(s),snapshot,'ação não deve mutar origem: '+id);
  assert.equal(result.ok,true,id+': '+result.message);
  assert.deepEqual(deserialize(serialize(result.state)),result.state,'save/reload '+id);
  assert.ok(result.message);
  return result.state;
}
function afford(s,id) {
  for(let i=0;i<100&&!available(s,id)?.enabled;i++){
    assert.match(available(s,id)?.reason??'',/pedras/i,'apenas falta de recursos deve ser resolvida com trabalho');
    s=click(s,'work');
  }
  return click(s,id);
}
function moveToRealm(s) {
  const p=s.player;
  if(s.world.regions.find(r=>r.id===p.regionId).realm===p.realm)return s;
  const r=getView(s).regions.find(r=>r.realm===p.realm&&r.path==='xianxia');
  return afford(s,'travel:'+r.id);
}
function fill(s) {
  for(let i=0;i<100&&getView(s).player.qi<getView(s).player.qiMax;i++){
    const p=getView(s).player, remaining=p.life-p.age;
    const m=getView(s).actions.filter(a=>a.enabled&&a.id.startsWith('meditate:')&&Number(a.id.slice(9))<remaining).at(-1);
    assert.ok(m,'jornada saudável tem meditação disponível');
    s=click(s,m.id);
  }
  return s;
}
function elevate(s) {
  s=moveToRealm(s);
  if(s.player.stage===5&&!s.player.masteries.length)s=afford(s,'technique:learn:lotus');
  if(s.player.path==='xianxia'&&s.player.stage>=7)while(s.player.dao<Math.min(3,s.player.stage-5))s=afford(s,'study-dao');
  s=fill(s);
  for(let i=0;i<3&&available(s,'prepare')?.enabled;i++)s=click(s,'prepare');
  return click(s,'breakthrough');
}
function toStage(s,n) {while(s.player.stage<n){s=elevate(s);assert.equal(s.player.dead,false);}return s;}

test('semente, pureza de ações e projeção de UI',()=>{
  const a=newGame(42,'Ling'), b=newGame(42,'Ling');
  assert.deepEqual(a,b);
  assert.notDeepEqual(a.world,newGame(43,'Ling').world);
  const initial=serialize(a);
  for(const id of ['inventada','breakthrough','path-xuanhuan','travel:r14','__proto__','market:buy:constructor']){
    const result=act(a,id);assert.equal(result.ok,false);assert.equal(result.state,a);
  }
  assert.equal(initial,serialize(a));
  const view=getView(a);
  view.regions[0].connections.push('x');
  view.regions[0].civilization.population=0;
  view.sects[0].lineage[0].text='mudança';
  view.chronicle[0].text='mudança';
  assert.equal(serialize(a),initial,'a UI não deve mutar estado');
  assert.deepEqual(click(a,'meditate:5'),click(b,'meditate:5'));
});

test('Xianxia alcança 10 milhões de anos e retorna à origem da linhagem',()=>{
  let s=newGame(42,'Linagem');
  s=toStage(s,2);
  s=afford(s,'found-sect');
  const sectId=s.player.sectId, regionId=s.player.regionId;
  s=afford(s,'disciple');
  s=toStage(s,10);
  assert.equal(s.player.realm,2);
  s=click(s,'meditate:10000000');
  assert.ok(s.world.year>=10_000_000);
  assert.equal(s.player.dead,false);
  assert.ok(s.eraMilestones.includes(1000000));
  assert.ok(s.milestones.some(e=>e.kind==='era'&&e.year===1000000));
  assert.ok(s.player.dao>=3);assert.ok(s.player.masteries.includes('technique'));
  assert.ok(s.world.metrics.wars>0);
  assert.ok(s.world.metrics.dynastyChanges>0);
  assert.ok(s.world.metrics.discipleDeaths>0);
  assert.ok(serialize(s).length<1_000_000);
  assert.ok(s.chronicle.length<=220);
  assert.ok(s.historyArchive.length>0);
  assert.equal(s.historyArchive.reduce((n,b)=>n+b.count,0)+s.chronicle.length,s.eventCount);
  // Uma linhagem criada pelo jogador nunca deve desaparecer do histórico.
  const historic=s.world.sects.find(x=>x.id===sectId);
  assert.ok(historic&&historic.playerFounded);
  assert.equal(historic.status,'fallen','seed 42 oferece visita real à ruína');
  {
    const ruin=s.world.ruins.find(r=>r.sectId===sectId);
    assert.ok(ruin);
    s=afford(s,'travel:'+regionId);
    s=click(s,'visit-ruin:'+ruin.id);
    assert.ok(s.visitedRuins.includes(ruin.id));
    assert.equal(available(s,'visit-ruin:'+ruin.id).enabled,false);
  }
  assert.equal(getView(s).player.path,'Xianxia');
});

test('Xuanhuan opcional desbloqueia leis, domínio, regiões e técnica; retorno não prende jogador',()=>{
  let s=toStage(newGame(7,'Qin'),5);
  s=click(s,'path-xuanhuan');
  s=elevate(s);s=elevate(s);
  s=fill(moveToRealm(s));
  assert.match(available(s,'breakthrough').reason,/leis/);
  for(let j=0;j<3;j++)s=afford(s,'study-law');
  s=elevate(s); // 8
  s=fill(s);
  assert.match(available(s,'breakthrough').reason,/domínio/);
  s=afford(s,'form-domain');
  s=elevate(s); // 9
  s=afford(s,'travel:r14');
  s=afford(s,'technique:learn:nexus');
  assert.equal(s.mechanics.technique,'nexus');
  assert.equal(available(s,'path-xianxia').enabled,false);
  s=afford(s,'travel:r10');
  s=click(s,'path-xianxia');
  assert.equal(s.mechanics.technique,'breath');
  assert.ok(s.mechanics.learned.includes('nexus'));
  assert.equal(available(s,'travel:r14').enabled,false);
  s=click(s,'path-xuanhuan');
  assert.equal(s.player.laws,3);
  assert.equal(s.player.domain,1);
  s=elevate(s);
  assert.equal(s.player.stage,10);
});

test('maestria bloqueia ascensão e regiões Xuanhuan não aceitam troca tardia sem leis/domínio',()=>{
  let s=toStage(newGame(9,'Mestre'),5);s=fill(s);
  assert.match(available(s,'breakthrough').reason,/maestria/i);
  s=toStage(s,10);s=click(s,'path-xuanhuan');
  assert.match(available(s,'travel:r14').reason,/leis/i);
});

test('mortalidade, crônica e sucessor reiniciam corpo e equipamentos sem reiniciar o mundo',()=>{
  let s=newGame(42,'Lin');
  s=click(s,'market:buy:ore'); // inventário muda
  s=click(s,'gather:forage');
  assert.ok(s.chronicle.some(x=>/coleta/i.test(x.text)));
  while(!s.player.dead)s=click(s,'meditate:10');
  const year=s.world.year, world=s.world, count=s.eventCount;
  assert.equal(s.player.bornYear+90,year);
  assert.ok(s.chronicle.some(x=>x.kind==='morte'));
  assert.deepEqual(getView(s).actions.map(a=>a.id),['successor','restart']);
  s=click(s,'successor');
  assert.equal(s.generation,2);assert.deepEqual(s.world,world);assert.equal(s.world.year,year);
  assert.equal(s.player.stage,0);assert.equal(getView(s).player.age,18);assert.equal(s.player.dead,false);
  assert.deepEqual(s.mechanics,newGame(42).mechanics);
  assert.ok(s.eventCount>count);
});

test('recusa saves inválidos e campos essenciais adulterados',()=>{
  const s=newGame(1,'Segurança'), text=serialize(s);
  const invalid=[
    x=>delete x.world.rng, x=>x.world.nextEventYear=x.world.year,
    x=>delete x.world.civilizations, x=>x.world.metrics.wars=-1,
    x=>x.player.qi=999999, x=>x.player.stones=-1, x=>x.player.stage=40,
    x=>x.player.masteries=['inexistente'],x=>x.player.regionId='r999', x=>x.player.path='xuanhuan', x=>x.player.bornYear=x.world.year,
    x=>x.player.relations={s999:30},x=>x.player.visited.push(x.player.regionId),
    x=>x.mechanics.technique='nexus',x=>delete x.mechanics.learned,x=>x.mechanics.items.herb=-1,
    x=>x.version=2,x=>x.chronicle[0].year=1000,x=>x.world.seed=9,x=>x.historyArchive=[{bad:true}],
    x=>{x.chronicle=[];x.milestones=[];x.historyArchive=[];x.eventCount=0;},
    x=>x.milestones[0].text+=' contraditório',
  ];
  for(const change of invalid){const tampered=JSON.parse(text);change(tampered);assert.throws(()=>deserialize(JSON.stringify(tampered)),/inválid|Versão/);}
  assert.throws(()=>deserialize('{'));
  assert.throws(()=>deserialize('x'.repeat(3_000_001)));
  assert.deepEqual(deserialize(text),s);
});

test('fuzz funcional: 3 sementes × 160 ações públicas com round-trip após cada ação',()=>{
  let rng=11;
  const pick=n=>(rng=(Math.imul(1664525,rng)+1013904223)>>>0)%n;
  for(const seed of [0,1,2147483647]){
    let s=newGame(seed,'Andarilho');
    for(let i=0;i<160;i++){
      const list=getView(s).actions.filter(x=>x.enabled);
      assert.ok(list.length);
      s=click(s,list[pick(list.length)].id);
    }
  }
});

test('quatro rotas de maestria independentes abrem a passagem mortal→imortal',()=>{
  for(const route of ['technique','formation','alchemy','combat']){
    let s=toStage(newGame(42,'Discípulo'),5);
    s=fill(s);
    assert.match(available(s,'breakthrough').reason,/maestria/i);
    if(route==='technique')s=afford(s,'technique:learn:lotus');
    if(route==='formation'){
      while(s.mechanics.items.ore<3)s=click(s,'gather:forage');
      s=afford(s,'market:buy:core');
      s=afford(s,'formation:build:ward');
    }
    if(route==='alchemy'){
      s=afford(s,'market:buy:core');
      s=afford(s,'alchemy:brew:cultivation');
    }
    if(route==='combat'){
      s=click(s,'combat:hunt');
      for(let turn=0;turn<40&&s.mechanics.combat;turn++){
        const b=s.mechanics.combat;
        const id=s.player.health<s.player.healthMax*0.45&&available(s,'combat:heal')?.enabled?'combat:heal':
          b.intent==='gather'?'combat:defend':
          b.intent!=='guard'&&available(s,'combat:technique')?.enabled?'combat:technique':'combat:attack';
        s=click(s,id);
      }
      assert.equal(s.player.dead,false);
      assert.ok(s.mechanics.victories>0);
    }
    assert.deepEqual(s.player.masteries,[route]);
    s=elevate(s);
    assert.equal(s.player.stage,6);
  }
});

test('cinco gerações percorrem 499 milhões de anos; arquivo compacta sem perder contagem',()=>{
  let s=newGame(23,'Eras');
  for(let generation=1;generation<=5;generation++){
    s=toStage(s,10);
    for(let i=0;i<11&&!s.player.dead;i++)s=click(s,'meditate:10000000');
    assert.equal(s.player.dead,true);
    if(generation<5)s=click(s,'successor');
  }
  assert.ok(s.world.year>=499_000_000);
  assert.equal(s.generation,5);
  assert.ok(s.eventCount>8192);
  assert.equal(s.historyArchive.length,128);
  assert.ok(s.historyArchive[0].count>64,'primeiros blocos foram agregados');
  assert.equal(s.historyArchive.reduce((n,b)=>n+b.count,0)+s.chronicle.length,s.eventCount);
  assert.ok(serialize(s).length<1_000_000);
  // Contraprovas independentes: amostras impossíveis e lista de eras incompleta.
  const malformed=fn=>{const candidate=structuredClone(s);fn(candidate);assert.throws(()=>deserialize(serialize(candidate)),/inválid|Versão/);};
  malformed(x=>{
    const block=x.historyArchive[0];
    x.eventCount-=block.count-1;
    block.count=1;block.kinds=[{kind:block.first.kind,count:1}];
    block.last={...block.first,year:block.lastYear,text:block.first.text+' contraditório'};
  });
  malformed(x=>{
    const b=x.historyArchive[0];
    b.last.kind=b.first.kind;b.kinds=[{kind:b.first.kind,count:1},{kind:'outra',count:b.count-1}];
  });
  malformed(x=>x.eraMilestones.push(12345));
  malformed(x=>x.eraMilestones=x.eraMilestones.filter(y=>y!==100000000));
});
