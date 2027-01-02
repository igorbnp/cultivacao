import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const runnable=process.platform!=='win32'&&Number(process.versions.node.split('.')[0])>=24;
const {DatabaseSync}=runnable?await import('node:sqlite'):{};
const {openStore}=runnable?await import('./store.mjs'):{};
const run=(name,fn)=>test(name,{skip:runnable?false:'Requires POSIX + Node 24 (not measured here)'},fn);

// Historical evidence remains private; verify on demand without publishing it.
const fixture=process.env.CULTIVACAO_V6_FIXTURE;
const storeURL=new URL('./store.mjs',import.meta.url).href;
const rest={kind:'rest',days:1};
const sha=x=>createHash('sha256').update(x).digest('hex');
async function sandbox(fn){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'culti-store-'));try{return await fn(dir,path.join(dir,'campaign.sqlite'));}finally{fs.rmSync(dir,{recursive:true,force:true});}}
function raw(file){const db=new DatabaseSync(file,{readOnly:true});try{return db.prepare('SELECT revision,digest,state FROM campaign').get();}finally{db.close();}}
function alter(file,fn){const db=new DatabaseSync(file);try{fn(db);}finally{db.close();}}
function child(file,body){return spawnSync(process.execPath,['--input-type=module','-e',`import {DatabaseSync} from 'node:sqlite';import {openStore} from ${JSON.stringify(storeURL)};const file=process.argv[1];${body}`,file],{encoding:'utf8',timeout:30000});}
const create=file=>openStore({path:file,seed:123,prologueYears:0,createOnly:true});

run('actual fresh game, private one-row save, refusal, replay, close, reload',()=>sandbox(async(dir,file)=>{
 let s=await create(file);
 try {
  assert.deepEqual(Object.keys(s).sort(),['actorHistory','close','lastCommitted','preview','submit','view']);
  assert.equal(fs.statSync(file).mode&0o777,0o600);assert.equal(fs.statSync(dir).mode&0o777,0o700);
  const before=raw(file), view=s.view('p');assert.equal(view.revision,0);assert.equal(s.lastCommitted('p'),null);assert.equal(before.digest,sha(before.state));
  assert.equal(s.preview('p',rest).ok,true);assert.deepEqual(raw(file),before);
  view.revision=999;view.world.actor.alive=false;assert.equal(s.view('p').revision,0);assert.equal(s.view('p').world.actor.alive,true);
  const rejected=s.submit('p',{kind:'nonexistent'},0,'bad');assert.equal(rejected.ok,false);assert.deepEqual(raw(file),before);
  const r=s.submit('p',rest,0,'act-1');assert.equal(r.ok,true);assert.equal(r.receipt.revision,1);assert.equal(s.lastCommitted('q'),null);assert.deepEqual(s.lastCommitted('p'),{requestId:'act-1',action:rest,expectedRevision:0,receipt:r.receipt});
  const after=raw(file);assert.equal(after.revision,1);assert.equal(after.digest,sha(after.state));assert.equal(JSON.parse(after.state).journal.length,1);
  const replay=s.submit('p',rest,0,'act-1');assert.equal(replay.replayed,true);assert.deepEqual(replay.receipt,r.receipt);
  const conflict=s.submit('p',{kind:'rest',days:2},0,'act-1');assert.equal(conflict.ok,false);assert.deepEqual(raw(file),after);
  s.close();s.close();assert.throws(()=>s.view('p'),/closed/);
  s=await openStore({path:file,resumeOnly:true});assert.equal(s.view('p').revision,1);assert.deepEqual(raw(file),after);
  assert.equal(s.submit('q',rest,1,'act-2').ok,true);assert.equal(s.view('q').revision,2);
 }finally{s.close();}
}));

test('actual recovered revision242 historical V6 import, exact serialized prefix and reload',{skip:!runnable?'Requires POSIX + Node 24':(!fixture?'Optional preserved V6 evidence not supplied':false)},()=>sandbox(async(dir,file)=>{
 const source=fs.readFileSync(fixture,'utf8'), sourcePath=path.join(dir,'legacy.json');fs.writeFileSync(sourcePath,source,{mode:0o600});
 const prior=JSON.parse(source);assert.equal(prior.revision,242);assert.equal(prior.world.day,6903);
 let s=await openStore({path:file,importFrom:sourcePath,createOnly:true});
 try {
  assert.equal(raw(file).state,source);assert.equal(raw(file).digest,sha(source));assert.equal(s.view('p').revision,242);
  const r=s.submit('p',rest,242,'after-recovery');assert.equal(r.ok,true);
  const newer=JSON.parse(raw(file).state);assert.equal(newer.revision,243);assert.deepEqual(newer.journal.slice(0,242),prior.journal);
  assert.equal(fs.readFileSync(sourcePath,'utf8'),source);
  s.close();s=await openStore({path:file,resumeOnly:true});assert.equal(s.view('p').revision,243);assert.equal(s.submit('p',rest,242,'after-recovery').replayed,true);
 }finally{s.close();}
}));

run('two real connections refresh state; stale revision and conflicting global request ID reject',()=>sandbox(async(_,file)=>{
 const a=await create(file),b=await openStore({path:file,resumeOnly:true});
 try {
  assert.equal(a.view('q').revision,0);assert.equal(b.view('q').revision,0);
  assert.equal(a.submit('p',rest,0,'a').ok,true);
  assert.equal(b.submit('q',rest,0,'b').ok,false);assert.equal(b.view('q').revision,1);
  assert.equal(b.submit('q',rest,1,'a').ok,false);assert.equal(raw(file).revision,1);
  assert.equal(b.submit('q',rest,1,'b').ok,true);assert.equal(a.view('p').revision,2);
  assert.equal(a.submit('q',rest,1,'b').replayed,true);assert.equal(raw(file).revision,2);
 }finally{a.close();b.close();}
}));

run('interprocess writer lock held by SQLite rejects second store submit; retry after unlock',()=>sandbox(async(_,file)=>{
 const a=await create(file),lock=new DatabaseSync(file,{timeout:1000});
 try {
  const before=raw(file);lock.exec('BEGIN IMMEDIATE');
  const r=child(file,`const s=await openStore({path:file,resumeOnly:true});try{s.submit('p',{kind:'rest',days:1},0,'locked');console.log('unexpected success');process.exitCode=5;}catch(e){console.log(e.message);}finally{s.close();}`);
  assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/failed before commit/);assert.deepEqual(raw(file),before);
  lock.exec('ROLLBACK');assert.equal(a.submit('p',rest,0,'locked').ok,true);
 }finally{lock.close();a.close();}
}));

run('actual process SIGKILL after update before commit rolls back; after commit before receipt retries idempotently',()=>sandbox(async(_,file)=>{
 let a=await create(file);a.close();const before=raw(file);
 const base=`const s=await openStore({path:file,resumeOnly:true});const orig=DatabaseSync.prototype.exec;`;
 const run=`const r=s.submit('p',{kind:'rest',days:1},0,'crash-request');console.error('Did not crash',r.ok);process.exit(7);`;
 const pre=child(file,base+`DatabaseSync.prototype.exec=function(sql){if(sql==='COMMIT')process.kill(process.pid,'SIGKILL');return orig.call(this,sql);};`+run);
 assert.equal(pre.signal,'SIGKILL',pre.stderr);assert.ok(fs.existsSync(file+'-journal'),'expected rollback journal after killed writer');assert.equal(fs.statSync(file+'-journal').mode&0o077,0);
 a=await openStore({path:file,resumeOnly:true});assert.equal(a.view('p').revision,0);assert.deepEqual(raw(file),before);a.close();
 const post=child(file,base+`DatabaseSync.prototype.exec=function(sql){const r=orig.call(this,sql);if(sql==='COMMIT')process.kill(process.pid,'SIGKILL');return r;};`+run);
 assert.equal(post.signal,'SIGKILL',post.stderr);
 a=await openStore({path:file,resumeOnly:true});try{assert.equal(a.view('p').revision,1);assert.equal(a.lastCommitted('p').requestId,'crash-request');assert.equal(a.lastCommitted('q'),null);const after=raw(file);const replay=a.submit('p',rest,0,'crash-request');assert.equal(replay.ok,true);assert.equal(replay.replayed,true);assert.deepEqual(raw(file),after);}finally{a.close();}
}));

run('SIGKILL after publishing new database but before removing its own creation alias recovers only that alias',()=>sandbox(async(dir,file)=>{
 const createCrash=child(file,`const fs=(await import('node:fs')).default;const orig=fs.unlinkSync;fs.unlinkSync=function(p){if(String(p).includes('.cultivacao-create-')&&fs.existsSync(file))process.kill(process.pid,'SIGKILL');return orig.call(this,p);};await openStore({path:file,seed:123,prologueYears:0,createOnly:true});process.exit(7);`);
 assert.equal(createCrash.signal,'SIGKILL',createCrash.stderr);const published=fs.statSync(file);assert.equal(published.nlink,2);
 const aliases=fs.readdirSync(dir).filter(n=>n.startsWith('.cultivacao-create-'));assert.equal(aliases.length,1);const alias=path.join(dir,aliases[0]);assert.equal(fs.statSync(alias).ino,published.ino);
 const before=raw(file), unrelated=path.join(dir,'unrelated');fs.writeFileSync(unrelated,'preserve',{mode:0o600});
 const recovered=await openStore({path:file,resumeOnly:true});try{assert.equal(recovered.view('p').revision,0);assert.deepEqual(raw(file),before);assert.equal(fs.statSync(file).ino,published.ino);assert.equal(fs.statSync(file).nlink,1);assert.equal(fs.existsSync(alias),false);assert.equal(fs.readFileSync(unrelated,'utf8'),'preserve');}finally{recovered.close();}
 const fake=path.join(dir,'.cultivacao-create-11111111-1111-4111-8111-111111111111.sqlite');fs.linkSync(file,fake);
 await assert.rejects(openStore({path:file,resumeOnly:true}),/single-linked/);assert.equal(fs.existsSync(fake),true);assert.equal(fs.statSync(file).nlink,2);fs.unlinkSync(fake);
}));

run('wrong digest, wrong hash+revision, unknown schema/version fail closed without silent reset',()=>sandbox(async(_,file)=>{
 let a=await create(file);try{alter(file,db=>db.exec("UPDATE campaign SET digest='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'"));assert.throws(()=>a.view('p'),/Corrupt durable/);}finally{a.close();}
 await assert.rejects(openStore({path:file,resumeOnly:true}),/Corrupt durable/);
 const corrupt=sha(fs.readFileSync(file));await assert.rejects(openStore({path:file}),/Corrupt durable/);assert.equal(sha(fs.readFileSync(file)),corrupt);
 const bfile=file+'.version';a=await create(bfile);a.close();alter(bfile,db=>db.exec('PRAGMA user_version=2'));const original=sha(fs.readFileSync(bfile));await assert.rejects(openStore({path:bfile}),/Unknown save format/);assert.equal(sha(fs.readFileSync(bfile)),original);
 const cfile=file+'.revision';a=await create(cfile);a.close();alter(cfile,db=>db.exec('UPDATE campaign SET revision=12'));await assert.rejects(openStore({path:cfile}),/Durable revision/);
 const forged=file+'.forged';a=await create(forged);a.close();const state=JSON.parse(raw(forged).state);state.world.day+=1;const body=JSON.stringify(state);alter(forged,db=>db.prepare('UPDATE campaign SET state=?,digest=?').run(body,sha(body)));await assert.rejects(openStore({path:forged}),/Invalid save/);
 const dfile=file+'.schema';a=await create(dfile);a.close();alter(dfile,db=>db.exec('CREATE TABLE unrelated(foo)'));await assert.rejects(openStore({path:dfile}),/Invalid save schema/);
}));

run('creation guards, path/perms, links, existing save refusal, identity replacement; no destructive repair',()=>sandbox(async(dir,file)=>{
 await assert.rejects(openStore({path:'relative.sqlite'}),/absolute/);
 await assert.rejects(openStore({path:file,resumeOnly:true}),/No save/);assert.equal(fs.existsSync(file),false);
 await assert.rejects(openStore({path:file,createOnly:true,resumeOnly:true}),/Choose create/);
 await assert.rejects(openStore({path:path.join(dir,'reserved.sqlite-journal')}),/reserved/);
 const unknown=path.join(dir,'unknown.sqlite');fs.writeFileSync(unknown,'not this game',{mode:0o600});await assert.rejects(openStore({path:unknown}),/Unknown save format/);assert.equal(fs.readFileSync(unknown,'utf8'),'not this game');
 const orphan=path.join(dir,'orphan.sqlite');fs.writeFileSync(orphan+'-journal','keep',{mode:0o600});await assert.rejects(openStore({path:orphan}),/Orphan rollback/);assert.equal(fs.readFileSync(orphan+'-journal','utf8'),'keep');assert.equal(fs.existsSync(orphan),false);
 const repo=path.join(dir,'other-checkout');fs.mkdirSync(repo,{mode:0o700});fs.mkdirSync(path.join(repo,'.git'));fs.writeFileSync(path.join(repo,'.git','HEAD'),'ref: refs/heads/main\n');await assert.rejects(openStore({path:path.join(repo,'save.sqlite')}),/outside Git/);
 const pub=path.join(dir,'shared');fs.mkdirSync(pub,{mode:0o755});await assert.rejects(openStore({path:path.join(pub,'x.sqlite')}),/deny group/);
 await assert.rejects(openStore({path:path.join(dir,'missing','x.sqlite')}),/ENOENT/);
 const a=await create(file), original=raw(file);
 try {
  await assert.rejects(create(file),/already exists/);await assert.rejects(openStore({path:file,importFrom:'/never-read.json'}),/requires a new/);assert.deepEqual(raw(file),original);
  const symlink=path.join(dir,'sym.sqlite');fs.symlinkSync(file,symlink);await assert.rejects(openStore({path:symlink}),/no symlinks/);
  const hardlink=path.join(dir,'hard.sqlite');fs.linkSync(file,hardlink);await assert.rejects(openStore({path:hardlink}),/single-linked/);fs.unlinkSync(hardlink);
  fs.chmodSync(file,0o644);await assert.rejects(openStore({path:file}),/deny group/);fs.chmodSync(file,0o600);
  const other=file+'.original';fs.renameSync(file,other);fs.copyFileSync(other,file);fs.chmodSync(file,0o600);
  assert.throws(()=>a.view('p'),/replaced/);assert.throws(()=>a.submit('p',rest,0,'renamed'),/failed before commit/);assert.deepEqual(raw(file),original);assert.deepEqual(raw(other),original);
 }finally{a.close();}
}));

run('legacy malformed or ambiguous JSON is never imported/overwritten',()=>sandbox(async(dir,file)=>{
 const legacy=path.join(dir,'legacy.json');await assert.rejects(openStore({path:file,importFrom:dir}),/regular file/);fs.writeFileSync(legacy,Buffer.from([0xff,0xfe]));await assert.rejects(openStore({path:file,importFrom:legacy}),/strict UTF-8/);fs.writeFileSync(legacy,'{"version":4');await assert.rejects(openStore({path:file,importFrom:legacy}),/Invalid legacy JSON/);assert.equal(fs.existsSync(file),false);
 const original=file+'.synthetic';const a=await create(original);a.close();const src=raw(original).state;const dup=src.replace('{','{"version":4,');fs.writeFileSync(legacy,dup);
 await assert.rejects(openStore({path:file,importFrom:legacy}),/not canonical/);assert.equal(fs.existsSync(file),false);assert.equal(fs.readFileSync(legacy,'utf8'),dup);
}));
