import assert from 'node:assert/strict';import test from 'node:test';
import {createCampaign} from './integral-engine.mjs';
import {createWorld,totals,populationTotal} from './integral-world.mjs';
import {initSociety} from './integral-society.mjs';
import {ensureActorSite,hubSiteId,siteFor} from './integral-locality.mjs';
import {resourceLedgerDelta,populationLedgerDelta} from './integral-wide-ledger.mjs';
import {taskParticipants,scheduledAdmissionIndex,overlapsSchedule} from './integral-occupations.mjs';
test('actual queued witness and hire contract conflict in both orders across all eight integrated features, with exact ledgers',()=>{
const w=createWorld({seed:3,genre:'xianxia'});initSociety(w);
for(const id of ['p','q']){const a=w.actors[id],home=w.locality.sites[a.traits.homeSite];home.cohorts.child--;home.cohorts.adult++;a.traits.cohort='adult';a.bornAt=-16*365;a.traits.familySupport=false;if(id==='q'){a.region=w.actors.p.region;ensureActorSite(w,a,hubSiteId(a.region));}for(const [k,n]of Object.entries({coin:150,materials:30,food:400,water:400})){siteFor(w,a).stock[k]-=n;a.inventory[k]+=n;}}
const ruleset='integrated',g=createCampaign({world:w,prologueYears:0,ruleset,mystery:true,wideLedger:true}),initial=g.save().world;
let n=0;
function driver(game,tag){const go=(slot,x)=>{const c=game.controller(slot),pre=c.preview(x);assert.ok(pre.ok,JSON.stringify({slot,x,pre}));const id=tag+'-'+(++n),r=c.submit(x,c.view().revision,id);assert.ok(r.ok,r.reason);return {id,r};};function act(slot,x){const {id}=go(slot,x),c=game.controller(slot),other=slot==='p'?'q':'p';while(c.view().pending){const v=c.view(),o=game.controller(other);assert.ok(o.view().needsDecision);go(other,{kind:'live',days:v.pending.dueDay-v.day});}return c.view().recentOutcomes.find(v=>v.requestId===id);}return {go,act};}
const p=g.controller('p'),q=g.controller('q'),d=driver(g,'cross-origin');d.act('p',{kind:'travel',to:hubSiteId(p.view().world.region.id)});const found=d.act('p',{kind:'survey-ruins'}).result,lead=found.leads[0].site;d.act('p',{kind:'travel',to:lead});d.act('q',{kind:'travel',to:lead});
const sought=d.act('p',{kind:'seek',role:'farmer'}).result,witness=sought.matches.find(x=>x.profession==='farmer');assert.ok(witness);d.act('p',{kind:'talk',target:witness.id,topic:'Examinar o marco juntos'});d.act('q',{kind:'seek',role:'farmer'});d.act('q',{kind:'talk',target:witness.id,topic:'Proposta de trabalho remunerado'});
let day=g.summary().day,wait=(7-((day+1)%7))%7;if(wait)d.act('p',{kind:'live',days:wait});
const interview={kind:'interview-witness',case:found.case,witness:witness.id},contract={kind:'contract',target:witness.id,profession:'farmer',days:3,coinPerDay:5},checkpoint=g.saveJSON(),old=g.save().world.actors[witness.id];assert.ok(p.preview(interview).ok);assert.ok(q.preview(contract).ok,JSON.stringify(q.preview(contract)));
const a=createCampaign({saveJSON:checkpoint,npcAmbitions:true,creative:true,culturePractice:true,ruleset:'dynasty-livelihood-civic-v1'}),aD=driver(a,'witness-first');aD.go('p',interview);let raw=a.saveJSON(),reject=a.controller('q').preview(contract);assert.equal(reject.ok,false,JSON.stringify(reject));assert.equal(a.controller('q').submit(contract,a.summary().revision,'conflicting-worker').ok,false);assert.equal(a.saveJSON(),raw);aD.go('q',{kind:'live',days:1});const after=a.save().world.actors[witness.id];assert.equal(after.energy,old.energy-1);assert.equal(after.traits.workDays,old.traits.workDays);assert.equal(after.inventory.coin,old.inventory.coin);assert.equal(a.controller('p').view().recentOutcomes.at(-1).result.type,'ruin-witness-report');
const b=createCampaign({saveJSON:checkpoint,npcAmbitions:true,creative:true,culturePractice:true,ruleset:'dynasty-livelihood-civic-v1'}),bD=driver(b,'contract-first');const hired=bD.act('q',contract).result;assert.equal(hired.type,'contract-signed');assert.ok(!b.controller('p').preview(interview).ok);raw=b.saveJSON();assert.equal(b.controller('p').submit(interview,b.summary().revision,'conflicting-witness').ok,false);assert.equal(b.saveJSON(),raw);bD.act('p',{kind:'live',days:3});const c=b.save().world.society.contracts[hired.contract];assert.equal(c.worked,3);assert.equal(c.status,'complete');assert.ok(b.controller('p').preview(interview).ok);assert.equal(bD.act('p',interview).result.type,'ruin-witness-report');
for(const game of [a,b]){const end=game.save().world;for(const k of Object.keys(totals(initial)))assert.equal(BigInt(totals(end)[k])-BigInt(totals(initial)[k]),resourceLedgerDelta(initial.metrics,end.metrics,k));assert.equal(BigInt(populationTotal(end))-BigInt(populationTotal(initial)),populationLedgerDelta(initial.metrics,end.metrics));assert.equal(createCampaign({saveJSON:game.saveJSON()}).saveJSON(),game.saveJSON());}
console.log(JSON.stringify({witness:witness.id,day:day+wait+1,first:{pre:old.energy,post:after.energy,wages:after.inventory.coin-old.inventory.coin},second:{contract:hired.contract,paidDays:c.worked,status:c.status},exact:true}));

});
test('a remote courier recipient is not a physical participant; scheduled exam interval is exact',()=>{
 const s={day:10,actors:{npc:{}},society:{institutions:{}},admissions:{applications:{exam:{status:'scheduled',examiner:'npc',actor:'p',examDay:15,examDuration:3}}}};
 assert.deepEqual(taskParticipants(s,{kind:'dispatch-courier',target:'npc'},{ok:true,duration:3}),[]);
 assert.deepEqual(taskParticipants(s,{kind:'interview-witness',witness:'npc'},{ok:true,witness:'npc'}),[{actor:'npc',role:'witness',mode:'exclusive'}]);
 const index=scheduledAdmissionIndex(s);assert.equal(overlapsSchedule(index,['npc'],11,15),false);assert.equal(overlapsSchedule(index,['npc'],14,16),true);assert.equal(overlapsSchedule(index,['npc'],19,20),false);
});
