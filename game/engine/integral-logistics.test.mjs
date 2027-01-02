import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import {createCampaign} from './integral-engine.mjs';
import {createWorld,totals,populationTotal,validateWorld} from './integral-world.mjs';
import {ensureActorSite,hubSiteId,siteFor} from './integral-locality.mjs';
import {initSociety} from './integral-society.mjs';
import {passageCalendar,validateLogistics,validLogisticsAction,initLogistics,prepareLogistics} from './integral-logistics.mjs';

// Explicit engineered career boundary, NOT a naturally played childhood or
// claimed completion of the epic campaign. Every subsequent action goes through
// the actual campaign scheduler, normal metabolism and canonical ledger.
function boundary(genre='xianxia',seed=23){
 const s=createWorld({seed,genre}),r=s.routes['gate-0-1'];
 initSociety(s);
 const move=(a,region)=>{a.region=region;ensureActorSite(s,a,hubSiteId(region));};
 const fund=(a,b)=>{const site=siteFor(s,a);for(const [k,n]of Object.entries(b)){assert.ok(site.stock[k]>=n);site.stock[k]-=n;a.inventory[k]+=n;}};
 const p=s.actors.p,q=s.actors.q;
 for(const a of [p,q]){
  const home=s.locality.sites[a.traits.homeSite];
  home.cohorts.child--;home.cohorts.adult++;a.traits.cohort='adult';a.bornAt=-25*365;
  a.traits.profession='artisan';a.skills.cultivation=3;a.skills.craft=3;a.rank=3;
 }
 move(p,r.from);move(q,r.to);
 const governor=s.society.institutions['government-'+s.regions[r.from].polity];
 const gov=s.actors[governor.leader];move(gov,r.from);
 // Trusted relationship is premise of this engineered gate test, not earned play.
 s.society.relations[gov.id+':p']=s.society.relations['p:'+gov.id]=35;
 fund(p,{food:6000,water:6000,coin:500,essence:100,materials:100});
 fund(q,{food:6000,water:6000,coin:300,essence:50,materials:30});
 return {s,r};
}
const view=(g,aid)=>g.controller(aid).view();
function runner(g){
 let n=g.summary().revision;
 const submit=(aid,x)=>{
  const pre=g.controller(aid).preview(x);assert.ok(pre.ok,JSON.stringify({aid,x,pre}));
  const r=g.controller(aid).submit(x,g.summary().revision,'logistics-'+(++n));assert.ok(r.ok,JSON.stringify(r));
  return r;
 };
 const paired=(aid,x)=>{
  const other=aid==='p'?'q':'p';
  submit(aid,x);
  let step=0;
  while(view(g,aid).pending){assert.ok(++step<10);const v=view(g,aid);assert.ok(view(g,other).needsDecision);submit(other,{kind:'live',days:v.pending.dueDay-g.summary().day});}
  return view(g,aid).recentOutcomes.at(-1);
 };
 return {submit,paired};
}
function conservation(before,after){
 const a=totals(before),b=totals(after);
 for(const k of Object.keys(a))assert.equal(BigInt(b[k])-BigInt(a[k]),BigInt(after.metrics.created[k])-BigInt(before.metrics.created[k])-(BigInt(after.metrics.consumed[k])-BigInt(before.metrics.consumed[k]))-(BigInt(after.metrics.lost[k])-BigInt(before.metrics.lost[k])),k);
 assert.equal(BigInt(populationTotal(after))-BigInt(populationTotal(before)),BigInt(after.metrics.births)-BigInt(before.metrics.births)-BigInt(after.metrics.deaths)+BigInt(before.metrics.deaths));
}
function awaitWindow(g,play,aid){
 const v=view(g,aid),gate=v.logistics.gates[0];
 assert.ok(gate.awakened);
 if(!gate.open)play.paired(aid,{kind:'live',days:gate.calendar.nextOpenDay-v.day});
 assert.ok(view(g,aid).logistics.gates[0].open);
}
const wideLedger=process.env.CULTIVACAO_WIDE_LEDGER==='1';
test('actual scheduler: governor authorization, awakening, toll, passage closes mid-transit, paid courier, receipt and return acknowledgment',()=>{
 const {s,r}=boundary(),g=createCampaign({world:s,genre:'xianxia',prologueYears:0,ruleset:'integrated',wideLedger}),play=runner(g),before=g.save().world;
 const target=hubSiteId(r.to),origin=hubSiteId(r.from),p0=view(g,'p'),q0=view(g,'q');
 assert.equal(p0.logistics.gates[0].awakened,false);assert.equal(g.controller('p').preview({kind:'travel',to:target}).ok,false);
 const beforeDenied=g.save().stateHash;
 assert.equal(g.controller('p').submit({kind:'dispatch-courier',target:'q',text:'Not known',deadlineDays:1000},g.summary().revision,'denied-contact').ok,false);
 assert.equal(g.save().stateHash,beforeDenied);
 for(const kind of ['survey-gate','gate-permit','open-gate']){
  const result=play.paired('p',{kind,gate:r.id});assert.ok(result.ok,JSON.stringify(result));
 }
 assert.equal(view(g,'p').logistics.gates[0].awakened,true);
 assert.equal(g.controller('p').preview({kind:'open-gate',gate:r.id}).ok,false);
 awaitWindow(g,play,'p');
 const fee=view(g,'p').logistics.gates[0].fee,inventory=view(g,'p').world.actor.inventory;
 const entryDay=g.summary().day;
 const crossing=play.submit('p',{kind:'travel',to:target});assert.equal(crossing.receipt.queued.duration,r.days);
 let a=view(g,'p').world.actor;assert.equal(a.inventory.coin,inventory.coin-fee.coin);assert.equal(a.inventory.essence,inventory.essence-fee.essence);
 assert.equal(a.site,origin);assert.ok(a.travel);assert.deepEqual(view(g,'p').world.events,[]);assert.equal(view(g,'p').world.region.population,undefined);
 assert.equal(view(g,'q').logistics.sent.length,0);
 play.submit('q',{kind:'live',days:r.days-1});
 assert.ok(view(g,'p').pending);assert.equal(g.summary().day,entryDay+r.days-1);assert.equal(g.save().world.routes[r.id].open,false);
 play.submit('q',{kind:'live',days:1});
 assert.equal(view(g,'p').world.actor.site,target);assert.equal(view(g,'p').world.actor.travel,null);assert.equal(g.summary().day,entryDay+r.days);
 assert.equal(view(g,'p').world.actor.inventory.food,inventory.food-r.days);
 // Actual local contact through committed conversation, not a fixture address.
 const talk=play.paired('p',{kind:'talk',target:'q',topic:'Cartas no centro'});assert.ok(talk.ok);
 assert.equal(view(g,'p').society.contacts.q.site,target);
 awaitWindow(g,play,'p');play.paired('p',{kind:'travel',to:origin});
 assert.equal(view(g,'p').world.actor.site,origin);
 // Existing legacy mail cannot cheat with cheap gate transport.
 assert.equal(g.controller('p').preview({kind:'send',target:'q',text:'bypass'}).ok,false);
 const action={kind:'dispatch-courier',target:'q',text:'Selo na carta',cargo:{materials:9,coin:7},deadlineDays:4000};
 const prep=g.controller('p').preview(action),stateHash=g.save().stateHash;
 assert.ok(prep.ok);assert.equal(g.save().stateHash,stateHash);assert.equal(prep.path.length,1);assert.equal(prep.estimatedDays,r.days);
 const shipment=play.paired('p',action);assert.ok(shipment.ok,JSON.stringify(shipment));const job=shipment.result.job;
 assert.equal(view(g,'q').logistics.received.length,0);
 assert.equal(view(g,'p').logistics.sent.find(j=>j.id===job).status,'dispatched');
 const next=view(g,'p').logistics.gates[0].calendar;
 let departure=g.summary().day+1;
 // Compute nominal lower bound; if closed at tomorrow's gate entry, wait for next window.
 const ww=g.save().world;ww.day=departure;const calendar=passageCalendar(ww,ww.routes[r.id]);
 if(!calendar.open)departure=calendar.nextOpenDay;
 const arrival=departure+r.days;
 const receiverBefore=view(g,'q').world.actor.inventory;
 play.paired('p',{kind:'live',days:arrival-g.summary().day-1});
 assert.equal(view(g,'q').logistics.received.length,0);
 play.paired('p',{kind:'live',days:1});
 assert.equal(g.summary().day,arrival);
 const received=view(g,'q').logistics.received.find(j=>j.id===job);
 assert.ok(received);assert.equal(received.text,action.text);assert.equal(received.cargo.materials,9);
 assert.equal(view(g,'q').world.actor.inventory.materials,receiverBefore.materials+9);
 assert.equal(view(g,'q').world.actor.inventory.coin,receiverBefore.coin+7);
 assert.equal(view(g,'p').logistics.sent.find(j=>j.id===job).status,'dispatched');
 assert.equal(g.controller('p').preview({kind:'acknowledge-courier',job,deadlineDays:4000}).ok,false);
 const ack=play.paired('q',{kind:'acknowledge-courier',job,deadlineDays:4000});assert.ok(ack.ok,JSON.stringify(ack));
 const ackId=ack.result.job;
 assert.equal(view(g,'p').logistics.received.some(j=>j.id===ackId),false);
 const tmp=g.save().world;tmp.day++;
 const nextAck=passageCalendar(tmp,tmp.routes[r.id]);const ackArrival=(nextAck.open?tmp.day:nextAck.nextOpenDay)+r.days;
 play.paired('q',{kind:'live',days:ackArrival-g.summary().day});
 const ackSeen=view(g,'p').logistics.received.find(j=>j.id===ackId);assert.ok(ackSeen);assert.equal(ackSeen.acknowledges,job);
 assert.equal(g.controller('q').preview({kind:'acknowledge-courier',job,deadlineDays:4000}).ok,false);
 const final=g.save();assert.ok(validateWorld(final.world));assert.ok(validateLogistics(final.world));conservation(before,final.world);
 const corrupt=(mutate)=>{const copy=structuredClone(final.world);mutate(copy);assert.equal(validateLogistics(copy),false);};
 corrupt(copy=>copy.logistics.jobs[job].deliveredAt=copy.logistics.jobs[job].dispatchedAt);
 corrupt(copy=>copy.logistics.jobs[job].cargo.coin=1);
 corrupt(copy=>copy.logistics.jobs[ackId].acknowledges=ackId);
 corrupt(copy=>copy.logistics.awakened[r.id].by='q');
 corrupt(copy=>copy.logistics.jobs[job].path[0].to=origin);
 assert.equal(JSON.stringify(createCampaign({save:final}).save()),JSON.stringify(final));
 console.log(JSON.stringify({kind:'real-scheduler-logistics',seed:s.seed,day:final.world.day,decisions:final.revision,crossingDays:r.days,manifest:received.cargo,gateAwakened:true,acknowledged:true,ledger:'exact',fixture:'engineered career boundary'}));
});
const historyFixture=process.env.CULTIVACAO_V6_FIXTURE;
test('historical rev242 byte exact before new integrated action and journal prefix unchanged',{skip:!historyFixture?'Set CULTIVACAO_V6_FIXTURE to authorized rev242 evidence.':false},()=>{
 const raw=fs.readFileSync(historyFixture,'utf8'),source=JSON.parse(raw);
 assert.equal(source.revision,242);assert.equal(source.world.logistics,undefined);
 const g=createCampaign({save:source,ruleset:'integrated',wideLedger});assert.equal(JSON.stringify(g.save()),raw);
 const p=g.controller('p'),bad=p.preview({kind:'dispatch-courier',target:'q',text:'Unknown',deadlineDays:4000});
 assert.equal(bad.ok,false);assert.equal(JSON.stringify(g.save()),raw);
 const a=p.preview({kind:'live',days:1});assert.ok(a.ok);const r=p.submit({kind:'live',days:1},source.revision,'logistics-migration');assert.ok(r.ok,JSON.stringify(r));
 const next=g.save();assert.ok(next.world.logistics);assert.deepEqual(next.journal.slice(0,source.revision),source.journal);assert.equal(next.journal.at(-1).actionSchema,wideLedger?13:7);
 assert.equal(JSON.stringify(createCampaign({save:next}).save()),JSON.stringify(next));
});
test('genre distinction, nominal mail planning without remote gate status, strict schema',()=>{
 const {s}=boundary('xuanhuan');initLogistics(s);const a=s.actors.p;
 // Synthetic prior address evidence used solely to check nominal planning.
 s.society.contacts.p??={};s.society.contacts.p.q={site:s.actors.q.site,region:s.actors.q.region,name:s.actors.q.name,seenAt:s.day};
 const x={kind:'dispatch-courier',target:'q',text:'Address already observed',deadlineDays:36500};
 const p=prepareLogistics(s,'p',x);assert.ok(p.ok);
 // Canonical close/open state is not an input to planning estimations.
 const g=s.routes['gate-0-1'];g.open=!g.open;
 const remote=prepareLogistics(s,'p',x);assert.deepEqual(remote,p);
 assert.equal(validLogisticsAction({...x,unknown:'x'}),false);assert.equal(validLogisticsAction({...x,cargo:{food:1.1}}),false);
 assert.equal(validLogisticsAction({...x,cargo:{secret:1}}),false);assert.equal(validLogisticsAction({...x,deadlineDays:0}),false);
 assert.equal(validLogisticsAction({...x,deadlineDays:36501}),false);assert.equal(validLogisticsAction({...x,text:'',cargo:{}}),false);
 assert.equal(a.skills.craft,3);
});
test('real stale-address custody, no receiver leak, local sender collection, accounting',()=>{
 const {s,r}=boundary(),q=s.actors.q;
 q.region=r.from;ensureActorSite(s,q,hubSiteId(r.from));
 const g=createCampaign({world:s,genre:'xianxia',ruleset:'integrated',wideLedger,prologueYears:0}),play=runner(g),before=g.save().world;
 play.paired('p',{kind:'talk',target:'q',topic:'Endereço para cartas'});
 const qRoute=view(g,'q').world.routes.find(x=>x.kind==='local-road');assert.ok(qRoute);
 play.paired('q',{kind:'travel',to:qRoute.to});assert.equal(view(g,'q').world.actor.site,qRoute.to);
 const action={kind:'dispatch-courier',target:'q',text:'Correspondência antiga',cargo:{materials:3,essence:2},deadlineDays:3};
 const sent=play.paired('p',action);assert.ok(sent.ok,JSON.stringify(sent));const job=sent.result.job;
 assert.equal(view(g,'p').logistics.collectable.length,0);assert.equal(view(g,'q').logistics.received.length,0);
 const heldBefore=view(g,'p').world.actor.inventory;
 play.paired('p',{kind:'live',days:1});
 assert.equal(view(g,'q').logistics.received.length,0);
 const hold=view(g,'p').logistics.collectable.find(c=>c.id===job);assert.ok(hold);assert.equal(hold.cargo.materials,3);
 assert.equal(g.controller('q').preview({kind:'collect-courier',job}).ok,false);
 const collected=play.paired('p',{kind:'collect-courier',job});assert.ok(collected.ok);
 assert.equal(view(g,'p').world.actor.inventory.materials,heldBefore.materials+3);
 assert.equal(view(g,'p').world.actor.inventory.essence,heldBefore.essence+2);
 assert.equal(g.controller('p').preview({kind:'collect-courier',job}).ok,false);
 conservation(before,g.save().world);
});
test('actual Xuanhuan crossing requires measured vein, pays different material/essence fee',()=>{
 const {s,r}=boundary('xuanhuan',23),g=createCampaign({world:s,genre:'xuanhuan',prologueYears:0,ruleset:'integrated',wideLedger}),play=runner(g),before=g.save().world;
 for(const kind of ['survey-gate','gate-permit','open-gate'])assert.ok(play.paired('p',{kind,gate:r.id}).ok);
 awaitWindow(g,play,'p');
 const target=hubSiteId(r.to),t={kind:'travel',to:target},gate=view(g,'p').logistics.gates[0];
 assert.equal(gate.qualified,false);
 assert.equal(g.controller('p').preview(t).ok,false);
 assert.equal(g.controller('p').preview({kind:'observe-cycle'}).ok,false);
 assert.ok(play.paired('p',{kind:'scan-vein'}).ok);
 awaitWindow(g,play,'p');
 const v=view(g,'p'),fee=v.logistics.gates[0].fee,inv=v.world.actor.inventory;
 assert.equal(v.logistics.gates[0].qualified,true);assert.deepEqual(fee,{coin:12,essence:2,materials:2});
 play.submit('p',t);
 const traveling=view(g,'p').world.actor.inventory;
 assert.equal(traveling.coin,inv.coin-fee.coin);assert.equal(traveling.essence,inv.essence-fee.essence);assert.equal(traveling.materials,inv.materials-fee.materials);
 play.submit('q',{kind:'live',days:r.days});
 assert.equal(view(g,'p').world.actor.site,target);
 assert.equal(g.save().world.genreProfile.id,'xuanhuan');
 conservation(before,g.save().world);
});
