/** Explicit optional response policy for a fictional series already offered.
 * Uses only the actor's local knowledge and independent authoritative preview.
 * No target selection, fresh challenge, simulated consent or opponent plan. */
import {chooseRivalAction} from './rival-planner.mjs';
const arr=x=>Array.isArray(x)?x:[],owns=(x,k)=>Object.hasOwn(x??{},k),admitted=new Set(['admitted','admitted-after-mediation']),unresolved=new Set(['observed','inspection','obstructed','under-review','withdrawal-requested']);
function pairOf(v,target=null){const a=v.world?.actor,site=v.world?.site?.id,day=v.day,ownClan=v.clans?.identity;if(!a?.alive||!v.needsDecision||a.travel||!site||ownClan?.leader!==a.id||ownClan.id!==a.faction||!Array.isArray(v.rivalrySeries))return null;
 const incidents=arr(v.geopolitics?.incidents).filter(i=>i.site===site&&i.asOf===day&&Number.isSafeInteger(i.observedAt)&&i.observedAt<=day&&i.polity===v.world.polity?.id);
 const localAudiences=arr(v.geopolitics?.audiences).filter(o=>o.site===site);
 const known=b=>owns(v.society?.contacts,b.id)||localAudiences.some(o=>[o.host,o.visitor].includes(a.id)&&[o.host,o.visitor].includes(b.id)&&Number.isSafeInteger(o.answeredAt)&&o.answeredAt<=day);
 const visible=arr(v.world.actors).filter(b=>b.id!==a.id&&(!target||b.id===target)&&b.faction&&b.faction!==a.faction&&known(b));
 const latest=incidents.filter(i=>['border-arrival','unverified-arrival'].includes(i.kind)).sort((x,y)=>y.observedAt-x.observedAt||y.asOf-x.asOf);
 const own=latest.find(i=>i.visitor===a.id);
 if(own&&!admitted.has(own.status))return null;
 for(const b of visible){const foreign=own??latest.find(i=>i.visitor===b.id);if(!foreign||foreign.kind!=='border-arrival'||!admitted.has(foreign.status)||!foreign.credential||foreign.clan!==(own?a.faction:b.faction))continue;
  // Visitor sees actual local host leader; host learns foreign patriarch from
  // the physically present credentialed arrival, not remote institutional map.
  if(own&&!arr(v.society?.institutions).some(t=>t.kind==='sect'&&t.status==='active'&&t.site===site&&t.id===b.faction&&t.leader===b.id))continue;
  const pair=[a.id,b.id],related=incidents.filter(i=>i.visitor===foreign.visitor&&(i.id===foreign.id||i.kind==='leader-harm'&&pair.includes(i.harm?.actor)&&pair.includes(i.harm?.target)));
  // A witnessed nonterminal consensual round is not itself an official
  // restriction. It becomes a veto if actually put under review or an order
  // is imposed. A fresh unresolved hostile incident remains a veto.
  if(related.some(i=>arr(i.orders).some(o=>o.status==='active')||unresolved.has(i.status)&&!(i.kind==='leader-harm'&&i.classification==='consensual-duel'&&i.status==='observed'&&i.harm?.death===false)))continue;
  const audiences=localAudiences.filter(o=>pair.includes(o.host)&&pair.includes(o.visitor));
  // Do not discard a known unexpired promise or an unresolved invitation.
  if(audiences.some(o=>o.status==='offered'&&o.expiresAt>=day||['active','accepted-as-known'].includes(o.status)&&o.endsAt>day))continue;
  const hostile=Number.isSafeInteger(b.relation)&&b.relation<=-10;
  const harm=related.find(i=>i.kind==='leader-harm'&&i.classification==='hostile-attack'&&i.harm?.hpDamage>0&&i.harm.day<=day&&!unresolved.has(i.status));
  const rejected=audiences.find(o=>o.status==='declined'&&Number.isSafeInteger(o.answeredAt)&&o.answeredAt<=day&&day-o.answeredAt<=180);
  const competing=arr(v.civic?.petitions).find(p=>p.applicant===a.id&&p.site===site&&p.meritRound&&p.status==='declined'&&['comparative-council-decision','equal-merit-no-consensus'].includes(p.reason)&&Number.isSafeInteger(p.answeredAt)&&p.answeredAt<=day&&day-p.answeredAt<=180);
  const extinct=audiences.find(o=>o.receipt&&Number.isSafeInteger(o.closedAt)&&o.closedAt<=day&&day-o.closedAt<=180&&(o.status==='expired'&&o.closure?.reason==='term-elapsed'&&o.closedAt===o.endsAt||o.status==='revoked'&&competing&&competing.answeredAt<=o.closedAt));
  const resolvedEncounter=rejected??extinct;
  // A failed own comparative petition is not proof of the rival's victory.
  // It is a personal political grievance, combined with actual material
  // political encounter resolved (declined or accepted then ended) and a
  // directed known enmity. An ordinary refusal alone never
  // transforms lawful visitors into enemies. Actual hostile harm is distinct.
  const conflict=harm?{kind:'witnessed-hostile-harm',source:harm.id,day:harm.harm.day}:hostile&&resolvedEncounter&&competing?{kind:rejected?'failed-negotiation-and-public-ambition':'ended-pact-and-competing-public-ambition',source:[resolvedEncounter.id,competing.id],day:Math.max(resolvedEncounter.answeredAt??0,resolvedEncounter.closedAt??0,competing.answeredAt)}:null;
  return {a,b,site,foreign,hostile,conflict};
 }return null;
}

const currentSeries=(v,aid)=>arr(v.rivalrySeries).find(m=>['offered','active'].includes(m.status)&&[m.from,m.to].includes(aid)&&m.expiresAt>v.day);
export function rankSeriesResponse(v){
 const a=v.world?.actor,site=v.world?.site?.id;if(!a?.alive||!v.needsDecision||a.travel||!site||!Array.isArray(v.rivalrySeries))return null;
 const m=currentSeries(v,a.id);if(!m)return null;
 const other=m.from===a.id?m.to:m.from,pair=pairOf(v,other),round=arr(m.rounds).length+1,rations=Math.min(a.inventory?.food??0,a.inventory?.water??0);
 // An invited leader may decline even a legal offer. Existing directed
 // hostility permits a voluntary response only after actual local admission,
 // known counterpart and no current official restriction or pledge.
 const legitimate=m.site===site&&pair?.b.id===other&&(pair.conflict||pair.hostile&&(m.from===other||m.status==='active'));
 if(!legitimate||a.hp/a.maxHp<=.25||rations<1||a.energy<10||!Number.isSafeInteger(round)||round>m.roundLimit)
  return {action:{kind:'withdraw-rivalry-series',offer:m.id},goal:'retirada voluntária',reason:'Convite, situação legal ou condição própria não sustentam consentimento à rodada.'};
 return {action:{kind:'rivalry-series-round',offer:m.id,round,stance:'guard'},goal:'rivalidade ficcional consentida',reason:'Escolha própria da rodada após convite e conflito local conhecidos; ninguém garante resultado.'};
}
export async function chooseRivalWithSeries(v,opts={}){
 const d=rankSeriesResponse(v);
 if(!d)return chooseRivalAction(v,opts);
 if(typeof opts.preview!=='function')throw Error('Prévia independente exigida.');
 const attempts=[],valid=p=>p?.ok===true&&p.duration===1;
 const check=async action=>{const p=await opts.preview(structuredClone(action));attempts.push({kind:action.kind,reason:p?.reason??null});return p;};
 const pre=await check(d.action);
 if(valid(pre))return {...d,status:'action',preview:{duration:1},memory:opts.memory,attempts};
 if(d.action.kind==='rivalry-series-round'&&(opts.maxPreviews??28)>1){
  const action={kind:'withdraw-rivalry-series',offer:d.action.offer},stop=await check(action);
  if(valid(stop))return {status:'action',action,goal:'retirada voluntária',reason:'Rodada indisponível; não presumir escolha alheia.',preview:{duration:1},memory:opts.memory,attempts};
 }
 return {status:'stopped',goal:d.goal,reason:'Decisão independente da série indisponível; preserve o estado.',memory:opts.memory,attempts};
}
