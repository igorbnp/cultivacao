import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeMacroWorld} from './fixtures/macro-scenario.mjs';
import {createCampaign} from './engine/integral-engine.mjs';
import {totals,populationTotal} from './engine/integral-world.mjs';
import {resourceLedgerDelta,populationLedgerDelta} from './engine/integral-wide-ledger.mjs';
import {clanSummary} from './engine/integral-clans.mjs';

const namedPerClan=Number(process.argv[2]??1024),days=Number(process.argv[3]??30),start=performance.now();
const {world,domains}=makeMacroWorld({namedPerClan,targetAffiliates:2_000_000});
const g=createCampaign({world,prologueYears:0,ruleset:'dynasty-livelihood-clans-v1',wideLedger:true,creative:true,culturePractice:true,mystery:true,npcAmbitions:true});
const a=g.save().world;let seq=0;
while(g.summary().day<days){
 assert.ok(seq<10+days*4,"Campaign stopped advancing; inspect both controller states.");
 const prior=seq;
 const remaining=days-g.summary().day;
 for(const k of ['p','q']){
  const c=g.controller(k),v=c.view();
  if(v.pending||!v.needsDecision)continue;
  const r=c.submit({kind:'live',days:Math.min(remaining,365)},v.revision,'macro-npc-'+(++seq));assert.ok(r.ok,r.reason);
 }
 assert.ok(seq>prior,"Campaign has no eligible controller action.");
}
const end=g.save(),b=end.world,A=totals(a),B=totals(b);
for(const k in A)assert.equal(BigInt(B[k])-BigInt(A[k]),resourceLedgerDelta(a.metrics,b.metrics,k));
assert.equal(BigInt(populationTotal(b))-BigInt(populationTotal(a)),populationLedgerDelta(a.metrics,b.metrics));
assert.deepEqual(end.journal.at(-1).rulesetFeatures,{dynasty:1,livelihood:1,civic:1,wideLedger:1,creative:1,culturePractice:1,regional:1,npcAmbitions:1,mystery:1,clans:1});
assert.ok(b.society.npcAmbitions.metrics.completed>0);
const raw=g.saveJSON();assert.equal(createCampaign({saveJSON:raw}).saveJSON(),raw);
console.log(JSON.stringify({namedPerClan,days:b.day,clans:domains.map(d=>clanSummary(b,d.clan)),ambitions:b.society.npcAmbitions.metrics,ledger:'exact',reload:'byte-exact',ms:performance.now()-start,bytes:Buffer.byteLength(raw),sha:createHash('sha256').update(raw).digest('hex')}));
