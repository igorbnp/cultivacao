import {canAddResource,addResource} from './integral-wide-ledger.mjs';
/** Optional emergency work, not a direct benefit. Only the existing local
 * collector offer may settle its water wage out of the same completed output. */
const int=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
export const NPC_CRISIS_COLLECTOR_DESCRIPTOR=Object.freeze({version:1,topLevel:false,requires:['clanCrisisExchange'],marker:w=>w.society?.npcCrisisCollector?{adoptedAt:w.society.npcCrisisCollector.adoptedAt,adoptedRevision:w.society.npcCrisisCollector.adoptedRevision}:null});
export const npcCrisisCollectorEnabled=s=>s.society?.npcCrisisCollector?.version===1;
export function initNPCCrisisCollector(s,revision){if(!s.society?.clanCrisisExchange)throw Error('NPC crisis collector requires clan crisis exchange.');return s.society.npcCrisisCollector??={version:1,adoptedAt:s.day,adoptedRevision:revision};}
export function validateNPCCrisisCollector(s,revision){const x=s.society?.npcCrisisCollector,p=s.society?.clanCrisisExchange;return x===undefined||!!x&&Object.keys(x).length===3&&x.version===1&&!!p&&int(x.adoptedAt,p.adoptedAt,s.day)&&int(x.adoptedRevision,p.adoptedRevision,revision);}
export const NPC_CRISIS_EMPLOYMENT_DESCRIPTOR=Object.freeze({version:1,topLevel:false,requires:['npcCrisisCollector'],marker:w=>w.society?.npcCrisisEmployment?{adoptedAt:w.society.npcCrisisEmployment.adoptedAt,adoptedRevision:w.society.npcCrisisEmployment.adoptedRevision}:null});
export const npcCrisisEmploymentEnabled=s=>s.society?.npcCrisisEmployment?.version===1;
export function initNPCCrisisEmployment(s,revision){if(!s.society?.npcCrisisCollector)throw Error('NPC crisis employment requires crisis collector.');return s.society.npcCrisisEmployment??={version:1,adoptedAt:s.day,adoptedRevision:revision};}
export function validateNPCCrisisEmployment(s,revision){const x=s.society?.npcCrisisEmployment,p=s.society?.npcCrisisCollector;return x===undefined||!!x&&Object.keys(x).length===3&&x.version===1&&!!p&&int(x.adoptedAt,p.adoptedAt,s.day)&&int(x.adoptedRevision,p.adoptedRevision,revision);}
export function emergencyCollector(s,a,site){
 const flexible=npcCrisisEmploymentEnabled(s),oldRole=['farmer','collector'].includes(a.traits.profession);
 if(!npcCrisisCollectorEnabled(s)||(!oldRole&&!flexible)||a.traits.crisisCollectorConsent===false||flexible&&a.traits.crisisEmploymentConsent===false||a.traits.hostile===true||!a.alive||a.travel||a.site!==site.id||site.welcome?.[a.id]===false||site.access?.water?.kind!=='communal'||a.energy<1||!a.traits.waterMissed&&a.inventory.water>0||site.stock.water>=2)return null;
 const r=s.regions[site.region],j=site.jobs.find(j=>j.profession==='collector'&&j.outputResource==='water'&&!j.input&&j.coinWage===0);if(!j||!int(j.baseOutput,2)||!int(r?.ecology?.waterPermille,1)||r.shock?.untilDay>=s.day&&r.shock.waterPermille===0)return null;
 // Expanded choice is available to any qualified adult, not merely a
 // particular label. The worker intentionally accepts less when no food
 // wage is available, only after personally meeting today's food need.
 if(flexible&&(s.day-a.bornAt<18*365||!int(a.skills?.[j.skill],1,100)))return null;
 const food=site.stock.food>=1?1:0;if(!food&&(!flexible||a.traits.foodMissed!==0||a.traits.crisisWaterOnlyConsent===false))return null;
 // No output beyond the ordinary job or the real receiving capacity. The
 // wage (one unit) is part of that output, not an additional creation.
 const output=Math.min(j.baseOutput,site.capacity.water-site.stock.water+1);
 if(!int(output,2)||food&&!int(a.inventory.food,0,Number.MAX_SAFE_INTEGER-1)||!int(a.inventory.water,0,Number.MAX_SAFE_INTEGER-1)||!canAddResource(s,'created','water',output))return null;
 return {output,food,water:1,coin:0,...(flexible?{flexible:true}:{})};
}
export function settleEmergencyCollector(s,a,site,q){if(q.food){site.stock.food-=q.food;a.inventory.food+=q.food;}a.inventory.water++;site.stock.water+=q.output-1;addResource(s,'created','water',q.output);a.energy--;a.traits.workDays=(a.traits.workDays??0)+1;a.traits.lastChoice={day:s.day,kind:'work-for-subsistence',profession:'collector',coin:0,food:q.food,water:1,output:q.output,waterPaidFromOutput:true,...(q.flexible?{crisisEmployment:true,...(q.food===0?{waterOnlyWage:true}:{})}:{})};s.society.metrics.npcWorkDays++;}
