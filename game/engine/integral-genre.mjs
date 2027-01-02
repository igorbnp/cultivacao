import {addResource,canAddResource} from './integral-wide-ledger.mjs';
/** Canonical adapter for fresh-only genre profiles. All effects use actual
 * current actor inventory, energy and world ledger; no independent clock. */
import {VERSION,PROFILES,profileFor,signature,newRecord,preview,resolve,validRecord} from './genre.mjs';
import {siteFor} from './integral-locality.mjs';
import {emit,RESOURCES} from './integral-world.mjs';
export const GENRE_KINDS=Object.freeze(['observe-cycle','distill','harmonize','scan-vein','refine-crystal','build-lattice','attune-lattice']);
const options={xianxia:['observe-cycle','distill','harmonize'],xuanhuan:['scan-vein','refine-crystal','build-lattice','attune-lattice']};
const fail=reason=>({ok:false,reason}),clone=x=>structuredClone(x),int=x=>Number.isSafeInteger(x)&&x>=0;
export function validGenreAction(x){return !!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===1&&GENRE_KINDS.includes(x.kind);}
export function initGenre(s,genre){
 if(genre===undefined)return s;
 if(!Object.hasOwn(PROFILES,genre))throw TypeError('Unknown genre.');
 if(s.genreProfile&&s.genreProfile.id!==genre)throw TypeError('Genre cannot change within a save.');
 s.genreProfile??={id:genre,version:VERSION,signature:signature(genre)};s.genreRecords??={};return s;
}
export function validateGenre(s){
 if(s.genreProfile===undefined)return s.genreRecords===undefined;
 const p=s.genreProfile;if(!p||!Object.hasOwn(PROFILES,p.id)||p.version!==VERSION||p.signature!==signature(p.id)||!s.genreRecords||typeof s.genreRecords!=='object'||Array.isArray(s.genreRecords))return false;
 return Object.entries(s.genreRecords).every(([aid,r])=>!!s.actors[aid]&&r.actor===aid&&r.genre===p.id&&r.seed===s.seed&&validRecord(r)&&r.observations.every(o=>s.locality.sites[o.site]&&o.day<=s.day)&&r.lattices.every(l=>s.locality.sites[l.site]&&l.builtAt<=s.day));
}
function ctx(s,a,x,day=s.day){
 const site=siteFor(s,a);if(!site||!a.alive||a.travel||s.day-a.bornAt<12*365)return null;
 const skill=['distill','refine-crystal','build-lattice'].includes(x.kind)?a.skills.craft:a.skills.cultivation;
 return {actor:a.id,site:site.id,terrain:s.regions[a.region].ecology.terrain,day,inventory:clone(a.inventory),energy:Math.min(100,a.energy),rank:a.rank,skill,travelling:false};
}
function recordFor(s,aid){return s.genreRecords[aid]??newRecord(s.genreProfile.id,s.seed,aid);}
export function prepareGenre(s,aid,x){
 if(!validGenreAction(x)||!s.genreProfile)return fail('Genre-specific mechanics require a fresh profiled campaign.');
 const a=s.actors[aid],c=a&&ctx(s,a,x);if(!c||!options[s.genreProfile.id].includes(x.kind))return fail('Action not available in this genre or site.');
 const rec=recordFor(s,aid),p=preview(rec,c,x);if(!p.ok)return p;
 // Knowledge produced by observation is NOT exposed before commitment.
 return {ok:true,duration:p.days,site:c.site,costs:clone(p.costs),energy:p.energy,output:clone(p.output),progress:p.progress,recordRevision:rec.revision};
}
export function completeGenre(s,aid,x,t){
 const a=s.actors[aid],c=a&&ctx(s,a,x,t.startDay);if(!s.genreProfile||!c||c.site!==t.site||s.day!==t.startDay+t.duration)return fail('Genre action no longer local or due.');
 const rec=recordFor(s,aid),r=resolve(rec,c,x,{expectedRevision:t.recordRevision,finishedDay:s.day});if(!r.ok)return r;
 if(r.days!==t.duration||a.energy<r.energy||RESOURCES.some(k=>a.inventory[k]<r.costs[k]||!int(a.inventory[k]-r.costs[k]+r.output[k])||!canAddResource(s,'consumed',k,r.costs[k])||!canAddResource(s,'created',k,r.output[k])))return fail('Actual resources changed.');
 // Apply deltas to CURRENT state, not a stale snapshot captured at scheduling.
 for(const k of RESOURCES){a.inventory[k]-=r.costs[k];addResource(s,'consumed',k,r.costs[k]);a.inventory[k]+=r.output[k];addResource(s,'created',k,r.output[k]);}
 a.energy-=r.energy;s.genreRecords[aid]=r.next;
 let applied=0;if(r.progress>0){a.cultivation??={};const d=a.cultivation.spirit??={days:0,insight:0,breakthroughs:0};applied=Math.min(r.progress,Math.max(0,90*3**a.rank-d.days));d.days+=applied;}
 emit(s,'genre-action',{region:a.region,site:a.site,actor:aid,action:x.kind,public:false,audience:[aid]});
 return {ok:true,result:{type:'genre-action',kind:x.kind,genre:s.genreProfile.id,days:r.days,costs:clone(r.costs),output:clone(r.output),energy:r.energy,practiceDays:applied,observation:r.observation?clone(r.observation):null,lattice:r.lattice?clone(r.lattice):null}};
}
export function projectGenre(s,aid){
 if(!s.genreProfile)return {id:'xianxia',legacy:true,actions:[],record:null};
 return {id:s.genreProfile.id,legacy:false,profile:clone(profileFor(s.genreProfile.id)),actions:[...options[s.genreProfile.id]],record:clone(s.genreRecords[aid]??null)};
}
