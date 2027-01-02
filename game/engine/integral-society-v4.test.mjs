import assert from 'node:assert/strict';
import {createWorld,advanceWorld,totals,validateWorld,populationTotal} from './integral-world.mjs';
import {siteFor,ensureActorSite,siteRoutes,hubSiteId} from './integral-locality.mjs';
import {initSociety,tickSociety,prepareSociety,completeSociety,projectSociety,validateSociety,daySociety,interruptFor,preflightDaySociety,finishSocietyBlocked} from './integral-society.mjs';
const R=['food','water','coin','materials','essence'],world=()=>initSociety(createWorld({seed:42}));
const ledger=s=>Object.fromEntries(Object.entries(totals(s)).map(([k,v])=>[k,v+s.metrics.consumed[k]+s.metrics.lost[k]-s.metrics.created[k]]));
const p=s=>s.actors.p;
function adult(s){for(const id of ['p','q']){const a=s.actors[id],site=siteFor(s,a);site.cohorts.child--;site.cohorts.adult++;a.traits.cohort='adult';a.bornAt=-20*365;for(const [k,n]of Object.entries({food:50,water:50,coin:100,materials:20,essence:20})){site.stock[k]-=n;a.inventory[k]+=n}}return s}
let seq=0;
const advance=(s,n)=>advanceWorld(s,n,{onDay:w=>tickSociety(w,1)});
function run(s,x,aid='p'){const prep=prepareSociety(s,aid,x);assert.ok(prep.ok,prep.reason);const t={actor:aid,action:x,prepared:prep,startDay:s.day,dueDay:s.day+prep.duration,duration:prep.duration,requestId:'proof-'+(++seq)};
 advanceWorld(s,prep.duration,{beforeDay:(w,d)=>daySociety(w,t,d),onDay:w=>tickSociety(w,1)});const r=completeSociety(s,aid,x,{...prep,startDay:t.startDay,duration:t.duration,requestId:t.requestId});assert.ok(r.ok,r.reason);return r.result;
}
function deny(s,x,aid='p'){const before=structuredClone(s);assert.equal(prepareSociety(s,aid,x).ok,false);assert.deepEqual(s,before)}
function relocate(s,a,site){const region=site.split('-d')[0];a.region=region;assert.ok(ensureActorSite(s,a,site));}
let count=0;function test(name,fn){fn();count++;console.log('PASS',name)}
test('integral genesis preserves aggregate + local custody, named and 31 days real autonomy',()=>{
 const s=createWorld({seed:42}),before=totals(s),pop=populationTotal(s);initSociety(s);
 assert.ok(pop>=8e9);assert.equal(populationTotal(s),pop);assert.deepEqual(totals(s),before);
 assert.equal(Object.keys(s.society.institutions).length,128);const old=ledger(s);advance(s,31);
 assert.ok(s.society.metrics.npcWorkDays>0);assert.ok(s.society.metrics.decisions>=128);assert.deepEqual(ledger(s),old);assert.ok(validateSociety(s));assert.ok(validateWorld(s));
});
test('same region different site cannot talk or hire; empty local market cannot access district stock',()=>{
 const s=adult(world()),a=p(s),q=s.actors.q,route=siteRoutes(s,a.site).find(r=>r.toRegion===a.region&&r.toSite!==a.site);
 relocate(s,q,route.toSite);assert.equal(a.region,q.region);assert.notEqual(a.site,q.site);deny(s,{kind:'talk',target:'q',topic:'Conversa'});deny(s,{kind:'contract',target:'q',profession:'artisan',days:2,coinPerDay:4});
 const site=siteFor(s,a);site.stock.food=0;assert.ok(s.regions[a.region].stock.food>0);deny(s,{kind:'buy',resource:'food',amount:1});assert.equal(projectSociety(s,'p').opportunities.market.available.food,0);
 site.welcome.p=false;deny(s,{kind:'work',profession:'artisan',days:1});
});
test('physical site job and basket use only site balances, actual daily pay',()=>{
 const s=adult(world()),a=p(s),macro=structuredClone(s.regions[a.region].stock),old=ledger(s);
 const work=run(s,{kind:'work',profession:'artisan',days:5});assert.equal(work.days,5);assert.equal(work.wage,15);assert.deepEqual(work.rations,{food:5,water:5});
 const basket=run(s,{kind:'basket',food:2,water:2});assert.equal(basket.coin,6);assert.deepEqual(basket.goods,{food:2,water:2});
 assert.deepEqual(s.regions[a.region].stock,macro);assert.deepEqual(ledger(s),old);
});
test('talk records contact and true offered parent apprenticeship, no automatic trust; actual milestone',()=>{
 const s=adult(world()),a=p(s),father=s.actors['p-father'];a.skills.craft=1;father.skills.craft=4;father.energy=100;
 const prior=s.society.relations['p:p-father'];const t=run(s,{kind:'talk',target:father.id,topic:'Quero aprender a oficina'});
 assert.equal(s.society.relations['p:p-father'],prior);assert.equal(t.advice.apprenticeship.mentor,father.id);
 const old=ledger(s),r=run(s,{kind:'apprentice',mentor:father.id,days:28});assert.equal(r.skillsLearned,1);assert.equal(a.skills.craft,2);assert.ok(s.society.relations['p:p-father']>prior);assert.ok(projectSociety(s,'p').relationshipMemory['p:p-father'].some(x=>x.cause==='apprenticeship-milestone'));assert.deepEqual(ledger(s),old);
});
test('actual NPC worker contract holds escrow and output at site, collection not remote',()=>{
 const s=adult(world()),a=p(s),father=s.actors['p-father'];father.skills.craft=4;
 run(s,{kind:'talk',target:father.id,topic:'Encomendar material'});
 const old=ledger(s),money=a.inventory.coin;
 const r=run(s,{kind:'contract',target:father.id,profession:'artisan',days:3,coinPerDay:4}),c=s.society.contracts[r.contract];
 assert.equal(c.escrow.coin,12);assert.equal(a.inventory.coin,money-12);assert.equal(c.worked,0);
 advance(s,3);assert.equal(c.status,'complete');assert.equal(c.worked,3);assert.equal(c.escrow.coin,0);assert.equal(c.output.materials,6);
 const site=a.site,route=siteRoutes(s,site).find(r=>r.toRegion===a.region);relocate(s,a,route.toSite);deny(s,{kind:'collect-contract',contract:c.id});
 relocate(s,a,site);const collected=run(s,{kind:'collect-contract',contract:c.id});assert.equal(collected.goods.materials,6);assert.equal(c.status,'collected');assert.deepEqual(ledger(s),old);assert.ok(validateSociety(s));
});
test('household sharing default controlled false, explicit family-policy changes actual donor consent',()=>{
 const s=adult(world()),a=p(s),father=s.actors['p-father'],site=siteFor(s,a);
 assert.equal(a.traits.shareRations,false);father.inventory.food=0;father.inventory.water=0;
 const old=a.inventory.food;advance(s,1);assert.equal(a.inventory.food,old-1);
 father.inventory.food=0;father.inventory.water=0;
 run(s,{kind:'family-policy',share:true,receive:false});assert.equal(a.traits.shareRations,true);assert.equal(a.traits.familySupport,false);
 assert.ok(projectSociety(s,'p').household.recentTransfers.some(e=>e.from==='p'&&e.to===father.id));
});
test('local courier uses actual site route and delays private delivery',()=>{
 const s=adult(world()),a=p(s),q=s.actors.q;relocate(s,q,a.site);
 run(s,{kind:'talk',target:'p',topic:'Visita'},'q');
 const edge=siteRoutes(s,a.site).find(r=>r.toRegion===a.region&&r.toSite!==a.site);relocate(s,q,edge.toSite);
 const r=run(s,{kind:'send',target:'p',text:'Mensagem privada'},'q'),m=s.society.messages[r.message];assert.ok(m.path.length);assert.equal(projectSociety(s,'p').mail.length,0);
 const d=m.nextDay-s.day;if(d>1)advance(s,d-1);assert.equal(projectSociety(s,'p').mail.length,0);
 advance(s,1);assert.equal(projectSociety(s,'p').mail[0].text,'Mensagem privada');assert.equal(interruptFor(s,'p').length,1);assert.equal(interruptFor(s,'q').length,0);
});
test('seek identifies existing local population subset, actual membership at sect site',()=>{
 const s=adult(world()),a=p(s),old=ledger(s),pop=populationTotal(s);const x=run(s,{kind:'seek',role:'healer'});assert.ok(x.matches.length);assert.equal(s.actors[x.matches[0].id].site,a.site);assert.equal(populationTotal(s),pop);assert.deepEqual(ledger(s),old);
 const t=Object.values(s.society.institutions).find(t=>t.kind==='sect');deny(s,{kind:'join-sect',sect:t.id});relocate(s,a,t.site);
 const r=run(s,{kind:'join-sect',sect:t.id});assert.equal(r.type,'joined');assert.ok(t.members.includes(a.id));assert.ok(validateSociety(s));
});
test('player projection cannot mutate authoritative job inputs or relationship memory',()=>{
 const s=adult(world()),a=p(s),v=projectSociety(s,'p'),old=structuredClone(s),job=v.opportunities.jobs.find(j=>j.input);assert.ok(job);job.input.amount=999;
 if(Object.keys(v.relationshipMemory).length)v.relationshipMemory[Object.keys(v.relationshipMemory)[0]].push({cause:'forged',delta:99});
 assert.deepEqual(s,old);
});
test('energy exhaustion blocks next labor day before time, pay or hunger; partial receipt is exact',()=>{
 const s=adult(world()),a=p(s),old=ledger(s),x={kind:'work',profession:'artisan',days:30},prep=prepareSociety(s,'p',x);
 assert.ok(prep.ok);const t={actor:'p',action:x,prepared:prep,startDay:s.day,dueDay:s.day+30,duration:30,requestId:'energy-proof'};
 a.energy=1;const hp=a.hp;
 assert.equal(preflightDaySociety(s,t,s.day+1).ok,true);
 advanceWorld(s,1,{beforeDay:(w,d)=>daySociety(w,t,d),onDay:w=>tickSociety(w,1)});assert.equal(a.energy,0);
 const before=structuredClone(s),pre=preflightDaySociety(s,t,s.day+1);
 assert.equal(pre.ok,false);assert.equal(pre.code,'energy');assert.deepEqual(s,before);
 const denied=daySociety(s,t,s.day+1);assert.equal(denied.blocked,true);assert.deepEqual(s,before);
 const partial=finishSocietyBlocked(s,t,pre).result;assert.equal(partial.type,'work-partial');assert.equal(partial.days,1);assert.equal(partial.plannedDays,30);assert.equal(partial.wage,3);assert.deepEqual(partial.rations,{food:1,water:1});assert.equal(partial.production.amount,2);assert.equal(s.day,t.startDay+1);assert.equal(a.hp,hp);assert.deepEqual(ledger(s),old);
});
test('changed site and employer pay fail pure preflight, not after unpaid days',()=>{
 const s=adult(world()),a=p(s),x={kind:'work',profession:'artisan',days:3},prepared=prepareSociety(s,'p',x),t={actor:'p',action:x,prepared,startDay:s.day,dueDay:s.day+3,duration:3,requestId:'blocked'};
 const site=siteFor(s,a);site.stock.coin=0;let old=structuredClone(s),r=preflightDaySociety(s,t,s.day+1);assert.equal(r.code,'pay');assert.deepEqual(s,old);
 const route=siteRoutes(s,a.site).find(q=>q.toRegion===a.region);relocate(s,a,route.toSite);old=structuredClone(s);r=preflightDaySociety(s,t,s.day+1);assert.equal(r.code,'site');assert.deepEqual(s,old);
});
console.log(count+'/'+count+' groups PASS')
