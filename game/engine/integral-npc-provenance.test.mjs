import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';import {createCampaign} from './integral-engine.mjs';
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex'),mode='dynasty-livelihood-npc-v1';
function rehash(s){const {journal,initialHash,stateHash,...body}=s;s.stateHash=sha(body);const r=journal.at(-1);r.stateHash=s.stateHash;const {recordHash,...rest}=r;r.recordHash=sha(rest);return s;}
function play(source){const g=source({seed:20270103,genre:'xianxia',prologueYears:0,ruleset:mode,wideLedger:true});for(const slot of ['p','q'])assert.ok(g.controller(slot).submit({kind:'live',days:60},g.summary().revision,'npc-provenance-'+slot).ok);return g;}
test('real completed NPC task sources: reject fabricated talk/title, arbitrary route, fake payment, false personal aid and invented visited evidence',async()=>{
 const ref=process.env.CULTIVACAO_NPC_PROVENANCE_REFERENCE,source=ref?(await import(pathToFileURL(ref))).createCampaign:createCampaign,g=play(source),genuine=g.save(),raw=g.saveJSON(),z=genuine.world.society.npcAmbitions,pick=k=>Object.values(z.tasks).find(t=>t.status==='completed'&&t.action.kind===k),talk=pick('talk'),journey=pick('travel'),procure=pick('basket'),aid=pick('personal-aid'),prospect=pick('prospect'),study=pick('study');assert.ok(talk&&journey&&procure&&aid&&prospect&&study);assert.equal(createCampaign({saveJSON:raw}).saveJSON(),raw);
 const reject=mutate=>{const b=structuredClone(genuine);mutate(b,b.world.society.npcAmbitions);assert.throws(()=>createCampaign({save:rehash(b)}),/Invalid/);};
 reject((b,z)=>z.tasks[talk.id].result={type:'household-formed',household:'invented-household',target:'q',title:'Overlord'});
 reject((b,z)=>z.tasks[talk.id].result.topic='An invented public statement');
 reject((b,z)=>{const t=z.tasks[journey.id],dst=b.world.actors.q.site;t.action.to=dst;t.route.id='invented-road';t.route.toSite=dst;t.result.site=dst;});
 reject((b,z)=>z.tasks[procure.id].result.coin=0);
 reject((b,z)=>z.tasks[procure.id].result.coin++);
 reject((b,z)=>z.tasks[aid.id].result={type:'personal-aid',target:'q',resource:'essence',amount:999});
 reject((b,z)=>z.people[journey.actor].visited[b.world.actors.q.site]=journey.endedAt);
 reject((b,z)=>z.people[prospect.actor].attempted[prospect.site+'|'+prospect.action.resource]=prospect.endedAt-1);
 reject((b,z)=>z.tasks[study.id].result.level=9);
 assert.equal(g.saveJSON(),raw);
});
