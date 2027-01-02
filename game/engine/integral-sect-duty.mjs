import {addResource} from './integral-wide-ledger.mjs';
import {isControlledActor} from './integral-controller-slots.mjs';
/** Local voluntary sect service and study, paid from real accounts. */
import {siteFor,sameSite} from './integral-locality.mjs';
import {emit} from './integral-world.mjs';
import {housePractice,houseDutyAllowed,validateCultureDutyRun} from './integral-cultural-practice.mjs';
const disciplineSkill={spirit:'cultivation',body:'combat',craft:'craft'};
const int=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const fail=(code,reason)=>({ok:false,code,reason});
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
const validId=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,100}$/.test(x)&&!['__proto__','prototype','constructor'].includes(x);
export function validSectDuty(x){
 return x?.kind==='sect-duty'&&['service','study'].includes(x.track)&&validId(x.mentor)&&int(x.days,1,30)&&(x.track==='service'?exact(x,['kind','track','mentor','profession','days'])&&['worker','miner','artisan','farmer','collector','gatherer','cultivator'].includes(x.profession):exact(x,['kind','track','mentor','days']));
}
const account=(s,a,t)=>s.society.sectDutyAccounts?.[a.id]?.[t.id]??{credit:0,serviceDays:0,studyDays:0,rank:a.rank,rankStudyDays:0,skillDays:0};
const occupant=(s,id)=>Object.values(s.society.contracts??{}).some(c=>c.worker===id&&c.status==='active')||Object.values(s.enterprise?.contracts??{}).some(c=>c.worker===id&&c.status==='active');
const relationScore=(s,a,b)=>s.society.relations[a+':'+b]??0;
function context(s,aid,mentor){
 const a=s.actors[aid],m=s.actors[mentor],t=m&&s.society.institutions[m.faction],site=a&&siteFor(s,a);
 if(!a?.alive||!m?.alive||isControlledActor(s,m.id)||!site||a.travel||m.travel||!sameSite(s,a,m)||t?.kind!=='sect'||t.status!=='active'||t.site!==a.site||!t.members.includes(m.id)||m.rank<1||m.traits?.hostile||relationScore(s,m.id,a.id)<-5||occupant(s,m.id))return null;
 const skill=disciplineSkill[t.discipline];if(!skill)return null;
 return {a,m,t,site,skill,account:account(s,a,t),member:a.faction===t.id&&t.members.includes(a.id)};
}
function missingRations(c,essence,materials=0){
 const {t,site}=c,goods={food:1,water:1,essence,...(materials?{materials}: {})},buy={};let cost=0;
 for(const [k,n] of Object.entries(goods)){const missing=Math.max(0,n-t.treasury[k]);if(!missing)continue;const unit=site.trade.buy[k];if(!int(unit,1)||site.stock[k]<missing)return fail('stock','A sede não dispõe dos bens institucionais necessários');buy[k]=missing;cost+=unit*missing;}
 if(t.treasury.coin<cost||site.capacity.coin-site.stock.coin<cost)return fail('treasury','Tesouraria não pode financiar ração/essência local');
 return {ok:true,goods,buy,cost};
}
function quote(s,c,x,offerFor,nextDay){
 const {a,m,t,site,account:z,member}=c,practice=housePractice(s,t,nextDay,c.skill),skill=practice?.skill??c.skill;
 if(!member)return fail('membership','É preciso aderir voluntariamente à seita antes de aceitar serviço ou estudo');
 if(Math.floor((s.day-a.bornAt)/365)<12||a.energy<1)return fail('energy','Discípulo sem idade/energia para o dever');
 if(m.energy<10||s.society.sectDutyMentorDay?.[m.id]===nextDay)return fail('mentor','Mentor indisposto ou ocupado neste dia');
 if(!int(a.inventory.food,0,Number.MAX_SAFE_INTEGER-1)||!int(a.inventory.water,0,Number.MAX_SAFE_INTEGER-1))return fail('capacity','Inventário sem capacidade');
 if(x.track==='service'){
   if(!houseDutyAllowed(practice,x))return fail('retreat-duty','Em recolhimento, a casa só aceita deveres de sustento essencial; escolha outro meio ou saia voluntariamente.');
   if(z.credit>=90)return fail('credit','Crédito máximo: use estudo ou deixe de prestar serviço');
   const o=offerFor(s,a,x.profession);if(!o||!int(t.treasury.coin,0,Number.MAX_SAFE_INTEGER-o.daily.coin))return fail('offer','Sem oferta útil com insumos, pagamento e capacidade reais');
   return {ok:true,offer:o,mentor:m.id,sect:t.id,site:site.id,credit:1,coin:o.daily.coin,rations:{food:1,water:1},...(practice?{culturalPractice:practice}:{})};
 }
 if(z.credit<1)return fail('credit','Estudo subsidiado exige um dia de serviço anteriormente prestado');
 if(m.rank<=a.rank||(m.skills[skill]??0)<(a.skills[skill]??0)||a.rank>=8)return fail('mentor','Mestre não está acima do estudante nesta disciplina');
 const accumulatedPractice=a.cultivation?.[t.discipline]?.days??0,required=90*3**a.rank;
 if(accumulatedPractice>=required)return fail('practice','Prática suficiente para buscar progresso por outros meios; não há prática adicional a creditar');
 const rankDays=z.rank===a.rank?z.rankStudyDays:0,essence=rankDays%7===0?a.rank+1:0;
 const supplies=missingRations(c,essence,practice?.studyMaterials??0);if(!supplies.ok)return supplies;
 return {ok:true,mentor:m.id,sect:t.id,site:site.id,discipline:t.discipline,skill,credit:-1,essence,supplies,required,...(practice?{culturalPractice:practice}:{})};
}
export function prepareSectDuty(s,aid,x,offerFor){
 if(!validSectDuty(x))return fail('shape','Dever inválido');
 const c=context(s,aid,x.mentor);if(!c)return fail('mentor','Seita ou mestre local ausente/indisponível');
 const q=quote(s,c,x,offerFor,s.day+1);if(!q.ok)return q;
 return {ok:true,duration:x.days,costs:{},sectDuty:{...q,track:x.track,creditBalance:c.account.credit,obligation:x.track==='service'?'Salário monetário integral destinado à seita; ração diária ao membro; 1 crédito por dia útil':'1 crédito por dia; ração e essência efetivamente financiadas pela seita',recheckDaily:true}};
}
export function sectDutyOffers(s,aid,offerFor){
 const a=s.actors[aid];if(!a?.alive||a.travel)return [];
 return Object.values(s.actors).flatMap(m=>{
  const c=context(s,aid,m.id);if(!c||m.id!==c.t.leader)return [];
  const {t,account:z,member}=c,practice=housePractice(s,t,s.day+1,c.skill),skill=practice?.skill??c.skill;
  const start={...(practice?{culturalPractice:practice}:{}),sect:t.id,name:t.name,mentor:m.id,mentorName:m.name,discipline:t.discipline,skill,member,credit:z.credit,serviceDays:z.serviceDays,studyDays:z.studyDays,terms:{membership:'Adesão voluntária separada; pode permanecer independente',service:'Um dia útil gera um crédito; salário monetário ao caixa da seita; ração diária ao membro',study:'Um crédito e um dia real por dia de prática; ração/essência pagas localmente pela seita; sem ganho automático de rank'}};
  if(!member){const eligible=!a.faction&&t.members.length<50,canApply=eligible&&a.inventory.materials>=1&&m.energy>=10;return [{...start,eligible,canApply,requirements:{materials:1,days:3,reason:!eligible?'Vínculo sectário existente ou lotação':a.inventory.materials<1?'Material de admissão indisponível':m.energy<10?'Mentor indisposto':null},admission:{kind:'join-sect',sect:t.id}}];}
  const service=(c.site.jobs??[]).map(j=>{const action={kind:'sect-duty',track:'service',mentor:m.id,profession:j.profession,days:1};const q=prepareSectDuty(s,aid,action,offerFor);return q.ok?{action,treasuryWage:q.sectDuty.coin,rations:q.sectDuty.rations}:null}).filter(Boolean);
  const action={kind:'sect-duty',track:'study',mentor:m.id,days:1},study=prepareSectDuty(s,aid,action,offerFor);
  return [{...start,service,study:study.ok?{action,terms:study.sectDuty}:null,studyBlocked:study.ok?null:study.reason}];
 });
}
const runKey=t=>JSON.stringify(t.requestId);
export function preflightSectDuty(s,t,offerFor,nextDay=s.day+1){
 if(!int(nextDay,t.startDay+1,t.dueDay))return fail('timing','Dia fora do dever');
 const run=s.society.sectDutyRuns?.[runKey(t)];
 if(run?.closed)return fail('closed','Dever encerrado');if(run?.lastDay>=nextDay)return {ok:true,duplicate:true};
 const c=context(s,t.actor,t.action.mentor);if(!c||c.t.id!==t.prepared.sectDuty?.sect||c.site.id!==t.prepared.sectDuty?.site)return fail('mentor','Sede ou mentor mudou, morreu, ou está indisponível');
 return quote(s,c,t.action,offerFor,nextDay);
}
function move(from,to,k,n){if(!int(from[k],n)||!int(to[k],0,Number.MAX_SAFE_INTEGER-n))throw Error('Sect duty transfer invariant');from[k]-=n;to[k]+=n;}
function consume(s,from,k,n){if(!int(from[k],n))throw Error('Sect duty cost invariant');from[k]-=n;addResource(s,'consumed',k,n);}
export function daySectDuty(s,t,offerFor,nextDay=s.day+1,onRelationship=()=>{}){
 const q=preflightSectDuty(s,t,offerFor,nextDay);if(!q.ok)return {blocked:true,...q};if(q.duplicate)return s.society.sectDutyRuns[runKey(t)];
 const {a,m,t:sect,site,skill:defaultSkill}=context(s,t.actor,t.action.mentor),ss=s.society,practice=q.culturalPractice,skill=practice?.skill??defaultSkill;
 ss.sectDutyAccounts??={};ss.sectDutyAccounts[a.id]??={};const z=ss.sectDutyAccounts[a.id][sect.id]??=account(s,a,sect);
 ss.sectDutyRuns??={};const run=ss.sectDutyRuns[runKey(t)]??={actor:a.id,mentor:m.id,sect:sect.id,site:site.id,track:t.action.track,startDay:t.startDay,duration:t.duration,lastDay:t.startDay,days:0,credit:0,rations:{food:0,water:0},treasuryWage:0,treasurySpend:0,essence:0,practice:0,insight:0,skillsLearned:0,production:null,closed:false,...(practice?{culturalPractice:{version:1,profile:practice.profile,skill,materials:0,retreatDays:0,skillDaysSpent:0}}:{})};
 if(run.actor!==a.id||run.track!==t.action.track||run.sect!==sect.id)throw Error('Sect duty run mismatch');
 if(t.action.track==='service'){
  const o=q.offer,d=o.daily;move(site.stock,a.inventory,'food',d.food);move(site.stock,a.inventory,'water',d.water);move(site.stock,sect.treasury,'coin',d.coin);
  const input=o.input,output=Math.min(o.baseOutput,Math.max(0,site.capacity[o.outputResource]-site.stock[o.outputResource]+(input?.resource===o.outputResource?input.amount:0)));
  if(output<1)throw Error('Sect service output invariant');if(input)consume(s,site.stock,input.resource,input.amount);site.stock[o.outputResource]+=output;addResource(s,'created',o.outputResource,output);
  run.production??={resource:o.outputResource,amount:0};run.production.amount+=output;run.treasuryWage+=d.coin;z.credit++;z.serviceDays++;run.credit++;
  a.traits.workDays=(a.traits.workDays??0)+1;
 }else{
  const {buy,cost,goods}=q.supplies;if(cost)move(sect.treasury,site.stock,'coin',cost);for(const [k,n] of Object.entries(buy))move(site.stock,sect.treasury,k,n);
  move(sect.treasury,a.inventory,'food',1);move(sect.treasury,a.inventory,'water',1);if(goods.essence)consume(s,sect.treasury,'essence',goods.essence);if(goods.materials){consume(s,sect.treasury,'materials',goods.materials);run.culturalPractice.materials+=goods.materials;}
  if(z.rank!==a.rank){z.rank=a.rank;z.rankStudyDays=0;}z.credit--;z.studyDays++;z.rankStudyDays++;const changedCurriculum=practice&&skill!==defaultSkill;if(changedCurriculum){z.culturalSkillDays??={skill,days:0,adoptedAt:s.society.culturePractice.adoptedAt};if(z.culturalSkillDays.skill!==skill)throw Error('Cultural curriculum changed without a new policy');z.culturalSkillDays.days++;}else z.skillDays++;run.credit--;run.treasurySpend+=cost;run.essence+=goods.essence;
  a.cultivation??={};const c=a.cultivation[sect.discipline]??={days:0,insight:0};c.days++;run.practice++;
  if(z.rankStudyDays%7===0){c.insight++;run.insight++;onRelationship(s,a.id,m.id,1,'sect-guided-practice');}
  const next=14*((a.skills[skill]??0)+1),skillDays=changedCurriculum?z.culturalSkillDays.days:z.skillDays;if(skillDays>=next&&(a.skills[skill]??0)<m.skills[skill]&&(a.skills[skill]??0)<9){a.skills[skill]=(a.skills[skill]??0)+1;if(changedCurriculum){z.culturalSkillDays.days-=next;run.culturalPractice.skillDaysSpent+=next;}else z.skillDays-=next;run.skillsLearned++;onRelationship(s,a.id,m.id,3,'sect-training-milestone');}
  m.energy--;ss.sectDutyMentorDay??={};ss.sectDutyMentorDay[m.id]=nextDay;
 }
 if(practice?.retreat)run.culturalPractice.retreatDays++;a.energy--;run.days++;run.lastDay=nextDay;run.rations.food++;run.rations.water++;
 return run;
}
export function finishSectDuty(s,t,detail){
 const run=s.society.sectDutyRuns?.[runKey(t)],a=s.actors[t.actor],reason=detail?.reason??null;
 if(!a)return fail('actor','Discípulo indisponível');
 if(run)run.closed=true;
 const result={type:reason?'sect-duty-interrupted':'sect-duty-completed',track:t.action.track,sect:t.prepared?.sectDuty?.sect,mentor:t.action.mentor,plannedDays:t.duration,days:run?.days??0,creditChange:run?.credit??0,rations:run?.rations??{food:0,water:0},treasuryWage:run?.treasuryWage??0,treasurySpend:run?.treasurySpend??0,essence:run?.essence??0,practice:run?.practice??0,insight:run?.insight??0,skillsLearned:run?.skillsLearned??0,production:run?.production??null,reason,...(run?.culturalPractice?{culturalPractice:structuredClone(run.culturalPractice)}:{})};
 emit(s,result.type,{actor:a.id,region:a.region,site:a.site,public:false,audience:[a.id],...result});
 return {ok:true,result};
}
export function dutyMentors(s){return new Set(Object.entries(s.society.sectDutyMentorDay??{}).filter(([,day])=>day===s.day).map(([id])=>id));}
export function validateSectDuties(s){
 try{
  const ss=s.society,aggregate=new Map();
  for(const r of Object.values(ss.sectDutyRuns??{})){const key=JSON.stringify([r.actor,r.sect]),v=aggregate.get(key)??{service:0,study:0,culturalStudy:0,culturalSpent:0};v[r.track]=(v[r.track]??0)+r.days;if(r.track==='study'&&r.culturalPractice&&r.culturalPractice.skill!==disciplineSkill[ss.institutions[r.sect]?.discipline]){v.culturalStudy+=r.days;v.culturalSpent+=r.culturalPractice.skillDaysSpent;}aggregate.set(key,v);}
  for(const [a,bySect] of Object.entries(ss.sectDutyAccounts??{}))for(const [id,z] of Object.entries(bySect)){if(!s.actors[a]||!ss.institutions[id]||!int(z.credit,0,90)||!int(z.serviceDays)||!int(z.studyDays)||z.serviceDays-z.studyDays!==z.credit||!int(z.rank,0,8)||!int(z.rankStudyDays,0,z.studyDays)||!int(z.skillDays,0,z.studyDays))return false;const v=aggregate.get(JSON.stringify([a,id]));if(!v||v.service!==z.serviceDays||v.study!==z.studyDays||z.culturalSkillDays!==undefined&&(!s.society.culturePractice||Object.keys(z.culturalSkillDays).length!==3||!int(z.culturalSkillDays.days,0,v.culturalStudy)||z.culturalSkillDays.days!==v.culturalStudy-v.culturalSpent||z.culturalSkillDays.adoptedAt!==s.society.culturePractice.adoptedAt||z.culturalSkillDays.skill!==(ss.institutions[id]?.cultureProfile?.id==='classical-academy'?'study':'craft'))||v.culturalStudy>0&&z.culturalSkillDays===undefined)return false;aggregate.delete(JSON.stringify([a,id]));}if(aggregate.size)return false;
  for(const r of Object.values(ss.sectDutyRuns??{}))if(!s.actors[r.actor]||!s.actors[r.mentor]||!ss.institutions[r.sect]||!s.locality.sites[r.site]||!['service','study'].includes(r.track)||!int(r.duration,1,30)||!int(r.days,0,r.duration)||!int(r.startDay,0,s.day)||!int(r.lastDay,r.startDay,s.day)||r.lastDay-r.startDay!==r.days||r.credit!==(r.track==='service'?r.days:-r.days)||r.rations.food!==r.days||r.rations.water!==r.days||!['treasuryWage','treasurySpend','essence','practice','insight','skillsLearned'].every(k=>int(r[k]))||typeof r.closed!=='boolean'||r.practice!==(r.track==='study'?r.days:0)||r.insight>r.practice||r.skillsLearned>r.practice||!validateCultureDutyRun(s,r))return false;
  for(const [id,day] of Object.entries(ss.sectDutyMentorDay??{}))if(!s.actors[id]||!int(day,0,s.day))return false;
  return true;
 }catch{return false;}
}
