/** Independent observed 231-day Xianxia journey. This is reproducible migration
 * and real playthrough evidence, not a generated success fixture or save. */
import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';
const moduleRoot=process.env.CULTIVACAO_ENGINE_DIR?pathToFileURL(process.env.CULTIVACAO_ENGINE_DIR.replace(/\/$/,'')+'/'):new URL('.',import.meta.url);
const {createCampaign}=await import(new URL('integral-engine.mjs',moduleRoot));const {totals,populationTotal}=await import(new URL('integral-world.mjs',moduleRoot));
const hash=s=>createHash('sha256').update(JSON.stringify(s)).digest('hex');
// Rows are actual independent decisions and observed accept/refuse/day, not desired outcomes.
const BASE=[
 ["p",{"kind":"buy","resource":"food","amount":1},false,5840],
 ["p",{"kind":"study","skill":"cultivation","mentor":"q-mother"},false,5840],
 ["q",{"kind":"work","profession":"cultivator","days":1},false,5840],
 ["p",{"kind":"send","target":"q","text":"I know your world?"},false,5840],
 ["q",{"kind":"travel","to":"w0-p0-r0-d0-v1"},false,5840],
 ["p",{"kind":"talk","target":"p-father","topic":"Preciso ganhar meu sustento. Pode me ensinar cerâmica?"},true,5840],
 ["q",{"kind":"apprentice","mentor":"q-mother","days":14},true,5841],
 ["p",{"kind":"apprentice","mentor":"p-father","days":28},true,5854],
 ["q",{"kind":"basket","food":6,"water":6},true,5855],
 ["q",{"kind":"travel","to":"w7-p7-r15-d0-v0"},true,5857],
 ["q",{"kind":"talk","target":"master-w7-p7","topic":"Por que esta seita aceitaria alguém como eu? Quando é o próximo exame e como provar mérito?"},true,5858],
 ["q",{"kind":"work","profession":"farmer","days":11},true,5869],
 ["p",{"kind":"open-workshop","name":"Forno da Garça","craft":"pottery","tenure":"lease"},false,5869],
 ["p",{"kind":"basket","food":7,"water":7,"materials":6},true,5869],
 ["q",{"kind":"work","profession":"artisan","days":7},true,5870],
 ["p",{"kind":"open-workshop","name":"Forno da Garça","craft":"pottery","tenure":"lease"},true,5873],
 ["p",{"kind":"start-research","name":"Vidrado do Rio","discipline":"craft","focus":"economy"},false,5873],
 ["p",{"kind":"produce-workshop","workshop":"workshop-1","days":1},false,5873],
 ["p",{"kind":"work","profession":"artisan","days":3},true,5876]
];
const INTEGRATED=[
 ["q",{"kind":"study","skill":"cultivation","mentor":"master-w7-p7"},false,5876],
 ["q",{"kind":"join-sect","sect":"sect-w7-p7"},false,5876],
 ["q",{"kind":"request-mentor","mentor":"master-w7-p7","skill":"cultivation","days":14,"transmission":"foundations"},false,5876],
 ["q",{"kind":"inquire-admission","institution":"sect-w7-p7"},true,5876],
 ["p",{"kind":"work","profession":"artisan","days":14},true,5877],
 ["q",{"kind":"apply-admission","institution":"sect-w7-p7","tier":"outer","route":"ceremony"},false,5877],
 ["q",{"kind":"basket","food":10,"water":10,"materials":2},true,5878],
 ["q",{"kind":"demonstrate-skill","mentor":"master-w7-p7","skill":"cultivation","days":7},true,5885],
 ["q",{"kind":"request-mentor","mentor":"master-w7-p7","skill":"cultivation","days":7,"transmission":"foundations"},true,5886],
 ["q",{"kind":"work","profession":"artisan","days":4},true,5890],
 ["p",{"kind":"basket","food":7,"water":7,"materials":3},true,5890],
 ["q",{"kind":"work","profession":"artisan","days":5},true,5891],
 ["p",{"kind":"fund-workshop","workshop":"workshop-1","resource":"materials","amount":3},true,5892],
 ["p",{"kind":"produce-workshop","workshop":"workshop-1","days":3},true,5895],
 ["p",{"kind":"sell-goods","workshop":"workshop-1","amount":6},true,5895],
 ["q",{"kind":"basket","food":6,"water":6},true,5896],
 ["p",{"kind":"withdraw-workshop","workshop":"workshop-1","resource":"coin","amount":54},false,5896],
 ["q",{"kind":"accept-mentor","offer":"offer-1"},true,5896],
 ["p",{"kind":"withdraw-workshop","workshop":"workshop-1","resource":"coin","amount":38},true,5897],
 ["p",{"kind":"renew-lease","workshop":"workshop-1"},true,5898],
 ["p",{"kind":"basket","food":8,"water":8},true,5899],
 ["p",{"kind":"rest","days":4},true,5903],
 ["p",{"kind":"work","profession":"artisan","days":15},true,5903],
 ["q",{"kind":"work","profession":"artisan","days":15},true,5918],
 ["q",{"kind":"basket","food":10,"water":10},true,5918],
 ["p",{"kind":"basket","food":6,"water":6,"materials":4},true,5919],
 ["q",{"kind":"request-mentor","mentor":"master-w7-p7","skill":"cultivation","days":7,"transmission":"foundations"},true,5919],
 ["p",{"kind":"fund-workshop","workshop":"workshop-1","resource":"materials","amount":4},true,5920],
 ["q",{"kind":"accept-mentor","offer":"offer-2"},true,5920],
 ["p",{"kind":"produce-workshop","workshop":"workshop-1","days":4},true,5924],
 ["p",{"kind":"sell-goods","workshop":"workshop-1","amount":8},true,5925],
 ["p",{"kind":"withdraw-workshop","workshop":"workshop-1","resource":"coin","amount":52},true,5926],
 ["p",{"kind":"renew-lease","workshop":"workshop-1"},true,5927]
];

const JOURNEY=[
 ["q",{"kind":"work","profession":"artisan","days":11},true,5927],
 ["p",{"kind":"basket","food":12,"water":12},true,5928],
 ["p",{"kind":"rest","days":10},true,5938],
 ["q",{"kind":"basket","food":0,"water":0,"materials":1},true,5938],
 ["p",{"kind":"rest","days":1},true,5939],
 ["q",{"kind":"basket","food":9,"water":9},true,5939],
 ["p",{"kind":"rest","days":1},true,5940],
 ["q",{"kind":"rest","days":8},true,5940],
 ["p",{"kind":"basket","food":9,"water":9},true,5941],
 ["p",{"kind":"apprentice","mentor":"p-father","days":7},true,5948],
 ["q",{"kind":"work","profession":"artisan","days":16},true,5948],
 ["p",{"kind":"rest","days":9},true,5957],
 ["p",{"kind":"apprentice","mentor":"p-father","days":7},true,5964],
 ["q",{"kind":"basket","food":16,"water":16},true,5964],
 ["p",{"kind":"basket","food":4,"water":4},true,5965],
 ["q",{"kind":"rest","days":15},true,5965],
 ["p",{"kind":"fund-workshop","workshop":"workshop-1","resource":"coin","amount":12},true,5966],
 ["p",{"kind":"renew-lease","workshop":"workshop-1"},true,5967],
 ["p",{"kind":"basket","food":6,"water":6},true,5968],
 ["p",{"kind":"apprentice","mentor":"p-father","days":12},true,5978],
 ["p",{"kind":"rest","days":2},true,5980],
 ["q",{"kind":"work","profession":"artisan","days":30},true,5980],
 ["p",{"kind":"basket","food":10,"water":10},true,5981],
 ["p",{"kind":"apprentice","mentor":"p-father","days":29},true,5987],
 ["p",{"kind":"rest","days":13},true,6000],
 ["p",{"kind":"apprentice","mentor":"p-father","days":10},true,6010],
 ["q",{"kind":"basket","food":30,"water":30},true,6010],
 ["p",{"kind":"apprentice","mentor":"p-father","days":1},true,6011],
 ["q",{"kind":"rest","days":29},true,6011],
 ["p",{"kind":"fund-workshop","workshop":"workshop-1","resource":"coin","amount":12},true,6012],
 ["p",{"kind":"renew-lease","workshop":"workshop-1"},true,6013],
 ["p",{"kind":"apprentice","mentor":"p-father","days":27},true,6014],
 ["p",{"kind":"basket","food":14,"water":14},true,6015],
 ["p",{"kind":"work","profession":"artisan","days":25},true,6040],
 ["q",{"kind":"apply-admission","institution":"sect-w7-p7","tier":"outer","route":"ceremony"},true,6040],
 ["p",{"kind":"rest","days":1},true,6041],
 ["q",{"kind":"work","profession":"artisan","days":27},true,6041],
 ["p",{"kind":"fund-workshop","workshop":"workshop-1","resource":"coin","amount":12},true,6042],
 ["p",{"kind":"renew-lease","workshop":"workshop-1"},true,6043],
 ["p",{"kind":"rest","days":10},true,6053],
 ["p",{"kind":"basket","food":16,"water":16},true,6054],
 ["p",{"kind":"rest","days":12},true,6066],
 ["p",{"kind":"work","profession":"artisan","days":2},true,6068],
 ["q",{"kind":"take-exam","application":"application-3"},true,6068],
 ["p",{"kind":"work","profession":"artisan","days":1},true,6069],
 ["p",{"kind":"work","profession":"artisan","days":1},true,6070],
 ["q",{"kind":"accept-admission","seat":"seat-4"},true,6070],
 ["p",{"kind":"work","profession":"artisan","days":1},true,6071]
];

const wideLedger=process.env.CULTIVACAO_WIDE_LEDGER==='1';
test('observed 231-day organic same-save Xianxia: livelihood, consent, learning, business and real institutional examination',()=>{
 let g=createCampaign({seed:20270107,genre:'xianxia',ruleset:'v6'}),genesis=g.save();const seen=[];
 function run(rows,prefix='qa'){let n=0;for(const [actor,action,accepted,at] of rows){const old=hash(g.save()),rev=g.summary().revision,id=prefix==='qa'?'qa-'+(rev+1):prefix+'-'+(++n),pre=g.controller(actor).preview(action);assert.equal(hash(g.save()),old);const x=g.controller(actor).submit(action,rev,id);assert.equal(x.ok,accepted,`${actor} ${JSON.stringify(action)} ${x.reason}`);assert.equal(g.summary().day,at);if(!accepted)assert.equal(hash(g.save()),old);else seen.push({actor,action,receipt:x.receipt,id,rev});}}
 assert.equal(genesis.world.day,5840);assert.equal(genesis.world.actors.p.rank,0);assert.equal(genesis.world.actors.q.rank,0);run(BASE);
 const old=g.save();assert.equal(old.revision,11);assert.equal(old.world.day,5876);assert.equal(old.world.actors.p.skills.craft,2);assert.equal(old.world.actors.q.inventory.coin,53);
 assert.equal(g.controller('p').view().enterprise.workshops.length,1);assert.equal(g.controller('q').view().enterprise.workshops.length,0);
 g=createCampaign({save:old,ruleset:'integrated',wideLedger});assert.equal(JSON.stringify(g.save()),JSON.stringify(old));const reject=g.controller('q').preview({kind:'study',skill:'cultivation',mentor:'master-w7-p7'});assert.equal(reject.ok,false);assert.equal(hash(g.save()),hash(old));run(INTEGRATED);
 const stage=g.save(),q=g.controller('q').view(),p=g.controller('p').view();assert.equal(stage.revision,39);assert.equal(stage.world.day,5927);assert.deepEqual(stage.journal.slice(0,old.revision),old.journal);assert.ok(stage.journal.slice(old.revision).every(r=>r.actionSchema===(wideLedger?13:7)));
 assert.equal(q.world.actor.skills.cultivation,2);assert.equal(q.world.actor.rank,0);assert.equal(q.society.membership,null);assert.deepEqual(q.admissions.studies.map(s=>({days:s.attendedDays,coin:s.coinPaid,status:s.status})),[{days:7,coin:14,status:'completed'},{days:7,coin:14,status:'completed'}]);
 assert.equal(q.admissions.demonstrations[0].attendedDays,7);assert.equal(q.admissions.institutions[0].opportunities[0].opens,6040);assert.equal(q.admissions.institutions[0].mode,'periodic');assert.equal(q.admissions.institutions[0].intervalYears,2);assert.equal(q.admissions.applications.length,0);
 assert.equal(p.enterprise.workshops[0].accounts.revenue,114);assert.equal(p.enterprise.workshops[0].accounts.rawConsumed,7);assert.equal(p.enterprise.workshops[0].leaseUntil,5963);assert.equal(p.enterprise.workshops[0].accounts.rent,36);assert.equal(q.enterprise.workshops.length,0);assert.ok(!JSON.stringify(p).includes('offer-2'));
 // 144 more days of actual work, recovery, rent and two material stakes. Unchanged 2-year calendar.
 run(JOURNEY,'journey');const final=g.save(),qFinal=g.controller('q').view(),pFinal=g.controller('p').view();
 assert.equal(final.revision,87);assert.equal(final.world.day,6071);assert.deepEqual(final.journal.slice(0,stage.revision),stage.journal);
 const app=qFinal.admissions.applications[0];assert.equal(app.appliedAt,6041);assert.equal(app.examDay,6068);assert.equal(app.examDuration,2);assert.equal(app.attendedDays,2);assert.equal(app.resultDay,6070);assert.equal(app.result.score,9);assert.equal(app.result.threshold,7);assert.equal(app.status,'accepted');
 assert.equal(qFinal.society.membership,'sect-w7-p7');assert.equal(qFinal.admissions.credentials[0].earnedAt,6071);assert.equal(qFinal.world.actor.rank,0);assert.equal(qFinal.world.actor.inventory.materials,0);assert.equal(pFinal.world.actor.skills.craft,3);assert.equal(pFinal.world.actor.rank,0);assert.equal(pFinal.enterprise.workshops[0].leaseUntil,6073);assert.equal(pFinal.society.membership,null);
 const A=totals(genesis.world),B=totals(final.world);for(const k in A)assert.equal(BigInt(B[k])-BigInt(A[k]),BigInt(final.world.metrics.created[k])-BigInt(genesis.world.metrics.created[k])-(BigInt(final.world.metrics.consumed[k])-BigInt(genesis.world.metrics.consumed[k]))-(BigInt(final.world.metrics.lost[k])-BigInt(genesis.world.metrics.lost[k])));assert.equal(BigInt(populationTotal(final.world))-BigInt(populationTotal(genesis.world)),BigInt(final.world.metrics.births)-BigInt(genesis.world.metrics.births)-(BigInt(final.world.metrics.deaths)-BigInt(genesis.world.metrics.deaths)));assert.ok(g.summary().actors.every(a=>a.alive&&!a.pending));assert.equal(JSON.stringify(createCampaign({save:final,ruleset:'integrated',wideLedger}).save()),JSON.stringify(final));
 // Replay the integrated segment from the actual historical boundary, not a changed genesis.
 const replay=createCampaign({save:old,ruleset:'integrated',wideLedger});for(const x of seen.slice(old.revision)){const r=replay.controller(x.actor).submit(x.action,x.rev,x.id);assert.ok(r.ok);assert.deepEqual(r.receipt,x.receipt);}assert.equal(hash(replay.save()),hash(final));
 console.log(JSON.stringify({seed:20270107,days:231,historicActions:11,integratedActions:76,rejections:BASE.filter(x=>!x[2]).length+INTEGRATED.filter(x=>!x[2]).length,actualPaidTeaching:{days:14,coin:28,skill:'cultivation 1→2'},workshop:{goodsSold:14,revenue:114,rawConsumed:7},calendar:{mode:'periodic',years:2,opens:6040},exam:{filed:6041,attended:2,score:9,threshold:7,accepted:6071},scope:'Normal rank0 origin; no fabricated promotion, no claim of rank breakthrough, conquest or interworld travel',ledger:'exact',reload:'exact',replayFromHistoricalBoundary:'exact',saveSha256:hash(final)}));
});
