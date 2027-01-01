import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld, findPath, passable, GOODS} from '../simulator/world.mjs';

const terrains=['grass','forest','water','mountain','road'];
const tile=(w,x,y)=>w.tiles[y*w.width+x];
function checkPath(w,from,to){
  const path=findPath(w,from.x,from.y,to.x,to.y);
  assert.ok(path!==null,'rota entre '+from.id+' e '+to.id);
  if(from.x===to.x&&from.y===to.y){assert.deepEqual(path,[]);return;}
  let previous=from;
  for(const p of path){
    assert.ok(passable(w,p.x,p.y),'passo em terreno proibido');
    assert.equal(Math.abs(p.x-previous.x)+Math.abs(p.y-previous.y),1,'salto/diagonal impossível');
    previous=p;
  }
  assert.deepEqual(path.at(-1),{x:to.x,y:to.y});
  assert.ok(!path.some(p=>p.x===from.x&&p.y===from.y));
}
function checkWorld(world){
  assert.ok(world.width>=48&&world.width<=64);
  assert.ok(world.height>=30&&world.height<=36);
  assert.equal(world.tiles.length,world.width*world.height);
  assert.ok(world.tiles.every(t=>terrains.includes(t)));
  for(const t of terrains)assert.ok(world.tiles.filter(x=>x===t).length>20,t+' ausente');
  assert.equal(new Set(world.sites.map(s=>s.id)).size,world.sites.length);
  assert.equal(new Set(world.sites.map(s=>s.x+','+s.y)).size,world.sites.length);
  assert.ok(world.sites.filter(s=>['village','market','school'].includes(s.kind)).length>=4);
  assert.ok(world.sites.filter(s=>s.kind==='village').length>=2);
  assert.ok(new Set(world.sites.map(s=>s.faction)).size>=2);
  const required=['village','market','school','farm','grove','mine','sanctum','workshop','ruin'];
  assert.ok(required.every(kind=>world.sites.some(s=>s.kind===kind)));
  for(const s of world.sites){
    assert.ok(typeof s.name==='string'&&s.name.length>0);
    assert.ok(typeof s.id==='string'&&s.id.length>0);
    assert.ok(passable(world,s.x,s.y));
    assert.deepEqual(Object.keys(s.stock).sort(),[...GOODS].sort());
    assert.deepEqual(Object.keys(s.capacity).sort(),[...GOODS].sort());
    for(const good of GOODS){
      assert.ok(Number.isSafeInteger(s.stock[good])&&s.stock[good]>=0);
      assert.ok(Number.isSafeInteger(s.capacity[good])&&s.capacity[good]>=0);
      assert.ok(s.stock[good]<=s.capacity[good]);
    }
    checkPath(world,world.sites[0],s);
  }
  for(const [kind,good] of [['farm','food'],['grove','herbs'],['mine','ore']]){
    const s=world.sites.find(s=>s.kind===kind);
    assert.ok(s.stock[good]>0&&s.capacity[good]>s.stock[good]);
  }
  const workshop=world.sites.find(s=>s.kind==='workshop');
  assert.ok(workshop.stock.herbs>0&&workshop.stock.ore>0&&workshop.capacity.remedies>workshop.stock.remedies);
  const market=world.sites.find(s=>s.kind==='market');
  assert.ok(GOODS.every(g=>market.stock[g]>0&&market.capacity[g]>market.stock[g]));
  const grove=world.sites.find(s=>s.kind==='grove');
  const farm=world.sites.find(s=>s.kind==='farm');
  assert.equal(tile(world,grove.x,grove.y),'forest');
  assert.equal(tile(world,farm.x,farm.y),'grass');
  const mine=world.sites.find(s=>s.kind==='mine');
  assert.ok([[1,0],[0,1],[-1,0],[0,-1]].some(([dx,dy])=>tile(world,mine.x+dx,mine.y+dy)==='mountain'),'mina sem montanha vizinha');
}

test('Xianxia e Xuanhuan são mundos independentes; nomes, geografia e mapa diferem',()=>{
  const a=createWorld(42,'xianxia'),b=createWorld(42,'xuanhuan');
  assert.notDeepEqual(a.tiles,b.tiles);
  assert.notDeepEqual(a.sites.map(s=>s.name),b.sites.map(s=>s.name));
  assert.notDeepEqual(a.sites.map(s=>[s.x,s.y]),b.sites.map(s=>[s.x,s.y]));
  // Xianxia forma o rio estreito; Xuanhuan, uma bacia lacustre.
  const water=w=>w.tiles.filter(t=>t==='water').length;
  assert.ok(water(b)>water(a)*2);
  checkWorld(a);checkWorld(b);
});

test('mesma seed reconstrói exatamente; seed distinta altera terreno e sítios',()=>{
  const a=createWorld(2027,'xianxia'),b=createWorld(2027,'xianxia'),c=createWorld(2028,'xianxia');
  assert.deepEqual(a,b);assert.notDeepEqual(a.tiles,c.tiles);
  assert.notDeepEqual(a.sites.map(s=>[s.x,s.y]),c.sites.map(s=>[s.x,s.y]));
  // Worlds are independent objects, not shared blueprint references.
  a.sites[0].stock.food=0;a.sites[0].capacity.food=3;a.tiles.fill('water');
  assert.notDeepEqual(a,b);
  assert.deepEqual(b,createWorld(2027,'xianxia'));
});

test('64 mundos: 10 sítios, dois grupos, estoque finito e todos os recursos conectados',()=>{
  for(const profile of ['xianxia','xuanhuan'])for(let seed=0;seed<32;seed++)checkWorld(createWorld(seed,profile));
});

test('contraprovas reais: estradas não podem apagar afloramento da mina',()=>{
  // Seeds que perderam o último vizinho de montanha na primeira implementação.
  for(const seed of [749546879,1344124565,773858599,497193982,3684690868,380384923,3575631820,113494203,3849005284])
    checkWorld(createWorld(seed,'xuanhuan'));
  checkWorld(createWorld(4265479807,'xianxia'));
});

test('todos os pares de sítios em cinco seeds via caminho cardinal real',()=>{
  for(const profile of ['xianxia','xuanhuan'])for(const seed of [0,1,42,123,0xffffffff]){
    const w=createWorld(seed,profile);
    for(const a of w.sites)for(const b of w.sites)checkPath(w,a,b);
  }
});

test('caminho mínimo contorna montanha, água e não admite diagonais',()=>{
  const w={width:5,height:5,tiles:Array(25).fill('grass'),sites:[]};
  for(let y=0;y<4;y++)w.tiles[y*5+2]=y===2?'water':'mountain';
  assert.equal(passable(w,2,2),false);
  const path=findPath(w,0,0,4,0);
  assert.ok(path);assert.equal(path.length,12);
  assert.ok(path.some(p=>p.x===2&&p.y===4));
  assert.deepEqual(path.at(-1),{x:4,y:0});
  assert.deepEqual(findPath(w,0,0,0,0),[]);
  assert.equal(findPath(w,0,0,2,2),null);
  assert.equal(findPath(w,2,2,0,0),null);
});

test('bloquear passagem única muda causalmente a acessibilidade; reabrir restaura',()=>{
  const w={width:5,height:5,tiles:Array(25).fill('grass'),sites:[]};
  for(let y=0;y<5;y++)w.tiles[y*5+2]='water';
  w.tiles[2*5+2]='road';
  const before=findPath(w,0,2,4,2);
  assert.equal(before.length,4);
  assert.ok(before.some(p=>p.x===2&&p.y===2));
  w.tiles[2*5+2]='water';
  assert.equal(findPath(w,0,2,4,2),null,'não pode atravessar um rio fechado');
  w.tiles[2*5+2]='road';
  assert.deepEqual(findPath(w,0,2,4,2),before);
});

test('rotas consultam o estado atual do mundo, não log ou cache antigo',()=>{
  const w=createWorld(42,'xianxia');
  const a=w.sites[0],b=w.sites[1];
  assert.ok(findPath(w,a.x,a.y,b.x,b.y));
  const x=Math.floor((a.x+b.x)/2);
  for(let y=0;y<w.height;y++)w.tiles[y*w.width+x]='mountain';
  assert.equal(findPath(w,a.x,a.y,b.x,b.y),null);
  // Abrir uma única travessia não inventa caminho atravessando outros obstáculos;
  // ligá-la por uma estrada construída é uma intervenção de estado verificável.
  const y=a.y;
  for(let col=a.x;col<=b.x;col++)w.tiles[y*w.width+col]='road';
  for(let row=Math.min(a.y,b.y);row<=Math.max(a.y,b.y);row++)w.tiles[row*w.width+b.x]='road';
  checkPath(w,a,b);
});

test('coordenadas inválidas, seed inválida e perfil desconhecido são rejeitados',()=>{
  const w=createWorld(7,'xuanhuan'),start=w.sites[0];
  for(const [x,y] of [[-1,0],[0,-1],[w.width,0],[0,w.height],[1.5,2],[Infinity,1],[NaN,1],['2',2]]){
    assert.equal(passable(w,x,y),false);
    assert.equal(findPath(w,start.x,start.y,x,y),null);
    assert.equal(findPath(w,x,y,start.x,start.y),null);
  }
  for(const bad of ['1',NaN,Infinity,1.2,null])assert.throws(()=>createWorld(bad,'xianxia'),TypeError);
  for(const bad of ['unknown','cosmic',null,{},'__proto__'])assert.throws(()=>createWorld(1,bad),RangeError);
});

test('serialização conserva topologia e rotas',()=>{
  const w=createWorld(155,'xianxia');
  const restored=JSON.parse(JSON.stringify(w));
  const a=w.sites[0],b=w.sites.at(-1);
  assert.deepEqual(w,restored);
  assert.deepEqual(findPath(restored,a.x,a.y,b.x,b.y),findPath(w,a.x,a.y,b.x,b.y));
});
