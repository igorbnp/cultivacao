import {scopedFamilyDeath,familyDeathKnown,careHomeEligible,registerFamilyDeath,refreshFamilyDeaths,projectHouseholdStatus,projectFamilyDeathNotices,validateFamilyDeaths} from './integral-family-bereavement.mjs';
import {addCounter,addResource} from './integral-wide-ledger.mjs';
import {ambitionConsent} from './integral-npc-ambition-state.mjs';
import {isControlledActor} from './integral-controller-slots.mjs';
/** World-continuous family, individual property and actor-scoped social knowledge.
 * No independent actor, calendar, or resource ledger. All custody stays in the
 * canonical world inventories except prepaid gestation stores and family stores,
 * included by continuityStocks in world totals. Historical saves stay untouched
 * until the explicitly integrated mode is activated.
 */
import {emit} from './integral-world.mjs';
import {siteFor,sameSite} from './integral-locality.mjs';
const R=['food','water','coin','materials','essence'];
const bag=()=>Object.fromEntries(R.map(k=>[k,0]));
const own=(o,k)=>Object.hasOwn(o,k);
const int=(v,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&[null,Object.prototype].includes(Object.getPrototypeOf(x));
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_.:-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const text=(x,max)=>typeof x==='string'&&x.trim().length>0&&x.length<=max&&!/[\u0000-\u001f\u007f]/u.test(x);
const sorted=x=>[...x].sort(),dedup=x=>[...new Set(x)];
const validBag=b=>rec(b)&&Object.keys(b).length===R.length&&R.every(k=>int(b[k]));
const age=(s,a)=>Math.floor((s.day-a.bornAt)/365);
const alive=(s,k)=>s.actors[k]?.alive?s.actors[k]:null;
const local=(s,a,b)=>!!(a?.alive&&b?.alive&&a.id!==b.id&&!a.travel&&!b.travel&&sameSite(s,a,b));
const known=(s,a,b)=>!!s.society.contacts[a.id]?.[b.id]&&!!s.society.contacts[b.id]?.[a.id];
const score=(s,a,b)=>s.society.relations[a.id+':'+b.id]??0;
export function visibleKin(s,aid){
 const a=s.actors[aid],c=continuity(s);if(!a)return [];
 return (a.traits.family??[]).filter(k=>{if(!c||!s.actors[k]?.traits.continuityBorn)return true;const g=Object.values(c.gestations).find(v=>v.child===k);return !!g?.knownOutcome?.[aid]||aid===k;});
}
const related=(a,b)=>a.traits.family?.includes(b.id)||b.traits.family?.includes(a.id);
const fail=reason=>({ok:false,reason}),prep=(data={})=>({ok:true,duration:1,...data}),done=(type,data={})=>({ok:true,result:{type,...data}});
const move=(from,to,k,n)=>{if(!int(n,1)||!int(from[k],n)||!int(to[k],0,Number.MAX_SAFE_INTEGER-n))return false;from[k]-=n;to[k]+=n;return true};
const privateEvent=(s,kind,audience,detail)=>emit(s,kind,{...detail,public:false,audience:dedup(audience)});
const continuity=s=>s.society?.continuity;
export function initializeSocialContinuity(s){
 if(!continuity(s))s.society.continuity={version:1,activatedAt:s.day,lastTick:s.day,sequence:0,offers:{},households:{},gestations:{},wills:{},estates:{},memory:{},lastConversations:{},conversationCredit:{},dailyRelief:{},reliefMetrics:{institution:0,communal:0}};
 return s.society.continuity;
}
const next=(c,prefix)=>prefix+'-'+(++c.sequence);
function knownHousehold(s,aid){return Object.values(continuity(s)?.households??{}).find(h=>h.status==='active'&&h.partners.includes(aid));}
function careHousehold(s,aid){return knownHousehold(s,aid)??Object.values(continuity(s)?.households??{}).find(h=>careHomeEligible(s,h)&&h.partners.includes(aid));}
function relationshipEvidence(s,a,b,delta,cause){
 for(const [from,to] of [[a,b],[b,a]]){const k=from.id+':'+to.id,n=s.society.relations[k]??0;s.society.relations[k]=Math.max(-100,Math.min(100,n+delta));const m=s.society.relationshipMemory[k]??=[];m.push({day:s.day,cause,delta:s.society.relations[k]-n});if(m.length>20)m.shift();}
}
function memory(s,witnesses,form,claim,speaker=null){
 const c=continuity(s);if(!c)return null;
 const key=next(c,'memory'),w=dedup(witnesses),event=privateEvent(s,'social-memory',w,{memory:key,form,claimKind:claim.kind,speaker});c.memory[key]={id:key,day:s.day,form,claim:structuredClone(claim),witnesses:w,speaker,receipt:event.id};
 return key;
}
/** Called only by canonical successful NPC personal-ration transfer. No
 * automatic partnership; the receipt witnesses actual assistance. */
export function observePersonalAid(s,a,b,resource,amount,task){
 if(!continuity(s)||!local(s,a,b)||!known(s,a,b)||!['food','water'].includes(resource)||!int(amount,1,2)||typeof task!=='string')return false;
 relationshipEvidence(s,a,b,2,'actual-personal-aid');
 memory(s,[a.id,b.id],'fact',{kind:'personal-aid',people:[a.id,b.id],site:a.site,day:s.day,resource,amount,task});return true;
}
function addMeeting(s,a,b){
 const c=continuity(s),key=sorted([a.id,b.id]).join('|');
 if(c.lastConversations[key]===s.day)return null;
 c.lastConversations[key]=s.day;
 // A contact is a witnessed social fact, not omniscient proof of beliefs.
 return memory(s,[a.id,b.id],'fact',{kind:'meeting',people:[a.id,b.id],site:a.site,day:s.day});
}
export function observeSocialConversation(s,a,b,topic){
 if(!continuity(s)||!local(s,a,b)||!known(s,a,b))return;
 const remembered=addMeeting(s,a,b),c=continuity(s),key=sorted([a.id,b.id]).join('|'),credit=c.conversationCredit[key]??{count:0,day:-7};if(remembered&&score(s,b,a)>-10&&credit.count<3&&s.day-credit.day>=7){relationshipEvidence(s,a,b,1,'witnessed-conversation');c.conversationCredit[key]={count:credit.count+1,day:s.day};}
 // The topic is a player's utterance, not a canon assertion. Existing talk
 // result offers its actual opportunities; persistent note merely records topic.
 if(remembered)memory(s,[a.id,b.id],'report',{kind:'conversation-topic',text:topic,day:s.day},a.id);
}
const specs={
 'propose-household':['kind','target'],
 'respond-household':['kind','offer','accept'],
 'household-contribute':['kind','resource','amount'],
 'household-withdraw':['kind','resource','amount'],
 'recover-household-share':['kind','household','resource','amount'],
 'inherit-household-share':['kind','household','former'],
 'leave-household':['kind'],
 'plan-descendant':['kind','target','name'],
 'respond-descendant':['kind','offer','accept'],
 'cancel-descendant':['kind','gestation'],
 'care-policy':['kind','enabled'],
 'propose-guardian':['kind','child','target'],
 'respond-guardian':['kind','offer','accept'],
 'write-will':['kind','heir'],
 'claim-estate':['kind','estate'],
 'share-memory':['kind','target','memory'],
 'tell-rumor':['kind','target','text']
};
export const SOCIAL_CONTINUITY_KINDS=Object.freeze(Object.keys(specs));
export function validSocialContinuityAction(x){
 if(!rec(x)||!own(specs,x.kind)||Object.keys(x).length!==specs[x.kind].length||!specs[x.kind].every(k=>own(x,k)))return false;
 for(const k of ['target','offer','heir','estate','memory','gestation','household','former','child'])if(own(x,k)&&!id(x[k]))return false;
 for(const k of ['accept','enabled'])if(own(x,k)&&typeof x[k]!=='boolean')return false;
 if(own(x,'name')&&!text(x.name,80)||own(x,'text')&&!text(x.text,300))return false;
 if(own(x,'resource')&&!R.includes(x.resource)||own(x,'amount')&&!int(x.amount,1,1000))return false;
 return true;
}
const npc=(s,a)=>!isControlledActor(s,a.id);
const reliefInstitutions=new WeakMap();
function reliefInstitution(s,aid){
 let index=reliefInstitutions.get(s);
 if(!index||index.day!==s.day){const data=new Map();for(const t of Object.values(s.society.institutions))if(t.status==='active')for(const k of t.members){const xs=data.get(k)??[];xs.push(t);data.set(k,xs);}index={day:s.day,data};reliefInstitutions.set(s,index);}
 return index.data.get(aid)??[];
}
/** Site aid is bounded physical relief, not an unpaid market buy. It explicitly
 * draws institutional stock first, then local civic aid above emergency reserve.
 * Adults controlled by players must work/buy or receive agreed support. */
export function integratedRelief(s,a,resource){
 const c=continuity(s);if(!c||!['food','water'].includes(resource)||!a.alive||a.travel||a.inventory[resource]>0||a.traits.continuityBorn&&age(s,a)<16)return false;
 if(!npc(s,a)&&age(s,a)>=16)return false;
 const site=siteFor(s,a);if(!site)return false;
 const t=reliefInstitution(s,a.id).find(t=>t.status==='active'&&t.site===site.id&&t.members.includes(a.id)&&t.treasury[resource]>0);
 if(t&&move(t.treasury,a.inventory,resource,1)){
  c.reliefMetrics.institution++;(a.traits.lastRelief??={})[resource]={day:s.day,source:t.id,kind:'institutional-allotment'};return true;
 }
 if(!a.traits.countedPopulation||a.traits.homeSite!==site.id||site.stock[resource]<=site.population*7||a.inventory.coin>=2)return false;
 const cap=Math.max(1,Math.min(10,Math.floor(site.population/500)));
 let d=c.dailyRelief[site.id];if(d?.day!==s.day)d=c.dailyRelief[site.id]={day:s.day,food:0,water:0};
 if(d[resource]>=cap||!move(site.stock,a.inventory,resource,1))return false;
 d[resource]++;c.reliefMetrics.communal++;(a.traits.lastRelief??={})[resource]={day:s.day,source:site.id,kind:'bounded-local-relief'};return true;
}
const pendingOffer=(c,type,a,b)=>Object.values(c?.offers??{}).some(o=>o.type===type&&o.status==='pending'&&o.from===a&&o.to===b);
// NPC choice depends on the other party, trust, means, immediate commitments,
// and institutional role. It is neither an unconditional yes nor a reroll.
function npcConsent(s,o){
 const a=alive(s,o.from),b=alive(s,o.to);if(!a||!b||!local(s,a,b)||!npc(s,b))return {accept:false,reason:'Não há presença para uma decisão.'};
 const trust=score(s,b,a),duties=Object.values(s.society.contracts??{}).some(x=>x.worker===b.id&&x.status==='active');
 if(b.traits.hostile===true)return {accept:false,reason:'Não quero assumir esse compromisso.'};
 if(b.hp<40||b.energy<10)return {accept:false,reason:'Preciso preservar minha saúde antes de me comprometer.'};
 if(duties)return {accept:false,reason:'Já assumi um contrato de trabalho; não tenho disponibilidade agora.'};
 const ambition=ambitionConsent(s,o,a,b,trust);if(ambition)return {accept:false,reason:ambition};
 if(o.type==='guardian'){
  const child=alive(s,o.child);if(!child||!local(s,b,child)||age(s,b)<18||trust<10||b.inventory.food+b.inventory.coin<2)return {accept:false,reason:'Não tenho a presença, os meios ou a confiança para cuidar de outra criança.'};
  return {accept:true,reason:'Conhecemos a família; aceito a responsabilidade diária de cuidado.'};
 }
 if(o.type==='household'){
  if(trust<10)return {accept:false,reason:'Ainda não construímos confiança suficiente por ações e convivência.'};
  if(knownHousehold(s,b.id)||related(a,b)||age(s,b)<18)return {accept:false,reason:'Minha situação familiar não permite essa parceria.'};
  if(b.inventory.coin<1)return {accept:false,reason:'Não tenho meios próprios para assumir um lar.'};
  return {accept:true,reason:'Temos confiança construída e condições para assumir um lar comum.'};
 }
 const h=knownHousehold(s,b.id);
 if(trust<15)return {accept:false,reason:'Quero uma convivência mais sólida antes de planejar descendência.'};
 if(!h?.partners.includes(a.id)||h.stock.food<8||h.stock.water<8||b.hp<65)return {accept:false,reason:'Saúde e reserva material do lar são insuficientes.'};
 if(b.traits.declineDescendants||b.traits.profession==='mentor'&&s.society.institutions[b.faction]?.leader===b.id)return {accept:false,reason:'Minha vocação e compromissos atuais não permitem assumir esse cuidado.'};
 return {accept:true,reason:'Aceito cuidar da criança; temos confiança e reserva material.'};
}
function planEligible(s,a,b){return local(s,a,b)&&known(s,a,b)&&age(s,a)>=18&&age(s,b)>=18&&!related(a,b)&&!knownHousehold(s,a.id)&&!knownHousehold(s,b.id);}
function guardianEligible(s,a,b,child){return local(s,a,b)&&local(s,a,child)&&known(s,a,b)&&age(s,b)>=18&&child.traits.continuityBorn&&age(s,child)<16&&child.traits.parents.includes(a.id)&&!child.traits.guardians.includes(b.id);}
function offerEligible(s,o,a,b){return o.type==='household'?planEligible(s,a,b):o.type==='guardian'?guardianEligible(s,a,b,alive(s,o.child)):descendantEligible(s,a,b);}
function descendantEligible(s,a,b){const h=knownHousehold(s,a.id);return local(s,a,b)&&h?.partners.includes(b.id)&&h.site===a.site&&h.stock.food>=8&&h.stock.water>=8&&!Object.values(continuity(s)?.gestations??{}).some(g=>g.household===h.id&&g.status==='pending');}
export function prepareSocialContinuity(s,aid,x){
 const a=alive(s,aid),c=continuity(s);if(!a||a.travel||!validSocialContinuityAction(x))return fail('Ação social inválida, indisponível ou em trânsito.');
 const h=knownHousehold(s,aid),b=alive(s,x.target),o=c?.offers[x.offer];
 switch(x.kind){
 case 'propose-household':return planEligible(s,a,b)&&!pendingOffer(c,'household',aid,b.id)?prep({target:b.id}):fail('Parceria exige dois adultos, confiança construída, presença, conhecimento e autonomia.');
 case 'respond-household':return o?.type==='household'&&o.to===aid&&o.status==='pending'&&local(s,a,alive(s,o.from))&&(!x.accept||planEligible(s,a,alive(s,o.from)))?prep():fail('Proposta não disponível ou presença mudou.');
 case 'household-contribute':{const h=careHousehold(s,aid);return h?.site===a.site&&int(a.inventory[x.resource],x.amount)&&int(h.stock[x.resource],0,Number.MAX_SAFE_INTEGER-x.amount)?prep({household:h.id}):fail('Contribuição exige lar presente, bens e espaço.');}
 case 'household-withdraw':return h?.site===a.site&&int(h.stock[x.resource],x.amount)&&int(a.inventory[x.resource],0,Number.MAX_SAFE_INTEGER-x.amount)&&x.amount<=(h.contributions[aid]?.[x.resource]??0)?prep({household:h.id}):fail('Retirada limitada à própria contribuição ainda atribuída.');
 case 'recover-household-share':{const former=c?.households[x.household];return former&&['separated','bereaved'].includes(former.status)&&former.site===a.site&&former.partners.includes(aid)&&int(former.stock[x.resource],x.amount)&&int(a.inventory[x.resource],0,Number.MAX_SAFE_INTEGER-x.amount)&&x.amount<=former.contributions[aid][x.resource]?prep({household:former.id}):fail('Retirada exige lar anterior presente e contribuição própria.');}
 case 'inherit-household-share':{const home=c?.households[x.household],e=c?.estates[x.former];return age(s,a)>=18&&home?.site===a.site&&e?.heir===aid&&familyDeathKnown(s,aid,x.former)&&home.partners.includes(x.former)&&R.some(k=>home.contributions[x.former][k]>0)&&R.every(k=>int(a.inventory[k],0,Number.MAX_SAFE_INTEGER-home.contributions[x.former][k]))?prep():fail('Herança da contribuição exige espólio, título e presença no lar.');}
 case 'leave-household':return h&&h.site===a.site?prep({household:h.id}):fail('Lar indisponível.');
 case 'plan-descendant':return descendantEligible(s,a,b)&&!pendingOffer(c,'descendant',aid,b.id)?prep({household:h.id}):fail('Descendência exige dupla presente, reserva real e plano livre.');
 case 'respond-descendant':return o?.type==='descendant'&&o.to===aid&&o.status==='pending'&&local(s,a,alive(s,o.from))&&(!x.accept||descendantEligible(s,a,alive(s,o.from)))?prep():fail('Plano não disponível ou condições mudaram.');
 case 'cancel-descendant':{const g=c?.gestations[x.gestation];return g?.status==='pending'&&g.parents.includes(aid)?prep():fail('Plano inexistente ou alheio.')}
 case 'propose-guardian':return guardianEligible(s,a,b,alive(s,x.child))&&!pendingOffer(c,'guardian',aid,b.id)?prep():fail('Tutela exige filho menor, genitor e adulto conhecido presentes.');
 case 'respond-guardian':return o?.type==='guardian'&&o.to===aid&&o.status==='pending'&&local(s,a,alive(s,o.from))&&(!x.accept||offerEligible(s,o,alive(s,o.from),a))?prep():fail('Oferta de cuidado indisponível ou condições mudaram.');
 case 'care-policy':return age(s,a)>=18?prep():fail('Cuidado formal exige adulto.');
 case 'write-will':{const n=s.actors[x.heir];return age(s,a)>=18&&n&&n.id!==aid&&(visibleKin(s,aid).includes(n.id)||h?.partners.includes(n.id)||known(s,a,n))?prep():fail('Herdeiro deve ser pessoa conhecida ou parente.')}
 case 'claim-estate':{const e=c?.estates[x.estate],former=e&&s.actors[e.owner];return e?.status==='held'&&age(s,a)>=18&&e.heir===aid&&e.site===a.site&&former?.alive===false&&R.every(k=>int(a.inventory[k],0,Number.MAX_SAFE_INTEGER-former.inventory[k]))?prep():fail('Espólio não pertence a você, está distante ou não pode ser recebido.')}
 case 'share-memory':return local(s,a,b)&&known(s,a,b)&&c?.memory[x.memory]?.witnesses.includes(aid)?prep():fail('Memória exige conhecimento próprio e interlocutor local conhecido.');
 case 'tell-rumor':return local(s,a,b)&&known(s,a,b)?prep():fail('Relato exige interlocutor local conhecido.');
 default:return fail('Ação social desconhecida.');
 }
}
function offer(s,a,b,type,extra={}){
 const c=initializeSocialContinuity(s),key=next(c,'offer'),o={id:key,from:a.id,to:b.id,type,site:a.site,day:s.day,status:'pending',...extra};
 c.offers[key]=o;o.receipt=privateEvent(s,'social-offer',[a.id,b.id],{offer:key,from:a.id,to:b.id,type,site:a.site,region:a.region}).id;return o;
}
function resolve(s,o,accept){
 const c=continuity(s),a=s.actors[o.from],b=s.actors[o.to];
 if(o.status!=='pending')return fail('Oferta já decidida.');
 if(accept&&!offerEligible(s,o,a,b))return fail('Condições materiais mudaram.');
 o.status=accept?'accepted':'declined';o.resolvedAt=s.day;
 o.resolutionReceipt=privateEvent(s,'social-offer-resolved',[a.id,b.id],{offer:o.id,decision:o.status,from:a.id,to:b.id,type:o.type,site:a.site,region:a.region}).id;
 if(!accept)return done('social-declined',{offer:o.id});
 if(o.type==='guardian'){
  const child=alive(s,o.child);child.traits.guardians.push(b.id);if(npc(s,b))b.traits.continuityCare=true;
  memory(s,[a.id,b.id],'fact',{kind:'guardianship-established',people:[a.id,b.id],child:child.id,site:child.site,day:s.day});
  return done('guardianship-established',{offer:o.id,child:child.id,guardian:b.id});
 }
 if(o.type==='household'){
  const key=next(c,'household');c.households[key]={id:key,partners:[a.id,b.id],members:[a.id,b.id],site:a.site,status:'active',stock:bag(),contributions:{[a.id]:bag(),[b.id]:bag()},formedAt:s.day,offer:o.id};
  relationshipEvidence(s,a,b,2,'consensual-household');
  memory(s,[a.id,b.id],'fact',{kind:'household-formed',people:[a.id,b.id],household:key,site:a.site,day:s.day});
  return done('household-formed',{household:key,offer:o.id});
 }
 const h=knownHousehold(s,a.id),key=next(c,'gestation'),escrow=bag(),attribution=Object.fromEntries(h.partners.map(k=>[k,bag()]));
 for(const k of ['food','water'])if(!debitHousehold(h,k,8,escrow,attribution))throw Error('Prepaid gestation custody mismatch');
 c.gestations[key]={id:key,household:h.id,parents:[a.id,b.id],site:h.site,status:'pending',name:o.name,startedAt:s.day,dueDay:s.day+270,escrow,attribution,offer:o.id,carePaid:0,knownOutcome:{}};
 for(const p of [a,b])if(npc(s,p))p.traits.continuityCare=true;
 return done('descendant-planned',{gestation:key,dueDay:s.day+270,offer:o.id});
}
function debitHousehold(h,k,n,to,attribution){
 if(!move(h.stock,to,k,n))return false;
 let remaining=n;for(const aid of sorted(Object.keys(h.contributions))){const p=h.contributions[aid],v=Math.min(remaining,p[k]);p[k]-=v;if(attribution)attribution[aid][k]+=v;remaining-=v;if(!remaining)break;}
 if(remaining)throw Error('Household attribution mismatch.');return true;
}
function knownOutcome(s,g,aid,source){if(!g.knownOutcome[aid])g.knownOutcome[aid]={day:s.day,source};}
function presentParents(s,g){return g.parents.filter(k=>{const a=alive(s,k);return a&&!a.travel&&a.site===g.site;});}
function cancelGestation(s,g,why,initiator=null){
 const c=continuity(s),h=c.households[g.household];if(g.status!=='pending')return false;
 // Refund remaining custody to the exact original contributors.
 for(const k of ['food','water']){const n=g.escrow[k];if(n){if(!move(g.escrow,h.stock,k,n))throw Error('Gestation refund overflow');for(const aid of h.partners){h.contributions[aid][k]+=g.attribution[aid][k];g.attribution[aid][k]=0;}}}
 g.status='cancelled';g.resolvedAt=s.day;const informed=dedup([...presentParents(s,g),...(initiator?[initiator]:[])]);for(const aid of informed)knownOutcome(s,g,aid,aid===initiator?'own-action':'witnessed');
 privateEvent(s,'descendant-plan-cancelled',informed,{gestation:g.id,reason:why,site:g.site});return true;
}
export function completeSocialContinuity(s,aid,x,ctx){
 if(!int(ctx?.startDay,0,s.day)||ctx.duration!==1||s.day<ctx.startDay+1)return fail('Tempo da ação não completado.');
 const p=prepareSocialContinuity(s,aid,x);if(!p.ok)return p;
 const c=initializeSocialContinuity(s),a=s.actors[aid],b=s.actors[x.target],h=knownHousehold(s,aid);
 switch(x.kind){
 case 'propose-household':case 'plan-descendant':{
  const o=offer(s,a,b,x.kind==='propose-household'?'household':'descendant',x.name?{name:x.name.trim()}:{});
  return done('social-proposed',{offer:o.id,target:o.to,npcDecisionPending:npc(s,b)});
 }
 case 'propose-guardian':{const o=offer(s,a,b,'guardian',{child:x.child});return done('social-proposed',{offer:o.id,target:o.to,npcDecisionPending:npc(s,b)});}
 case 'respond-household':case 'respond-descendant':case 'respond-guardian':return resolve(s,c.offers[x.offer],x.accept);
 case 'household-contribute':{
  const h=careHousehold(s,aid);  if(!move(a.inventory,h.stock,x.resource,x.amount))throw Error('Contribution changed');
  h.contributions[aid][x.resource]+=x.amount;
  privateEvent(s,'household-contribution',h.members,{household:h.id,actor:aid,resource:x.resource,amount:x.amount,site:h.site});
  return done('household-contribution',{household:h.id,resource:x.resource,amount:x.amount});
 }
 case 'household-withdraw':case 'recover-household-share':{
  const from=x.kind==='recover-household-share'?c.households[x.household]:h;if(!move(from.stock,a.inventory,x.resource,x.amount))throw Error('Withdrawal changed');
  from.contributions[aid][x.resource]-=x.amount;return done('household-withdrawn',{household:from.id,amount:x.amount,resource:x.resource});
 }
 case 'inherit-household-share':{
  const home=c.households[x.household],goods=structuredClone(home.contributions[x.former]);for(const k of R)if(goods[k]){if(!move(home.stock,a.inventory,k,goods[k]))throw Error('Household inheritance changed');home.contributions[x.former][k]=0;}
  privateEvent(s,'inherited-household-share',[aid],{household:home.id,former:x.former,heir:aid,site:home.site});
  return done('inherited-household-share',{household:home.id,former:x.former,goods});
 }
 case 'leave-household':{
  for(const g of Object.values(c.gestations))if(g.household===h.id&&g.status==='pending')cancelGestation(s,g,'withdrawn household consent',aid);
  // Existing children/kin remain recorded. Property does not teleport or get
  // auto-awarded to the party leaving; each contribution remains attributable.
  h.status='separated';h.separatedAt=s.day;h.departed=aid;
  privateEvent(s,'household-separated',h.members,{household:h.id,actor:aid,site:h.site});return done('household-separated',{household:h.id});
 }
 case 'cancel-descendant':cancelGestation(s,c.gestations[x.gestation],'participant withdrew consent',aid);return done('descendant-plan-cancelled',{gestation:x.gestation});
 case 'care-policy':a.traits.continuityCare=x.enabled;return done('care-policy',{enabled:x.enabled});
 case 'write-will':c.wills[aid]={heir:x.heir,day:s.day};return done('will-recorded',{heir:x.heir});
 case 'claim-estate':{
  const e=c.estates[x.estate],old=s.actors[e.owner],goods=structuredClone(old.inventory);
  for(const k of R)if(goods[k]&&!move(old.inventory,a.inventory,k,goods[k]))throw Error('Estate custody changed.');
  e.status='claimed';e.claimedAt=s.day;const legacy=s.society.estates[e.owner];if(legacy){legacy.settled=true;legacy.heir=aid;}
  s.society.metrics.inheritances++;privateEvent(s,'estate-claimed',[aid],{estate:e.id,heir:aid,former:e.owner,site:a.site});return done('estate-claimed',{estate:e.id,goods});
 }
 case 'share-memory':{
  const m=c.memory[x.memory],original=m.claim.kind==='attributed-memory'?m.claim.content:m.claim;
  const key=memory(s,[aid,b.id],'report',{kind:'attributed-memory',content:structuredClone(original),originalForm:m.claim.kind==='attributed-memory'?m.claim.originalForm:m.form,day:s.day},aid);
  return done('memory-shared',{target:b.id,memory:key});
 }
 case 'tell-rumor':{
  const key=memory(s,[aid,b.id],'report',{kind:'rumor',text:x.text.trim(),day:s.day},aid);return done('rumor-told',{target:b.id,memory:key});
 }
 }
 return fail('Ação social desconhecida.');
}
/** Called immediately before named actor metabolism. Supply actual food and
 * water for local managed children only if a guardian is present and willing.
 * The original world then debits the child's inventory and survival ledger. */
export function prepareSocialNeeds(s){
 const c=continuity(s);if(!c)return;
 for(const h of Object.values(c.households)){
  for(const k of h.members){
   const child=alive(s,k);if(!child?.traits.continuityBorn||age(s,child)>=16||child.travel||child.site!==h.site)continue;
   const guardians=(child.traits.guardians??child.traits.parents??[]).map(p=>alive(s,p)).filter(g=>g&&g.traits.continuityCare===true&&local(s,child,g));
   if(!guardians.length)continue;
   for(const r of ['food','water']){
    if(child.inventory[r])continue;
    if(h.stock[r]>0)debitHousehold(h,r,1,child.inventory);
    else{const g=guardians.find(p=>p.inventory[r]>1);if(g)move(g.inventory,child.inventory,r,1);}
   }
  }
 }
}
function birth(s,g){
 const c=continuity(s),h=c.households[g.household],parents=g.parents.map(k=>s.actors[k]),site=s.locality.sites[g.site];
 if(!site||site.population>=site.initialPopulation*2||(scopedFamilyDeath(s)?!presentParents(s,g).length||!['active','bereaved'].includes(h.status):parents.some(a=>!a?.alive)||parents[0].site!==g.site||parents[0].travel||h.status!=='active')){cancelGestation(s,g,'parent or household no longer available');return;}
 const key=next(c,'child'),a={id:key,name:g.name,region:site.region,site:site.id,alive:true,bornAt:s.day,hp:100,maxHp:100,energy:100,maxEnergy:100,rank:0,xp:0,skills:{cultivation:1,craft:1,medicine:1,negotiation:1,combat:1,hauling:1,masonry:1,study:1,farming:1},inventory:bag(),traits:{profession:'child',home:site.region,homeSite:site.id,family:[...g.parents],parents:[...g.parents],guardians:[...g.parents],continuityBorn:true,continuityCare:false,shareRations:false,familySupport:false,autoProvision:false,countedPopulation:true,cohort:'child',foodMissed:0,waterMissed:0},knowledge:[],goals:['Crescer e aprender'],faction:null,travel:null};
 for(const k of ['food','water'])if(g.escrow[k]){addResource(s,'consumed',k,g.escrow[k]);g.carePaid+=g.escrow[k];g.escrow[k]=0;for(const aid of h.partners)g.attribution[aid][k]=0;}
 s.actors[key]=a;site.cohorts.child++;site.population++;addCounter(s,'births');
 h.members.push(key);for(const p of parents){p.traits.family=dedup([...(p.traits.family??[]),key]);}
 g.status='born';g.child=key;g.resolvedAt=s.day;
 const present=presentParents(s,g);for(const aid of present)knownOutcome(s,g,aid,'witnessed');
 privateEvent(s,'descendant-born',present,{child:key,parents:g.parents,site:g.site,gestation:g.id});
 memory(s,present,'fact',{kind:'birth',child:key,people:[...g.parents],site:g.site,day:s.day});
}
export function tickSocialContinuity(s){
 const c=continuity(s);if(!c||c.lastTick>=s.day)return; c.lastTick=s.day;refreshFamilyDeaths(s,emit);
 // An NPC who accepted care contributes one surplus ration only when needs
 // exist and retains a reserve. The player can see the resulting balances.
 for(const h of Object.values(c.households))if(careHomeEligible(s,h)&&h.members.some(k=>{const a=alive(s,k);return a?.traits.continuityBorn&&age(s,a)<16;}))for(const k of h.partners){
  const a=alive(s,k);if(!a||!npc(s,a)||a.travel||a.site!==h.site||a.traits.continuityCare!==true)continue;
  for(const r of ['food','water'])if(h.stock[r]<7&&a.inventory[r]>2&&move(a.inventory,h.stock,r,1))h.contributions[k][r]++;
 }
 for(const o of Object.values(c.offers)){
  if(o.status!=='pending'||o.day>=s.day)continue;
  const a=alive(s,o.from),b=alive(s,o.to);
  if(!a||!b||s.day-o.day>30){o.status='expired';o.resolvedAt=s.day;o.resolutionReceipt=privateEvent(s,'social-offer-resolved',[o.from,o.to],{offer:o.id,decision:o.status,from:o.from,to:o.to,type:o.type,site:o.site}).id;continue;}
  if(npc(s,b)&&local(s,a,b)){const choice=npcConsent(s,o);if(choice.accept&&!offerEligible(s,o,a,b)){o.reason='As condições da proposta mudaram.';resolve(s,o,false);}else{o.reason=choice.reason;resolve(s,o,choice.accept);}}
 }
 for(const g of Object.values(c.gestations)){
  if(g.status==='pending'){
   if(scopedFamilyDeath(s)?g.parents.every(k=>!alive(s,k)):g.parents.some(k=>!alive(s,k))){cancelGestation(s,g,scopedFamilyDeath(s)?'no surviving parent':'parent died');continue;}
   if(g.dueDay===s.day)birth(s,g);
  }else{
   // A parent receives news only on physical return to this household; not
   // from a global query of current child or pregnancy status.
   for(const aid of presentParents(s,g))if(!g.knownOutcome[aid]){
    knownOutcome(s,g,aid,'local-inquiry');
    memory(s,[aid],'fact',{kind:'descendant-outcome-witnessed',gestation:g.id,status:g.status,...(g.status==='born'?{child:g.child}:{}),site:g.site,day:s.day});
   }
  }
 }
}
/** Keep individual property in the dead owner's existing inventory: world
 * totals already count that custody. New estate metadata is not another stock.
 * Death in transit is retained as stranded property, never claimable remotely. */
export function settleContinuityEstate(s,a,e){
 const c=continuity(s);if(!c||a.alive||e.settled)return false;
 const current=c.estates[a.id];if(current)return true;
 if(!int(a.traits?.continuityDeathDay,c.activatedAt,s.day))return false;
 const house=knownHousehold(s,a.id);if(house&&!scopedFamilyDeath(s)){house.status='bereaved';house.departed=a.id;house.separatedAt=s.day;}const kin=dedup([...(a.traits.family??[]),...(house?.partners??[])]).filter(k=>k!==a.id&&alive(s,k));
 const descendants=kin.filter(k=>s.actors[k].traits?.parents?.includes(a.id));
 const nominated=c.wills[a.id]?.heir;
 const heirSource=alive(s,nominated)?'will':descendants.length?'lineage':kin.length?'kin':'none',candidates=heirSource==='will'?[nominated]:sorted(heirSource==='lineage'?descendants:kin),heir=candidates[0]??null;
 c.estates[a.id]={id:a.id,owner:a.id,site:a.traits.continuityDeathTravel?null:a.site,transit:a.traits.continuityDeathTravel??null,heir,heirSource,candidates,createdAt:a.traits.continuityDeathDay,status:'held'};
 registerFamilyDeath(s,house,a.id,emit);return true;
}
export function continuityStocks(s){const c=continuity(s);return c?[...Object.values(c.households).map(h=>h.stock),...Object.values(c.gestations).map(g=>g.escrow)]:[];}
export function projectSocialContinuity(s,aid){
 const c=continuity(s),a=s.actors[aid];if(!c||!a)return null;
 const homes=Object.values(c.households).filter(h=>h.members.includes(aid));const visibleMember=k=>!s.actors[k]?.traits.continuityBorn||visibleKin(s,aid).includes(k)||k===aid;
 const households=homes.map(h=>h.site===a.site&&!a.travel?{...projectHouseholdStatus(s,aid,h),members:h.members.filter(visibleMember)}:{id:h.id,partners:h.partners,members:h.members.filter(visibleMember),site:h.site,formedAt:h.formedAt,notice:'Local household stock must be inspected in person.'});
 const gestations=Object.values(c.gestations).filter(g=>g.parents.includes(aid)).map(g=>{
  const ownNotice=g.knownOutcome[aid],plan={id:g.id,household:g.household,parents:g.parents,site:g.site,name:g.name,startedAt:g.startedAt,dueDay:g.dueDay,offer:g.offer};
  if(g.status==='pending'||!ownNotice)return {...plan,status:s.day<g.dueDay?'pending':'awaiting-news',...(g.status==='pending'&&g.site===a.site&&!a.travel?{escrow:g.escrow}:{}),notice:'Estado posterior deve ser conhecido localmente.'};
  return {...plan,status:g.status,...(g.status==='born'?{child:g.child}:{}),resolvedAt:g.resolvedAt,learnedAt:ownNotice.day,source:ownNotice.source};
 });
 const estateShares=Object.values(c.households).filter(h=>h.site===a.site&&!a.travel).flatMap(h=>h.partners.filter(k=>c.estates[k]?.heir===aid&&familyDeathKnown(s,aid,k)&&R.some(r=>h.contributions[k][r]>0)).map(former=>({household:h.id,former,goods:structuredClone(h.contributions[former])})));
 const estates=Object.values(c.estates).filter(e=>e.heir===aid&&e.site===a.site&&!a.travel).map(e=>({...e,stock:structuredClone(s.actors[e.owner].inventory)}));
 return structuredClone({households,...(scopedFamilyDeath(s)?{deathNotices:projectFamilyDeathNotices(s,aid)}:{}),offers:Object.values(c.offers).filter(o=>o.from===aid||o.to===aid),gestations,will:c.wills[aid]??null,estates,estateShares,care:a.traits.continuityCare===true,memory:Object.values(c.memory).filter(m=>m.witnesses.includes(aid)).slice(-30).map(({witnesses,...m})=>({...m,verification:m.form==='fact'?'witnessed':'attributed-unverified'}))});
}
export function validateSocialContinuity(s){
 try{
  const c=continuity(s);if(!c)return true;if(!validateFamilyDeaths(s))return false;
  if(c.version!==1||!int(c.activatedAt,0,s.day)||!int(c.lastTick,c.activatedAt,s.day)||!int(c.sequence)||!['offers','households','gestations','wills','estates','memory','lastConversations','conversationCredit','dailyRelief','reliefMetrics'].every(k=>rec(c[k])))return false;
  if(!int(c.reliefMetrics.institution)||!int(c.reliefMetrics.communal))return false;
  for(const [k,d]of Object.entries(c.dailyRelief))if(!s.locality.sites[k]||!int(d.day,c.activatedAt,s.day)||!int(d.food,0,10)||!int(d.water,0,10))return false;
  const eventIndex=new Map(s.events.filter(e=>e.kind==='social-memory'||e.kind==='social-offer'||e.kind==='social-offer-resolved').map(e=>[e.id,e]));
  const receipt=(n,kind,day,props)=>int(n,1,s.seq)&&(n<=(s.archive?.count??0)||(()=>{const e=eventIndex.get(n);return e?.kind===kind&&e.day===day&&e.public===false&&Object.entries(props).every(([k,v])=>JSON.stringify(e[k])===JSON.stringify(v));})());
  const actors=xs=>Array.isArray(xs)&&xs.every(k=>id(k)&&own(s.actors,k))&&new Set(xs).size===xs.length;
  const active=new Set();
  for(const [key,h]of Object.entries(c.households)){
   const o=c.offers[h.offer];if(key!==h.id||!s.locality.sites[h.site]||!actors(h.partners)||h.partners.length!==2||!actors(h.members)||h.partners.some(k=>!h.members.includes(k))||!validBag(h.stock)||!rec(h.contributions)||!['active','separated','bereaved'].includes(h.status)||o?.type!=='household'||o.status!=='accepted'||o.resolvedAt!==h.formedAt||JSON.stringify(h.partners)!==JSON.stringify([o.from,o.to])||Object.keys(h.contributions).length!==2||h.partners.some(k=>!validBag(h.contributions[k]))||R.some(k=>h.partners.reduce((n,p)=>n+h.contributions[p][k],0)!==h.stock[k]))return false;
   if(h.status==='active'){for(const k of h.partners){if(active.has(k))return false;active.add(k);}}
   else if(!h.partners.includes(h.departed)||!int(h.separatedAt,h.formedAt,s.day)||h.status==='bereaved'&&s.actors[h.departed].alive!==false)return false;
  }
  for(const [key,o]of Object.entries(c.offers))if(key!==o.id||!actors([o.from,o.to])||!s.locality.sites[o.site]||!int(o.day,c.activatedAt,s.day)||!['household','descendant','guardian'].includes(o.type)||!receipt(o.receipt,'social-offer',o.day,{offer:key,from:o.from,to:o.to,type:o.type,audience:[o.from,o.to]})||!['pending','accepted','declined','expired'].includes(o.status)||o.status!=='pending'&&(!int(o.resolvedAt,o.day,s.day)||!receipt(o.resolutionReceipt,'social-offer-resolved',o.resolvedAt,{offer:key,decision:o.status,from:o.from,to:o.to,type:o.type,audience:[o.from,o.to]}))||o.type==='descendant'&&!text(o.name,80)||o.type==='guardian'&&(!s.actors[o.child]?.traits.continuityBorn||!s.actors[o.child].traits.parents.includes(o.from)))return false;
  for(const [key,g]of Object.entries(c.gestations)){
   const h=c.households[g.household],o=c.offers[g.offer];if(key!==g.id||!h||!actors(g.parents)||g.parents.length!==2||g.parents.some(k=>!h.partners.includes(k))||g.site!==h.site||!validBag(g.escrow)||!rec(g.knownOutcome)||Object.entries(g.knownOutcome).some(([aid,o])=>!g.parents.includes(aid)||!int(o.day,g.resolvedAt,s.day)||!['witnessed','local-inquiry','own-action'].includes(o.source))||g.status==='pending'&&Object.keys(g.knownOutcome).length||!rec(g.attribution)||g.parents.some(k=>!validBag(g.attribution[k]))||R.some(k=>g.parents.reduce((n,p)=>n+g.attribution[p][k],0)!==g.escrow[k])||!int(g.startedAt,c.activatedAt,s.day)||g.dueDay!==g.startedAt+270||o?.type!=='descendant'||o.status!=='accepted'||o.resolvedAt!==g.startedAt||JSON.stringify(g.parents)!==JSON.stringify([o.from,o.to])||!['pending','cancelled','born'].includes(g.status)||g.status==='pending'&&(g.dueDay<=s.day||g.escrow.food!==8||g.escrow.water!==8)||g.status!=='pending'&&R.some(k=>g.escrow[k]!==0))return false;
   if(g.status==='born'){const a=s.actors[g.child];if(!a||a.bornAt!==g.dueDay||!a.traits.continuityBorn||JSON.stringify(a.traits.parents)!==JSON.stringify(g.parents)||!h.members.includes(a.id)||a.traits.parents.some(p=>s.actors[p].bornAt+18*365>a.bornAt)||!actors(a.traits.guardians)||a.traits.parents.some(p=>!a.traits.guardians.includes(p))||a.traits.guardians.some(k=>!a.traits.parents.includes(k)&&!Object.values(c.offers).some(o=>o.type==='guardian'&&o.status==='accepted'&&o.to===k&&o.child===a.id)))return false;}
  }
  for(const [key,e]of Object.entries(c.estates))if(key!==e.id||e.owner!==key||s.actors[key]?.alive!==false||!(e.site===null?e.transit&&s.locality.sites[e.transit.fromSite]&&id(e.transit.toSite)&&s.regions[e.transit.to]:s.locality.sites[e.site])||e.heir!==null&&(!s.actors[e.heir]||e.heir===key)||!['will','lineage','kin','none'].includes(e.heirSource)||!actors(e.candidates)||e.heir!==(e.candidates[0]??null)||e.candidates.includes(key)||e.heirSource==='none'&&e.candidates.length!==0||e.heirSource==='will'&&(e.candidates.length!==1||c.wills[key]?.heir!==e.heir)||e.heirSource==='lineage'&&e.candidates.some(k=>!s.actors[k].traits.parents?.includes(key))||e.heirSource==='kin'&&e.candidates.some(k=>!s.actors[key].traits.family?.includes(k)&&!Object.values(c.households).some(h=>h.partners.includes(k)&&h.partners.includes(key)))||!['held','claimed'].includes(e.status)||!int(e.createdAt,c.activatedAt,s.day)||e.status==='claimed'&&(!int(e.claimedAt,e.createdAt,s.day)||R.some(k=>s.actors[key].inventory[k]!==0)))return false;
  for(const [aid,w]of Object.entries(c.wills))if(!s.actors[aid]||!s.actors[w.heir]||aid===w.heir||!int(w.day,c.activatedAt,s.day))return false;
  // Consent receipts are bidirectional: accepted offers without corresponding
  // actual family change, or fake knowledge without its original receipt, fail.
  for(const o of Object.values(c.offers))if(o.status==='accepted'){
   if(o.type==='household'&&!Object.values(c.households).some(h=>h.offer===o.id)||o.type==='descendant'&&!Object.values(c.gestations).some(g=>g.offer===o.id)||o.type==='guardian'&&!s.actors[o.child]?.traits.guardians?.includes(o.to))return false;
  }
  const validClaim=(m,claim,shared=false)=>{
   if(!rec(claim)||!int(claim.day,c.activatedAt,m.day))return false;
   if(['meeting','household-formed','birth','guardianship-established','personal-aid'].includes(claim.kind)){
    if(!actors(claim.people)||claim.people.length!==2||!s.locality.sites[claim.site])return false;
    if(!shared&&claim.kind!=='birth'&&sorted(claim.people).join('|')!==sorted(m.witnesses).join('|'))return false;
    if(!shared&&claim.kind==='birth'){const g=Object.values(c.gestations).find(v=>v.child===claim.child);if(!g||m.witnesses.some(k=>!claim.people.includes(k)||g.knownOutcome[k]?.source!=='witnessed'||g.knownOutcome[k]?.day!==claim.day))return false;}
    if(claim.kind==='personal-aid'){const t=s.society.npcAmbitions?.tasks?.[claim.task];if(!t||t.status!=='completed'||t.domain!=='aid'||t.actor!==claim.people[0]||t.target!==claim.people[1]||t.site!==claim.site||t.endedAt!==claim.day||t.result?.resource!==claim.resource||t.result?.amount!==claim.amount)return false;}
    if(claim.kind==='household-formed'&&(!c.households[claim.household]||c.households[claim.household].formedAt!==claim.day))return false;
    if(claim.kind==='birth'&&(!s.actors[claim.child]?.traits.continuityBorn||s.actors[claim.child].bornAt!==claim.day))return false;
    if(claim.kind==='guardianship-established'&&!s.actors[claim.child]?.traits.guardians?.includes(claim.people[1]))return false;
    return shared||m.form==='fact';
   }
   if(claim.kind==='descendant-outcome-witnessed'){const g=c.gestations[claim.gestation];return !!g&&g.status===claim.status&&g.site===claim.site&&(claim.status!=='born'||claim.child===g.child)&&(shared||m.form==='fact'&&m.witnesses.length===1&&g.knownOutcome[m.witnesses[0]]?.source==='local-inquiry'&&g.knownOutcome[m.witnesses[0]].day===claim.day);}
   if(['conversation-topic','rumor'].includes(claim.kind))return (shared||m.form==='report')&&text(claim.text,300);
   return !shared&&m.form==='report'&&claim.kind==='attributed-memory'&&['fact','report'].includes(claim.originalForm)&&validClaim(m,claim.content,true);
  };
  for(const [key,m]of Object.entries(c.memory)){if(key!==m.id||!int(m.day,c.activatedAt,s.day)||!['fact','report'].includes(m.form)||!actors(m.witnesses)||!m.witnesses.length||!validClaim(m,m.claim)||m.claim.day!==m.day||m.form==='report'&&!m.witnesses.includes(m.speaker)||m.form==='fact'&&m.speaker!==null||!receipt(m.receipt,'social-memory',m.day,{memory:key,form:m.form,claimKind:m.claim.kind,speaker:m.speaker,audience:m.witnesses}))return false;}
  return true;
 }catch{return false;}
}
