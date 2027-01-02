/** Optional local crisis sale. Warehouse goods and local market coin are
 * actually exchanged, without direct entitlement or fabricated wages. */
const int=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
export const CLAN_CRISIS_EXCHANGE_DESCRIPTOR=Object.freeze({version:1,topLevel:false,requires:['clans','npcLivelihoodResilience'],marker:w=>w.society?.clanCrisisExchange?{adoptedAt:w.society.clanCrisisExchange.adoptedAt,adoptedRevision:w.society.clanCrisisExchange.adoptedRevision}:null});
export const clanCrisisExchangeEnabled=s=>s.society?.clanCrisisExchange?.version===1;
export function initClanCrisisExchange(s,revision){if(!s.clans||!s.society?.npcLivelihoodResilience)throw Error('Clan crisis exchange requires clans and NPC resilience.');return s.society.clanCrisisExchange??={version:1,adoptedAt:s.day,adoptedRevision:revision};}
/** Retained local receipts are bounded evidence, not reconstructed totals
 * from archived evicted events and not authentication of a rewritten save. */
export function validateClanCrisisExchange(s,revision){
 const x=s.society?.clanCrisisExchange;
 if(x!==undefined&&(!x||Object.keys(x).length!==3||x.version!==1||!s.clans||!s.society?.npcLivelihoodResilience||!int(x.adoptedAt,Math.max(s.clans.adoptedAt,s.society.npcLivelihoodResilience.adoptedAt),s.day)||!int(x.adoptedRevision,s.society.npcLivelihoodResilience.adoptedRevision,revision)))return false;
 if(!x&&s.archive?.kinds?.['clan-crisis-exchange'])return false;
 const seen=new Set();
 for(const e of s.events){if(e.kind!=='clan-crisis-exchange')continue;
  const b=s.clans?.branches[e.branch],site=s.locality.sites[e.site],key=e.branch+'|'+e.day+'|'+e.resource;
  if(!x||!b||!site||b.site!==e.site||b.region!==e.region||e.public!==true||Object.keys(e).length!==12||!int(e.id,1,s.seq)||!int(e.day,x.adoptedAt,s.day)||!['food','water'].includes(e.resource)||!int(e.observedNeed,1)||!int(e.amount,1,1000)||e.amount>e.observedNeed*3||!int(e.coin,1)||e.coin!==e.amount*site.trade.sell[e.resource]||!s.actors[e.officer]||!b.officerHistory?.some((h,i)=>h.actor===e.officer&&h.appointedAt<=e.day&&(b.officerHistory[i+1]?.appointedAt??Infinity)>=e.day)||seen.has(key))return false;
  seen.add(key);
 }
 return true;
}
export function localCrisisNeeds(s){const out=new Map();if(!clanCrisisExchangeEnabled(s))return out;
 for(const a of Object.values(s.actors)){if(!a.alive||a.travel||!a.site)continue;const t=a.traits??{};if(!t.foodMissed&&!t.waterMissed)continue;const row=out.get(a.site)??{food:0,water:0};row.food+=Number(t.foodMissed>0);row.water+=Number(t.waterMissed>0);out.set(a.site,row);}
 return out;
}
/** Called only inside an actual authorized paid officer work day. Preserve
 * ninety further days' paired essential stock plus today's remaining needs.
 * Retain at least half current market cash for independent wages/purchases.
 * Named observed distress bounds this modest market lot, not census claims. */
export function exchangeClanCrisis(s,b,a,needs,emit){
 if(!clanCrisisExchangeEnabled(s)||!needs)return;
 const site=s.locality.sites[b.site],p=site?.trade?.sell,reserve=b.essentialCount*91;
 if(!site||!int(reserve,1))return;
 let budget=Math.min(Math.floor(site.stock.coin/2),Number.MAX_SAFE_INTEGER-b.stock.coin);
 for(const k of ['water','food'].sort((u,v)=>needs[v]-needs[u])){
  if(!int(p?.[k],1)||!int(needs[k],1))continue;
  const target=Math.min(1000,needs[k]*(b.policy==='austerity'?1:3)),amount=Math.min(Math.max(0,target-site.stock[k]),Math.max(0,b.stock[k]-reserve),Math.max(0,site.capacity[k]-site.stock[k]),Math.floor(budget/p[k]));
  if(!int(amount,1))continue;const coin=amount*p[k];if(!int(coin,1,budget))continue;
  b.stock[k]-=amount;site.stock[k]+=amount;site.stock.coin-=coin;b.stock.coin+=coin;budget-=coin;
  emit(s,'clan-crisis-exchange',{region:b.region,site:b.site,branch:b.id,officer:a.id,resource:k,amount,coin,observedNeed:needs[k],public:true});
 }
}
