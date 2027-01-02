/** Portable fictional interworld logistics audit. No side effects or integrations.
 * All state inputs belong to trusted engine; intent contains only typed choices. */
import {createHash} from 'node:crypto';
const payloadDigest=x=>x===null?null:createHash('sha256').update(x).digest('hex');
const R=['coin','food','water','materials','essence'];
const id=x=>typeof x==='string'&&/^[\w.:-]{1,100}$/.test(x)&&!['__proto__','prototype','constructor'].includes(x),int=(v,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=min&&v<=max,rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),own=Object.hasOwn,clone=structuredClone;
const zero=()=>Object.fromEntries(R.map(k=>[k,0])),bag=b=>rec(b)&&Object.keys(b).length===R.length&&R.every(k=>int(b[k])),fail=(code,reason)=>({ok:false,code,reason});
const checked=(a,b)=>{if(!int(a)||!int(b)||!int(a+b))throw new RangeError('resource overflow');return a+b};
const sum=(...bags)=>Object.fromEntries(R.map(k=>[k,bags.reduce((n,b)=>checked(n,b[k]),0)]));
function move(from,to,c){if(!R.every(k=>int(from[k],c[k])&&int(to[k]+c[k])))return false;const amounts={...c};for(const k of R){from[k]-=amounts[k];to[k]+=amounts[k]}return true}
const routeCost=(r,kind)=>({...zero(),coin:r.toll,essence:r.essence,food:kind==='travel'?r.days:0,water:kind==='travel'?r.days:0});
function routePlan(s,a,steps,destination,kind){if(!Array.isArray(steps)||!steps.length||steps.length>32||new Set(steps).size!==steps.length||!id(destination)||!own(s.nodes,destination))return null;let at=a.node,cost=zero(),duration=0;for(const rid of steps){if(!id(rid)||!a.knownRoutes.includes(rid))return null;const live=s.routes[rid],r=rid===steps[0]?live:a.routeEstimates[rid];if(!r||r.from!==at||(rid===steps[0]&&!live.open)||!permit(s,a,r))return null;at=r.to;duration=checked(duration,r.days);cost=sum(cost,routeCost(r,kind))}return at===destination?{cost,duration}:null}
const permit=(s,a,r)=>!r.credential||(a.rank>=r.minRank&&a.credentials.some(c=>c.route===r.id&&c.expires>=s.day));
const text=x=>typeof x==='string'&&x.trim().length>0&&x.length<=1000;
const allowedKind=x=>['travel','message','cargo','rumor','ack'].includes(x);
export function createState({day=0,nodes,routes,actors}={}){
 const s={version:1,day,sequence:0,nodes:clone(nodes),routes:clone(routes),actors:clone(actors),jobs:{},fees:zero(),consumed:zero(),events:[],initial:null};
 for(const a of Object.values(s.actors)){a.routeEstimates=Object.fromEntries(a.knownRoutes.map(k=>{const r=s.routes[k];if(!r)throw new TypeError('unknown route knowledge');const {id,from,to,days,toll,essence,credential,minRank}=r;return [k,{id,from,to,days,toll,essence,credential,minRank}]}));}
 s.genesisInventories=Object.fromEntries(Object.entries(s.actors).map(([k,a])=>[k,clone(a.inventory)]));s.initial=totals(s);if(!validate(s))throw new TypeError('invalid genesis');return s
}
export function totals(s){return sum(...Object.values(s.actors).map(a=>a.inventory),...Object.values(s.jobs??{}).flatMap(j=>[j.escrow,j.cargo]),s.fees,s.consumed)}
/** Whole input validated, no mutation. Unknown recipient address must be a
 * remembered contact record and exact destination, not current hidden location. */
export function preview(s,actor,x){
 try{
 if(!validate(s)||!id(actor)||!own(s.actors,actor)||!rec(x)||!allowedKind(x.kind)||!id(x.requestId)||own(s.jobs,x.requestId)||!int(x.deadline,s.day+1,s.day+36500))return fail('invalid','Pedido, ator ou prazo inválido.');
 const common=['kind','requestId','path','destination','deadline'],extras=x.kind==='travel'?[]:x.kind==='message'?['recipient','payload']:x.kind==='cargo'?['recipient','cargo']:x.kind==='ack'?['acknowledgedJob']:['payload'];
 if(Object.keys(x).length!==common.length+extras.length||![...common,...extras].every(k=>own(x,k)))return fail('invalid','Campos de ação inválidos.');
 const a=s.actors[actor];if(!a.alive||a.transit||!a.node)return fail('location','Ator não está disponível em um porto.');
 const p=routePlan(s,a,x.path,x.destination,x.kind);if(!p)return fail('route','Não há rota conhecida, adjacente, aberta e autorizada.');
 if(s.day+p.duration+1>x.deadline)return fail('deadline','Prazo menor que viagem mínima.');
 if(['message','cargo'].includes(x.kind)){
  if(!id(x.recipient)||x.recipient===actor||!a.contacts.some(c=>c.actor===x.recipient&&c.address===x.destination&&c.learnedAt<=s.day))return fail('address','Endereço conhecido do destinatário necessário.');
 }
 if(x.kind==='ack'){
 const original=s.jobs[x.acknowledgedJob];
 if(!original||!['message','cargo'].includes(original.kind)||original.status!=='delivered'||original.recipient!==actor||original.origin!==x.destination||s.jobs[x.requestId]||Object.values(s.jobs).some(j=>j.kind==='ack'&&j.acknowledgedJob===original.id&&j.status!=='collected'))return fail('ack','Somente destinatário real de uma entrega confirmada pode emitir recibo vinculado, dirigido ao porto original.');
 }
 if(['message','rumor'].includes(x.kind)&&!text(x.payload))return fail('payload','Mensagem inválida.');
 if(x.kind==='cargo'&&(!bag(x.cargo)||!R.some(k=>x.cargo[k]>0)))return fail('cargo','Carga real necessária.');
 const cargo=x.kind==='cargo'?x.cargo:zero(),total=sum(p.cost,cargo);
 if(!R.every(k=>a.inventory[k]>=total[k]))return fail('cost','Recursos insuficientes.');
 return {ok:true,cost:p.cost,cargo:clone(cargo),minDays:p.duration+1,estimateOnly:true};
 }catch(e){return fail('invalid',String(e.message??e))}
}
function event(s,kind,j,details={}){s.events.push({id:++s.sequence,day:s.day,kind,job:j.id,...details})}
export function dispatch(s,actor,x){
 const p=preview(s,actor,x);if(!p.ok)return p;
 const n=clone(s),a=n.actors[actor],j={id:x.requestId,actor,kind:x.kind,origin:a.node,node:a.node,destination:x.destination,path:[...x.path],index:0,status:'queued',createdAt:n.day,order:++n.sequence,deadline:x.deadline,escrow:zero(),cargo:zero(),recipient:x.kind==='ack'?n.jobs[x.acknowledgedJob].actor:x.recipient??null,payload:x.payload??null,acknowledgedJob:x.kind==='ack'?x.acknowledgedJob:null,manifest:clone(p.cargo),edge:null,departedAt:null,arrivesAt:null,deliveredAt:null,reason:null};
 if(!move(a.inventory,j.escrow,p.cost)||!move(a.inventory,j.cargo,p.cargo))return fail('cost','Reserva impossível.');
 n.jobs[j.id]=j;if(j.kind==='travel')a.transit=j.id;
 event(n,'dispatch-created',j,{actor:j.actor,kindOfJob:j.kind,origin:j.origin,destination:j.destination,recipient:j.recipient,manifest:clone(j.manifest),payloadDigest:payloadDigest(j.payload)});if(!validate(n))return fail('invariant','Estado de despacho inválido.');return {ok:true,state:n,receipt:{id:j.id,status:j.status,minDays:p.minDays,feeReserved:p.cost,cargo:p.cargo}};
}
const terminal=j=>['delivered','arrived','held','collected'].includes(j.status);
function hold(s,j,reason){j.status='held';j.reason=reason;j.edge=null;j.departedAt=null;j.arrivesAt=null;if(j.kind==='travel'){const a=s.actors[j.actor];a.node=j.node;a.transit=null;if(!move(j.escrow,a.inventory,j.escrow))throw Error('refund overflow');j.status='collected';}event(s,'held',j,{reason,node:j.node})}
function arrive(s,j){const r=s.routes[j.edge];j.node=r.to;j.index++;j.edge=null;j.departedAt=null;j.arrivesAt=null;
 if(j.kind==='travel')s.actors[j.actor].node=j.node;
 if(j.index<j.path.length){j.status='queued';event(s,'relay-arrived',j,{node:j.node});return;}
 if(s.day>j.deadline){hold(s,j,'deadline');return;}
 if(j.kind==='travel'){j.status='arrived';s.actors[j.actor].transit=null;j.deliveredAt=s.day;if(!move(j.escrow,s.actors[j.actor].inventory,j.escrow))throw Error('refund overflow');}
 else if(j.kind==='rumor'){j.status='delivered';j.deliveredAt=s.day;}
 else {const b=s.actors[j.recipient];if(!b?.alive||b.transit||b.node!==j.node){hold(s,j,'recipient-absent');return;}if(!move(j.cargo,b.inventory,j.cargo)){hold(s,j,'capacity');return;}j.status='delivered';j.deliveredAt=s.day;if(!b.contacts.some(c=>c.actor===j.actor&&c.address===j.origin))b.contacts.push({actor:j.actor,address:j.origin,learnedAt:s.day});}
 event(s,j.kind==='travel'?'traveler-arrived':'delivered',j,{node:j.node,recipient:j.recipient,manifest:clone(j.manifest),payloadDigest:payloadDigest(j.payload),...(j.kind==='ack'?{acknowledgedJob:j.acknowledgedJob}:{})});
}
function day(s){
 s.day++;
 const jobs=Object.values(s.jobs).sort((a,b)=>a.order-b.order);
 for(const j of jobs)if(j.status==='transit'&&j.arrivesAt===s.day)arrive(s,j);
 const occupied={};for(const j of jobs)if(j.status==='transit')occupied[j.edge]=(occupied[j.edge]??0)+1;
 for(const j of jobs){
  if(j.status!=='queued')continue;
  if(s.day>j.deadline){hold(s,j,'deadline');continue;}
  const r=s.routes[j.path[j.index]],a=s.actors[j.actor];
  if(!a?.alive){hold(s,j,'sender-unavailable');continue;}
  if(!r||r.from!==j.node){hold(s,j,'route-invalid');continue;}
  // Revocation or closure never teleports in-flight custody. Queued cargo waits
  // until deadline, not silently traversing a closed gate.
  if(!r.open||!permit(s,a,r)||s.day+r.days>j.deadline||((occupied[r.id]??0)>=r.capacity))continue;
  const c=routeCost(r,j.kind),fee={...zero(),coin:c.coin},used={...zero(),essence:c.essence,food:c.food,water:c.water};
  if(!R.every(k=>j.escrow[k]>=c[k])){hold(s,j,'escrow');continue;}
  if(!move(j.escrow,s.fees,fee)||!move(j.escrow,s.consumed,used))throw Error('ledger overflow');
  j.status='transit';j.edge=r.id;j.departedAt=s.day;j.arrivesAt=s.day+r.days;occupied[r.id]=(occupied[r.id]??0)+1;event(s,'departed',j,{from:r.from,to:r.to,arrivesAt:j.arrivesAt});
 }
}
export function advance(s,days){if(!validate(s)||!int(days,0,36500)||!int(s.day+days))throw new TypeError('advance');const n=clone(s);for(let i=0;i<days;i++)day(n);if(!validate(n))throw Error('post-advance invariant');return n}
/** Administrative canonical closure, not player action. Future departures only. */
export function setRouteOpen(s,rid,open){if(!validate(s)||!own(s.routes,rid)||typeof open!=='boolean')throw new TypeError('route');const n=clone(s);n.routes[rid].open=open;return n}
/** A parcel held at a real destination or relay may be collected by sender
 * only physically present, never returned magically. Recipient absent never
 * learns a private message by global clock. */
export function collectHeld(s,actor,job){if(!validate(s)||!own(s.actors,actor)||!own(s.jobs,job))return fail('invalid','Pedido inválido.');const a=s.actors[actor],j=s.jobs[job];if(j.status!=='held'||j.actor!==actor||!a.alive||a.transit||a.node!==j.node)return fail('custody','Remetente deve comparecer ao depósito físico.');const n=clone(s),b=n.actors[actor],c=n.jobs[job];if(!move(c.escrow,b.inventory,c.escrow)||!move(c.cargo,b.inventory,c.cargo))return fail('capacity','Inventário insuficiente.');c.status='collected';event(n,'collected',c,{node:c.node});return {ok:true,state:n}}
/** Public rumor only where delivered and personally present; claim is never
 * canonical truth. Private payload only sender own or actual recipient receipt. */
export function project(s,actor){if(!validate(s)||!own(s.actors,actor))throw new TypeError('actor');const a=s.actors[actor],privateReceipts=[],rumors=[],ownJobs=[];for(const j of Object.values(s.jobs)){
 if(j.actor===actor){
  const acknowledgment=Object.values(s.jobs).find(k=>k.kind==='ack'&&k.acknowledgedJob===j.id&&k.status==='delivered'&&k.recipient===actor);
  const personallyKnown=j.kind==='travel'||a.alive&&!a.transit&&a.node===j.node&&terminal(j);
  ownJobs.push({id:j.id,kind:j.kind,origin:j.origin,destination:j.destination,status:acknowledgment?'confirmed-delivered':personallyKnown?j.status:'sent-awaiting-report',createdAt:j.createdAt,deliveredAt:acknowledgment?j.deliveredAt:personallyKnown?j.deliveredAt:null,...(acknowledgment?{confirmationReceivedAt:acknowledgment.deliveredAt}:{}),...(personallyKnown&&terminal(j)?{reason:j.reason}:{}),...(j.kind==='travel'?{node:j.node,arrival:j.arrivesAt}:{})});
 }
 if(j.status==='delivered'&&j.recipient===actor&&j.deliveredAt!==null)privateReceipts.push({id:j.id,kind:j.kind,sender:j.actor,receivedAt:j.deliveredAt,payload:j.kind==='message'?j.payload:null,...(j.kind==='cargo'?{receivedCargo:clone(j.manifest)}:{}),...(j.kind==='ack'?{acknowledgedJob:j.acknowledgedJob,originalDeliveredAt:s.jobs[j.acknowledgedJob].deliveredAt}:{})});
 if(j.kind==='rumor'&&j.status==='delivered'&&a.alive&&!a.transit&&a.node===j.destination)rumors.push({id:j.id,kind:'unverified-claim',text:j.payload,heardAt:s.day,arrivedAt:j.deliveredAt});
 }return clone({day:s.day,actor:{id:actor,node:a.node,transit:a.transit,inventory:a.inventory},knownRouteEstimates:Object.values(a.routeEstimates).map(r=>({...r,estimateOnly:true})),routes:a.transit?[]:Object.values(s.routes).filter(r=>r.from===a.node&&a.knownRoutes.includes(r.id)).map(r=>({id:r.id,to:r.to,days:r.days,open:r.open})),ownJobs,privateReceipts,rumors})}
function validateChronology(s,orders){
 const logs={},intervals={},travelIntervals={};let lastId=0,lastDay=0;
 for(const e of s.events){if(!rec(e)||!int(e.id,lastId+1,s.sequence)||orders.has(e.id)||!int(e.day,lastDay,s.day)||!own(s.jobs,e.job)||!['dispatch-created','departed','relay-arrived','delivered','traveler-arrived','held','collected'].includes(e.kind))return false;lastId=e.id;lastDay=e.day;(logs[e.job]??=[]).push(e);}
 if(lastId!==s.sequence&&s.sequence!==0||orders.size+s.events.length!==s.sequence)return false;
 for(const j of Object.values(s.jobs)){
  const events=logs[j.id]??[],first=events[0];if(!first||first.kind!=='dispatch-created'||first.id!==j.order+1||first.day!==j.createdAt||first.actor!==j.actor||first.kindOfJob!==j.kind||first.origin!==j.origin||first.destination!==j.destination||first.recipient!==j.recipient||first.payloadDigest!==payloadDigest(j.payload)||!bag(first.manifest)||R.some(k=>first.manifest[k]!==j.manifest[k]))return false;
  let state='queued',node=j.origin,index=0,departed=null,due=null,delivered=null,reason=null;
  for(const e of events.slice(1)){
   const r=s.routes[j.path[index]];
   if(e.kind==='departed'){
    if(state!=='queued'||!r||e.day<j.createdAt+1||e.from!==node||e.from!==r.from||e.to!==r.to||e.arrivesAt!==e.day+r.days||e.arrivesAt>j.deadline)return false;
    (intervals[r.id]??=[]).push([e.day,e.arrivesAt]);state='transit';departed=e.day;due=e.arrivesAt;
   }else if(['relay-arrived','delivered','traveler-arrived'].includes(e.kind)){
    if(state!=='transit'||!r||e.day!==due||e.node!==r.to)return false;node=r.to;index++;departed=due=null;
    if(e.kind==='relay-arrived'){if(index>=j.path.length)return false;state='queued'}
    else{if(index!==j.path.length||e.day>j.deadline||e.kind!==(j.kind==='travel'?'traveler-arrived':'delivered')||e.recipient!==j.recipient||e.payloadDigest!==payloadDigest(j.payload)||!bag(e.manifest)||R.some(k=>e.manifest[k]!==j.manifest[k])||j.kind==='ack'&&e.acknowledgedJob!==j.acknowledgedJob)return false;state=j.kind==='travel'?'arrived':'delivered';delivered=e.day;}
   }else if(e.kind==='held'){
    if(state==='transit'){if(!r||e.day!==due||e.node!==r.to)return false;node=r.to;index++;departed=due=null}
    else if(state!=='queued'||e.node!==node)return false;
    if(!['deadline','sender-unavailable','route-invalid','escrow','recipient-absent','capacity'].includes(e.reason))return false;
    reason=e.reason;state=j.kind==='travel'?'collected':'held';
   }else if(e.kind==='collected'){if(state!=='held'||e.node!==node)return false;state='collected'}
   else return false;
  }
  if(j.kind==='travel')(travelIntervals[j.actor]??=[]).push([j.createdAt,terminal(j)?events.at(-1).day:s.day+1]);
  if(state!==j.status||node!==j.node||index!==j.index||departed!==j.departedAt||due!==j.arrivesAt||delivered!==j.deliveredAt||reason!==j.reason)return false;
 }
 const within=(xs,capacity)=>{let n=0;const points=xs.flatMap(([a,b])=>[[a,1],[b,-1]]).sort((x,y)=>x[0]-y[0]||x[1]-y[1]);for(const [,delta]of points){n+=delta;if(n<0||n>capacity)return false}return n===0};
 for(const[r,xs]of Object.entries(intervals))if(!within(xs,s.routes[r].capacity))return false;
 for(const xs of Object.values(travelIntervals))if(!within(xs,1))return false;
 return true
}
export function validate(s){try{
 if(!rec(s)||s.version!==1||!int(s.day)||!int(s.sequence)||!rec(s.nodes)||!rec(s.routes)||!rec(s.actors)||!rec(s.jobs)||!bag(s.fees)||!bag(s.consumed)||!Array.isArray(s.events)||!bag(s.initial)||!rec(s.genesisInventories)||Object.keys(s.genesisInventories).length!==Object.keys(s.actors).length||Object.keys(s.actors).some(k=>!bag(s.genesisInventories[k]))||!R.every(k=>sum(...Object.values(s.genesisInventories))[k]===s.initial[k]))return false;
 for(const[k,n]of Object.entries(s.nodes))if(!id(k)||n.id!==k||!id(n.world))return false;
 for(const[k,r]of Object.entries(s.routes))if(!id(k)||r.id!==k||!own(s.nodes,r.from)||!own(s.nodes,r.to)||r.from===r.to||!int(r.days,1,36500)||!int(r.capacity,1,10000)||!int(r.toll)||!int(r.essence)||typeof r.open!=='boolean'||typeof r.credential!=='boolean'||!int(r.minRank,0,8))return false;
 for(const[k,a]of Object.entries(s.actors)){if(!id(k)||a.id!==k||!own(s.nodes,a.node)||!bag(a.inventory)||typeof a.alive!=='boolean'||!int(a.rank,0,8)||!Array.isArray(a.knownRoutes)||a.knownRoutes.some(r=>!own(s.routes,r))||!rec(a.routeEstimates)||Object.keys(a.routeEstimates).length!==new Set(a.knownRoutes).size||a.knownRoutes.some(k=>{const r=a.routeEstimates[k];return !r||r.id!==k||!own(s.nodes,r.from)||!own(s.nodes,r.to)||!int(r.days,1,36500)||!int(r.toll)||!int(r.essence)||typeof r.credential!=='boolean'||!int(r.minRank,0,8)})||!Array.isArray(a.credentials)||a.credentials.some(c=>!own(s.routes,c.route)||!int(c.expires))||!Array.isArray(a.contacts)||a.contacts.some(c=>!own(s.actors,c.actor)||!own(s.nodes,c.address)||!int(c.learnedAt,0,s.day))||a.transit!==null&&(!own(s.jobs,a.transit)||s.jobs[a.transit].actor!==k||s.jobs[a.transit].kind!=='travel'||terminal(s.jobs[a.transit])))return false}
 const flights={},orders=new Set;for(const[k,j]of Object.entries(s.jobs)){if(orders.has(j.order))return false;orders.add(j.order);if(!id(k)||j.id!==k||!own(s.actors,j.actor)||!allowedKind(j.kind)||!own(s.nodes,j.origin)||!own(s.nodes,j.node)||!own(s.nodes,j.destination)||!Array.isArray(j.path)||!j.path.length||j.path.some(r=>!own(s.routes,r))||!int(j.index,0,j.path.length)||!int(j.createdAt,0,s.day)||!int(j.order,1,s.sequence)||!int(j.deadline,j.createdAt+1)||!bag(j.escrow)||!bag(j.cargo)||!bag(j.manifest)||!['queued','transit','delivered','arrived','held','collected'].includes(j.status))return false;
  if(['message','cargo','ack'].includes(j.kind)&&!own(s.actors,j.recipient)||['rumor','message'].includes(j.kind)&&!text(j.payload)||!['rumor','message'].includes(j.kind)&&j.payload!==null||!['message','cargo','ack'].includes(j.kind)&&j.recipient!==null)return false;
  if(['message','cargo'].includes(j.kind)&&(!s.actors[j.actor].contacts.some(c=>c.actor===j.recipient&&c.address===j.destination&&c.learnedAt<=j.createdAt)||j.recipient===j.actor))return false;
  if(j.kind==='ack'){const o=s.jobs[j.acknowledgedJob];if(!o||!['message','cargo'].includes(o.kind)||o.status!=='delivered'||o.recipient!==j.actor||o.actor!==j.recipient||o.origin!==j.destination||j.createdAt<o.deliveredAt)return false;}else if(j.acknowledgedJob!==null)return false;
  if(j.kind!=='cargo'&&R.some(k=>j.manifest[k]!==0)||['delivered','collected'].includes(j.status)&&R.some(k=>j.cargo[k]!==0)||!['delivered','collected'].includes(j.status)&&R.some(k=>j.cargo[k]!==j.manifest[k]))return false;
  let pos=j.origin;for(let i=0;i<j.path.length;i++){const r=s.routes[j.path[i]];if(r.from!==pos)return false;if(i===j.index&&j.node!==pos)return false;pos=r.to;}if(pos!==j.destination||j.index===j.path.length&&j.node!==pos)return false;
  if(j.status==='transit'){const r=s.routes[j.edge];if(j.edge!==j.path[j.index]||!int(j.departedAt,j.createdAt+1,s.day)||!int(j.arrivesAt,s.day+1)||!r||j.arrivesAt!==j.departedAt+r.days||j.arrivesAt>j.deadline)return false;flights[j.edge]=(flights[j.edge]??0)+1;if(flights[j.edge]>r.capacity)return false;}else if(j.edge!==null||j.departedAt!==null||j.arrivesAt!==null)return false;
  if(j.kind==='travel'&&!terminal(j)&&s.actors[j.actor].transit!==j.id)return false;
  if(['arrived','delivered'].includes(j.status)&&(j.index!==j.path.length||!int(j.deliveredAt,j.createdAt+1,s.day)))return false;
 }
 if(!validateChronology(s,orders))return false;const t=totals(s);return R.every(k=>t[k]===s.initial[k]);
 }catch{return false}}
