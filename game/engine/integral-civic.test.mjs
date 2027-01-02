import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,totals,populationTotal} from './integral-world.mjs';
import {initSociety} from './integral-society.mjs';
import {ensureActorSite,siteRoutes} from './integral-locality.mjs';
import {createCampaign} from './integral-engine.mjs';
import {validateCivic} from './integral-civic.mjs';
const offer=(site,term=90)=>({kind:'civic-petition',site,term});
function fixture(trust=25,controlled=false){
 const s=createWorld({seed:72});initSociety(s);const p=s.actors.p,q=s.actors.q,b=s.society.institutions['government-w0-p0'],t=s.society.institutions['sect-w0-p0'];
 p.bornAt=-20*365;p.rank=2;p.region=b.region;ensureActorSite(s,p,b.site);t.leader='p';t.members.push('p');p.faction=t.id;t.site=b.site;t.region=b.region;
 if(controlled){q.region=b.region;ensureActorSite(s,q,b.site);b.leader='q';b.members.push('q');}
 const leader=b.leader;s.society.contacts.p??={};s.society.contacts[leader]??={};s.society.contacts.p[leader]={name:s.actors[leader].name,region:b.region,site:b.site,seenAt:0};s.society.contacts[leader].p={name:p.name,region:b.region,site:b.site,seenAt:0};s.society.relations[leader+':p']=trust;
 for(const a of [p,q]){const site=s.locality.sites[a.site];for(const r of ['food','water','materials']){site.stock[r]-=100;a.inventory[r]+=100;}}
 const target=siteRoutes(s,b.site).find(x=>x.kind==='local'&&x.toRegion===b.region)??siteRoutes(s,b.site).find(x=>x.toRegion===b.region);
 assert.ok(target);
 return {s,capital:b.site,target:target.toSite,leader};
}
function play(f){
 const g=createCampaign({world:f.s,prologueYears:0,ruleset:'integrated-civic-v1'}),initial=g.save();let seq=0;
 const submit=(k,x)=>{const c=g.controller(k),pre=c.preview(x);assert.ok(pre.ok,JSON.stringify({x,pre}));const r=c.submit(x,c.view().revision,'civic-test-'+(++seq));assert.ok(r.ok,JSON.stringify({x,r}));return r;};
 function advance(x){submit('p',x);while(g.controller('p').view().pending){const q=g.controller('q');if(q.view().needsDecision)submit('q',{kind:'rest',days:Math.min(90,Math.max(1,g.controller('p').view().pending.dueDay-q.view().day))});else throw Error('scheduler stalled');}return g.controller('p').view().recentOutcomes.at(-1);}
 function reject(x){const c=g.controller('p'),before=g.saveJSON();assert.equal(c.preview(x).ok,false);assert.equal(c.submit(x,c.view().revision,'reject-'+(++seq)).ok,false);assert.equal(g.saveJSON(),before);}
 function balances(){const end=g.save(),A=totals(initial.world),B=totals(end.world);for(const k of Object.keys(A))assert.equal(B[k]-A[k],end.world.metrics.created[k]-initial.world.metrics.created[k]-end.world.metrics.consumed[k]+initial.world.metrics.consumed[k]-end.world.metrics.lost[k]+initial.world.metrics.lost[k],k);
 assert.equal(populationTotal(end.world)-populationTotal(initial.world),end.world.metrics.births-initial.world.metrics.births-end.world.metrics.deaths+initial.world.metrics.deaths);
 assert.deepEqual(createCampaign({save:end,ruleset:'integrated-civic-v1'}).save(),end);
 const replay=createCampaign({world:f.s,prologueYears:0,ruleset:'integrated-civic-v1'});for(const row of end.journal)assert.ok(replay.controller(row.actor).submit(row.action,row.expectedRevision,row.requestId).ok);assert.deepEqual(replay.save(),end);return end;}
 return {g,submit,advance,reject,balances};
}
const supply={kind:'civic-service',resource:'materials',amount:5};
test('two sites independently petition through physical service and council; grant travels and is delivered; preserved jurisdiction and replay',()=>{const f=fixture(),{g,advance,reject,balances}=play(f);
 reject(offer(f.target));advance(supply);reject(offer(f.capital));advance(supply);const a=advance(offer(f.capital)).result.petition;advance({kind:'rest',days:1});assert.equal(g.controller('p').view().civic.petitions[0].status,'active');
 advance({kind:'travel',to:f.target});reject(offer(f.target));advance(supply);advance(supply);reject(offer(f.target));reject({kind:'civic-commission',petition:a,resource:'materials',amount:1});
 advance({kind:'travel',to:f.capital});const b=advance(offer(f.target)).result.petition;advance({kind:'rest',days:1});assert.equal(g.controller('p').view().civic.petitions.filter(p=>p.status==='active').length,2);
 assert.equal(g.controller('q').view().civic.petitions.length,0);advance({kind:'civic-grant',petition:b,resource:'materials',amount:5});reject({kind:'civic-grant',petition:b,resource:'materials',amount:1});
 advance({kind:'travel',to:f.target});advance({kind:'civic-commission',petition:b,resource:'materials',amount:5});const end=balances();assert.equal(end.world.locality.sites[f.target].sectController,undefined);assert.equal(end.world.civic.services.filter(r=>r.commission===b).length,1);assert.equal(end.world.civic.petitions[b].grant.amount,5);assert.ok(validateCivic(end.world));assert.equal(end.journal[0].actionSchema,13);
});
test('council refuses weak trust despite actual service; no free mandate or grant',()=>{const f=fixture(0),{g,advance,reject}=play(f);advance(supply);advance(supply);const p=advance(offer(f.capital)).result.petition;advance({kind:'rest',days:1});assert.equal(g.controller('p').view().civic.petitions[0].status,'declined');reject({kind:'civic-grant',petition:p,resource:'materials',amount:5});});
test('controlled council makes explicit consent/revocation; expired rights require fresh service',()=>{const f=fixture(25,true),{g,advance,submit,reject}=play(f);advance(supply);advance(supply);const a=advance(offer(f.capital,30)).result.petition;
 assert.equal(g.controller('p').view().civic.petitions[0].status,'offered');reject({kind:'civic-answer',petition:a,answer:'accept'});
 submit('q',{kind:'civic-answer',petition:a,answer:'accept'});advance({kind:'rest',days:1});assert.equal(g.controller('p').view().civic.petitions[0].status,'active');
 submit('q',{kind:'civic-revoke',petition:a});advance({kind:'rest',days:1});assert.equal(g.controller('p').view().civic.petitions[0].status,'revoked');reject(offer(f.capital));reject({kind:'civic-commission',petition:a,resource:'materials',amount:1});
});

test('expiry closes mandate; actual undelivered council allocation prevents renewal, fulfilled service permits renewal',()=>{for(const deliver of [true,false]){
 const f=fixture(),{g,advance,reject}=play(f);advance({kind:'rest',days:1});assert.equal(g.save().journal[0].actionSchema,13);advance(supply);advance(supply);const id=advance(offer(f.capital,30)).result.petition;advance({kind:'rest',days:1});advance({kind:'civic-grant',petition:id,resource:'materials',amount:5});
 if(deliver)advance({kind:'civic-commission',petition:id,resource:'materials',amount:5});advance({kind:'rest',days:30});const old=g.controller('p').view().civic.petitions[0];assert.equal(old.status,'expired');assert.equal(old.unfulfilledGrant,deliver?0:5);reject({kind:'civic-commission',petition:id,resource:'materials',amount:1});reject(offer(f.capital));advance(supply);advance(supply);
 if(!deliver)reject(offer(f.capital));else{advance(offer(f.capital));advance({kind:'rest',days:1});assert.equal(g.controller('p').view().civic.petitions.at(-1).status,'active');}
 const end=g.save();assert.equal(end.journal[0].actionSchema,13);assert.ok(end.journal.slice(2).every(r=>r.actionSchema===13));assert.ok(validateCivic(end.world));
 }});
