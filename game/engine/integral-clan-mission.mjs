/** Explicit local in-kind institutional expense. No remote treasury, separate
 * cash balance, free payroll, inventory tagging, or rank-based subsidy. */
import {siteRoutes} from './integral-locality.mjs';
const K=['food','water'],int=(n,lo=0,hi=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi,rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),id=x=>typeof x==='string'&&x.length>0&&x.length<=128;
const local=(s,aid,site)=>s.actors[aid]?.alive&&!s.actors[aid].travel&&s.actors[aid].site===site;
const active=t=>t?.status==='active';
const leader=(s,aid)=>Object.values(s.society.institutions).find(t=>active(t)&&t.kind==='sect'&&t.leader===aid&&t.members.includes(aid)&&s.clans?.records[t.id]);
const fail=reason=>({ok:false,reason}),pass=other=>({ok:true,duration:1,...other}),done=(type,result)=>({ok:true,result:{type,...result}});
const schema={'clan-mission-provision':{purpose:x=>['office-duty','expedition'].includes(x),destination:id,days:n=>int(n,1,365)},'clan-mission-close':{mission:id,food:n=>int(n,0,365),water:n=>int(n,0,365)}};
export const MISSION_KINDS=Object.freeze(Object.keys(schema));
export const validMissionAction=x=>rec(x)&&Object.hasOwn(schema,x.kind)&&Object.keys(x).length===Object.keys(schema[x.kind]).length+1&&Object.entries(schema[x.kind]).every(([k,v])=>Object.hasOwn(x,k)&&v(x[k]));
export const MISSION_DESCRIPTOR=Object.freeze({version:1,requires:['clans'],marker:w=>w.clanMission?{adoptedAt:w.clanMission.adoptedAt}:null});
export function initClanMission(s){return s.clanMission??={version:1,adoptedAt:s.day,sequence:0,records:{}};}
const open=(s,aid)=>Object.values(s.clanMission?.records??{}).find(m=>m.actor===aid&&m.status==='open');
const officeActions=Object.freeze({'clan-fund-treasury':'clan-funded','clan-fund':'clan-funded','clan-purchase-subsistence':'clan-subsistence-purchased'});
function hq(s,aid){const t=leader(s,aid),a=s.actors[aid],site=t&&s.locality.sites[t.site],branch=t&&Object.values(s.clans.branches).find(b=>b.clan===t.id&&b.site===t.site&&b.status==='active'&&b.license.endsAt>s.day);
 return t&&site&&branch&&local(s,aid,t.site)&&s.day-a.bornAt>=18*365?{t,a,site,branch}:null;}
function quote(s,c,days){const {a,t,site}=c,provided={},fromTreasury={},purchase={},prices={},treasuryReserve={},marketReserve={};let cost=0;
 // Preserve existing HQ reserve, one day's physical rations for local members,
 // and the entire separate household/branch stock. Market reserve is the
 // existing branch purchase policy: 30 units per local resident.
 const residents=t.members.filter(k=>local(s,k,site.id)).length;
 for(const k of K){const need=Math.max(0,days-a.inventory[k]),r=Math.max(1000,residents),m=site.population*30,price=site.trade.buy[k];if(!int(price,1)||!int(m)||!int(a.inventory[k],0,Number.MAX_SAFE_INTEGER-need))return null;
  const from=Math.min(need,Math.max(0,t.treasury[k]-r)),buy=need-from;
  if(buy>Math.max(0,site.stock[k]-m)||!int(cost+buy*price))return null;
  provided[k]=need;fromTreasury[k]=from;purchase[k]=buy;prices[k]=price;treasuryReserve[k]=r;marketReserve[k]=m;cost+=buy*price;}
 const coinReserve=100;if(!K.some(k=>provided[k]>0)||t.treasury.coin<coinReserve+cost||site.capacity.coin-site.stock.coin<cost)return null;
 return {provided,fromTreasury,purchase,prices,treasuryReserve,marketReserve,coinReserve,cost};
}
export function prepareClanMission(s,aid,x){if(!s.clanMission||!validMissionAction(x))return fail('Missão institucional indisponível.');
 const c=hq(s,aid),a=s.actors[aid];
 if(x.kind==='clan-mission-provision'){
  if(!c||open(s,aid))return fail('Exige liderança na própria sede licenciada e nenhuma missão aberta.');
  const last=Object.values(s.clanMission.records).filter(m=>m.actor===aid).at(-1);if(last&&s.day-last.issuedAt<30)return fail('Nova provisão só após 30 dias da emissão anterior.');
  let route=null;if(x.purpose==='office-duty'){if(x.destination!==c.site.id||x.days>7)return fail('Dever local limitado a sete dias na sede.');}
  else{route=siteRoutes(s,c.site.id).find(r=>r.toSite===x.destination&&r.open);if(!route||x.days!==route.days+7||x.days>365)return fail('Expedição exige destino do itinerário local aberto e duração real mais sete dias.');}
  const q=quote(s,c,x.days);return q?pass({clan:c.t.id,site:c.site.id,branch:c.branch.id,route:route?.id??null,quote:q}):fail('Provisão sem necessidade ou insuficiente após as reservas reais.');
 }
 const m=s.clanMission.records[x.mission];if(!m||m.actor!==aid||m.status!=='open'||!a?.alive||a.travel||!m.performed&&s.day<m.expiresAt)return fail('Missão indisponível ou ainda não cumprida; aguarde o prazo.');
 if(x.food||x.water){if(!c||c.t.id!==m.clan||c.site.id!==m.site||K.some(k=>x[k]>m.provided[k]||a.inventory[k]<x[k]||!int(c.t.treasury[k],0,Number.MAX_SAFE_INTEGER-x[k])))return fail('Devolução exige custódia local e bens físicos disponíveis.');}
 return pass({mission:m.id});
}
export function completeClanMission(s,aid,x,ctx){const p=prepareClanMission(s,aid,x);if(!p.ok)return done('clan-mission-interrupted',{reason:p.reason});const z=s.clanMission,a=s.actors[aid];
 if(x.kind==='clan-mission-provision'){const {t,site}=hq(s,aid),q=p.quote,key='clan-mission-'+(++z.sequence),before={treasury:{food:t.treasury.food,water:t.treasury.water,coin:t.treasury.coin},market:{food:site.stock.food,water:site.stock.water,coin:site.stock.coin},actor:{food:a.inventory.food,water:a.inventory.water}};
  for(const k of K){t.treasury[k]-=q.fromTreasury[k];site.stock[k]-=q.purchase[k];a.inventory[k]+=q.provided[k];}
  t.treasury.coin-=q.cost;site.stock.coin+=q.cost;
  const after={treasury:{food:t.treasury.food,water:t.treasury.water,coin:t.treasury.coin},market:{food:site.stock.food,water:site.stock.water,coin:site.stock.coin},actor:{food:a.inventory.food,water:a.inventory.water}};
  const m=z.records[key]={id:key,actor:aid,custodian:aid,clan:p.clan,site:p.site,branch:p.branch,purpose:x.purpose,destination:x.destination,route:p.route,days:x.days,issuedAt:s.day,expiresAt:s.day+x.days,status:'open',sourceRequest:ctx.requestId,...q,before,after,performed:null,returned:{food:0,water:0}};
  return done('clan-mission-issued',{mission:key,custodian:m.custodian,clan:m.clan,site:m.site,branch:m.branch,purpose:m.purpose,destination:m.destination,days:m.days,provided:structuredClone(m.provided),expense:m.cost,expiresAt:m.expiresAt,source:{fromTreasury:structuredClone(m.fromTreasury),purchase:structuredClone(m.purchase),prices:structuredClone(m.prices),reserve:{treasury:structuredClone(m.treasuryReserve),market:structuredClone(m.marketReserve),coin:m.coinReserve}}});
 }
 const m=z.records[p.mission],t=s.society.institutions[m.clan];for(const k of K){a.inventory[k]-=x[k];t.treasury[k]+=x[k];m.returned[k]=x[k];}m.status=m.performed?'completed':'expired';m.closedAt=s.day;m.closeRequest=ctx.requestId;
 return done('clan-mission-closed',{mission:m.id,status:m.status,returned:structuredClone(m.returned),expense:m.cost});
}
/** Actual accepted canonical outcome hook: only relevant physical work/arrival
 * proves performance. An issued expense by itself never proves the mission. */
export function recordMissionOutcome(s,t,r){const m=open(s,t.actor);if(!m||m.performed||!r.ok||s.day>m.expiresAt||t.startDay<m.issuedAt)return;const v=r.result,x=t.action;
 if(m.purpose==='office-duty'&&officeActions[x.kind]===v?.type&&x.branch===m.branch&&local(s,t.actor,m.site)||m.purpose==='expedition'&&x.kind==='travel'&&v?.type==='arrived'&&v.site===m.destination&&t.prepared?.fromSite===m.site&&t.prepared?.routeId===m.route){m.performed={requestId:t.requestId,kind:x.kind,day:s.day};v.missionProof={mission:m.id,site:m.site,route:m.route};}}
export function projectClanMission(s,aid){const z=s.clanMission;if(!z)return null;return {records:Object.values(z.records).filter(m=>m.actor===aid).map(m=>{const {sourceRequest,closeRequest,performed,before,after,...rest}=m;return structuredClone({...rest,performed:performed?{kind:performed.kind,day:performed.day}:null});})};}
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function validateClanMission(s){const z=s.clanMission;if(z===undefined)return true;try{if(z.version!==1||!s.clans||!int(z.adoptedAt,0,s.day)||!int(z.sequence)||!rec(z.records)||Object.keys(z.records).length!==z.sequence)return false;const prior=new Map();
 for(const [key,m]of Object.entries(z.records)){const t=s.society.institutions[m.clan],b=s.clans.branches[m.branch],old=prior.get(m.actor);if(key!==m.id||!/^clan-mission-[1-9][0-9]*$/.test(key)||Number(key.slice(13))>z.sequence||!s.actors[m.actor]||m.actor!==m.custodian||!t||t.site!==m.site||b?.clan!==m.clan||b.site!==m.site||!id(m.sourceRequest)||!int(m.issuedAt,z.adoptedAt,s.day)||!int(m.days,1,365)||m.expiresAt!==m.issuedAt+m.days||!['open','completed','expired'].includes(m.status)||old&&(old.status==='open'||m.issuedAt-old.issuedAt<30))return false;
 if(m.purpose==='office-duty'){if(m.destination!==m.site||m.route!==null||m.days>7)return false;}else if(m.purpose==='expedition'){const macro=s.routes[m.route],region=s.locality.sites[m.site]?.region,other=macro&&(macro.from===region?macro.to:macro.to===region?macro.from:null),route=macro&&other&&m.site===region+'-d0-v0'&&m.destination===other+'-d0-v0'?macro:siteRoutes(s,m.site).find(r=>r.toSite===m.destination&&r.id===m.route);if(!route||m.days!==route.days+7)return false;}else return false;
 if(!int(m.cost)||m.coinReserve!==100||!K.some(k=>m.provided[k]>0)||!K.every(k=>int(m.provided[k],0,m.days)&&int(m.fromTreasury[k])&&int(m.purchase[k])&&m.fromTreasury[k]+m.purchase[k]===m.provided[k]&&int(m.prices[k],1)&&int(m.treasuryReserve[k],1000)&&int(m.marketReserve[k])&&int(m.before.treasury[k])&&int(m.before.market[k])&&int(m.before.actor[k])&&m.provided[k]===Math.max(0,m.days-m.before.actor[k])&&m.fromTreasury[k]<=Math.max(0,m.before.treasury[k]-m.treasuryReserve[k])&&m.purchase[k]<=Math.max(0,m.before.market[k]-m.marketReserve[k])&&m.after.treasury[k]===m.before.treasury[k]-m.fromTreasury[k]&&m.after.market[k]===m.before.market[k]-m.purchase[k]&&m.after.actor[k]===m.before.actor[k]+m.provided[k]&&int(m.returned[k],0,m.provided[k]))||m.cost!==K.reduce((n,k)=>n+m.purchase[k]*m.prices[k],0)||!int(m.before.treasury.coin,m.cost+m.coinReserve)||m.after.treasury.coin!==m.before.treasury.coin-m.cost||!int(m.before.market.coin)||m.after.market.coin!==m.before.market.coin+m.cost)return false;
 if(m.performed&&(!id(m.performed.requestId)||!int(m.performed.day,m.issuedAt+1,Math.min(m.expiresAt,s.day))||m.purpose==='office-duty'&&!Object.hasOwn(officeActions,m.performed.kind)||m.purpose==='expedition'&&m.performed.kind!=='travel'))return false;
 if(m.status==='open'&&(m.closedAt!==undefined||m.closeRequest!==undefined||K.some(k=>m.returned[k]!==0))||m.status!=='open'&&(!int(m.closedAt,m.performed?.day??m.expiresAt,s.day)||!id(m.closeRequest)||m.status==='completed'!==!!m.performed))return false;prior.set(m.actor,m);}return true;}catch{return false;}}
export function validateClanMissionJournal(st,index){const z=st.world.clanMission;if(!z)return true;try{const used=new Set(),perform=new Set();
 function bind(id,actor,kind,day,type,pred){const r=index.sources?.get(id),o=index.outcomes?.get(id);if(used.has(id)||!r||!o?.ok||r.actor!==actor||o.actor!==actor||r.rulesetFeatures?.clanMission!==1||r.action.kind!==kind||o.endDay!==day||o.result?.type!==type||!pred(r.action,o.result))return false;used.add(id);return true;}
 for(const m of Object.values(z.records)){if(!bind(m.sourceRequest,m.actor,'clan-mission-provision',m.issuedAt,'clan-mission-issued',(a,v)=>a.purpose===m.purpose&&a.destination===m.destination&&a.days===m.days&&v.mission===m.id&&v.custodian===m.custodian&&v.clan===m.clan&&v.site===m.site&&v.branch===m.branch&&v.purpose===m.purpose&&v.destination===m.destination&&v.days===m.days&&eq(v.provided,m.provided)&&v.expense===m.cost&&v.expiresAt===m.expiresAt&&eq(v.source,{fromTreasury:m.fromTreasury,purchase:m.purchase,prices:m.prices,reserve:{treasury:m.treasuryReserve,market:m.marketReserve,coin:m.coinReserve}})))return false;
 if(m.closeRequest&&!bind(m.closeRequest,m.actor,'clan-mission-close',m.closedAt,'clan-mission-closed',(a,v)=>a.mission===m.id&&a.food===m.returned.food&&a.water===m.returned.water&&v.mission===m.id&&v.status===m.status&&eq(v.returned,m.returned)&&v.expense===m.cost))return false;
 if(m.performed){const id=m.performed.requestId,r=index.sources?.get(id),o=index.outcomes?.get(id);if(perform.has(id)||!r||!o?.ok||r.actor!==m.actor||o.actor!==m.actor||r.action.kind!==m.performed.kind||o.startDay<m.issuedAt||o.endDay!==m.performed.day||r.rulesetFeatures?.clanMission!==1||!eq(o.result?.missionProof,{mission:m.id,site:m.site,route:m.route})||m.purpose==='office-duty'&&(r.action.branch!==m.branch||o.result?.type!==officeActions[r.action.kind])||m.purpose==='expedition'&&(r.action.to!==m.destination||o.result?.type!=='arrived'||o.result.site!==m.destination))return false;perform.add(id);}}
 for(const [id,o]of index.outcomes??[]){const r=index.sources.get(id);if(o.result?.missionProof&&!perform.has(id))return false;if(MISSION_KINDS.includes(r.action.kind)&&o.ok&&o.result?.type!=='clan-mission-interrupted'&&!used.has(id))return false;}return true;}catch{return false;}}
