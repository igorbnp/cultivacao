import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const runnable=process.platform!=='win32'&&Number(process.versions.node.split('.')[0])>=24;
const {openStore}=runnable?await import('./store.mjs'):{};
const supports={timeout:300000,skip:runnable?false:'Requires POSIX + Node 24 (not measured here)'};

const cli=fileURLToPath(new URL('./play.mjs',import.meta.url));
function run(file,lines,flags=[]){
  const r=spawnSync(process.execPath,[cli,'--save',file,...flags],{input:lines.join('\n')+'\n',encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024});
  assert.ifError(r.error);assert.equal(r.status,0,r.stderr);
  return r.stdout;
}

test('actual textual solo campaign: 31 days, family, mentor availability, income, resume same save; negative unsupported and cancelled commands', supports,async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cultivacao-cli-'));
  const file=path.join(dir,'life.sqlite');
  try{
    const out=run(file,[
      ':ver','destruir todas as cidades com um pensamento','SIM',
      ':ação {"kind":"dispatch-courier","target":"q","text":"Contato impossível sem conhecer a pessoa","deadlineDays":30}','SIM',
      'descansar por 2 dias',':cancelar','SIM',
      'conversar com Lin Bo sobre aprender o ofício','SIM',
      'aprender com Lin Bo por 30 dias','SIM',':diario',':sair'
    ],['--new','--seed','20270103','--genre','xianxia','--prologue-years','16']);
    assert.match(out,/DIA 5840/);assert.match(out,/Não encontrei uma tradução inequívoca/);assert.match(out,/Proposta cancelada/);assert.match(out,/recusado:/);
    assert.doesNotMatch(out,/Shen Lian|SECRET-Q/);
    let s=await openStore({path:file,resumeOnly:true});
    const initial=s.view('p'), apprentice=initial.recentOutcomes.find(o=>o.kind==='apprentice');
    assert.equal(apprentice.ok,true);
    const done=apprentice.result.days;
    assert.ok(done>=1&&done<=30);assert.equal(apprentice.result.plannedDays,30);
    assert.equal(apprentice.result.wage,3*done);assert.equal(initial.day,5841+done);
    assert.match(out,new RegExp(`${done}/30 dias realizados`));
    s.close();
    if(done<30){
      // A real tutor can run out of energy. The player responds instead of the
      // test forcing the old happy path. Extra days are actual paid local work.
      assert.equal(apprentice.result.type,'work-partial');
      assert.ok(apprentice.result.reason);
      assert.match(out,/Interrompido:/);
      const rest=run(file,[`trabalhar como artesão por ${30-done} dias`,'SIM',':diario',':sair'],['--resume','--modo','solo']);
      assert.match(rest,/DIA 5871/);
      assert.match(rest,new RegExp(`Salário: ${(30-done)*3} moedas`));
      assert.doesNotMatch(rest,/Shen Lian|SECRET-Q/);
    }
    s=await openStore({path:file,resumeOnly:true});
    const before=s.view('p'),q=s.view('q');
    assert.equal(before.day,5871);assert.equal(before.world.actor.inventory.coin,90);
    if(done===30)assert.equal(before.world.actor.skills.craft,2);
    else {
      assert.equal(before.world.actor.skills.craft,initial.world.actor.skills.craft);
      assert.ok((before.world.actor.apprenticeship?.craft??0)>0||before.world.actor.skills.craft>=2,'actual mentor progress must survive the partial result');
      assert.equal(before.recentOutcomes.find(o=>o.kind==='work').result.days,30-done);
    }
    console.log('ACTUAL_CLI_CAMPAIGN',JSON.stringify({day:before.day,apprenticeDays:done,mentorInterrupted:done<30,reason:apprentice.result.reason??null,localWorkDays:30-done,wages:before.world.actor.inventory.coin,craft:before.world.actor.skills.craft,learningDays:before.world.actor.apprenticeship?.craft??0}));
    assert.equal(before.recentOutcomes.filter(o=>o.kind==='apprentice').length,1);
    assert.ok(q.recentOutcomes.length>=1,'companion must really act, not inject resources or skip clock');
    assert.equal(before.recentOutcomes.filter(o=>o.kind==='dispatch-courier').length,0,'unseen distant rival cannot be contacted by decree');
    assert.equal(before.recentOutcomes.filter(o=>o.kind==='rest').length,0,'cancelled rest must not advance time');
    s.close();
    const resumed=run(file,[':ver',':diario',':sair'],['--resume','--modo','solo']);
    assert.match(resumed,/DIA 5871/);assert.match(resumed,/moedas: 90/);
    const reopened=await openStore({path:file,resumeOnly:true});assert.deepEqual(reopened.view('p'),before);reopened.close();
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});

test('actual textual hotseat: each actor gets own scene, pending action resolves only after both choose', supports,async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cultivacao-hotseat-'));
  const file=path.join(dir,'hot.sqlite');
  try{
    const out=run(file,['descansar por 1 dia','SIM',':ator q','descansar por 1 dia','SIM',':ator p',':diario',':sair'],['--new','--seed','20270103','--genre','xuanhuan','--prologue-years','0','--modo','dupla']);
    assert.match(out,/Xuanhuan/);assert.match(out,/Compromisso em curso/);assert.match(out,/DIA 1/);
    const s=await openStore({path:file,resumeOnly:true});const p=s.view('p'),q=s.view('q');assert.equal(p.day,1);assert.equal(q.day,1);
    assert.notEqual(p.world.actor.name,q.world.actor.name);assert.equal(p.recentOutcomes.length,1);assert.equal(q.recentOutcomes.length,1);
    assert.equal(p.recentOutcomes[0].actor,'p');assert.equal(q.recentOutcomes[0].actor,'q');s.close();
    // Without explicit mode the caller must not silently convert hotseat into
    // solo stewardship, even if the input would confirm a real new action.
    for(const flags of [[],['--resume']]){
      const rejected=spawnSync(process.execPath,[cli,'--save',file,...flags],{input:'descansar por 1 dia\nSIM\n:sair\n',encoding:'utf8',timeout:30000});
      assert.equal(rejected.status,1);assert.match(rejected.stderr,/informe explicitamente --modo/);
    }
    const unchanged=await openStore({path:file,resumeOnly:true});
    assert.deepEqual(unchanged.view('p'),p);assert.deepEqual(unchanged.view('q'),q);unchanged.close();
    const continued=run(file,['descansar por 1 dia','SIM',':sair'],['--resume','--modo','dupla']);
    assert.match(continued,/Compromisso em curso/);
    const manual=await openStore({path:file,resumeOnly:true});
    assert.equal(manual.view('p').day,1);assert.ok(manual.view('p').pending);
    assert.equal(manual.view('q').recentOutcomes.length,1);assert.equal(manual.view('q').pending,null);
    manual.close();
  } finally{fs.rmSync(dir,{recursive:true,force:true});}
});
