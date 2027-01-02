/** Optional large synthetic scenario fixture. No new world state is persisted. */
import assert from 'node:assert/strict';import {pathToFileURL} from 'node:url';import path from 'node:path';
import {createCampaign} from './engine/integral-engine.mjs';import {resourceLedgerDelta,populationLedgerDelta} from './engine/integral-wide-ledger.mjs';
import {totals,populationTotal} from './engine/integral-world.mjs';
const fixture=process.env.CULTIVACAO_CLAN_FIXTURE_MODULE;if(!fixture)throw Error('Specify CULTIVACAO_CLAN_FIXTURE_MODULE with a synthetic makeLargeBase fixture.');
const size=Number(process.argv[2]??1024);if(!Number.isSafeInteger(size)||size<15||size>20000)throw Error('Named members per clan: 15..20000.');
const started=performance.now(),{makeLargeBase}=await import(pathToFileURL(path.resolve(fixture))),{world,domains}=makeLargeBase({namedPerClan:size}),g=createCampaign({world,prologueYears:0,ruleset:'dynasty-livelihood-npc-v1',wideLedger:true,...(process.env.CULTIVACAO_ALL_FEATURES==='1'?{ruleset:'dynasty-livelihood-civic-npc-v1',creative:true,culturePractice:true,mystery:true}:{})}),before=g.save().world,genesis=performance.now();
for(const slot of ['p','q']){const r=g.controller(slot).submit({kind:'live',days:30},g.summary().revision,'scale-'+slot);assert.ok(r.ok,r.reason);}
const s=g.save().world,z=s.society.npcAmbitions,counts={},people=new Set(),parallel=new Array(31).fill(0);
for(const t of Object.values(z.tasks)){const k=t.action.kind+'/'+t.status;counts[k]=(counts[k]??0)+1;if(t.status==='completed')people.add(t.actor);for(let day=t.startDay+1;day<=Math.min(t.endedAt??30,30);day++)parallel[day]++;}
const a=totals(before),b=totals(s),ledger=Object.fromEntries(Object.keys(a).map(k=>[k,BigInt(b[k])-BigInt(a[k])===resourceLedgerDelta(before.metrics,s.metrics,k)]));assert.ok(Object.values(ledger).every(Boolean));assert.equal(BigInt(populationTotal(s))-BigInt(populationTotal(before)),populationLedgerDelta(before.metrics,s.metrics));
const raw=g.saveJSON();assert.equal(createCampaign({saveJSON:raw}).saveJSON(),raw);
console.log(JSON.stringify({named:Object.keys(s.actors).length,day:s.day,ledgerEncoding:g.summary().ledgerEncoding,considered:Object.keys(z.people).length,completedBy:people.size,peakConcurrentTasks:Math.max(...parallel),tasks:z.metrics,counts,domains:domains.map(d=>({affiliatedNamed:d.namedMembers,domainResidents:d.residentPopulation})),ledger,populationLedger:true,rawBytes:Buffer.byteLength(raw),genMs:Math.round(genesis-started),totalMs:Math.round(performance.now()-started),rssBytes:process.memoryUsage().rss}));
