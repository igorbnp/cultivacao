/** Optional rest hysteresis and a small protected personal-time calendar.
 * No supplies are created: ordinary recovery occurs only after actual daily
 * needs; institutional recovery uses real branch rations and awaits metabolism. */
const LOW=30,TARGET=45;
const int=(n,lo=0,hi=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi;
export const NPC_RECOVERY_DESCRIPTOR=Object.freeze({version:1,topLevel:false,requires:['npcAmbitions'],marker:w=>w.society?.npcRecovery?{adoptedAt:w.society.npcRecovery.adoptedAt,adoptedRevision:w.society.npcRecovery.adoptedRevision}:null});
export const npcRecoveryEnabled=s=>s.society?.npcRecovery?.version===1;
export function initNPCRecovery(s,revision){if(!s.society?.npcAmbitions)throw Error('NPC recovery requires adopted ambitions.');return s.society.npcRecovery??={version:1,adoptedAt:s.day,adoptedRevision:revision};}
export function clearRecoveryIfRested(s,a){if(npcRecoveryEnabled(s)&&a.traits.npcRecovering===true&&a.energy>=Math.min(TARGET,a.maxEnergy))delete a.traits.npcRecovering;}
export function inRecovery(s,a){return !!(npcRecoveryEnabled(s)&&a&&(a.energy<LOW||a.traits.npcRecovering===true&&a.energy<TARGET));}
/** Only call after actual daily needs, including family sharing. Existing
 * rest gain +2; receiving a ration is not proof of consuming it. */
export function recoverEnergy(s,a){
 if(!npcRecoveryEnabled(s)||!a?.alive||a.traits.npcRecoveryDay===s.day||a.traits.foodMissed!==0||a.traits.waterMissed!==0)return false;
 if(inRecovery(s,a))a.traits.npcRecovering=true;
 a.energy=Math.min(a.maxEnergy,a.energy+2);
 if(a.energy>=Math.min(TARGET,a.maxEnergy))delete a.traits.npcRecovering;
 a.traits.npcRecoveryDay=s.day;return true;
}
function phase(s,a){let h=s.seed;for(const c of a.id)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;return h%7;}
export function protectedPersonalDay(s,a,day=s.day){if(!npcRecoveryEnabled(s)||!a)return false;const start=phase(s,a),slot=((day-start)%7+7)%7;return slot===0||slot===1;}
export function protectedFutureSpan(s,a,day=s.day){if(!npcRecoveryEnabled(s)||!a||a.traits.clanDutyDay!==day)return 0;let n=0;while(n<2&&protectedPersonalDay(s,a,day+n+1))n++;return n;}
/** A current paid duty marker identifies a real obligation. Old outstanding
 * tasks have priority, but new personal tasks fit the actor's future window;
 * the same check also applies to an essential participant target. */
export function protectedTaskFits(s,a,c){if(!npcRecoveryEnabled(s)||a?.traits.clanDutyDay!==s.day)return true;return !!c&&c.domain!=='journey'&&int(c.pre?.duration,1,protectedFutureSpan(s,a));}
export function protectedCertificate(s,a,c){if(!npcRecoveryEnabled(s))return [];return [a.id,c.target].filter((k,i,all)=>k&&all.indexOf(k)===i&&s.actors[k]?.traits.clanDutyDay===s.day).map(actor=>({actor,fromDay:s.day+1,throughDay:s.day+c.pre.duration}));}
export function validProtectedCertificate(s,t){const c=t.protectedWindow;if(c===undefined)return true;if(!npcRecoveryEnabled(s)||t.startDay<s.society.npcRecovery.adoptedAt||t.domain==='journey'||!Array.isArray(c)||c.length<1||c.length>2||new Set(c.map(p=>p?.actor)).size!==c.length)return false;return c.every(p=>p&&Object.keys(p).length===3&&[t.actor,t.target].includes(p.actor)&&s.actors[p.actor]&&p.fromDay===t.startDay+1&&p.throughDay===t.startDay+t.duration&&int(t.duration,1,2)&&Array.from({length:t.duration},(_,i)=>p.fromDay+i).every(d=>protectedPersonalDay(s,s.actors[p.actor],d)));}
export function validateNPCRecovery(s,revision){const v=s.society?.npcRecovery;if(v!==undefined&&(!v||Object.keys(v).length!==3||v.version!==1||!s.society?.npcAmbitions||!int(v.adoptedAt,s.society.npcAmbitions.adoptedAt,s.day)||!int(v.adoptedRevision,0,revision)))return false;
 for(const a of Object.values(s.actors)){const t=a.traits;if(t.npcRecovering!==undefined&&(v===undefined||t.npcRecovering!==true)||t.npcRecoveryDay!==undefined&&(v===undefined||!int(t.npcRecoveryDay,v.adoptedAt,s.day)))return false;}return true;}
