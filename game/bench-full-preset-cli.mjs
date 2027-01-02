/** Optional, self-contained synthetic terminal acceptance, never a player save.
 * Default full scale; explicit --small-control for a cheaper check.
 * Keep CLI and SQLite inspectors sequential to bound concurrent memory. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';

const root=fileURLToPath(new URL('../',import.meta.url)),self=fileURLToPath(import.meta.url),cli=fileURLToPath(new URL('./play.mjs',import.meta.url));
const features=Object.freeze(['dynasty','livelihood','civic','wideLedger','creative','culturePractice','regional','npcAmbitions','mystery','clans','cast','geopolitics','clanSuccession','clanMission','civicMerit','regionalMerit','rivalrySeries','npcRecovery','npcLivelihoodResilience']);
const featureMap=Object.fromEntries(features.map(k=>[k,1]));
const genres=['xianxia','xuanhuan'],sha=x=>createHash('sha256').update(x,'utf8').digest('hex');
const defaultNamed=10240,aggregateAffiliates=2000000,backgroundNamed=252;
async function fileHash(file){const h=createHash('sha256');for await(const chunk of fs.createReadStream(file))h.update(chunk);return h.digest('hex');}
function availableBytes(){
 let available=os.freemem();
 try{const info=fs.readFileSync('/proc/meminfo','utf8'),m=info.match(/^MemAvailable:\s+(\d+) kB/m);if(m)available=Number(m[1])*1024;}catch{/* portable conservative fallback */}
 // Container limit may be tighter than the reported host memory.
 try{const cap=Number(fs.readFileSync('/sys/fs/cgroup/memory.max','utf8').trim()),used=Number(fs.readFileSync('/sys/fs/cgroup/memory.current','utf8').trim());if(Number.isSafeInteger(cap)&&Number.isSafeInteger(used)&&cap>=used)available=Math.min(available,cap-used);}catch{/* cgroup v2 not exposed */}
 return available;
}
function ownTemporarySave(file){
 const base=fs.realpathSync(os.tmpdir()),real=fs.realpathSync(file),dir=path.dirname(real),d=fs.statSync(dir),f=fs.lstatSync(file);
 // Internal subprocess is not a public save-inspection utility.
 assert.equal(path.dirname(dir),base);assert.ok(path.basename(dir).startsWith('cultivacao-cli-bench-'));assert.equal(path.basename(real),'campaign.sqlite');
 assert.ok(d.isDirectory()&&(d.mode&0o077)===0&&f.isFile()&&f.nlink===1&&(f.mode&0o077)===0);
 assert.equal(d.uid,process.getuid());assert.equal(f.uid,process.getuid());
 return real;
}
const output=x=>console.log(JSON.stringify(x));
async function inspect(file,phase,genre,named){
 assert.ok(['genesis','decision'].includes(phase)&&genres.includes(genre)&&[128,defaultNamed].includes(named));
 const {DatabaseSync}=await import('node:sqlite');
 const db=new DatabaseSync(ownTemporarySave(file),{readOnly:true,allowExtension:false,defensive:true});
 let row;try{assert.equal(db.prepare('PRAGMA quick_check').get().quick_check,'ok');row=db.prepare('SELECT revision,digest,state FROM campaign WHERE id=1').get();}finally{db.close();}
 assert.equal(sha(row.state),row.digest,'Native SQLite row digest');
 const raw=JSON.parse(row.state),{journal,initialHash,stateHash,...body}=raw;
 assert.equal(sha(JSON.stringify(body)),stateHash,'Native canonical state digest');
 assert.equal(raw.world.genreProfile.id,genre);assert.equal(Object.keys(raw.world.actors).length,2*named+backgroundNamed);
 assert.equal(raw.world.regionalMerit?.adoptedAt,0);assert.equal(raw.world.rivalrySeries?.adoptedRevision,0);
 assert.equal(raw.world.society.npcRecovery?.adoptedRevision,0);assert.equal(raw.world.society.npcLivelihoodResilience?.adoptedRevision,0);
 const {clanSummary}=await import('./engine/integral-clans.mjs');
 const clans=['p','q'].map(slot=>{
  const a=raw.world.actors[slot],c=clanSummary(raw.world,a.faction);
  assert.equal(c.territories.length,32);assert.equal(c.polities.length,2);
  if(phase==='genesis'){assert.equal(c.namedMembers,named);assert.equal(c.anonymousAffiliated,aggregateAffiliates);assert.equal(c.totalAffiliated,aggregateAffiliates+named);}
  return {world:raw.world.regions[a.region].world,territories:c.territories.length,polities:c.polities.length,namedAlive:c.namedMembers,cohortAffiliates:c.anonymousAffiliated,totalAffiliated:c.totalAffiliated};
 });
 assert.notEqual(clans[0].world,clans[1].world);
 if(phase==='genesis'){
  assert.equal(row.revision,0);assert.equal(raw.world.day,0);assert.deepEqual(journal,[]);
 }else{
  assert.equal(row.revision,2);assert.equal(raw.revision,2);assert.equal(raw.world.day,1);
  assert.deepEqual(journal.map(r=>r.action),[{kind:'rest',days:1},{kind:'rest',days:1}]);
  assert.deepEqual(journal.map(r=>r.actor),['p','q']);
  for(const r of journal){assert.equal(r.actionSchema,13);assert.deepEqual(Object.keys(r.rulesetFeatures),features);assert.deepEqual(r.rulesetFeatures,featureMap);}
  for(const slot of ['p','q']){assert.equal(raw.pending[slot],null);const o=raw.outcomes[slot];assert.equal(o.length,1);assert.equal(o[0].actor,slot);assert.equal(o[0].kind,'rest');assert.equal(o[0].ok,true);assert.equal(o[0].startDay,0);assert.equal(o[0].endDay,1);}
 }
 // Only synthetic aggregates and verification booleans, never row or digest.
 return {phase,day:raw.world.day,revision:row.revision,rawBytes:Buffer.byteLength(row.state,'utf8'),namedActors:Object.keys(raw.world.actors).length,clans:clans.map(({world,...c})=>c),distinctWorlds:true,sqliteIntegrity:true,nativeRowDigestExact:true,nativeStateDigestExact:true,featuresVerified:phase==='decision'?features.length:0,inspectorRSSKiB:Math.round(process.memoryUsage().rss/1024)};
}
async function run(genre,small){
 assert.ok(genres.includes(genre));
 if(Number(process.versions.node.split('.')[0])<24||process.platform==='win32')throw Error('Terminal SQLite requires Node 24+ and POSIX.');
 const available=availableBytes();
 if(!small&&available<6*1024**3)throw Error('Full-scale proof requires a dedicated heavy-job slot and at least 6 GiB available; use --small-control for a reduced check.');
 const named=small?128:defaultNamed,dir=fs.mkdtempSync(path.join(os.tmpdir(),'cultivacao-cli-bench-')),db=path.join(dir,'campaign.sqlite'),phases=[],begin=performance.now();
 let stage='create';
 const launch=['--new','--scenario','two-great-clans','--full-simulation','--modo','dupla','--genre',genre,'--save',db,...(small?['--scenario-named','128']:[])];
 const resume=['--resume','--modo','dupla','--save',db];
 function cliPhase(name,flags,input,expected=0,patterns=[],errors=[]){
  stage=name;const out=path.join(dir,name+'.out'),err=path.join(dir,name+'.err'),o=fs.openSync(out,'wx',0o600),e=fs.openSync(err,'wx',0o600),t=performance.now();let r;
  try{r=spawnSync(process.execPath,[cli,...flags],{cwd:root,input,encoding:'utf8',stdio:['pipe',o,e],timeout:3600000});}finally{fs.closeSync(o);fs.closeSync(e);}
  if(r.error||r.status!==expected)throw Error('Unexpected CLI exit.');
  const log=fs.readFileSync(out,'utf8');for(const pattern of patterns)assert.match(log,pattern);
  const errorLog=fs.readFileSync(err,'utf8');for(const pattern of errors)assert.match(errorLog,pattern);
  phases.push({phase:name,seconds:(performance.now()-t)/1000,exit:r.status});
 }
 function inspector(name){
  stage='inspect-'+name;const t=performance.now();
  const r=spawnSync(process.execPath,[self,'--internal-inspect',db,name,genre,String(named)],{cwd:root,encoding:'utf8',timeout:3600000,maxBuffer:1024**2});
  if(r.error||r.status!==0)throw Error('Synthetic SQLite inspection failed.');
  const proof=JSON.parse(r.stdout);phases.push({phase:stage,seconds:(performance.now()-t)/1000});return proof;
 }
 try{
  cliPhase('create',launch,':sair\n',0,[/Perfil integral: 19 módulos/,small?/128 membros nomeados/:/10\.240 membros nomeados/,/Origem histórica gravada/,/DIA 0/]);
  const genesis=inspector('genesis');assert.equal(fs.statSync(db).mode&0o077,0);
  const genesisDigest=await fileHash(db);
  cliPhase('two-decisions',resume,'descansar por 1 dia\nSIM\n:ator q\ndescansar por 1 dia\nSIM\n:ator p\n:sair\n',0,[/DIA 1/,/Dia 0→1/]);
  const after=inspector('decision'),settledDigest=await fileHash(db);assert.notEqual(genesisDigest,settledDigest);
  cliPhase('cold-resume',resume,':ver\n:sair\n',0,[/DIA 1/]);assert.equal(await fileHash(db),settledDigest);
  cliPhase('no-overwrite',launch,':sair\n',1,[],[/already exists.*refusing to replace/i]);assert.equal(await fileHash(db),settledDigest);
  cliPhase('no-migration',['--resume','--modo','dupla','--full-simulation','--save',db],':sair\n',1,[],[/--full-simulation exige/]);assert.equal(await fileHash(db),settledDigest);
  return {status:'PASS',scope:'synthetic terminal entry, not campaign completion',scale:small?'SMALL_CONTROL':'FULL_DEFAULT',genre,namedPerClanAtGenesis:named,aggregatedAffiliatesPerClanAtGenesis:aggregateAffiliates,elapsedSeconds:(performance.now()-begin)/1000,genesis,after,phases,coldResumeExact:true,collisionRefusedUnchanged:true,presetOnResumeRefusedUnchanged:true};
 }catch{throw Error('Proof failed at '+stage+'; run the documented terminal command separately for diagnosis.');}
 finally{fs.rmSync(dir,{recursive:true,force:true});}
}
const args=process.argv.slice(2);
try{
 if(args[0]==='--internal-inspect'&&args.length===5)output(await inspect(args[1],args[2],args[3],Number(args[4])));
 else if(genres.includes(args[0])&&(args.length===1||args.length===2&&args[1]==='--small-control'))output(await run(args[0],args.length===2));
 else throw Error('Usage: node game/bench-full-preset-cli.mjs xianxia|xuanhuan [--small-control]');
}catch(e){
 // Do not emit raw save contents, path, stack or digest in proof output.
 const msg=typeof e.message==='string'&&/^(Usage:|Terminal SQLite|Full-scale proof|Proof failed at )/.test(e.message)?e.message:'Synthetic proof failed.';
 output({status:'FAIL',reason:msg});process.exitCode=1;
}
