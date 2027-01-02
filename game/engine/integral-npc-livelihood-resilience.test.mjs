import test from 'node:test';import assert from 'node:assert/strict';
import {balancedSubsistenceQuote} from './integral-npc-livelihood-resilience.mjs';
import {createCampaign} from './integral-engine.mjs';import {makeMacroWorld} from '../fixtures/macro-scenario.mjs';import {totals,populationTotal} from './integral-world.mjs';import {resourceLedgerDelta,populationLedgerDelta} from './integral-wide-ledger.mjs';
const opts={prologueYears:0,ruleset:'dynasty-livelihood-civic-npc-v1',wideLedger:true,clans:true,clanSuccession:true,npcRecovery:true};
function fixture(){const {world:w}=makeMacroWorld({namedPerClan:128});const targets=[];
 for(const b of Object.values(w.clans.branches)){const a=Object.values(w.actors).find(a=>a.site===b.site&&a.faction===b.clan&&a.traits.profession==='teacher'&&a.id!==b.officer);if(!a||targets.length===2||targets.some(t=>t.site===b.site))continue;
  const site=w.locality.sites[b.site];b.stock.food=100;b.stock.water=0;b.stock.coin=0;
  for(const k of ['food','water']){a.inventory[k]=0;site.stock[k]=10000;}a.inventory.coin=0;a.energy=20;a.traits.familySupport=false;
  // Second locality has no lawful paid work or relief and no water stock.
  if(targets.length){site.stock.food=site.stock.water=site.stock.coin=0;}
  targets.push({actor:a.id,branch:b.id,site:b.site,rank:a.rank});
 }assert.equal(targets.length,2);return {w,targets};}
let seq=0;function day(g,n){for(const k of ['p','q']){const c=g.controller(k),r=c.submit({kind:'live',days:n},c.view().revision,'npc-resilience-test-'+(++seq));assert.ok(r.ok,JSON.stringify(r));}}
function ledger(a,b){for(const k of Object.keys(totals(a)))assert.equal(BigInt(totals(b)[k])-BigInt(totals(a)[k]),resourceLedgerDelta(a.metrics,b.metrics,k));assert.equal(BigInt(populationTotal(b))-BigInt(populationTotal(a)),populationLedgerDelta(a.metrics,b.metrics));}
test('actual old vs opted-in unfunded teacher livelihood, finite partial support and no invented alternatives',{timeout:180000},()=>{
 const {w,targets:[good,dry]}=fixture(),base=createCampaign({world:w,...opts});day(base,1);const raw=base.saveJSON(),prefix=base.save().journal,before=base.save().world;assert.equal(before.society.npcAmbitions.people[good.actor],undefined);assert.equal(before.actors[good.actor].traits.profession,'teacher');assert.equal(before.clans.branches[good.branch].stock.food,100);
 const old=createCampaign({saveJSON:raw}),fixed=createCampaign({saveJSON:raw,npcLivelihoodResilience:true});assert.equal(fixed.saveJSON(),raw);day(old,20);day(fixed,20);
 const a=old.save().world,b=fixed.save().world,t=b.actors[good.actor],n=b.actors[dry.actor],dead=a.actors[good.actor],aid=b.society.npcLivelihoodResilience.partialRations;
 console.log(JSON.stringify({old:{alive:dead.alive,hp:dead.hp,energy:dead.energy,coin:dead.inventory.coin},fixed:{alive:t.alive,hp:t.hp,energy:t.energy,coin:t.inventory.coin,work:t.traits.lastChoice,days:t.traits.workDays},dry:{alive:n.alive,hp:n.hp,energy:n.energy,coin:n.inventory.coin},aid,branch:b.clans.branches[good.branch].metrics}));
 assert.equal(dead.alive,false);assert.equal(t.alive,true);assert.ok(t.traits.workDays>0);assert.equal(t.traits.profession,'teacher');assert.equal(t.rank,good.rank);assert.equal(t.faction,before.actors[good.actor].faction);assert.ok(b.society.institutions[t.faction].members.includes(t.id));assert.equal(b.clans.branches[good.branch].metrics.rationsPaid,0);assert.equal(b.clans.branches[good.branch].metrics.dutyDays,0);assert.equal(b.clans.branches[good.branch].metrics.coinWages,0);assert.ok(aid.food>0);assert.equal(aid.water,0);assert.ok(b.clans.branches[good.branch].stock.food<100);assert.ok(n.hp<before.actors[dry.actor].hp);assert.equal(n.energy,before.actors[dry.actor].energy);assert.ok(n.traits.waterMissed>0);assert.equal(n.traits.workDays??0,0);
 ledger(before,a);ledger(before,b);assert.deepEqual(fixed.save().journal.slice(0,prefix.length),prefix);assert.ok(fixed.save().journal.slice(prefix.length).every(r=>r.rulesetFeatures.npcLivelihoodResilience===1));assert.equal(createCampaign({saveJSON:fixed.saveJSON()}).saveJSON(),fixed.saveJSON());
});
test('actual fallback communal draw uses shared reserve and no second paid work',()=>{
 const {w,targets:[good,dry]}=fixture(),a=w.actors[good.actor],site=w.locality.sites[good.site];
 // No employment: no food wage available; branch food alone keeps this
 // worker eligible. Communal water is physically accessible above reserve.
 site.stock.food=0;site.stock.coin=0;site.stock.water=site.population*(site.access.water.reserveDays??7)+100;assert.equal(site.access.water.kind,'communal');
 // Negative companion already has no accessible water.
 const g=createCampaign({world:w,...opts,npcLivelihoodResilience:true}),before=g.save().world;day(g,1);const after=g.save().world,t=after.actors[good.actor],n=after.actors[dry.actor];
 assert.equal(t.traits.lastChoice.kind,'draw-water-for-subsistence');assert.equal(t.traits.lastChoice.water,4);assert.equal(t.energy,19);assert.equal(t.inventory.water,4);assert.equal(t.traits.workDays??0,0);assert.equal(t.traits.profession,'teacher');assert.equal(after.clans.branches[good.branch].metrics.rationsPaid,0);assert.notEqual(n.traits.lastChoice?.kind,'draw-water-for-subsistence');assert.equal(n.energy,20);ledger(before,after);assert.equal(createCampaign({saveJSON:g.saveJSON()}).saveJSON(),g.saveJSON());
});
test('actual monthly procurement maximizes paired rations under same budget and preserves cash when complement unavailable',()=>{
 const {world:w}=makeMacroWorld({namedPerClan:128});w.day=28;
 const branches=Object.values(w.clans.branches).filter(b=>!['p','q'].includes(b.officer)&&w.actors[b.officer]?.alive&&w.actors[b.officer].site===b.site).slice(0,3);assert.equal(branches.length,3);
 for(const [i,b] of branches.entries()){
  const site=w.locality.sites[b.site],affiliates=Object.values(b.affiliates).reduce((n,a)=>n+a.child+a.adult+a.elder,0),admin=Math.max(1,Math.ceil(affiliates/5000));
  b.stock.food=b.stock.water=0;b.stock.coin=admin*2+(i===2?0:6);b.stock.materials=Math.max(b.stock.materials,Math.ceil(affiliates/1000));
  for(const a of Object.values(w.actors).filter(a=>a.site===b.site))for(const k of ['food','water'])a.inventory[k]=Math.max(a.inventory[k],10);
  for(const k of ['food','water'])site.stock[k]=Math.min(site.capacity[k],site.population*30+100000);
  if(i===1)site.stock.water=0;
 }
 const base=createCampaign({world:w,...opts});day(base,1);const raw=base.saveJSON(),prefix=base.save().journal,before=base.save().world;assert.equal(before.day,29);
 const old=createCampaign({saveJSON:raw}),fixed=createCampaign({saveJSON:raw,npcLivelihoodResilience:true});assert.equal(fixed.saveJSON(),raw);day(old,1);day(fixed,1);
 const a=old.save().world,b=fixed.save().world,find=(s,id)=>s.events.find(e=>e.kind==='clan-subsistence-purchased'&&e.branch===id&&e.day===30),source=branches[0].id,legacy=find(a,source),balanced=find(b,source);assert.ok(legacy&&balanced);
 assert.deepEqual([legacy.food,legacy.water,legacy.coin],[3,0,6]);assert.deepEqual([balanced.food,balanced.water,balanced.coin],[2,2,6]);assert.equal(Math.min(b.clans.branches[source].stock.food,b.clans.branches[source].stock.water),2);assert.ok(b.clans.branches[source].metrics.administrationPaid>0);assert.ok(b.locality.sites[branches[0].site].stock.food>=b.locality.sites[branches[0].site].population*30&&b.locality.sites[branches[0].site].stock.water>=b.locality.sites[branches[0].site].population*30);
 for(const x of branches.slice(1)){assert.equal(find(b,x.id),undefined);assert.equal(b.clans.branches[x.id].stock.food,0);assert.equal(b.clans.branches[x.id].stock.water,0);}
 const scarce=branches[1].id;assert.ok(find(a,scarce));assert.equal(b.clans.branches[scarce].stock.coin-a.clans.branches[scarce].stock.coin,find(a,scarce).coin);
 ledger(before,a);ledger(before,b);assert.deepEqual(fixed.save().journal.slice(0,prefix.length),prefix);assert.equal(createCampaign({saveJSON:fixed.saveJSON()}).saveJSON(),fixed.saveJSON());console.log(JSON.stringify({legacy:[legacy.food,legacy.water,legacy.coin],balanced:[balanced.food,balanced.water,balanced.coin],scarceBudgetRetained:find(a,scarce).coin,day:b.day}));
});
test('bounded paired quote equals exhaustive max-pairs/minimum-cost oracle',()=>{
 for(let f=0;f<=4;f++)for(let w=0;w<=4;w++)for(let af=0;af<=4;af++)for(let aw=0;aw<=4;aw++)for(let cf=1;cf<=3;cf++)for(let cw=1;cw<=3;cw++)for(let coin=0;coin<=8;coin++){
  const initial=Math.min(f,w);let best={pairs:initial,cost:0,food:0,water:0};
  for(let food=0;food<=af;food++)for(let water=0;water<=aw;water++){
   const pairs=Math.min(4,f+food,w+water),cost=food*cf+water*cw;if(cost>coin)continue;
   if(pairs>best.pairs||pairs===best.pairs&&cost<best.cost)best={pairs,cost,food,water};
  }
  const q=balancedSubsistenceQuote({stock:{food:f,water:w}},{stock:{food:af+2,water:aw+2},trade:{buy:{food:cf,water:cw}}},4,2,coin);
  assert.deepEqual(q,best.pairs>initial?{food:best.food,water:best.water}:null);
 }
});
