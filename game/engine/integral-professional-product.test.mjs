import test from 'node:test';import assert from 'node:assert/strict';import {createWorld} from './integral-world.mjs';import {siteFor} from './integral-locality.mjs';import {initSociety} from './integral-society.mjs';import {initEnterprise} from './integral-enterprise.mjs';
import {recordProfessionalPractice,projectProfessional,validateProfessional} from './integral-professional.mjs';
import {advanceWorld,totals,RESOURCES} from './integral-world.mjs';
import {prepareSociety,completeSociety,daySociety,preflightDaySociety,tickSociety,validateSociety} from './integral-society.mjs';
import {prepareEnterprise,completeEnterprise,dayEnterprise,preflightDayEnterprise,tickEnterprise} from './integral-enterprise.mjs';
// Qualified synthetic origin, not part of the historical player campaign.
const raw=()=>{const s=createWorld({seed:20270103});initSociety(s);initEnterprise(s);const a=s.actors.p,l=siteFor(s,a);a.bornAt=-16*365;a.skills.craft=2;a.cultivation={craft:{days:0,insight:1}};for(const [k,n] of Object.entries({coin:180,food:40,water:40,materials:3})){l.stock[k]-=n;a.inventory[k]+=n;}return s;};
const ledger=s=>Object.fromEntries(RESOURCES.map(k=>[k,totals(s)[k]+s.metrics.consumed[k]+s.metrics.lost[k]-s.metrics.created[k]]));
let n=0;
function run(s,x,enterprise=false){
 const p=(enterprise?prepareEnterprise:prepareSociety)(s,'p',x);assert.ok(p.ok,p.reason);const t={actor:'p',action:x,prepared:p,startDay:s.day,dueDay:s.day+p.duration,duration:p.duration,requestId:'professional-proof-'+(++n)};
 advanceWorld(s,p.duration,{beforeDay:(w,d)=>{const q=(enterprise?preflightDayEnterprise:preflightDaySociety)(w,t,d);assert.ok(q.ok,q.reason);const r=(enterprise?dayEnterprise:daySociety)(w,t,d);assert.ok(!r?.blocked);return true},onDay:w=>{tickSociety(w,1);tickEnterprise(w);}});
 const r=(enterprise?completeEnterprise:completeSociety)(s,'p',x,{...p,startDay:t.startDay,duration:t.duration,requestId:t.requestId});assert.ok(r.ok,r.reason);return r.result;
}
test('qualified synthetic origin craft2/insight1: 35 real paid labor days + 7 actual workshop days qualify without retrocredit',()=>{
 const s=raw(),a=s.actors.p,prior=ledger(s);assert.equal(a.skills.craft,2);assert.equal(a.cultivation.craft.insight,1);assert.equal(a.professionalPractice,undefined);assert.equal(projectProfessional(s,'p').progress.craft.days,0);assert.ok(validateProfessional(s));
 const labor=run(s,{kind:'work',profession:'artisan',days:35});assert.equal(labor.days,35);assert.ok(labor.production.amount>0);assert.equal(projectProfessional(s,'p').progress.craft.days,35);assert.equal(a.skills.craft,2);
 run(s,{kind:'basket',food:40,water:40,materials:13});advanceWorld(s,10,{onDay:w=>{tickSociety(w,1);tickEnterprise(w);a.energy=Math.min(a.maxEnergy,a.energy+2)}});
 const opened=run(s,{kind:'open-workshop',name:'Oficina do Aprendiz',craft:'pottery',tenure:'lease'},true);
 run(s,{kind:'fund-workshop',workshop:opened.id,resource:'materials',amount:7},true);
 const p=run(s,{kind:'produce-workshop',workshop:opened.id,days:7},true);assert.equal(p.worked,7);assert.equal(a.skills.craft,3);assert.equal(a.cultivation.craft.insight,2);assert.equal(projectProfessional(s,'p').progress.craft.milestones,1);assert.equal(projectProfessional(s,'p').progress.craft.lifetimeDays,42);assert.equal(projectProfessional(s,'p').progress.craft.days,0);assert.equal(a.rank,0);assert.ok(validateProfessional(s));assert.ok(validateSociety(s));assert.deepEqual(ledger(s),prior);
});
test('no fabricated output, repeat-day, single class, arbitrary workshop name, old practice or renamed source',()=>{
 const s=raw(),a=s.actors.p;const base=s.day;
 const r=(day,source='craft:hub',output=1,kind='labor')=>recordProfessionalPractice(s,'p',{skill:'craft',kind,source,output,day});
 const before=JSON.stringify(s);assert.equal(r(base,'craft:hub',0).recorded,false);assert.equal(r(base,'fake-name',1,'workshop').recorded,false);assert.equal(JSON.stringify(s),before);
 for(let i=0;i<42;i++){s.day=base+i;assert.equal(r(s.day).recorded,true);assert.equal(r(s.day).recorded,false);}
 assert.equal(a.skills.craft,2);assert.equal(projectProfessional(s,'p').progress.craft.qualifyingClasses,1);
 for(let i=42;i<49;i++){s.day=base+i;r(s.day,'pottery',1,'workshop');}
 assert.equal(a.skills.craft,3);assert.equal(a.cultivation.craft.insight,2);assert.equal(validateProfessional(s),true);
 assert.equal(recordProfessionalPractice(s,'p',{skill:'craft',kind:'workshop',source:'pottery',output:1,day:base,days:1}).recorded,false);
 const projection=projectProfessional(s,'p');projection.progress.craft.classes.fake=1;assert.deepEqual(projectProfessional(s,'p').progress.craft.classes,{});
});
