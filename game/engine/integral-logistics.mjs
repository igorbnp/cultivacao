import {geopoliticalDepartureBlocked,geopoliticalDepartureOrder,localRestriction} from './integral-geopolitical-logistics.mjs';
import {addResource} from './integral-wide-ledger.mjs';
import {wasControlledActor} from './integral-controller-slots.mjs';
/**
 * Physical logistics for the integrated V6 world. Existing actors, routes,
 * sites, resource ledger, society contacts and world clock remain authoritative.
 * New mechanic is absent from legacy saves until explicitly adopted.
 */
import { siteFor, siteRoutes, hubSiteId } from './integral-locality.mjs';
import { emit, projectWorld } from './integral-world.mjs';

const VERSION=1, clone=structuredClone;
const int=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const id=x=>typeof x==='string'&&/^[\w.:-]{1,128}$/.test(x)&&!['__proto__','prototype','constructor'].includes(x);
const own=(o,k)=>!!o&&Object.hasOwn(o,k);
const fail=reason=>({ok:false,reason}), ok=result=>({ok:true,result});
const resources=Object.freeze(['food','water','coin','materials','essence']), bag=()=>Object.fromEntries(resources.map(k=>[k,0]));
const goodBag=b=>rec(b)&&Object.keys(b).length===resources.length&&resources.every(k=>own(b,k)&&int(b[k]));
const add=(o,k,n)=>{if(!int(n)||!int(o[k]+n))throw Error('Unsafe logistics ledger');o[k]+=n;};
const spend=(s,a,k,n)=>{if(!int(a.inventory[k],n))throw Error('Logistics funds changed');a.inventory[k]-=n;addResource(s,'consumed',k,n);};
const stationed=(s,a)=>!!(a?.alive&&!a.travel&&siteFor(s,a));
const gateRoute=r=>r?.kind==='world-gate';
const hash=(seed,key)=>{let n=(seed^2166136261)>>>0;for(const c of key)n=Math.imul(n^c.charCodeAt(0),16777619)>>>0;return n;};
const genre=s=>s.genreProfile?.id??'xianxia';
const gateCache=new WeakMap();
function worldGates(s){if(!gateCache.has(s))gateCache.set(s,Object.values(s.routes).filter(gateRoute));return gateCache.get(s);}

// A seasonal opening is established by physical conditions of the gate;
// no untrusted player action sets a canonical route open.
export function passageCalendar(s,r,day=s.day) {
 if(!gateRoute(r))throw TypeError('Not a world gate.');
 const n=hash(s.seed,r.id),x=genre(s)==='xuanhuan';
 const cycle=(x?180:730)+(n%4)*(x?30:180),window=(x?35:60)+n%24;
 const offset=hash(s.seed,r.id+':epoch')%cycle;
 const phase=((day-offset)%cycle+cycle)%cycle;
 const open=phase<window;
 return {cycle,window,offset,open,nextOpenDay:open?day:day+cycle-phase,closesDay:open?day+window-phase:null};
}
function gateAt(s,a,to=null){
 if(!stationed(s,a)||a.site!==hubSiteId(a.region))return [];
 return worldGates(s).filter(r=>(r.from===a.region||r.to===a.region)&&(!to||hubSiteId(r.from===a.region?r.to:r.from)===to));
}
function syncGates(s) {
 for(const r of worldGates(s)){
  const open=gateAwakened(s,r.id)&&passageCalendar(s,r).open;
  if(r.open===open)continue;
  r.open=open;
  for(const [from,to] of [[r.from,r.to],[r.to,r.from]]){
   const neighbors=s.regions[from].neighbors;
   if(open){if(!neighbors.includes(to))neighbors.push(to);}
   else {const i=neighbors.indexOf(to);if(i>=0)neighbors.splice(i,1);}
  }
 }
}
export function initLogistics(s){
 if(s.logistics)return s;
 s.logistics={version:VERSION,sequence:0,jobs:{},awakened:{}};
 // A historical authorized opening is retained as an adoption fact, not a fabricated payment.
 for(const r of worldGates(s))if(r.open)s.logistics.awakened[r.id]={day:s.day,by:null,legacy:true};
 syncGates(s);
 return s;
}
export function gateAwakened(s,route){return !!s.logistics&&own(s.logistics.awakened,route);}
export function activateLogisticsGate(s,route,aid){
 const a=s.actors[aid],r=s.routes[route],p=s.progression?.permits?.[aid+'|'+route];
 if(!s.logistics||!gateAt(s,a).includes(r)||gateAwakened(s,route)||p?.status!=='used'||p.endpoint!==a.region||a.rank<3)throw Error('Canonical gate awakening lacks authorization.');
 s.logistics.awakened[route]={day:s.day,by:aid,legacy:false};syncGates(s);
}
function toll(s,r) {
 const level=Number(r.id.split('-')[1])||0;
 return genre(s)==='xuanhuan'?{coin:12+2*level,essence:2+level,materials:2}:{coin:8+2*level,essence:1+level,materials:0};
}
function gatePermission(s,a){
 if(s.day-a.bornAt<16*365||a.rank<1)return false;
 if(genre(s)==='xuanhuan')return a.skills.craft>=2&&!!s.genreRecords?.[a.id]?.observations?.some(o=>o.site===a.site&&o.kind==='resonant-vein');
 return a.skills.cultivation>=2;
}
function occupied(s,route,from){
 // Directional passage slots count travellers/couriers entered locally,
 // not unseen travellers on the opposite end of the gate.
 return Object.values(s.actors).filter(a=>a.alive&&a.travel?.routeId===route&&a.travel.fromSite===from).length+
 Object.values(s.logistics.jobs).filter(j=>j.status==='in-flight'&&j.path[j.index]?.route===route&&j.path[j.index]?.from===from).length;
}
export function prepareLogisticsTravel(s,aid,x){
 if(!s.logistics)return null;
 const a=s.actors[aid],g=gateAt(s,a,x.to)[0];
 if(!g)return null;
 const calendar=passageCalendar(s,g),site=siteFor(s,a),fee=toll(s,g);
 if(!gateAwakened(s,g.id))return fail('Portal dormente; requer despertar autorizado.');
 if(!calendar.open||!g.open)return fail('Passagem fechada; consulte o calendário local.');
 if(geopoliticalDepartureBlocked(s,{route:g,fromRegion:a.region}))return fail('Partida restringida por ordem pública local vigente.');
 if(!gatePermission(s,a))return fail('Passagem exige formação, qualificação e experiência compatíveis com o mundo.');
 if(a.inventory.food<g.days||a.inventory.water<g.days)return fail('A travessia exige provisões diárias suficientes.');
 if(Object.entries(fee).some(([k,n])=>a.inventory[k]<n)||site.stock.coin+fee.coin>site.capacity.coin)return fail('Taxa ou combustível da passagem indisponível.');
 if(occupied(s,g.id,a.site)>=2)return fail('Vagas locais na passagem esgotadas.');
 const destination=g.from===a.region?g.to:g.from;
 return {ok:true,duration:g.days,routeId:g.id,routeKind:g.kind,from:a.region,to:destination,fromSite:a.site,toSite:hubSiteId(destination),
  gatePassage:{version:VERSION,departedAt:s.day,arrivesAt:s.day+g.days,fee}};
}
export function beginLogisticsTravel(s,aid,pre){
 const a=s.actors[aid],g=s.routes[pre.routeId],site=siteFor(s,a),actual=toll(s,g);
 // Called on a cloned candidate immediately AFTER engine has set a.travel.
 if(!s.logistics||!gateRoute(g)||!gateAwakened(s,g.id)||!g.open||!passageCalendar(s,g).open||!site||!a.travel||
 a.travel.routeId!==g.id||a.travel.fromSite!==site.id||a.site!==pre.fromSite||pre.gatePassage?.departedAt!==s.day||
 geopoliticalDepartureBlocked(s,{route:g,fromRegion:a.region})||!gatePermission(s,a)||a.inventory.food<g.days||a.inventory.water<g.days||occupied(s,g.id,site.id)>2||
 pre.gatePassage.arrivesAt!==s.day+g.days||Object.entries(actual).some(([k,n])=>pre.gatePassage.fee[k]!==n||a.inventory[k]<n)||
 site.stock.coin+actual.coin>site.capacity.coin)throw Error('Gate entry is no longer available.');
 a.inventory.coin-=actual.coin;add(site.stock,'coin',actual.coin);
 spend(s,a,'essence',actual.essence);spend(s,a,'materials',actual.materials);
 a.travel.gatePassage=clone(pre.gatePassage);
 emit(s,'gate-entry',{region:a.region,site:a.site,actorId:aid,route:g.id,public:false,audience:[aid],fee:clone(actual)});
}

/** The already-entered physical edge completes even after the gate shuts. */
export function authorizedGateArrival(s,a){
 const t=a.travel,g=s.routes[t?.routeId],c=t?.gatePassage;
 if(!s.logistics||!gateRoute(g)||!gateAwakened(s,g.id)||!c||c.version!==VERSION||c.departedAt!==t.departedAt||c.arrivesAt!==t.departedAt+g.days||
 !int(t.arrivesAt,c.arrivesAt)||!goodFee(s,g,c.fee)||s.logistics.awakened[g.id].day>c.departedAt||!passageCalendar(s,g,c.departedAt).open)return false;
 return t.fromSite===hubSiteId(t.from)&&t.toSite===hubSiteId(t.to)&&
 ((t.from===g.from&&t.to===g.to)||(t.from===g.to&&t.to===g.from))&&a.site===t.fromSite&&a.region===t.from;
}
function goodFee(s,g,f){const c=toll(s,g);return rec(f)&&Object.keys(f).length===3&&Object.keys(c).every(k=>f[k]===c[k]);}

// Only nominal static topology enters itinerary planning. The originating
// office cannot reveal distant closures, queues, recipient location or stock.
function shortest(from,to,edges,max=5000){
 if(from===to)return [];
 const dist=new Map([[from,0]]),prev=new Map(),queue=[[from,0]];
 while(queue.length){
  queue.sort((a,b)=>a[1]-b[1]||a[0].localeCompare(b[0]));
  const [u,d]=queue.shift();
  if(d!==dist.get(u))continue;
  if(u===to){const path=[];let v=u;while(v!==from){const e=prev.get(v);if(!e)return null;path.push(e);v=e.from;}return path.reverse();}
  if(dist.size>max)return null;
  for(const e of edges(u)){
   const nd=d+e.days;
   if(nd<(dist.get(e.to)??Infinity)){dist.set(e.to,nd);prev.set(e.to,e);queue.push([e.to,nd]);}
  }
 }
 return null;
}
function siteRegion(site){
 const m=typeof site==='string'&&/^(w[0-7]-p[0-7]-r(?:[0-9]|1[0-5]))-d(?:[0-9]|1[0-5])-v[0-9]+$/.exec(site);
 return m?m[1]:null;
}
function localPlan(s,from,to){
 if(siteRegion(from)!==siteRegion(to))return null;
 return shortest(from,to,u=>siteRoutes(s,u).filter(r=>!r.macroRouteId).map(r=>({kind:'site',route:r.id,from:u,to:r.toSite,days:r.days,gate:false})));
}
function plan(s,from,to){
 const a=siteRegion(from),b=siteRegion(to);
 if(!a||!b||!s.regions[a]||!s.regions[b])return null;
 if(a===b)return localPlan(s,from,to);
 const start=localPlan(s,from,hubSiteId(a)),end=localPlan(s,hubSiteId(b),to);
 if(!start||!end)return null;
 const adjacency=new Map();
 for(const r of Object.values(s.routes)){
  for(const [reg,other] of [[r.from,r.to],[r.to,r.from]]){
   if(!adjacency.has(reg))adjacency.set(reg,[]);
   adjacency.get(reg).push({kind:'macro',route:r.id,from:reg,to:other,days:r.days,gate:gateRoute(r)});
  }
 }
 const macro=shortest(a,b,u=>adjacency.get(u)??[]);
 return macro?[...start,...macro.map(e=>({...e,from:hubSiteId(e.from),to:hubSiteId(e.to)})),...end]:null;
}
const copyCargo=c=>Object.assign(bag(),c??{});
function validCargo(c){
 return rec(c)&&Object.keys(c).length<=resources.length&&Object.entries(c).every(([k,n])=>resources.includes(k)&&int(n,0,1000));
}
export const LOGISTICS_KINDS=Object.freeze(['dispatch-courier','acknowledge-courier','collect-courier']);
export function validLogisticsAction(x){
 if(!rec(x)||!LOGISTICS_KINDS.includes(x.kind))return false;
 const k=Object.keys(x);
 if(x.kind==='collect-courier')return k.length===2&&own(x,'job')&&id(x.job);
 if(!own(x,'deadlineDays')||!int(x.deadlineDays,1,36500))return false;
 if(x.kind==='acknowledge-courier')return k.length===3&&own(x,'job')&&id(x.job);
 return k.every(v=>['kind','target','text','cargo','deadlineDays'].includes(v))&&own(x,'target')&&own(x,'text')&&id(x.target)&&typeof x.text==='string'&&x.text.length<=500&&
 (!own(x,'cargo')||validCargo(x.cargo))&&(x.text.trim().length>0||resources.some(r=>(x.cargo?.[r]??0)>0));
}
function notice(s,kind,j,a,additional={}){
 emit(s,kind,{region:a.region,site:a.site,actorId:a.id,courier:j.id,public:false,audience:[a.id],...additional});
}
function prep(s,aid,x){
 if(!s.logistics||!validLogisticsAction(x))return fail('Correio físico indisponível.');
 const a=s.actors[aid],jobs=s.logistics.jobs;
 if(!stationed(s,a))return fail('Correio exige presença no posto local.');
 if(x.kind==='collect-courier'){
  const j=jobs[x.job];
  return j?.from===aid&&j.status==='held'&&j.location===a.site&&resources.every(k=>int(a.inventory[k]+j.cargo[k]+(k==='essence'?j.fuel:0)))?
   {ok:true,duration:1,site:a.site,job:j.id}:fail('Nenhuma custódia sua disponível para retirada neste posto.');
 }
 let to,address,body,cargo,acknowledges=null;
 if(x.kind==='acknowledge-courier'){
  const j=jobs[x.job];
  if(j?.to!==aid||j.status!=='delivered'||j.acknowledges||Object.values(jobs).some(z=>z.acknowledges===j.id&&z.status!=='collected'))return fail('Não há entrega recebida a confirmar.');
  to=j.from;address=j.origin;body='';cargo=bag();acknowledges=j.id;
 }else{
  // Explicit previously observed contacts only; no live location lookup.
  address=s.society.contacts[aid]?.[x.target]?.site;
  to=x.target;body=x.text.trim();cargo=copyCargo(x.cargo);
  if(to===aid)return fail('Envie a um destinatário conhecido distinto de você.');
 }
 if(!address||!siteRegion(address))return fail('Endereço observado do destinatário é necessário.');
 const path=plan(s,a.site,address);
 if(!path)return fail('Itinerário nominal desconhecido neste posto.');
 const days=Math.max(1,path.reduce((n,e)=>n+e.days,0));
 // Bond is paid at local office at dispatch; physical gate fuel is held and
 // consumed at actual gate entry. No double charge at receipt.
 const coin=1+Math.ceil(days/30)+Math.ceil(resources.reduce((n,k)=>n+cargo[k],0)/20);
 const fuel=path.reduce((n,e)=>n+(e.gate?toll(s,s.routes[e.route]).essence:0),0);
 const site=siteFor(s,a);
 if(x.deadlineDays<days+1)return fail('Prazo menor que o trânsito nominal e o despacho.');
 if(!resources.every(k=>int(a.inventory[k],cargo[k]+(k==='coin'?coin:k==='essence'?fuel:0)))||
 site.stock.coin+coin>site.capacity.coin)return fail('Carga, postagem ou combustível insuficiente.');
 return {ok:true,duration:1,site:a.site,to,address,body,cargo,acknowledges,path,estimatedDays:days,coin,fuel,deadlineDays:x.deadlineDays};
}
export function prepareLogistics(s,aid,x){return prep(s,aid,x);}
export function completeLogistics(s,aid,x,ctx){
 const a=s.actors[aid],p=prep(s,aid,x);
 if(!p.ok||p.site!==ctx.site||s.day!==ctx.startDay+1)return fail(p.reason??'Posto mudou antes do despacho.');
 if(x.kind==='collect-courier'){
  const j=s.logistics.jobs[p.job],goods=clone(j.cargo);
  for(const k of resources){add(a.inventory,k,j.cargo[k]);j.cargo[k]=0;}
  add(a.inventory,'essence',j.fuel);const fuel=j.fuel;j.fuel=0;
  j.status='collected';j.collectedAt=s.day;
  notice(s,'courier-collected',j,a);
  return ok({type:'courier-collected',job:j.id,cargo:goods,unusedFuel:fuel});
 }
 if(p.to!==ctx.to||p.address!==ctx.address||p.coin!==ctx.coin||p.fuel!==ctx.fuel||JSON.stringify(p.path)!==JSON.stringify(ctx.path))return fail('Termos mudaram; confirme novo despacho.');
 const site=siteFor(s,a);
 a.inventory.coin-=p.coin;add(site.stock,'coin',p.coin);
 a.inventory.essence-=p.fuel;
 for(const k of resources)a.inventory[k]-=p.cargo[k];
 const job='courier-'+(++s.logistics.sequence),j={id:job,from:aid,to:p.to,origin:a.site,destination:p.address,location:a.site,
  text:p.body,acknowledges:p.acknowledges,path:clone(p.path),index:0,status:'waiting',enteredAt:null,nextDay:s.day+1,deadline:s.day+p.deadlineDays,
  dispatchedAt:s.day,deliveredAt:null,heldAt:null,collectedAt:null,coin:p.coin,fuel:p.fuel,cargo:clone(p.cargo),manifest:clone(p.cargo)};
 s.logistics.jobs[job]=j;
 notice(s,'courier-dispatched',j,a);
 return ok({type:'courier-dispatched',job,shipTo:p.address,cargo:clone(p.cargo),posting:p.coin,gateFuel:p.fuel,nominalDays:p.estimatedDays,deadline:j.deadline});
}
function openEdge(s,e,j=null){
 if(geopoliticalDepartureBlocked(s,{route:e.route,fromSite:e.from,mode:'courier'})||j&&resources.some(resource=>j.cargo?.[resource]>0&&geopoliticalDepartureBlocked(s,{route:e.route,fromSite:e.from,mode:'courier-cargo',resource})))return false;
 if(e.kind==='macro'){
  const r=s.routes[e.route];
  if(!r||!r.open||r.days!==e.days||gateRoute(r)!==e.gate)return false;
  return (!e.gate||passageCalendar(s,r).open)&&((e.from===hubSiteId(r.from)&&e.to===hubSiteId(r.to))||(e.from===hubSiteId(r.to)&&e.to===hubSiteId(r.from)));
 }
 return siteRoutes(s,e.from).some(r=>r.id===e.route&&r.toSite===e.to&&r.open&&r.days===e.days);
}
function hold(s,j){j.status='held';j.enteredAt=null;j.nextDay=null;j.heldAt=s.day;}
function finishJob(s,j){
 const a=s.actors[j.to];
 if(!stationed(s,a)||a.site!==j.destination||resources.some(k=>!int(a.inventory[k]+j.cargo[k]+(k==='essence'?j.fuel:0)))){hold(s,j);return;}
 for(const k of resources){add(a.inventory,k,j.cargo[k]);j.cargo[k]=0;}
 // Fuel is strictly exact on a fixed topology; any unspent balance belongs
 // to sender, and should never be credited to recipient. All gates entered
 // once, so zero is an invariant on normal arrival.
 if(j.fuel!==0)throw Error('Unspent fuel after complete route');
 j.status='delivered';j.enteredAt=null;j.nextDay=null;j.deliveredAt=s.day;
 // Address on an actually received letter is historical, never live tracking.
 const contacts=s.society.contacts[a.id]??={};
 if(!contacts[j.from]||contacts[j.from].seenAt<=j.dispatchedAt)contacts[j.from]={name:s.actors[j.from].name,region:siteRegion(j.origin),site:j.origin,seenAt:j.dispatchedAt};
 notice(s,'courier-delivered',j,a);
}
function tickJob(s,j){
 if(j.status==='delivered'||j.status==='collected'||j.status==='held')return;
 if(j.nextDay>s.day)return;
 if(j.status==='in-flight'){
  const edge=j.path[j.index];
  j.location=edge.to;j.index++;j.status='waiting';j.enteredAt=null;
  if(j.index===j.path.length){if(s.day>j.deadline)hold(s,j);else finishJob(s,j);return;}
  // An already entered edge completes physically before expiry; no remote refund.
  if(s.day>=j.deadline){hold(s,j);return;}
  j.nextDay=s.day; // no additional day per leg
 }
 if(j.index===j.path.length){if(s.day>j.deadline)hold(s,j);else finishJob(s,j);return;}
 if(s.day>=j.deadline){hold(s,j);return;}
 const e=j.path[j.index];
 if(!openEdge(s,e,j)||e.gate&&occupied(s,e.route,e.from)>=2){j.nextDay=s.day+1;return;}
 if(e.gate){const fuel=toll(s,s.routes[e.route]).essence;if(j.fuel<fuel)throw Error('Gate fuel custody mismatch');j.fuel-=fuel;addResource(s,'consumed','essence',fuel);}
 j.enteredAt=s.day;j.nextDay=s.day+e.days;j.status='in-flight';
}
export function tickLogistics(s){
 if(!s.logistics)return;
 syncGates(s);
 for(const j of Object.values(s.logistics.jobs))tickJob(s,j);
}
export function interruptLogistics(s,aid){return Object.values(s.logistics?.jobs??{}).some(j=>j.to===aid&&j.status==='delivered'&&j.deliveredAt===s.day);}
export function logisticsCustody(s){
 const stock=bag();
 for(const j of Object.values(s.logistics?.jobs??{})){
  for(const k of resources)add(stock,k,j.cargo[k]);
  add(stock,'essence',j.fuel);
 }
 return stock;
}
export function projectLogistics(s,aid){
 const a=s.actors[aid];
 if(!s.logistics)return null;
 const gates=gateAt(s,a).map(r=>({
  id:r.id,to:hubSiteId(r.from===a.region?r.to:r.from),nominalDays:r.days,awakened:gateAwakened(s,r.id),open:r.open&&!geopoliticalDepartureBlocked(s,{route:r,fromRegion:a.region}),...(geopoliticalDepartureOrder(s,{route:r,fromRegion:a.region})?{restriction:localRestriction(s,geopoliticalDepartureOrder(s,{route:r,fromRegion:a.region}))}:{}),calendar:passageCalendar(s,r),fee:toll(s,r),
  requirements:genre(s)==='xuanhuan'?'Rank 1, ofício 2, veio local observado':'16 anos, estágio 1, cultivo 2',
  qualified:gatePermission(s,a)
 }));
 const sent=[],received=[],collectable=[];
 for(const j of Object.values(s.logistics.jobs)){
  if(j.from===aid){
   // Receipt status is not globally known. Only a return acknowledgment or
   // personal return to the physical holding depot proves delivery/holding.
   sent.push({id:j.id,to:j.to,destination:j.destination,dispatchedAt:j.dispatchedAt,acknowledges:j.acknowledges,status:j.status==='collected'?'collected':'dispatched',text:j.text,cargo:clone(j.manifest),posting:j.coin});
   if(j.status==='held'&&stationed(s,a)&&j.location===a.site)collectable.push({id:j.id,cargo:clone(j.cargo),unusedFuel:j.fuel,site:a.site});
  }
  if(j.to===aid&&j.status==='delivered')received.push({id:j.id,from:j.from,address:j.origin,text:j.text,cargo:clone(j.manifest),deliveredAt:j.deliveredAt,acknowledges:j.acknowledges});
 }
 return {gates,sent,received,collectable,transportModel:'paid physical passage and custody; abstract courier service'};
}
export function projectLogisticsWorld(s,aid){
 const v=projectWorld(s,aid),a=s.actors[aid];
 // While travelling, the former village cannot stream its events/stock/census.
 if(s.logistics&&a.travel){v.events=[];v.region={id:a.region,name:v.region.name,description:'Último território visitado',spendable:false};}
 return v;
}
function validEdge(s,e){
 if(!rec(e)||(typeof e.route!=='string'||e.route.length>200)||!siteRegion(e.from)||!siteRegion(e.to)||!int(e.days,1,10000)||typeof e.gate!=='boolean')return false;
 if(e.kind==='macro'){
  const g=s.routes[e.route];return g?.days===e.days&&gateRoute(g)===e.gate&&
  ((e.from===hubSiteId(g.from)&&e.to===hubSiteId(g.to))||(e.from===hubSiteId(g.to)&&e.to===hubSiteId(g.from)));
 }
 return e.kind==='site'&&!e.gate&&siteRoutes(s,e.from).some(r=>!r.macroRouteId&&r.id===e.route&&r.toSite===e.to&&r.days===e.days);
}
function validInstitutionalReportSender(s,key,j){const tr=s.clans?.reportTransit?.[key],b=tr&&s.clans.branches[tr.branch];return !!b&&tr.officer===j.from&&tr.recipient===j.to&&s.actors[j.from]&&b.officerHistory?.some((h,i)=>h.actor===j.from&&h.appointedAt<=j.dispatchedAt&&(!b.officerHistory[i+1]||b.officerHistory[i+1].appointedAt>=j.dispatchedAt))&&b.site===j.origin&&j.text==='Relatório material do pavilhão '+b.id&&resources.every(k=>j.manifest[k]===0);}
export function validateLogistics(s){
 try{
  if(s.logistics===undefined)return true;
  const l=s.logistics;if(l?.version!==VERSION||!int(l.sequence)||!rec(l.jobs)||!rec(l.awakened)||Object.keys(l.jobs).length!==l.sequence)return false;
  for(const [key,a]of Object.entries(l.awakened))if(!gateRoute(s.routes[key])||!int(a.day,0,s.day)||typeof a.legacy!=='boolean'||(a.legacy?a.by!==null:!s.actors[a.by]||s.progression?.permits?.[a.by+'|'+key]?.status!=='used'))return false;
  if(worldGates(s).some(r=>r.open!==(gateAwakened(s,r.id)&&passageCalendar(s,r).open)))return false;
  if(Object.values(s.actors).some(a=>a.travel&&(a.travel.gatePassage||gateRoute(s.routes[a.travel.routeId]))&&!authorizedGateArrival(s,a)))return false;
  const acknowledged=new Set();
  for(const [key,j] of Object.entries(l.jobs)){
   if(key!==j.id||!/^courier-[1-9][0-9]*$/.test(key)||Number(key.slice(8))>l.sequence||!wasControlledActor(s,j.from)&&!validInstitutionalReportSender(s,key,j)||!s.actors[j.to]||
   !siteRegion(j.origin)||!siteRegion(j.destination)||!siteRegion(j.location)||typeof j.text!=='string'||j.text.length>500||
   !Array.isArray(j.path)||!int(j.index,0,j.path.length)||!goodBag(j.cargo)||!goodBag(j.manifest)||!int(j.fuel)||!int(j.coin,1)||
   !int(j.dispatchedAt,0,s.day)||!int(j.deadline,j.dispatchedAt+2)||!['waiting','in-flight','delivered','held','collected'].includes(j.status))return false;
   if(j.acknowledges!==null){const a=l.jobs[j.acknowledges];if(!a||a.from!==j.to||a.to!==j.from||a.origin!==j.destination||a.status!=='delivered'||a.acknowledges||a.deliveredAt>j.dispatchedAt||j.text!==''||resources.some(k=>j.manifest[k]))return false;if(j.status!=='collected'){if(acknowledged.has(j.acknowledges))return false;acknowledged.add(j.acknowledges);}}
   if(j.path.length){if(j.path[0].from!==j.origin||j.path.at(-1).to!==j.destination||j.path.some((e,i)=>!validEdge(s,e)||(i>0&&j.path[i-1].to!==e.from)))return false;}
   else if(j.origin!==j.destination)return false;
   if(j.location!==(j.index===0?j.origin:j.path[j.index-1].to))return false;
   const nominal=j.path.reduce((n,e)=>n+e.days,0),fee=1+Math.ceil(Math.max(1,nominal)/30)+Math.ceil(resources.reduce((n,k)=>n+j.manifest[k],0)/20);
   if(j.deadline<j.dispatchedAt+1+Math.max(1,nominal)||j.coin!==fee||['waiting','in-flight','held'].includes(j.status)&&resources.some(k=>j.cargo[k]!==j.manifest[k]))return false;
   const earliest=j.dispatchedAt+1+j.path.slice(0,j.index).reduce((n,e)=>n+e.days,0);
   if((j.status==='delivered')!==(j.deliveredAt!==null)||(['held','collected'].includes(j.status))!==(j.heldAt!==null)||(j.status==='collected')!==(j.collectedAt!==null))return false;
   const remainingFuel=j.path.slice(j.index+(j.status==='in-flight'?1:0)).reduce((n,e)=>n+(e.gate?toll(s,s.routes[e.route]).essence:0),0);
   if(j.status==='delivered'){if(j.index!==j.path.length||!int(j.deliveredAt,Math.max(earliest,j.dispatchedAt+1),Math.min(s.day,j.deadline))||j.nextDay!==null||j.enteredAt!==null||j.fuel!==0||resources.some(k=>j.cargo[k]))return false;}
   else if(j.status==='collected'){if(!int(j.heldAt,earliest,s.day)||!int(j.collectedAt,j.heldAt+1,s.day)||j.nextDay!==null||j.enteredAt!==null||j.fuel!==0||resources.some(k=>j.cargo[k]))return false;}
   else if(j.status==='held'){if(!int(j.heldAt,earliest,s.day)||j.nextDay!==null||j.enteredAt!==null||j.fuel!==remainingFuel)return false;}
   else if(j.status==='waiting'){if(!int(j.nextDay,s.day+1,j.deadline)||j.enteredAt!==null||j.fuel!==remainingFuel||(j.index===j.path.length&&j.path.length>0))return false;}
   else {if(j.index>=j.path.length||!int(j.enteredAt,earliest,Math.min(s.day,j.deadline-1))||j.nextDay!==j.enteredAt+j.path[j.index].days||!int(j.nextDay,s.day+1)||j.fuel!==remainingFuel)return false;const e=j.path[j.index];if(e.gate&&(!gateAwakened(s,e.route)||l.awakened[e.route].day>j.enteredAt||!passageCalendar(s,s.routes[e.route],j.enteredAt).open))return false;}
  }
  for(const r of worldGates(s))for(const site of [hubSiteId(r.from),hubSiteId(r.to)])if(occupied(s,r.id,site)>2)return false;
  logisticsCustody(s);
  return true;
 }catch{return false;}
}
