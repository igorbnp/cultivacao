import assert from 'node:assert/strict';import test from 'node:test';
import {createCampaign} from './engine/integral-engine.mjs';
const rest={kind:'rest',days:1};
test('raw canonical campaign preserves exact bytes, ordinary object caller remains isolated, receipts cannot alias state',()=>{
 const original=createCampaign({seed:991,prologueYears:0,ruleset:'integrated'}),raw=original.saveJSON();assert.equal(raw,JSON.stringify(original.save()));
 const object=original.save(),other=createCampaign({save:object,ruleset:'integrated'});object.world.actors.p.hp=0;assert.equal(other.saveJSON(),raw);
 const game=createCampaign({saveJSON:raw,ruleset:'integrated'});assert.equal(game.saveJSON(),raw);assert.deepEqual(game.controller('p').view(),original.controller('p').view());
 const result=game.controller('p').submit(rest,0,'canonical-1');assert.ok(result.ok);const own=game.lastCommitted('p');assert.equal(own.requestId,'canonical-1');own.action.days=90;own.receipt.revision=100;assert.equal(game.lastCommitted('p').action.days,1);assert.equal(game.lastCommitted('p').receipt.revision,1);assert.equal(game.lastCommitted('q'),null);
 const next=game.saveJSON(),loaded=createCampaign({saveJSON:next,ruleset:'integrated'});assert.equal(loaded.saveJSON(),next);assert.ok(loaded.controller('p').submit(rest,0,'canonical-1').replayed);
});
test('raw constructor rejects ambiguous/noncanonical, conflicting input, corruption and wrong genre',()=>{
 const game=createCampaign({seed:991,prologueYears:0,ruleset:'integrated',genre:'xianxia'}),raw=game.saveJSON();
 assert.throws(()=>createCampaign({saveJSON:' '+raw}),/not canonical/);assert.throws(()=>createCampaign({saveJSON:raw.replace('{','{"version":4,')}),/not canonical/);assert.throws(()=>createCampaign({saveJSON:'{'}),/Invalid save JSON/);assert.throws(()=>createCampaign({saveJSON:raw,save:game.save()}),/not both/);assert.throws(()=>createCampaign({saveJSON:raw,world:{}}),/not both/);assert.throws(()=>createCampaign({saveJSON:raw,genre:'xuanhuan'}),/Genre profile/);
 const bad=game.save();bad.world.day+=1;assert.throws(()=>createCampaign({saveJSON:JSON.stringify(bad)}),/Invalid save/);
});
