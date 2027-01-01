/**
 * Cultivação 0.2: an hour is a shared world tick, not a reward button.
 * Commands admit jobs; only physical traversal and elapsed work can complete them.
 * The renderer must never mutate this state. Autonomous actors use the same planner.
 */
import {createWorld,findPath,passable,GOODS} from './world.mjs';
import {PROFILES,initialProgress,explainPractice,applyPractice,explainCraft,applyCraft,
  explainTrade,applyTrade,price,hit,ITEMS} from './rules.mjs';

export const HOURS_PER_YEAR=8760;
export const LIMITS=Object.freeze({advance:438000,time:8760000000,bag:200,coins:1000000000,
  recentHours:744,repeatHours:72,actors:100,saveChars:16_000_000});
const HUMAN_ROLES=['farmer','herbalist','miner','trader','cultivator','scholar','artisan','guard'];
const ROLE_COUNTS=[6,4,3,3,3,2,2,1];
const HOME={farmer:'farm',herbalist:'grove',miner:'mine',trader:'market',cultivator:'sanctum',
  scholar:'school',artisan:'workshop',guard:'village-west',beast:'grove'};
const GOOD_SITE={farm:'food',grove:'herbs',mine:'ore'};
const REPEATABLE=new Set(['gather','train','study','craft','rest']);
const TYPES=new Set(['move','gather','train','study','advance','craft','trade','rest','eat','attack','guard']);
const TERRAIN=new Set(['grass','forest','road','water','mountain']);
const PROGRESS_KEYS=['rank','power','insight','body','mastery','strain'];
const int=(v,lo=0,hi=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi;
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const text=(v,max=400)=>typeof v==='string'&&v.length>0&&v.length<=max;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const own=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k);
const same=(a,b)=>a.x===b.x&&a.y===b.y;
const dist=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
const cleanName=(n,defaultName)=>typeof n==='string'&&n.trim()?n.trim().slice(0,48):defaultName;
const emptyBag=()=>({food:0,herbs:0,ore:0,remedies:0,coins:0});
const terrain=(s,a)=>s.world.tiles[a.y*s.world.width+a.x];
const tradeVenue=site=>['village','school'].includes(site.kind)?{...site,kind:'market'}:site;
function combatTerrain(s,a,b){
  if(s.world.sites.some(site=>site.kind==='mine'&&(dist(site,a)<=1||dist(site,b)<=1)))return 'mine';
  const rock=p=>[[0,1],[1,0],[-1,0],[0,-1]].some(([dx,dy])=>{
    const x=p.x+dx,y=p.y+dy;
    return x>=0&&y>=0&&x<s.world.width&&y<s.world.height&&s.world.tiles[y*s.world.width+x]==='mountain';
  });
  if(s.profileId==='xuanhuan'&&(rock(a)||rock(b)))return 'rock';
  if(s.profileId==='xianxia'&&s.world.sites.some(site=>site.kind==='sanctum'&&(dist(site,a)<=1||dist(site,b)<=1)))return 'sanctum';
  return terrain(s,b);
}
const byId=(s,id)=>s.actors.find(a=>a.id===id);
const siteById=(s,id)=>s.world.sites.find(x=>x.id===id);
const livingHumans=s=>s.actors.filter(a=>a.alive&&a.id!=='player'&&a.role!=='beast');
const ageLimit=a=>[82,125,180,320,550][a.progress.rank]??82;
const permit=message=>({ok:true,message});
const reject=message=>({ok:false,message});

function rand(s){s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0;return s.rng/4294967296;}
const randInt=(s,min,max)=>min+Math.floor(rand(s)*(max-min+1));
const NAME_A=['Lin','Wei','Yun','Qiao','Shen','Mo','Han','Su','Feng','Rui','Luo','Bai','Jin','Xuan','Tao','Yu'];
const NAME_B=['An','Ning','Yue','Zhen','Hua','Fang','Qin','Lan','Ran','He','Ming','Bo','Jing','Shan','Lu','Xin'];
function actorName(s){return NAME_A[randInt(s,0,NAME_A.length-1)]+' '+NAME_B[randInt(s,0,NAME_B.length-1)];}
function createActor(s,role,site,name,player=false,inventory=null){
  const serial=++s.nextActorId;
  const candidates=[{x:site.x,y:site.y},...[[-1,0],[0,-1],[1,0],[0,1],[-2,0],[0,-2],[2,0],[0,2]]
    .map(([dx,dy])=>({x:site.x+dx,y:site.y+dy})).filter(p=>passable(s.world,p.x,p.y))];
  const spot=player?candidates[0]:candidates[serial%candidates.length];
  const age=player?18:role==='beast'?randInt(s,2,8):randInt(s,18,51);
  const bag=inventory??{food:player?6:randInt(s,4,7),herbs:0,ore:0,remedies:player?1:0,coins:player?35:randInt(s,12,35)};
  return {id:player?'player':'npc-'+serial,personId:'person-'+serial,name:cleanName(name,actorName(s)),role,
    faction:role==='beast'?'wild':site.faction,homeId:site.id,x:spot.x,y:spot.y,health:100,hunger:randInt(s,0,15),
    energy:100,age,ageHours:age*HOURS_PER_YEAR,alive:true,inventory:bag,progress:initialProgress(s.profileId),
    guard:0,job:null,auto:true,relations:{},deathTime:null,lastLodging:0};
}
function log(s,kind,textValue,a=null,job=null,extra={}){
  const event={id:++s.eventSeq,time:s.time,kind,text:String(textValue).slice(0,500),actorId:a?.id??null,
    personId:a?.personId??null,type:job?.type??null,jobId:job?.id??null,
    siteId:job?.siteId??null,targetId:job?.targetId??null,...extra};
  s.events.push(event);return event;
}
function archiveOld(s){
  // Daily cleanup is a property of game time, independent of advance packet sizes.
  if(s.time%24!==0)return;
  const cutoff=s.time-LIMITS.recentHours;
  let n=0;while(n<s.events.length&&s.events[n].time<cutoff)n++;
  for(const e of s.events.splice(0,n)){
    const h=s.history;if(!h.count)h.firstTime=e.time;
    h.lastTime=e.time;h.count++;const k=h.kinds.find(x=>x.kind===e.kind);
    if(k)k.count++;else h.kinds.push({kind:e.kind,count:1});
  }
  const retired=s.actors.filter(a=>a.id!=='player'&&!a.alive&&a.deathTime<cutoff);
  if(retired.length){
    const ids=new Set(retired.map(a=>a.id));
    for(const a of retired)for(const k of GOODS)s.estate[k]+=a.inventory[k];
    s.actors=s.actors.filter(a=>!ids.has(a.id));
    for(const a of s.actors)for(const id of ids)delete a.relations[id];
  }
}
export function newGame({seed=1,profileId='xianxia',name='Cultivador'}={}){
  if(!int(seed,-Number.MAX_SAFE_INTEGER)||!own(PROFILES,profileId))throw new TypeError('Semente ou perfil inválido.');
  const canonical=seed>>>0;
  const s={version:2,seed:canonical,profileId,time:0,rng:(canonical^0xa511e9b3)>>>0,world:createWorld(canonical,profileId),
    actors:[],events:[],history:{firstTime:null,lastTime:null,count:0,kinds:[]},estate:emptyBag(),lineage:[],
    eventSeq:0,jobSeq:0,nextActorId:0,migrationPool:64,
    metrics:{queued:0,completed:0,failed:0,cancelled:0,moves:0,npcMoves:0,npcCompleted:0,
      npcGathers:0,npcTrades:0,npcMeals:0,npcPractices:0,tradeVolume:0,attacks:0,deaths:0,
      successions:0,migrations:0,created:{food:0,herbs:0,ore:0,remedies:0,coins:0},consumed:emptyBag()}};
  const start=siteById(s,'village-west');
  const player=createActor(s,'cultivator',start,cleanName(name,'Cultivador'),true);
  s.actors.push(player);
  HUMAN_ROLES.forEach((role,i)=>{
    for(let j=0;j<ROLE_COUNTS[i];j++){
      const base=siteById(s,HOME[role]);
      const npc=createActor(s,role,base,null);
      s.actors.push(npc);
    }
  });
  // Two actual hostile animals, not an abstract battle menu. They follow the
  // same movement/combat/food/health clock, with their own simpler agenda.
  for(let i=0;i<2;i++)s.actors.push(createActor(s,'beast',siteById(s,'grove'),i?'Raposa do Vale':'Lobo da Névoa',false,
    {food:5,herbs:0,ore:0,remedies:0,coins:0}));
  log(s,'origin',player.name+' chegou à aldeia.',player);
  return s;
}
export function getPlayer(s){return byId(s,'player')??null;}

// Cached routes are derived data; no cache is serialized, and camera/clock
// packets cannot affect route choice. Terrain is fixed for this local slice.
const routeCaches=new WeakMap();
function pathTo(s,a,x,y){
  const key=a.x+','+a.y+'>'+x+','+y;
  let cache=routeCaches.get(s.world);
  if(!cache)routeCaches.set(s.world,(cache=new Map()));
  if(cache.has(key)&&cache.get(key)?.some(p=>!passable(s.world,p.x,p.y)))cache.delete(key);
  if(!cache.has(key)){
    if(cache.size>=3000)cache.delete(cache.keys().next().value);
    cache.set(key,findPath(s.world,a.x,a.y,x,y));
  }
  const route=cache.get(key);return route===null?null:route.map(p=>({...p}));
}
function adjacentRoute(s,a,target){
  if(dist(a,target)<=1)return [];
  let best=null;
  for(const [dx,dy] of [[0,-1],[-1,0],[1,0],[0,1]]){
    const x=target.x+dx,y=target.y+dy;
    if(!passable(s.world,x,y))continue;
    const p=pathTo(s,a,x,y);
    if(p!==null&&(!best||p.length<best.length))best=p;
  }
  return best;
}
function applicableSites(s,type){
  const profile=s.profileId;
  return s.world.sites.filter(site=>{
    if(type==='gather')return own(GOOD_SITE,site.kind);
    if(type==='trade')return ['market','village','school'].includes(site.kind);
    if(type==='craft')return site.kind==='workshop';
    if(type==='rest')return site.kind==='village';
    if(type==='advance')return site.kind===(profile==='xianxia'?'sanctum':'workshop');
    if(type==='train'||type==='study')return site.kind==='school'||site.kind===(profile==='xianxia'?'sanctum':'workshop');
    return false;
  });
}
function preflight(s,a,type,site,item,qty,direction){
  if(type==='gather'){
    if(site===null||item!==GOOD_SITE[site.kind])return reject('Este local não produz esse recurso.');
    if(site.stock[item]<qty)return reject('Estoque insuficiente no local.');
    if(a.inventory[item]+qty>LIMITS.bag)return reject('A bolsa não comporta essa quantidade.');
    if(qty>3&&a.inventory.ore<1)return reject('Coletas grandes exigem 1 minério para manutenção das ferramentas.');
    if(a.energy<(item==='food'?1:6)||(item!=='food'&&a.hunger>=90))return reject('O corpo precisa descansar ou comer.');
    return permit('Coleta pronta.');
  }
  if(['train','study','advance'].includes(type))return explainPractice(s.profileId,a,site,type);
  if(type==='craft'){
    if(a.inventory.remedies>=LIMITS.bag)return reject('Bolsa de remédios cheia.');
    return explainCraft(a,site);
  }
  if(type==='trade'){
    if(direction==='buy'&&a.inventory[item]+qty>LIMITS.bag)return reject('A bolsa não comporta essa quantidade.');
    return explainTrade(a,tradeVenue(site),item,qty,direction);
  }
  if(type==='rest'&&site){
    if(a.inventory.coins<2||site.stock.coins+2>site.capacity.coins)return reject('A hospedagem exige 2 moedas e espaço no caixa.');
    return permit('Hospedagem: 2 moedas.');
  }
  if(type==='eat')return a.inventory.food>0&&a.hunger>0?permit('Refeição pronta.'):reject('Sem alimento ou sem fome.');
  if(type==='attack')return a.energy>=6?permit('Ataque pronto.'):reject('Energia insuficiente para atacar.');
  if(type==='guard')return a.energy>=4?permit('Guarda pronta.'):reject('Energia insuficiente.');
  return permit('Tarefa pronta.');
}
function duration(type,qty){
  switch(type){
    case 'gather':return 1+Math.ceil(qty/3);
    case 'train':return 5;
    case 'study':return 4;
    case 'advance':return 8;
    case 'craft':return 4;
    case 'trade':return 1+Math.floor(qty/5);
    case 'rest':return 6;
    case 'eat':case 'attack':case 'guard':return 1;
    default:return 0;
  }
}
function plan(s,a,cmd){
  if(!record(cmd)||!TYPES.has(cmd.type)||!a.alive)return {ok:false,message:'Ordem ou personagem inválido.'};
  const type=cmd.type;
  const repeat=cmd.repeat===true;
  if((cmd.repeat!==undefined&&typeof cmd.repeat!=='boolean')||(repeat&&!REPEATABLE.has(type)))return {ok:false,message:'Esta ordem não pode ser repetida.'};
  let site=null,path=[],item=null,qty=0,direction=null,target=null,style=null,dest={x:a.x,y:a.y};
  if(type==='move'){
    if(!int(cmd.x,0,s.world.width-1)||!int(cmd.y,0,s.world.height-1)||!passable(s.world,cmd.x,cmd.y))
      return {ok:false,message:'Terreno intransitável ou coordenadas inválidas.'};
    dest={x:cmd.x,y:cmd.y};path=pathTo(s,a,dest.x,dest.y);
    if(!path?.length)return {ok:false,message:'Já está aqui ou não há percurso.'};
  }else if(type==='attack'){
    target=typeof cmd.targetId==='string'?byId(s,cmd.targetId):null;
    if(!target?.alive||target.id===a.id)return {ok:false,message:'Alvo inválido.'};
    style=cmd.style??'strike';
    if(!['strike','pulse','impact'].includes(style))return reject('Estilo de combate inválido.');
    const check=hit(s.profileId,structuredClone(a),structuredClone(target),combatTerrain(s,a,target),style);
    if(!check.ok)return check;
    path=adjacentRoute(s,a,target);if(path===null)return {ok:false,message:'Não há rota de ataque.'};
    dest=path.at(-1)??dest;
  }else if(type==='eat'||type==='guard'){
    if(type==='guard')style='guard';
    const check=type==='guard'?hit(s.profileId,structuredClone(a),null,terrain(s,a),'guard'):preflight(s,a,type,null,null,0,null);
    if(!check.ok)return check;
  }else if(type==='rest'&&cmd.siteId==null){
    // The avatar may sleep on the ground, with danger interrupting the task.
    // Village lodging is a separate reachable site, chosen in its context menu.
  }else {
    let candidates=applicableSites(s,type);
    if(cmd.siteId!==undefined&&cmd.siteId!==null){
      candidates=candidates.filter(site=>site.id===cmd.siteId);
      if(!candidates.length)return {ok:false,message:'Local incompatível com esta tarefa.'};
    }
    if(type==='gather'){
      if(cmd.item!==undefined&&cmd.item!==null&&!['food','herbs','ore'].includes(cmd.item))
        return {ok:false,message:'Recurso inválido.'};
      if(cmd.item)candidates=candidates.filter(site=>GOOD_SITE[site.kind]===cmd.item);
      qty=cmd.qty??3;
      if(!int(qty,1,10))return {ok:false,message:'Coleta aceita de 1 a 10 unidades.'};
    }
    if(type==='trade'){
      item=cmd.item;qty=cmd.qty??1;direction=cmd.direction;
      if(!own(ITEMS,item)||item==='coins'||!int(qty,1,20)||!['buy','sell'].includes(direction))
        return {ok:false,message:'Troca inválida: item, quantidade ou direção.'};
    }
    let best=null,lastReason='Nenhum local adequado alcançável.';
    for(const candidate of candidates){
      const k=type==='gather'?GOOD_SITE[candidate.kind]:item;
      const check=preflight(s,a,type,candidate,k,qty,direction);
      if(!check.ok){lastReason=check.message;continue;}
      const route=pathTo(s,a,candidate.x,candidate.y);
      if(route!==null&&(!best||route.length<best.route.length))best={site:candidate,route,item:k};
    }
    if(!best)return {ok:false,message:lastReason};
    ({site,path: path,item}={site:best.site,path:best.route,item:best.item});
    dest={x:site.x,y:site.y};
  }
  const d=duration(type,qty);
  return {ok:true,job:{id:0,type,siteId:site?.id??null,targetId:target?.id??null,item,qty,direction,
    x:dest.x,y:dest.y,path,style,phase:path.length?'moving':'working',duration:d,remaining:d,
    createdAt:s.time,workStartedAt:path.length?null:s.time,repeat,
    repeatUntil:repeat?s.time+LIMITS.repeatHours:null,automatic:false}};
}
function cancel(s,a,reason,kind='job-cancelled'){
  if(!a.job)return false;
  const j=a.job;a.job=null;
  s.metrics.cancelled++;
  log(s,kind,a.name+': '+reason,a,j);
  return true;
}
function queue(s,a,p,automatic=false,keepUntil=null){
  const job=p.job;
  if(a.job)cancel(s,a,'ordem substituída.');
  job.id=++s.jobSeq;job.automatic=automatic;
  if(keepUntil!==null)job.repeatUntil=keepUntil;
  a.job=job;s.metrics.queued++;
  log(s,'job-queued',a.name+' iniciou '+job.type+(job.siteId?' em rota para '+siteById(s,job.siteId)?.name:'' )+'.',a,job);
  return permit(job.phase==='moving'?'Ordem aceita. O percurso começa quando o relógio avançar.':'Ordem aceita. A tarefa exige tempo real de jogo.');
}
function die(s,a,reason){
  if(!a.alive)return;
  cancel(s,a,'morte interrompeu a tarefa.');
  a.alive=false;a.health=0;a.guard=0;a.deathTime=s.time;s.metrics.deaths++;
  for(const b of s.actors)if(b.alive&&b.job?.targetId===a.id)cancel(s,b,'o alvo morreu.');
  log(s,'death',a.name+' morreu ('+reason+').',a,null,{effects:{reason,x:a.x,y:a.y}});
}
function successor(s,cmd){
  const former=getPlayer(s);
  if(!former||former.alive)return reject('A sucessão só é possível após a morte.');
  const eligible=livingHumans(s);
  const heir=cmd.targetId==null?eligible.find(a=>a.faction===former.faction)??eligible[0]:
    eligible.find(a=>a.id===cmd.targetId);
  if(!heir)return reject('Não há pessoa viva elegível. O mundo continua.');
  if(cmd.name!==undefined&&(!text(cmd.name,48)||!cmd.name.trim()))return reject('Nome inválido.');
  cancel(s,heir,'assumiu a linhagem.');
  const oldId=heir.id;
  s.lineage.push({personId:former.personId,name:former.name,deathTime:former.deathTime,
    age:former.age,rank:former.progress.rank,heirPersonId:heir.personId});
  if(s.lineage.length>128)s.lineage.shift();
  for(const k of GOODS)s.estate[k]+=former.inventory[k];
  s.actors=s.actors.filter(a=>a!==former);
  heir.id='player';heir.role='cultivator';heir.name=cleanName(cmd.name,heir.name);
  for(const a of s.actors){
    if(a.job?.targetId===oldId||a.job?.targetId==='player')cancel(s,a,'mudança de identidade acompanhada.');
    delete a.relations.player;delete a.relations[oldId];
  }
  heir.relations={};s.metrics.successions++;
  log(s,'successor',heir.name+' assumiu a jornada no mesmo mundo.',heir,null,{effects:{ancestor:former.personId}});
  return permit('A linhagem prossegue.');
}
export function command(s,cmd){
  if(!record(cmd)||typeof cmd.type!=='string')return reject('Ordem inválida.');
  const a=getPlayer(s);
  if(cmd.type==='successor')return successor(s,cmd);
  if(!a?.alive)return reject('O cultivador morreu. Escolha um sucessor.');
  if(cmd.type==='cancel'){
    if(!a.job)return reject('Nenhuma tarefa para cancelar.');
    cancel(s,a,'cancelamento manual.');return permit('Tarefa cancelada.');
  }
  if(cmd.type==='autopilot'){
    if(typeof cmd.enabled!=='boolean')return reject('Autonomia exige um valor verdadeiro ou falso.');
    if(a.auto===cmd.enabled)return permit('Autonomia já está neste modo.');
    a.auto=cmd.enabled;
    if(!a.auto&&a.job?.automatic)cancel(s,a,'autonomia desativada.');
    log(s,'autopilot',a.name+(a.auto?' ativou':' desativou')+' a rotina de sobrevivência.',a);
    return permit(a.auto?'Rotina de sobrevivência ativada.':'Controle inteiramente manual.');
  }
  const p=plan(s,a,cmd);
  return p.ok?queue(s,a,p):reject(p.message);
}
function issue(s,a,cmd){
  const p=plan(s,a,cmd);if(!p.ok)return false;
  queue(s,a,p,true);return true;
}
function nearestEnemy(s,a){
  let best=null;
  for(const b of s.actors){
    if(!b.alive||b===a)continue;
    const hostile=(a.faction==='wild'&&b.faction!=='wild'&&dist(a,b)<=2)||
      (a.role==='guard'&&(b.faction==='wild'||(a.relations[b.id]??0)<-25))||
      ((a.relations[b.id]??0)<=-70);
    if(hostile&&dist(a,b)<=5&&(!best||dist(a,b)<dist(a,best)))best=b;
  }
  return best;
}
function restPlan(s,a){
  if(a.inventory.coins>=6){
    const p=plan(s,a,{type:'rest',siteId:'village-west'}),q=plan(s,a,{type:'rest',siteId:'village-east'});
    const best=[p,q].filter(x=>x.ok).sort((l,r)=>l.job.path.length-r.job.path.length)[0];
    if(best&&best.job.path.length<=(a.inventory.coins>=20&&a.inventory.food&&a.hunger<60?50:14)){queue(s,a,best,true);return true;}
  }
  return issue(s,a,{type:'rest'});
}
function survival(s,a){
  if(a.hunger>=55&&a.inventory.food>0)return issue(s,a,{type:'eat'});
  if(a.inventory.food===0&&a.hunger>=40){
    if(a.energy===0)return restPlan(s,a);
    const candidates=[
      plan(s,a,{type:'trade',item:'food',qty:2,direction:'buy'}),
      plan(s,a,{type:'trade',item:'food',qty:1,direction:'buy'}),
      plan(s,a,{type:'gather',siteId:'farm',qty:3}),
      plan(s,a,{type:'gather',siteId:'farm',qty:1})
    ].filter(p=>p.ok);
    const cost=p=>p.job.path.length+p.job.duration*2;
    const sorted=candidates.sort((a,b)=>cost(a)-cost(b));
    const purchased=sorted.find(p=>p.job.type==='trade'&&p.job.qty===2);
    const chosen=a.inventory.coins>=12&&purchased&&a.hunger<85?purchased:sorted[0];
    if(chosen){queue(s,a,chosen,true);return true;}
  }
  if(a.health<=45||a.energy<=35){
    if(restPlan(s,a))return true;
  }
  return false;
}
function commerce(s,a,item,minimum){
  const amount=Math.min(6,a.inventory[item]-(item==='food'?3:item==='ore'?1:0));
  if(amount<minimum)return false;
  for(let qty=amount;qty>=1;qty--)if(issue(s,a,{type:'trade',item,qty,direction:'sell'}))return true;
  return false;
}
function producer(s,a,kind,item){
  if(commerce(s,a,item,3))return true;
  if(a.inventory[item]>=(item==='food'?12:18))return false;
  if(a.inventory.ore===0&&item!=='ore'&&a.inventory.coins>=12&&issue(s,a,{type:'trade',item:'ore',qty:1,direction:'buy'}))return true;
  const qty=Math.min(a.inventory.ore?6:3,LIMITS.bag-a.inventory[item]);
  return issue(s,a,{type:'gather',siteId:kind,qty});
}
function npcAgenda(s,a){
  // Decisions at task boundaries, not a random narration. Declared priorities
  // compete for finite stock, time, energy and reachable paths.
  if(survival(s,a))return;
  if(a.id==='player')return;
  // Specialization: rich non-farmers prefer buying their food reserve to
  // abandoning their productive trade and harvesting every meal themselves.
  if(a.role!=='farmer'&&a.role!=='beast'&&a.inventory.coins>=12&&a.inventory.food<5){
    if([4,2,1].some(qty=>issue(s,a,{type:'trade',item:'food',qty,direction:'buy'})))return;
  }
  // A real trip to a village, a room paid from the character's wallet, and
  // replenishment of the treasury. Free field resting remains possible.
  if(a.role!=='beast'&&a.inventory.coins>=20&&a.inventory.food>0&&a.hunger<60&&
    a.health>50&&s.time-a.lastLodging>=120&&a.energy<95&&restPlan(s,a))return;
  if(a.role!=='beast'&&a.inventory.remedies===0&&a.inventory.coins>=30&&issue(s,a,{type:'trade',item:'remedies',qty:1,direction:'buy'}))return;
  const enemy=nearestEnemy(s,a);
  if(enemy&&a.health>30&&a.energy>=15&&issue(s,a,{type:'attack',targetId:enemy.id}))return;
  if(a.role==='farmer'){if(producer(s,a,'farm','food'))return;}
  else if(a.role==='herbalist'){if(producer(s,a,'grove','herbs'))return;}
  else if(a.role==='miner'){if(producer(s,a,'mine','ore'))return;}
  else if(a.role==='trader'){
    if(['food','herbs','ore','remedies'].some(k=>commerce(s,a,k,2)))return;
    if(producer(s,a,'farm','food')||producer(s,a,'grove','herbs'))return;
  }else if(a.role==='artisan'){
    if(commerce(s,a,'remedies',1))return;
    if(a.inventory.remedies<6&&issue(s,a,{type:'craft',siteId:'workshop'}))return;
    if(a.inventory.herbs<2&&issue(s,a,{type:'trade',siteId:'market',item:'herbs',qty:2,direction:'buy'}))return;
    if(a.inventory.ore<1&&issue(s,a,{type:'trade',siteId:'market',item:'ore',qty:1,direction:'buy'}))return;
    if(a.inventory.remedies<6&&a.inventory.herbs<2&&issue(s,a,{type:'gather',siteId:'grove',qty:3}))return;
    if(a.inventory.remedies<6&&a.inventory.ore<1&&issue(s,a,{type:'gather',siteId:'mine',qty:2}))return;
  }else if((a.role==='cultivator'||a.role==='scholar')&&a.progress.rank<4){
    if(issue(s,a,{type:'advance'}))return;
    const p=a.progress;
    const venue=applicableSites(s,'advance')[0];
    const need=explainPractice(s.profileId,a,venue,'advance').needed;
    const neededOre=need?.ore??(s.profileId==='xuanhuan'&&p.body>=6&&p.mastery>=3&&a.inventory.ore===0?1:0);
    if(neededOre>a.inventory.ore){
      const qty=Math.min(3,Math.max(1,neededOre-a.inventory.ore));
      if(issue(s,a,{type:'trade',item:'ore',qty,direction:'buy'})||issue(s,a,{type:'gather',siteId:'mine',qty}))return;
    }
    const neededHerbs=need?.herbs??0;
    if(neededHerbs>a.inventory.herbs){
      const qty=Math.min(3,Math.max(1,neededHerbs-a.inventory.herbs));
      if(issue(s,a,{type:'trade',item:'herbs',qty,direction:'buy'})||issue(s,a,{type:'gather',siteId:'grove',qty}))return;
    }
    // The contemplative Xianxia route needs power *and* insight; study at
    // the sanctuary does not grant discipline/mastery. The agenda follows
    // attainable deficits rather than looping on an impossible skill.
    const powerGoal=[12,32,60,100][p.rank],insightGoal=[5,10,18,28][p.rank];
    const learn=s.profileId==='xianxia'?
      (p.power>=powerGoal&&(p.insight<insightGoal||p.strain>25)):
      (a.role==='scholar'?p.insight<p.power+6:(p.insight<5+p.rank*6||p.mastery<2+p.rank*4));
    if(issue(s,a,{type:learn?'study':'train'}))return;
    if(issue(s,a,{type:learn?'train':'study'}))return;
  }else if((a.role==='cultivator'||a.role==='scholar')&&a.progress.rank===4){
    if(producer(s,a,'grove','herbs'))return;
  }else if(a.role==='guard'||a.role==='beast'){
    const home=siteById(s,a.homeId);
    const d=randInt(s,-4,4),e=randInt(s,-4,4);
    if(issue(s,a,{type:'move',x:home.x+d,y:home.y+e}))return;
  }
  // Finite market saturation or exhausted mines alter decisions. There is no
  // free monetary reward; if work fails, seek food-producing work or rest.
  if(a.id!=='player'&&a.inventory.food<4){
    if(a.role!=='farmer'&&a.role!=='beast'&&a.inventory.coins>=12&&
      [4,2,1].some(qty=>issue(s,a,{type:'trade',item:'food',qty,direction:'buy'})))return;
    if(producer(s,a,'farm','food'))return;
  }
  if(a.energy<85||a.health<95)restPlan(s,a);
}
function regenerate(s){
  // Deposits are physical: stored food spoils, herbs dry out, and facilities
  // use a little ore for upkeep. These are explicit sinks, never currency.
  if(s.time%24===0)for(const site of s.world.sites.filter(x=>['market','village','school'].includes(x.kind))){
    const uses={food:site.stock.food>0?Math.max(1,Math.floor(site.stock.food*0.015)):0,
      herbs:s.time%168===0&&site.stock.herbs>0?1:0,
      ore:s.time%336===0&&site.stock.ore>0?1:0,
      remedies:s.time%720===0&&site.stock.remedies>0?1:0};
    const delta={};
    for(const [k,n] of Object.entries(uses))if(n){site.stock[k]-=n;s.metrics.consumed[k]+=n;delta[k]=-n;}
    if(Object.keys(delta).length)log(s,'resource-used',site.name+' sofreu perdas de conservação e manutenção.',null,null,{siteId:site.id,effects:{stockDelta:delta}});
  }
  // Explicit sources; the market does not spawn goods/coins. Initial and
  // regenerated production are separately accounted for in event effects.
  for(const [id,item,every,amount] of [['farm','food',6,4],['grove','herbs',12,3],['mine','ore',24,4]]){
    if(s.time%every)continue;
    const site=siteById(s,id);const delta=Math.min(amount,site.capacity[item]-site.stock[item]);
    if(delta<=0)continue;
    site.stock[item]+=delta;s.metrics.created[item]+=delta;
    log(s,'resource-regenerated',site.name+' produziu '+delta+' '+ITEMS[item]+'.',null,null,
      {siteId:id,effects:{stockDelta:{[item]:delta}}});
  }
}
function migrate(s){
  if(s.time%168!==0||s.migrationPool<=0||livingHumans(s).length>=24||s.actors.length>=LIMITS.actors)return;
  const site=['village-west','village-east'].map(id=>siteById(s,id)).find(x=>x.stock.food>=3);
  if(!site)return;
  // The finite initial external cohort only enters at a settlement which can
  // host a traveler. Food and coins come out of that settlement's actual stock.
  const bag=emptyBag();bag.food=3;bag.coins=Math.min(8,site.stock.coins);site.stock.food-=bag.food;site.stock.coins-=bag.coins;
  const role=HUMAN_ROLES[randInt(s,0,HUMAN_ROLES.length-1)];
  const a=createActor(s,role,site,null,false,bag);s.actors.push(a);s.migrationPool--;s.metrics.migrations++;
  log(s,'migration',a.name+' chegou pela rota da aldeia.',a,null,
    {siteId:site.id,effects:{stockDelta:{food:-bag.food,coins:0-bag.coins},inventoryDelta:{food:bag.food,coins:bag.coins}}});
}
function snapshotEntity(a){return {inventory:{...a.inventory},health:a.health,hunger:a.hunger,energy:a.energy,progress:{...a.progress},guard:a.guard};}
function diff(o,n,keys){const out={};for(const k of keys)if((n[k]??0)!==(o[k]??0))out[k]=(n[k]??0)-(o[k]??0);return out;}
function effects(before,a,oldSite,site,oldTarget,target){
  return {inventoryDelta:diff(before.inventory,a.inventory,GOODS),
    stockDelta:site?diff(oldSite,site.stock,GOODS):{},progressDelta:diff(before.progress,a.progress,PROGRESS_KEYS),
    healthDelta:a.health-before.health,hungerDelta:a.hunger-before.hunger,energyDelta:a.energy-before.energy,
    targetHealthDelta:target?target.health-oldTarget.health:0,targetInventoryDelta:target?diff(oldTarget.inventory,target.inventory,GOODS):{}};
}
function accountCompletion(s,a,j,e){
  s.metrics.completed++;
  if(a.id!=='player'){
    s.metrics.npcCompleted++;
    if(j.type==='gather')s.metrics.npcGathers++;
    if(j.type==='trade')s.metrics.npcTrades++;
    if(j.type==='eat')s.metrics.npcMeals++;
    if(['train','study','advance'].includes(j.type))s.metrics.npcPractices++;
  }
  if(j.type==='trade')s.metrics.tradeVolume+=Math.abs(e.inventoryDelta.coins??0);
  if(j.type==='gather'&&j.qty>3)s.metrics.consumed.ore++;
  if(j.type==='eat')s.metrics.consumed.food+=-(e.inventoryDelta.food??0);
  if(j.type==='craft'){
    for(const k of ['herbs','ore'])s.metrics.consumed[k]+=Math.max(0,-(e.inventoryDelta[k]??0));
    s.metrics.created.remedies+=Math.max(0,e.inventoryDelta.remedies??0);
  }
  if(j.type==='rest')s.metrics.consumed.remedies+=Math.max(0,-(e.inventoryDelta.remedies??0));
  if(['train','study','advance'].includes(j.type)){s.metrics.consumed.ore+=Math.max(0,-(e.inventoryDelta.ore??0));s.metrics.consumed.herbs+=Math.max(0,-(e.inventoryDelta.herbs??0));}
  if(j.type==='attack'){s.metrics.attacks++;if(j.style==='impact')s.metrics.consumed.ore++;}
}
function searchRepeat(s,a,j){
  if(!j.repeat||!a.alive||s.time>=j.repeatUntil||a.hunger>=70||a.energy<20||a.health<40)return;
  if(nearestEnemy(s,a))return;
  if(j.type==='rest'&&a.energy>=95&&a.health>=95)return;
  if(['train','study'].includes(j.type)){
    const gate=applicableSites(s,'advance').some(site=>explainPractice(s.profileId,a,site,'advance').ok);
    if(gate){log(s,'repeat-stopped',a.name+' está pronto para decidir o próximo avanço.',a,j);return;}
  }
  const p=plan(s,a,{type:j.type,siteId:j.siteId,item:j.item,qty:j.qty,direction:j.direction,repeat:true});
  if(p.ok)queue(s,a,p,j.automatic,j.repeatUntil);
  else log(s,'repeat-stopped',a.name+': '+p.message,a,j);
}
function complete(s,a,j){
  const site=j.siteId===null?null:siteById(s,j.siteId);
  const target=j.targetId===null?null:byId(s,j.targetId);
  if(site&&!same(a,site)||j.type==='attack'&&(!target?.alive||dist(a,target)>1)){
    a.job=null;s.metrics.failed++;log(s,'job-failed','O local ou alvo já não está alcançado.',a,j);return;
  }
  const before=snapshotEntity(a),oldSite=site?{...site.stock}:null,oldTarget=target?snapshotEntity(target):null;
  // Detach the committing job before a target death cancels other pursuers.
  a.job=null;
  let result=permit('Tarefa cumprida.');
  if(j.type==='gather'){
    result=preflight(s,a,j.type,site,j.item,j.qty,j.direction);
    if(result.ok){site.stock[j.item]-=j.qty;if(j.qty>3)a.inventory.ore--;a.inventory[j.item]+=j.qty;a.energy=Math.max(0,a.energy-5);
      result=permit(a.name+' recolheu '+j.qty+' '+ITEMS[j.item]+' de '+site.name+'.');}
  }else if(j.type==='eat'){
    result=preflight(s,a,j.type,null,null,0,null);
    if(result.ok){a.inventory.food--;a.hunger=Math.max(0,a.hunger-70);result=permit(a.name+' fez uma refeição.');}
  }else if(j.type==='rest'){
    result=preflight(s,a,'rest',site,null,0,null);
    if(result.ok){
      if(site){a.inventory.coins-=2;site.stock.coins+=2;a.lastLodging=s.time;}
      a.energy=Math.min(100,a.energy+(site?85:65));if(a.hunger<85)a.health=Math.min(100,a.health+(site?18:12));
      a.progress.strain=Math.max(0,a.progress.strain-5);
      if(a.hunger<85&&a.health<75&&a.inventory.remedies){a.inventory.remedies--;a.health=Math.min(100,a.health+25);}
      result=permit(a.name+(site?' pagou 2 moedas pela hospedagem e recuperou forças.':' descansou e recuperou forças.'));
    }
  }else if(['train','study','advance'].includes(j.type))result=applyPractice(s.profileId,a,site,j.type);
  else if(j.type==='craft')result=applyCraft(a,site);
  else if(j.type==='trade')result=applyTrade(a,tradeVenue(site),j.item,j.qty,j.direction);
  else if(j.type==='guard')result=hit(s.profileId,a,null,terrain(s,a),'guard');
  else if(j.type==='attack'){
    result=hit(s.profileId,a,target,combatTerrain(s,a,target),j.style);
    if(result.ok){
      target.relations[a.id]=Math.max(-100,(target.relations[a.id]??0)-35);
      a.relations[target.id]=Math.max(-100,(a.relations[target.id]??0)-15);
      for(const b of s.actors)if(b.alive&&b.role==='guard'&&b.faction===target.faction&&dist(b,target)<=5)
        b.relations[a.id]=Math.max(-100,(b.relations[a.id]??0)-40);
      if(target.health<oldTarget.health&&target.job&&target.job.type!=='attack'&&target.job.type!=='guard')cancel(s,target,'ferimento interrompeu a tarefa.');
      if(target.health<=0){
        // The victor can carry actual possessions. Overflow remains in the estate.
        for(const k of GOODS){
          const cap=k==='coins'?LIMITS.coins:LIMITS.bag;
          const take=Math.min(target.inventory[k],cap-a.inventory[k]);a.inventory[k]+=take;target.inventory[k]-=take;
        }
        die(s,target,'combate');
      }
    }
  }
  a.job=null;
  if(!result?.ok){
    s.metrics.failed++;log(s,'job-failed',a.name+': '+(result?.message??'A tarefa falhou.'),a,j);return;
  }
  const e=effects(before,a,oldSite,site,oldTarget,target);
  accountCompletion(s,a,j,e);log(s,'job-complete',result.message??a.name+' terminou '+j.type+'.',a,j,
    {effects:e,x:a.x,y:a.y});
  if(a.health<=0){die(s,a,'ferimento ou esforço');return;}
  searchRepeat(s,a,j);
}
function movementHour(s,a,j){
  // At most four *adjacent* tiles in one game hour. Roads are faster than
  // forest; every intermediate cell has to remain traversable.
  let budget=4,moved=0;
  while(j.path.length&&budget>0){
    const p=j.path[0];
    if(!passable(s.world,p.x,p.y)||dist(a,p)!==1){
      cancel(s,a,'percurso ficou impossível.');return;
    }
    const t=s.world.tiles[p.y*s.world.width+p.x],cost=t==='road'?1:t==='forest'?3:2;
    if(cost>budget&&moved)break;
    j.path.shift();a.x=p.x;a.y=p.y;budget-=cost;moved++;
  }
  if(moved){
    a.energy=Math.max(0,a.energy-1);s.metrics.moves+=moved;
    if(a.id!=='player')s.metrics.npcMoves+=moved;
  }
  if(j.path.length===0){
    if(j.type==='move'){
      a.job=null;s.metrics.completed++;if(a.id!=='player')s.metrics.npcCompleted++;
      log(s,'job-complete',a.name+' chegou ao destino.',a,j,{x:a.x,y:a.y,effects:{distance:moved}});
    }else{
      j.phase='working';j.workStartedAt=s.time;
      log(s,'arrival',a.name+' chegou para '+j.type+'.',a,j,{x:a.x,y:a.y,cargo:{...a.inventory}});
    }
  }
}
function stepJob(s,a){
  const j=a.job;if(!j)return;
  if(j.repeat&&s.time>j.repeatUntil){cancel(s,a,'limite de duração da rotina alcançado.');return;}
  if(j.type==='attack'){
    const target=byId(s,j.targetId);
    if(!target?.alive){cancel(s,a,'alvo indisponível.');return;}
    if(dist(a,target)>1){
      const last=j.path.at(-1);
      if(j.phase!=='moving'||!last||dist(last,target)>1){
        const path=adjacentRoute(s,a,target);
        if(path===null){cancel(s,a,'o alvo escapou da rota.');return;}
        j.path=path;j.x=path.at(-1)?.x??a.x;j.y=path.at(-1)?.y??a.y;j.phase='moving';j.workStartedAt=null;j.remaining=j.duration;
      }
    }else if(j.phase==='moving'){
      j.path=[];j.x=a.x;j.y=a.y;j.phase='working';j.workStartedAt=s.time;
      return;
    }
  }
  if(j.phase==='moving'){movementHour(s,a,j);return;}
  j.remaining--;
  if(j.remaining<=0)complete(s,a,j);
}
function tick(s){
  s.time++;
  regenerate(s);
  // Actor array order is causal and stable. New migrants are appended after
  // the existing population has acted this hour.
  for(const a of s.actors){
    if(!a.alive)continue;
    a.ageHours++;a.age=Math.floor(a.ageHours/HOURS_PER_YEAR);
    a.hunger=Math.min(100,a.hunger+1);
    if(a.hunger===100)a.health=Math.max(0,a.health-2);
    if(a.ageHours>=ageLimit(a)*HOURS_PER_YEAR||a.health<=0){die(s,a,a.health<=0?'fome ou ferimentos':'longevidade');continue;}
    if(a.auto&&a.job&&a.job.type!=='eat'&&a.job.type!=='rest'&&a.job.type!=='guard'){
      const urgent=a.hunger>=76&&a.inventory.food>0;
      const seekingFood=(a.job.type==='gather'&&a.job.item==='food')||(a.job.type==='trade'&&a.job.item==='food'&&a.job.direction==='buy');
      const starving=a.hunger>=65&&!a.inventory.food&&!seekingFood;
      const exhausted=a.energy<=10&&!seekingFood;
      if(urgent||exhausted||starving){
        cancel(s,a,urgent||starving?'a fome exige uma pausa.':'a exaustão exige uma pausa.');
        if(urgent)issue(s,a,{type:'eat'});else if(starving)survival(s,a);else issue(s,a,{type:'rest'});
      }
    }
    if(!a.job&&a.auto)npcAgenda(s,a);
    if(a.job)stepJob(s,a);
  }
  migrate(s);archiveOld(s);
}
export function advance(s,hours){
  if(!int(hours,0,LIMITS.advance)||!int(s?.time,0,LIMITS.time-hours))
    throw new RangeError('Intervalo de simulação inválido.');
  for(let n=0;n<hours;n++)tick(s);
  return s;
}

const validBag=(o,max=LIMITS.coins)=>record(o)&&Object.keys(o).length===GOODS.length&&
  GOODS.every(k=>int(o[k],0,max));
function validWorld(w){
  if(!record(w)||!int(w.width,1,256)||!int(w.height,1,256)||!Array.isArray(w.tiles)||
    w.tiles.length!==w.width*w.height||!w.tiles.every(t=>TERRAIN.has(t))||
    !Array.isArray(w.sites)||w.sites.length!==10)return false;
  const mandatory=['village-west','village-east','market','school','farm','grove','mine','sanctum','workshop','ruin'];
  const ids=new Set(),positions=new Set();
  for(const s of w.sites){
    if(!record(s)||!mandatory.includes(s.id)||ids.has(s.id)||!text(s.name,120)||
      !text(s.faction,40)||!['village','market','school','farm','grove','mine','sanctum','workshop','ruin'].includes(s.kind)||
      !int(s.x,0,w.width-1)||!int(s.y,0,w.height-1)||positions.has(s.x+','+s.y)||!passable(w,s.x,s.y)||
      !validBag(s.stock)||!validBag(s.capacity)||GOODS.some(k=>s.stock[k]>s.capacity[k]))return false;
    ids.add(s.id);positions.add(s.x+','+s.y);
  }
  return true;
}
function validJob(s,a){
  const j=a.job;if(j===null)return true;
  if(!record(j)||!TYPES.has(j.type)||!int(j.id,1,s.jobSeq)||!['moving','working'].includes(j.phase)||
    !int(j.createdAt,0,s.time)||!int(j.x,0,s.world.width-1)||!int(j.y,0,s.world.height-1)||
    !passable(s.world,j.x,j.y)||!Array.isArray(j.path)||j.path.length>4096||
    !int(j.qty,0,20)||j.duration!==duration(j.type,j.qty)||!int(j.remaining,0,j.duration)||
    typeof j.repeat!=='boolean'||typeof j.automatic!=='boolean')return false;
  if(j.type==='move'&&(j.phase!=='moving'||j.remaining!==0))return false;
  if(j.type!=='move'&&j.remaining<1)return false;
  if(j.repeat&&(!REPEATABLE.has(j.type)||!int(j.repeatUntil,j.createdAt-LIMITS.repeatHours,s.time+LIMITS.repeatHours)))return false;
  if(!j.repeat&&j.repeatUntil!==null)return false;
  if(j.phase==='moving'&&(j.path.length===0||j.workStartedAt!==null))return false;
  if(j.phase==='working'&&(j.path.length!==0||!int(j.workStartedAt,j.createdAt,s.time)))return false;
  let prior=a;
  for(const t of j.path){
    if(!record(t)||!int(t.x,0,s.world.width-1)||!int(t.y,0,s.world.height-1)||dist(prior,t)!==1||
      !passable(s.world,t.x,t.y))return false;
    prior=t;
  }
  if(j.siteId!==null){
    const site=siteById(s,j.siteId);
    if(!site||!applicableSites(s,j.type).some(x=>x.id===site.id)||
      (j.phase==='moving'&&!same(prior,site))||(j.phase==='working'&&!same(a,site)))return false;
    if(j.type==='gather'&&(j.item!==GOOD_SITE[site.kind]||!int(j.qty,1,10)))return false;
    if(j.type==='trade'&&(!own(ITEMS,j.item)||j.item==='coins'||!int(j.qty,1,20)||!['buy','sell'].includes(j.direction)))return false;
  }else if(!['move','eat','rest','guard','attack'].includes(j.type))return false;
  if(j.type==='attack'&&(!text(j.targetId,40)||!byId(s,j.targetId)?.alive||j.targetId===a.id||
    !['strike',s.profileId==='xianxia'?'pulse':'impact'].includes(j.style)))return false;
  if(j.type==='guard'&&j.style!=='guard'||j.type!=='attack'&&j.type!=='guard'&&j.style!==null)return false;
  if(j.type!=='attack'&&j.targetId!==null)return false;
  if(j.type==='move'&&!same(prior,j))return false;
  return true;
}
function validActor(s,a){
  if(!record(a)||!text(a.id,40)||!text(a.personId,40)||!text(a.name,48)||
     ![...HUMAN_ROLES,'beast'].includes(a.role)||!text(a.faction,40)||!siteById(s,a.homeId)||
     !int(a.x,0,s.world.width-1)||!int(a.y,0,s.world.height-1)||!passable(s.world,a.x,a.y)||
     !int(a.health,0,100)||!int(a.hunger,0,100)||!int(a.energy,0,100)||!int(a.ageHours,0,Number.MAX_SAFE_INTEGER)||
     a.age!==Math.floor(a.ageHours/HOURS_PER_YEAR)||typeof a.alive!=='boolean'||typeof a.auto!=='boolean'||
     !int(a.guard,0,1)||!int(a.lastLodging,0,s.time)||!validBag(a.inventory)||GOODS.some(k=>k!=='coins'&&a.inventory[k]>LIMITS.bag)||
     !record(a.progress)||Object.keys(a.progress).length!==PROGRESS_KEYS.length||
     !PROGRESS_KEYS.every(k=>int(a.progress[k],0,k==='rank'?PROFILES[s.profileId].stages.length-1:k==='strain'?100:1000000))||
     !record(a.relations)||Object.keys(a.relations).length>LIMITS.actors||
     !Object.entries(a.relations).every(([id,n])=>text(id,40)&&int(n,-100,100)))return false;
  if(a.alive&&(a.health===0||a.deathTime!==null||a.ageHours>=ageLimit(a)*HOURS_PER_YEAR))return false;
  if(!a.alive&&(a.health!==0||a.job!==null||!int(a.deathTime,0,s.time)))return false;
  return validJob(s,a);
}
function validEvents(s){
  if(!Array.isArray(s.events)||s.events.length>60000||!record(s.history)||!int(s.history.count,0,s.eventSeq)||
    s.eventSeq!==s.history.count+s.events.length||!Array.isArray(s.history.kinds)||s.history.kinds.length>50)return false;
  if(s.history.count===0){if(s.history.firstTime!==null||s.history.lastTime!==null||s.history.kinds.length)return false;}
  else if(!int(s.history.firstTime,0,s.time)||!int(s.history.lastTime,s.history.firstTime,s.time)||
    !s.history.kinds.every(k=>record(k)&&text(k.kind,40)&&int(k.count,1,s.history.count))||
    new Set(s.history.kinds.map(k=>k.kind)).size!==s.history.kinds.length||
    s.history.kinds.reduce((n,k)=>n+k.count,0)!==s.history.count)return false;
  let prior=s.history.lastTime??0,id=s.history.count;
  for(const e of s.events){
    if(!record(e)||e.id!==++id||!int(e.time,prior,s.time)||!text(e.kind,40)||!text(e.text,500)||
      !(e.actorId===null||text(e.actorId,40))||!(e.personId===null||text(e.personId,40))||
      !(e.jobId===null||int(e.jobId,1,s.jobSeq))||!(e.type===null||TYPES.has(e.type))||
      !(e.siteId===null||siteById(s,e.siteId))||!(e.targetId===null||text(e.targetId,40)))return false;
    prior=e.time;
  }
  return true;
}
function validate(s){
  try{
    if(!record(s)||s.version!==2||!int(s.seed,0,0xffffffff)||!own(PROFILES,s.profileId)||!int(s.time,0,LIMITS.time)||
      !int(s.rng,0,0xffffffff)||!int(s.eventSeq,1)||!int(s.jobSeq)||!int(s.nextActorId,1)||
      !int(s.migrationPool,0,64)||!validWorld(s.world)||!Array.isArray(s.actors)||
      s.actors.length<1||s.actors.length>LIMITS.actors||!Array.isArray(s.lineage)||s.lineage.length>128||
      !validBag(s.estate,Number.MAX_SAFE_INTEGER)||!record(s.metrics))return false;
    if(s.actors.filter(a=>a?.id==='player').length!==1||
       new Set(s.actors.map(a=>a.id)).size!==s.actors.length||
       new Set(s.actors.map(a=>a.personId)).size!==s.actors.length||!s.actors.every(a=>validActor(s,a)))return false;
    const jobs=s.actors.flatMap(a=>a.job?[a.job.id]:[]);
    if(new Set(jobs).size!==jobs.length)return false;
    const keys=['queued','completed','failed','cancelled','moves','npcMoves','npcCompleted','npcGathers','npcTrades',
      'npcMeals','npcPractices','tradeVolume','attacks','deaths','successions','migrations'];
    if(!keys.every(k=>int(s.metrics[k]))||!validBag(s.metrics.created,Number.MAX_SAFE_INTEGER)||
      !validBag(s.metrics.consumed,Number.MAX_SAFE_INTEGER)||s.metrics.npcCompleted>s.metrics.completed||
      s.metrics.npcMoves>s.metrics.moves||s.metrics.queued!==s.metrics.completed+s.metrics.failed+s.metrics.cancelled+jobs.length)return false;
    if(!s.lineage.every(l=>record(l)&&text(l.personId,40)&&text(l.heirPersonId,40)&&text(l.name,48)&&
      int(l.deathTime,0,s.time)&&int(l.age)&&int(l.rank,0,4)))return false;
    return validEvents(s);
  }catch{return false;}
}
export function serialize(s){return JSON.stringify(s);}
export function deserialize(textValue){
  if(typeof textValue!=='string'||textValue.length>LIMITS.saveChars)throw new TypeError('Save inválido ou grande demais.');
  let s;try{s=JSON.parse(textValue);}catch{throw new TypeError('JSON de save inválido.');}
  if(!validate(s))throw new TypeError('Formato ou dados de save inválidos.');
  return s;
}
