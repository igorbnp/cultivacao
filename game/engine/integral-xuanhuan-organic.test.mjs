/** Independent integrated organic Xuanhuan playthrough. No prepared saves,
 * privileged actor changes or assumed success. Public reproducible seed. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const moduleRoot=process.env.CULTIVACAO_ENGINE_DIR?pathToFileURL(process.env.CULTIVACAO_ENGINE_DIR.replace(/\/$/,'')+'/'):new URL('.',import.meta.url);
const {createCampaign}=await import(new URL('integral-engine.mjs',moduleRoot));
const {createWorld,totals,populationTotal}=await import(new URL('integral-world.mjs',moduleRoot));
const SEED=20270107,sha=s=>createHash('sha256').update(JSON.stringify(s)).digest('hex');

const wideLedger=process.env.CULTIVACAO_WIDE_LEDGER==='1';
test('organic Xuanhuan: two mortal actors explore distinct sites, earn and refine real minerals; no genre switch',()=>{
 const g=createCampaign({seed:SEED,genre:'xuanhuan',ruleset:'integrated',wideLedger}),initial=g.save();
 const v=k=>g.controller(k).view(),steps=[];let n=0;
 assert.equal(g.summary().day,5840);assert.equal(g.summary().worlds,8);assert.equal(g.summary().regions,1024);assert.ok(g.summary().population>=8e9);
 for(const k of ['p','q']){assert.equal(v(k).world.actor.rank,0);assert.equal(v(k).society.age,16);assert.equal(v(k).genre.id,'xuanhuan');assert.ok(v(k).society.household.members.length>=2);}
 assert.throws(()=>createCampaign({save:initial,genre:'xianxia',ruleset:'integrated',wideLedger}),/Genre profile/);
 const comparison=createWorld({seed:SEED,genre:'xianxia'});assert.notDeepEqual(comparison.regions['w0-p0-r0'].ecology,initial.world.regions['w0-p0-r0'].ecology);assert.notEqual(comparison.worlds.w0.name,initial.world.worlds.w0.name);
 function reject(k,action,reason){const before=sha(g.save()),revision=g.summary().revision,r=g.controller(k).submit(action,revision,'negative-'+(++n));assert.equal(r.ok,false,reason);assert.equal(sha(g.save()),before);steps.push({k,action,reason,accepted:false});}
 function go(k,action,reason){const preHash=sha(g.save()),pre=g.controller(k).preview(action);assert.equal(sha(g.save()),preHash);assert.ok(pre.ok,`${reason}: ${JSON.stringify(pre)}`);const revision=g.summary().revision,id='organic-'+(++n),r=g.controller(k).submit(action,revision,id);assert.ok(r.ok,`${reason}: ${JSON.stringify(r)}`);steps.push({k,action,reason,accepted:true,id,revision,receipt:r.receipt});return r;}
 function pair(p,q,why){go('p',p,why[0]);go('q',q,why[1]);}
 reject('p',{kind:'observe-cycle'},'Xianxia-only action is invalid');
 reject('p',{kind:'refine-crystal'},'No observations, skill or materials exist yet');
 assert.ok(v('p').society.opportunities.apprenticeships.some(x=>x.mentor==='p-father'&&x.offer.coinWage===3));assert.ok(v('q').society.opportunities.apprenticeships.some(x=>x.mentor==='q-mother'&&x.offer.coinWage===2));
 pair({kind:'apprentice',mentor:'p-father',days:28},{kind:'apprentice',mentor:'q-mother',days:28},['learn family craft and finance exploration','learn maternal agriculture and secure livelihood']);
 // The final engine reserves the mentor for teaching and has real fatigue.
 // The first 28-day request can legitimately interrupt; learn only from attended days.
 const firstPartial=v('p').recentOutcomes.at(-1).result;assert.equal(firstPartial.type,'work-partial');assert.ok(firstPartial.days>0&&firstPartial.days<28);assert.equal(firstPartial.wage,firstPartial.days*3);assert.equal(v('p').world.actor.skills.craft,1);
 const goal={p:{skill:'craft',mentor:'p-father',profession:'artisan',wage:3},q:{skill:'farming',mentor:'q-mother',profession:'farmer',wage:2}};
 const trained=()=>v('p').world.actor.skills.craft>=2&&!v('p').pending&&!v('q').pending;
 let loops=0;
 while(!trained()){
  assert.ok(++loops<=30,'Organic study cannot be sustained within the bounded attempt; record failure, do not grant skill');
  for(const k of ['p','q']){if(trained())break;const a=v(k),b=v(k==='p'?'q':'p'),info=goal[k];if(!a.needsDecision)continue;
   const actor=a.world.actor,provisions=Math.min(actor.inventory.food,actor.inventory.water),budget=actor.inventory.coin;
   let action=null;let reason='';
   if(actor.energy<20&&provisions>2){action={kind:'rest',days:Math.min(12,provisions)};reason='Nourished recovery from real labor';}
   else if(actor.energy<20&&budget>=12){const buy=Math.min(15,Math.floor(budget/3));action={kind:'basket',food:buy,water:buy};reason='Purchase supplies to recover real energy';}
   else if(k==='p'&&actor.skills[info.skill]<2&&a.society.opportunities.apprenticeships.some(x=>x.mentor===info.mentor)){action={kind:'apprentice',mentor:info.mentor,days:Math.min(5,Math.max(1,actor.energy-8),b.pending?Math.max(1,b.pending.dueDay-a.day):5)};reason='Return to a visible rested qualified family instructor; short lesson rather than an uninterrupted 28 days';}
   else{const days=Math.min(7,Math.max(1,actor.energy-8),b.pending?Math.max(1,b.pending.dueDay-a.day):7);action={kind:'work',profession:info.profession,days};reason='Earn wages independently while family teacher rests or the other protagonist finishes a commitment';}
   go(k,action,reason);
  }
 }
 for(const k of ['p','q']){const a=g.save().outcomes[k].filter(x=>x.kind==='apprentice'&&x.result?.mentor===goal[k].mentor);for(const r of a)assert.equal(r.result.wage,r.result.days*goal[k].wage);if(k==='p'){assert.ok(a.reduce((sum,o)=>sum+o.result.days,0)>=28);assert.equal(v(k).world.actor.skills.craft,2);}else assert.ok(a.length>0);}
 const trainedByDay=g.summary().day;assert.ok(trainedByDay>5868);

 pair({kind:'basket',food:12,water:12,materials:3},{kind:'basket',food:10,water:10},['real three processing minerals and rations','conserve funds for unknown terrain']);
 for(const k of ['p','q']){const before=sha(g.save()),pre=g.controller(k).preview({kind:'scan-vein'});assert.ok(pre.ok);assert.ok(!Object.hasOwn(pre,'observation')&&!Object.hasOwn(pre,'grade'));assert.equal(sha(g.save()),before);}
 pair({kind:'scan-vein'},{kind:'scan-vein'},['observe home plain geology','independently observe river geology after choosing paid farming rather than forced completion of apprenticeship']);
 assert.equal(v('p').genre.record.observations[0].grade,1);assert.equal(v('q').genre.record.observations[0].grade,0);
 reject('p',{kind:'refine-crystal'},'Grade1 insufficient despite learned craft and bought materials');
 const pDest=v('p').locality.routes.find(r=>r.days===1&&r.toSite.endsWith('-v0')),qDest=v('q').locality.routes.find(r=>r.days===1&&r.toSite.endsWith('-v2'));assert.ok(pDest&&qDest);assert.ok(v('p').world.actor.inventory.food>=pDest.days&&v('q').world.actor.inventory.water>=qDest.days);
 pair({kind:'travel',to:pDest.toSite},{kind:'travel',to:qDest.toSite},['inspect nearest district hub after low grade','visit nearest new village hoping for another geological vein']);
 assert.equal(v('p').locality.site.id,pDest.toSite);assert.equal(v('q').locality.site.id,qDest.toSite);
 pair({kind:'scan-vein'},{kind:'scan-vein'},['new observation at new physical site','separate new observation']);
 assert.equal(v('p').genre.record.observations.at(-1).grade,2);assert.equal(v('q').genre.record.observations.at(-1).grade,0);assert.ok(v('q').genre.record.observations.every(o=>o.site!==pDest.toSite));
 const pPre=v('p').world.actor.inventory;assert.equal(pPre.materials,3);assert.ok(pPre.coin>=18);
 go('p',{kind:'basket',food:6,water:6},'pay for daily metabolic provisions plus process water');go('q',{kind:'work',profession:'farmer',days:5},'poor river ore means earn livelihood instead of conjuring resources');
 const beforeRefine=v('p').world.actor.inventory;
 go('p',{kind:'refine-crystal'},'grade2 physically observed, craft2 and all materials actually earned');
 const outcome=v('p').recentOutcomes.at(-1).result;assert.equal(outcome.kind,'refine-crystal');assert.equal(outcome.days,4);assert.equal(outcome.costs.materials,3);assert.equal(outcome.costs.water,1);assert.equal(outcome.output.essence,2);assert.equal(v('p').world.actor.inventory.materials,beforeRefine.materials-3);assert.equal(v('p').world.actor.inventory.essence,beforeRefine.essence+2);assert.equal(v('q').world.actor.inventory.essence,0);
 const final=g.save(),a=totals(initial.world),b=totals(final.world);for(const k of Object.keys(a))assert.equal(BigInt(b[k])-BigInt(a[k]),BigInt(final.world.metrics.created[k])-BigInt(initial.world.metrics.created[k])-(BigInt(final.world.metrics.consumed[k])-BigInt(initial.world.metrics.consumed[k]))-(BigInt(final.world.metrics.lost[k])-BigInt(initial.world.metrics.lost[k])),k);assert.equal(BigInt(populationTotal(final.world))-BigInt(populationTotal(initial.world)),BigInt(final.world.metrics.births)-BigInt(initial.world.metrics.births)-(BigInt(final.world.metrics.deaths)-BigInt(initial.world.metrics.deaths)));
 assert.ok(g.summary().day-initial.world.day>=41);const actualDays=g.summary().day-initial.world.day,actualRequests=g.summary().revision;assert.equal(actualRequests,steps.filter(x=>x.accepted).length);assert.ok(g.summary().actors.every(x=>x.alive&&!x.pending));assert.equal(JSON.stringify(createCampaign({save:final,ruleset:'integrated',wideLedger}).save()),JSON.stringify(final));
 const replay=createCampaign({save:initial,ruleset:'integrated',wideLedger});for(const x of steps.filter(x=>x.accepted)){const r=replay.controller(x.k).submit(x.action,x.revision,x.id);assert.ok(r.ok);assert.deepEqual(r.receipt,x.receipt);}assert.equal(sha(replay.save()),sha(final));
 console.log(JSON.stringify({seed:SEED,origin:'fresh profiled mortal Xuanhuan',days:actualDays,durableRequests:actualRequests,trainedByDay,firstPartial,rejected:3,observations:{p:v('p').genre.record.observations.map(o=>o.grade),q:v('q').genre.record.observations.map(o=>o.grade)},paidRefinement:outcome,resourceLedger:'exact',populationLedger:'exact',reload:'exact',replay:'exact',saveSha256:sha(final),scope:'No rank ascension, lattice construction, ancient eras, war, or integrated interworld gate claimed'}));
});
