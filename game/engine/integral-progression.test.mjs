import {adoptWideLedger,ledgerInteger} from './integral-wide-ledger.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from './integral-world.mjs';
import {initLocality,siteFor,ensureActorSite,hubSiteId} from './integral-locality.mjs';
import {initSociety} from './integral-society.mjs';
import {initProgression,prepareProgression,completeProgression,tickProgression,projectProgression,validateProgression} from './integral-progression.mjs';
const world=()=>{const s=W.createWorld({seed:42});if(process.env.CULTIVACAO_WIDE_LEDGER==='1')adoptWideLedger(s,0);initLocality(s);initSociety(s);initProgression(s);return s;};
const site=(s,a)=>siteFor(s,a);
const locate=(s,a,b)=>{a.region=b.region;if(b.site!==undefined)a.site=b.site;};
const funds=(s,a,resources)=>{const l=site(s,a);for(const [k,n]of Object.entries(resources)){assert.ok(l.stock[k]>=n);l.stock[k]-=n;a.inventory[k]+=n;}};
const act=(s,aid,x)=>{const p=prepareProgression(s,aid,x);if(!p.ok)return p;s.day+=p.duration;return completeProgression(s,aid,x,{startDay:s.day-p.duration,duration:p.duration});};
test('qualifying local mentor: no method without age/trust, transfer actual payment and practice not free rank',()=>{
 const s=world(),a=s.actors.q,m=Object.values(s.actors).find(x=>x.rank===2&&x.region===a.region);
 assert.ok(m);locate(s,a,m);const x={kind:'learn-method',mentor:m.id,discipline:'spirit',name:'Respiração do orvalho'};
 assert.equal(prepareProgression(s,'q',x).ok,false);
 a.bornAt=-16*365;s.society.relations[m.id+':q']=6;funds(s,a,{coin:3,essence:7});const oldCoin=m.inventory.coin;
 const r=act(s,'q',x);assert.equal(r.result.type,'method-learned');assert.equal(a.inventory.coin,0);assert.equal(m.inventory.coin,oldCoin+3);
 const p=act(s,'q',{kind:'practice-method',method:r.result.method,days:30});assert.equal(p.result.type,'method-practiced');assert.equal(a.cultivation.spirit.days,30);assert.equal(a.rank,0);assert.equal(a.inventory.essence,4);
 assert.ok(validateProgression(s));assert.equal(projectProgression(s,'p').methods.length,0);const own=projectProgression(s,'q');assert.equal(own.methods.length,1);const name=own.methods[0].name;own.methods[0].name='tampered';assert.equal(projectProgression(s,'q').methods[0].name,name);
});
test('gates stay closed without actual survey, qualified authority, and material costs',()=>{
 const s=world(),a=s.actors.q,r=Object.values(s.routes).find(x=>x.kind==='world-gate'&&x.to.startsWith('w7-'));assert.ok(r);a.region=r.to;ensureActorSite(s,a,hubSiteId(r.to));
 assert.equal(prepareProgression(s,'q',{kind:'open-gate',gate:r.id}).ok,false);
 const survey=act(s,'q',{kind:'survey-gate',gate:r.id});assert.equal(survey.result.destination,r.from);
 const gov=s.society.institutions['government-'+s.regions[a.region].polity],g=s.actors[gov.leader];locate(s,a,g);a.rank=3;s.society.relations[g.id+':q']=25;funds(s,a,{coin:45,materials:40,essence:20});
 assert.equal(act(s,'q',{kind:'gate-permit',gate:r.id}).result.type,'gate-permit');a.region=r.to;ensureActorSite(s,a,hubSiteId(r.to));
 const opened=act(s,'q',{kind:'open-gate',gate:r.id});assert.equal(opened.result.type,'gate-opened');assert.ok(projectProgression(s,'q').surveys.length&&projectProgression(s,'q').permits.length);assert.equal(r.open,true);assert.ok(s.regions[r.from].neighbors.includes(r.to));assert.ok(validateProgression(s));
});
test('a distant rival cannot be challenged, consensual contact resolves actual score only',()=>{
 const s=world(),a=s.actors.q,b=s.actors.p,x={kind:'offer-contest',target:'p',discipline:'body',stake:'recognition'};
 assert.equal(prepareProgression(s,'q',x).ok,false);assert.equal(projectProgression(s,'q').contests.length,0);
 locate(s,b,a);const o=act(s,'q',x).result.contest;assert.equal(prepareProgression(s,'q',{kind:'accept-contest',offer:o}).ok,false);
 const r=act(s,'p',{kind:'accept-contest',offer:o});assert.equal(r.result.type,'contest-resolved');assert.deepEqual(r.result.participants,['p','q']);assert.equal(a.energy,90);assert.equal(b.energy,90);assert.ok(a.alive&&b.alive);assert.ok(validateProgression(s));
});
test('qualifying sect leader must provide local proportional public service and earn actual government charter; policy scope and expiry',()=>{
 const s=world(),a=s.actors.q,t=Object.values(s.society.institutions).find(x=>x.kind==='sect'&&x.region===a.region),caretaker=s.actors[t.members[1]];
 locate(s,a,caretaker);const l=site(s,a),gov=s.society.institutions['government-'+s.regions[a.region].polity],g=s.actors[gov.leader];
 // explicitly qualifying fixture: leader and consenting caretaker; no organic climb claimed
 a.bornAt=-20*365;a.rank=2;a.faction=t.id;t.members.push(a.id);t.leader=a.id;s.society.relations[caretaker.id+':q']=20;
 locate(s,g,a);s.society.relations[g.id+':q']=25;
 funds(s,a,{materials:21,coin:28,food:8+Math.ceil(l.population/100)*60,water:8});
 const b=act(s,'q',{kind:'establish-branch',caretaker:caretaker.id,name:'Casa da Água'}).result.branch;
 assert.equal(prepareProgression(s,'q',{kind:'council-charter',branch:b}).ok,false);
 const n=Math.ceil(l.population/100)*20;
 for(let i=0;i<3;i++)assert.equal(act(s,'q',{kind:'branch-service',branch:b,resource:'food',amount:n}).result.type,'public-service');
 const macro=s.regions[a.region].controller;
 const c=act(s,'q',{kind:'council-charter',branch:b}).result.charter;assert.ok(c);assert.equal(l.progressionCharter,c);
 assert.equal(s.regions[a.region].controller,macro);assert.ok(projectProgression(s,'q').branches.length&&projectProgression(s,'q').charters.length);
 const original=l.access.water.maxPerDay,limit=original===4?5:4;
 assert.equal(act(s,'q',{kind:'charter-policy',charter:c,policy:'communal-water',limit}).result.type,'policy-enacted');assert.equal(l.access.water.maxPerDay,limit);
 s.day=s.progression.charters[c].reviewAt;tickProgression(s);assert.equal(s.progression.charters[c].status,'expired');assert.equal(l.progressionCharter,undefined);
 assert.equal(prepareProgression(s,'q',{kind:'charter-policy',charter:c,policy:'communal-water',limit:5}).ok,false);
 assert.ok(validateProgression(s));
});
test('hostile rivalry is adult same-site only, independently answered and withdrawal cannot kill',()=>{
 const s=world(),a=s.actors.q,b=s.actors.p,x={kind:'offer-rivalry',target:'p',discipline:'body'};
 assert.equal(prepareProgression(s,'q',x).ok,false);
 locate(s,b,a);assert.equal(prepareProgression(s,'q',x).ok,false);
 a.bornAt=-20*365;b.bornAt=-20*365;
 const o=act(s,'q',x).result.offer;assert.ok(projectProgression(s,'q').contests.length);assert.ok(projectProgression(s,'p').contests.length);
 assert.equal(prepareProgression(s,'q',{kind:'respond-rivalry',offer:o,stance:'engage'}).ok,false);
 const r=act(s,'p',{kind:'respond-rivalry',offer:o,stance:'withdraw'});assert.equal(r.result.type,'rivalry-withdrawn');assert.equal(a.hp,100);assert.equal(b.hp,100);assert.equal(b.energy,95);assert.equal(s.progression.contests[o].status,'withdrawn');
 assert.ok(validateProgression(s));
});
test('abstract hostile round may kill a fragile participant, with single canonical demographic death',()=>{
 const s=world(),a=s.actors.q,b=s.actors.p;locate(s,b,a);a.bornAt=-20*365;b.bornAt=-20*365;b.hp=1;
 const before=W.populationTotal(s),deaths=ledgerInteger(s.metrics.deaths);
 const o=act(s,'q',{kind:'offer-rivalry',target:'p',discipline:'body'}).result.offer;
 const r=act(s,'p',{kind:'respond-rivalry',offer:o,stance:'engage'});assert.equal(r.result.type,'rivalry-resolved');assert.equal(b.alive,false);assert.equal(b.hp,0);assert.ok(a.hp>0&&a.hp<100);assert.equal(r.result.winner,'q');
 assert.equal(W.populationTotal(s),before-1);assert.equal(ledgerInteger(s.metrics.deaths),deaths+1n);assert.equal(W.killActor(s,'p','repeat'),false);assert.equal(ledgerInteger(s.metrics.deaths),deaths+1n);
 assert.equal(prepareProgression(s,'p',{kind:'respond-rivalry',offer:o,stance:'engage'}).ok,false);assert.ok(validateProgression(s));
});
