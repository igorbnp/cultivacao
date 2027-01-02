/** Single-file authority for a persistent tabletop campaign (Node 24+, SQLite).
 * Local trusted process only. Caller binds controller identity; not a remote-auth API.
 * Engine JSON is the canonical format; SQLite atomically stores it, its revision,
 * and its byte digest. There is no separate journal or mutable sidecar authority.
 */
import {DatabaseSync} from 'node:sqlite';
import {createHash, randomUUID} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createCampaign} from './engine/integral-engine.mjs';
import {validateScenario,createScenario} from './scenario.mjs';

const REPO = fs.realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const APP_ID = 0x43554c54; // CULT
const VERSION = 1;
const SCHEMA = `CREATE TABLE campaign (
 id INTEGER PRIMARY KEY CHECK(id=1),
 creation_nonce TEXT NOT NULL CHECK(length(creation_nonce)=36),
 revision INTEGER NOT NULL CHECK(revision>=0),
 digest TEXT NOT NULL CHECK(length(digest)=64),
 state TEXT NOT NULL CHECK(length(state)>0)
) STRICT`;
const SHA = value => createHash('sha256').update(value, 'utf8').digest('hex');
const inside = (root, candidate) => {
 const rel=path.relative(root,candidate);
 return rel==='' || (!path.isAbsolute(rel) && rel!=='..' && !rel.startsWith('..'+path.sep));
};
function ownPrivate(info, kind) {
 if (process.getuid === undefined) throw Error('Private save permission checks require POSIX; unsupported platform.');
 if (info.uid!==process.getuid() || (info.mode & 0o077)) throw Error(`Save ${kind} must belong to this user and deny group/other access.`);
}
function privateFile(file, {missing=false,allowTwoLinks=false}={}) {
 let st;
 try {st=fs.lstatSync(file);} catch(e){if(missing&&e.code==='ENOENT')return false;throw e;}
 if(!st.isFile()||(st.nlink!==1&&!(allowTwoLinks&&st.nlink===2)))throw Error('Save must be a single-linked regular file (no symlinks).');
 ownPrivate(st,'file');
 if ((st.mode & 0o600)!==0o600) throw Error('Save file requires owner read/write access.');
 return true;
}
function rejectGitAncestor(dir) {
 // A custom save path in any other Git checkout is also unsafe to publish.
 for(let current=dir;;current=path.dirname(current)) {
  const marker=path.join(current,'.git');
  try{
   const meta=fs.lstatSync(marker);
   if(meta.isDirectory()){
    // Some sandboxes reserve empty .git directories; HEAD distinguishes a Git dir.
    try{fs.lstatSync(path.join(marker,'HEAD'));throw Error('Keep private campaigns outside Git repositories.');}
    catch(e){if(e.code!=='ENOENT')throw e;}
   }else throw Error('Keep private campaigns outside Git repositories.');
  }catch(e){if(e.code!=='ENOENT')throw e;}
  if(path.dirname(current)===current)return;
 }
}
function verifyPath(input) {
 if (typeof input!=='string'||!path.isAbsolute(input)||input.includes('\0')) throw Error('An absolute private save path is required.');
 const absolute=path.normalize(input), parent=path.dirname(absolute);
 if(!path.basename(absolute)||absolute===parent) throw Error('Save path must name a file.');
 if(/(?:-journal|-wal|-shm)$/i.test(path.basename(absolute))||path.basename(absolute).startsWith('.cultivacao-create-'))throw Error('Save name is reserved for storage recovery files.');
 const realParent=fs.realpathSync(parent), pst=fs.statSync(realParent);
 if(!pst.isDirectory())throw Error('Save parent must be a directory.');
 ownPrivate(pst,'directory');
 if((pst.mode&0o700)!==0o700)throw Error('Save directory requires owner read/write/traverse access.');
 // Canonicalize ancestors so a symlink to a checkout cannot bypass the boundary.
 const candidate=path.join(realParent,path.basename(absolute));
 if(inside(REPO,absolute)||inside(REPO,candidate))throw Error('Keep private campaigns outside the repository.');
 rejectGitAncestor(realParent);
 return candidate;
}
function checkSidecars(file,{allowJournal=true}={}) {
 // A rollback journal from a killed process must survive for SQLite recovery.
 // Refuse an unexpected symlink, shared file, or incompatible write-ahead sidecar.
 if(privateFile(file+'-journal',{missing:true})&&!allowJournal)throw Error('Orphan rollback journal; preserve it and recover the original save before creating another.');
 for(const suffix of ['-wal','-shm']) {
  if(privateFile(file+suffix,{missing:true}))throw Error('Unexpected WAL sidecar; preserve and inspect with original storage version.');
 }
}
function checkHeader(file) {
 // Refuse unrelated databases before SQLite can auto-recover a hot journal.
 // SQLite file header magic/version fields are at bytes 0, 60, and 68.
 const fd=fs.openSync(file,'r'), header=Buffer.alloc(100);
 try{
  if(fs.readSync(fd,header,0,header.length,0)!==header.length||header.subarray(0,16).toString('latin1')!=='SQLite format 3\0'||header.readUInt32BE(60)!==VERSION||header.readUInt32BE(68)!==APP_ID)throw Error('Unknown save format/version; preserve the original.');
 }finally{fs.closeSync(fd);}
}
function connect(file) {
 return new DatabaseSync(file,{timeout:3000,allowExtension:false,defensive:true});
}
function configure(db) {
 // Set connection-only options. Do not change an arbitrary existing database's journal mode.
 db.exec('PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON; PRAGMA synchronous=EXTRA;');
 if(db.prepare('PRAGMA journal_mode').get().journal_mode!=='delete')throw Error('Unsupported SQLite journal mode.');
 if(db.prepare('PRAGMA synchronous').get().synchronous!==3)throw Error('Unable to enable SQLite EXTRA synchronization.');
}
function stateRow(campaign) {
 const revision=campaign.summary().revision,state=campaign.saveJSON();
 if(!Number.isSafeInteger(revision)||revision<0)throw Error('Invalid engine revision.');
 return {revision,digest:SHA(state),state};
}
function unpack(row, genre, ruleset='integrated',wideLedger=false,creative=false,culturePractice=false,mystery=false,regional=false,clans=false,cast=false,geopolitics=false,clanSuccession=false,clanMission=false,civicMerit=false,regionalMerit=false,rivalrySeries=false,npcRecovery=false,npcLivelihoodResilience=false,clanCrisisExchange=false,npcCrisisCollector=false,npcCrisisEmployment=false) {
 if(!row||!Number.isSafeInteger(row.revision)||row.revision<0||typeof row.state!=='string'||SHA(row.state)!==row.digest)throw Error('Corrupt durable campaign (digest/revision).');
 const game=createCampaign({saveJSON:row.state,ruleset,wideLedger,creative,culturePractice,mystery,regional,clans,cast,geopolitics,clanSuccession,clanMission,civicMerit,regionalMerit,rivalrySeries,npcRecovery,npcLivelihoodResilience,clanCrisisExchange,npcCrisisCollector,npcCrisisEmployment,...(genre===undefined?{}:{genre})});
 if(game.summary().revision!==row.revision)throw Error('Durable revision does not match engine state.');
 return game;
}
function verifySchema(db) {
 if(db.prepare('PRAGMA application_id').get().application_id!==APP_ID||db.prepare('PRAGMA user_version').get().user_version!==VERSION)throw Error('Unknown save format/version; preserve the original.');
 const objects=db.prepare("SELECT type,name,sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%'").all();
 if(objects.length!==1||objects[0].type!=='table'||objects[0].name!=='campaign'||objects[0].sql!==SCHEMA)throw Error('Invalid save schema.');
 if(db.prepare('PRAGMA quick_check').get().quick_check!=='ok')throw Error('SQLite save integrity check failed.');
 if(db.prepare('SELECT count(*) AS n FROM campaign').get().n!==1)throw Error('Save must contain exactly one canonical campaign.');
 if(!noncePattern.test(db.prepare('SELECT creation_nonce FROM campaign WHERE id=1').get()?.creation_nonce??''))throw Error('Invalid save creation metadata.');
}
function initialCampaign({scenarioSpec,seed,prologueYears,genre,importFrom,ruleset='integrated',wideLedger=false,creative=false,culturePractice=false,mystery=false,regional=false,clans=false,cast=false,geopolitics=false,clanSuccession=false,clanMission=false,civicMerit=false,regionalMerit=false,rivalrySeries=false,npcRecovery=false,npcLivelihoodResilience=false,clanCrisisExchange=false,npcCrisisCollector=false,npcCrisisEmployment=false}) {
 if(scenarioSpec)return createScenario(scenarioSpec,{regionalMerit,rivalrySeries,npcRecovery,npcLivelihoodResilience,clanCrisisExchange,npcCrisisCollector,npcCrisisEmployment});
 if(importFrom!==undefined) {
  if(typeof importFrom!=='string'||!path.isAbsolute(importFrom))throw Error('Import requires an absolute legacy JSON path.');
  if(!fs.lstatSync(importFrom).isFile())throw Error('Legacy import must be a regular file.');
  let source;try{source=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(fs.readFileSync(importFrom));}
  catch(e){throw Error('Unable to read legacy save as strict UTF-8; preserve the original.',{cause:e});}
  try{return createCampaign({saveJSON:source.trim(),ruleset,wideLedger,creative,culturePractice,mystery,regional,clans,cast,geopolitics,clanSuccession,clanMission,civicMerit,regionalMerit,rivalrySeries,npcRecovery,npcLivelihoodResilience,clanCrisisExchange,npcCrisisCollector,npcCrisisEmployment,...(genre===undefined?{}:{genre})});}
  catch(e){if(e.message==='Invalid save JSON.')throw Error('Invalid legacy JSON; preserve the original.');if(e.message==='Save JSON is not canonical.')throw Error('Legacy save is not canonical engine JSON; preserve it and use an explicit validated conversion.');throw e;}
 }
 return createCampaign({seed,prologueYears,genre,ruleset,wideLedger,creative,culturePractice,mystery,regional,clans,cast,geopolitics,clanSuccession,clanMission,civicMerit,regionalMerit,rivalrySeries,npcRecovery,npcLivelihoodResilience,clanCrisisExchange,npcCrisisCollector,npcCrisisEmployment});
}
const noncePattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const temporaryName=(file,nonce)=>path.join(path.dirname(file),'.cultivacao-create-'+nonce+'.sqlite');
const sameInode=(a,b)=>a.dev===b.dev&&a.ino===b.ino;
function syncDirectory(file){const dir=fs.openSync(path.dirname(file),'r');try{fs.fsyncSync(dir);}finally{fs.closeSync(dir);}}
function noSidecars(file){for(const suffix of ['-journal','-wal','-shm']){try{fs.lstatSync(file+suffix);throw Error('Unexpected sidecar during publication recovery.');}catch(e){if(e.code!=='ENOENT')throw e;}}}
function recoverCreation(file,genre,ruleset,wideLedger,creative,culturePractice,mystery,regional,clans,cast,geopolitics,clanSuccession,clanMission,civicMerit,regionalMerit,rivalrySeries,npcRecovery,npcLivelihoodResilience,clanCrisisExchange,npcCrisisCollector,npcCrisisEmployment){
 const primary=fs.lstatSync(file);
 if(primary.nlink===1)return;
 // Exactly one known temporary alias is eligible: its UUID must be in the
 // canonical format and its inode must be the same completed, validated DB.
 // Never clean arbitrary extra hardlinks or change a campaign with a hot journal.
 const unsafe=()=>Error('Save must be a single-linked regular file; interrupted creation alias not proven. Preserve both names.');
 if(primary.nlink!==2)throw unsafe();
 let nonce;
 try{
  noSidecars(file);checkHeader(file);
  const reader=new DatabaseSync(file,{readOnly:true,timeout:3000,allowExtension:false,defensive:true});
  try{reader.exec('PRAGMA trusted_schema=OFF;');verifySchema(reader);const row=reader.prepare('SELECT creation_nonce,revision,digest,state FROM campaign WHERE id=1').get();unpack(row,genre,ruleset,wideLedger,creative,culturePractice,mystery,regional,clans,cast,geopolitics,clanSuccession,clanMission,civicMerit,regionalMerit,rivalrySeries,npcRecovery,npcLivelihoodResilience,clanCrisisExchange,npcCrisisCollector,npcCrisisEmployment);nonce=row.creation_nonce;}
  finally{reader.close();}
  if(typeof nonce!=='string'||!noncePattern.test(nonce))throw unsafe();
  const temp=temporaryName(file,nonce);if(file===temp)throw unsafe();
  const current=fs.lstatSync(file);
  if(sameInode(primary,current)&&current.nlink===1)return; // concurrent recovery finished
  privateFile(temp,{allowTwoLinks:true});const alias=fs.lstatSync(temp);
  if(!sameInode(primary,current)||!sameInode(primary,alias)||current.nlink!==2||alias.nlink!==2)throw unsafe();
  noSidecars(file);noSidecars(temp);
  try{fs.unlinkSync(temp);}catch(e){if(e.code!=='ENOENT')throw e;}
  syncDirectory(file);privateFile(file);if(!sameInode(primary,fs.lstatSync(file)))throw unsafe();checkHeader(file);
 }catch(e){throw new Error('Save must be a single-linked regular file; creation recovery not fully verified. Preserve remaining names.',{cause:e});}
}
function createFile(file, options) {
 const game=initialCampaign(options), row=stateRow(game);
 unpack(row,options.genre,options.ruleset,options.wideLedger,options.creative,options.culturePractice,options.mystery,options.regional,options.clans,options.cast,options.geopolitics,options.clanSuccession,options.clanMission,options.civicMerit,options.regionalMerit,options.rivalrySeries,options.npcRecovery,options.npcLivelihoodResilience,options.clanCrisisExchange,options.npcCrisisCollector,options.npcCrisisEmployment); // prove the newly encoded image is actually reopenable before publication
 // Build a complete committed SQLite image before publishing the file name.
 // A same-directory hard link atomically refuses collisions instead of replacing a save.
 const nonce=randomUUID(),temp=temporaryName(file,nonce);
 let owned=false, linked=false;
 let db;
 try {
  const fd=fs.openSync(temp,'wx',0o600);owned=true;fs.closeSync(fd);
  db=connect(temp);configure(db);
  db.exec('BEGIN IMMEDIATE');
  db.exec(`PRAGMA application_id=${APP_ID}; PRAGMA user_version=${VERSION}; ${SCHEMA};`);
  db.prepare('INSERT INTO campaign(id,creation_nonce,revision,digest,state) VALUES(1,?,?,?,?)').run(nonce,row.revision,row.digest,row.state);
  db.exec('COMMIT');db.close();db=undefined;
  const original=fs.lstatSync(temp);fs.linkSync(temp,file);linked=true;
  try{fs.unlinkSync(temp);}catch(e){if(e.code!=='ENOENT'||!sameInode(original,fs.lstatSync(file))||fs.lstatSync(file).nlink!==1)throw e;}
  owned=false;
  // Persist the newly published file name, under local FS/POSIX assumptions.
  syncDirectory(file);
 } catch(e) {
  if(db)try{db.close();}catch{/* retain original failure */}
  if(owned)try{fs.unlinkSync(temp);}catch{/* orphan remains private, do not overwrite */}
  if(linked)throw Error('Save creation outcome uncertain; close and reopen its existing path before any retry.',{cause:e});
  if(e.code==='EEXIST')throw Error('Save creation collision; existing save was not replaced.',{cause:e});
  throw e;
 }
}

/** Open one private save. If absent, create or explicitly import. Existing saves
 * are resumed; seed and prologueYears affect fresh genesis only. Concurrent
 * handles are allowed, but BEGIN IMMEDIATE serializes writers and the engine's
 * expectedRevision/idempotency rules decide the request against latest state.
 */
export async function openStore({path:input,scenario,scenarioNamed,fullSimulation=false,seed,prologueYears,genre,importFrom,ruleset='integrated',wideLedger=false,creative=false,culturePractice=false,mystery=false,regional=false,clans=false,cast=false,geopolitics=false,clanSuccession=false,clanMission=false,civicMerit=false,regionalMerit=false,rivalrySeries=false,npcRecovery=false,npcLivelihoodResilience=false,clanCrisisExchange=false,npcCrisisCollector=false,npcCrisisEmployment=false,createOnly=false,resumeOnly=false}={}) {
 if(typeof mystery!=='boolean')throw Error('Mystery requires explicit boolean.');
 if(!['integrated','dynasty','integrated-livelihood-v1','dynasty-livelihood-v1','integrated-civic-v1','dynasty-livelihood-civic-v1','dynasty-livelihood-npc-v1','dynasty-livelihood-civic-npc-v1'].includes(ruleset))throw Error('Unknown persistent RPG ruleset.');
 if(Number(process.versions.node.split('.')[0])<24)throw Error('Persistent tabletop requires Node.js 24 or newer.');
 if(typeof createOnly!=='boolean'||typeof resumeOnly!=='boolean'||(createOnly&&resumeOnly))throw Error('Choose create or resume, not both.');
 const scenarioSpec=validateScenario({scenario,scenarioNamed,fullSimulation,createOnly,resumeOnly,seed,prologueYears,genre,importFrom});
 const file=verifyPath(input), existed=privateFile(file,{missing:true,allowTwoLinks:true});
 if(existed&&createOnly)throw Error('A save already exists at this path; refusing to replace it.');
 if(!existed&&resumeOnly)throw Error('No save exists at this path; refusing to create it.');
 checkSidecars(file,{allowJournal:existed});
 if(existed&&importFrom!==undefined)throw Error('Import requires a new save path; existing save was not replaced.');
 if(!existed)createFile(file,{scenarioSpec,seed,prologueYears,genre,importFrom,ruleset,wideLedger,creative,culturePractice,mystery,regional,clans,cast,geopolitics,clanSuccession,clanMission,civicMerit,regionalMerit,rivalrySeries,npcRecovery,npcLivelihoodResilience,clanCrisisExchange,npcCrisisCollector,npcCrisisEmployment});
 else recoverCreation(file,genre,ruleset,wideLedger,creative,culturePractice,mystery,regional,clans,cast,geopolitics,clanSuccession,clanMission,civicMerit,regionalMerit,rivalrySeries,npcRecovery,npcLivelihoodResilience,clanCrisisExchange,npcCrisisCollector,npcCrisisEmployment);
 privateFile(file);checkSidecars(file);checkHeader(file);
 const identity=fs.lstatSync(file), dirIdentity=fs.lstatSync(path.dirname(file));
 const db=connect(file);
 let closed=false, cache=null, version=null, select, write;
 function requireOpen(){if(closed)throw Error('Campaign store is closed.');}
 function verifyIdentity(){
  privateFile(file);const current=fs.lstatSync(file),parent=fs.lstatSync(path.dirname(file));
  ownPrivate(parent,'directory');
  if(!parent.isDirectory()||parent.dev!==dirIdentity.dev||parent.ino!==dirIdentity.ino)throw Error('Save directory was replaced while open; close and reopen before continuing.');
  if(current.dev!==identity.dev||current.ino!==identity.ino)throw Error('Save path was replaced while open; close and reopen before continuing.');
 }
 function latest(){
  requireOpen();verifyIdentity();
  const observed=db.prepare('PRAGMA data_version').get().data_version;
  if(cache===null||version!==observed) {
   cache=unpack(select.get(),genre,ruleset,wideLedger,creative,culturePractice,mystery,regional,clans,cast,geopolitics,clanSuccession,clanMission,civicMerit,regionalMerit,rivalrySeries,npcRecovery,npcLivelihoodResilience,clanCrisisExchange,npcCrisisCollector,npcCrisisEmployment);version=observed;
  }
  return cache;
 }
 function close(){if(!closed){closed=true;cache=null;db.close();}}
 try {
  configure(db);verifySchema(db);
  select=db.prepare('SELECT revision,digest,state FROM campaign WHERE id=1');
  write=db.prepare('UPDATE campaign SET revision=?,digest=?,state=? WHERE id=1 AND revision=?');
  latest();
 }catch(e){close();throw e;}
 return Object.freeze({
  ...(cast||cache.castSummary()!==null?{castSummary(){return structuredClone(latest().castSummary());}}:{}),
  view(actor){return structuredClone(latest().controller(actor).view());},
  preview(actor,action){
   // A future engine preview bug must not seed the next accepted transaction.
   try{return structuredClone(latest().controller(actor).preview(action));}
   finally{cache=null;version=null;}
  },
  lastCommitted(actor){cache=null;version=null;return latest().lastCommitted(actor);},
  actorHistory(actor,options){
   // Derive from a newly validated durable row, not an object previously used
   // for preview/view. No sidecar or second planner authority.
   cache=null;version=null;return latest().actorHistory(actor,options);
  },
  submit(actor,action,rev,id){
   requireOpen();
   let begun=false, commitAttempted=false;
   try {
    // Acquire writer lock before consulting revision, even if cache exists.
    verifyIdentity();db.exec('BEGIN IMMEDIATE');begun=true;
    // Always reconstruct from the durable snapshot, rather than a game object
    // previously used by a projection/preview. A mutating engine preview or
    // rejected action therefore cannot become an unintended durable transition.
    cache=null;version=null;
    const game=latest(), before=game.summary().revision;
    const result=game.controller(actor).submit(action,rev,id);
    if(result.ok&&!result.replayed){
     const row=stateRow(game), candidate=unpack(row,genre,ruleset,wideLedger,creative,culturePractice,mystery,regional,clans,cast,geopolitics,clanSuccession,clanMission,civicMerit,regionalMerit,rivalrySeries,npcRecovery,npcLivelihoodResilience,clanCrisisExchange,npcCrisisCollector,npcCrisisEmployment);
     if(row.revision!==before+1)throw Error('Invalid committed engine revision.');
     if(write.run(row.revision,row.digest,row.state,before).changes!==1)throw Error('Durable revision changed unexpectedly.');
     cache=candidate; // use the verified decoded bytes, not the mutable in-memory transition
    }
    // No successful response or updated projection escapes before commit.
    verifyIdentity();commitAttempted=true;db.exec('COMMIT');begun=false;verifyIdentity();
    if(!result.ok||result.replayed){cache=null;version=null;}
    return structuredClone(result);
   }catch(e){
    cache=null;version=null;
    if(begun){try{db.exec('ROLLBACK');}catch{close();throw Error('Save outcome uncertain; reopen and retry the same request ID.',{cause:e});}}
    if(commitAttempted){close();throw Error('Save outcome uncertain; reopen and retry the same request ID.',{cause:e});}
    // Distinguish an actual engine rejection from infrastructure failure.
    throw Error('Save operation failed before commit; retry after inspecting the error.',{cause:e});
   }
  },
  close
 });
}
