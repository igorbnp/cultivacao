import {npcAmbitionBusy} from './integral-npc-ambition-state.mjs';
/** Proportional relief coordination seat, not sovereignty. Existing local
 * residents independently endorse or oppose after material service. */
import {emit} from './integral-world.mjs';
import {isControlledActor} from './integral-controller-slots.mjs';
const rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x), own=(x,k)=>x!=null&&Object.hasOwn(x,k), int=(n,a=0,b=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=a&&n<=b,id=x=>typeof x==='string'&&x.length>0&&x.length<=128;
const schema={
 'regional-request-endorsement':{mandate:id,resident:id},
 'regional-answer-endorsement':{ballot:id,answer:x=>['support','oppose'].includes(x)},
 'regional-withdraw-endorsement':{ballot:id},
 'regional-propose-seat':{region:id,term:n=>int(n,30,90)},
 'regional-answer-seat':{seat:id,answer:x=>['accept','decline'].includes(x)},
 'regional-revoke-seat':{seat:id},
 'regional-budget':{seat:id,site:id,amount:n=>int(n,1,100)},
 'regional-return-budget':{seat:id,site:id,amount:n=>int(n,1,100)},
 'regional-deliver':{seat:id,amount:n=>int(n,1,100)}
};
export const REGIONAL_KINDS=Object.freeze(Object.keys(schema));
export function validRegionalAction(x){return rec(x)&&own(schema,x.kind)&&Object.keys(x).length===Object.keys(schema[x.kind]).length+1&&Object.entries(schema[x.kind]).every(([k,v])=>own(x,k)&&v(x[k]));}
const fail=reason=>({ok:false,reason}),pass=extra=>({ok:true,duration:1,...extra}),done=(type,extra={})=>({ok:true,result:{type,...extra}}),person=(s,k)=>s.actors[k]?.alive&&!s.actors[k].travel?s.actors[k]:null;
const inst=(s,k)=>s.society.institutions[k]?.status==='active'?s.society.institutions[k]:null;
const leader=(s,k)=>Object.values(s.society.institutions).find(t=>t.kind==='sect'&&t.status==='active'&&t.leader===k&&t.members.includes(k))??null;
const known=(s,a,b)=>own(s.society.contacts?.[a],b)&&own(s.society.contacts?.[b],a);
const local=(s,aid,site)=>person(s,aid)?.site===site;
const currentMandate=(s,k)=>{const m=s.civic?.petitions[k];return m?.status==='active'&&m.endsAt>s.day?m:null;};
const councilFor=(s,region)=>inst(s,'government-'+s.regions[region]?.polity);
const adult=(s,a)=>Math.floor((s.day-a.bornAt)/365)>=18;
const liveVote=b=>['offered','support','oppose'].includes(b.status);
const liveSeat=p=>['offered','active'].includes(p.status);
export function initRegional(s){s.regional??={version:1,adoptedAt:s.day,sequence:0,ballots:{},seats:{}};return s.regional;}
function eligibleResident(s,aid,m){const a=person(s,aid);return !!a&&adult(s,a)&&a.id!==m.applicant&&a.id!==m.official&&a.site===m.site&&a.traits.homeSite===m.site&&a.faction!==m.institution&&!inst(s,m.institution)?.members.includes(aid);}
function service(s,m){const rows=s.civic.services.filter(r=>r.actor===m.applicant&&r.institution===m.institution&&r.site===m.site&&r.day>=m.grantedAt&&r.resource==='materials'&&!r.commission);return {ids:rows.map(r=>r.id),units:rows.reduce((n,r)=>n+r.amount,0),days:new Set(rows.map(r=>r.day)).size};}
const threshold=population=>Math.max(10,Math.ceil(population/100));
const allocationCap=population=>Math.max(1,Math.min(100,Math.ceil(population/1000)));
function validBallot(s,b){const m=currentMandate(s,b.mandate);const a=s.actors[b.resident];return m&&m.site===b.site&&m.applicant===b.applicant&&m.institution===b.institution&&!!a?.alive&&adult(s,a)&&a.traits.homeSite===b.site&&a.faction!==b.institution&&!inst(s,b.institution)?.members.includes(a.id);}
function ballotSet(s,aid,region){return Object.values(s.regional.ballots).filter(b=>b.applicant===aid&&b.region===region&&liveVote(b)&&validBallot(s,b));}
function quorum(s,ballots){const supports=ballots.filter(b=>b.status==='support'),opposition=ballots.filter(b=>b.status==='oppose');return !ballots.some(b=>b.status==='offered')&&supports.length>=2&&supports.length>opposition.length&&new Set(supports.map(b=>s.locality.sites[b.site].district)).size>=2;}
function seatCurrent(s,p){const t=inst(s,p.institution),c=inst(s,p.council);return t?.leader===p.applicant&&c?.leader===p.official&&!!s.actors[p.applicant]?.alive&&!!s.actors[p.official]?.alive&&quorum(s,p.ballots.map(k=>s.regional.ballots[k]).filter(b=>b&&liveVote(b)&&validBallot(s,b)));}
function canRatify(s,p){const supports=p.ballots.map(k=>s.regional.ballots[k]).filter(b=>b?.status==='support'&&validBallot(s,b));return seatCurrent(s,p)&&supports.every(b=>currentMandate(s,b.mandate).endsAt-s.day>=30);}
function councilPresent(s,p){const c=inst(s,p.council);return c&&local(s,p.applicant,c.site)&&local(s,p.official,c.site)&&known(s,p.applicant,p.official);}
function secret(s,kind,row,extra={}){emit(s,kind,{region:row.region,site:row.site??inst(s,row.council)?.site,public:false,audience:[row.applicant,row.resident??row.official],...extra});}
function knownBallot(s,aid,b){return b&&(b.applicant===aid||b.resident===aid);}
function knownSeat(s,aid,p){return p&&(p.applicant===aid||p.official===aid);}
function outstanding(p){return Object.values(p.budgets).some(b=>b.delivered+(b.returned??0)<b.amount);}
export function prepareRegional(s,aid,x){const z=s.regional,a=person(s,aid);if(!z||!a||a.energy<5||!validRegionalAction(x))return fail('Exige regras regionais, presença e capacidade.');const t=leader(s,aid),site=s.locality.sites[a.site];
 if(x.kind==='regional-request-endorsement'){
  const m=currentMandate(s,x.mandate);if(!t||!m||m.applicant!==aid||m.institution!==t.id||m.site!==a.site||!eligibleResident(s,x.resident,m)||!known(s,aid,x.resident))return fail('Endosso exige mandato próprio e morador adulto independente, conhecido e presente.');
  const e=service(s,m),population=site.population,required=threshold(population);if(population<1||e.days<2||e.units<required)return fail('Serviço material próprio insuficiente para este eleitorado: '+e.units+'/'+required+' unidades, em duas datas.');
  if(Object.values(z.ballots).some(b=>b.mandate===m.id))return fail('Já há uma manifestação vigente para este mandato.');
  return pass({mandate:m.id,resident:x.resident,institution:t.id,site:site.id,region:site.region,population,required,units:e.units,evidence:e.ids});
 }
 if(x.kind==='regional-answer-endorsement'||x.kind==='regional-withdraw-endorsement'){
  const b=z.ballots[x.ballot];if(!knownBallot(s,aid,b)||b.resident!==aid||!validBallot(s,b)||(x.kind==='regional-withdraw-endorsement'?a.site!==councilFor(s,b.region)?.site:a.site!==b.site))return fail('Manifestação indisponível.');
  if(x.kind==='regional-withdraw-endorsement'){const c=councilFor(s,b.region);if(!c||!local(s,c.leader,c.site)||!known(s,aid,c.leader))return fail('Retirada exige o conselho conhecido e presente.');}
  if(x.kind==='regional-answer-endorsement'&&(b.status!=='offered'||!local(s,b.applicant,b.site)||s.day>b.expiresAt)||x.kind==='regional-withdraw-endorsement'&&b.status!=='support')return fail('Manifestação não está disponível para esta decisão.');return pass({ballot:b.id});
 }
 if(x.kind==='regional-propose-seat'){
  const ballots=t?ballotSet(s,aid,x.region):[];if(!quorum(s,ballots))return fail('São necessários endossos de pelo menos dois distritos distintos e maioria diante da oposição; manifestações pendentes não são votos.');
  const c=councilFor(s,x.region);if(!c||a.site!==c.site||!local(s,c.leader,c.site)||!known(s,aid,c.leader))return fail('Compareça ao conselho competente conhecido.');
  if(Object.values(z.seats).some(p=>p.region===x.region&&liveSeat(p)||p.region===x.region&&p.institution===t.id&&outstanding(p)))return fail('Assento indisponível ou prestação de contas pendente.');
  const supports=ballots.filter(b=>b.status==='support'),remaining=Math.min(...supports.map(b=>currentMandate(s,b.mandate).endsAt-s.day));if(remaining<32)return fail('Mandatos locais precisam durar pelo menos mais 32 dias.');return pass({region:x.region,institution:t.id,council:c.id,official:c.leader,ballots:ballots.map(b=>b.id)});
 }
 const p=z.seats[x.seat];if(!knownSeat(s,aid,p))return fail('Assento indisponível.');
 if(x.kind==='regional-answer-seat'||x.kind==='regional-revoke-seat'){
  const c=inst(s,p.council);if(aid!==p.official||!c||c.leader!==aid||a.site!==c.site)return fail('Assento indisponível.');
  if(x.kind==='regional-answer-seat'&&(p.status!=='offered'||s.day>p.expiresAt||x.answer==='accept'&&(!canRatify(s,p)||!councilPresent(s,p)))||x.kind==='regional-revoke-seat'&&p.status!=='active')return fail('Decisão indisponível.');return pass({seat:p.id});
 }
 if(x.kind==='regional-return-budget'){
  const c=inst(s,p.council),b=p.budgets[x.site];if(p.applicant!==aid||!c||!local(s,aid,c.site)||!local(s,c.leader,c.site)||!b||b.amount-b.delivered-b.returned<x.amount||a.inventory.materials<x.amount||!int(c.treasury.materials,0,Number.MAX_SAFE_INTEGER-x.amount))return fail('Devolução exige saldo pendente, material real e conselho presente.');return pass({seat:p.id,site:x.site});
 }
 if(p.applicant!==aid||!t||t.id!==p.institution||p.status!=='active'||p.endsAt<=s.day||!seatCurrent(s,p))return fail('Assento indisponível.');
 const approved=p.ballots.map(k=>z.ballots[k]).filter(b=>b?.status==='support'&&validBallot(s,b));
 if(x.kind==='regional-budget'){
  const b=approved.find(b=>b.site===x.site),c=inst(s,p.council);if(!b||!councilPresent(s,p)||own(p.budgets,x.site)||x.amount>allocationCap(b.population)||!int(c.treasury.materials,20+x.amount)||!int(a.inventory.materials,0,Number.MAX_SAFE_INTEGER-x.amount))return fail('Alocação exige conselho, sítio representado, reserva e limite proporcional.');return pass({seat:p.id,site:b.site});
 }
 const fund=p.budgets[a.site];if(!approved.some(b=>b.site===a.site)||!fund||fund.amount-fund.delivered-fund.returned<x.amount||a.inventory.materials<x.amount||site.capacity.materials-site.stock.materials<x.amount)return fail('Entrega exige alocação pendente no sítio representado, insumos transportados e espaço.');return pass({seat:p.id,site:a.site});
}
function respondBallot(s,b,answer,reason){b.status=answer;b.answer=answer;b.answeredAt=s.day;b.reason=reason;secret(s,'regional-endorsement-'+answer,b,{ballot:b.id,reason});return done('regional-endorsement-'+answer,{ballot:b.id,reason});}
function respondSeat(s,p,accept,reason){p.status=accept?'active':'declined';p.answeredAt=s.day;p.reason=reason;if(accept){p.grantedAt=s.day;p.ratifiedSupport=p.ballots.filter(k=>s.regional.ballots[k].status==='support'&&validBallot(s,s.regional.ballots[k]));p.ratifiedOpposition=p.ballots.filter(k=>s.regional.ballots[k].status==='oppose'&&validBallot(s,s.regional.ballots[k]));p.endsAt=Math.min(s.day+p.term,...p.ratifiedSupport.map(k=>currentMandate(s,s.regional.ballots[k].mandate).endsAt));}else p.closedAt=s.day;secret(s,accept?'regional-seat-granted':'regional-seat-declined',p,{seat:p.id,reason});return done(accept?'regional-seat-granted':'regional-seat-declined',{seat:p.id,...(accept?{endsAt:p.endsAt}:{reason})});}
export function completeRegional(s,aid,x){const pre=prepareRegional(s,aid,x);if(!pre.ok)return done('regional-interrupted',{reason:pre.reason});const z=s.regional,a=person(s,aid);
 if(x.kind==='regional-request-endorsement'){const key='ballot-'+(++z.sequence),b=z.ballots[key]={id:key,...pre,applicant:aid,offeredAt:s.day,expiresAt:s.day+7,status:'offered'};delete b.ok;delete b.duration;secret(s,'regional-endorsement-requested',b,{ballot:key});return done('regional-endorsement-requested',{ballot:key,site:b.site,required:b.required,population:b.population});}
 if(x.kind==='regional-answer-endorsement')return respondBallot(s,z.ballots[x.ballot],x.answer,'explicit-resident-response');
 if(x.kind==='regional-withdraw-endorsement'){const b=z.ballots[x.ballot];b.status='withdrawn';b.closedAt=s.day;secret(s,'regional-endorsement-withdrawn',b,{ballot:b.id});return done('regional-endorsement-withdrawn',{ballot:b.id});}
 if(x.kind==='regional-propose-seat'){const key='regional-seat-'+(++z.sequence),p=z.seats[key]={id:key,region:pre.region,institution:pre.institution,council:pre.council,official:pre.official,applicant:aid,ballots:pre.ballots,term:x.term,offeredAt:s.day,expiresAt:s.day+7,status:'offered',budgets:{}};secret(s,'regional-seat-proposed',p,{seat:key});return done('regional-seat-proposed',{seat:key,ballots:p.ballots});}
 const p=z.seats[x.seat];if(x.kind==='regional-answer-seat')return respondSeat(s,p,x.answer==='accept','explicit-council-response');if(x.kind==='regional-revoke-seat'){p.status='revoked';p.closedAt=s.day;secret(s,'regional-seat-revoked',p,{seat:p.id});return done('regional-seat-revoked',{seat:p.id});}
 if(x.kind==='regional-budget'){const c=inst(s,p.council);c.treasury.materials-=x.amount;a.inventory.materials+=x.amount;p.budgets[x.site]={site:x.site,amount:x.amount,issuedAt:s.day,delivered:0,returned:0,receipts:[],returns:[]};secret(s,'regional-budget-issued',p,{seat:p.id,site:x.site,amount:x.amount});return done('regional-budget-issued',{seat:p.id,site:x.site,amount:x.amount});}
 if(x.kind==='regional-return-budget'){const c=inst(s,p.council),b=p.budgets[x.site];a.inventory.materials-=x.amount;c.treasury.materials+=x.amount;b.returned+=x.amount;b.returns.push({day:s.day,amount:x.amount});secret(s,'regional-budget-returned',p,{seat:p.id,site:x.site,amount:x.amount});return done('regional-budget-returned',{seat:p.id,site:x.site,amount:x.amount,remaining:b.amount-b.delivered-b.returned});}
 const b=p.budgets[a.site],site=s.locality.sites[a.site];a.inventory.materials-=x.amount;site.stock.materials+=x.amount;b.delivered+=x.amount;b.receipts.push({day:s.day,amount:x.amount});emit(s,'regional-delivery',{region:site.region,site:site.id,resource:'materials',amount:x.amount,public:true});return done('regional-delivery',{seat:p.id,site:site.id,amount:x.amount,remaining:b.amount-b.delivered-b.returned});
}
export function tickRegional(s){const z=s.regional;if(!z)return;for(const b of Object.values(z.ballots)){if(!liveVote(b))continue;if(!validBallot(s,b)){b.status='expired';b.closedAt=s.day;continue;}if(b.status!=='offered')continue;if(s.day>b.expiresAt){b.status='expired';b.closedAt=s.day;continue;}if(s.day>b.offeredAt&&!isControlledActor(s,b.resident)&&!npcAmbitionBusy(s,b.resident)&&local(s,b.applicant,b.site)&&local(s,b.resident,b.site)){const trust=s.society.relations[b.resident+':'+b.applicant]??0;respondBallot(s,b,trust>=1?'support':'oppose',trust>=1?'material-service-and-directed-trust':'resident-opposition');}}
 for(const p of Object.values(z.seats)){if(!liveSeat(p))continue;if(!seatCurrent(s,p)){p.status='revoked';p.closedAt=s.day;secret(s,'regional-seat-revoked',p,{seat:p.id,reason:'lost-quorum-or-office'});continue;}if(p.status==='active'){if(s.day>=p.endsAt){p.status='expired';p.closedAt=s.day;secret(s,'regional-seat-expired',p,{seat:p.id,outstanding:outstanding(p)});}continue;}if(s.day>p.expiresAt){p.status='expired';p.closedAt=s.day;continue;}if(s.day>p.offeredAt&&!isControlledActor(s,p.official)&&!npcAmbitionBusy(s,p.official)&&councilPresent(s,p)){const trust=s.society.relations[p.official+':'+p.applicant]??0;const accept=trust>=20&&canRatify(s,p);respondSeat(s,p,accept,accept?'independent-quorum-and-council-trust':'council-opposition-or-insufficient-term');}}
}
export function projectRegional(s,aid){const z=s.regional,a=s.actors[aid];if(!z||!a?.alive||a.travel)return {ballots:[],seats:[]};const t=leader(s,aid),atCouncil=p=>a.site===inst(s,p.council)?.site;
 const ballots=Object.values(z.ballots).filter(b=>b.applicant===aid&&t?.id===b.institution||b.resident===aid||Object.values(z.seats).some(p=>p.official===aid&&inst(s,p.council)?.leader===aid&&p.ballots.includes(b.id)&&atCouncil(p))).map(b=>{
  if(a.site===b.site||a.site===councilFor(s,b.region)?.site)return structuredClone(b);
  // The original reply was witnessed by both parties. Distant expiry,
  // withdrawal or death is not a newly received report.
  const {closedAt,status,...known}=b;return structuredClone({...known,status:b.answer??'offered',asOf:b.answeredAt??b.offeredAt,notice:'Manifestação conhecida; atualização distante não verificada.'});
 });
 const seats=Object.values(z.seats).filter(p=>p.applicant===aid&&t?.id===p.institution||p.official===aid&&inst(s,p.council)?.leader===aid&&atCouncil(p)).map(p=>{
  if(atCouncil(p))return structuredClone(p);const {status,closedAt,...known}=p;return structuredClone({...known,status:p.grantedAt!==undefined?(s.day>=p.endsAt?'term-ended':'active-as-known'):p.answeredAt!==undefined?'declined-as-known':'offered-as-known',asOf:p.grantedAt??p.answeredAt??p.offeredAt,notice:'Última decisão conhecida; conferência atual exige o conselho.'});
 });return {ballots,seats};
}
export function validateRegional(s){const z=s.regional;if(z===undefined)return true;try{if(z.version!==1||!int(z.adoptedAt,0,s.day)||!int(z.sequence)||!rec(z.ballots)||!rec(z.seats)||!s.civic)return false;const used=new Set(),activeMandates=new Set(),activeRegions=new Set(),key=(k,prefix)=>k.startsWith(prefix)&&String(Number(k.slice(prefix.length)))===k.slice(prefix.length)&&int(Number(k.slice(prefix.length)),1,z.sequence)&&!used.has(Number(k.slice(prefix.length))),saveKey=(k,prefix)=>used.add(Number(k.slice(prefix.length)));const serviceRows=new Map(s.civic.services.map(r=>[r.id,r]));
 for(const [k,b]of Object.entries(z.ballots)){const m=s.civic.petitions[b.mandate],site=s.locality.sites[b.site];if(k!==b.id||!key(k,'ballot-')||!m||m.site!==b.site||m.applicant!==b.applicant||m.institution!==b.institution||!site||site.region!==b.region||!s.actors[b.resident]||b.resident===b.applicant||b.resident===m.official||!int(b.population,1)||b.required!==threshold(b.population)||!int(b.offeredAt,z.adoptedAt,s.day)||b.expiresAt!==b.offeredAt+7||!['offered','support','oppose','withdrawn','expired'].includes(b.status)||!Array.isArray(b.evidence)||new Set(b.evidence).size!==b.evidence.length)return false;saveKey(k,'ballot-');const rows=b.evidence.map(k=>serviceRows.get(k));if(rows.some(r=>!r||r.actor!==b.applicant||r.institution!==b.institution||r.site!==b.site||r.resource!=='materials'||r.commission||!int(r.day,m.grantedAt,b.offeredAt))||new Set(rows.map(r=>r.day)).size<2||rows.reduce((n,r)=>n+r.amount,0)!==b.units||b.units<b.required)return false;
  if(activeMandates.has(b.mandate)||liveVote(b)&&!validBallot(s,b))return false;activeMandates.add(b.mandate);if(b.status==='offered'&&(b.answeredAt!==undefined||b.answer!==undefined||s.day>b.expiresAt))return false;if(b.answer!==undefined&&(!['support','oppose'].includes(b.answer)||!int(b.answeredAt,b.offeredAt,s.day))||b.answer===undefined&&b.answeredAt!==undefined)return false;if(['support','oppose'].includes(b.status)&&b.answer!==b.status||b.status==='withdrawn'&&b.answer!=='support')return false;if(['support','oppose','withdrawn'].includes(b.status)&&!int(b.answeredAt,b.offeredAt,s.day))return false;if(['expired','withdrawn'].includes(b.status)&&!int(b.closedAt,b.offeredAt,s.day))return false;
 }
 for(const [k,p]of Object.entries(z.seats)){if(k!==p.id||!key(k,'regional-seat-')||!s.regions[p.region]||!s.society.institutions[p.institution]||s.society.institutions[p.council]?.polity!==s.regions[p.region].polity||!s.actors[p.applicant]||!s.actors[p.official]||!int(p.term,30,90)||!int(p.offeredAt,z.adoptedAt,s.day)||p.expiresAt!==p.offeredAt+7||!['offered','active','declined','revoked','expired'].includes(p.status)||!Array.isArray(p.ballots)||new Set(p.ballots).size!==p.ballots.length||!rec(p.budgets))return false;saveKey(k,'regional-seat-');const ballots=p.ballots.map(k=>z.ballots[k]);if(ballots.length<2||ballots.some(b=>!b||b.region!==p.region||b.applicant!==p.applicant||b.institution!==p.institution||!int(b.answeredAt,b.offeredAt,p.offeredAt))||new Set(ballots.map(b=>b.site)).size!==ballots.length)return false;const mandatory=Object.values(z.ballots).filter(b=>b.region===p.region&&b.applicant===p.applicant&&b.institution===p.institution&&b.offeredAt<=p.offeredAt&&(b.closedAt===undefined||b.closedAt>p.offeredAt));if(mandatory.some(b=>!p.ballots.includes(b.id)))return false;
  if(liveSeat(p)){if(activeRegions.has(p.region)||!seatCurrent(s,p))return false;activeRegions.add(p.region);}if(p.status==='offered'&&(p.answeredAt!==undefined||p.grantedAt!==undefined||s.day>p.expiresAt||Object.keys(p.budgets).length))return false;if(p.grantedAt!==undefined&&(!int(p.grantedAt,p.offeredAt,s.day)||p.answeredAt!==p.grantedAt||!int(p.endsAt,p.grantedAt+30,p.grantedAt+p.term)))return false;if(p.status==='declined'&&(p.grantedAt!==undefined||!int(p.answeredAt,p.offeredAt,s.day)||p.closedAt!==p.answeredAt))return false;
  if(p.grantedAt!==undefined){const good=p.ratifiedSupport,bad=p.ratifiedOpposition;if(!Array.isArray(good)||!Array.isArray(bad)||new Set([...good,...bad]).size!==good.length+bad.length||good.length<2||good.length<=bad.length||[...good,...bad].some(k=>!p.ballots.includes(k)||!int(z.ballots[k].answeredAt,z.ballots[k].offeredAt,p.grantedAt))||good.some(k=>z.ballots[k].answer!=='support')||bad.some(k=>z.ballots[k].answer!=='oppose')||ballots.some(b=>b.answeredAt<=p.grantedAt&&(b.closedAt===undefined||b.closedAt>p.grantedAt)&&!(b.answer==='support'?good:bad).includes(b.id))||new Set(good.map(k=>s.locality.sites[z.ballots[k].site].district)).size<2||p.endsAt!==Math.min(p.grantedAt+p.term,...good.map(k=>s.civic.petitions[z.ballots[k].mandate].endsAt)))return false;}
  if(p.status==='active'&&(p.grantedAt===undefined||p.endsAt<=s.day))return false;if(!liveSeat(p)&&!int(p.closedAt,p.offeredAt,s.day))return false;
  for(const [site,b]of Object.entries(p.budgets)){const ballot=ballots.find(x=>x.site===site);if(!ballot||!p.ratifiedSupport?.includes(ballot.id)||b.site!==site||!int(b.amount,1,allocationCap(ballot.population))||!int(b.issuedAt,p.grantedAt,Math.min(s.day,p.endsAt-1))||!int(b.delivered,0,b.amount)||!int(b.returned,0,b.amount-b.delivered)||!Array.isArray(b.receipts)||!Array.isArray(b.returns))return false;for(const [rows,total,upper]of [[b.receipts,b.delivered,Math.min(s.day,p.endsAt-1,p.closedAt??Number.MAX_SAFE_INTEGER)],[b.returns,b.returned,s.day]]){let sum=0,day=b.issuedAt;for(const row of rows){if(!int(row.day,day,upper)||!int(row.amount,1,b.amount))return false;day=row.day;sum+=row.amount;}if(sum!==total)return false;}}
 }return used.size===z.sequence;}catch{return false;}}

export function regionalDecisionPeople(s){const z=s.regional;if(!z)return [];const out=new Set();for(const b of Object.values(z.ballots))if(b.status==='offered'&&local(s,b.applicant,b.site)&&local(s,b.resident,b.site)&&!npcAmbitionBusy(s,b.resident))out.add(b.resident);for(const p of Object.values(z.seats))if(p.status==='offered'&&councilPresent(s,p)&&!npcAmbitionBusy(s,p.official))out.add(p.official);return [...out];}
