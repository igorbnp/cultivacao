/**
 * Benchmark observacional, sem limiar temporal de aprovação.
 * node tests/performance.mjs             # sete processos independentes
 * node tests/performance.mjs --samples=5 # mínimo 3, máximo 15
 */
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createHash} from 'node:crypto';
import {readFileSync,copyFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {newGame,act,getView,serialize,deserialize,STAGES} from '../src/game.mjs';

const root=dirname(dirname(fileURLToPath(import.meta.url)));
const modules=['game.mjs','world.mjs','mechanics.mjs'];
const bytes=(value)=>Buffer.byteLength(value,'utf8');
const sha=(data)=>createHash('sha256').update(data).digest('hex');
const mb=(n)=>+(n/1024/1024).toFixed(2);
let sink=0;
function measured(fn,n,burn=10){
  let out;
  for(let i=0;i<burn;i++)out=fn();
  const start=performance.now();
  for(let i=0;i<n;i++)out=fn();
  const ms=(performance.now()-start)/n;
  sink+=typeof out==='number'?out:1;
  return {ms,n,out};
}
function buildMature(initial){
  let state=initial,steps=0;
  const go=id=>{
    assert.ok(steps++<400,'campaign safety cap');
    const result=act(state,id);
    assert.equal(result.ok,true,id+': '+result.message);
    state=result.state;assert.equal(state.player.dead,false,id+' ended the run')
  };
  const get=id=>getView(state).actions.find(a=>a.id===id);
  const pay=id=>{for(let i=0;i<100&&!get(id)?.enabled;i++)go('work');go(id)};
  go('gather:forage');go('formation:build:gathering');
  while(state.player.stage<10){
    if(getView(state).regions.find(r=>r.current).realm<state.player.realm){
      const dest=getView(state).regions.find(r=>r.realm===state.player.realm&&r.reachable);assert.ok(dest);go('travel:'+dest.id)
    }
    while(state.player.qi<STAGES[state.player.stage][2]){
      const view=getView(state),opts=view.actions.filter(a=>a.id.startsWith('meditate:')&&a.enabled&&Number(a.id.slice(9))<view.player.life-view.player.age);
      assert.ok(opts.length);go(opts.at(-1).id)
    }
    if(state.player.stage===5)pay('technique:learn:lotus');
    while(get('prepare').enabled)go('prepare');
    go('breakthrough');
    if(state.player.stage===5){
      go('path-xuanhuan');for(let n=0;n<3;n++)pay('study-law');pay('form-domain')
    }
  }
  return {state,steps}
}
function publicAction(state,id){
  const result=act(state,id);
  assert.ok(result.ok,id+': '+result.message);
  return result.state
}
function profile(s){
  const saved=serialize(s),view=getView(s);
  assert.deepEqual(deserialize(saved),s);
  return {year:s.world.year,saveBytes:bytes(saved),viewBytes:bytes(JSON.stringify(view)),sects:s.world.sects.length,
    ruins:s.world.ruins.length,chronicle:s.chronicle.length,events:s.eventCount,actions:view.actions.length,
    stateHash:sha(saved)}
}
function sample(){
  const before=process.memoryUsage();
  const timing={};
  const t0=performance.now(),early=newGame(42,'Andarilho');
  timing.newGame={ms:performance.now()-t0,n:1};
  const prepStart=performance.now(),{state:mature,steps}=buildMature(early);
  timing.campaign={ms:performance.now()-prepStart,n:1};
  const frozen=serialize(mature);
  const run1=measured(()=>publicAction(mature,'meditate:1000000'),5,1),
    run10=measured(()=>publicAction(mature,'meditate:10000000'),5,1),
    one=run1.out,ten=run10.out;
  assert.equal(one.world.year-mature.world.year,1000000);
  assert.equal(ten.world.year-mature.world.year,10000000);
  assert.equal(one.player.dead,false);assert.equal(ten.player.dead,false);
  assert.equal(serialize(mature),frozen,'API must not mutate baseline');
  timing.jump1M={ms:run1.ms,n:run1.n};timing.jump10M={ms:run10.ms,n:run10.n};
  for(const [name,s] of [['early',early],['tenM',ten]]){
    const saved=serialize(s);
    const fns={
      getView:()=>getView(s).actions.length,
      actWork:()=>publicAction(s,'work').world.year,
      // Isola um comando sem avanço do mundo, mas passa pelos despachantes da API.
      actBuy:()=>publicAction(s,'market:buy:herb').player.stones,
      serialize:()=>serialize(s).length,
      deserialize:()=>deserialize(saved).world.year
    };
    for(const [key,fn] of Object.entries(fns)){
      const r=measured(fn,100);
      timing[name+'.'+key]={ms:r.ms,n:r.n}
    }
  }
  const states=Object.fromEntries([['early',early],['mature',mature],['plus1M',one],['plus10M',ten]].map(([k,s])=>[k,profile(s)]));
  const after=process.memoryUsage();
  return {steps,states,timing,memory:{startRssMiB:mb(before.rss),endRssMiB:mb(after.rss),
    peakRssMiB:+(process.resourceUsage().maxRSS/1024).toFixed(2),
    startHeapMiB:mb(before.heapUsed),endHeapMiB:mb(after.heapUsed)},sink}
}
function summarize(values){
  const sorted=[...values].sort((a,b)=>a-b),mid=Math.floor(sorted.length/2);
  const median=sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;
  return {median:+median.toFixed(4),min:+sorted[0].toFixed(4),max:+sorted.at(-1).toFixed(4)}
}
function coordinator(){
  const arg=process.argv.find(x=>x.startsWith('--samples='));
  const n=arg?Number(arg.slice(10)):7;
  assert.ok(Number.isInteger(n)&&n>=3&&n<=15,'--samples must be between 3 and 15');
  // Snapshot restrito aos módulos públicos do simulador e ao próprio benchmark.
  // Os processos nunca leem o checkout vivo enquanto outros trabalhos o editam.
  const directory=mkdtempSync(join(tmpdir(),'cultivacao-perf-'));
  try{
    mkdirSync(join(directory,'src'));mkdirSync(join(directory,'tests'));
    const hashes={};
    for(const name of modules){
      copyFileSync(join(root,'src',name),join(directory,'src',name));
      hashes[name]=sha(readFileSync(join(directory,'src',name)))
    }
    copyFileSync(fileURLToPath(import.meta.url),join(directory,'tests','performance.mjs'));
    const data=[];
    for(let i=0;i<n;i++){
      const child=spawnSync(process.execPath,[join(directory,'tests','performance.mjs'),'--sample'],{encoding:'utf8',timeout:120000,maxBuffer:1024*1024});
      if(child.error||child.status!==0)throw new Error(child.error?.message||child.stderr||'benchmark sample failed');
      data.push(JSON.parse(child.stdout))
    }
    for(const observation of data)assert.deepEqual(observation.states,data[0].states,'fixed seed must reproduce state');
    const times=Object.fromEntries(Object.keys(data[0].timing).map(key=>[key,{operationsPerSample:data[0].timing[key].n,...summarize(data.map(d=>d.timing[key].ms))}]));
    const memoryMiB=Object.fromEntries(Object.keys(data[0].memory).map(key=>[key,summarize(data.map(d=>d.memory[key]))]));
    console.log(JSON.stringify({environment:{node:process.version,platform:process.platform,arch:process.arch},
      samples:n,sourceSha256:hashes,seed:42,campaignSteps:data[0].steps,states:data[0].states,msPerOperation:times,memoryMiB},null,2))
  } finally{rmSync(directory,{recursive:true,force:true})}
}
if(process.argv.includes('--sample'))console.log(JSON.stringify(sample()));
else coordinator();
