import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {spawnSync} from 'node:child_process';import {DatabaseSync} from 'node:sqlite';import {openStore} from './store.mjs';
test('CLI creates optional independent NPC world, progresses only with player approvals and resumes preserved feature',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cult-npc-cli-'));try{
  const db=path.join(dir,'world.sqlite'),cli=path.resolve(new URL('./play.mjs',import.meta.url).pathname);
  const p=spawnSync(process.execPath,[cli,'--npc-ambitions','--new','--prologue-years','0','--save',db,'--modo','dupla'],{encoding:'utf8',input:':acao {"kind":"live","days":30}\nSIM\n:ator q\n:acao {"kind":"live","days":30}\nSIM\n:sair\n',timeout:120000,maxBuffer:2*1024*1024});assert.equal(p.status,0,p.stderr);
  assert.match(p.stdout,/Intenção proposta \(não executada\)/);const d=new DatabaseSync(db,{readOnly:true}),raw=d.prepare('SELECT state FROM campaign WHERE id=1').get().state;d.close();
  const s=JSON.parse(raw);assert.equal(s.world.day,30);assert.equal(s.revision,2);assert.ok(s.world.society.npcAmbitions.metrics.completed>0);assert.ok(s.journal.every(r=>r.rulesetFeatures.npcAmbitions===1));
  const r=await openStore({path:db,resumeOnly:true});try{assert.equal(r.view('p').day,30);assert.equal(r.view('q').day,30);assert.equal(r.lastCommitted('q').action.kind,'live');assert.ok(!r.view('p').society.ownFormerAmbitions);}finally{r.close();}
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
