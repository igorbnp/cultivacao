import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {createCampaign} from './integral-engine.mjs';import {makeMacroWorld} from '../fixtures/macro-scenario.mjs';import {totals,populationTotal} from './integral-world.mjs';import {resourceLedgerDelta,populationLedgerDelta} from './integral-wide-ledger.mjs';
const opts={prologueYears:0,ruleset:'dynasty-livelihood-civic-npc-v1',wideLedger:true,clans:true,clanSuccession:true,npcLivelihoodResilience:true};
const phase=(s,a)=>{let h=s.seed;for(const c of a.id)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;return h%7;},working=(s,a,day)=>{const q=((day-phase(s,a))%7+7)%7;return q!==0&&q!==1;};
function fixture(){const {world:w}=makeMacroWorld({namedPerClan:128});const chosen=[];
 for(const b of Object.values(w.clans.branches)){const officer=w.actors[b.officer],a=Object.values(w.actors).find(a=>a.site===b.site&&a.faction===b.clan&&a.traits.profession==='farmer'&&a.id!==b.officer);if(!a||['p','q'].includes(officer.id)||!working(w,officer,2)||chosen.length===5)continue;
  const site=w.locality.sites[b.site];b.stock.food=b.stock.water=10000;b.stock.coin=100;site.stock.food=10000;site.stock.water=0;site.stock.coin=100;
  officer.energy=100;officer.inventory.food=officer.inventory.water=10;
  a.inventory.food=a.inventory.water=a.inventory.coin=0;a.energy=40;a.traits.familySupport=false;
  chosen.push({branch:b.id,actor:a.id,officer:officer.id,site:b.site});
 }assert.equal(chosen.length,5);return {w,chosen};}
let seq=0;function day(g,n){for(const k of ['p','q']){const c=g.controller(k),r=c.submit({kind:'live',days:n},c.view().revision,'clan-crisis-test-'+(++seq));assert.ok(r.ok,JSON.stringify(r));}}
function ledger(a,b){for(const k of Object.keys(totals(a)))assert.equal(BigInt(totals(b)[k])-BigInt(totals(a)[k]),resourceLedgerDelta(a.metrics,b.metrics,k));assert.equal(BigInt(populationTotal(b))-BigInt(populationTotal(a)),populationLedgerDelta(a.metrics,b.metrics));}
test('actual local crisis sale after observed distress permits real work; authority, reserve, cash and occupation negatives',()=>{
 const {w,chosen:[good,dry,noCash,absent,unwilling]}=fixture();
 // Declared origin circumstances only; all distress and transactions emerge
 // through accepted scheduler days.
 w.clans.branches[dry.branch].stock.water=2;w.locality.sites[noCash.site].stock.coin=0;w.actors[unwilling.officer].traits.clanDutyConsent=false;
 const officer=w.actors[absent.officer],route=Object.values(w.locality.sites).find(s=>s.id!==absent.site&&s.region!==officer.region);assert.ok(route);officer.site=route.id;officer.region=route.region;
 const base=createCampaign({world:w,...opts});day(base,1);const raw=base.saveJSON(),prefix=base.save().journal,before=base.save().world;assert.equal(before.actors[good.actor].traits.waterMissed,1);
 const old=createCampaign({saveJSON:raw}),fixed=createCampaign({saveJSON:raw,clanCrisisExchange:true});assert.equal(fixed.saveJSON(),raw);day(old,1);day(fixed,1);
 const a=old.save().world,b=fixed.save().world,find=(s,id)=>s.events.filter(e=>e.kind==='clan-crisis-exchange'&&e.branch===id&&e.day===2),sales=find(b,good.branch),oldFarmer=a.actors[good.actor],newFarmer=b.actors[good.actor];
 assert.equal(find(a,good.branch).length,0);assert.ok(sales.some(e=>e.resource==='water'&&e.amount>0));assert.equal(b.clans.branches[good.branch].metrics.officerDays,before.clans.branches[good.branch].metrics.officerDays+1);assert.equal(b.actors[good.officer].energy,before.actors[good.officer].energy-1);
 for(const x of [dry,noCash,absent,unwilling])assert.equal(find(b,x.branch).length,0,x.branch);
 assert.equal(oldFarmer.traits.workDays??0,before.actors[good.actor].traits.workDays??0);assert.equal(newFarmer.traits.workDays,(before.actors[good.actor].traits.workDays??0)+1);
 assert.ok(newFarmer.inventory.water>0);assert.equal(newFarmer.traits.profession,'farmer');assert.ok(b.clans.branches[good.branch].stock.water>=b.clans.branches[good.branch].essentialCount*90);
 ledger(before,a);ledger(before,b);assert.deepEqual(fixed.save().journal.slice(0,prefix.length),prefix);assert.ok(fixed.save().journal.slice(prefix.length).every(r=>r.rulesetFeatures.clanCrisisExchange===1));assert.equal(createCampaign({saveJSON:fixed.saveJSON()}).saveJSON(),fixed.saveJSON());
 const recompute=bad=>{const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex'),{journal,initialHash,stateHash,...body}=bad;bad.stateHash=hash(body);let previous=initialHash;for(const r of journal){r.previousHash=previous;if(r===journal.at(-1))r.stateHash=bad.stateHash;const {recordHash,...rest}=r;r.recordHash=hash(rest);previous=r.recordHash;}return bad;};
 const inflated=fixed.save();inflated.world.society.clanCrisisExchange.sold={food:0,water:999999};assert.throws(()=>createCampaign({save:recompute(inflated)}),/Invalid/);const wrong=fixed.save();wrong.world.events.find(e=>e.kind==='clan-crisis-exchange').coin++;assert.throws(()=>createCampaign({save:recompute(wrong)}),/Invalid/);
 console.log(JSON.stringify({day:b.day,sales,oldFarmer:{hp:oldFarmer.hp,water:oldFarmer.inventory.water},newFarmer:{hp:newFarmer.hp,water:newFarmer.inventory.water,work:newFarmer.traits.lastChoice}}));
 day(old,20);day(fixed,20);const longOld=old.save().world,longNew=fixed.save().world,legacy=longOld.actors[good.actor],survivor=longNew.actors[good.actor];console.log(JSON.stringify({day:longNew.day,legacy:{alive:legacy.alive,hp:legacy.hp},candidate:{alive:survivor.alive,hp:survivor.hp,energy:survivor.energy,workDays:survivor.traits.workDays},exchanges:longNew.events.filter(e=>e.kind==='clan-crisis-exchange').reduce((m,e)=>({amount:m.amount+e.amount,coin:m.coin+e.coin}),{amount:0,coin:0})}));assert.equal(legacy.alive,false);assert.equal(survivor.alive,true);ledger(before,longOld);ledger(before,longNew);assert.equal(createCampaign({saveJSON:fixed.saveJSON()}).saveJSON(),fixed.saveJSON());
});
test('no previously observed distress means no speculative warehouse sale',()=>{
 const {w,chosen:[good]}=fixture(),g=createCampaign({world:w,...opts,clanCrisisExchange:true}),before=g.save().world;assert.equal(before.actors[good.actor].traits.waterMissed??0,0);day(g,1);const after=g.save().world;
 assert.equal(after.events.some(e=>e.kind==='clan-crisis-exchange'&&e.branch===good.branch),false);assert.equal(after.actors[good.actor].traits.waterMissed,1);ledger(before,after);
});
