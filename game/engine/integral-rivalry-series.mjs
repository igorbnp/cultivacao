/** Optional authored fantasy rivalry series. Two independent controllers must
 * submit an actual one-day round; no hidden opponent decision or forced winner. */
import {rng,killActor,emit} from './integral-world.mjs';
import {geoPactBlocksRivalry} from './integral-geopolitical-audience.mjs';
import {recordSeriesGeopoliticalConsequences} from './integral-geopolitics.mjs';
import {slotForActor,isControlledActor,wasControlledActor,activeSlotIds} from './integral-controller-slots.mjs';
const C=structuredClone,rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),int=(v,a=0,b=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
const id=x=>typeof x==='string'&&x.length>0&&x.length<=128,keys=(x,k)=>rec(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
const kinds=['offer-rivalry-series','rivalry-series-round','withdraw-rivalry-series'];export const RIVALRY_SERIES_KINDS=Object.freeze(kinds);
export const isSeriesAction=x=>kinds.includes(x?.kind);
const disciplines={spirit:'cultivation',body:'combat',craft:'craft'},stances=['focus','guard'];
export function validSeriesAction(x){return rec(x)&&(x.kind===kinds[0]&&keys(x,['kind','target','discipline','roundLimit'])&&id(x.target)&&Object.hasOwn(disciplines,x.discipline)&&int(x.roundLimit,2,12)||x.kind===kinds[1]&&keys(x,['kind','offer','round','stance'])&&id(x.offer)&&int(x.round,1,12)&&stances.includes(x.stance)||x.kind===kinds[2]&&keys(x,['kind','offer'])&&id(x.offer));}
export const SERIES_DESCRIPTOR=Object.freeze({version:1,requires:['dynasty'],marker:w=>w.rivalrySeries?{adoptedAt:w.rivalrySeries.adoptedAt,adoptedRevision:w.rivalrySeries.adoptedRevision}:null});
export function initSeries(s,revision){s.rivalrySeries??={version:1,adoptedAt:s.day,adoptedRevision:revision,sequence:0,meetings:{}};return s.rivalrySeries;}
const fail=reason=>({ok:false,reason}),done=(type,detail={})=>({ok:true,result:{type,...detail}}),live=(s,id)=>s.actors[id]?.alive&&!s.actors[id].travel?s.actors[id]:null;
const own=(a,b)=>a?.id===b?.id,local=(a,b)=>a&&b&&!own(a,b)&&a.site===b.site&&a.region===b.region,adult=(s,a)=>s.day-a.bornAt>=18*365;
const running=m=>['offered','active'].includes(m.status),others=(m,a)=>m.from===a?m.to:m.from,participant=(m,a)=>m.from===a||m.to===a;
const currentFor=(s,a)=>Object.values(s.rivalrySeries?.meetings??{}).find(m=>m.status==='active'&&participant(m,a));
// Existing border/pact law remains authoritative. A foreign series may
// only be proposed after actual recognized admission, never while inspection
// or a signed/pending audience is unresolved. Ordinary local series retain
// their own scope and do not invent international incidents.
function politicalAllowed(s,a,b){if(!s.geopolitics)return true;if(!a||!b)return false;if(geoPactBlocksRivalry(s,a.id,b.id))return false;
 if(Object.values(s.geopolitics.audiences??{}).some(o=>o.status==='offered'&&o.site===a.site&&[o.visitor,o.host].includes(a.id)&&[o.visitor,o.host].includes(b.id)))return false;
 for(const actor of [a,b]){const incident=Object.values(s.geopolitics.incidents).findLast(i=>['border-arrival','unverified-arrival'].includes(i.kind)&&i.visitor===actor.id&&i.polity===s.regions[actor.region].polity);if(incident&&(incident.kind!=='border-arrival'||!['admitted','admitted-after-mediation','monitored'].includes(incident.status)))return false;}
 return true;}
export const seriesPairOpen=(s,aid,target)=>Object.values(s.rivalrySeries?.meetings??{}).some(m=>running(m)&&participant(m,aid)&&participant(m,target));
const legacyPairOpen=(s,aid,target)=>Object.values(s.progression?.contests??{}).some(m=>m.status==='offered'&&participant(m,aid)&&participant(m,target));
const task=(st,a)=>st.pending[slotForActor(st.world,a)];
const paired=(t,m,round,day)=>t?.action.kind===kinds[1]&&t.action.offer===m.id&&t.action.round===round&&t.startDay===day&&t.dueDay===day+1;
const withdrawing=(t,m,day)=>t?.action.kind===kinds[2]&&t.action.offer===m.id&&t.startDay===day&&t.dueDay===day+1;
export function seriesBlocks(st,aid,x){const s=st.world;if(!s.rivalrySeries)return false;const ownSeries=currentFor(s,aid);if(ownSeries&&!((x.kind===kinds[1]||x.kind===kinds[2])&&x.offer===ownSeries.id))return true;
 for(const slot of activeSlotIds(s)){const t=st.pending[slot],m=t?.action.kind===kinds[1]&&s.rivalrySeries.meetings[t.action.offer];if(m&&running(m)&&t.actor!==aid&&participant(m,aid)&&!((x.kind===kinds[1]||x.kind===kinds[2])&&x.offer===m.id))return true;}return false;}
export function prepareSeries(st,aid,x){const s=st.world,z=s.rivalrySeries,a=live(s,aid);if(!z||!a||!validSeriesAction(x)||!isControlledActor(s,aid)||seriesBlocks(st,aid,x))return fail('Série requer adoção explícita, participante disponível e escolha compatível.');
 if(x.kind===kinds[0]){const b=live(s,x.target);return local(a,b)&&adult(s,a)&&adult(s,b)&&isControlledActor(s,b.id)&&politicalAllowed(s,a,b)&&!legacyPairOpen(s,aid,b.id)&&!currentFor(s,b.id)&&!Object.values(z.meetings).some(m=>running(m)&&participant(m,aid)&&participant(m,b.id))?{ok:true,duration:1}:fail('Oferta exige outro adulto controlado fisicamente presente, sem série concorrente.');}
 const m=z.meetings[x.offer];if(!m||!running(m)||!participant(m,aid)||m.expiresAt<=s.day)return fail('Série expirada ou não pertence à pessoa.');
 if(x.kind===kinds[2])return {ok:true,duration:1};
 const bid=others(m,aid),b=live(s,bid),round=m.rounds.length+1,t=task(st,bid);
 if(!local(a,b)||a.site!==m.site||!politicalAllowed(s,a,b)||!isControlledActor(s,bid)||x.round!==round||round>m.roundLimit||a.energy<(x.stance==='guard'?8:12)||currentFor(s,bid)?.id!==undefined&&currentFor(s,bid).id!==m.id||t&&!paired(t,m,round,s.day)&&!withdrawing(t,m,s.day))return fail('Rodada exige ambos presentes e disponíveis, energia própria e número atual.');
 return {ok:true,duration:1,round,participant:aid};}
function close(m,status,day,reason,by=null,requests=[]){m.status=status;m.endedAt=day;m.endReason=reason;m.endedBy=by;m.endRequests=requests;}
function publicRound(m,r){return {offer:m.id,round:r.round,day:r.day,participants:C(r.participants),stances:C(r.stances),dice:C(r.dice),scores:C(r.scores),damage:C(r.damage),before:C(r.before),hp:C(r.hp),energy:C(r.energy),alive:C(r.alive),winner:r.winner,...(r.politicalIncident?{politicalIncident:r.politicalIncident}:{}),scope:'abstract fictional round; no ownership or rank transfer'};}
/** Called after actual day metabolism, before any task completion. One shared
 * round consumes RNG and mutates actors once; both receipts observe same result. */
export function settleSeriesDay(st){const s=st.world,z=s.rivalrySeries;if(!z)return;
 for(const m of Object.values(z.meetings)){if(!running(m))continue;const round=m.rounds.length+1,ta=task(st,m.from),tb=task(st,m.to),day=s.day-1;
  const da=withdrawing(ta,m,day),db=withdrawing(tb,m,day);if(da||db){const by=da?m.from:m.to;close(m,'withdrawn',s.day,'explicit-withdrawal',by,[...(da?[ta.requestId]:[]),...(db?[tb.requestId]:[])]);for(const t of [ta,tb])if(t&&t.action.offer===m.id&&isSeriesAction(t.action)&&t.dueDay<=s.day)t.seriesResult=done('rivalry-series-withdrawn',{offer:m.id,withdrawn:by,day:s.day});continue;}
  const a=live(s,m.from),b=live(s,m.to),pa=paired(ta,m,round,day),pb=paired(tb,m,round,day);
  if(pa&&pb){const cost=[ta.action.stance==='guard'?8:12,tb.action.stance==='guard'?8:12];
   if(!local(a,b)||a.site!==m.site||!politicalAllowed(s,a,b)||a.energy<cost[0]||b.energy<cost[1]||s.day>m.expiresAt){close(m,'ended',s.day,'physical-interruption',null,[ta.requestId,tb.requestId]);for(const t of [ta,tb])t.seriesResult=done('rivalry-series-interrupted',{offer:m.id,day:s.day});continue;}
   const rolls=[1+rng(s)%6,1+rng(s)%6],actors=[a,b],stances=[ta.action.stance,tb.action.stance],skill=disciplines[m.discipline];
   const before=actors.map(v=>({rank:v.rank,skill:v.skills[skill]??0,hp:v.hp,energy:v.energy}));
   const scores=actors.map((v,i)=>v.rank*3+(v.skills[skill]??0)+rolls[i]+(stances[i]==='focus'?2:0));
   const damage=actors.map((v,i)=>Math.max(1,Math.min(30,5+scores[1-i]-scores[i]+actors[1-i].rank*2-(stances[i]==='guard'?5:0))));
   for(let i=0;i<2;i++){actors[i].energy-=cost[i];actors[i].hp=Math.max(0,actors[i].hp-damage[i]);}for(const v of actors)if(!v.hp)killActor(s,v.id,'fantasy-rivalry-series');
   const r={round,day:s.day,participants:[m.from,m.to],requests:[ta.requestId,tb.requestId],stances,dice:rolls,scores,damage,before,hp:actors.map(v=>v.hp),energy:actors.map(v=>v.energy),alive:actors.map(v=>v.alive),winner:a.alive===b.alive?null:a.alive?a.id:b.id};m.rounds.push(r);r.politicalIncident=recordSeriesGeopoliticalConsequences(s,m,r,emit);m.status='active';m.expiresAt=s.day+2;
   if(!a.alive||!b.alive)close(m,'ended',s.day,'mortality');else if(round===m.roundLimit)close(m,'ended',s.day,'round-limit');
   const result=done('rivalry-series-round',publicRound(m,r));ta.seriesResult=C(result);tb.seriesResult=C(result);emit(s,'rivalry-series-round',{site:m.site,region:m.region,actorId:m.from,offer:m.id,round,public:false,audience:[m.from,m.to]});continue;
  }
  if(pa||pb){const t=pa?ta:tb;close(m,'ended',s.day,'unpaired-commitment',null,[t.requestId]);t.seriesResult=done('rivalry-series-interrupted',{offer:m.id,day:s.day});continue;}
  if(!local(a,b)||a.site!==m.site||s.day>=m.expiresAt)close(m,'ended',s.day,'absence-or-expiry');
 }}
export function tickSeriesDay(st){const s=st.world;for(const m of Object.values(s.rivalrySeries?.meetings??{})){if(!running(m))continue;const round=m.rounds.length+1,day=s.day-1,ta=task(st,m.from),tb=task(st,m.to);if(paired(ta,m,round,day)||paired(tb,m,round,day)||withdrawing(ta,m,day)||withdrawing(tb,m,day))continue;const a=live(s,m.from),b=live(s,m.to);if(!local(a,b)||a.site!==m.site||s.day>=m.expiresAt)close(m,'ended',s.day,'absence-or-expiry');}}
export function completeSeries(st,t){const s=st.world,z=s.rivalrySeries,x=t.action,a=live(s,t.actor);if(t.seriesResult)return t.seriesResult;
 if(x.kind===kinds[0]){const b=live(s,x.target);if(!a||!b||!local(a,b)||!isControlledActor(s,b.id)||!politicalAllowed(s,a,b)||legacyPairOpen(s,a.id,b.id)||Object.values(z.meetings).some(m=>running(m)&&participant(m,a.id)&&participant(m,b.id)))return done('rivalry-series-interrupted',{day:s.day});const k='series-'+(++z.sequence);z.meetings[k]={id:k,from:a.id,to:b.id,discipline:x.discipline,roundLimit:x.roundLimit,site:a.site,region:a.region,offeredAt:s.day,offerRequest:t.requestId,expiresAt:s.day+7,status:'offered',rounds:[],endedAt:null,endReason:null,endedBy:null,endRequests:[]};return done('rivalry-series-offered',{offer:k,expiry:s.day+7,roundLimit:x.roundLimit});}
 return done('rivalry-series-interrupted',{offer:x.offer,day:s.day});}
export function projectSeries(s,aid){const a=live(s,aid);if(!a||!s.rivalrySeries)return [];return Object.values(s.rivalrySeries.meetings).filter(m=>participant(m,aid)).map(m=>({id:m.id,from:m.from,to:m.to,discipline:m.discipline,roundLimit:m.roundLimit,site:m.site,offeredAt:m.offeredAt,expiresAt:m.expiresAt,status:m.status,rounds:m.rounds.map(r=>publicRound(m,r)),endedAt:m.endedAt,endReason:m.endReason,endedBy:m.endedBy}));}
export function validateSeries(st,has){const s=st.world,z=s.rivalrySeries;if(!z)return !st.journal.some(r=>has(r)||isSeriesAction(r.action));try{if(!keys(z,['version','adoptedAt','adoptedRevision','sequence','meetings'])||z.version!==1||!int(z.adoptedAt,0,s.day)||!int(z.adoptedRevision,0,st.revision)||!int(z.sequence)||!rec(z.meetings)||Object.keys(z.meetings).length!==z.sequence)return false;
 const src=new Map(st.journal.map(r=>[r.requestId,r])),out=new Map(Object.values(st.outcomes).flat().map(o=>[o.requestId,o])),used=new Set();
 for(let i=1;i<=z.sequence;i++){const m=z.meetings['series-'+i],r=src.get(m?.offerRequest),o=out.get(m?.offerRequest);if(!m||m.id!=='series-'+i||!wasControlledActor(s,m.from)||!wasControlledActor(s,m.to)||m.from===m.to||!s.actors[m.from]||!s.actors[m.to]||!s.locality.sites[m.site]||s.locality.sites[m.site].region!==m.region||!Object.hasOwn(disciplines,m.discipline)||!int(m.roundLimit,2,12)||!int(m.offeredAt,z.adoptedAt,s.day)||!r||!has(r)||r.actor!==m.from||r.action.kind!==kinds[0]||r.action.target!==m.to||r.action.discipline!==m.discipline||r.action.roundLimit!==m.roundLimit||o?.result?.offer!==m.id||o.endDay!==m.offeredAt||used.has(m.offerRequest)||!['offered','active','withdrawn','ended'].includes(m.status)||!Array.isArray(m.rounds)||m.rounds.length>m.roundLimit)return false;used.add(m.offerRequest);
  let prior=m.offeredAt;for(const [j,v]of m.rounds.entries()){if(v.round!==j+1||!int(v.day,prior+1,s.day)||!Array.isArray(v.requests)||v.requests.length!==2||!Array.isArray(v.participants)||v.participants.join('|')!==[m.from,m.to].join('|')||!Array.isArray(v.stances)||v.stances.length!==2||!v.stances.every(x=>stances.includes(x))||!Array.isArray(v.dice)||v.dice.length!==2||!v.dice.every(x=>int(x,1,6))||!Array.isArray(v.damage)||v.damage.length!==2||!v.damage.every(x=>int(x,1,30))||!Array.isArray(v.hp)||v.hp.length!==2||!v.hp.every(x=>int(x))||!Array.isArray(v.energy)||v.energy.length!==2||!v.energy.every(x=>int(x))||!Array.isArray(v.alive)||v.alive.length!==2||!v.alive.every((x,i)=>typeof x==='boolean'&&x===(v.hp[i]>0))||v.winner!==(v.alive[0]===v.alive[1]?null:v.alive[0]?m.from:m.to))return false;
   if(v.politicalIncident!==null){const i=s.geopolitics?.incidents[v.politicalIncident];if(!i||i.kind!=='leader-harm'||i.harm?.offer!==m.id||i.harm?.round!==v.round||i.harm?.sourceRequest!==v.requests[0])return false;}
   if(!Array.isArray(v.before)||v.before.length!==2||!v.before.every(x=>keys(x,['rank','skill','hp','energy'])&&int(x.rank,0,8)&&int(x.skill,0,10)&&int(x.hp,1)&&int(x.energy,1))||!Array.isArray(v.scores)||v.scores.length!==2)return false;
   for(let k=0;k<2;k++){const prev=v.before[k],opp=v.before[1-k],cost=v.stances[k]==='guard'?8:12,score=prev.rank*3+prev.skill+v.dice[k]+(v.stances[k]==='focus'?2:0),damage=Math.max(1,Math.min(30,5+v.scores[1-k]-v.scores[k]+opp.rank*2-(v.stances[k]==='guard'?5:0)));if(v.scores[k]!==score||v.damage[k]!==damage||prev.energy<cost||v.energy[k]!==prev.energy-cost||v.hp[k]!==Math.max(0,prev.hp-damage))return false;}
   for(let k=0;k<2;k++){const q=src.get(v.requests[k]),p=out.get(v.requests[k]);if(used.has(v.requests[k])||!q||!has(q)||q.actor!==v.participants[k]||q.action.kind!==kinds[1]||q.action.offer!==m.id||q.action.round!==v.round||q.action.stance!==v.stances[k]||q.receipt.queued.startDay!==v.day-1||q.receipt.queued.duration!==1||p?.endDay!==v.day||JSON.stringify(p.result)!==JSON.stringify(done('rivalry-series-round',publicRound(m,v)).result))return false;used.add(v.requests[k]);}prior=v.day;
  }
  if(!int(m.expiresAt,m.offeredAt+1)||m.expiresAt!==(m.rounds.length?prior+2:m.offeredAt+7)||!Array.isArray(m.endRequests)||new Set(m.endRequests).size!==m.endRequests.length)return false;
  const last=m.rounds.at(-1);if(running(m)){if(m.endedAt!==null||m.endReason!==null||m.endedBy!==null||m.endRequests.length||m.status==='offered'&&m.rounds.length!==0||m.status==='active'&&(!last||last.alive.includes(false)||m.rounds.length>=m.roundLimit))return false;}
  else if(!int(m.endedAt,prior,s.day))return false;
  else if(m.endReason==='explicit-withdrawal'){if(m.status!=='withdrawn'||!participant(m,m.endedBy)||m.endRequests.length<1||m.endRequests.length>2)return false;let by=false;for(const id of m.endRequests){const q=src.get(id),p=out.get(id);if(used.has(id)||!q||!has(q)||!participant(m,q.actor)||q.action.kind!==kinds[2]||q.action.offer!==m.id||p?.endDay!==m.endedAt||p.result?.type!=='rivalry-series-withdrawn'||p.result.withdrawn!==m.endedBy)return false;used.add(id);if(q.actor===m.endedBy)by=true;}if(!by)return false;}
  else {if(m.status!=='ended'||m.endedBy!==null)return false;if(m.endReason==='mortality'){if(!last||!last.alive.includes(false)||m.endedAt!==last.day||m.endRequests.length)return false;}
   else if(m.endReason==='round-limit'){if(!last||last.alive.includes(false)||m.rounds.length!==m.roundLimit||m.endedAt!==last.day||m.endRequests.length)return false;}
   else if(['physical-interruption','unpaired-commitment'].includes(m.endReason)){if(m.endRequests.length!==(m.endReason==='physical-interruption'?2:1))return false;for(const id of m.endRequests){const q=src.get(id),p=out.get(id);if(!q||!has(q)||!participant(m,q.actor)||q.action.kind!==kinds[1]||q.action.offer!==m.id||p?.endDay!==m.endedAt||p.result?.type!=='rivalry-series-interrupted'||used.has(id))return false;used.add(id);}}
   else if(m.endReason!=='absence-or-expiry'||m.endRequests.length)return false;}

 }
 for(const r of st.journal){if(!isSeriesAction(r.action))continue;if(!has(r))return false;const o=out.get(r.requestId);if(o?.result?.type==='rivalry-series-round'&&!used.has(r.requestId)||o?.result?.type==='rivalry-series-offered'&&!used.has(r.requestId))return false;}
 return true;}catch{return false;}}
