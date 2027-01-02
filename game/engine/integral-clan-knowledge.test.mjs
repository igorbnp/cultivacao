import test from 'node:test';import assert from 'node:assert/strict';
import {makeMacroWorld} from '../fixtures/macro-scenario.mjs';
import {ensureActorSite} from './integral-locality.mjs';
import {createCampaign} from './integral-engine.mjs';

test('distant unreported loyalty cannot be inferred from renewal preview at the council',()=>{
 // Prepared matched historical situation only: both founders have identical
 // received day-1640 reports and legal near-expiry charter. Hidden current
 // branch loyalty is the single counterfactual difference. No hidden
 // state edit is exposed to a player in the running campaign.
 const {world,domains}=makeMacroWorld({namedPerClan:128});world.day=1645;
 const b=Object.values(world.clans.branches).find(b=>b.clan===domains[0].clan&&b.region==='w0-p7-r1'),p=world.actors.p,g=world.society.institutions['government-'+b.polity],o=world.actors[g.leader];
 p.region=g.region;ensureActorSite(world,p,g.site);world.society.contacts.p[o.id]={name:o.name,region:o.region,site:o.site,seenAt:world.day};(world.society.contacts[o.id]??={}).p={name:p.name,region:p.region,site:p.site,seenAt:world.day};b.reports.p.day=1640;b.reports.p.loyalty=70;b.reports.p.metrics.administrationPaid=1;b.metrics.administrationPaid=1;
 const probes=[20,90].map(loyalty=>{const w=structuredClone(world);w.clans.branches[b.id].loyalty=loyalty;const campaign=createCampaign({world:w,ruleset:'dynasty-livelihood-clans-v1',wideLedger:true,prologueYears:0}),raw=campaign.saveJSON(),c=campaign.controller('p'),v=c.view(),pre=c.preview({kind:'clan-renew-license',branch:b.id});assert.equal(v.clans.branches.find(z=>z.id===b.id).report.loyalty,70);assert.equal(campaign.saveJSON(),raw);return pre;});
 assert.ok(probes[0].ok);assert.deepEqual(probes[0],probes[1]);
});
