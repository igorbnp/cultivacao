import {createHash} from 'node:crypto';
import test from 'node:test';import assert from 'node:assert/strict';
import {makeMacroWorld} from '../fixtures/macro-scenario.mjs';import {createCampaign}from './integral-engine.mjs';import {totals,populationTotal}from './integral-world.mjs';import {siteFor}from './integral-locality.mjs';import {resourceLedgerDelta,populationLedgerDelta}from './integral-wide-ledger.mjs';import {prepareClanNeeds,projectClans}from './integral-clans.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function rehash(s){const {journal,initialHash,stateHash,...body}=s;s.stateHash=hash(body);const r=journal.at(-1);r.stateHash=s.stateHash;const {recordHash,...rest}=r;r.recordHash=hash(rest);return s;}
const setup=()=>makeMacroWorld({namedPerClan:128,targetAffiliates:2000000}).world;
const game=w=>createCampaign({world:w,prologueYears:0,ruleset:'dynasty-livelihood-clans-v1',wideLedger:true});
function go(g,slot,x,id){const c=g.controller(slot),v=c.view(),pre=c.preview(x);assert.ok(pre.ok,JSON.stringify(pre));const r=c.submit(x,v.revision,id);assert.ok(r.ok,r.reason);return r;}
function pair(g,x,d,id){go(g,'p',x,id+'-p');go(g,'q',{kind:'rest',days:d},id+'-q');assert.equal(g.summary().day,d);}
const mentor='master-w0-p7';
function led(before,after){const a=totals(before),b=totals(after);for(const k of Object.keys(a))assert.equal(BigInt(b[k]-a[k]),resourceLedgerDelta(before.metrics,after.metrics,k),k);assert.equal(BigInt(populationTotal(after)-populationTotal(before)),populationLedgerDelta(before.metrics,after.metrics));}
test('ordinary essential mentor paid physical ration and weekly coin; no extra NPC job',()=>{
 const w=setup(),g=game(w),before=g.save().world,old=before.actors[mentor],branch=Object.values(before.clans.branches).find(b=>b.site===old.site&&b.clan===old.faction);
 pair(g,{kind:'rest',days:7},7,'paid');const after=g.save().world,a=after.actors[mentor],b=after.clans.branches[branch.id];
 assert.equal(a.traits.clanDutyDay,7);assert.equal(a.hp,old.hp);assert.equal(a.inventory.food,old.inventory.food);assert.equal(a.inventory.water,old.inventory.water);assert.equal(a.inventory.coin,old.inventory.coin+1);assert.equal(a.traits.workDays??0,old.traits.workDays??0);assert.equal(a.energy,old.energy-7);assert.equal(b.metrics.rationsPaid,b.metrics.dutyDays+b.metrics.restDays);assert.ok(b.metrics.teacherDays<=b.metrics.dutyDays);led(before,after);
});
test('actual demonstration occupies mentor; no branch extra duty, no duplicated independent labor',()=>{
 const g=game(setup()),before=g.save().world,m=before.actors[mentor];
 pair(g,{kind:'demonstrate-skill',mentor,skill:'cultivation',days:2},2,'demo');const after=g.save().world,a=after.actors[mentor];
 assert.equal(g.controller('p').view().recentOutcomes.at(-1).result.type,'demonstration-completed');assert.notEqual(a.traits.clanDutyDay,2);assert.equal(a.traits.workDays??0,m.traits.workDays??0);const b=Object.values(after.clans.branches).find(b=>b.clan===m.faction&&b.site===m.site);assert.equal(b.metrics.teachingSupportFood,0);assert.equal(b.metrics.teachingSupportWater,0);
 led(before,after);
});
test('actual essential mentor with branch supplies but no own/sect/communal ration during authorized demonstration: deficit-only paid support',()=>{
 const w=setup(),p=w.actors.p,m=w.actors[mentor],site=siteFor(w,m),t=w.society.institutions[m.faction];
 for(const k of ['food','water','coin']){p.inventory[k]+=m.inventory[k];m.inventory[k]=0;}
 for(const k of ['food','water']){p.inventory[k]+=t.treasury[k];t.treasury[k]=0;const reserve=site.population*7;p.inventory[k]+=site.stock[k]-reserve;site.stock[k]=reserve;}
 const g=game(w),before=g.save().world,branch=Object.values(before.clans.branches).find(b=>b.site===m.site&&b.clan===m.faction);
 assert.ok(branch.stock.food>100&&branch.stock.water>100);go(g,'p',{kind:'demonstrate-skill',mentor,skill:'cultivation',days:7},'starved-teacher-p');go(g,'q',{kind:'rest',days:7},'starved-teacher-q');
 const after=g.save().world,a=after.actors[mentor],b=after.clans.branches[branch.id];led(before,after);
 console.log(JSON.stringify({teacher:a.id,day:g.summary().day,hp:a.hp,foodMissed:a.traits.foodMissed,waterMissed:a.traits.waterMissed,clanDutyDay:a.traits.clanDutyDay??null,branchFood:b.stock.food,branchWater:b.stock.water,outcome:g.controller('p').view().recentOutcomes.at(-1).result}));
 assert.equal(g.summary().day,7);assert.equal(a.hp,100);assert.equal(g.controller('p').view().recentOutcomes.at(-1).result.type,'demonstration-completed');assert.notEqual(a.traits.clanDutyDay,7);assert.equal(b.metrics.teachingSupportFood,7);assert.equal(b.metrics.teachingSupportWater,7);
});
test('actual officer longevity death halts payroll next day; remote leader report does not change instantly',()=>{
 const w=setup(),p=w.actors.p,branch=Object.values(w.clans.branches).find(b=>b.clan===p.faction&&b.site!==p.site),officer=w.actors[branch.officer];
 const life=[82,125,190,320,550,900,1600,3000,10000];officer.bornAt=-life[officer.rank]*365;
 const g=game(w),before=g.save().world,report=g.controller('p').view().clans.branches.find(b=>b.id===branch.id);assert.equal(report.report.day,0);
 pair(g,{kind:'rest',days:1},1,'officer-death');const day1=g.save();assert.equal(day1.world.actors[officer.id].alive,false);const paid=day1.world.clans.branches[branch.id].metrics.rationsPaid;
 go(g,'p',{kind:'rest',days:2},'still-dead-p');go(g,'q',{kind:'rest',days:2},'still-dead-q');
 const after=g.save(),b=after.world.clans.branches[branch.id];assert.equal(g.summary().day,3);assert.equal(b.metrics.rationsPaid,paid);assert.deepEqual(g.controller('p').view().clans.branches.find(b=>b.id===branch.id),report);led(before,after.world);
 console.log(JSON.stringify({officer:officer.id,paidDay1:paid,paidDay3:b.metrics.rationsPaid,status:b.status,projectedReportDay:report.report.day}));
});
test('local leader replaces naturally dead officer with willing member; remote refusal and immutable predecessor history',()=>{
 const w=setup(),p=w.actors.p,b=Object.values(w.clans.branches).find(b=>b.clan===p.faction&&b.site!==p.site),old=w.actors[b.officer];
 const n=Object.values(w.actors).find(a=>a.site===b.site&&a.faction===b.clan&&a.id!==old.id&&!Object.values(w.clans.branches).some(b=>b.officer===a.id));assert.ok(n);
 const remote=game(structuredClone(w));assert.equal(remote.controller('p').preview({kind:'clan-appoint-officer',branch:b.id,officer:n.id}).ok,false);
 const site=siteFor(w,old);p.site=site.id;p.region=site.region;p.traits.homeSite=site.id;p.traits.home=site.region;w.society.contacts.p[n.id]={name:n.name,region:n.region,site:n.site,seenAt:0};w.society.contacts[n.id]??={};w.society.contacts[n.id].p={name:p.name,region:p.region,site:p.site,seenAt:0};w.society.relations[n.id+':p']=3;
 const life=[82,125,190,320,550,900,1600,3000,10000];old.bornAt=-life[old.rank]*365;
 const g=game(w),before=g.save().world;pair(g,{kind:'rest',days:1},1,'replacement-death');assert.equal(g.save().world.actors[old.id].alive,false);
 const beforeAppointment=g.save().world.clans.branches[b.id];go(g,'p',{kind:'clan-appoint-officer',branch:b.id,officer:n.id},'replace-officer-p');go(g,'q',{kind:'rest',days:1},'replace-officer-q');const after=g.save(),branch=after.world.clans.branches[b.id];
 assert.equal(branch.officer,n.id);assert.equal(branch.officerHistory[0].actor,old.id);assert.equal(branch.officerHistory.at(-1).actor,n.id); assert.deepEqual(branch.affiliates,beforeAppointment.affiliates);assert.deepEqual(branch.cultivators,beforeAppointment.cultivators);led(before,after.world);assert.deepEqual(createCampaign({save:after}).save(),after);const forged=structuredClone(after);forged.world.clans.branches[b.id].officerHistory.at(-1).by='q';assert.throws(()=>createCampaign({save:rehash(forged)}),/Invalid save/);console.log({old:old.id,new:n.id,history:branch.officerHistory});
});
test('all-feature scheduler reserves actual mentor against clan payroll and NPC own labor',()=>{
 const w=setup(),p=w.actors.p,m=w.actors[mentor],site=siteFor(w,m),t=w.society.institutions[m.faction];
 for(const k of ['food','water','coin']){p.inventory[k]+=m.inventory[k];m.inventory[k]=0;}
 for(const k of ['food','water']){p.inventory[k]+=t.treasury[k];t.treasury[k]=0;const reserve=site.population*7;p.inventory[k]+=site.stock[k]-reserve;site.stock[k]=reserve;}
 const g=createCampaign({world:w,prologueYears:0,ruleset:'dynasty-livelihood-clans-v1',wideLedger:true,creative:true,culturePractice:true,mystery:true,npcAmbitions:true}),before=g.save().world,branch=Object.values(before.clans.branches).find(b=>b.site===m.site&&b.clan===m.faction);
 pair(g,{kind:'demonstrate-skill',mentor,skill:'cultivation',days:7},7,'all-feature-mentor');const after=g.save().world,a=after.actors[mentor],b=after.clans.branches[branch.id];
 assert.equal(a.hp,100);assert.equal(g.controller('p').view().recentOutcomes.at(-1).result.type,'demonstration-completed');assert.notEqual(a.traits.clanDutyDay,7);assert.equal(b.metrics.teachingSupportFood,7);assert.equal(b.metrics.teachingSupportWater,7);assert.ok(!Object.values(after.society.npcAmbitions.tasks).some(t=>t.actor===mentor||t.target===mentor));led(before,after);assert.equal(createCampaign({saveJSON:g.saveJSON()}).saveJSON(),g.saveJSON());
});
