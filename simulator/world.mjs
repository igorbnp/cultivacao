// Open, seeded geography for the local simulation. No game/UI state is hidden here.
const WIDTH=56, HEIGHT=34;
export const GOODS=Object.freeze(['food','herbs','ore','remedies','coins']);
const TERRAIN=new Set(['grass','forest','road','water','mountain']);
const WALKABLE=new Set(['grass','forest','road']);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const index=(w,x,y)=>y*w.width+x;
const inBounds=(w,x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<w.width&&y<w.height;
const adjacent=[[1,0],[0,1],[-1,0],[0,-1]];
const smooth=t=>t*t*(3-2*t);
const mix=(a,b,t)=>a+(b-a)*t;
const PROFILES=Object.freeze({
  xianxia:Object.freeze({
    names:['Aldeia das Nuvens Baixas','Vila do Rio Âmbar','Mercado do Pavilhão Azul',
      'Escola das Cinco Encostas','Terraços de Arroz Luminoso','Bosque da Garça Branca',
      'Mina de Jade Cinzento','Santuário da Lua Velada','Oficina do Forno de Jade','Ruínas do Sino Partido'],
    anchors:[[12,18],[42,21],[28,19],[16,7],[7,23],[40,7],[48,28],[11,5],[32,25],[45,13]]
  }),
  xuanhuan:Object.freeze({
    names:['Vila das Três Luas','Povoado da Chama Clara','Bazar de Vidro Rubro',
      'Academia do Véu Solar','Plantação do Vale Violeta','Floresta dos Cristais Vivos',
      'Fissura de Âmbar Negro','Santuário do Círculo Antigo','Fundição de Estrelas Frias','Vestígios da Coroa Oca'],
    anchors:[[12,25],[43,9],[27,17],[12,9],[17,27],[43,24],[47,7],[7,20],[32,9],[46,28]]
  })
});
const BLUEPRINT=Object.freeze([
  {id:'village-west',kind:'village',faction:'verdant',stock:[100,10,4,5,240],capacity:[220,70,70,60,1600]},
  {id:'village-east',kind:'village',faction:'ember',stock:[85,6,8,4,210],capacity:[220,70,70,60,1400]},
  {id:'market',kind:'market',faction:'verdant',stock:[120,32,25,12,650],capacity:[500,220,220,160,5000]},
  {id:'school',kind:'school',faction:'ember',stock:[85,20,8,10,310],capacity:[260,100,100,100,2000]},
  {id:'farm',kind:'farm',faction:'verdant',preferred:'grass',stock:[150,0,0,0,105],capacity:[450,40,40,40,1000]},
  {id:'grove',kind:'grove',faction:'ember',preferred:'forest',stock:[20,120,0,0,90],capacity:[90,320,50,50,1000]},
  {id:'mine',kind:'mine',faction:'ember',preferred:'mine',stock:[24,0,100,0,110],capacity:[100,50,350,50,1500]},
  {id:'sanctum',kind:'sanctum',faction:'verdant',preferred:'forest',stock:[12,15,8,3,75],capacity:[80,100,100,80,1000]},
  {id:'workshop',kind:'workshop',faction:'ember',stock:[48,32,28,8,380],capacity:[180,220,220,150,3000]},
  {id:'ruin',kind:'ruin',faction:'verdant',preferred:'forest',stock:[0,5,7,1,0],capacity:[40,40,40,30,100]}
]);
const LINKS=[
  ['village-west','market'],['market','village-east'],['village-west','school'],
  ['school','market'],['village-west','farm'],['village-east','grove'],
  ['village-east','mine'],['school','sanctum'],['market','workshop'],
  ['workshop','mine'],['grove','ruin'],['ruin','village-east'],['grove','school']
];

function rng(seed){
  let s=seed>>>0;
  return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/0x100000000};
}
// Scalar value noise interpolates four deterministic lattice values, unlike random
// tile stamping. Separate seeds/length scales produce coherent ridges and forest.
function lattice(seed,x,y){
  let n=(seed^Math.imul(x,0x9e3779b1)^Math.imul(y,0x85ebca6b))>>>0;
  n=Math.imul(n^(n>>>16),0x7feb352d)>>>0;
  n=Math.imul(n^(n>>>15),0x846ca68b)>>>0;
  return ((n^(n>>>16))>>>0)/0x100000000;
}
function noise(seed,x,y,scale){
  const u=x/scale,v=y/scale,ix=Math.floor(u),iy=Math.floor(v);
  return mix(mix(lattice(seed,ix,iy),lattice(seed,ix+1,iy),smooth(u-ix)),
    mix(lattice(seed,ix,iy+1),lattice(seed,ix+1,iy+1),smooth(u-ix)),smooth(v-iy));
}
function terrainLayer(seed,profileId){
  const rand=rng(seed^(profileId==='xianxia'?0x523187a9:0x27b3a4c1));
  const phase=rand()*Math.PI*2,phase2=rand()*Math.PI*2,drift=(rand()-.5)*5;
  const tiles=[];
  for(let y=0;y<HEIGHT;y++)for(let x=0;x<WIDTH;x++){
    // Two fields with distinct scales keep vegetation separate from elevation.
    const elevation=noise(seed^0xae6cfa4c,x,y,9)*0.72+noise(seed^0x221871d7,x,y,4)*0.28;
    const wet=noise(seed^0xadea852c,x,y,8)*0.66+noise(seed^0x7316fb3c,x,y,3)*0.34;
    let tile='grass';
    const edge=Math.min(x,y,WIDTH-1-x,HEIGHT-1-y);
    if(profileId==='xianxia'){
      // River valley bordered by asymmetrical ranges, with a meandering watercourse.
      const river=27+Math.sin(y*.20+phase)*4+Math.sin(y*.07+phase2)*3+drift;
      const riverDistance=Math.abs(x-river);
      const ridge=Math.max(0,(13-riverDistance)/13);
      const westRange=x<8+6*noise(seed^0x12ac246f,x,y,11);
      const eastRange=x>47-7*noise(seed^0xcb761ea3,x,y,11);
      if(edge===0||((westRange||eastRange)&&elevation>.33)||((riverDistance>12)&&elevation>.78-ridge*.1)){
        tile='mountain';
      }else if(riverDistance<(y>8&&y<25?1.4:1.0)){
        tile='water';
      }else if(wet>.54-elevation*.085||(riverDistance<7&&wet>.49)){
        tile='forest';
      }
    }else{
      // Broken crystalline plateau: crescent lake and transverse ridges.
      const lakeX=38+drift,lakeY=22+Math.sin(phase)*2;
      const dx=(x-lakeX)/10.8,dy=(y-lakeY)/6.3;
      const lake=(dx*dx+dy*dy)<1.05+noise(seed^0x6321df1,x,y,4)*.19;
      const ridgeCenter=9+Math.sin(x*.115+phase)*4+Math.cos(x*.23+phase2)*1.6;
      const ridgeDist=Math.abs(y-ridgeCenter);
      if(lake)tile='water';
      else if(edge===0||(ridgeDist<2.4&&elevation>.32)||((x<6||x>50)&&elevation>.48)||elevation>.83)tile='mountain';
      else if(wet>.58-elevation*.08)tile='forest';
    }
    tiles.push(tile);
  }
  return tiles;
}
export function passable(world,x,y){
  return !!world&&inBounds(world,x,y)&&WALKABLE.has(world.tiles?.[index(world,x,y)]);
}
function neighbors(world,id){
  const x=id%world.width,y=Math.floor(id/world.width);
  const a=[];
  for(const [dx,dy] of adjacent)if(inBounds(world,x+dx,y+dy))a.push(index(world,x+dx,y+dy));
  return a;
}
function reconstruct(world,prev,start,target){
  if(prev[target]===-2)return null;
  const path=[];
  for(let p=target;p!==start;p=prev[p]){
    if(p<0)return null;
    path.push({x:p%world.width,y:Math.floor(p/world.width)});
  }
  return path.reverse();
}
/** Cardinal, deterministic shortest path. Null denotes no legal path; [] means already there. */
export function findPath(world,x,y,tx,ty){
  if(!passable(world,x,y)||!passable(world,tx,ty))return null;
  if(x===tx&&y===ty)return [];
  const n=world.width*world.height,start=index(world,x,y),target=index(world,tx,ty);
  const prev=new Int32Array(n);prev.fill(-2);prev[start]=-1;
  const queue=new Int32Array(n);let read=0,end=0;queue[end++]=start;
  while(read<end){
    const id=queue[read++];
    for(const next of neighbors(world,id)){
      if(prev[next]!==-2||!WALKABLE.has(world.tiles[next]))continue;
      prev[next]=id;
      if(next===target)return reconstruct(world,prev,start,target);
      queue[end++]=next;
    }
  }
  return null;
}

// Binary heap for weighted construction paths. Generation may create a bridge or
// pass; ordinary travel cannot cross unmodified water or mountain tiles.
class MinHeap{
  constructor(){this.entries=[];}
  push(cost,id){
    const entry={cost,id};let i=this.entries.length;this.entries.push(entry);
    while(i>0){
      const p=(i-1)>>1,a=this.entries[p];
      if(a.cost<cost||(a.cost===cost&&a.id<=id))break;
      this.entries[i]=a;i=p;
    }
    this.entries[i]=entry;
  }
  pop(){
    const top=this.entries[0],last=this.entries.pop();
    if(this.entries.length&&last){
      let i=0;
      for(;;){
        let c=i*2+1;if(c>=this.entries.length)break;
        let a=this.entries[c],b=this.entries[c+1];
        if(b&&(b.cost<a.cost||(b.cost===a.cost&&b.id<a.id))){c++;a=b;}
        if(last.cost<a.cost||(last.cost===a.cost&&last.id<=a.id))break;
        this.entries[i]=a;i=c;
      }
      this.entries[i]=last;
    }
    return top;
  }
}
function constructRoad(world,from,to,protectedTiles){
  const n=world.width*world.height,start=index(world,from.x,from.y),target=index(world,to.x,to.y);
  const prev=new Int32Array(n);prev.fill(-2);prev[start]=-1;
  const distance=new Float64Array(n);distance.fill(Infinity);distance[start]=0;
  const heap=new MinHeap();heap.push(0,start);
  const terrainCost={road:1,grass:3,forest:5,mountain:15,water:24};
  while(heap.entries.length){
    const {cost,id}=heap.pop();
    if(cost!==distance[id])continue;
    if(id===target)break;
    for(const next of neighbors(world,id)){
      const x=next%world.width,y=Math.floor(next/world.width);
      // Never break through the border of the local map.
      if(x===0||y===0||x===world.width-1||y===world.height-1||protectedTiles.has(next))continue;
      const d=cost+terrainCost[world.tiles[next]];
      if(d<distance[next]){
        distance[next]=d;prev[next]=id;heap.push(d,next);
      }
    }
  }
  const path=reconstruct(world,prev,start,target);
  if(!path)throw Error('Mapa gerado sem rota de construção.');
  // Site centres retain their biome; roads physically connect their entrances.
  const siteTiles=new Set(world.sites.map(s=>index(world,s.x,s.y)));
  for(const {x,y} of path){
    const i=index(world,x,y);if(!siteTiles.has(i))world.tiles[i]='road';
  }
}
function hasAdjacentMountain(world,x,y){
  return adjacent.some(([dx,dy])=>inBounds(world,x+dx,y+dy)&&world.tiles[index(world,x+dx,y+dy)]==='mountain');
}
function placeSite(world,anchor,preferred,rand){
  const ax=clamp(anchor[0]+Math.floor(rand()*5)-2,2,world.width-3),
    ay=clamp(anchor[1]+Math.floor(rand()*5)-2,2,world.height-3);
  const occupied=new Set(world.sites.map(s=>index(world,s.x,s.y)));
  let best=null,bestScore=Infinity;
  for(let y=2;y<world.height-2;y++)for(let x=2;x<world.width-2;x++){
    const id=index(world,x,y);
    if(occupied.has(id)||!passable(world,x,y))continue;
    const tile=world.tiles[id];
    let penalty=0;
    if(preferred==='mine'&&!hasAdjacentMountain(world,x,y))continue;
    if(preferred&&preferred!=='mine'&&tile!==preferred)penalty+=20;
    if(world.sites.some(s=>Math.abs(s.x-x)+Math.abs(s.y-y)<3))penalty+=38;
    const score=(x-ax)**2+(y-ay)**2+penalty;
    if(score<bestScore){bestScore=score;best={x,y};}
  }
  if(!best)throw Error('Mapa gerado sem espaço para assentamento.');
  // The site biome is a gameplay affordance, not just a visual label.
  if(preferred==='forest')world.tiles[index(world,best.x,best.y)]='forest';
  if(preferred==='grass')world.tiles[index(world,best.x,best.y)]='grass';
  return best;
}
function asGoods(values){return Object.fromEntries(GOODS.map((g,i)=>[g,values[i]]));}

/** A reproducible, finite locale. The two profiles are separate worlds, not stages. */
export function createWorld(seed=1,profileId='xianxia'){
  if(!Number.isSafeInteger(seed))throw new TypeError('A semente deve ser um inteiro seguro.');
  if(typeof profileId!=='string'||!Object.hasOwn(PROFILES,profileId))throw new RangeError('Cosmologia desconhecida.');
  const normalized=seed>>>0,profile=PROFILES[profileId];
  const world={width:WIDTH,height:HEIGHT,tiles:terrainLayer(normalized,profileId),sites:[]};
  const rand=rng(normalized^(profileId==='xianxia'?0x58501111:0x62382222));
  for(let i=0;i<BLUEPRINT.length;i++){
    const {id,kind,faction,stock,capacity,preferred}=BLUEPRINT[i];
    const loc=placeSite(world,profile.anchors[i],preferred,rand),limits=asGoods(capacity);
    // Seeded stock diversity is subtle. Empty inventories remain empty.
    const amounts=stock.map((base,j)=>base===0?0:clamp(Math.round(base*(.94+rand()*.12)),1,capacity[j]));
    world.sites.push({id,name:profile.names[i],kind,...loc,faction,stock:asGoods(amounts),capacity:limits});
  }
  const lookup=new Map(world.sites.map(s=>[s.id,s]));
  // A mine's mineral source is a neighbouring mountain tile; reserve that
  // outcrop so road carving cannot erase the site's ecological premise.
  const mine=lookup.get('mine');
  const outcrop=neighbors(world,index(world,mine.x,mine.y)).find(i=>world.tiles[i]==='mountain');
  if(outcrop===undefined)throw Error('Mina sem afloramento mineral.');
  const protectedTiles=new Set([outcrop]);
  for(const [a,b] of LINKS)constructRoad(world,lookup.get(a),lookup.get(b),protectedTiles);
  const start=world.sites[0];
  if(world.tiles.some(t=>!TERRAIN.has(t))||
    world.sites.some(s=>!passable(world,s.x,s.y)||!findPath(world,start.x,start.y,s.x,s.y)))
    throw Error('Mapa gerado inválido.');
  return world;
}
