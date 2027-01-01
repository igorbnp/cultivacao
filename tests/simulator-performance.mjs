// Repeatable workload for v0.2; not a 1M-year or enjoyment claim.
import { performance } from 'node:perf_hooks';
import { createHash } from 'node:crypto';
import { newGame, advance, serialize } from '../simulator/engine.mjs';
const seed=42, profileId='xianxia', name='Viajante de bancada';
const hash=s=>createHash('sha256').update(s).digest('hex');
const durations=[24,720,8760];
const results=[];
for(const hours of durations) {
  const samples=[];
  for(let i=0;i<5;i++){
    const state=newGame({seed,profileId,name});
    const start=performance.now();
    advance(state,hours);
    const elapsed=performance.now()-start, snapshot=serialize(state);
    samples.push({elapsed,hash:hash(snapshot),bytes:Buffer.byteLength(snapshot),time:state.time,actors:state.actors.length,alive:state.actors.filter(a=>a.alive).length,events:state.events.length});
  }
  const times=samples.map(s=>s.elapsed).sort((a,b)=>a-b);
  if(!samples.every(s=>s.hash===samples[0].hash)) throw Error('Repetições divergentes');
  results.push({hours,median_ms:times[2],worst_ms:times[4],...Object.fromEntries(Object.entries(samples[0]).filter(([k])=>k!=='elapsed'))});
}
console.log(JSON.stringify({seed,profileId,samplesPerCase:5,node:process.version,results},null,2));
