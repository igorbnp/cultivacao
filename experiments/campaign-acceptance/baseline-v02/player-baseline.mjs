/** Independent observed player campaign against public 0.2, not V7.
 * Usage: node player-baseline.mjs /path/to/isolated/checkout > baseline.jsonl
 * Read-only checkout; initial seed fixed before outcomes, no save edits. */
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const checkout=resolve(process.argv[2]??'');
if(!process.argv[2])throw Error('Provide a checkout directory as the only argument.');
const commit=execFileSync('git',['-C',checkout,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(commit,'e3c25674e3a8ef80145a87b7c65b6319ca97ba68','Wrong baseline; does not test V7.');
const {newGame,getPlayer,command,advance,serialize,deserialize}=await import(pathToFileURL(join(checkout,'simulator/engine.mjs')));
const hash=s=>createHash('sha256').update(serialize(s)).digest('hex');
const seed=20270102;
for(const profileId of ['xianxia','xuanhuan']){
 const s=newGame({seed,profileId,name:'Lin Qiao'});const trace=[];
 const p=()=>getPlayer(s);
 const snap=()=>({time:s.time,age:p().age,role:p().role,faction:p().faction,hp:p().health,hunger:p().hunger,energy:p().energy,coins:p().inventory.coins,food:p().inventory.food,herbs:p().inventory.herbs,ore:p().inventory.ore,remedies:p().inventory.remedies,relations:{...p().relations},progress:{...p().progress},x:p().x,y:p().y});
 const origin=snap();
 const go=cmd=>{
  const h=hash(s),time=s.time,r=command(s,cmd);let ev=null,steps=0;
  if(r.ok&&p().job){const jid=p().job.id;while(p().job?.id===jid&&steps++<200&&p().alive)advance(s,1);ev=s.events.find(e=>e.jobId===jid&&['job-complete','job-failed','job-cancelled'].includes(e.kind));}
  const unchanged=!r.ok?hash(s)===h:null;
  trace.push({cmd,ok:r.ok,elapsed:s.time-time,msg:ev?.text??r.message,status:ev?.kind??null,delta:ev?.effects,after:snap(),unchanged});
  if(!r.ok)assert.ok(unchanged,'Rejected command mutated state');
  return r.ok&&(!ev||ev.kind==='job-complete');
 };
 const care=()=>{if(p().hunger>=45&&p().inventory.food>0)go({type:'eat'});if(p().energy<40)go({type:'rest'});};
 // Initial independent player plan: common work, subsistence, mentor, craft.
 go({type:'autopilot',enabled:false});go({type:'work',profession:'farmer',days:1});
 go({type:'gather',siteId:'farm',qty:3,item:'food'});
 go({type:'trade',siteId:'village-west',direction:'sell',item:'food',qty:2});
 const school=s.world.sites.find(x=>x.id==='school');go({type:'move',x:school.x,y:school.y});
 const visible=s.actors.filter(a=>a.id!==p().id&&a.alive&&Math.abs(a.x-p().x)+Math.abs(a.y-p().y)<=3);
 go({type:'talk',targetId:visible[0]?.id??'school-mentor',topic:'Gostaria de aprender um ofício e entender as condições de tutela.'});
 go({type:'apprentice',targetId:visible[0]?.id??'school-mentor'});
 go({type:'study',siteId:'school'});go({type:'train',siteId:'school'});
 go({type:'craft',siteId:'workshop'});
 const prefixHash=hash(s);
 // Continuation chosen after observing the first campaign prefix: purchase
 // missing inputs, craft one remedy, test actual commercial result and care.
 care();go({type:'trade',direction:'buy',item:'herbs',qty:2,siteId:'school'});care();
 go({type:'trade',direction:'buy',item:'ore',qty:1,siteId:'school'});care();
 if(p().inventory.herbs<2)go({type:'gather',siteId:'grove',qty:2,item:'herbs'});care();
 if(p().inventory.ore<1)go({type:'gather',siteId:'mine',qty:1,item:'ore'});care();
 if(p().inventory.herbs>=2&&p().inventory.ore>=1)go({type:'craft',siteId:'workshop'});care();
 if(p().inventory.remedies>1)go({type:'trade',direction:'sell',item:'remedies',qty:1});care();
 go({type:'rest',siteId:'village-west'});care();
 const stateHash=hash(s),roundtrip=hash(deserialize(serialize(s)))===stateHash;
 assert.ok(roundtrip);
 const known={xianxia:['744a445b7c687f1b7e8e76e8709f22be653168c714b0de9100f27b5263ac771d','6eea40a066b2c78d5cf580184d88d9a5b99b1548e8b36831f6d48d2dcb051e7b'],xuanhuan:['5452c697953874cd3092c146ff85480ffbe508e010654f9bbaf5148e747273ea','961039d4a7a77270234699987e44a6e7de489f62fac5c3c8b533e94ad9dd5b79']};
 assert.equal(prefixHash,known[profileId][0]);assert.equal(stateHash,known[profileId][1]);
 console.log(JSON.stringify({commit,node:process.version,profileId,seed,origin,visibleAtSchool:visible.map(({id,name,role})=>({id,name,role})),trace,final:snap(),prefixHash,stateHash,roundtrip,denominators:{commands:trace.length,accepted:trace.filter(x=>x.ok).length,refused:trace.filter(x=>!x.ok).length,completedJobs:trace.filter(x=>x.status==='job-complete').length},npcAggregates:{completions:s.metrics.npcCompleted,moves:s.metrics.npcMoves,trades:s.metrics.npcTrades,practices:s.metrics.npcPractices}}));
}
