import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld, advanceWorld, foundSect, trainDisciple, getRegion, isValidWorld, WORLD_LIMITS} from '../src/world.mjs';

function verify(w) {
  assert.ok(isValidWorld(w), 'snapshot válido');
  const active=w.sects.filter(s=>s.status==='active');
  assert.ok(active.filter(s=>!s.playerFounded).length<=WORLD_LIMITS.npcActive);
  assert.ok(active.filter(s=>s.playerFounded).length<=WORLD_LIMITS.playerActive);
  assert.ok(w.sects.length<=WORLD_LIMITS.sects);
  assert.ok(w.ruins.length<=WORLD_LIMITS.ruins);
  assert.ok(w.civilizationHistory.length<=WORLD_LIMITS.civilizationArchive);
  assert.ok(w.nextEventYear>w.year);
  for(const s of w.sects) {
    assert.ok(s.lineage.length<=WORLD_LIMITS.lineage);
    assert.ok(s.disciples.length<=WORLD_LIMITS.disciplesArchive);
    assert.equal(s.age,(s.fallenYear??w.year)-s.foundedYear);
    if(s.status==='fallen') assert.equal(s.power,0);
  }
}
const chronologically=(events)=>events.every((e,i)=>!i||e.year>=events[i-1].year);

test('mapa procedimental: seed idêntica reproduz estado, seed distinta varia o mapa',()=>{
  const a=createWorld(3), b=createWorld(3), c=createWorld(4);
  assert.deepEqual(a,b);
  assert.notDeepEqual(a.regions,c.regions);
  assert.notDeepEqual(a.civilizations,c.civilizations);
  verify(a);verify(b);verify(c);
});

test('três planos de existência e rota cósmica opcional distinta',()=>{
  const w=createWorld(12);
  assert.equal(w.regions.filter(r=>r.realm===0).length,5);
  assert.equal(w.regions.filter(r=>r.realm===1).length,4);
  assert.equal(w.regions.filter(r=>r.realm===2).length,6);
  const cosmic=w.regions.filter(r=>r.path==='xuanhuan');
  assert.equal(cosmic.length,2);
  assert.ok(cosmic.every(r=>r.realm===2&&r.law&&r.description));
  assert.notEqual(cosmic[0].law,cosmic[1].law);
  assert.equal(getRegion(w,'r1').realm,0);
  assert.equal(getRegion(w,'unknown'),null);
});

test('civ e seitas possuem identidade, recursos e vínculos regionais',()=>{
  const w=createWorld(9);
  assert.equal(w.civilizations.length,15);
  assert.equal(w.sects.length,15);
  for(const r of w.regions){
    assert.ok(w.civilizations.some(c=>c.regionId===r.id));
    assert.ok(w.sects.some(s=>s.regionId===r.id));
    for(const id of r.connections) assert.equal(getRegion(w,id).realm,r.realm);
  }
  verify(w);
});

test('saltos particionados em limites de evento/óbito são causalmente idênticos',()=>{
  const a=createWorld(55);
  const sect=foundSect(a,'r1','Bruma','Mestre das Candeias');
  const d=trainDisciple(a,sect.id,'Luz');
  const b=structuredClone(a);
  const direct=advanceWorld(a,60_000_000), pieces=[];
  const targets=[1,b.nextEventYear,d.deathYear,230,2000,1_000_000,50_000_000,60_000_000]
    .filter((v,i,all)=>all.indexOf(v)===i).sort((v,x)=>v-x);
  for(const year of targets)pieces.push(...advanceWorld(b,year-b.year));
  assert.deepEqual(a,b);
  assert.deepEqual(direct,pieces);
  assert.ok(chronologically(direct));
  verify(a);verify(b);
});

test('save JSON mantém PRNG, calendário e consequência após retomada',()=>{
  const w=createWorld(13);
  const s=foundSect(w,'r2','Pavilhão do Céu','Viajante');
  trainDisciple(w,s.id,'Mei');
  advanceWorld(w,1234);
  const restored=JSON.parse(JSON.stringify(w));
  assert.ok(isValidWorld(restored));
  assert.deepEqual(advanceWorld(w,456_789),advanceWorld(restored,456_789));
  assert.deepEqual(w,restored);
});

test('0 anos não consome o RNG; entrada inválida não muda o estado',()=>{
  const w=createWorld(14);
  const old=structuredClone(w);
  assert.deepEqual(advanceWorld(w,0),[]);
  for(const years of [-1,1.2,Infinity,NaN,60_000_001,'10',null])
    assert.throws(()=>advanceWorld(w,years),RangeError);
  assert.deepEqual(w,old);
  for(const seed of [1.2,NaN,Infinity,'1',null])assert.throws(()=>createWorld(seed),TypeError);
});

test('fundação real, nome/paternidade preservados, limite e duplicação controlados',()=>{
  const w=createWorld(2);
  const s=foundSect(w,'r1','Seita do Retorno','Viajante');
  assert.equal(s.status,'active');assert.equal(s.founder,'Viajante');
  assert.equal(s.foundedYear,w.year);
  assert.equal(s.lineage.length,1);
  assert.equal(foundSect(w,'r99','Inexistente','Viajante'),null);
  assert.equal(foundSect(w,'r1','  ','Viajante'),null);
  assert.equal(foundSect(w,'r1','Seita do Retorno','Viajante'),null);
  for(let i=1;i<WORLD_LIMITS.playerActive;i++)assert.ok(foundSect(w,'r1','Seita '+i,'Viajante'));
  assert.equal(foundSect(w,'r1','Excesso','Viajante'),null);
  verify(w);
});

test('treinamento aumenta poder, discípulo tem idade, morre em ano registrado',()=>{
  const w=createWorld(52),s=foundSect(w,'r1','Seita do Lago','Mestre');
  const before=s.power;
  const d=trainDisciple(w,s.id,'Lan');
  assert.equal(s.power,before+2);assert.equal(d.status,'active');
  assert.ok(d.age>=16);assert.equal(d.joinedYear,w.year);
  assert.equal(trainDisciple(w,'s0','Não existe'),null);
  const initialLife=d.deathYear;
  const e=advanceWorld(w,initialLife);
  assert.equal(d.status,'deceased');assert.equal(d.diedYear,initialLife);
  assert.ok(e.some(x=>x.kind==='disciple-death'&&x.year===d.diedYear&&x.text.includes('Lan')));
  assert.equal(s.deceasedDisciples,1);
  verify(w);
});

test('discípulos vivos limitados a 20; arquivo e contagem permanecem consistentes',()=>{
  const w=createWorld(1),s=foundSect(w,'r15','Observatório Cósmico','Mestre');
  for(let i=0;i<WORLD_LIMITS.disciplesActive;i++)assert.ok(trainDisciple(w,s.id,'Discípulo '+i));
  assert.equal(trainDisciple(w,s.id,'Excesso'),null);
  assert.equal(s.disciples.length,WORLD_LIMITS.disciplesActive);
  advanceWorld(w,1_000_000);
  assert.equal(s.disciples.filter(d=>d.status==='deceased').length,20);
  assert.equal(s.deceasedDisciples,20);
  verify(w);
});

test('passagem geracional modifica seitas, linhagens e regiões, não só texto',()=>{
  const w=createWorld(4),s=foundSect(w,'r1','Bruma','Mestre');
  trainDisciple(w,s.id,'Luz');
  const before=structuredClone(w);
  const e=advanceWorld(w,1_000_000);
  assert.ok(s.generation>1&&s.lineage.some(v=>v.text.includes('geração')));
  assert.notDeepEqual(w.regions,before.regions);
  assert.notDeepEqual(w.civilizations,before.civilizations);
  assert.ok(w.metrics.successions>0&&w.metrics.trade>0&&w.metrics.wars>0);
  assert.ok(e.some(v=>v.kind==='cosmic'));
  assert.ok(e.some(v=>v.kind==='dynasty'));
  assert.ok(w.civilizationHistory.every(c=>c.status==='fallen'&&c.endedYear>=c.foundedYear));
  verify(w);
});

test('ruína do jogador conserva origem e não é removida pela compactação',()=>{
  const w=createWorld(55),s=foundSect(w,'r1','Seita das Cinzas','Mestre Original');
  const d=trainDisciple(w,s.id,'Aprendiz');
  const e=advanceWorld(w,60_000_000);
  const ruin=w.ruins.find(r=>r.sectId===s.id);
  assert.ok(ruin);assert.equal(ruin.founder,'Mestre Original');
  assert.equal(ruin.regionId,'r1');assert.equal(ruin.foundedYear,0);
  assert.equal(s.status,'fallen'); assert.equal(d.status,'deceased');
  assert.ok(ruin.lineage[0].text.includes('Mestre Original'));
  assert.ok(e.some(x=>x.kind==='ruin'&&x.text.includes('Seita das Cinzas')));
  assert.equal(getRegion(w,ruin.regionId).id,'r1');
  assert.ok(w.sects.some(x=>x.id===s.id));
  assert.equal(w.ruins.length,WORLD_LIMITS.ruins);
  assert.equal(w.sects.length,WORLD_LIMITS.sects);
  verify(w);
});

test('16 mundos avançam um milhão de anos com guerras, economia e dinastias sob limites',()=>{
  for(let seed=0;seed<16;seed++){
    const w=createWorld(seed), s=foundSect(w,'r1','Seita do Retorno','Viajante');
    trainDisciple(w,s.id,'Lan');
    const e=advanceWorld(w,1_000_000);
    assert.equal(w.year,1_000_000);
    assert.ok(chronologically(e));
    assert.ok(e.length>150&&e.length<2000);
    assert.ok(w.metrics.wars>0&&w.metrics.trade>0&&w.metrics.dynastyChanges>0&&w.metrics.sectCollapses>0);
    assert.ok(JSON.stringify(w).length<400_000);
    verify(w);
  }
});

test('60 milhões de anos sem explosão do armazenamento nem processamento diário',()=>{
  const w=createWorld(366);
  const e=advanceWorld(w,60_000_000);
  assert.equal(w.year,60_000_000);
  assert.ok(e.length<5000);
  assert.ok(chronologically(e));
  assert.ok(JSON.stringify(w).length<400_000);
  assert.ok(w.metrics.sectFoundations>50&&w.metrics.sectCollapses>50);
  verify(w);
});

test('validador rejeita snapshots com referências inválidas, relógio vencido, IDs repetidos ou buracos',()=>{
  const w=createWorld(20);
  const s=foundSect(w,'r1','Seita do Relógio','Mestre');
  trainDisciple(w,s.id,'Aprendiz');
  const corruptions=[
    x=>{x.nextEventYear=x.year;},
    x=>{x.sects[0].regionId='r0';},
    x=>{x.sects[1].id=x.sects[0].id;},
    x=>{x.civilizations[0].population=0;},
    x=>{x.sects[0].power=NaN;},
    x=>{delete x.regions[0];},
    x=>{delete x.sects[0].lineage[0];},
    x=>{x.sects.find(v=>v.id===s.id).disciples[0].deathYear=0;},
    x=>{x.regions[0].qi=-5;},
    x=>{x.ruins=Array(100).fill({});}
  ];
  for(const corrupt of corruptions){
    const y=structuredClone(w); corrupt(y);assert.equal(isValidWorld(y),false);
  }
  assert.equal(isValidWorld(null),false);
  assert.equal(isValidWorld({}),false);
  assert.ok(isValidWorld(w));
  const bad=structuredClone(w);bad.nextEventYear=0;
  assert.throws(()=>advanceWorld(bad,1),RangeError);
});
