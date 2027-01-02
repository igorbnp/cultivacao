import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createWorld,advanceWorld,totals,populationTotal,killActor,validateWorld} from './integral-world.mjs';
import {initSociety,tickSociety,validateSociety} from './integral-society.mjs';
import {siteFor} from './integral-locality.mjs';
import {SOCIAL_CONTINUITY_KINDS,validSocialContinuityAction,initializeSocialContinuity,prepareSocialContinuity,completeSocialContinuity,projectSocialContinuity,validateSocialContinuity,tickSocialContinuity,settleContinuityEstate,observeSocialConversation} from './integral-social-continuity.mjs';
const fixture=()=>{
 const s=createWorld({seed:201});initSociety(s);
 // Deliberately constructed local consenting pair, not a gameplay trajectory.
 for(const id of ['p','q']){
  const a=s.actors[id],home=s.locality.sites[a.traits.homeSite];
  home.cohorts.child--;home.cohorts.adult++;a.traits.cohort='adult';a.bornAt=-365*20;
  a.site=s.actors.p.site;a.region=s.actors.p.region;a.traits.autoProvision=true;
  for(const k of ['food','water','coin']){const n=500;siteFor(s,a).stock[k]-=n;a.inventory[k]+=n;}
 }
 for(const [a,b]of [['p','q'],['q','p']]){s.society.contacts[a][b]={name:s.actors[b].name,region:s.actors[b].region,site:s.actors[b].site,seenAt:s.day};s.society.relations[a+':'+b]=20;}
 initializeSocialContinuity(s);
 return s;
};
const act=(s,id,x)=>{
 const raw=JSON.stringify(s);const p=prepareSocialContinuity(s,id,x);assert.equal(JSON.stringify(s),raw);assert.ok(p.ok,p.reason);
 const start=s.day;
 // Direct module tests advance only this isolated shared clock for fast setup.
 s.day++; const r=completeSocialContinuity(s,id,x,{startDay:start,duration:1});assert.ok(r.ok,r.reason);return r.result;
};
const pair=s=>{const o=act(s,'p',{kind:'propose-household',target:'q'});return act(s,'q',{kind:'respond-household',offer:o.offer,accept:true}).household;};
const day=(s,n)=>advanceWorld(s,n,{onDay:w=>{tickSocialContinuity(w);tickSociety(w,1);}});
function fund(s){for(const actor of ['p','q'])for(const resource of ['food','water'])act(s,actor,{kind:'household-contribute',resource,amount:100});}
function ledger(s,before){const now=totals(s),n=populationTotal(s);assert.equal(n-before.population,s.metrics.births-before.metrics.births-(s.metrics.deaths-before.metrics.deaths));for(const k of Object.keys(now))assert.equal(now[k]-before.resource[k],s.metrics.created[k]-before.metrics.created[k]-(s.metrics.consumed[k]-before.metrics.consumed[k])-(s.metrics.lost[k]-before.metrics.lost[k]),k);}
const snapshot=s=>({resource:totals(s),population:populationTotal(s),metrics:structuredClone(s.metrics)});
test('strict grammar, mutual explicit consent, no remote proposal, no duplicate household or pooling',()=>{
 const s=fixture(),b=snapshot(s),raw=JSON.stringify(s);assert.equal(prepareSocialContinuity(s,'p',{kind:'propose-household',target:'p-father'}).ok,false);assert.equal(prepareSocialContinuity(s,'p',{kind:'propose-household',target:'master-w7-p7'}).ok,false);assert.equal(JSON.stringify(s),raw);
 const p=act(s,'p',{kind:'propose-household',target:'q'});assert.equal(prepareSocialContinuity(s,'p',{kind:'respond-household',offer:p.offer,accept:true}).ok,false);act(s,'q',{kind:'respond-household',offer:p.offer,accept:false});assert.equal(Object.keys(s.society.continuity.households).length,0);
 const own=structuredClone(s.actors.p.inventory);const h=pair(s);assert.deepEqual(s.actors.p.inventory,own);assert.equal(s.society.continuity.households[h].stock.coin,0);assert.equal(prepareSocialContinuity(s,'p',{kind:'propose-household',target:'q'}).ok,false);
 assert.equal(validSocialContinuityAction({kind:'propose-household',target:'q',force:true}),false);ledger(s,b);assert.ok(validateSocialContinuity(s));
});
test('care and birth have physical custody, actual 270-day birth, no free care after consent withdrawn',()=>{
 const s=fixture(),h=pair(s);fund(s);for(const actor of ['p','q'])act(s,actor,{kind:'care-policy',enabled:true});
 const before=snapshot(s);const o=act(s,'p',{kind:'plan-descendant',target:'q',name:'Aster'});const g=act(s,'q',{kind:'respond-descendant',offer:o.offer,accept:true});const st=s.society.continuity;assert.equal(st.gestations[g.gestation].escrow.food,8);
 day(s,269);assert.equal(st.gestations[g.gestation].status,'pending'); assert.equal(Object.values(s.actors).filter(a=>a.traits.continuityBorn).length,0);
 day(s,1);const child=s.actors[st.gestations[g.gestation].child];assert.equal(child.bornAt,g.dueDay);assert.deepEqual(child.traits.parents,['p','q']);assert.equal(child.faction,null);assert.equal(st.gestations[g.gestation].status,'born');
 const stock=st.households[h].stock.food;day(s,1);assert.equal(st.households[h].stock.food,stock-1);assert.equal(child.hp,100);
 for(const actor of ['p','q'])act(s,actor,{kind:'care-policy',enabled:false});
 const hp=child.hp,food=st.households[h].stock.food;day(s,1);assert.equal(child.hp,hp-6);assert.equal(st.households[h].stock.food,food);
 const proposed=act(s,'p',{kind:'propose-guardian',child:child.id,target:'p-father'});s.day++;tickSocialContinuity(s);assert.equal(st.offers[proposed.offer].status,'accepted');assert.ok(child.traits.guardians.includes('p-father'));assert.deepEqual(child.traits.parents,['p','q']);const injured=child.hp;day(s,1);assert.equal(child.hp,injured+2);
 assert.ok(validateSocialContinuity(s));assert.ok(validateWorld(s));ledger(s,before);
});
test('cancellation returns exact original contributions; separation preserves lineage and only own property may be recovered',()=>{
 const s=fixture(),h=pair(s);act(s,'p',{kind:'household-contribute',resource:'food',amount:20});act(s,'q',{kind:'household-contribute',resource:'water',amount:20});
 const c=s.society.continuity,stock=structuredClone(c.households[h]);const o=act(s,'p',{kind:'plan-descendant',target:'q',name:'Aster'}),g=act(s,'q',{kind:'respond-descendant',offer:o.offer,accept:true});act(s,'q',{kind:'cancel-descendant',gestation:g.gestation});assert.deepEqual(c.households[h],stock);
 act(s,'q',{kind:'leave-household'});assert.equal(prepareSocialContinuity(s,'q',{kind:'recover-household-share',household:h,resource:'food',amount:1}).ok,false);act(s,'p',{kind:'recover-household-share',household:h,resource:'food',amount:5});assert.equal(c.households[h].stock.food,15);assert.ok(validateSocialContinuity(s));
});
test('private report is not world fact; sharing requires actual knowledge and presence, witnesses are scoped',()=>{
 const s=fixture(),a=s.actors.p,b=s.actors.q;observeSocialConversation(s,a,b,'Conheço um caminho');const v=projectSocialContinuity(s,'p'),m=v.memory.find(m=>m.form==='fact');
 assert.equal(m.verification,'witnessed');assert.equal(projectSocialContinuity(s,'p-father').memory.length,0);
 const fake={kind:'share-memory',target:'q',memory:'invented'};assert.equal(prepareSocialContinuity(s,'p',fake).ok,false);
 const result=act(s,'p',{kind:'tell-rumor',target:'q',text:'Ouvi que há uma erva na serra.'});assert.ok(!s.actors.q.inventory.essence);const r=projectSocialContinuity(s,'q').memory.find(x=>x.id===result.memory);assert.equal(r.verification,'attributed-unverified');assert.equal(projectSocialContinuity(s,'p-father').memory.length,0);
 act(s,'p',{kind:'share-memory',target:'q',memory:m.id});assert.equal(projectSocialContinuity(s,'q').memory.at(-1).form,'report');v.memory[0].claim.kind='forged';assert.ok(validateSocialContinuity(s));const forged=structuredClone(s);forged.society.continuity.memory[m.id].form='report';assert.equal(validateSocialContinuity(forged),false);const hidden=structuredClone(s);hidden.society.continuity.memory[m.id].witnesses.push('p-father');assert.equal(validateSocialContinuity(hidden),false);
});
test('death does not auto-grant inventory or office: named heir must claim locally, conservation and duplication rejected',()=>{
 const s=fixture(),b=snapshot(s);act(s,'p',{kind:'write-will',heir:'q'});const old=structuredClone(s.actors.p.inventory);assert.ok(killActor(s,'p','test death'));
 const e=s.society.estates.p={actor:'p',region:s.actors.p.region,site:s.actors.p.site,settled:false};assert.equal(settleContinuityEstate(s,s.actors.p,e),true);
 assert.equal(prepareSocialContinuity(s,'p-father',{kind:'claim-estate',estate:'p'}).ok,false);assert.deepEqual(s.actors.p.inventory,old);assert.equal(projectSocialContinuity(s,'p-father').estates.length,0);
 const q=s.actors.q,site=q.site,region=q.region;q.site=s.actors['q-father'].site;q.region=s.actors['q-father'].region;assert.equal(prepareSocialContinuity(s,'q',{kind:'claim-estate',estate:'p'}).ok,false);q.site=site;q.region=region;
 const coins=q.inventory.coin;act(s,'q',{kind:'claim-estate',estate:'p'});assert.equal(q.inventory.coin,coins+old.coin);assert.equal(prepareSocialContinuity(s,'q',{kind:'claim-estate',estate:'p'}).ok,false);assert.ok(validateSocialContinuity(s));ledger(s,b);
});
test('a pre-activation V6 world and actual save digest remain byte-identical when inspected',{skip:!process.env.CULTIVACAO_V6_FIXTURE},()=>{
 const original=fs.readFileSync(process.env.CULTIVACAO_V6_FIXTURE,'utf8'),s=JSON.parse(original),before=JSON.stringify(s.world);assert.equal(projectSocialContinuity(s.world,'p'),null);assert.equal(validateSocialContinuity(s.world),true);assert.equal(JSON.stringify(s.world),before);
});

test('NPC relief is explicitly funded, controls adult players and preserves emergency reserves/caps',async()=>{
 const {integratedRelief}=await import('./integral-social-continuity.mjs');
 const s=fixture(),a=s.actors.p,n=s.actors['p-mother'],site=siteFor(s,n),b=snapshot(s);
 assert.equal(integratedRelief(s,a,'food'),false);
 for(const x of ['food','water','coin']){site.stock[x]+=n.inventory[x];n.inventory[x]=0;}
 const initial=site.stock.food;let count=0;
 while(integratedRelief(s,n,'food')){n.inventory.food--;s.metrics.consumed.food++;count++;assert.ok(count<=10);}
 assert.ok(count>=1);assert.equal(site.stock.food,initial-count);assert.equal(n.traits.lastRelief.food.kind,'bounded-local-relief');
 const keep=site.stock.water;site.stock.water=site.population*7;assert.equal(integratedRelief(s,n,'water'),false);site.stock.water=keep;
 assert.equal(s.society.continuity.reliefMetrics.communal,count);assert.ok(validateSocialContinuity(s));ledger(s,b);
 const t=Object.values(s.society.institutions).find(x=>x.kind==='sect'),m=s.actors[t.leader];siteFor(s,m).stock.food+=m.inventory.food;m.inventory.food=0;
 const old=t.treasury.food;assert.ok(integratedRelief(s,m,'food'));assert.equal(t.treasury.food,old-1);assert.equal(m.inventory.food,1);assert.equal(m.traits.lastRelief.food.kind,'institutional-allotment');ledger(s,b);
});
test('NPC proposal rejection is contextual and exposes only attributed reason; repeated conversation cannot farm unlimited trust',()=>{
 const s=fixture(),p=s.actors.p,n=s.actors['p-father'];
 // A different local person, existing governor, is not blood kin. Move fixture
 // to actual governor's hub and use two-way contact.
 const other=Object.values(s.actors).find(a=>a.traits.profession==='governor'&&a.region===p.region);
 p.site=other.site;const c=s.society.contacts;c.p[other.id]={site:other.site};c[other.id]??={};c[other.id].p={site:p.site};
 for(let d=0;d<8;d++){s.day+=7;observeSocialConversation(s,p,other,'Conversa '+d);}
 assert.equal(s.society.relations[other.id+':p'],3);const o=act(s,'p',{kind:'propose-household',target:other.id});s.day++;tickSocialContinuity(s);
 const outcome=projectSocialContinuity(s,'p').offers.find(x=>x.id===o.offer);assert.equal(outcome.status,'declined');assert.match(outcome.reason,/confiança/);assert.equal(projectSocialContinuity(s,n.id).offers.length,0);
});
test('actual V6 rev242 continuation: integrated witnessed meeting, unverified rumor, contextual refusal and unchanged prefix',{skip:!process.env.CULTIVACAO_V6_FIXTURE},async()=>{
 const {createCampaign}=await import('./integral-engine.mjs');
 const old=JSON.parse(fs.readFileSync(process.env.CULTIVACAO_V6_FIXTURE,'utf8'));
 const g=createCampaign({save:old,ruleset:'integrated'});assert.deepEqual(g.save(),old);
 const target='resident-w0-p0-r0-d4-v0-artisan';let seq=0;
 const submit=(a,x)=>{const c=g.controller(a);assert.ok(c.preview(x).ok);const r=c.submit(x,g.summary().revision,'social-actual-test-'+(++seq));assert.ok(r.ok,r.reason);};
 submit('p',{kind:'talk',target,topic:'Como organizar reserva conjunta de subsistência?'});submit('q',{kind:'talk',target:'master-w7-p7',topic:'Quais são as responsabilidades diárias?'});
 assert.equal(g.controller('p').view().socialContinuity.memory[0].verification,'witnessed');
 submit('p',{kind:'tell-rumor',target,text:'Ouvi que um viajante procurava água nas montanhas.'});submit('q',{kind:'provision',enabled:true});
 assert.equal(g.controller('p').view().socialContinuity.memory.at(-1).verification,'attributed-unverified');
 submit('p',{kind:'propose-household',target});submit('q',{kind:'rest',days:1});submit('p',{kind:'care-policy',enabled:true});submit('q',{kind:'rest',days:1});
 const s=g.save();assert.equal(s.revision,250);assert.deepEqual(s.journal.slice(0,242),old.journal);assert.equal(g.controller('p').view().socialContinuity.offers[0].status,'declined');assert.strictEqual(g.controller('q').view().socialContinuity.offers.length,0);
 assert.deepEqual(createCampaign({save:s,ruleset:'integrated'}).save(),s);assert.ok(g.summary().actors.every(x=>x.alive));
});

test('remote parent sees no newborn, outcome or fabricated witness until physically returning (actual scheduler)',async()=>{
 const {createCampaign}=await import('./integral-engine.mjs');
 const w=fixture(),p=w.actors.p,q=w.actors.q;for(const a of [p,q])for(const k of ['food','water']){siteFor(w,a).stock[k]-=500;a.inventory[k]+=500;}
 const g=createCampaign({world:w,prologueYears:0,ruleset:'integrated'});let n=0;const v=aid=>g.controller(aid).view();
 function submit(a,x){const c=g.controller(a);assert.ok(c.preview(x).ok,JSON.stringify({a,x,p:c.preview(x)}));const r=c.submit(x,g.summary().revision,'privacy-'+(++n));assert.ok(r.ok,r.reason);return r;}
 function action(a,x){submit(a,x);if(v(a).pending){const b=a==='p'?'q':'p';submit(b,{kind:'live',days:v(a).pending.dueDay-g.summary().day});}const ret=v(a).recentOutcomes.at(-1);assert.ok(ret.ok,ret.reason);return ret.result;}
 const offer=action('p',{kind:'propose-household',target:'q'}).offer;action('q',{kind:'respond-household',offer,accept:true});
 action('p',{kind:'household-contribute',resource:'food',amount:20});action('p',{kind:'household-contribute',resource:'water',amount:20});action('p',{kind:'care-policy',enabled:true});
 const childOffer=action('p',{kind:'plan-descendant',target:'q',name:'Criança de teste'}).offer;const gest=action('q',{kind:'respond-descendant',offer:childOffer,accept:true}),due=gest.dueDay,home=p.site;
 const dst=v('q').world.routes.find(r=>r.kind==='local-road').to;action('q',{kind:'travel',to:dst});assert.equal(v('q').world.actor.site,dst);assert.notEqual(dst,home);
 action('p',{kind:'live',days:due-g.summary().day});
 const raw=g.save().world,actual=raw.society.continuity.gestations[gest.gestation],child=actual.child;assert.equal(actual.status,'born');assert.ok(child&&raw.actors[child]);assert.ok(v('p').socialContinuity.memory.some(m=>m.claim.kind==='birth'));
 const remote=v('q');assert.equal(remote.socialContinuity.gestations[0].status,'awaiting-news');assert.equal(remote.socialContinuity.gestations[0].child,undefined);assert.equal(remote.socialContinuity.memory.some(m=>m.claim.kind==='birth'),false);assert.equal(JSON.stringify(remote).includes(child),false,'no hidden child identifier anywhere in projection');
 action('q',{kind:'travel',to:home});const returned=v('q');assert.equal(returned.socialContinuity.gestations[0].status,'born');assert.equal(returned.socialContinuity.gestations[0].child,child);assert.ok(returned.world.actor.traits.family.includes(child));assert.ok(returned.society.household.members.some(m=>m.id===child));assert.ok(returned.socialContinuity.memory.some(m=>m.claim.kind==='descendant-outcome-witnessed'));assert.equal(returned.socialContinuity.memory.some(m=>m.claim.kind==='birth'),false,'local news is not fake birth attendance');
});
test('a will may refer to known absent identity without revealing whether that person is currently alive',()=>{
 const s=fixture(),q=s.actors.q;q.site=s.actors['q-father'].site;q.region=s.actors['q-father'].region;
 const x={kind:'write-will',heir:'q'},pre=prepareSocialContinuity(s,'p',x);assert.ok(pre.ok);killActor(s,'q','fixture death');assert.deepEqual(prepareSocialContinuity(s,'p',x),pre);assert.equal(prepareSocialContinuity(s,'p',{kind:'write-will',heir:'master-w7-p7'}).ok,false);
});
