import test from 'node:test';import assert from 'node:assert/strict';
import {createCampaign} from './integral-engine.mjs';
import {createWorld,totals,populationTotal} from './integral-world.mjs';
import {initSociety} from './integral-society.mjs';
import {ensureActorSite,siteFor} from './integral-locality.mjs';
import {resourceLedgerDelta,populationLedgerDelta,LEDGER_RESOURCES} from './integral-wide-ledger.mjs';
const ruleset='dynasty-livelihood-civic-v1',features={ruleset,creative:true,culturePractice:true,mystery:true,wideLedger:true};
function adult(w,a,goods={coin:300,materials:60,food:400,water:400}){const h=w.locality.sites[a.traits.homeSite];if(a.traits.cohort==='child'){h.cohorts.child--;h.cohorts.adult++;a.traits.cohort='adult';}a.bornAt=-16*365;a.traits.familySupport=false;const l=siteFor(w,a);for(const [k,n]of Object.entries(goods)){assert.ok(l.stock[k]>=n);l.stock[k]-=n;a.inventory[k]+=n;}}
function contact(w,a,b){w.society.contacts[a.id]??={};w.society.contacts[a.id][b.id]={name:b.name,region:b.region,site:b.site,seenAt:w.day};w.society.relations[a.id+':'+b.id]=Math.max(15,w.society.relations[a.id+':'+b.id]??0);}
let seq=0;function drive(g,tag){function go(s,x){const c=g.controller(s),pre=c.preview(x);assert.ok(pre.ok,JSON.stringify({s,x,pre,day:c.view().day}));const id=tag+'-'+(++seq),r=c.submit(x,g.summary().revision,id);assert.ok(r.ok,JSON.stringify({s,x,r}));return {id,r};}function run(s,x){const a=go(s,x),c=g.controller(s),other=s==='p'?'q':'p';let steps=0;while(c.view().pending){assert.ok(++steps<50);const v=g.controller(other).view();assert.ok(v.needsDecision);go(other,{kind:'live',days:Math.max(1,Math.min(90,c.view().pending.dueDay-v.day))});}const out=c.view().recentOutcomes.find(o=>o.requestId===a.id);assert.ok(out?.ok,JSON.stringify({s,x,out}));return {id:a.id,result:out.result};}function day(days=1){for(const s of ['p','q'])go(s,{kind:'live',days});}return {go,run,day};}
function exactLedger(a,b){const x=totals(a),y=totals(b);for(const k of LEDGER_RESOURCES??Object.keys(x))assert.equal(BigInt(y[k])-BigInt(x[k]),resourceLedgerDelta(a.metrics,b.metrics,k),k);assert.equal(BigInt(populationTotal(b))-BigInt(populationTotal(a)),populationLedgerDelta(a.metrics,b.metrics));}
function deny(g,s,x,id){const raw=g.saveJSON(),c=g.controller(s);assert.equal(c.preview(x).ok,false,JSON.stringify({s,x,preview:c.preview(x)}));assert.equal(c.submit(x,g.summary().revision,id).ok,false);assert.equal(g.saveJSON(),raw);}
test('future actual examination schedule reserves only overlapping interval, not earlier local work',{timeout:120000},()=>{
 const w=createWorld({seed:20270103,genre:'xianxia'});initSociety(w);const p=w.actors.p,q=w.actors.q,m=w.actors['master-w7-p7'];for(const a of [p,q]){a.region=m.region;ensureActorSite(w,a,m.site);adult(w,a,{coin:350,food:400,water:400,materials:30});contact(w,a,m);contact(w,m,a);}
 const g=createCampaign({world:w,prologueYears:0,...features}),d=drive(g,'exam-origin'),id='sect-w7-p7',mentor=m.id,before=g.save().world;
 d.run('q',{kind:'talk',target:mentor,topic:'Apresentar prática e conhecer a casa'});d.run('q',{kind:'inquire-admission',institution:id});
 d.run('q',{kind:'demonstrate-skill',mentor,skill:'cultivation',days:14});d.run('q',{kind:'demonstrate-skill',mentor,skill:'cultivation',days:14});
 d.run('q',{kind:'seek-sponsorship',institution:id,sponsor:mentor,tier:'outer'});d.run('q',{kind:'rest',days:2});
 const app=d.run('q',{kind:'apply-admission',institution:id,tier:'outer',route:'recommendation'}).result;assert.equal(app.type,'application-filed');assert.ok(app.examDay>g.summary().day+3);const scheduled=g.save().world.admissions.applications[app.application],examiner=scheduled.examiner;assert.ok(examiner);assert.equal(g.save().world.actors[examiner].site,g.controller('p').view().world.actor.site);d.run('p',{kind:'talk',target:examiner,topic:'Conhecer o examinador local antes da data'});
 while(g.summary().day<app.examDay-2)d.day(Math.min(90,app.examDay-2-g.summary().day));
 const raw=g.saveJSON(),old=createCampaign({saveJSON:raw}),cross={kind:'demonstrate-skill',mentor:examiner,skill:'cultivation',days:7},short={kind:'talk',target:examiner,topic:'Uma pergunta antes da prova'};
 assert.ok(old.controller('p').preview(short).ok,JSON.stringify(old.controller('p').preview(short)));assert.ok(old.controller('p').preview(cross).ok,JSON.stringify(old.controller('p').preview(cross)));
 // Same applicant/mentor is a real future reservation; the long action overlaps it.
 const upgraded=createCampaign({saveJSON:raw,npcAmbitions:true}),e=drive(upgraded,'exam-npc');
 assert.equal(upgraded.saveJSON(),raw);assert.ok(upgraded.controller('p').preview(short).ok,JSON.stringify(upgraded.controller('p').preview(short)));deny(upgraded,'p',cross,'deny-cross-exam');
 e.run('p',short);assert.equal(upgraded.summary().day,app.examDay-1);e.day(1);assert.equal(upgraded.summary().day,app.examDay);
 const exam={kind:'take-exam',application:app.application},pre=upgraded.controller('q').preview(exam);assert.ok(pre.ok,JSON.stringify(pre));e.go('q',exam);deny(upgraded,'p',short,'deny-current-exam');e.go('p',{kind:'live',days:app.examDuration});
 const result=upgraded.controller('q').view().recentOutcomes.at(-1).result;assert.equal(result.attendedDays,app.examDuration);const final=upgraded.save().world;
 const tasks=Object.values(final.society.npcAmbitions.tasks).filter(t=>t.actor===examiner||t.target===examiner);assert.equal(tasks.some(t=>t.startDay<app.examDay+app.examDuration&&(t.endedAt??t.dueDay)>app.examDay),false);
 exactLedger(before,final);assert.equal(createCampaign({saveJSON:upgraded.saveJSON()}).saveJSON(),upgraded.saveJSON());console.log(JSON.stringify({examDay:app.examDay,examiner,duration:app.examDuration,shortActual:true,examAttended:result.attendedDays,result:result.type}));
});

