import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
const dir=new URL('./',import.meta.url).href;
const {createCampaign}=await import(dir+'integral-engine.mjs');
const {createWorld,totals,populationTotal}=await import(dir+'integral-world.mjs');
const {initSociety}=await import(dir+'integral-society.mjs');
const {siteFor,reconcileLocality}=await import(dir+'integral-locality.mjs');
const {LEDGER_RESOURCES,resourceLedgerDelta,populationLedgerDelta}=await import(dir+'integral-wide-ledger.mjs');
const clone=structuredClone,sha=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const sect='sect-w7-p7',mentor='master-w7-p7',craftId='guest-craft-review',studyId='guest-study-review',craftSlot='cast-000001',studySlot='cast-000002';
function fixture(seed=20270103){
 const w=createWorld({seed,genre:'xuanhuan'});initSociety(w);
 const p=w.actors.p,q=w.actors.q,m=w.actors[mentor],t=w.society.institutions[sect];p.bornAt=q.bornAt=-16*365;q.region=m.region;q.site=m.site;
 t.cultureProfile={version:1,id:'lattice-institute',genre:'xuanhuan',adoptedAt:0,source:'creation'};
 function guest(id,author,template,member){const a={...clone(template),id,name:id,inventory:{food:0,water:0,coin:0,materials:0,essence:0},traits:{...clone(template.traits),family:[],identifiedFromCohort:true,countedPopulation:true,cohort:'adult',profession:'artisan',familySupport:false},faction:member?sect:null,travel:null};delete a.mentor;a.bornAt=-25*365;a.rank=0;a.energy=100;a.hp=100;a.region=author.region;a.site=author.site;a.traits.homeSite=a.site;a.traits.home=a.region;a.skills.craft=member?1:5;a.skills.hauling=5;
 const l=siteFor(w,author);for(const [k,n]of Object.entries({food:200,water:200,coin:300,materials:60})){assert.ok(l.stock[k]>=n);l.stock[k]-=n;a.inventory[k]+=n;}w.actors[id]=a;if(member)t.members.push(id);
 w.society.contacts[author.id]??={};w.society.contacts[id]??={};w.society.contacts[author.id][id]={name:a.name,region:a.region,site:a.site,seenAt:0};w.society.contacts[id][author.id]={name:author.name,region:author.region,site:author.site,seenAt:0};w.society.relations[author.id+':'+id]=w.society.relations[id+':'+author.id]=15;return a;}
 guest(craftId,p,w.actors['p-father'],false);guest(studyId,q,w.actors['q-mother'],true);w.society.metrics.named=Object.keys(w.actors).length;
 for(const a of [p,q])for(const k of ['food','water']){siteFor(w,a).stock[k]-=250;a.inventory[k]+=250;}
 reconcileLocality(w);return w;
}
function drive(g){let n=0;const slots=['p','q',craftSlot,studySlot];function go(s,x){const c=g.controller(s),id='cross-guest-'+(++n),pre=c.preview(x);assert.ok(pre.ok,JSON.stringify({s,x,pre}));const r=c.submit(x,g.summary().revision,id);assert.ok(r.ok,JSON.stringify({s,x,r}));return {id,receipt:r.receipt};}function run(s,x){const a=go(s,x),c=g.controller(s);let steps=0;while(c.view().pending){assert.ok(++steps<50);for(const o of slots.filter(k=>k!==s)){const v=g.controller(o).view();if(v.needsDecision)go(o,{kind:'rest',days:Math.min(90,Math.max(1,c.view().pending.dueDay-v.day))});}}const out=c.view().recentOutcomes.find(x=>x.requestId===a.id);assert.ok(out?.ok,JSON.stringify({s,x,out}));return {out,id:a.id};}return {go,run};}
function conserve(a,b){const x=totals(a),y=totals(b);for(const k of LEDGER_RESOURCES)assert.equal(BigInt(y[k])-BigInt(x[k]),resourceLedgerDelta(a.metrics,b.metrics,k),k);assert.equal(BigInt(populationTotal(b))-BigInt(populationTotal(a)),populationLedgerDelta(a.metrics,b.metrics));}
function rehash(s){const {journal,initialHash,stateHash,...body}=s;s.stateHash=sha(body);let prev=initialHash;for(const r of journal){r.previousHash=prev;if(r===journal.at(-1))r.stateHash=s.stateHash;const {recordHash,...b}=r;r.recordHash=sha(b);prev=r.recordHash;}return s;}

test('actual seven-feature cast: guest-owned workshop project and guest cultural research in one canonical world',()=>{
 const w=fixture(),g=createCampaign({world:w,prologueYears:0,ruleset:'dynasty-livelihood-civic-v1',cast:true,wideLedger:true,creative:true,culturePractice:true}),d=drive(g),before=g.save().world;
 d.go('p',{kind:'enroll-cast',target:craftId});d.go('q',{kind:'enroll-cast',target:studyId});assert.equal(g.controller(craftSlot).view().world.actor.id,craftId);assert.equal(g.controller(studySlot).view().world.actor.id,studyId);
 const id=d.run(craftSlot,{kind:'open-workshop',name:'Oficina convidada',craft:'pottery',tenure:'own'}).out.result.id;
 d.run(craftSlot,{kind:'fund-workshop',workshop:id,resource:'materials',amount:20});
 const action={kind:'compose-project',workshop:id,name:'Guia do convidado',goal:'Calibrar o forno',components:[{role:'frame',amount:2},{role:'guide',amount:1}],days:10};
 let proj=d.run(craftSlot,action);if(!proj.out.result.success){d.run(craftSlot,{kind:'rest',days:12});proj=d.run(craftSlot,action);}
 assert.equal(proj.out.result.success,true);assert.equal(proj.out.actor,craftId);assert.deepEqual(proj.out.result.paid,{materials:3,essence:0});
 const offers=()=>g.controller(studySlot).view().society.opportunities.sectDuties.find(x=>x.member),offer=offers();assert.ok(offer);assert.equal(offer.culturalPractice.profile,'lattice-institute');const service={...offer.service.find(v=>v.action.profession!=='miner').action,days:4};d.run(studySlot,service);
 const study=d.run(studySlot,{kind:'sect-duty',track:'study',mentor,days:3});assert.equal(study.out.actor,studyId);assert.equal(study.out.result.culturalPractice.materials,3);assert.equal(study.out.result.culturalPractice.skill,'craft');
 const final=g.save(),projSource=final.journal.find(r=>r.requestId===proj.id),studySource=final.journal.find(r=>r.requestId===study.id);assert.equal(projSource.slot,craftSlot);assert.equal(studySource.slot,studySlot);assert.equal(projSource.actor,craftId);assert.equal(studySource.actor,studyId);
 assert.deepEqual(projSource.rulesetFeatures,{dynasty:1,livelihood:1,civic:1,wideLedger:1,creative:1,culturePractice:1,cast:1});
 assert.equal(final.world.enterprise.creative.projects[proj.out.result.project].actor,craftId);assert.equal(final.world.society.sectDutyRuns[JSON.stringify(study.id)].actor,studyId);conserve(before,final.world);
 const raw=g.saveJSON(),reloaded=createCampaign({saveJSON:raw});assert.equal(reloaded.saveJSON(),raw);
 assert.ok(reloaded.actorHistory(craftSlot).decisions.some(x=>x.requestId===proj.id));assert.ok(reloaded.actorHistory(studySlot).decisions.some(x=>x.requestId===study.id));assert.equal(reloaded.actorHistory('p').decisions.some(x=>x.requestId===proj.id),false);assert.equal(reloaded.actorHistory('q').decisions.some(x=>x.requestId===study.id),false);
 assert.deepEqual(reloaded.controller(studySlot).view().creative.projects,[]);assert.ok(reloaded.controller(craftSlot).view().creative.projects.some(x=>x.id===proj.out.result.project));
 const bad=clone(final);bad.world.society.sectDutyRuns[JSON.stringify(study.id)].actor='q';assert.throws(()=>createCampaign({save:rehash(bad)}),/Invalid/);
 const mutant=clone(final);mutant.world.enterprise.creative.projects[proj.out.result.project].actor='p';assert.throws(()=>createCampaign({save:rehash(mutant)}),/Invalid/);
 console.log(JSON.stringify({day:final.world.day,revision:final.revision,project:proj.out.result.type,study:study.out.result.culturalPractice,rawHash:sha(raw)}));
});

test('actual eleven-feature cast: guest-owned workshop project and guest cultural research in one canonical world',()=>{
 const w=fixture(),master=w.actors[mentor],q=w.actors.q;w.society.contacts.q[mentor]={name:master.name,region:master.region,site:master.site,seenAt:0};w.society.contacts[mentor]??={};w.society.contacts[mentor].q={name:q.name,region:q.region,site:q.site,seenAt:0};const g=createCampaign({world:w,prologueYears:0,ruleset:'dynasty-livelihood-civic-v1',cast:true,wideLedger:true,creative:true,culturePractice:true,mystery:true,npcAmbitions:true,regional:true,clans:true}),d=drive(g),before=g.save().world;
 d.go('p',{kind:'enroll-cast',target:craftId});d.go('q',{kind:'enroll-cast',target:studyId});assert.equal(g.controller(craftSlot).view().world.actor.id,craftId);assert.equal(g.controller(studySlot).view().world.actor.id,studyId);
 const id=d.run(craftSlot,{kind:'open-workshop',name:'Oficina convidada',craft:'pottery',tenure:'own'}).out.result.id;
 d.run(craftSlot,{kind:'fund-workshop',workshop:id,resource:'materials',amount:20});
 const action={kind:'compose-project',workshop:id,name:'Guia do convidado',goal:'Calibrar o forno',components:[{role:'frame',amount:2},{role:'guide',amount:1}],days:10};
 let proj=d.run(craftSlot,action);if(!proj.out.result.success){d.run(craftSlot,{kind:'rest',days:12});proj=d.run(craftSlot,action);}
 assert.equal(proj.out.result.success,true);assert.equal(proj.out.actor,craftId);assert.deepEqual(proj.out.result.paid,{materials:3,essence:0});
 const offers=()=>g.controller(studySlot).view().society.opportunities.sectDuties.find(x=>x.member),offer=offers();assert.ok(offer);assert.equal(offer.culturalPractice.profile,'lattice-institute');const service={...offer.service.find(v=>v.action.profession!=='miner').action,days:4};let waits=0;while(!g.controller(studySlot).preview(service).ok){if(waits===0){assert.equal(g.controller('q').preview({kind:'enroll-cast',target:mentor}).ok,false);}assert.ok(++waits<25,'Actual mentor never became available');d.run(studySlot,{kind:'rest',days:2});}assert.ok(waits>0,'Observed active NPC occupation');d.run(studySlot,service);
 const studyAction={kind:'sect-duty',track:'study',mentor,days:3};while(!g.controller(studySlot).preview(studyAction).ok){assert.ok(++waits<35,'Actual mentor occupation blocked study');d.run(studySlot,{kind:'rest',days:2});}const study=d.run(studySlot,studyAction);assert.equal(study.out.actor,studyId);assert.equal(study.out.result.culturalPractice.materials,3);assert.equal(study.out.result.culturalPractice.skill,'craft');
 const final=g.save(),projSource=final.journal.find(r=>r.requestId===proj.id),studySource=final.journal.find(r=>r.requestId===study.id);assert.equal(projSource.slot,craftSlot);assert.equal(studySource.slot,studySlot);assert.equal(projSource.actor,craftId);assert.equal(studySource.actor,studyId);
 assert.deepEqual(projSource.rulesetFeatures,{dynasty:1,livelihood:1,civic:1,wideLedger:1,creative:1,culturePractice:1,regional:1,npcAmbitions:1,mystery:1,clans:1,cast:1});
 assert.equal(final.world.enterprise.creative.projects[proj.out.result.project].actor,craftId);assert.equal(final.world.society.sectDutyRuns[JSON.stringify(study.id)].actor,studyId);conserve(before,final.world);
 const raw=g.saveJSON(),reloaded=createCampaign({saveJSON:raw});assert.equal(reloaded.saveJSON(),raw);
 assert.ok(reloaded.actorHistory(craftSlot).decisions.some(x=>x.requestId===proj.id));assert.ok(reloaded.actorHistory(studySlot).decisions.some(x=>x.requestId===study.id));assert.equal(reloaded.actorHistory('p').decisions.some(x=>x.requestId===proj.id),false);assert.equal(reloaded.actorHistory('q').decisions.some(x=>x.requestId===study.id),false);
 assert.deepEqual(reloaded.controller(studySlot).view().creative.projects,[]);assert.ok(reloaded.controller(craftSlot).view().creative.projects.some(x=>x.id===proj.out.result.project));
 const bad=clone(final);bad.world.society.sectDutyRuns[JSON.stringify(study.id)].actor='q';assert.throws(()=>createCampaign({save:rehash(bad)}),/Invalid/);
 const mutant=clone(final);mutant.world.enterprise.creative.projects[proj.out.result.project].actor='p';assert.throws(()=>createCampaign({save:rehash(mutant)}),/Invalid/);
 console.log(JSON.stringify({day:final.world.day,revision:final.revision,project:proj.out.result.type,study:study.out.result.culturalPractice,rawHash:sha(raw)}));
});
test('all-feature guests investigate their own physical site and cannot enroll an exclusively reserved NPC',()=>{
 const w=fixture(3),a=w.actors[craftId],p=w.actors.p,n=w.actors['p-father'];w.society.contacts[a.id][n.id]={name:n.name,region:n.region,site:n.site,seenAt:0};w.society.contacts[n.id]??={};w.society.contacts[n.id][a.id]={name:a.name,region:a.region,site:a.site,seenAt:0};const g=createCampaign({world:w,prologueYears:0,ruleset:'dynasty-livelihood-civic-v1',cast:true,wideLedger:true,creative:true,culturePractice:true,mystery:true,npcAmbitions:true,regional:true,clans:true}),d=drive(g),before=g.save().world;
 d.go('p',{kind:'enroll-cast',target:craftId});d.go('q',{kind:'enroll-cast',target:studyId});d.go('p',{kind:'talk',target:n.id,topic:'Compartilhamos esta responsabilidade local'});assert.equal(g.controller(craftSlot).preview({kind:'enroll-cast',target:n.id}).ok,false);for(const slot of ['q',craftSlot,studySlot])d.go(slot,{kind:'rest',days:1});
 const guest=g.controller(craftSlot),hub=guest.view().world.routes.find(r=>r.toSite?.endsWith('-d0-v0')&&r.toSite.startsWith(guest.view().world.actor.region));assert.ok(hub,JSON.stringify(guest.view().world.routes));d.run(craftSlot,{kind:'travel',to:hub.toSite});const r=d.run(craftSlot,{kind:'survey-ruins'});assert.ok(['ruin-discovered','ruin-surveyed'].includes(r.out.result.type),JSON.stringify(r.out.result));assert.ok(guest.view().mystery.cases.length);assert.equal(g.controller('p').view().mystery.cases.length,0);assert.equal(g.actorHistory('p').decisions.some(v=>v.requestId===r.id),false);conserve(before,g.save().world);assert.equal(createCampaign({saveJSON:g.saveJSON()}).saveJSON(),g.saveJSON());
});
