import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newRivalMemory,reconstructRivalMemory,rankRivalCandidates,chooseRivalAction,recordRivalCommit} from './rival-planner.mjs';
const inv=(v={})=>({food:0,water:0,coin:0,materials:0,essence:0,...v});
const skills=(v={})=>({craft:1,cultivation:1,combat:1,farming:1,study:1,...v});
const loc='w7-p7-r15-d0-v1',hub='w7-p7-r15-d0-v0';
function view(options={}){
 const a={id:'q',alive:true,rank:0,hp:100,maxHp:100,energy:100,maxEnergy:100,inventory:inv(),skills:skills(),traits:{origin:'merchant',familySupport:true},site:loc,travel:null,faction:null,...options.actor};
 return {revision:0,day:5840,needsDecision:true,world:{actor:a,age:16,site:{id:a.site},routes:[{to:hub,toSite:hub,days:2,kind:'local-road'}]},genre:{id:'xianxia',actions:[],record:null},society:{opportunities:{jobs:[{profession:'artisan',skill:'craft',coinWage:3,daily:{coin:3,food:1,water:1}}],apprenticeships:[],market:{prices:{food:2,water:1,materials:8,essence:20},available:{food:1000,water:1000,materials:1000,essence:1000}}},localPeople:[],contacts:{},institutions:[],cultivation:{}},admissions:{applications:[],seats:[],offers:[],institutions:[]},enterprise:{workshops:[],market:{competition:{availableLots:2},orders:{pottery:1000},inputPrice:8}},progression:{methods:[]},recentOutcomes:[],...options.projection};
}
const previewAll=async x=>({ok:true,duration:x.days??1});
test('adult zero stock seeks actual remunerated livelihood, own projection only',async()=>{
 const q=view(),a=await chooseRivalAction(q,{preview:previewAll});
 assert.equal(a.status,'action');assert.equal(a.action.kind,'work');assert.equal(a.action.days,30);
 const hidden={...q,otherProtagonist:{inventory:inv({coin:100000}),rank:8,privatePlace:'hidden'},humanDeadline:q.day+1};
 const b=await chooseRivalAction(hidden,{preview:previewAll});assert.deepEqual(b.action,a.action);assert.equal(b.goal,a.goal);
});
test('no accepted preview means stop; do not inject fallback wait',async()=>{
 const d=await chooseRivalAction(view(),{preview:async x=>({ok:false,reason:'No actual offer.'})});
 assert.equal(d.status,'stopped');assert.equal(d.action,undefined);
});
test('actual formation duration forces food/water acquisition rather than unsafe acceptance',async()=>{
 const q=view({actor:{inventory:inv({coin:120,materials:1})}});
 const actions=[];
 const d=await chooseRivalAction(q,{preview:async x=>{actions.push(x.kind);return {ok:true,duration:x.kind==='study'?28:x.days??1,costs:x.kind==='study'?{materials:1}:{}};}});
 assert.equal(d.status,'action');assert.equal(d.action.kind,'basket');assert.equal(d.action.food,29);assert.equal(d.action.water,29);
 assert.ok(actions.includes('study'));
});
test('known exam day prioritized and other actions cannot overshoot an appointment',async()=>{
 const q=view({actor:{inventory:inv({coin:100,food:20,water:20,materials:1})}});
 q.admissions.applications=[{actor:'q',id:'application-1',status:'scheduled',examDay:q.day,examDuration:3}];
 const d=await chooseRivalAction(q,{preview:async x=>({ok:true,duration:x.kind==='take-exam'?3:x.days??1})});
 assert.equal(d.action.kind,'take-exam');assert.equal(d.action.application,'application-1');
 q.admissions.applications[0].examDay=q.day+2;
 const e=await chooseRivalAction(q,{preview:async x=>({ok:true,duration:x.kind==='study'?28:x.days??1})});
 assert.ok(e.preview.duration<=2);
});
test('known reserved seat triggers explicit acceptance, not direct membership mutation',async()=>{
 const q=view({actor:{inventory:inv({food:10,water:10,materials:1,coin:100})}});q.admissions.seats=[{actor:'q',id:'seat-1',status:'reserved',expires:q.day+2}];
 const d=await chooseRivalAction(q,{preview:previewAll});assert.deepEqual(d.action,{kind:'accept-admission',seat:'seat-1'});assert.equal(q.world.actor.faction,null);
});
test('failed completion cooldown comes from actual own receipt; rejected/forged receipt cannot mark progress',async()=>{
 const q=view(),d=await chooseRivalAction(q,{preview:previewAll});
 assert.throws(()=>recordRivalCommit(d.memory,q,d,{actor:'p',queued:{kind:'work'},revision:1},'forged'));
 let m=recordRivalCommit(d.memory,q,d,{actor:'q',queued:{kind:'work'},revision:1},'real-1');
 const v={...q,revision:2,day:q.day+1,recentOutcomes:[{actor:'q',requestId:'real-1',kind:'work',ok:true,result:{type:'work-partial',days:0,reason:'Site capacity'}}]};
 const next=rankRivalCandidates(v,{memory:m});assert.ok(next.memory.cooldowns['work|artisan']);assert.ok(!next.candidates.some(c=>c.action.kind==='work'&&c.action.profession==='artisan'));
 assert.throws(()=>rankRivalCandidates(q,{memory:next.memory}),/later campaign/);
});
test('same location is not counted as repeated visits across turns; no invisible destinations',()=>{
 const q=view({actor:{rank:1,inventory:inv({food:20,water:20,coin:100}),skills:skills({craft:2})}});
 let m=rankRivalCandidates(q).memory;assert.equal(m.sites[loc].visits,1);
 const later={...q,revision:4,day:q.day+2};const plan=rankRivalCandidates(later,{memory:m});
 assert.equal(plan.memory.sites[loc].visits,1);
 const paths=plan.candidates.filter(c=>c.action.kind==='travel');assert.ok(paths.length);assert.ok(paths.every(c=>c.action.to===hub));
});
test('memory cannot cross protagonist identity; unknown actions from hidden data ignored',()=>{
 const q=view(),m=newRivalMemory('p');assert.throws(()=>rankRivalCandidates(q,{memory:m}),/Invalid rival memory/);
 const poisoned={...q,hiddenActions:[{kind:'teleport',to:'unseen'}]};
 assert.ok(!rankRivalCandidates(poisoned).candidates.some(c=>c.action.kind==='teleport'));
});
test('RED repair: failed breakthrough with zero insight admits actual productive or alternate-study recovery',()=>{
 const q=view({actor:{rank:0,inventory:inv({coin:200,food:35,water:35,materials:14}),skills:skills({craft:2}),cultivation:{craft:{days:67,insight:0}}}});
 const plan=rankRivalCandidates(q);
 assert.ok(plan.candidates.some(c=>c.action.kind==='open-workshop'));
 assert.ok(plan.candidates.some(c=>c.action.kind==='study'&&c.action.skill==='cultivation'));
 assert.ok(!plan.candidates.some(c=>c.action.kind==='breakthrough'));
});
test('after alternative spiritual foundation planner uses real insight instead of fake craft advancement',()=>{
 const q=view({actor:{rank:0,inventory:inv({coin:100,food:32,water:32,essence:1}),skills:skills({craft:2,cultivation:2}),cultivation:{craft:{days:67,insight:0},spirit:{days:0,insight:1}}}});
 const cs=rankRivalCandidates(q).candidates;
 assert.ok(cs.some(c=>c.action.kind==='cultivate'&&c.action.discipline==='spirit'));
 assert.ok(!cs.some(c=>c.action.kind==='cultivate'&&c.action.discipline==='craft'));
});
test('examiner appointment also constrains own future actions',async()=>{
 const q=view({actor:{inventory:inv({food:12,water:12,coin:100,materials:1})}});q.admissions.applications=[{npcCandidate:true,actor:'resident-1',examiner:'q',id:'application-npc',status:'scheduled',examDay:q.day,examDuration:3}];
 const d=await chooseRivalAction(q,{preview:async x=>({ok:true,duration:x.kind==='examine-recruit'?3:x.days??1})});
 assert.deepEqual(d.action,{kind:'examine-recruit',application:'application-npc'});
});
test('draw water can safely supply the very day it is physically taken',async()=>{
 const q=view({actor:{inventory:inv({food:1})}});q.communalWater={allowed:true,available:8};
 const d=await chooseRivalAction(q,{preview:previewAll});assert.equal(d.action.kind,'draw-water');
});
test('partial recovery purchase is admitted when full recovery is unaffordable',async()=>{
 const q=view({actor:{energy:12,inventory:inv({coin:18})}});
 const d=await chooseRivalAction(q,{preview:previewAll});
 assert.equal(d.action.kind,'basket');assert.equal(d.action.food,6);assert.equal(d.action.water,6);
});
test('resume reconstructs prior physical arrival from own outcome and observed asset site',()=>{
 const q=view({actor:{site:hub,rank:1,inventory:inv({food:12,water:12,coin:120})},projection:{revision:9,day:5850,recentOutcomes:[{actor:'q',requestId:'arrival-1',ok:true,endDay:5845,result:{type:'arrived',site:loc}}]}});
 q.enterprise.workshops=[{owner:'q',id:'workshop-1',site:hub,stock:inv()}];
 const d=rankRivalCandidates(q);assert.ok(d.memory.sites[loc]);assert.equal(d.memory.assetSites['workshop-1'].site,hub);
});
test('actual acquired method permits insight-building practice even after failed solitary breakthrough',()=>{
 const q=view({actor:{rank:1,inventory:inv({food:30,water:30,coin:100,essence:10}),skills:skills({craft:2}),cultivation:{craft:{days:50,insight:0}}}});
 q.progression.methods=[{owner:'q',id:'method-1',discipline:'craft'}];
 assert.ok(rankRivalCandidates(q).candidates.some(c=>c.action.kind==='practice-method'&&c.action.method==='method-1'));
});
test('planner does not dereference other-protagonist projection or a human deadline',async()=>{
 const q=view();
 Object.defineProperty(q,'otherProtagonist',{get(){throw Error('hidden data accessed');}});
 Object.defineProperty(q,'humanDeadline',{get(){throw Error('human deadline accessed');}});
 const d=await chooseRivalAction(q,{preview:async(...args)=>{assert.equal(args.length,1);return {ok:true,duration:args[0].days??1};}});
 assert.equal(d.action.kind,'work');
});
test('RED workshop holdout: working capital buys inputs, no fund/withdraw cycle before revenue',()=>{
 const q=view({actor:{rank:1,inventory:inv({coin:60,food:12,water:12}),skills:skills({craft:2})}});
 q.enterprise.workshops=[{owner:'q',id:'workshop-1',site:loc,stock:inv({coin:80}),craft:'pottery',status:'active',condition:100,finished:{pottery:0},accounts:{revenue:0}}];
 const cs=rankRivalCandidates(q).candidates;
 assert.ok(cs.some(c=>c.action.kind==='buy-input'));
 assert.ok(!cs.some(c=>c.action.kind==='withdraw-workshop'));
 assert.ok(!cs.some(c=>c.action.kind==='fund-workshop'&&c.action.resource==='coin'));
});
test('visible route requires purchase before preview can accept physical departure',()=>{
 const q=view({actor:{rank:1,inventory:inv({coin:80}),skills:skills({craft:2})}});
 const cs=rankRivalCandidates(q).candidates;
 assert.ok(cs.some(c=>c.goal==='exploração'&&c.action.kind==='basket'&&c.action.food===3&&c.action.water===3));
});
test('canonical history is deterministic across process reset and fails closed on foreign actor or mismatched revision',async()=>{
 const q=view({actor:{rank:1,site:hub,traits:{origin:'merchant',homeSite:loc},inventory:inv({coin:120,food:20,water:20})},projection:{revision:4,day:5850}});
 const history={actor:'q',revision:4,day:5850,decisions:[{requestId:'own-1',action:{kind:'travel',to:hub},expectedRevision:1,receipt:{actor:'q',queued:{kind:'travel',startDay:5845}}}],outcomes:[{actor:'q',requestId:'own-1',kind:'travel',ok:true,endDay:5847,result:{type:'arrived',site:hub}}],assets:[{id:'workshop-1',site:loc,openedAt:5844}]};
 const a=reconstructRivalMemory(q,history),b=reconstructRivalMemory(structuredClone(q),JSON.parse(JSON.stringify(history)));assert.deepEqual(a,b);
 assert.equal(a.source,'canonical-history');assert.equal(a.sites[hub].visits,1);assert.ok(a.assetSites['workshop-1']);
 const da=await chooseRivalAction(q,{memory:a,preview:previewAll}),db=await chooseRivalAction(q,{memory:b,preview:previewAll});assert.deepEqual(da.action,db.action);
 assert.throws(()=>reconstructRivalMemory(q,{...history,revision:3}),/does not match/);
 assert.throws(()=>reconstructRivalMemory(q,{...history,outcomes:[{...history.outcomes[0],actor:'p'}]}),/foreign outcome/);
 assert.throws(()=>reconstructRivalMemory(q,{...history,assets:[{...history.assets[0],stock:inv({coin:100})}]}),/Unexpected data/);
});
test('actual member duty candidate uses published service, wages are not treated as personal cash',()=>{
 const q=view({actor:{faction:'sect-1',energy:41,inventory:inv({coin:82})}});
 q.society.opportunities.sectDuties=[{member:true,sect:'sect-1',credit:0,discipline:'spirit',service:[{action:{kind:'sect-duty',track:'service',mentor:'master-1',profession:'artisan',days:1},rations:{food:1,water:1},treasuryWage:3}]}];
 const c=rankRivalCandidates(q).candidates[0];
 assert.equal(c.action.kind,'sect-duty');assert.equal(c.action.track,'service');assert.equal(c.action.days,7);
 assert.equal(q.world.actor.inventory.coin,82);
});
test('depleted mature rival discovers physical rescue, not fake free rest; unsafe low HP closes',async()=>{
 const q=view({actor:{energy:8,inventory:inv({coin:1})}});
 q.communalWater={allowed:true,available:8};q.gathering={prospect:['food'],deposits:[]};
 const d=await chooseRivalAction(q,{preview:async x=>x.kind==='draw-water'?{ok:true,duration:1}:{ok:false,reason:'not eligible'}});
 assert.equal(d.status,'action');assert.equal(d.action.kind,'draw-water');assert.equal(d.preview.riskAccepted,true);
 const low=structuredClone(q);low.world.actor.hp=10;
 const stopped=await chooseRivalAction(low,{preview:async x=>x.kind==='draw-water'?{ok:true,duration:1}:{ok:false}});
 assert.equal(stopped.status,'stopped');
});
test('foreign own-id-matching outcome never poisons planner cooldown',()=>{
 const q=view(),m=newRivalMemory('q');m.commits['same-id']={action:{kind:'work',profession:'artisan',days:1},day:q.day,site:loc};
 const honest=rankRivalCandidates(q,{memory:m}),injected=rankRivalCandidates({...q,recentOutcomes:[{actor:'p',requestId:'same-id',kind:'work',ok:false,reason:'private failure'}]},{memory:m});
 assert.deepEqual(injected.memory.cooldowns,honest.memory.cooldowns);
});
test('canonical reconstruction accepts current successor identity without predecessor data',()=>{
 const q=view({actor:{id:'child-7',traits:{origin:'merchant',homeSite:loc}}});
 const m=reconstructRivalMemory(q,{actor:'child-7',revision:q.revision,day:q.day,decisions:[],outcomes:[],assets:[]});
 assert.equal(m.actor,'child-7');
 assert.throws(()=>reconstructRivalMemory(q,{actor:'q',revision:q.revision,day:q.day,decisions:[],outcomes:[],assets:[]}),/does not match/);
});
test('RED sect quest: cannot afford visible hub route, work instead of wandering cheaper side village',async()=>{
 const q=view({actor:{rank:1,inventory:inv({food:1,water:1,coin:2}),skills:skills({craft:2})}});
 q.world.routes=[{to:hub,toSite:hub,days:2,kind:'local-road',name:'Centro regional'},{to:'w7-p7-r15-d0-v2',toSite:'w7-p7-r15-d0-v2',days:1,kind:'local-road',name:'Aldeia vizinha'}];
 const rank=rankRivalCandidates(q);assert.ok(!rank.candidates.some(c=>c.action.kind==='travel'&&c.action.to.endsWith('-v2')));
 const d=await chooseRivalAction(q,{preview:previewAll});assert.equal(d.action.kind,'work');
 const funded=structuredClone(q);funded.world.actor.inventory.coin=30;
 const next=await chooseRivalAction(funded,{preview:previewAll});assert.ok(next.action.kind==='basket'&&next.goal==='exploração');
});
test('RED exam preparation: sufficient reserves route into paid work, not daily one-ration top-up',async()=>{
 const q=view({actor:{rank:1,energy:46,inventory:inv({food:6,water:6,coin:47,materials:1}),skills:skills({craft:3})},projection:{day:6853}});
 q.admissions.applications=[{actor:'q',id:'application-2',institution:'sect-1',status:'scheduled',examDay:6880,examDuration:2}];
 const d=await chooseRivalAction(q,{preview:previewAll});assert.equal(d.action.kind,'work');assert.ok(d.action.days<=27);
 const candidates=rankRivalCandidates(q).candidates;assert.ok(!candidates.some(c=>c.goal==='admissão'&&c.action.kind==='basket'));
});
test('active institution application suppresses duplicate sponsor and applications',()=>{
 const q=view({actor:{rank:1,energy:46,inventory:inv({food:10,water:10,coin:50,materials:1}),skills:skills({craft:3})}});
 q.society.institutions=[{id:'sect-1',kind:'sect',status:'active',site:loc,leader:'master-1'}];q.society.localPeople=[{id:'master-1',rank:2,relation:30}];q.society.contacts={'master-1':{site:loc}};
 q.admissions.institutions=[{institution:'sect-1',mode:'sponsored',known:true}];q.admissions.sponsors=[{id:'master-1',actor:'q',institution:'sect-1',consentedAt:q.day-1}];q.admissions.demonstrations=[{mentor:'master-1',status:'completed',skill:'cultivation',attendedDays:14,lastAttendedDay:q.day-3}];
 q.admissions.applications=[{actor:'q',id:'application-2',institution:'sect-1',status:'scheduled',examDay:q.day+10,examDuration:2}];
 const cs=rankRivalCandidates(q).candidates;assert.ok(!cs.some(c=>['apply-admission','seek-sponsorship'].includes(c.action.kind)));
});
test('real exam on exact date can take bounded hunger risk rather than fabricate reschedule',async()=>{
 const q=view({actor:{rank:1,hp:100,energy:40,inventory:inv({coin:20,materials:1}),skills:skills({craft:3})}});
 q.admissions.applications=[{actor:'q',id:'application-2',status:'scheduled',examDay:q.day,examDuration:2}];
 const d=await chooseRivalAction(q,{preview:async x=>({ok:true,duration:x.kind==='take-exam'?2:x.days??1})});
 assert.equal(d.action.kind,'take-exam');assert.equal(d.preview.riskAccepted,true);
});
test('adopted earned recovery is an actual quoted house opportunity, not free food or private authority',async()=>{
 const q=view({actor:{energy:8,faction:'sect-1',inventory:inv({coin:1})}});
 q.society.opportunities.sectRecovery={eligible:true,sect:'sect-1',action:{kind:'sect-recovery',days:4},entitlement:{remaining:4}};
 const valid={ok:true,duration:4,sect:'sect-1',estimated:{ok:true,shortage:{food:4,water:4}}};
 const d=await chooseRivalAction(q,{preview:async x=>x.kind==='sect-recovery'?valid:{ok:false,reason:'no means'}});
 assert.deepEqual(d.action,{kind:'sect-recovery',days:4});
 const rejected=await chooseRivalAction(q,{preview:async x=>x.kind==='sect-recovery'?{...valid,sect:'other'}:{ok:false,reason:'no means'}});
 assert.equal(rejected.status,'stopped');
 q.society.opportunities.sectRecovery.eligible=false;
 assert.ok(!rankRivalCandidates(q).candidates.some(c=>c.action.kind==='sect-recovery'));
});
test('rival response is grounded in local received offer, not identity or hidden opponent state',async()=>{
 const q=view({actor:{rank:2,energy:70,skills:skills({combat:3}),inventory:inv({food:8,water:8,coin:20})}});
 q.world.age=20;q.world.actors=[{id:'p',rank:1,relation:-9}];
 q.progression.contests=[{id:'rivalry-1',to:'q',from:'p',status:'offered',expiry:q.day+7,site:loc,discipline:'body',stake:'hostile'}];
 const d=await chooseRivalAction(q,{preview:previewAll});assert.deepEqual(d.action,{kind:'respond-rivalry',offer:'rivalry-1',stance:'engage'});
 q.world.actors[0].relation=0;
 const w=await chooseRivalAction(q,{preview:previewAll});assert.equal(w.action.stance,'withdraw');
 q.world.actors=[];assert.ok(!rankRivalCandidates(q).candidates.some(c=>c.action.kind==='respond-rivalry'));
 q.world.actors=[{id:'p',rank:1,relation:-9}];q.progression.contests=[];
 assert.ok(!rankRivalCandidates(q).candidates.some(c=>['respond-rivalry','offer-rivalry'].includes(c.action.kind)));
});
test('projected local mentor eligibility is independent of original or successor controller identity',()=>{
 const q=view({actor:{rank:1,inventory:inv({food:10,water:10,coin:100})}});
 const talkFor=person=>{q.society.localPeople=[person];return rankRivalCandidates(q).candidates.find(c=>c.goal==='mentoria'&&c.action.kind==='talk');};
 const orig=talkFor({id:'p',rank:2,relation:5}),successor=talkFor({id:'child-17',rank:2,relation:5});
 assert.ok(orig&&successor);assert.equal(orig.score,successor.score);assert.equal(orig.action.target,'p');assert.equal(successor.action.target,'child-17');
 q.society.localPeople=[];assert.ok(!rankRivalCandidates(q).candidates.some(c=>c.action.target==='p'||c.action.target==='child-17'));
});
