/** Own observed diplomatic transit objective for established clan leaders. Only the actor-scoped observation,
 * own canonical history and authoritative preview are accepted. A remembered
 * survey is not a live route, not a permit and not remote knowledge. */
import {missionTravelAllowed} from './strong-clan-rival.mjs';
const arr=x=>Array.isArray(x)?x:[],num=x=>Number.isSafeInteger(x)&&x>=0?x:0;
const ownPolity=id=>typeof id==='string'?id.replace(/-r\d+$/,''):null;
const targetOf=r=>r?.toSite??r?.to;
const stable=(a,b)=>String(a).localeCompare(String(b),undefined,{numeric:true});
export async function chooseOriginJourney(view,{preview,memory=null,history,maxPreviews=12,allows=()=>false,expeditionRations}={}){
 if(typeof preview!=='function'||typeof expeditionRations!=='function')throw Error('Scoped preview and provisioning policy required.');
 const p=view.world?.actor,site=view.world?.site?.id,day=view.day;
 const fallback=()=>null;
 if(!p?.alive||p.travel||!view.needsDecision||!site||!view.geopolitics||view.clans?.identity?.leader!==p.id)return fallback();
 // Only immutable, completed, own survey outcomes; no assumed gate IDs.
 const outcomes=history?.actor===p.id&&history.revision===view.revision&&history.day===day?arr(history.outcomes).filter(o=>o.actor===p.id&&o.ok&&o.endDay<=day):[];
 const survey=outcomes.filter(o=>o.kind==='survey-gate'&&o.result?.type==='gate-surveyed').sort((a,b)=>b.endDay-a.endDay)[0];
 if(!survey||!arr(view.progression?.surveys).some(s=>s.actor===p.id&&s.gate===survey.result.gate&&s.endpoint===survey.result.endpoint))return fallback();
 const g=survey.result,origin=g.endpoint,polity=ownPolity(origin),goalGate=g.gate,gateDays=num(g.days),branches=arr(view.clans?.branches),geo=view.geopolitics??{};
 if(!polity||!gateDays||!goalGate)return fallback();
 // Once physically abroad, hand back to the independent host-entry and
 // diplomacy policy; never route by a hidden host world or assume admission.
 if(ownPolity(p.region)!==polity)return fallback();
 if(arr(geo.incidents).some(i=>i.visitor===p.id&&i.observedAt>=survey.endDay))return fallback();
 const scoped=branches.filter(b=>ownPolity(b.region)===polity&&typeof b.site==='string'),branchBySite=new Map(scoped.map((b,i)=>[b.site,{b,i}]));
 const frontierKnown=arr(view.logistics?.gates).some(x=>x.id===goalGate)&&p.region===origin?site:scoped.find(b=>b.region===origin)?.site;
 if(!frontierKnown)return fallback();
 // A survey is exploration, not automatically an expedition. Start only at
 // an observed awakened, qualified, unvisited gate. Resume only from actual
 // own travel toward a known charter branch after that survey, or a real
 // own credential. A dependent household retains the normal policy.
 const liveGate=arr(view.logistics?.gates).find(x=>x.id===goalGate&&x.qualified&&x.awakened);
 const oldTrips=outcomes.filter(o=>o.kind==='travel'&&o.endDay>=survey.endDay&&o.result?.type==='arrived');
 const priorCredential=arr(geo.credentials).some(c=>c.applicant===p.id&&c.clan===p.faction&&c.gate===goalGate&&c.origin===origin&&['accepted','offered'].includes(c.status));
 const onJourney=p.region!==origin&&oldTrips.length>0&&branchBySite.has(oldTrips[0].result.site)&&day-survey.endDay<=730;
 if(!priorCredential&&!onJourney&&(!liveGate||oldTrips.some(o=>o.result.site===liveGate.to)||Object.hasOwn(memory?.sites??{},liveGate.to)))return fallback();
 if(arr(view.socialContinuity?.gestations).some(t=>['pending','awaiting-news'].includes(t.status)||t.status==='born'&&day-num(t.resolvedAt)<16*365)&&!onJourney&&!priorCredential)return fallback();

 // A predecessor's path is not inherited. Reconstruct this person's actually
 // completed trips since their survey; loop-erasure keeps a physical return
 // path and survives process restart without requiring private graph state.
 const path=[frontierKnown],visited=new Set(path);
 for(const o of outcomes.filter(o=>o.kind==='travel'&&o.endDay>=survey.endDay&&o.result?.type==='arrived'&&typeof o.result.site==='string').sort((a,b)=>a.endDay-b.endDay)){
   const dest=o.result.site;visited.add(dest);const pos=path.indexOf(dest);if(pos>=0)path.splice(pos+1);else path.push(dest);
 }
 if(path.at(-1)!==site){visited.add(site);path.push(site);}
 const credentials=arr(geo.credentials).filter(c=>c.applicant===p.id&&c.gate===goalGate&&c.clan===p.faction&&c.origin===origin);
 const accepted=credentials.find(c=>c.status==='accepted'&&c.validUntil>=day),offered=credentials.find(c=>c.status==='offered'&&c.expiresAt>=day);
 if(!accepted&&!offered&&credentials.some(c=>c.status==='declined'&&Number.isSafeInteger(c.answeredAt)&&day-c.answeredAt<30))return fallback();
 const localGovernment=arr(view.society?.institutions).find(t=>t.kind==='polity'&&t.site===site&&t.status==='active'&&arr(view.world.actors).some(a=>a.id===t.leader&&a.profession==='governor'));
 const knownGovContacts=outcomes.filter(o=>o.kind==='talk'&&o.result?.profession==='governor').map(o=>view.society?.contacts?.[o.result.target]).filter(c=>c?.site&&ownPolity(c.region)===polity);
 const knownGovernmentSite=localGovernment?.site??knownGovContacts.at(-1)?.site??null;
 const mem=memory;
 // memory is only convenience; all verified facts come from current view or
 // completed own history above. Do not preserve guessed route/global state.

 const attempts=[];async function tryOne(x,goal,reason){if(attempts.length>=maxPreviews||!allows(view,x))return null;const pre=await preview(x);attempts.push({kind:x.kind,ok:!!pre?.ok,reason:pre?.reason??null});return pre?.ok&&num(pre.duration)>0&&allows(view,x,pre)&&(x.kind==='basket'||num(p.inventory.food)>=pre.duration&&num(p.inventory.water)>=pre.duration)?{status:'action',action:x,goal,reason,preview:{duration:pre.duration},memory:mem,attempts}:null;}
 const ration=Math.min(num(p.inventory.food),num(p.inventory.water)),cash=num(p.inventory.coin);
 async function procure(target,reserve=35){const m=view.society?.opportunities?.market;if(!m)return null;
  // The basket is resolved before the day's needs, but occupies one day.
  // Buy that day's rations as well as the deficit; never choose a basket
  // whose net minimum stock cannot advance toward the physical objective.
  target+=1;
  const pf=num(m.prices?.food),pw=num(m.prices?.water);if(!pf||!pw)return null;
  let food=Math.min(1000,num(m.available?.food),Math.max(0,target-num(p.inventory.food))),water=Math.min(1000,num(m.available?.water),Math.max(0,target-num(p.inventory.water))),budget=Math.max(0,cash-reserve);
  if(food*pf+water*pw>budget){food=0;water=0;while(budget>=Math.min(pf,pw)){const f=num(p.inventory.food)+food,w=num(p.inventory.water)+water;let moved=false;for(const k of f<=w?['food','water']:['water','food']){if(k==='food'&&f<target&&food<Math.min(1000,num(m.available?.food))&&budget>=pf){food++;budget-=pf;moved=true;break;}if(k==='water'&&w<target&&water<Math.min(1000,num(m.available?.water))&&budget>=pw){water++;budget-=pw;moved=true;break;}}if(!moved)break;}}
  if(!food&&!water||Math.min(num(p.inventory.food)+food,num(p.inventory.water)+water)<=ration)return null;
  if(Math.min(num(p.inventory.food)+food,num(p.inventory.water)+water)-1<=ration)return null;
  const d=await tryOne({kind:'basket',food,water},'provisões de missão de origem','Comprar provisões físicas para o percurso observado e a refeição consumida no dia da compra, mantendo reserva para a autoridade.');
  return d?.preview?.duration===1?d:null;
 }
 // Emergency health and local subsistence remain prior obligations; defer to
 // the existing independent survival policy rather than force unsafe travel.
 if(ration<8||p.hp<p.maxHp*.6||p.energy<p.maxEnergy*.35)return fallback();
 const atHQ=view.clans.headquarters===site,home=scoped.find(b=>b.site===site&&b.local);
 if(atHQ&&home?.officer===p.id){
  const family=new Set(p.traits?.family??[]);for(const h of arr(view.socialContinuity?.households))if(arr(h.partners).includes(p.id))for(const k of h.partners)family.add(k);
  const candidates=arr(view.world.actors).filter(m=>m.id!==p.id&&m.faction===p.faction&&num(m.rank)>=2&&(m.relation??0)>=1&&Object.hasOwn(view.society?.contacts??{},m.id)&&!family.has(m.id)).sort((a,b)=>(b.relation??0)-(a.relation??0)||num(b.rank)-num(a.rank)||stable(a.id,b.id));
  for(const m of candidates){const d=await tryOne({kind:'clan-appoint-officer',branch:home.id,officer:m.id},'delegação real antes da jornada','Deixar responsável local conhecido e consentido antes de se ausentar; não transferir o título de patriarca.');if(d)return d;}
  return fallback();
 }
 if(!accepted&&localGovernment){
  if(offered){const d=await tryOne({kind:'live',days:1},'aguardar assinatura de origem','A decisão é da autoridade competente presente; não presumir aceitação.');if(d)return d;}
  const official=localGovernment.leader,known=Object.hasOwn(view.society?.contacts??{},official);
  if(!known){const d=await tryOne({kind:'talk',target:official,topic:'Apresentar levantamento real do portal e solicitar orientação para credencial diplomática de origem.'},'comparecer ao conselho de origem','Conhecer a autoridade competente realmente presente.');if(d)return d;}
  const branch=scoped.find(b=>b.site===site&&b.local&&b.licenseStatus==='active'&&(b.report?.metrics?.administrationPaid??0)>0);
  if(branch&&cash>=10){const d=await tryOne({kind:'geo-request-credential',gate:goalGate,branch:branch.id,purpose:'audience'},'credencial diplomática de origem','Usar levantamento próprio do portal, pavilhão licenciado e autoridade física; não reabrir o portal nem presumir visto anfitrião.');if(d)return d;}
  if(known&&!arr(outcomes).some(o=>o.kind==='talk'&&o.result?.target===official&&o.endDay>=survey.endDay)){const d=await tryOne({kind:'talk',target:official,topic:'Apresentar pavilhões e relatório administrativo para identificação de origem.'},'orientação da autoridade','Confirmar contato recíproco e requisitos na presença do conselho.');if(d)return d;}
  return fallback(); // independent refusal, unavailable office, etc. no forced signature
 }
 const roads=arr(view.world.routes).filter(r=>['road','district-road','local-road'].includes(r.kind)&&targetOf(r)&&ownPolity(r.region)===polity);
 async function traverse(r,returning=false){if(!missionTravelAllowed(view,{kind:'travel',to:targetOf(r)},{duration:r.days}))return null;const need=Math.max(35,num(r.days)+30);if(ration<need){const d=await procure(need);if(d)return d;if(ration<num(r.days)+3)return null;}return tryOne({kind:'travel',to:targetOf(r)},returning?'retorno físico ao portal':'jornada ao conselho de origem',returning?'Percorrer ligação real presentemente observada na direção do portal, sem salto de região.':'Visitar pavilhão conhecido por estrada local efetivamente visível; procurar a autoridade sem mapa oculto.');}
 if(accepted){
  if(p.region===origin){const gate=arr(view.logistics?.gates).find(z=>z.id===goalGate);if(gate){if(!missionTravelAllowed(view,{kind:'travel',to:gate.to},{duration:gate.nominalDays}))return fallback();const need=expeditionRations(gate,day);if(!Number.isSafeInteger(need)||need>10000)return fallback();if(ration<need){const d=await procure(need,Math.max(35,2*num(gate.fee?.coin)));if(d)return d;}
   if(gate.open&&gate.qualified&&ration>=need&&p.hp>=p.maxHp*.9&&p.energy>=60&&['coin','materials','essence'].every(k=>num(p.inventory[k])>=2*num(gate.fee?.[k]))){const d=await tryOne({kind:'travel',to:gate.to},'travessia diplomática real','Credencial própria vigente, passagem física aberta e provisões reais; a autoridade estrangeira ainda poderá inspecionar ou recusar.');if(d)return d;}
   // Preserve the next observed seasonal window. Short waits remain
   // interruptible; rest only if needed, never create a ceremonial click loop.
   const next=num(gate.calendar?.nextOpenDay);if(next>day){const days=Math.max(1,Math.min(30,next-day,ration));const d=await tryOne({kind:p.energy<p.maxEnergy*.9?'rest':'live',days},'aguardar janela do portal','A abertura sazonal é observada localmente; não atravessar antes da janela.');if(d)return d;}
   return fallback();}
  }
  // A shorter currently observed road may be better than the known
  // reverse route. Prefer a branch-catalogue direction toward the known
  // frontier, strictly monotonic so it cannot cycle. This is a local
  // heuristic, not world-map pathfinding or a guaranteed arrival date.
  const here=branchBySite.get(site)?.i,front=branchBySite.get(frontierKnown)?.i;
  if(Number.isInteger(here)&&Number.isInteger(front)&&here!==front){const toward=roads.filter(r=>{const i=branchBySite.get(targetOf(r))?.i;return Number.isInteger(i)&&Math.abs(front-i)<Math.abs(front-here);}).sort((a,b)=>num(a.days)-num(b.days)||Math.abs(front-branchBySite.get(targetOf(a)).i)-Math.abs(front-branchBySite.get(targetOf(b)).i));for(const r of toward){const d=await traverse(r,true);if(d)return d;}}
  const previous=path.length>1?path.at(-2):null,exact=roads.find(r=>targetOf(r)===previous);if(exact){const d=await traverse(exact,true);if(d)return d;}
  const frontierRoad=roads.find(r=>targetOf(r)===frontierKnown);if(frontierRoad){const d=await traverse(frontierRoad,true);if(d)return d;}
 }else{
  // No government is pre-assumed. If the actor has not met one, explore
  // their own known charter branches by their observed catalogue order. A
  // branch ID is only a visit candidate; no inferred government/edge.
  const knownRoad=knownGovernmentSite&&roads.find(r=>targetOf(r)===knownGovernmentSite);if(knownRoad){const d=await traverse(knownRoad);if(d)return d;}
 }
 const here=branchBySite.get(site)?.i;
 const candidates=roads.filter(r=>!visited.has(targetOf(r))&&branchBySite.has(targetOf(r))).sort((a,b)=>{
  const ia=branchBySite.get(targetOf(a)).i,ib=branchBySite.get(targetOf(b)).i,ma=Number.isInteger(here)&&ia<here?0:1,mb=Number.isInteger(here)&&ib<here?0:1;
  return ma-mb||num(a.days)-num(b.days)||ia-ib||stable(a.id,b.id);
 });
 for(const r of candidates){const d=await traverse(r,!!accepted);if(d)return d;}
 const previous=path.length>1?path.at(-2):null,back=roads.find(r=>targetOf(r)===previous);if(back){const d=await traverse(back,!!accepted);if(d)return d;}
 // No valid observed road: do not fabricate a route or use the guarded gate.
 return fallback();
}
