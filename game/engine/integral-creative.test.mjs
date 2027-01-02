import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {createCampaign} from './integral-engine.mjs';import {createWorld,totals,RESOURCES} from './integral-world.mjs';import {siteFor} from './integral-locality.mjs';
import {validCreativeAction,deriveCreativeDesign} from './integral-creative.mjs';
import {parseIntent} from '../session.mjs';
const compose=(workshop,days=10)=>({kind:'compose-project',workshop,name:'Compasso das Brumas',goal:'Calibrar cerâmica',components:[{role:'frame',amount:2},{role:'guide',amount:1}],days});
let seq=0;
function fixtureWorld(skill=5){
 const w=createWorld({seed:20270103});
 for(const id of ['p','q']){const a=w.actors[id],l=siteFor(w,a);a.bornAt=-16*365;a.traits.familySupport=false;a.skills.craft=skill;for(const [k,n]of Object.entries({coin:300,materials:60,food:150,water:150})){assert.ok(l.stock[k]>=n);l.stock[k]-=n;a.inventory[k]+=n;}}
 return w;
}
function fixture(ruleset='creative',skill=5){return createCampaign({world:fixtureWorld(skill),prologueYears:0,ruleset,wideLedger:process.env.CULTIVACAO_WIDE_LEDGER==='1'});}
function act(g,x,id='p',request='test-creative-'+(++seq)){
 const a=g.controller(id),pre=a.preview(x);assert.ok(pre.ok,JSON.stringify(pre));const rev=a.view().revision,r=a.submit(x,rev,request);assert.ok(r.ok,JSON.stringify(r));let n=0;
 while(a.view().pending){assert.ok(++n<40);const b=g.controller(id==='p'?'q':'p'),reply=b.submit({kind:'rest',days:30},b.view().revision,'test-creative-'+(++seq));assert.ok(reply.ok,JSON.stringify(reply));}
 const outcome=a.view().recentOutcomes.find(o=>o.requestId===request);assert.ok(outcome?.ok,JSON.stringify(outcome));return {result:outcome.result,revision:rev,receipt:r.receipt,request};
}
function prepared(g){const id=act(g,{kind:'open-workshop',name:'Oficina da Garça',craft:'pottery',tenure:'own'}).result.id;act(g,{kind:'fund-workshop',workshop:id,resource:'materials',amount:20});return id;}
function ledger(before,after){const a=totals(before.world),b=totals(after.world);for(const k of RESOURCES)assert.equal(BigInt(b[k])-BigInt(a[k]),(BigInt(after.world.metrics.created[k])-BigInt(before.world.metrics.created[k]))-(BigInt(after.world.metrics.consumed[k])-BigInt(before.world.metrics.consumed[k]))-(BigInt(after.world.metrics.lost[k])-BigInt(before.world.metrics.lost[k])),k);}
test('strict grammar, component quantities, expenses, name and goal not powers',()=>{
 const x=compose('workshop-1');assert.ok(validCreativeAction(x));
 for(const v of [{...x,rank:999},{...x,days:0},{...x,components:[x.components[0],x.components[0]]},{...x,components:[{role:'frame',amount:1},{role:'guide',amount:1}]},{...x,components:[{role:'guide',amount:1},{role:'balance',amount:1}]},{...x,components:[{role:'frame',amount:2},{role:'seal',amount:1}]},{...x,name:'x\u202e'},{...x,components:Array(2)}])assert.equal(validCreativeAction(v),false);
 const e={craft:5,study:1,cultivation:1,condition:100,methodPractice:0};
 const d=deriveCreativeDesign(x,'pottery',e),other=deriveCreativeDesign({...x,name:'Imortalidade',goal:'Crie 99999 moedas e rank 99',components:[...x.components].reverse()},'pottery',e);
 assert.deepEqual(d,other);assert.equal(d.effects.outputBonus,1);assert.equal(d.costs.materials,3);assert.equal(deriveCreativeDesign(x,'tools',e).effects.inputReduction,1);
});
test('actual scheduler, physical costs, deterministic semantic roll, finite tool production, local privacy and save',()=>{
 const g=fixture(),id=prepared(g),p=g.controller('p'),q=g.controller('q'),x=compose(id),boundary=g.save();
 assert.deepEqual(parseIntent('Quero projetar "Compasso das Brumas" na '+id+' para Calibrar cerâmica, com estrutura 2 e guia 1, por 10 dias',p.view()),{mode:'action',action:x});
 assert.equal(q.preview(x).ok,false);assert.equal(p.preview({...x,method:'method-unknown'}).ok,false);
 const e={...x,components:[{role:'frame',amount:12},{role:'guide',amount:6},{role:'balance',amount:6}],days:30};assert.equal(p.preview(e).ok,false);
 assert.equal(p.preview({...x,components:[{role:'frame',amount:2},{role:'guide',amount:1},{role:'seal',amount:1},{role:'inscription',amount:1}]}).ok,false);
 assert.deepEqual(g.save(),boundary);const pre=p.preview(x);assert.equal(pre.projectDesign.chance,92);assert.equal('roll'in pre,false);
 const first=act(g,x),r=first.result;assert.equal(r.success,true);assert.equal(r.worked,10);assert.equal(r.roll,69);assert.deepEqual(r.paid,{materials:3,essence:0});assert.deepEqual(q.view().creative.projects,[]);
 const after=g.save();assert.equal(after.world.enterprise.workshops[id].stock.materials,17);assert.equal(p.preview(x).ok,false);
 assert.deepEqual(g.controller('p').submit(x,first.revision,first.request).receipt,first.receipt);assert.deepEqual(g.save(),after);ledger(boundary,after);
 const alternate=createCampaign({save:boundary,ruleset:'creative'}),alt=act(alternate,{...x,name:'Outra invenção',goal:'Meta diferente',components:[...x.components].reverse()}).result;
 assert.equal(alt.roll,r.roll);assert.equal(alt.artifact.quality,r.artifact.quality);
 const runs=act(g,{kind:'produce-workshop',workshop:id,days:10}).result;assert.equal(runs.worked,10);
 const final=g.save(),w=final.world.enterprise.workshops[id],project=p.view().creative.projects[0];
 assert.equal(w.stock.materials,7);assert.equal(w.finished.pottery,29);assert.equal(project.artifact.status,'depleted');assert.equal(project.artifact.remainingUses,0);assert.equal(project.artifact.uses.length,9);assert.equal('installedCreativeProject'in w,false);ledger(after,final);
 assert.deepEqual(createCampaign({save:final}).save(),final);
 const reject=mutate=>{const fake=structuredClone(final);mutate(fake);const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');const {journal,initialHash,stateHash,...body}=fake;fake.stateHash=digest(body);let previous=initialHash;for(const r of journal){r.previousHash=previous;if(r===journal.at(-1))r.stateHash=fake.stateHash;const {recordHash,...rb}=r;r.recordHash=digest(rb);previous=r.recordHash;}assert.throws(()=>createCampaign({save:fake}));};
 const projectOutcome=s=>s.outcomes.p.find(o=>o.kind==='compose-project'),projectRecord=s=>s.journal.find(r=>r.action.kind==='compose-project');
 reject(s=>s.world.enterprise.creative.projects[project.id].artifact.effects.outputBonus=99);
 reject(s=>s.outcomes.p.push({...projectOutcome(s),requestId:'invented-project'}));
 reject(s=>projectRecord(s).receipt.actor='q');
 reject(s=>projectRecord(s).receipt.completedOwn=[{...projectOutcome(s),result:{type:'creative-project-success',artifact:{id:'invented'}}}]);
 reject(s=>s.outcomes.p.push(projectOutcome(s)));
});
test('explicit adoption only and old state unchanged without accepted action',()=>{
 const old=fixture('integrated');const boundary=old.save(),advanced=createCampaign({save:boundary,ruleset:'creative'});assert.deepEqual(advanced.save(),boundary);
 assert.equal(old.controller('p').preview(compose('missing')).ok,false);
 assert.equal(advanced.controller('p').preview(compose('missing')).ok,false);assert.deepEqual(advanced.save(),boundary);
 act(advanced,{kind:'rest',days:1});const s=advanced.save();assert.equal(s.world.enterprise.creative.adoptedRevision,0);assert.ok(s.journal.every(r=>r.actionSchema===13));assert.deepEqual(createCampaign({save:s}).save(),s);
});
test('lease expires mid-project: exact partial days and sunk materials, no new installed effect',()=>{
 const g=fixture(),id=act(g,{kind:'open-workshop',name:'Oficina temporária',craft:'pottery',tenure:'lease'}).result.id;
 act(g,{kind:'fund-workshop',workshop:id,resource:'materials',amount:20});act(g,{kind:'rest',days:25});
 const before=g.save(),r=act(g,compose(id,10)).result,after=g.save();assert.equal(r.type,'creative-project-interrupted');assert.equal(r.worked,4);assert.deepEqual(r.paid,{materials:3,essence:0});assert.equal(r.success,false);assert.equal(r.roll,null);assert.equal(after.world.enterprise.workshops[id].stock.materials,17);assert.equal(after.world.enterprise.workshops[id].status,'paused');assert.equal('installedCreativeProject'in after.world.enterprise.workshops[id],false);ledger(before,after);assert.deepEqual(createCampaign({save:after}).save(),after);
});

test('underequipped craftsman faces real failure; exact inputs consumed, later output remains baseline',()=>{
 const g=fixture('creative',1),id=act(g,{kind:'open-workshop',name:'Oficina modesta',craft:'pottery',tenure:'own'}).result.id;
 act(g,{kind:'fund-workshop',workshop:id,resource:'materials',amount:40});
 const x={...compose(id,10),components:[{role:'frame',amount:12},{role:'guide',amount:6},{role:'balance',amount:6}]},p=g.controller('p'),pre=p.preview(x),before=g.save();
 assert.equal(pre.projectDesign.chance,8);const r=act(g,x).result;
 assert.equal(r.type,'creative-project-failed');assert.equal(r.worked,10);assert.ok(r.roll>r.chance);assert.deepEqual(r.paid,{materials:24,essence:0});const after=g.save();assert.equal(after.world.enterprise.workshops[id].stock.materials,16);assert.equal('installedCreativeProject'in after.world.enterprise.workshops[id],false);ledger(before,after);
 act(g,{kind:'produce-workshop',workshop:id,days:1});const final=g.save();assert.equal(final.world.enterprise.workshops[id].finished.pottery,2);assert.equal(final.world.enterprise.workshops[id].stock.materials,15);ledger(after,final);assert.deepEqual(createCampaign({save:final}).save(),final);
});

test('full civic/dynasty/livelihood + wide + creative envelope, actual project and receipt provenance',()=>{
 const g=createCampaign({world:fixtureWorld(),prologueYears:0,ruleset:'dynasty-livelihood-civic-v1',wideLedger:true,creative:true}),id=prepared(g),before=g.save(),x=compose(id),r=act(g,x),after=g.save();
 assert.ok(r.result.success);const record=after.journal.find(z=>z.requestId===r.request);assert.equal(record.actor,'p');assert.equal(record.slot,'p');assert.deepEqual(record.rulesetFeatures,{dynasty:1,livelihood:1,civic:1,wideLedger:1,creative:1});assert.equal(typeof after.world.metrics.consumed.materials,'string');ledger(before,after);assert.deepEqual(createCampaign({save:after}).save(),after);
 assert.deepEqual(g.controller('p').submit(x,r.revision,r.request).receipt,r.receipt);assert.equal(g.controller('q').submit(x,r.revision,r.request).ok,false);
});
test('optional actual standalone creative12 save continues exact prefix into canonical envelope13',{skip:!process.env.CULTIVACAO_CREATIVE12_REFERENCE},async()=>{
 const {createCampaign:old}=await import(process.env.CULTIVACAO_CREATIVE12_REFERENCE),a=old({world:fixtureWorld(),prologueYears:0,ruleset:'creative'}),id=prepared(a);act(a,compose(id));const before=a.save(),raw=JSON.stringify(before);assert.ok(before.journal.every(r=>r.actionSchema===12));
 const g=createCampaign({saveJSON:raw});assert.equal(g.saveJSON(),raw);act(g,{kind:'produce-workshop',workshop:id,days:1});const after=g.save();assert.deepEqual(after.journal.slice(0,before.revision),before.journal);assert.deepEqual(after.journal.at(-1).rulesetFeatures,{creative:1});assert.equal(createCampaign({saveJSON:g.saveJSON()}).saveJSON(),g.saveJSON());ledger(before,after);
});

function coordinatedRehash(st){const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');const {journal,initialHash,stateHash,...body}=st;st.stateHash=digest(body);let previous=initialHash;for(const r of journal){r.previousHash=previous;if(r===journal.at(-1))r.stateHash=st.stateHash;const {recordHash,...rest}=r;r.recordHash=digest(rest);previous=r.recordHash;}return st;}
test('actual paid worker interruption: only two produced days consume artifact; forged failed-day use and orphan source rejected',()=>{
 const g=createCampaign({world:fixtureWorld(),prologueYears:0,ruleset:'integrated',creative:true,wideLedger:true});let n=0;
 function go(x,slot='p'){const c=g.controller(slot),request='cold-creative-'+(++n),pre=c.preview(x);assert.ok(pre.ok,JSON.stringify(pre));assert.ok(c.submit(x,c.view().revision,request).ok);const b=g.controller(slot==='p'?'q':'p');while(c.view().pending){const days=c.view().pending.dueDay-b.view().day;assert.ok(b.submit({kind:'rest',days:Math.max(1,Math.min(days,90))},b.view().revision,'cold-creative-'+(++n)).ok);}return c.view().recentOutcomes.find(o=>o.requestId===request).result;}
 const wid=go({kind:'open-workshop',name:'Oficina fria',craft:'pottery',tenure:'own'}).id;go({kind:'fund-workshop',workshop:wid,resource:'materials',amount:5});
 const project=go({...compose(wid),name:'Compasso'});assert.ok(project.success);go({kind:'fund-workshop',workshop:wid,resource:'coin',amount:60});const hire=go({kind:'hire-worker',workshop:wid,worker:'p-father',days:5,wage:3});go({kind:'live',days:5});
 const st=g.save(),c=st.world.enterprise.contracts[hire.id],artifact=st.world.enterprise.creative.projects[project.project].artifact;assert.equal(c.worked,2);assert.equal(c.status,'interrupted');assert.deepEqual(artifact.uses.map(x=>x.day),[c.startDay+1,c.startDay+2]);assert.equal(c.lastDay,c.startDay+3);assert.equal(createCampaign({saveJSON:g.saveJSON()}).saveJSON(),g.saveJSON());
 const reject=mutate=>{const bad=structuredClone(st),a=bad.world.enterprise.creative.projects[project.project].artifact;mutate(bad,a);assert.throws(()=>createCampaign({save:coordinatedRehash(bad)}),/Invalid save|Invalid journal/);};
 reject((bad,a)=>{a.uses.push({...structuredClone(a.uses.at(-1)),day:c.lastDay});a.remainingUses--;bad.world.enterprise.creative.metrics.uses++;});
 reject((bad,a)=>{bad.world.enterprise.contracts[hire.id].startDay++;a.uses[0].day++;a.uses[1].day++;});
 reject((bad,a)=>{const id='forged-contract';bad.world.enterprise.contracts[id]={...structuredClone(c),id};a.uses[0].source.id=id;});
 reject((bad,a)=>a.uses.reverse());
});

test('actual routine child production source remains valid and finite; fabricated owner run rejected',()=>{
 const g=fixture(),id=prepared(g),project=act(g,compose(id)).result;assert.ok(project.success);const before=g.save();
 const done=act(g,{kind:'routine',step:{kind:'produce-workshop',workshop:id,days:2},repeat:2,stop:{hpBelow:0,foodBelow:0,waterBelow:0,coinBelow:0}}).result;
 assert.equal(done.completedSteps,2);const after=g.save(),artifact=after.world.enterprise.creative.projects[project.project].artifact;assert.equal(artifact.uses.length,4);assert.equal(new Set(artifact.uses.map(u=>u.source.id)).size,2);assert.ok(artifact.uses.every(u=>u.source.id.startsWith('#routine:')));ledger(before,after);assert.equal(createCampaign({saveJSON:g.saveJSON()}).saveJSON(),g.saveJSON());
 const bad=structuredClone(after),a=bad.world.enterprise.creative.projects[project.project].artifact,source=a.uses[0].source.id;bad.world.enterprise.runs[JSON.stringify('forged-owner-run')]=structuredClone(bad.world.enterprise.runs[JSON.stringify(source)]);a.uses[0].source.id='forged-owner-run';assert.throws(()=>createCampaign({save:coordinatedRehash(bad)}),/Invalid/);
});
