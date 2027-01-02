/** Trusted code registry, not data supplied by a save or an external model.
 * Published schema13 field order is ABI: dynasty, livelihood, civic. Future
 * keys append in this reserved order, never alphabetically reserialize old maps.
 * Reserved names are NOT enabled until a descriptor and compatibility rule exist.
 */
export const FEATURE_ORDER=Object.freeze(['dynasty','livelihood','civic','wideLedger','creative','culturePractice','regional','npcAmbitions','mystery','clans','cast','geopolitics','clanSuccession','clanMission','civicMerit','regionalMerit','rivalrySeries','npcRecovery','npcLivelihoodResilience','clanCrisisExchange','npcCrisisCollector','npcCrisisEmployment']);
const extensionLegacy=Object.freeze({wideLedger:10,creative:12});
const published=Object.freeze([['dynasty','livelihood'],['civic'],['dynasty','livelihood','civic']].map(Object.freeze));
const rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,k)=>rec(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
const featureOrder=keys=>FEATURE_ORDER.filter(k=>keys.includes(k));
const stringKey=keys=>keys.join(',');
const safe=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const descriptors=Object.freeze({
 dynasty:Object.freeze({version:1,legacySchema:8,legacyMap:false,slot:true,topLevel:false,marker:w=>w.controlSlots?{adoptedRevision:w.controlSlots.adoptedRevision}:null}),
 livelihood:Object.freeze({version:1,legacySchema:9,legacyMap:true,topLevel:false,marker:w=>w.society?.livelihoodPolicy?{adoptedAt:w.society.livelihoodPolicy.adoptedAt}:null}),
 civic:Object.freeze({version:1,legacySchema:11,legacyMap:false,marker:w=>w.civic?{adoptedAt:w.civic.adoptedAt,legacy:w.civic.adoptedAt===undefined}:null})
});
export const NPC_AMBITIONS_DESCRIPTOR=Object.freeze({version:1,requires:Object.freeze(['dynasty','livelihood']),topLevel:false,marker:w=>w.society?.npcAmbitions?{adoptedAt:w.society.npcAmbitions.adoptedAt}:null});
export const WIDE_LEDGER_DESCRIPTOR=Object.freeze({version:1,legacySchema:10,legacyMap:false,representationOnly:true,marker:w=>w.wideLedger?{adoptedAt:w.wideLedger.adoptedAt,adoptedRevision:w.wideLedger.adoptedRevision}:null});
/** Extensions are supplied by trusted module code. A feature is not admitted
 * merely because its name is reserved. Each extension must define its marker,
 * schema and explicit permitted map combinations. Existing combinations immutable. */
export function createFeatureRegistry({extensions={},combinations=[],legacyCombinations=[]}={}){
 const defs={...descriptors};for(const [name,d]of Object.entries(extensions)){
  if(!FEATURE_ORDER.includes(name)||Object.hasOwn(defs,name)||!rec(d)||d.version!==1||typeof d.marker!=='function'||d.legacySchema!==undefined&&(d.legacySchema!==extensionLegacy[name]||Object.values(defs).some(x=>x.legacySchema===d.legacySchema))||d.slot||d.requires!==undefined&&(!Array.isArray(d.requires)||new Set(d.requires).size!==d.requires.length||d.requires.some(k=>k===name||!FEATURE_ORDER.includes(k))||d.legacySchema!==undefined&&d.requires.length)||d.legacyMap&&d.legacySchema===undefined)throw Error('Invalid trusted feature descriptor.');
  defs[name]=Object.freeze({...d,...(d.requires?{requires:Object.freeze([...d.requires])}:{})});
 }
 for(const [name,d]of Object.entries(defs))if(d.requires?.some(k=>!Object.hasOwn(defs,k)||FEATURE_ORDER.indexOf(k)>=FEATURE_ORDER.indexOf(name)))throw Error('Invalid feature dependency.');
 const enabled=Object.freeze(featureOrder(Object.keys(defs)));const combos=new Set(published.map(stringKey));
 for(const c of combinations){
  if(!Array.isArray(c)||!c.length||new Set(c).size!==c.length||c.some(k=>!Object.hasOwn(defs,k))||stringKey(featureOrder(c))!==stringKey(c)||!c.some(k=>Object.hasOwn(extensions,k))||c.some(k=>defs[k].requires?.some(req=>!c.includes(req))))throw Error('Invalid explicit feature compatibility combination.');
  combos.add(stringKey(c));
 }
 const aliases=new Set();for(const c of legacyCombinations){if(!Array.isArray(c)||stringKey(c)!=='culturePractice,dynasty,livelihood'||!combos.has(stringKey(featureOrder(c)))||!Object.hasOwn(extensions,'culturePractice'))throw Error('Unknown historical map alias.');aliases.add(stringKey(c));}
 function mapNames(r){
  if(r?.actionSchema!==13)return null;const f=r.rulesetFeatures;if(!rec(f))return null;const k=Object.keys(f);if(!(combos.has(stringKey(k))||aliases.has(stringKey(k)))||!k.every(x=>Object.hasOwn(defs,x)&&f[x]===defs[x].version))return null;return k;
 }
 function names(r){
  if(r?.actionSchema===13)return mapNames(r);
  const old=enabled.find(x=>defs[x].legacySchema===r?.actionSchema);
  if(!old)return safe(r?.actionSchema,4,7)&&r.rulesetFeatures===undefined?[]:null;
  const d=defs[old];if(d.legacyMap?!exact(r.rulesetFeatures,[old])||r.rulesetFeatures[old]!==d.version:r.rulesetFeatures!==undefined)return null;
  return [old];
 }
 function has(r,k){return names(r)?.includes(k)===true;}
 function validateRecord(r,{isLineageAction=()=>false,actionAllowed=()=>true}={}){
  const ns=names(r);if(!ns)return false;
  // Historical 4–8 grammar used by the engine remains delegated to its legacy
  // validator. Schema9/11 and non-dynasty envelope13 have no actor slot.
  if(r.actionSchema>=9&&!ns.includes('dynasty')&&r.slot!==undefined||!ns.includes('dynasty')&&isLineageAction(r.action))return false;
  return actionAllowed(r,ns);
 }
 function recordFields(names,slot,legacyCivic=false){
  const ns=featureOrder(names);if(ns.length!==names.length||new Set(names).size!==ns.length||ns.some(k=>!Object.hasOwn(defs,k)))throw Error('Unknown or duplicate active feature.');
  if(!ns.length)return null;
  if(legacyCivic&&stringKey(ns)==='civic')return {actionSchema:11};
  if(ns.length===1&&['dynasty','livelihood'].includes(ns[0])){const k=ns[0];return {actionSchema:defs[k].legacySchema,...(k==='dynasty'?{slot}:{rulesetFeatures:{[k]:defs[k].version}})};}
  if(!combos.has(stringKey(ns)))throw Error('Unverified feature combination.');
  return {actionSchema:13,...(ns.includes('dynasty')?{slot}:{}),rulesetFeatures:Object.fromEntries(ns.map(k=>[k,defs[k].version]))};
 }
 /** Monotonic common feature presence. Detailed published boundary/receipt
  * checks remain in existing domain validators, including historical schema11.
  * New features validate exact first-record marker at runtime and no downgrade.
  */
 function checkSequence(st){
  if(FEATURE_ORDER.some(k=>(!Object.hasOwn(defs,k)||defs[k].topLevel===false)&&Object.hasOwn(st.world,k)))return false;
  const seen=new Set(),mapped=new Set();let canonicalCultureSeen=false;
  for(const [i,r]of st.journal.entries()){
   const ns=names(r);if(!ns||[...seen].some(k=>!ns.includes(k))||[...mapped].some(k=>!mapNames(r)?.includes(k)))return false;
   if(r.actionSchema===13&&ns.includes('culturePractice')){const historical=aliases.has(stringKey(ns));if(historical&&canonicalCultureSeen)return false;if(!historical)canonicalCultureSeen=true;}
   for(const k of ns){
    const d=defs[k],m=d.marker(st.world),first=!seen.has(k);
    if(!m)return false;
    if(d.representationOnly||Object.hasOwn(extensions,k)){
     if(!safe(m.adoptedAt,0,st.world.day)||!safe(r.receipt?.queued?.startDay,m.adoptedAt,st.world.day))return false;
     if(m.adoptedRevision!==undefined&&(!safe(m.adoptedRevision,0,st.revision)||i<m.adoptedRevision||first&&i!==m.adoptedRevision))return false;
     if(first&&i>0&&r.receipt.queued.startDay!==m.adoptedAt)return false;
    }
    seen.add(k);if(mapNames(r)?.includes(k))mapped.add(k);
   }
  }
  if(st.journal.length)for(const k of enabled){const m=defs[k].marker(st.world);if(!!m!==seen.has(k))return false;}
  return true;
 }
 function carryLegacyPending(r,st,t,slot){
  // Only representation-only adoption may preserve a legacy pending request.
  // Caller must separately enforce quiescence for behavior-changing adoption;
  // common provenance independently checks source ownership/action/duration.
  const ns=names(r),wide=defs.wideLedger;if(!ns||!wide?.representationOnly)return false;
  const m=wide.marker(st.world);return !!m&&!ns.includes('wideLedger')&&safe(m.adoptedRevision)&&r.expectedRevision<m.adoptedRevision&&safe(t.startDay,0,m.adoptedAt)&&safe(r.receipt?.day,0,m.adoptedAt);
 }
 return Object.freeze({enabled,has,names,mapNames,validateRecord,recordFields,checkSequence,carryLegacyPending});
}
