/** Actual productive-day history, independent from action names and rank.
 * Only trusted simulation receipt handlers call this; no player-authored XP fields. */
const DISC={cultivation:'spirit',combat:'body',craft:'craft'}, kinds=new Set(['labor','workshop','gather','research']);
const int=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const validSource=x=>typeof x==='string'&&/^[a-z][a-z0-9:_-]{0,79}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
const requirement=level=>14*(level+1);
const skillLevel=(a,skill)=>int(a.skills?.[skill],0,10)?a.skills[skill]:null;
const frontier=(a,skill,prior)=>({level:skillLevel(a,skill),days:0,classes:{},lifetimeDays:prior?.lifetimeDays??0,milestones:prior?.milestones??0,lastDay:prior?.lastDay??-1});
function countClasses(z){return Object.values(z.classes).filter(n=>n>=7).length}
export function recordProfessionalPractice(s,aid,{skill,kind,source,output,day=s.day,days=1}={}){
 const a=s.actors?.[aid],level=a&&skillLevel(a,skill);
 if(!a?.alive||a.travel||level===null||level>=9||!kinds.has(kind)||!validSource(source)||!int(output,1)||!int(day,0,s.day+1)||!int(days,1,30)||day-days+1<0)return {recorded:false};
 // Prevent arbitrary activity labels from generating "variation". Callers
 // pass canonical job/terrain/recipe/resource/experiment categories.
 if(kind==='workshop'&&!['pottery','tools'].includes(source)||kind==='research'&&!['controlled','comparative'].includes(source))return {recorded:false};
 const prior=a.professionalPractice?.skills?.[skill],last=a.professionalPractice?.lastDay??-1;
 if(day-days+1<=last)return {recorded:false};
 a.professionalPractice??={version:1,lastDay:-1,skills:{}};
 const history=a.professionalPractice;let z=prior;
 if(!z||z.level!==level)z=history.skills[skill]=frontier(a,skill,z);
 const k=kind+':'+source;
 z.days+=days;z.classes[k]=(z.classes[k]??0)+days;z.lifetimeDays+=days;z.lastDay=day;history.lastDay=day;
 const result={recorded:true,skill,days:z.days,required:requirement(level),variety:countClasses(z),learned:false};
 if(z.days>=requirement(level)&&countClasses(z)>=2){
  a.skills[skill]=level+1;z.milestones++;
  const d=DISC[skill];if(d){a.cultivation??={};const c=a.cultivation[d]??={days:0,insight:0};c.insight++;result.discipline=d;result.insight=1;}
  result.learned=true;result.from=level;result.to=level+1;result.evidence={days:z.days,classes:structuredClone(z.classes)};
  history.skills[skill]=frontier(a,skill,z);
 }
 return result;
}
export function projectProfessional(s,aid){
 const a=s.actors?.[aid];if(!a)return null;
 const progress={};
 for(const [skill,level] of Object.entries(a.skills??{})){
  if(!int(level,0,10))continue;
  const old=a.professionalPractice?.skills?.[skill],z=old?.level===level?old:frontier(a,skill,old);
  progress[skill]={level,days:z.days,required:level>=9?null:requirement(level),classes:structuredClone(z.classes),qualifyingClasses:countClasses(z),requiredClasses:2,minimumDaysPerClass:7,lifetimeDays:z.lifetimeDays,milestones:z.milestones};
 }
 return {policy:'Actual productive work/extraction/experiments after adoption; two real evidence classes, minimum 7 days each; skill gain never rank gain. Existing historical work is not backdated.',progress};
}
export function validateProfessional(s){
 try{for(const a of Object.values(s.actors??{})){const h=a.professionalPractice;if(h===undefined)continue;if(h.version!==1||!int(h.lastDay,0,s.day)||!obj(h.skills))return false;let max=-1,total=0;for(const [skill,z] of Object.entries(h.skills)){if(skillLevel(a,skill)===null||!int(z.level,0,9)||!int(z.days)||!int(z.lifetimeDays,z.days)||!int(z.milestones)||!int(z.lastDay,0,h.lastDay)||!obj(z.classes)||Object.entries(z.classes).some(([k,n])=>!/^([a-z]+):([a-z][a-z0-9:_-]{0,79})$/.test(k)||!kinds.has(k.split(':')[0])||!int(n,1))||Object.values(z.classes).reduce((a,b)=>a+b,0)!==z.days)return false;max=Math.max(max,z.lastDay);total+=z.lifetimeDays;}if(max!==h.lastDay||total>h.lastDay+1)return false;}return true}catch{return false;}
}
