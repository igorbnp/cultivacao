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
import {ensureActorSite,reconcileLocality} from './engine/integral-locality.mjs';
import {resourceLedgerDelta,populationLedgerDelta} from './engine/integral-wide-ledger.mjs';
import {totals,populationTotal} from './engine/integral-world.mjs';
import {chooseRivalAction,reconstructRivalMemory,rankRivalCandidates} from './rival-planner.mjs';
import {strongClanLeader,strongClanAllows,rankStrongClanCandidates,canRequestAudience,AUDIENCE_RENEWAL_COOLDOWN_DAYS} from './strong-clan-rival.mjs';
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

function authoredBorder(){const w=makeMacroWorld({namedPerClan:128,genre:'xuanhuan'}).world,gate=w.routes['gate-0-1'];for(const who of ['p','q']){const a=w.actors[who],polity=w.regions[a.region].polity,t=w.society.institutions['government-'+polity];t.region=a.region;t.site=a.site;t.influence={[a.region]:70};t.siteInfluence={[a.site]:70};for(const id of t.members){const b=w.actors[id];b.region=a.region;ensureActorSite(w,b,a.site);}for(const [x,y]of [[who,t.leader],[t.leader,who]]){const b=w.actors[y];w.society.contacts[x]??={};w.society.contacts[x][y]={name:b.name,site:b.site,region:b.region,seenAt:0};w.society.relations[x+':'+y]=35;}}
 // Authored historical awakened gate and short physical route, not a claim
 // of prior earned awakening. The real genre calendar and passage still run.
 gate.open=true;gate.days=3;reconcileLocality(w);return w;}

test('audience retry policy requires exactly one unanswered local expiration with real elapsed cooldown',()=>{
 const v={day:42,world:{actor:{id:'me'},site:{id:'hub'}},geopolitics:{audiences:[]}},i={id:'arrival',site:'hub',visitor:'me',status:'admitted'},row={incident:i.id,site:i.site,visitor:'me',host:'host',status:'expired',expiresAt:20,closedAt:21};
 assert.equal(canRequestAudience(v,i,'host',0),true);
 assert.equal(canRequestAudience(v,i,'host',1),false,'accepted history without local closure is insufficient');
 v.geopolitics.audiences=[row];
 assert.equal(canRequestAudience(v,i,'host',0),true,'canonical projected record compensates for trimmed memory');
 assert.equal(AUDIENCE_RENEWAL_COOLDOWN_DAYS,21);
 v.day=41;assert.equal(canRequestAudience(v,i,'host',1),false);
 v.day=42;assert.equal(canRequestAudience(v,i,'host',1),true);
 for(const patch of [{status:'offered'},{status:'declined'},{status:'active'},{status:'revoked'},{answeredAt:19},{receipt:{}},{closedAt:20},{visitor:'other'},{site:'elsewhere'},{host:'other'}]){
  v.geopolitics.audiences=[{...row,...patch}];assert.equal(canRequestAudience(v,i,'host',1),false,JSON.stringify(patch));
 }
 v.geopolitics.audiences=[row,{...row}];assert.equal(canRequestAudience(v,i,'host',1),false);
 v.geopolitics.audiences=[row];assert.equal(canRequestAudience(v,i,'host',2),false);
});

test('actual strong-clan diplomatic renewal after unanswered expiry, current resources and separate consent',{timeout:180000},()=>{
 const g=createCampaign({...actualOptions,world:authoredBorder(),regionalMerit:true,rivalrySeries:true}),p=g.controller('p'),q=g.controller('q'),before=g.save().world;
 let seq=0;
 function go(G,k,x){const c=G.controller(k),pre=c.preview(x);assert.ok(pre.ok,JSON.stringify({k,x,pre,day:c.view().day}));return commit(G,k,x,'strong-renewal-'+(++seq));}
 function keep(G,k,days=1){return go(G,k,{kind:'live',days});}
 function act(G,k,x){const c=G.controller(k),other=k==='p'?'q':'p';go(G,k,x);let n=0;while(c.view().pending){assert.ok(++n<100);assert.ok(G.controller(other).view().needsDecision);keep(G,other,Math.max(1,c.view().pending.dueDay-G.summary().day));}return c.view().recentOutcomes.at(-1)?.result;}
 act(g,'p',{kind:'scan-vein'});act(g,'p',{kind:'survey-gate',gate:'gate-0-1'});while(g.summary().day<31)act(g,'p',{kind:'live',days:31-g.summary().day});const hq=p.view().clans.branches.find(b=>b.site===p.view().clans.headquarters);
 act(g,'p',{kind:'geo-request-credential',gate:'gate-0-1',branch:hq.id,purpose:'audience'});let n=0;while(!p.view().geopolitics.credentials.some(x=>x.status==='accepted')){assert.ok(++n<20);act(g,'p',{kind:'live',days:1});}
 while(!p.view().logistics.gates[0].open){assert.ok(++n<30);act(g,'p',{kind:'live',days:Math.max(1,p.view().logistics.gates[0].calendar.nextOpenDay-g.summary().day)});}
 assert.equal(act(g,'p',{kind:'travel',to:q.view().world.actor.site}).type,'arrived');
 let incident=p.view().geopolitics.incidents.find(x=>x.kind==='border-arrival');
 while(!['inspection','admitted'].includes(incident.status)){assert.ok(++n<40);act(g,'p',{kind:'live',days:1});incident=p.view().geopolitics.incidents.find(x=>x.kind==='border-arrival');}
 if(incident.status==='inspection')act(g,'p',{kind:'geo-answer-border',incident:incident.id,answer:'comply'});
 const proposals=G=>{const v=G.controller('p').view(),m=reconstructRivalMemory(v,G.actorHistory('p'));return rankStrongClanCandidates(v,m).filter(x=>x.action.kind==='geo-request-audience'&&x.action.target==='q');};
 assert.equal(proposals(g).length,1);const first=proposals(g)[0].action;
 // Both participants independently consume actual time; host does not answer.
 go(g,'q',{kind:'cultivate',discipline:'spirit',days:28});go(g,'p',first);
 let n2=0;while(g.summary().day<q.view().pending?.dueDay&&q.view().pending){assert.ok(++n2<40);assert.equal(proposals(g).length,0);keep(g,'p',1);}
 const expired=p.view().geopolitics.audiences.find(x=>x.host==='q');assert.equal(expired.status,'expired');assert.equal(expired.answeredAt,undefined);
 const prefix=g.save().journal,raw=g.saveJSON(),eligible=expired.closedAt+AUDIENCE_RENEWAL_COOLDOWN_DAYS;
 assert.equal(createCampaign({saveJSON:raw}).saveJSON(),raw);
 while(g.summary().day<eligible-1)act(g,'p',{kind:'live',days:eligible-1-g.summary().day});assert.equal(proposals(g).length,0);
 act(g,'p',{kind:'live',days:1});assert.equal(g.summary().day,eligible);
 const next=proposals(g)[0].action,prices=p.view().society.opportunities.market.prices;
 assert.equal(next.coin,next.food*prices.food+next.water*prices.water);assert.ok(next.coin<=p.view().world.actor.inventory.coin-100);
 assert.ok(p.preview(next).ok);const made=act(g,'p',next);assert.equal(made.type,'geo-audience-requested');assert.notEqual(made.audience,expired.id);
 const offered=g.saveJSON();
 for(const answer of ['accept','decline']){
  const h=createCampaign({saveJSON:offered}),out=act(h,'q',{kind:'geo-answer-audience',audience:made.audience,answer});assert.equal(out.status,answer==='accept'?'active':'declined');
  if(answer==='accept')assert.equal(out.coin,next.coin);
  assert.equal(proposals(h).length,0);const after=h.save();assert.deepEqual(after.journal.slice(0,prefix.length),prefix);
  for(const k of Object.keys(totals(before)))assert.equal(BigInt(totals(after.world)[k])-BigInt(totals(before)[k]),resourceLedgerDelta(before.metrics,after.world.metrics,k));
  assert.equal(BigInt(populationTotal(after.world))-BigInt(populationTotal(before)),populationLedgerDelta(before.metrics,after.world.metrics));
  assert.equal(createCampaign({saveJSON:h.saveJSON()}).saveJSON(),h.saveJSON());
 }
});
