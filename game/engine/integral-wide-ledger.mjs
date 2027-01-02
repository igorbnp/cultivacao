/** Wide cumulative WORLD accounting only. Physical holdings and transfer
 * deltas stay bounded safe Numbers. Canonical decimal strings are explicit
 * in the save feature marker; BigInt never leaks into JSON or local balances. */
export const WIDE_LEDGER_VERSION=1;
export const LEDGER_RESOURCES=Object.freeze(['food','water','coin','materials','essence']);
export const RESOURCE_BUCKETS=Object.freeze(['created','consumed','lost']);
export const COUNTER_KEYS=Object.freeze(['births','deaths','migrations','shipments','deliveries','migrantArrivals','regionalMonths','shocks']);
export const MAX_LEDGER_DIGITS=128; // far beyond modeled eras; bounded parse/storage
const exactDecimal=/^(?:0|[1-9][0-9]{0,127})(?![\s\S])/;
const rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const safe=x=>Number.isSafeInteger(x)&&x>=0;
const exact=(o,keys)=>rec(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
export const wideLedgerEnabled=s=>s?.wideLedger?.version===WIDE_LEDGER_VERSION;
export const canonicalLedgerValue=x=>typeof x==='string'&&x.length<=MAX_LEDGER_DIGITS&&exactDecimal.test(x);
export function ledgerInteger(x){if(typeof x==='number'&&safe(x)||canonicalLedgerValue(x))return BigInt(x);throw new TypeError('Invalid cumulative ledger value.');}
function nextValue(wide,current,n){
 if(!safe(n))throw new RangeError('Unsafe cumulative ledger delta.');
 if(wide){if(!canonicalLedgerValue(current))throw new RangeError('Invalid wide cumulative ledger encoding.');const value=(BigInt(current)+BigInt(n)).toString(10);if(value.length>MAX_LEDGER_DIGITS)throw new RangeError('Wide cumulative ledger digit bound.');return value;}
 if(!safe(current)||n>Number.MAX_SAFE_INTEGER-current)throw new RangeError('Unsafe cumulative ledger arithmetic; explicit wide migration required.');
 return current+n;
}
function resourceTarget(s,bucket,k){if(!RESOURCE_BUCKETS.includes(bucket)||!LEDGER_RESOURCES.includes(k))throw new TypeError('Unknown world ledger path.');return s.metrics[bucket];}
export function canAddResource(s,bucket,k,n){try{nextValue(wideLedgerEnabled(s),resourceTarget(s,bucket,k)[k],n);return true;}catch{return false;}}
export function addResource(s,bucket,k,n){const group=resourceTarget(s,bucket,k);group[k]=nextValue(wideLedgerEnabled(s),group[k],n);return group[k];}
export function addCounter(s,k,n=1){if(!COUNTER_KEYS.includes(k))throw new TypeError('Unknown world counter.');s.metrics[k]=nextValue(wideLedgerEnabled(s),s.metrics[k],n);return s.metrics[k];}
export function validateWorldLedger(s){
 if(!rec(s?.metrics))return false;
 const marker=s.wideLedger,wide=marker!==undefined;
 if(wide&&(!exact(marker,['version','adoptedAt','adoptedRevision'])||marker.version!==WIDE_LEDGER_VERSION||!safe(marker.adoptedAt)||marker.adoptedAt>s.day||!safe(marker.adoptedRevision)))return false;
 const valid=wide?canonicalLedgerValue:safe,keys=[...RESOURCE_BUCKETS,...COUNTER_KEYS];
 if(wide&&!exact(s.metrics,keys))return false;
 for(const group of RESOURCE_BUCKETS){const b=s.metrics[group];if(!rec(b)||wide&&!exact(b,LEDGER_RESOURCES)||!LEDGER_RESOURCES.every(k=>valid(b[k])))return false;}
 return COUNTER_KEYS.every(k=>valid(s.metrics[k]));
}
export function adoptWideLedger(s,revision=0){
 if(!safe(revision)||!safe(s?.day)||!validateWorldLedger(s))throw Error('Invalid world ledger for wide adoption.');
 if(wideLedgerEnabled(s))return s;
 // Do not guess how unknown historical metric keys should be migrated.
 if(!exact(s.metrics,[...RESOURCE_BUCKETS,...COUNTER_KEYS])||RESOURCE_BUCKETS.some(g=>!exact(s.metrics[g],LEDGER_RESOURCES)))throw Error('Unknown world metrics; explicit migration needed.');
 for(const g of RESOURCE_BUCKETS)for(const k of LEDGER_RESOURCES)s.metrics[g][k]=String(s.metrics[g][k]);
 for(const k of COUNTER_KEYS)s.metrics[k]=String(s.metrics[k]);
 s.wideLedger={version:WIDE_LEDGER_VERSION,adoptedAt:s.day,adoptedRevision:revision};return s;
}
/** Exact conservation delta, without converting cumulative strings to Number. */
export function resourceLedgerDelta(before,after,k){if(!LEDGER_RESOURCES.includes(k))throw TypeError('Unknown resource.');return (ledgerInteger(after.created[k])-ledgerInteger(before.created[k]))-(ledgerInteger(after.consumed[k])-ledgerInteger(before.consumed[k]))-(ledgerInteger(after.lost[k])-ledgerInteger(before.lost[k]));}
export function populationLedgerDelta(before,after){return (ledgerInteger(after.births)-ledgerInteger(before.births))-(ledgerInteger(after.deaths)-ledgerInteger(before.deaths));}
