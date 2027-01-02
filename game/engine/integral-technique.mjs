import {addResource,canAddResource} from './integral-wide-ledger.mjs';
import {isControlledActor} from './integral-controller-slots.mjs';
/** Original technique research and social transmission. Requires canonical
 * shared clock, real inventory, evidence, and local consenting students. */
import {createHash} from 'node:crypto';
import {siteFor,sameSite} from './integral-locality.mjs';
import {initProgression} from './integral-progression.mjs';
export const TECHNIQUE_KINDS=Object.freeze(['start-research','experiment-technique','consolidate-research','formulate-technique','offer-instruction','accept-instruction']);
const disc={spirit:'cultivation',body:'combat',craft:'craft'}, int=(v,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=min&&v<=max, id=x=>typeof x==='string'&&/^[\w.:-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x), text=x=>typeof x==='string'&&x.trim().length>0&&x.length<=100, own=Object.hasOwn;
const schemas={'start-research':{name:text,discipline:x=>own(disc,x)},'experiment-technique':{research:id,approach:x=>['controlled','comparative'].includes(x)},'consolidate-research':{research:id},'formulate-technique':{research:id},'offer-instruction':{method:id,student:id},'accept-instruction':{offer:id}};
export function validTechniqueAction(x){return !!x&&typeof x==='object'&&!Array.isArray(x)&&own(schemas,x.kind)&&Object.keys(x).length===Object.keys(schemas[x.kind]).length+1+(x.kind==='start-research'&&own(x,'focus')?1:0)&&(!own(x,'focus')||x.kind==='start-research'&&['clarity','economy'].includes(x.focus))&&Object.entries(schemas[x.kind]).every(([k,f])=>own(x,k)&&f(x[k]));}
export function initTechnique(s){return s.technique??={version:1,seq:0,research:{},offers:{}}}
const fail=reason=>({ok:false,reason}),prep=(duration,costs={})=>({ok:true,duration,costs}),ok=(type,extra={})=>({ok:true,result:{type,...extra}}),interrupt=reason=>ok('interrupted',{reason});
const ready=(s,k)=>{const a=s.actors[k];return a?.alive&&!a.travel&&siteFor(s,a)?a:null}, age=(s,a)=>Math.floor((s.day-a.bornAt)/365),skill=(a,d)=>a.skills?.[disc[d]]??0,insight=(a,d)=>a.cultivation?.[d]?.insight??0,rel=(s,a,b)=>s.society?.relations?.[a+':'+b]??s.relations?.[a+':'+b]??0;
const has=(a,c)=>Object.entries(c).every(([k,n])=>int(a.inventory[k],n)), resourceCan=(s,a,c)=>has(a,c)&&Object.entries(c).every(([k,n])=>canAddResource(s,'consumed',k,n));
function consume(s,a,c){if(!resourceCan(s,a,c))return false;for(const[k,n]of Object.entries(c)){a.inventory[k]-=n;addResource(s,'consumed',k,n)}return true}
const methodFor=(s,aid,k)=>{const m=s.progression?.methods?.[k];return m?.owner===aid?m:null};
const duplicate=(s,aid,name,d)=>Object.values(s.progression?.methods??{}).some(m=>m.owner===aid&&m.discipline===d&&m.name===name);
const inquiry=(s,a,d)=>age(s,a)>=16&&a.rank>=1&&skill(a,d)>=2&&insight(a,d)>=1&&a.energy>=20;
const qualified=(s,a,d)=>inquiry(s,a,d)&&skill(a,d)>=3&&insight(a,d)>=2;
const sufficient=r=>r.trials.filter(t=>t.success).length>=2&&['controlled','comparative'].every(v=>r.trials.some(t=>t.success&&t.approach===v));
function availablePair(s,teacher,student,m){return teacher&&student&&teacher.id!==student.id&&sameSite(s,teacher,student)&&age(s,student)>=12&&age(s,teacher)>=16&&teacher.rank>=1&&teacher.energy>=20&&student.energy>=10&&skill(teacher,m.discipline)>skill(student,m.discipline)&&m.practiceDays>=30&&rel(s,student.id,teacher.id)>=10&&!duplicate(s,student.id,m.name,m.discipline)}
const counter=(s,p)=>p+'-'+(++initTechnique(s).seq);
function makeMethod(s,owner,mentor,name,discipline,effect){const z=initProgression(s),k='method-'+(++z.seq);z.methods[k]={id:k,owner,mentor,discipline,name,learnedAt:s.day,practiceDays:0,...effect&&{effect:structuredClone(effect)}};z.metrics.methods++;return k}
function evidenceScore(s,r,a,approach){const bytes=createHash('sha256').update(JSON.stringify([s.seed,r.id,r.trials.length,approach])).digest();return bytes[0]%6+1+Math.min(6,skill(a,r.discipline))+Math.min(3,insight(a,r.discipline));}
export function prepareTechnique(s,aid,x){
 const a=ready(s,aid);if(!a||!validTechniqueAction(x))return fail('Ação ou ator indisponível.');
 const z=s.technique??{research:{},offers:{}},r=z.research[x.research],site=a.site;
 let p;
 switch(x.kind){
 case 'start-research':
  if(!inquiry(s,a,x.discipline)||duplicate(s,aid,x.name.trim(),x.discipline)||Object.values(z.research).some(t=>t.owner===aid&&t.name===x.name.trim()&&t.discipline===x.discipline))return fail('Exige cultivador experiente, saber e projeto novo.');
  p=prep(7,{materials:2});break;
 case 'experiment-technique':
  if(!r||r.owner!==aid||r.site!==site||r.status!=='active'||r.trials.length>=12||!inquiry(s,a,r.discipline))return fail('Pesquisa local ativa e competência requeridas.');
  p=prep(14,x.approach==='controlled'?{materials:3,essence:1}:{materials:5,essence:2});break;
 case 'consolidate-research':
  if(!r||r.owner!==aid||r.site!==site||r.status!=='active'||!inquiry(s,a,r.discipline)||qualified(s,a,r.discipline)||!sufficient(r)||Object.values(z.research).some(v=>v.owner===aid&&v.discipline===r.discipline&&v.consolidated))return fail('Estudo preliminar exige evidência diversa e só cobre a lacuna inicial uma vez.');
  p=prep(7,{materials:2});break;
 case 'formulate-technique':
  if(!r||r.owner!==aid||r.site!==site||r.status!=='active'||!qualified(s,a,r.discipline)||!sufficient(r)||duplicate(s,aid,r.name,r.discipline))return fail('Exige resultados positivos de dois desenhos experimentais distintos.');
  p=prep(7,{materials:2,essence:1});break;
 case 'offer-instruction':{const m=methodFor(s,aid,x.method),b=ready(s,x.student);if(!m||!availablePair(s,a,b,m)||Object.values(z.offers).some(o=>o.teacher===aid&&o.student===b.id&&o.method===m.id&&o.status==='offered'&&o.expiry>=s.day))return fail('Método praticado, professor superior, estudante presente e vínculo requeridos.');p=prep(1);break}
 case 'accept-instruction':{const o=z.offers[x.offer],teacher=o&&ready(s,o.teacher),m=o&&methodFor(s,o.teacher,o.method);if(!o||o.student!==aid||o.status!=='offered'||o.expiry<s.day||!m||!availablePair(s,teacher,a,m))return fail('Convite válido, consentimento e presença requeridos.');p=prep(14,{materials:1,essence:1});break}
 }
 return resourceCan(s,a,p.costs)?p:fail('Insumos reais insuficientes.');
}
export function completeTechnique(s,aid,x,ctx={}){
 const a=ready(s,aid),p=prepareTechnique(s,aid,x);if(!p.ok)return interrupt(p.reason);
 if(!int(ctx.startDay,0,s.day)||ctx.duration!==p.duration||ctx.startDay+p.duration!==s.day)return interrupt('Tempo físico não cumprido.');
 const z=initTechnique(s),r=z.research[x.research];
 switch(x.kind){
 case 'start-research':{if(!consume(s,a,p.costs))return interrupt('Insumos');const k=counter(s,'research');z.research[k]={id:k,owner:aid,site:a.site,discipline:x.discipline,name:x.name.trim(),createdAt:s.day,status:'active',trials:[],method:null,focus:x.focus??'clarity',consolidated:false};a.energy-=5;return ok('research-started',{research:k,name:x.name});}
 case 'experiment-technique':{if(!consume(s,a,p.costs))return interrupt('Insumos');const score=evidenceScore(s,r,a,x.approach),threshold=x.approach==='controlled'?8:qualified(s,a,r.discipline)?10:9,trial={approach:x.approach,score,threshold,success:score>=threshold,day:s.day,costs:p.costs};r.trials.push(trial);a.energy-=10;return ok('experiment-completed',{research:r.id,...trial});}
 case 'consolidate-research':{if(!consume(s,a,p.costs))return interrupt('Insumos');const k=disc[r.discipline],c=a.cultivation[r.discipline];a.skills[k]=Math.max(a.skills[k],3);c.insight=Math.max(c.insight,2);r.consolidated=true;a.energy-=5;return ok('research-consolidated',{research:r.id,skill:k,level:a.skills[k],insight:c.insight});}
 case 'formulate-technique':{if(!consume(s,a,p.costs))return interrupt('Insumos');const method=makeMethod(s,aid,aid,r.name,r.discipline,{kind:r.focus,research:r.id});r.method=method;r.status='formulated';a.energy-=5;return ok('technique-formulated',{method,research:r.id,name:r.name});}
 case 'offer-instruction':{const k=counter(s,'instruction');z.offers[k]={id:k,teacher:aid,student:x.student,method:x.method,site:a.site,offeredAt:s.day,expiry:s.day+90,status:'offered',learnedMethod:null};return ok('instruction-offered',{offer:k,student:x.student,expires:s.day+90});}
 case 'accept-instruction':{const o=z.offers[x.offer],teacher=ready(s,o.teacher),m=methodFor(s,o.teacher,o.method);if(!consume(s,a,p.costs))return interrupt('Insumos');const method=makeMethod(s,aid,teacher.id,m.name,m.discipline,m.effect);o.status='accepted';o.learnedMethod=method;a.energy-=5;teacher.energy-=10;return ok('instruction-completed',{offer:o.id,method,student:aid,teacher:teacher.id});}
 }
}
/** NPC acceptance deliberately conservative and consumes own reserves; only
 * canonical NPC scheduler may schedule accept-instruction for a willing actor.
 * Player targets NEVER auto-accept. */
export function suggestedInstruction(s,aid){const a=ready(s,aid);if(!a||isControlledActor(s,aid))return null;for(const o of Object.values(s.technique?.offers??{})){if(o.student!==aid)continue;const teacher=ready(s,o.teacher),m=teacher&&methodFor(s,o.teacher,o.method);if(!m||rel(s,aid,teacher.id)<20||!['teacher','mentor','artisan'].includes(a.traits?.profession)||!(a.faction&&a.faction===teacher.faction))continue;const x={kind:'accept-instruction',offer:o.id};if(prepareTechnique(s,aid,x).ok)return x}return null}
export function tickTechnique(s){for(const o of Object.values(s.technique?.offers??{}))if(o.status==='offered'&&o.expiry<s.day)o.status='expired'}
export function projectTechnique(s,aid){const z=s.technique??{research:{},offers:{}};return structuredClone({research:Object.values(z.research).filter(r=>r.owner===aid),offers:Object.values(z.offers).filter(o=>o.teacher===aid||o.student===aid)})}
export function validateTechnique(s){try{const z=s.technique;if(!z)return !Object.values(s.progression?.methods??{}).some(m=>m.effect!==undefined);if(z.version!==1||!int(z.seq))return false;for(const[k,r]of Object.entries(z.research)){if(k!==r.id||!s.actors[r.owner]||!s.locality.sites[r.site]||!own(disc,r.discipline)||!text(r.name)||!int(r.createdAt,0,s.day)||!['active','formulated'].includes(r.status)||!['clarity','economy'].includes(r.focus)||typeof r.consolidated!=='boolean'||!Array.isArray(r.trials)||r.trials.length>12||r.trials.some(t=>!['controlled','comparative'].includes(t.approach)||!int(t.score,3,15)||!(t.approach==='controlled'?t.threshold===8:[9,10].includes(t.threshold))||t.success!==(t.score>=t.threshold)||!int(t.day,r.createdAt,s.day))||r.status==='formulated'&&(!methodFor(s,r.owner,r.method)||!sufficient(r)||methodFor(s,r.owner,r.method).effect?.research!==r.id||methodFor(s,r.owner,r.method).effect?.kind!==r.focus)||r.status==='active'&&r.method!==null)return false}for(const[k,o]of Object.entries(z.offers)){if(k!==o.id||!s.actors[o.student]||!methodFor(s,o.teacher,o.method)||!s.locality.sites[o.site]||!['offered','accepted','expired'].includes(o.status)||!int(o.offeredAt,0,s.day)||o.expiry!==o.offeredAt+90||o.status==='accepted'&&!methodFor(s,o.student,o.learnedMethod)||o.status!=='accepted'&&o.learnedMethod!==null)return false}for(const m of Object.values(s.progression?.methods??{})){if(!m.effect)continue;const r=z.research[m.effect.research];if(!r||r.status!=='formulated'||r.focus!==m.effect.kind||r.discipline!==m.discipline||r.name!==m.name)return false;if(m.id!==r.method&&!Object.values(z.offers).some(o=>o.status==='accepted'&&o.learnedMethod===m.id&&methodFor(s,o.teacher,o.method)?.effect?.research===r.id))return false}return true}catch{return false}}
