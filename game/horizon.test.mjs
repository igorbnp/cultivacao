import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {createHash} from 'node:crypto';import {spawn,spawnSync} from 'node:child_process';
import {createCampaign} from './engine/integral-engine.mjs';
const supported=process.platform!=='win32'&&Number(process.versions.node.split('.')[0])>=24;
const {runHorizon,readHorizon}=supported?await import('./horizon.mjs'):{};
const {DatabaseSync}=supported?await import('node:sqlite'):{};
const sha=s=>createHash('sha256').update(s).digest('hex'),skip=supported?false:'Requires POSIX Node24';
function withDir(fn){const parent=fs.mkdtempSync(path.join(os.tmpdir(),'cult-horizon-'));try{fn(parent);}finally{fs.rmSync(parent,{recursive:true,force:true});}}
function row(dir){const d=new DatabaseSync(path.join(dir,'checkpoint.sqlite'),{readOnly:true});try{return d.prepare('SELECT generation,digest,body FROM checkpoint').get();}finally{d.close()}}
function compare(dir,ref){const r=row(dir),b=JSON.parse(r.body),world=JSON.stringify(b.world);assert.equal(world,JSON.stringify(ref));assert.equal(sha(world),readHorizon(dir).worldHash);assert.equal(r.digest,sha(r.body));assert.equal(typeof b.world.metrics.created.food,'string');return {day:b.world.day,generation:r.generation,worldHash:sha(world),bytes:Buffer.byteLength(r.body)};}
function kill(dir,stage,create){const source=`import {runHorizon} from ${JSON.stringify(new URL('./horizon.mjs',import.meta.url).href)};const [directory,stage,initial]=process.argv.slice(1);runHorizon({directory,...(initial==='yes'?{create:{seed:42,genre:'xianxia',targetDay:31}}:{}),chunkDays:7,maxChunks:1,onBoundary:s=>{if(s===stage)process.kill(process.pid,'SIGKILL')}})`;const r=spawnSync(process.execPath,['--input-type=module','-e',source,dir,stage,create?'yes':'no'],{encoding:'utf8',timeout:120000});assert.equal(r.signal,'SIGKILL',r.stderr||r.stdout);}

test('exact passive daily world, cold uneven checkpoints across month/year, one-year both genres',{skip},()=>withDir(parent=>{
 for(const [genre,seed] of [['xianxia',20270103],['xuanhuan',20270107]]){const dir=path.join(parent,genre),reference=createCampaign({seed,genre,wideLedger:true,ruleset:'integrated',prologueYears:1}).save().world;let x=runHorizon({directory:dir,create:{seed,genre,targetDay:365},chunkDays:7,maxChunks:1});assert.equal(x.day,7);x=runHorizon({directory:dir,chunkDays:31,maxChunks:1});assert.equal(x.day,38);x=runHorizon({directory:dir,chunkDays:100});assert.equal(x.day,365);assert.ok(x.complete&&x.populationLedger&&Object.values(x.resourceLedger).every(Boolean));console.log(JSON.stringify({genre,seed,...compare(dir,reference)}));}
}));
test('exact passive daily world after ten years, independent uninterrupted vs yearly cold resume',{skip},()=>withDir(parent=>{
 const seed=20270111,genre='xianxia',dir=path.join(parent,'decade'),reference=createCampaign({seed,genre,wideLedger:true,ruleset:'integrated',prologueYears:10}).save().world;
 let x=runHorizon({directory:dir,create:{seed,genre,targetDay:3650},chunkDays:365,maxChunks:3});assert.equal(x.day,1095);x=runHorizon({directory:dir,chunkDays:365,maxChunks:3});assert.equal(x.day,2190);x=runHorizon({directory:dir,chunkDays:365});assert.ok(x.complete&&x.populationLedger&&Object.values(x.resourceLedger).every(Boolean));console.log(JSON.stringify({genre,seed,...compare(dir,reference)}));
}));
test('real SIGKILL at initial publication and update transaction boundaries; old or new checkpoint only',{skip},()=>withDir(parent=>{
 const incomplete=path.join(parent,'incomplete');kill(incomplete,'initial-before-publish',true);assert.ok(fs.existsSync(path.join(incomplete,'.checkpoint-init.sqlite')));assert.equal(fs.existsSync(path.join(incomplete,'checkpoint.sqlite')),false);assert.throws(()=>readHorizon(incomplete));assert.throws(()=>runHorizon({directory:incomplete,create:{seed:42,genre:'xianxia',targetDay:31}}));
 const dir=path.join(parent,'recovered');kill(dir,'initial-after-publish',true);const initial=readHorizon(dir);assert.equal(initial.day,0);const r0=row(dir);
 for(const stage of ['before-update','after-update']){kill(dir,stage,false);assert.equal(readHorizon(dir).day,0);assert.deepEqual(row(dir),r0);}
 kill(dir,'after-commit',false);const committed=readHorizon(dir);assert.equal(committed.day,7);assert.equal(committed.generation,1);assert.equal(JSON.parse(row(dir).body).previous,r0.digest);
 const completed=runHorizon({directory:dir,chunkDays:5});assert.equal(completed.day,31);const refDir=path.join(parent,'reference');runHorizon({directory:refDir,create:{seed:42,genre:'xianxia',targetDay:31},chunkDays:31});assert.equal(JSON.parse(row(dir).body).world.day,31);assert.equal(JSON.stringify(JSON.parse(row(dir).body).world),JSON.stringify(JSON.parse(row(refDir).body).world));
 const final=row(dir);assert.equal(runHorizon({directory:dir,chunkDays:7}).complete,true);assert.deepEqual(row(dir),final);
}));
test('private path, wrong engine/model and coordinated-rehash origin mutants fail closed; never silently reset',{skip},()=>withDir(parent=>{
 const dir=path.join(parent,'run');assert.throws(()=>runHorizon({directory:'relative',create:{seed:42,genre:'xianxia',targetDay:30}}));assert.throws(()=>runHorizon({directory:dir,create:{seed:-1,genre:'xianxia',targetDay:30}}));assert.equal(fs.existsSync(dir),false);
 runHorizon({directory:dir,create:{seed:42,genre:'xianxia',targetDay:30},maxChunks:0});const file=path.join(dir,'checkpoint.sqlite'),base=row(dir);assert.equal(fs.statSync(file).mode&0o077,0);
 assert.throws(()=>runHorizon({directory:dir,create:{seed:42,genre:'xianxia',targetDay:30}}));fs.chmodSync(dir,0o755);assert.throws(()=>readHorizon(dir),/private/);fs.chmodSync(dir,0o700);const alias=path.join(parent,'alias');fs.symlinkSync(dir,alias);assert.throws(()=>readHorizon(alias),/directory/);
 for(const mutate of [b=>b.engine='0'.repeat(64),b=>b.model='other',b=>b.world.metrics.births='01',b=>{b.initialWorldHash='0'.repeat(64)},b=>{b.initialTotals.food++;b.world.regions['w0-p0-r0'].stock.food++;}]){const b=JSON.parse(base.body);mutate(b);const raw=JSON.stringify(b),d=new DatabaseSync(file);d.prepare('UPDATE checkpoint SET body=?,digest=?').run(raw,sha(raw));d.close();const bad=row(dir);assert.throws(()=>readHorizon(dir));assert.deepEqual(row(dir),bad);}
 const d=new DatabaseSync(file);d.prepare('UPDATE checkpoint SET body=?,digest=?').run(base.body,base.digest);d.close();assert.equal(readHorizon(dir).day,0);
 fs.chmodSync(file,0o644);assert.throws(()=>readHorizon(dir),/private/);fs.chmodSync(file,0o600);assert.deepEqual(row(dir),base);
}));

test('one private checkpoint writer; concurrent runner cannot commit a competing history',{skip},async()=>{
 const parent=fs.mkdtempSync(path.join(os.tmpdir(),'cult-horizon-lock-')),dir=path.join(parent,'run'),signal=path.join(parent,'ready');let child;
 try{
  runHorizon({directory:dir,create:{seed:42,genre:'xianxia',targetDay:15},maxChunks:0});
  const code=`import {runHorizon} from ${JSON.stringify(new URL('./horizon.mjs',import.meta.url).href)};import fs from 'node:fs';const [directory,signal]=process.argv.slice(1);runHorizon({directory,chunkDays:7,maxChunks:1,onBoundary:s=>{if(s==='after-update'){fs.writeFileSync(signal,'ready');Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,15000);}}});`;
  child=spawn(process.execPath,['--input-type=module','-e',code,dir,signal],{stdio:'ignore'});
  const closed=new Promise(resolve=>child.once('close',resolve));
  for(let i=0;i<400&&!fs.existsSync(signal);i++)await new Promise(r=>setTimeout(r,25));
  assert.ok(fs.existsSync(signal),'writer never reached transactional boundary');
  assert.throws(()=>runHorizon({directory:dir,chunkDays:1,maxChunks:1}),/locked|busy/i);
  child.kill('SIGKILL');await closed;child=null;
  assert.equal(readHorizon(dir).day,0);
  assert.equal(runHorizon({directory:dir,chunkDays:15}).day,15);
 }finally{if(child)child.kill('SIGKILL');fs.rmSync(parent,{recursive:true,force:true});}
});
