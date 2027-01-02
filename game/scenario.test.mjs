import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {validateScenario,GREAT_CLANS_DEFAULT_NAMED,GREAT_CLANS_AFFILIATES,createScenario} from './scenario.mjs';
import {clanSummary} from './engine/integral-clans.mjs';
// The default prepared scenario is a stable 15-feature contract. Adding an
// opt-in feature to the global registry must not silently enable it here.
const DEFAULT_SCENARIO_FEATURES=Object.freeze(['dynasty','livelihood','civic','wideLedger','creative','culturePractice','regional','npcAmbitions','mystery','clans','cast','geopolitics','clanSuccession','clanMission','civicMerit']);
const DEFAULT_SCENARIO_MAP=Object.freeze(Object.fromEntries(DEFAULT_SCENARIO_FEATURES.map(k=>[k,1])));

const runnable=process.platform!=='win32'&&Number(process.versions.node.split('.')[0])>=24;
const clause={timeout:120000,skip:runnable?false:'Requires POSIX + Node 24 (not measured here)'};
const cli=fileURLToPath(new URL('./play.mjs',import.meta.url));
const spec={scenario:'two-great-clans',scenarioNamed:128,createOnly:true};
const flags=['--new','--scenario',spec.scenario,'--scenario-named','128'];
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const run=(file,args,stdin=':sair\n')=>spawnSync(process.execPath,[cli,'--save',file,...args],{input:stdin,encoding:'utf8',timeout:90000,maxBuffer:8*1024*1024});
test('explicit historical premise: actual smaller genesis, fixed default and independent world custody',()=>{
 const defaults=validateScenario({scenario:spec.scenario,createOnly:true});
 assert.equal(defaults.named,GREAT_CLANS_DEFAULT_NAMED);assert.equal(defaults.named,10240);assert.equal(defaults.affiliates,GREAT_CLANS_AFFILIATES);assert.equal(defaults.affiliates,2000000);
 assert.equal(validateScenario({}),null);
 for(const bad of [{...spec,createOnly:false},{...spec,resumeOnly:true},{...spec,importFrom:'/ignored.json'},{...spec,seed:1},{...spec,prologueYears:0},{...spec,genre:'unknown'},{...spec,scenarioNamed:127},{...spec,scenarioNamed:20001},{...spec,scenarioNamed:128.1},{scenarioNamed:128},{...spec,scenario:'unknown'}])assert.throws(()=>validateScenario(bad));
 const g=createScenario(validateScenario(spec)),save=g.save();
 // Actual pre-genre-patch default genesis digest: compare exact bytes, not merely assertions.
 assert.equal(sha(g.saveJSON()),'dba0b7139fcb27a869978ff4fb2af52064f1c2a90460874c1e4d44122930e322');
 assert.equal(save.world.day,0);assert.equal(save.revision,0);assert.deepEqual(save.journal,[]);
 const p=g.controller('p').view(),q=g.controller('q').view();
 for(const v of [p,q]){const c=clanSummary(save.world,v.clans.identity.id);assert.equal(c.namedMembers,128);assert.equal(c.anonymousAffiliated,2000000);assert.equal(c.totalAffiliated,2000128);assert.equal(c.territories.length,32);assert.equal(c.polities.length,2);assert.equal(v.clans.branches.length,32);assert.equal(v.world.actor.rank,6);assert.equal(save.world.actors[v.world.actor.id].traits.origin,'powerful-clan-scenario');}
 assert.deepEqual(p.genre.actions,['observe-cycle','distill','harmonize']);assert.equal(g.controller('p').preview({kind:'observe-cycle'}).duration,2);assert.equal(g.controller('p').preview({kind:'scan-vein'}).ok,false);assert.equal(save.world.society.institutions[p.clans.identity.id].cultureProfile.id,'ritual-community');
 const ec=save.world.regions[p.world.actor.region].ecology;assert.deepEqual([ec.foodPermille,ec.waterPermille,ec.materialsPermille,ec.essencePermille],[950,930,15,2]);
 assert.notEqual(p.world.actor.region.split('-')[0],q.world.actor.region.split('-')[0]);assert.notEqual(p.clans.identity.id,q.clans.identity.id);
 assert.ok(p.clans.branches.every(b=>b.region.startsWith('w0-')));assert.ok(q.clans.branches.every(b=>b.region.startsWith('w1-')));
 assert.equal(g.controller('p').preview({kind:'dispatch-courier',target:'q',text:'Do outro mundo',deadlineDays:30}).ok,false);
});
test('actual prepared CLI creation, own reports, two decisions, cold resume and no overwrite',clause,async()=>{
 const {openStore}=await import('./store.mjs'),{DatabaseSync}=await import('node:sqlite'),{createCampaign}=await import('./engine/integral-engine.mjs');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cultivacao-scenario-')),file=path.join(dir,'two.sqlite');
 function row(){const db=new DatabaseSync(file,{readOnly:true});try{return db.prepare('SELECT revision,digest,state FROM campaign WHERE id=1').get()}finally{db.close()}}
 try{
   for(const bad of [['--scenario',spec.scenario,'--modo','dupla'],['--new','--scenario-named','128'],[...flags,'--genre','unknown'],[...flags,'--seed','1'],[...flags,'--import-from','/not-read.json']]){const r=run(file,bad);assert.ifError(r.error);assert.equal(r.status,1,r.stdout);assert.equal(fs.existsSync(file),false);}
   const started=run(file,flags,'ver clã\n:sair\n');assert.ifError(started.error);assert.equal(started.status,0,started.stderr);
   assert.match(started.stdout,/CENÁRIO HISTÓRICO PREPARADO/);assert.match(started.stdout,/2.000.000 afiliados.*128 membros nomeados.*2.000.128 afiliados ao todo/);assert.match(started.stdout,/32 pavilhão\(ões\) visíveis/);assert.match(started.stdout,/relato dia 0/);assert.match(started.stdout,/presença local/);assert.match(started.stdout,/não informações atuais nem propriedade soberana/);assert.match(started.stdout,/Dupla:/);assert.doesNotMatch(started.stdout,/Shen Wei|Clã da Maré Celestial/);assert.ok(started.stdout.split('\n').length<250);
   const genesis=row();assert.equal(genesis.revision,0);assert.equal(genesis.digest,sha(genesis.state));assert.equal(createCampaign({saveJSON:genesis.state}).saveJSON(),genesis.state);
   const resumed=run(file,['--resume','--modo','dupla'],'descansar por 1 dia\nSIM\n:ator q\nver clã\ndescansar por 1 dia\nSIM\n:ator p\n:diario\n:sair\n');
   assert.ifError(resumed.error);assert.equal(resumed.status,0,resumed.stderr);assert.match(resumed.stdout,/Compromisso em curso/);assert.match(resumed.stdout,/Shen Wei/);assert.match(resumed.stdout,/DIA 1/);assert.match(resumed.stdout,/Dia 0→1 \| descanso/);
   const settled=row(),state=JSON.parse(settled.state);assert.equal(settled.revision,2);assert.equal(state.world.day,1);assert.equal(settled.digest,sha(settled.state));assert.equal(createCampaign({saveJSON:settled.state}).saveJSON(),settled.state);
   for(const r of state.journal){assert.equal(r.actionSchema,13);assert.deepEqual(Object.keys(r.rulesetFeatures),DEFAULT_SCENARIO_FEATURES);assert.deepEqual(r.rulesetFeatures,DEFAULT_SCENARIO_MAP);}
   const s=await openStore({path:file,resumeOnly:true});const p=s.view('p'),q=s.view('q');assert.equal(p.day,1);assert.equal(q.day,1);assert.equal(p.recentOutcomes[0].actor,'p');assert.equal(q.recentOutcomes[0].actor,'q');assert.equal(s.castSummary().length,2);s.close();
   const before=sha(fs.readFileSync(file));
   for(const bad of [flags,['--resume','--modo','dupla','--scenario',spec.scenario],['--resume'],['--resume','--modo','dupla','--full-simulation'],['--resume','--modo','dupla','--scenario',spec.scenario,'--full-simulation']]){const r=run(file,bad);assert.ifError(r.error);assert.equal(r.status,1,r.stdout);assert.equal(sha(fs.readFileSync(file)),before);}
   await assert.rejects(openStore({path:file,...spec}),/already exists/);
   const reopened=run(file,['--resume','--modo','dupla'],':ver\n:sair\n');assert.equal(reopened.status,0,reopened.stderr);assert.match(reopened.stdout,/DIA 1/);assert.doesNotMatch(reopened.stdout,/Shen Wei/);assert.deepEqual(row(),settled);assert.equal(sha(fs.readFileSync(file)),before);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('prepared Xuanhuan is mechanically distinct, actual scan and refusal persist, no genre conversion',clause,async()=>{
 const {openStore}=await import('./store.mjs'),{DatabaseSync}=await import('node:sqlite'),{createCampaign}=await import('./engine/integral-engine.mjs');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cultivacao-scenario-xuan-')),file=path.join(dir,'two.sqlite');
 function row(){const db=new DatabaseSync(file,{readOnly:true});try{return db.prepare('SELECT revision,digest,state FROM campaign WHERE id=1').get()}finally{db.close()}}
 try{
   const play=run(file,[...flags,'--genre','xuanhuan'],'ver clã\nobservar os ciclos\nSIM\nexaminar veios\nSIM\n:ator q\ndescansar por 3 dias\nSIM\n:ator p\nrefinar cristal\nSIM\nconstruir matriz\nSIM\n:sair\n');
   assert.ifError(play.error);assert.equal(play.status,0,play.stderr);assert.match(play.stdout,/Dois grandes clãs \(Xuanhuan\)/);assert.match(play.stdout,/Casa das Forjas Prismáticas/);assert.match(play.stdout,/Arquipélago das Forjas/);assert.match(play.stdout,/DIA 3/);
   const saved=row(),state=JSON.parse(saved.state);
   assert.equal(saved.revision,2);assert.equal(state.world.day,3);assert.equal(saved.digest,sha(saved.state));assert.equal(createCampaign({saveJSON:saved.state}).saveJSON(),saved.state);
   assert.equal(state.world.genreProfile.id,'xuanhuan');
   const actor=state.world.actors.p,region=state.world.regions[actor.region];
   assert.deepEqual([region.ecology.foodPermille,region.ecology.waterPermille,region.ecology.materialsPermille,region.ecology.essencePermille],[1010,1010,25,3]);
   const t=state.world.society.institutions[actor.faction];assert.equal(t.cultureProfile.genre,'xuanhuan');assert.equal(t.cultureProfile.id,'frontier-brotherhood');
   for(const slot of ['p','q']){const c=clanSummary(state.world,state.world.actors[slot].faction);assert.equal(c.territories.length,32);}
   assert.deepEqual(state.journal.map(r=>r.action.kind),['scan-vein','rest']);for(const r of state.journal){assert.equal(r.actionSchema,13);assert.deepEqual(Object.keys(r.rulesetFeatures),DEFAULT_SCENARIO_FEATURES);assert.deepEqual(r.rulesetFeatures,DEFAULT_SCENARIO_MAP);}
   const observation=state.world.genreRecords.p.observations[0];assert.equal(observation.kind,'resonant-vein');assert.equal(observation.grade,1);assert.equal(observation.band,'amber');
   const s=await openStore({path:file,resumeOnly:true});const p=s.view('p');assert.deepEqual(p.genre.actions,['scan-vein','refine-crystal','build-lattice','attune-lattice']);assert.equal(p.genre.record.observations[0].grade,1);assert.equal(s.preview('p',{kind:'observe-cycle'}).ok,false);assert.equal(s.preview('p',{kind:'refine-crystal'}).ok,false);assert.equal(s.preview('p',{kind:'build-lattice'}).ok,false);s.close();
   const rejected=run(file,['--resume','--modo','dupla','--genre','xianxia']);assert.equal(rejected.status,1);assert.deepEqual(row(),saved);
   const reopened=run(file,['--resume','--modo','dupla']);assert.equal(reopened.status,0,reopened.stderr);assert.match(reopened.stdout,/Xuanhuan/);assert.match(reopened.stdout,/DIA 3/);assert.deepEqual(row(),saved);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});


test('full-simulation is explicit, prepared new origin only; no absent or malformed preset',()=>{
 const full=validateScenario({...spec,fullSimulation:true});assert.equal(full.fullSimulation,true);
 assert.equal(Object.hasOwn(validateScenario(spec),'fullSimulation'),false);
 for(const bad of [{fullSimulation:true,createOnly:true},{...spec,fullSimulation:'true'},{...spec,fullSimulation:1},{...spec,fullSimulation:null},{...spec,fullSimulation:true,createOnly:false},{...spec,fullSimulation:true,resumeOnly:true},{...spec,fullSimulation:true,importFrom:'/unused.json'},{...spec,fullSimulation:true,scenario:'invalid'}])assert.throws(()=>validateScenario(bad));
 assert.throws(()=>createScenario({...full,fullSimulation:'true'}),/booleano/);
});

test('actual full preset CLI: both genres, same two daily decisions, exact 19 markers and durable no-overwrite',clause,async()=>{
 const {openStore}=await import('./store.mjs'),{DatabaseSync}=await import('node:sqlite'),{createCampaign}=await import('./engine/integral-engine.mjs');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cultivacao-full-preset-'));
 const names=[...DEFAULT_SCENARIO_FEATURES,'regionalMerit','rivalrySeries','npcRecovery','npcLivelihoodResilience'];
 const expected=Object.fromEntries(names.map(k=>[k,1]));assert.equal(names.length,19);
 const args=[...flags,'--full-simulation'];
 const row=file=>{const db=new DatabaseSync(file,{readOnly:true});try{return db.prepare('SELECT revision,digest,state FROM campaign WHERE id=1').get()}finally{db.close()}};
 const badFile=path.join(dir,'invalid.sqlite');
 try{
  for(const bad of [['--new','--full-simulation'],['--resume','--full-simulation','--modo','dupla'],[...args,'--full-simulation'],[...args,'true'],[...args,'--modo','solo'],[...args,'--import-from','/unused.json'],[...args,'--seed','10'],[...args,'--genre','unknown']]){
   const r=run(badFile,bad);assert.ifError(r.error);assert.equal(r.status,1,r.stdout);assert.equal(fs.existsSync(badFile),false);
  }
  await assert.rejects(openStore({path:badFile,createOnly:true,fullSimulation:true}),/two-great-clans/);
  await assert.rejects(openStore({path:badFile,...spec,fullSimulation:'true'}),/booleana/);assert.equal(fs.existsSync(badFile),false);
  const profileProof=[];
  for(const genre of ['xianxia','xuanhuan']){
   const file=path.join(dir,genre+'.sqlite'),launch=[...args,'--genre',genre];
   const play=run(file,launch,'descansar por 1 dia\nSIM\n:ator q\ndescansar por 1 dia\nSIM\n:ator p\n:sair\n');
   assert.ifError(play.error);assert.equal(play.status,0,play.stderr);assert.match(play.stdout,/Perfil integral: 19 módulos/);assert.match(play.stdout,/DIA 1/);assert.match(play.stdout,/Dupla:/);
   const saved=row(file),state=JSON.parse(saved.state);assert.equal(saved.revision,2);assert.equal(state.world.day,1);assert.equal(saved.digest,sha(saved.state));assert.equal(createCampaign({saveJSON:saved.state}).saveJSON(),saved.state);
   assert.equal(state.world.genreProfile.id,genre);assert.deepEqual(state.journal.map(r=>r.action),[{kind:'rest',days:1},{kind:'rest',days:1}]);
   for(const r of state.journal){assert.equal(r.actionSchema,13);assert.deepEqual(Object.keys(r.rulesetFeatures),names);assert.deepEqual(r.rulesetFeatures,expected);}
   assert.equal(state.world.society.npcRecovery.adoptedRevision,0);assert.equal(state.world.society.npcLivelihoodResilience.adoptedRevision,0);assert.equal(state.world.rivalrySeries.adoptedRevision,0);assert.equal(state.world.regionalMerit.adoptedAt,0);
   const store=await openStore({path:file,resumeOnly:true}),p=store.view('p');
   profileProof.push({genre,actions:p.genre.actions,observation:store.preview('p',{kind:'observe-cycle'}).ok,scan:store.preview('p',{kind:'scan-vein'}).ok});store.close();
   const before=sha(fs.readFileSync(file));
   for(const bad of [launch,['--resume','--modo','dupla','--full-simulation'],['--resume','--modo','dupla','--scenario',spec.scenario,'--full-simulation']]){
    const r=run(file,bad);assert.equal(r.status,1,r.stdout);assert.equal(sha(fs.readFileSync(file)),before);
   }
   const resumed=run(file,['--resume','--modo','dupla'],':ver\n:sair\n');assert.equal(resumed.status,0,resumed.stderr);assert.match(resumed.stdout,/DIA 1/);assert.deepEqual(row(file),saved);assert.equal(sha(fs.readFileSync(file)),before);
  }
  assert.deepEqual(profileProof,[{genre:'xianxia',actions:['observe-cycle','distill','harmonize'],observation:true,scan:false},{genre:'xuanhuan',actions:['scan-vein','refine-crystal','build-lattice','attune-lattice'],observation:false,scan:true}]);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});


test('actual integral rival launch opts in to independent series for this session only',clause,async()=>{
 const {openStore}=await import('./store.mjs');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cultivacao-integral-rival-')),file=path.join(dir,'rival.sqlite');
 try{
  const r=run(file,[...flags,'--full-simulation','--modo','rival'],'descansar por 1 dia\nSIM\n:sair\n');
  assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/Perfil integral: 19 módulos/);assert.match(r.stdout,/Séries: autorização explícita nesta sessão/);assert.match(r.stdout,/DIA 1/);
  const s=await openStore({path:file,resumeOnly:true});const p=s.view('p'),q=s.view('q');assert.equal(p.day,1);assert.equal(q.day,1);assert.equal(p.recentOutcomes.length,1);assert.equal(q.recentOutcomes[0].kind,'clan-appoint-officer');assert.ok(Array.isArray(p.rivalrySeries));s.close();
  const resumed=run(file,['--resume','--modo','rival','--rivalry-series'],':ver\n:sair\n');assert.equal(resumed.status,0,resumed.stderr);assert.match(resumed.stdout,/Séries: autorização explícita nesta sessão/);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
