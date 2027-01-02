import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,totals,populationTotal} from './engine/integral-world.mjs';
import {createCampaign} from './engine/integral-engine.mjs';
import {initLocality,siteFor} from './engine/integral-locality.mjs';
import {initSociety} from './engine/integral-society.mjs';
import {chooseRivalAction,reconstructRivalMemory,rankRivalCandidates} from './rival-planner.mjs';

function fixture({hostile=false,strong=false}={}){
 const w=createWorld({seed:42});initLocality(w);initSociety(w);
 const a=w.actors.q,b=w.actors.p;
 // Explicitly authored mature encounter fixture, not an organic journey.
 b.region=a.region;b.site=a.site;a.bornAt=b.bornAt=-20*365;
 a.rank=strong?2:0;a.skills.combat=strong?3:1;b.rank=1;
 w.society.relations['q:p']=hostile?-10:0;
 for(const actor of [a,b]){const l=siteFor(w,actor);for(const k of ['food','water']){l.stock[k]-=5;actor.inventory[k]+=5;}}
 return createCampaign({world:w,ruleset:'integrated',prologueYears:0});
}
function action(g,slot,x,req){const c=g.controller(slot),v=c.view(),pre=c.preview(x);assert.ok(pre.ok,JSON.stringify(pre));const r=c.submit(x,v.revision,req);assert.ok(r.ok,JSON.stringify(r));return r;}
const choose=async g=>{const c=g.controller('q'),v=c.view(),m=reconstructRivalMemory(v,g.actorHistory('q'));return chooseRivalAction(v,{memory:m,preview:x=>c.preview(x)});};
for(const [label,hostile,strong,expected] of [['neutral',false,true,'withdraw'],['weak enemy',true,false,'withdraw'],['strong enemy',true,true,'engage']]){
 test('actual local challenge: '+label+' rival independently chooses '+expected,async()=>{
  const g=fixture({hostile,strong}),start=g.save().world;
  assert.ok(!rankRivalCandidates(g.controller('q').view()).candidates.some(c=>c.action.kind==='offer-rivalry'));
  action(g,'p',{kind:'offer-rivalry',target:'q',discipline:'body'},'offer');
  action(g,'q',{kind:'live',days:1},'initial-ordinary-life');
  const d=await choose(g);assert.equal(d.action.kind,'respond-rivalry',JSON.stringify(d.action));assert.equal(d.action.stance,expected);
  action(g,'q',d.action,'answer');action(g,'p',{kind:'live',days:1},'advance');
  const r=g.actorHistory('q').outcomes.find(o=>o.requestId==='answer');
  assert.ok(r?.ok,JSON.stringify(r));assert.equal(r.result.type,expected==='engage'?'rivalry-resolved':'rivalry-withdrawn');
  const s=g.save();assert.equal(JSON.stringify(createCampaign({save:s}).save()),JSON.stringify(s));
  const old=totals(start),next=totals(s.world);for(const k of Object.keys(old))assert.equal(next[k]-old[k],s.world.metrics.created[k]-start.metrics.created[k]-(s.world.metrics.consumed[k]-start.metrics.consumed[k])-(s.world.metrics.lost[k]-start.metrics.lost[k]));
  assert.equal(populationTotal(s.world)-populationTotal(start),s.world.metrics.births-start.metrics.births-(s.world.metrics.deaths-start.metrics.deaths));
 });
}
test('actual voluntary recognition contest resolves without invented prize or ownership',async()=>{
 const g=fixture({strong:true});action(g,'p',{kind:'offer-contest',target:'q',discipline:'body',stake:'recognition'},'recognition');
 action(g,'q',{kind:'live',days:1},'ordinary-life');
 const v=g.controller('q').view(),m=reconstructRivalMemory(v,g.actorHistory('q')),c=rankRivalCandidates(v,{memory:m}).candidates.find(x=>x.action.kind==='accept-contest');assert.ok(c,'recognition goal independently admissible');
 assert.ok(g.controller('q').preview(c.action).ok);action(g,'q',c.action,'accepted');action(g,'p',{kind:'live',days:1},'advance');
 const r=g.actorHistory('q').outcomes.find(o=>o.requestId==='accepted');assert.ok(r.ok);assert.equal(r.result.type,'contest-resolved');assert.equal(r.result.scope,'consensual abstract contest; no ownership, death or automatic authority');
 assert.ok(g.summary().actors.every(a=>a.alive));
});
