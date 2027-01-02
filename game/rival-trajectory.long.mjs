import {createCampaign} from './engine/integral-engine.mjs';
import {totals,populationTotal} from './engine/integral-world.mjs';
import {chooseRivalAction,reconstructRivalMemory} from './rival-planner.mjs';
import assert from 'node:assert/strict';
const seed=Number(process.argv[2]??20270103),turns=Number(process.argv[3]??180),genre=process.argv[4]??'xianxia';
const g=createCampaign({seed,genre,prologueYears:16,ruleset:'integrated'}),start=g.save().world;
let m=null,qDecisions=0,pDecisions=0,decisionLog=[],reason=null;
const get=k=>g.controller(k).view(),preview=(k,x)=>g.controller(k).preview(x);
let count=0;
function humanLife(v){
 const a=v.world.actor,inv=a.inventory,days=30;
 if(a.energy<35||a.hp<80){
  const rest=Math.min(15,inv.food,inv.water);
  if(rest>0)return [{kind:'rest',days:rest}];
  const buy=Math.min(15,Math.floor(inv.coin/3));
  if(buy>0)return [{kind:'basket',food:buy,water:buy}];
 }
 return [...(v.society.opportunities.jobs??[]).filter(j=>j.coinWage>0).sort((a,b)=>b.coinWage-a.coinWage).map(j=>({kind:'work',profession:j.profession,days:Math.min(days,Math.max(1,a.energy-12))})),{kind:'rest',days:1}];
}
function submit(k,x){const req='autonomy-'+(++count),v=get(k),r=g.controller(k).submit(x,v.revision,req);if(!r.ok)throw Error(JSON.stringify({k,x,r}));return {req,r,v};}
while(qDecisions<turns&&count<turns*3+20&&get('q').world.actor.alive){
 const p=get('p');
 if(p.needsDecision){
  const choice=humanLife(p).find(x=>preview('p',x).ok);
  if(!choice){reason='Human scripted support path has no action.';break;}
  submit('p',choice);pDecisions++;
 }
 const q=get('q');
 if(!q.needsDecision)continue;
 const history=g.actorHistory('q',{limit:512});
 m=reconstructRivalMemory(q,history);const d=await chooseRivalAction(q,{memory:m,preview:x=>preview('q',x)});
 if(d.status!=='action'){reason=d;break;}
 const {req,r,v}=submit('q',d.action);qDecisions++;

 decisionLog.push({n:qDecisions,day:q.day,goal:d.goal,action:d.action,hp:q.world.actor.hp,energy:q.world.actor.energy,rank:q.world.actor.rank,craft:q.world.actor.skills.craft,money:q.world.actor.inventory.coin,food:q.world.actor.inventory.food,water:q.world.actor.inventory.water,site:q.world.actor.site});
 if(qDecisions%10===0||['breakthrough','open-workshop','travel','apply-admission','request-mentor','produce-workshop','sell-goods','buy-input','take-exam','accept-admission'].includes(d.action.kind))console.log(JSON.stringify(decisionLog.at(-1)));
}
const final=g.save(),a=final.world.actors.q,v=get('q'),A=totals(start),B=totals(final.world),ledger={};
for(const k of Object.keys(A))ledger[k]=B[k]-A[k]===final.world.metrics.created[k]-start.metrics.created[k]-(final.world.metrics.consumed[k]-start.metrics.consumed[k])-(final.world.metrics.lost[k]-start.metrics.lost[k]);
const population=populationTotal(final.world)-populationTotal(start)===final.world.metrics.births-start.metrics.births-final.world.metrics.deaths+start.metrics.deaths;
const counts=Object.fromEntries([...new Set(decisionLog.map(d=>d.action.kind))].map(k=>[k,decisionLog.filter(d=>d.action.kind===k).length]));
const goals=Object.fromEntries([...new Set(decisionLog.map(d=>d.goal))].map(k=>[k,decisionLog.filter(d=>d.goal===k).length]));
assert.ok(Object.values(ledger).every(Boolean)&&population);
assert.equal(JSON.stringify(createCampaign({save:final}).save()),JSON.stringify(final));
assert.equal(reason,null,'campaign prematurely stopped');
assert.equal(qDecisions,turns);assert.ok(a.alive);
if(turns>=140&&seed===20270103&&genre==='xianxia'){
 assert.ok(a.rank>=1&&a.skills.craft>=3,'natural xianxia development');
 assert.ok((v.progression?.methods??[]).some(method=>method.owner===a.id),'personally acquired method');
}
if(turns>=140&&seed===20270117&&genre==='xuanhuan'){
 assert.ok(a.rank>=1&&a.skills.craft>=3,'held-out natural xuanhuan development');
 assert.ok((v.admissions.applications??[]).some(application=>application.status==='failed'||application.status==='passed'||application.status==='admitted'),'material exam attended; success not required');
}

console.log(JSON.stringify({type:'FINAL',reason,seed,genre,day:final.world.day,revision:final.revision,qDecisions,pDecisions,actor:{alive:a.alive,rank:a.rank,hp:a.hp,energy:a.energy,skills:a.skills,inventory:a.inventory,site:a.site,cultivation:a.cultivation},counts,goals,workshops:Object.values(final.world.enterprise.workshops).filter(w=>w.owner==='q'),humanAlive:final.world.actors.p.alive,sect:a.faction,admissions:v.admissions,methods:v.progression?.methods,visited:m.sites,ledger,population}));
