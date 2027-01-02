import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createWorld,totals,populationTotal} from './integral-world.mjs';
import {initSociety} from './integral-society.mjs';
import {siteFor} from './integral-locality.mjs';
import {createCampaign} from './integral-engine.mjs';
import {validateAdmissions} from './integral-admissions.mjs';
const id='sect-w7-p7',mentor='master-w7-p7';
function setup(){const s=createWorld({seed:20270103,genre:'xianxia'});initSociety(s);const q=s.actors.q,m=s.actors[mentor];q.region=m.region;q.site=m.site;for(const a of [s.actors.p,q]){a.bornAt=-16*365;const st=siteFor(s,a);for(const [k,n] of Object.entries({coin:350,food:250,water:250,materials:20})){assert.ok(st.stock[k]>=n);st.stock[k]-=n;a.inventory[k]+=n;}}return s;}
function driver(g){let i=0;const action=(aid,x)=>{const c=g.controller(aid),v=c.view(),pre=c.preview(x);assert.ok(pre.ok,JSON.stringify({x,pre}));const r=c.submit(x,v.revision,'integrated-admission-'+(++i));assert.ok(r.ok,JSON.stringify({x,r}));return r;};function q(x){action('q',x);while(g.controller('q').view().pending){let p=g.controller('p').view();assert.ok(p.needsDecision);const remaining=g.controller('q').view().pending.dueDay-p.day;action('p',{kind:'rest',days:Math.min(remaining,90)});}return g.controller('q').view().recentOutcomes.at(-1).result;}return {action,q};}
function ledger(s){const before=totals(s);return Object.fromEntries(Object.keys(before).map(k=>[k,BigInt(before[k])-BigInt(s.metrics.created[k])+BigInt(s.metrics.consumed[k])+BigInt(s.metrics.lost[k])]));}
const wideLedger=process.env.CULTIVACAO_WIDE_LEDGER==='1';
test('actual scheduler: explicit encounter, informed culture and mentorship offer, physical attendance, recommendation exam and consensual place',()=>{
 const world=setup(),old=ledger(world),pop=BigInt(populationTotal(world))-BigInt(world.metrics.births)+BigInt(world.metrics.deaths), g=createCampaign({world,genre:'xianxia',prologueYears:0,ruleset:'integrated',wideLedger}),v=()=>g.controller('q').view(),d=driver(g),deny=x=>{const before=g.save().stateHash;assert.equal(g.controller('q').preview(x).ok,false,JSON.stringify(x));assert.equal(g.save().stateHash,before);};
 deny({kind:'send',target:mentor,text:'atalho legado'});deny({kind:'join-sect',sect:id});deny({kind:'study',skill:'cultivation',mentor});deny({kind:'learn-method',mentor,discipline:'spirit',name:'fake'});deny({kind:'request-mentor',mentor,skill:'cultivation',days:14,transmission:'foundations'});deny({kind:'inquire-admission',institution:id});
 assert.equal(v().admissions.institutions[0].identity,null);assert.ok(v().society.opportunities.sectDuties.every(x=>!x.admission));
 const intro=d.q({kind:'talk',target:mentor,topic:'Quero apresentar minha prática e conhecer a casa'});assert.equal(intro.type,'talked');
 const info=d.q({kind:'inquire-admission',institution:id});assert.equal(info.type,'admission-inquired');assert.equal(info.mode,'periodic');assert.equal(v().admissions.institutions[0].intervalYears,5);
 deny({kind:'seek-sponsorship',institution:id,sponsor:mentor,tier:'outer'});
 assert.equal(d.q({kind:'demonstrate-skill',mentor,skill:'cultivation',days:14}).type,'demonstration-completed');
 assert.equal(d.q({kind:'demonstrate-skill',mentor,skill:'cultivation',days:14}).type,'demonstration-completed');
 assert.ok(v().admissions.demonstrations[0].attendedDays===14);
 assert.equal(d.q({kind:'seek-sponsorship',institution:id,sponsor:mentor,tier:'outer'}).type,'sponsorship-granted');
 d.q({kind:'rest',days:2});
 const app=d.q({kind:'apply-admission',institution:id,tier:'outer',route:'recommendation'});assert.equal(app.type,'application-filed');assert.equal(v().society.membership,null);
 deny({kind:'take-exam',application:app.application});
 d.q({kind:'rest',days:app.examDay-v().day});assert.equal(v().day,app.examDay);
 const ex=d.q({kind:'take-exam',application:app.application});assert.equal(ex.attendedDays,app.examDuration);assert.equal(ex.type,'exam-passed',JSON.stringify(ex));
 assert.equal(v().society.membership,null);
 {const r=v().admissions.seats.find(x=>x.status==='reserved');assert.ok(r);assert.equal(d.q({kind:'accept-admission',seat:r.id}).type,'admitted');assert.equal(v().society.membership,id);assert.equal(v().admissions.credentials[0].tier,'outer');deny({kind:'accept-admission',seat:r.id});}
 // Newly admitted member actually performs 7 days of useful work and 7 days of study.
 const beforeDuty=v().society.opportunities.sectDuties.find(o=>o.sect===id&&o.member);assert.ok(beforeDuty?.service?.length);assert.equal(beforeDuty.credit,0);assert.equal(beforeDuty.study,null);
 const duty=beforeDuty.service[0].action,service=d.q({...duty,days:7});assert.equal(service.type,'sect-duty-completed',JSON.stringify(service));assert.equal(service.days,7);assert.equal(service.creditChange,7);
 const available=v().society.opportunities.sectDuties.find(o=>o.sect===id);assert.ok(available.study,JSON.stringify(available));const supported=d.q({...available.study.action,days:7});assert.equal(supported.type,'sect-duty-completed',JSON.stringify(supported));assert.equal(supported.days,7);assert.equal(supported.creditChange,-7);assert.equal(v().society.opportunities.sectDuties.find(o=>o.sect===id).credit,0);
 // Mentorship has separate actual offer + acceptance; no automatic rank.
 const before=v().world.actor.skills.cultivation;
 const request=d.q({kind:'request-mentor',mentor,skill:'cultivation',days:14,transmission:'foundations'});assert.equal(request.type,'mentor-offered');assert.equal(v().world.actor.skills.cultivation,before);
 const study=d.q({kind:'accept-mentor',offer:request.offer});assert.equal(study.type,'mentorship-completed');assert.equal(study.days,14);assert.equal(study.coinPaid,28);assert.equal(v().world.actor.skills.cultivation,before+1);assert.equal(v().world.actor.rank,0);
 const local=v().society.institutions.find(o=>o.id===id);assert.ok(local.treasury&&local.influence&&local.members);
 const route=v().locality.routes.find(r=>r.kind!=='world-gate');assert.ok(route);const traveled=d.q({kind:'travel',to:route.to});assert.equal(traveled.type,'arrived');const remote=v().society.institutions.find(o=>o.id===id);assert.ok(remote.notice);assert.ok(!('treasury'in remote)&&!('influence'in remote)&&!('members'in remote)&&!('leader'in remote)&&!('status'in remote));assert.match(v().admissions.institutions.find(o=>o.institution===id).notice,/Último calendário/);
 assert.equal(g.controller('p').view().admissions.applications.length,0);assert.equal(g.controller('p').view().admissions.offers.length,0);
 const save=g.save();assert.equal(validateAdmissions(save.world),true);assert.deepEqual(ledger(save.world),old);assert.equal(BigInt(populationTotal(save.world))-BigInt(save.world.metrics.births)+BigInt(save.world.metrics.deaths),pop);assert.equal(JSON.stringify(createCampaign({save,ruleset:'integrated',wideLedger}).save()),JSON.stringify(save));
});
test('exact rev242 retained on migration, no fabricated historical membership credentials',{skip:!process.env.CULTIVACAO_V6_FIXTURE},()=>{
 const raw=fs.readFileSync(process.env.CULTIVACAO_V6_FIXTURE,'utf8'),save=JSON.parse(raw),g=createCampaign({save,ruleset:'integrated',wideLedger});assert.equal(JSON.stringify(g.save()),raw);assert.equal(g.controller('q').view().society.membership,'sect-w7-p7');assert.deepEqual(g.controller('q').view().admissions.credentials,[]);assert.equal(JSON.stringify(g.save()),raw);
 const a=g.controller('q'),r=a.submit({kind:'inquire-admission',institution:id},242,'actual-migration-q');assert.ok(r.ok,r.reason);const b=g.controller('p'),r2=b.submit({kind:'rest',days:1},243,'actual-migration-p');assert.ok(r2.ok,r2.reason);
 const now=g.save();assert.deepEqual(now.journal.slice(0,242),save.journal);assert.equal(now.journal[242].previousHash,save.journal.at(-1).recordHash);assert.equal(now.journal[242].actionSchema,wideLedger?13:7);assert.deepEqual(g.controller('q').view().admissions.credentials,[]);assert.equal(now.world.admissions.adoptedAt,save.world.day);assert.equal(JSON.stringify(createCampaign({save:now,ruleset:'integrated',wideLedger}).save()),JSON.stringify(now));
});

test('player-founded institution: invitation does not recruit instantly; real candidate attends exam and autonomously accepts granted place',()=>{
 const w=createWorld({seed:20270104,genre:'xianxia'});initSociety(w);const p=w.actors.p,q=w.actors.q,mentor=w.actors['q-mother'];
 for(const a of [p,q]){a.bornAt=-18*365;const st=siteFor(w,a);for(const [k,n] of Object.entries({coin:300,food:250,water:250,materials:30,essence:5})){assert.ok(st.stock[k]>=n);st.stock[k]-=n;a.inventory[k]+=n;}}
 q.rank=2;for(const k of Object.keys(mentor.skills))mentor.skills[k]=4;const old=ledger(w);
 const g=createCampaign({world:w,genre:'xianxia',prologueYears:0,ruleset:'integrated',wideLedger}),d=driver(g),v=()=>g.controller('q').view();
 const f=d.q({kind:'found-sect',name:'Casa da Semente',discipline:'spirit'});assert.equal(f.type,'founded');const sect=f.sect;
 assert.equal(g.controller('q').preview({kind:'recruit',target:mentor.id}).ok,false);assert.equal(g.controller('q').preview({kind:'invite-recruit',target:mentor.id}).ok,false);
 d.q({kind:'talk',target:mentor.id,topic:'Quero apresentar o trabalho da casa e conhecer suas responsabilidades'});
 d.q({kind:'demonstrate-skill',mentor:mentor.id,skill:'farming',days:7});d.q({kind:'donate',resource:'food',amount:20});d.q({kind:'donate',resource:'water',amount:20});d.q({kind:'donate',resource:'materials',amount:5});
 const inv=d.q({kind:'invite-recruit',target:mentor.id});assert.equal(inv.type,'recruit-application-filed',JSON.stringify(inv));assert.equal(g.save().world.actors[mentor.id].faction,null);assert.ok(v().admissions.applications.some(x=>x.id===inv.application));
 assert.equal(g.controller('q').preview({kind:'examine-recruit',application:inv.application}).ok,false);d.q({kind:'rest',days:inv.examDay-v().day});
 const ex=d.q({kind:'examine-recruit',application:inv.application});assert.equal(ex.type,'recruit-exam-assessed',JSON.stringify(ex));assert.equal(ex.attendance,inv.examDuration);assert.equal(ex.outcome,'exam-passed');assert.equal(g.save().world.actors[mentor.id].faction,null);
 const seat=d.q({kind:'grant-admission',application:inv.application});assert.equal(seat.type,'seat-granted');assert.equal(g.save().world.actors[mentor.id].faction,null);d.q({kind:'rest',days:1});assert.equal(g.save().world.actors[mentor.id].faction,sect);
 assert.equal(v().admissions.seats.find(o=>o.id===seat.seat).status,'accepted');assert.deepEqual(ledger(g.save().world),old);assert.ok(validateAdmissions(g.save().world));
});

test('ordinary apprenticeship mentor has exactly one actual daily commitment, not independent NPC work or competing paid contract',()=>{
 const w=createWorld({seed:20270112,genre:'xianxia'});initSociety(w);const a=w.actors.p,b=w.actors.q,m=w.actors['p-father'];
 a.bornAt=b.bornAt=-16*365;b.region=a.region;b.site=a.site;w.society.relations[m.id+':q']=10;w.society.contacts.q??={};w.society.contacts.q[m.id]={name:m.name,region:m.region,site:m.site,seenAt:0};
 const site=siteFor(w,a);for(const k of ['food','water','coin']){site.stock[k]+=m.inventory[k]-1;m.inventory[k]=1;}for(const t of [a,b])for(const [k,n] of Object.entries({food:20,water:20,coin:30,materials:12})){site.stock[k]-=n;t.inventory[k]+=n;}
 const start=ledger(w),g=createCampaign({world:w,genre:'xianxia',ruleset:'integrated',wideLedger,prologueYears:0}),d=driver(g);
 d.action('p',{kind:'apprentice',mentor:m.id,days:2});const revision=g.summary().revision,hash=g.save().stateHash;
 assert.equal(g.controller('q').preview({kind:'apprentice',mentor:m.id,days:2}).ok,false);assert.equal(g.controller('q').preview({kind:'contract',target:m.id,profession:'artisan',days:3,coinPerDay:3}).ok,false);assert.equal(g.summary().revision,revision);assert.equal(g.save().stateHash,hash);
 d.action('q',{kind:'rest',days:2});const now=g.save().world,receipt=g.controller('p').view().recentOutcomes.at(-1).result;assert.equal(receipt.type,'apprenticed');assert.equal(receipt.days,2);assert.equal(now.actors[m.id].energy,98);assert.equal(now.actors[m.id].traits.workDays??0,0);assert.equal(now.society.apprenticeshipMentorDay[m.id],2);assert.deepEqual(ledger(now),start);
 d.action('q',{kind:'contract',target:m.id,profession:'artisan',days:3,coinPerDay:3});d.action('p',{kind:'rest',days:1});const contract=g.controller('q').view().recentOutcomes.at(-1).result;assert.equal(contract.type,'contract-signed');assert.equal(g.controller('p').preview({kind:'apprentice',mentor:m.id,days:2}).ok,false);
});
