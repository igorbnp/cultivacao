/** Explicit, conservative subsistence response for unpaid NPC roles.
 * No benefit is a duty wage or a free market purchase. */
const int=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
export const NPC_LIVELIHOOD_RESILIENCE_DESCRIPTOR=Object.freeze({version:1,topLevel:false,requires:['npcRecovery'],marker:w=>w.society?.npcLivelihoodResilience?{adoptedAt:w.society.npcLivelihoodResilience.adoptedAt,adoptedRevision:w.society.npcLivelihoodResilience.adoptedRevision}:null});
export const npcLivelihoodResilienceEnabled=s=>s.society?.npcLivelihoodResilience?.version===1;
export function initNPCLivelihoodResilience(s,revision){if(!s.society?.npcRecovery)throw Error('NPC livelihood resilience requires recovery.');return s.society.npcLivelihoodResilience??={version:1,adoptedAt:s.day,adoptedRevision:revision,partialRations:{food:0,water:0}};}
export function transferPartialRation(s,b,a){if(!npcLivelihoodResilienceEnabled(s))return;const m=s.society.npcLivelihoodResilience.partialRations;
 for(const k of ['food','water'])if(a.inventory[k]===0&&b.stock[k]>0){if(!int(m[k],0,Number.MAX_SAFE_INTEGER-1))throw RangeError('Partial ration counter overflow');b.stock[k]--;a.inventory[k]++;m[k]++;}
}
export function needsAlternateLivelihood(s,a){return npcLivelihoodResilienceEnabled(s)&&['teacher','mentor'].includes(a.traits.profession)&&a.energy>=1&&(a.traits.foodMissed>0||a.traits.waterMissed>0||a.inventory.coin<10&&(a.inventory.food<2||a.inventory.water<2));}
export function validateNPCLivelihoodResilience(s,revision){const x=s.society?.npcLivelihoodResilience;if(x===undefined)return true;return !!x&&Object.keys(x).length===4&&x.version===1&&s.society?.npcRecovery&&int(x.adoptedAt,s.society.npcRecovery.adoptedAt,s.day)&&int(x.adoptedRevision,s.society.npcRecovery.adoptedRevision,revision)&&x.partialRations&&Object.keys(x.partialRations).length===2&&int(x.partialRations.food)&&int(x.partialRations.water);}

/** Maximize complete ration pairs up to the existing ninety-day target,
 * using the minimum affordable purchase for each target. An inaccessible
 * complementary good cannot justify speculative surplus: retain budget. */
export function balancedSubsistenceQuote(b,site,target,reserve,coin){
 const p=site.trade.buy;if(!int(target,1)||!int(reserve)||!int(coin,1)||!int(p.food,1)||!int(p.water,1))return null;
 const original=Math.min(b.stock.food,b.stock.water);if(original>=target)return null;
 let lo=original,hi=target;
 for(const k of ['food','water']){const available=Math.max(0,site.stock[k]-reserve),room=Math.max(0,target-b.stock[k]);hi=Math.min(hi,Math.min(b.stock[k],target)+Math.min(available,room,Number.MAX_SAFE_INTEGER-b.stock[k]));}
 const need=n=>({food:Math.max(0,n-b.stock.food),water:Math.max(0,n-b.stock.water)});
 while(lo<hi){const n=lo+Math.ceil((hi-lo)/2),q=need(n);if(q.food<=Math.floor(coin/p.food)&&q.water<=Math.floor((coin-q.food*p.food)/p.water))lo=n;else hi=n-1;}
 return lo>original?need(lo):null;
}
