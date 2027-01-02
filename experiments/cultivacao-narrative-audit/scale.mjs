import {NarrativeStore} from './narrative.mjs';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
const N=100000,ACTORS=1000,s=new NarrativeStore(),start=performance.now();
for(let i=0;i<N;i++){const actor='npc-'+(i%ACTORS),event={form:'fact',id:'evt-'+i,day:i+1,parents:[],claim:{kind:'person-location',person:actor,site:'site-'+i%256,at:i+1},witnesses:[actor],links:[]};const r=s.append(event);assert.ok(r.ok,r.error)}
const ingestMs=performance.now()-start,t=[];
for(let i=0;i<1000;i++){const actor='npc-'+i,q=performance.now(),v=s.query({actor,person:actor,maxEpisodes:6,maxBytes:3000});t.push(performance.now()-q);assert.ok(v.ok);assert.ok(Buffer.byteLength(JSON.stringify(v),'utf8')<=3000);assert.ok(v.episodes.length<=6);assert.ok(v.episodes.flatMap(x=>x.events).every(e=>e.claim.person===actor));}
const times=[...t].sort((a,b)=>a-b),example=s.query({actor:'npc-0',person:'npc-0',maxEpisodes:6,maxBytes:3000});
const report={mode:'synthetic-local-no-engine-no-model',events:s.size,actors:ACTORS,queries:t.length,ingestMs:Math.round(ingestMs),p50Ms:Number(times[499].toFixed(3)),p95Ms:Number(times[949].toFixed(3)),maxMs:Number(times.at(-1).toFixed(3)),heapMiB:Number((process.memoryUsage().heapUsed/1024/1024).toFixed(1)),exampleBytes:Buffer.byteLength(JSON.stringify(example),'utf8'),exampleEpisodes:example.episodes.length,byteLimit:3000,node:process.version};
console.log(JSON.stringify(report,null,2));
