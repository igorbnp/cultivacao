import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createScenario,validateScenario} from './scenario.mjs';
import {makeMacroWorld} from './fixtures/macro-scenario.mjs';
import {createCampaign} from './engine/integral-engine.mjs';
import {totals,populationTotal} from './engine/integral-world.mjs';
import {chooseRivalAction,reconstructRivalMemory,rankRivalCandidates} from './rival-planner.mjs';
import {strongClanLeader,strongClanAllows,rankStrongClanCandidates} from './strong-clan-rival.mjs';
const spec=validateScenario({scenario:'two-great-clans',scenarioNamed:128,createOnly:true});
const actualOptions={prologueYears:0,ruleset:'dynasty-livelihood-civic-npc-v1',wideLedger:true,creative:true,culturePractice:true,mystery:true,regional:true,clans:true,cast:true,geopolitics:true,clanSuccession:true,clanMission:true,civicMerit:true};
const choose=async (g,slot)=>{const c=g.controller(slot),v=c.view(),m=reconstructRivalMemory(v,g.actorHistory(slot));return chooseRivalAction(v,{memory:m,preview:x=>c.preview(x)});};
const commit=(g,slot,x,id)=>{const c=g.controller(slot),r=c.submit(x,c.view().revision,id);assert.equal(r.ok,true,r.reason);return r};
test('strong-clan plans only from own history; unchanged decision despite different hidden pending human duration',async()=>{
 const raw=createScenario(spec).saveJSON(),choices=[];
 for(const days of [1,90]){const g=createCampaign({saveJSON:raw});commit(g,'p',{kind:'rest',days},'human');const v=g.controller('q').view(),m=reconstructRivalMemory(v,g.actorHistory('q'));assert.ok(strongClanLeader(v));assert.doesNotMatch(JSON.stringify(v),/Lin Zhen/);const d=await chooseRivalAction(v,{memory:m,preview:x=>g.controller('q').preview(x)});assert.equal(d.status,'action');assert.equal(d.profile,'strong-clan');choices.push(d.action);}
 assert.deepEqual(choices[0],choices[1]);assert.equal(choices[0].kind,'clan-appoint-officer');
 const mortal=createCampaign({seed:20270103,prologueYears:0,ruleset:'integrated'}).controller('q').view();assert.equal(strongClanLeader(mortal),false);assert.notEqual(rankRivalCandidates(mortal).profile,'strong-clan');
});
test('synthetic projection negatives: actual local addressed proposal and licensed stock only, no duel or remote authority',()=>{
 const g=createScenario(spec),v=g.controller('q').view(),a=v.world.actor,b=v.clans.branches.find(b=>b.local),site=v.world.site.id;
 const visitor={id:'observed-visitor',name:'Visitor',rank:6,relation:-25,faction:'foreign',profession:'mentor'};v.world.actors.push(visitor);
 const incident={id:'local-incident',site,visitor:visitor.id,clan:visitor.faction,kind:'border-arrival',observedAt:0,asOf:0,status:'admitted',classification:'lawful-visitor',clanResponses:[]};
 const offer={id:'local-offer',incident:incident.id,host:a.id,hostClan:a.faction,site,visitor:visitor.id,branch:b.id,status:'offered',expiresAt:10,coin:30,food:5,water:5,term:30};
 v.geopolitics.incidents=[incident];v.geopolitics.audiences=[offer];
 const rank=()=>rankStrongClanCandidates(v,{commits:{},sites:{}}).map(x=>x.action);
 assert.ok(rank().some(x=>x.kind==='geo-answer-audience'&&x.answer==='accept'));assert.ok(rank().some(x=>x.kind==='geo-answer-audience'&&x.answer==='decline'));
 assert.ok(rank().some(x=>x.kind==='geo-clan-response'&&x.answer==='mediate'));assert.ok(!rank().some(x=>x.kind==='geo-review-arrival'||x.kind==='geo-impose-closure'));
 assert.equal(strongClanAllows(v,{kind:'offer-rivalry',target:visitor.id,discipline:'body'}),false);assert.equal(strongClanAllows(v,{kind:'respond-rivalry',offer:'x',stance:'engage'}),false);
 b.report.stock.food=1;assert.ok(!rank().some(x=>x.kind==='geo-answer-audience'&&x.answer==='accept'));assert.ok(rank().some(x=>x.kind==='geo-answer-audience'&&x.answer==='decline'));
 offer.host='unrelated';assert.ok(!rank().some(x=>x.kind==='geo-answer-audience'));offer.host=a.id;offer.site='remote';assert.ok(!rank().some(x=>x.kind==='geo-answer-audience'));
 incident.site='remote';assert.ok(!rank().some(x=>x.kind==='geo-clan-response'));
 v.civic.petitions=[{id:'own-local-mandate',applicant:a.id,institution:a.faction,site,status:'active',endsAt:100,grant:{resource:'materials',amount:10,day:0}},{id:'foreign-mandate',applicant:'other',institution:'foreign',site,status:'active',endsAt:100,grant:{resource:'materials',amount:10,day:0}}];
 v.civic.services=[{actor:a.id,commission:'own-local-mandate',resource:'materials',amount:4,day:0}];
 assert.deepEqual(rank().filter(x=>x.kind==='civic-commission'),[{kind:'civic-commission',petition:'own-local-mandate',resource:'materials',amount:6}]);
 v.regional.seats=[{id:'own-regional-seat',applicant:a.id,institution:a.faction,status:'active',endsAt:100,budgets:{[site]:{amount:10,delivered:2,returned:1}}},{id:'stale-regional-seat',applicant:a.id,institution:a.faction,status:'active-as-known',endsAt:100,budgets:{[site]:{amount:99,delivered:0,returned:0}}}];
 assert.deepEqual(rank().filter(x=>x.kind==='regional-deliver'),[{kind:'regional-deliver',seat:'own-regional-seat',amount:7}]);
 const gate=v.logistics.gates[0];gate.awakened=true;gate.open=true;
 assert.equal(strongClanAllows(v,{kind:'travel',to:gate.to}),false,'officer not delegated and credential absent');
 b.officer='other';assert.equal(strongClanAllows(v,{kind:'travel',to:gate.to}),false,'no credential');
 v.geopolitics.credentials=[{applicant:a.id,clan:a.faction,gate:gate.id,origin:a.region,status:'accepted',validUntil:100}];
 v.socialContinuity.gestations=[{status:'pending'}];assert.equal(strongClanAllows(v,{kind:'travel',to:gate.to}),false,'family obligation blocks trip');v.socialContinuity.gestations=[];
 a.inventory.food=1;assert.equal(strongClanAllows(v,{kind:'travel',to:gate.to}),false,'insufficient ration');a.inventory.food=2000;
 assert.equal(strongClanAllows(v,{kind:'travel',to:gate.to}),true,'only own visible conditions, still requires real preview');
});
test('actual underfunded own branch: institutional mission, physical transfer, proof, accounting; total stock conserved at preparation',async()=>{
 const {world}=makeMacroWorld({namedPerClan:128}),before=totals(world),population=populationTotal(world),a=world.actors.q,site=world.locality.sites[a.site],b=Object.values(world.clans.branches).find(b=>b.site===a.site&&b.clan===a.faction),t=world.society.institutions[a.faction];
 // Synthetic preparation transfers existing goods instead of minting/granting them.
 for(const k of ['food','water']){site.stock[k]+=a.inventory[k]-4;a.inventory[k]=4;}t.treasury.materials+=b.stock.materials-1;b.stock.materials=1;
 assert.deepEqual(totals(world),before);assert.equal(populationTotal(world),population);
 const g=createCampaign({...actualOptions,world});commit(g,'p',{kind:'rest',days:3},'p-own');
 const expected=['clan-mission-provision','clan-fund-treasury','clan-mission-close'];
 for(const [j,kind] of expected.entries()){const d=await choose(g,'q');assert.equal(d.status,'action');assert.equal(d.action.kind,kind);commit(g,'q',d.action,'own-'+j);}
 const q=g.controller('q').view(),mission=q.clanMission.records[0];assert.equal(q.day,3);assert.equal(mission.status,'completed');assert.equal(mission.performed.kind,'clan-fund-treasury');assert.equal(mission.performed.day,2);assert.ok(q.recentOutcomes.some(o=>o.result?.missionProof?.mission===mission.id));assert.equal(createCampaign({saveJSON:g.saveJSON()}).saveJSON(),g.saveJSON());
});
const runnable=process.platform!=='win32'&&Number(process.versions.node.split('.')[0])>=24;
test('small actual CLI rival sustains independent institutions, no Q plan leakage, SQLite reopen', {skip:!runnable,timeout:120000},async()=>{
 const {openStore}=await import('./store.mjs');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cultivacao-strong-rival-')),file=path.join(dir,'game.sqlite'),cli=fileURLToPath(new URL('./play.mjs',import.meta.url));
 try{
  const r=spawnSync(process.execPath,[cli,'--new','--scenario','two-great-clans','--scenario-named','128','--modo','rival','--save',file],{input:'descansar por 9 dias\nSIM\n:ver\n:sair\n',encoding:'utf8',timeout:90000,maxBuffer:8*1024*1024});assert.ifError(r.error);assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/DIA 9/);assert.doesNotMatch(r.stdout,/Shen Wei|disciple-w1-p0|clan-appoint-officer|civic-service/);
  let s=await openStore({path:file,resumeOnly:true});const p=s.view('p'),q=s.view('q'),own=s.actorHistory('q');assert.equal(p.day,9);assert.equal(q.day,9);assert.equal(p.recentOutcomes.length,1);assert.equal(q.civic.services.length,2);assert.notEqual(q.civic.services[0].day,q.civic.services[1].day);assert.ok(q.clans.branches.find(b=>b.local).officer!==q.world.actor.id);assert.ok(q.progression.surveys.length);assert.ok(q.clanSuccession[0].nominations.length);assert.ok(own.decisions.every(d=>d.receipt.actor===q.world.actor.id));assert.ok(!own.decisions.some(d=>d.action.kind.startsWith('offer-rivalry')));const m=reconstructRivalMemory(q,own);const plan=rankRivalCandidates(q,{memory:m});s.close();
  s=await openStore({path:file,resumeOnly:true});assert.deepEqual(s.view('q'),q);assert.deepEqual(rankRivalCandidates(s.view('q'),{memory:reconstructRivalMemory(s.view('q'),s.actorHistory('q'))}),plan);s.close();
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
