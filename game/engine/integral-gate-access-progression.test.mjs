import test from 'node:test';import {Session,parseIntent} from '../session.mjs';import {outcome} from '../presentation.mjs';import assert from 'node:assert/strict';
import {adoptWideLedger,resourceLedgerDelta,populationLedgerDelta} from './integral-wide-ledger.mjs';
import {createCampaign} from './integral-engine.mjs';import {createWorld,totals,populationTotal} from './integral-world.mjs';import {ensureActorSite,hubSiteId,siteFor} from './integral-locality.mjs';import {initSociety} from './integral-society.mjs';
/** Explicit career/expedition boundary: powerful adults and physical local custody
 * are premises. No relationship, permit, survey, resonance, activation or route
 * outcome supplied. The natural governor remains at the actual capital. */
function boundary(genre,seed=23){const s=createWorld({seed,genre}),r=s.routes['gate-0-1'];initSociety(s);const p=s.actors.p,q=s.actors.q;
 for(const a of [p,q]){const home=s.locality.sites[a.traits.homeSite];home.cohorts.child--;home.cohorts.adult++;a.traits.cohort='adult';a.bornAt=-25*365;a.traits.profession='artisan';a.rank=3;a.skills.cultivation=3;a.skills.craft=3;}
 p.region=r.to;ensureActorSite(s,p,hubSiteId(r.to));q.region=r.from;ensureActorSite(s,q,hubSiteId(r.from));
 for(const a of [p,q]){const site=siteFor(s,a);for(const [k,n]of Object.entries({food:6000,water:6000,coin:300,essence:100,materials:100})){assert.ok(site.stock[k]>=n);site.stock[k]-=n;a.inventory[k]+=n;}}
 const governor=s.society.institutions['government-'+s.regions[r.to].polity].leader;assert.equal(s.actors[governor].site,p.site);assert.equal(s.society.relations[governor+':p']??0,0);
 return {s,r,governor};
}
function runner(g){let n=0;const act=(slot,x)=>{const c=g.controller(slot),p=c.preview(x);assert.ok(p.ok,JSON.stringify({slot,x,p}));const id='gate-access-'+(++n),r=c.submit(x,c.view().revision,id);assert.ok(r.ok,JSON.stringify(r));const other=g.controller(slot==='p'?'q':'p');while(c.view().pending){const now=c.view(),days=now.pending.dueDay-now.day,rr=other.submit({kind:'live',days},other.view().revision,'gate-access-'+(++n));assert.ok(rr.ok,JSON.stringify(rr));}const o=c.view().recentOutcomes.find(x=>x.requestId===id);assert.ok(o?.ok,JSON.stringify(o));return o.result;};return act;}
function ledger(before,after){const a=totals(before),b=totals(after);for(const k of Object.keys(a))assert.equal(BigInt(b[k])-BigInt(a[k]),resourceLedgerDelta(before.metrics,after.metrics,k),k);assert.equal(BigInt(populationTotal(after))-BigInt(populationTotal(before)),populationLedgerDelta(before.metrics,after.metrics));}
for(const genre of ['xianxia','xuanhuan'])for(const wideLedger of [false,true])test(genre+(wideLedger?' wide':' legacy-number')+' legitimate permit from zero trust: real witnessed competence, paid awakening and physical crossing',async()=>{
 const {s,r,governor}=boundary(genre);if(wideLedger){adoptWideLedger(s,0);s.metrics.consumed.essence='900719925474099312345678';}const g=createCampaign({world:s,genre,prologueYears:0,ruleset:'integrated',wideLedger}),base=g.save(),act=runner(g),p=g.controller('p'),q=g.controller('q'),origin=hubSiteId(r.to),target=hubSiteId(r.from),permit={kind:'gate-permit',gate:r.id},travel={kind:'travel',to:target};
 assert.equal(p.preview(permit).ok,false);assert.equal(p.preview(travel).ok,false);
 assert.equal(parseIntent('Quero solicitar licença para o portal gate-0-1',p.view()).mode,'clarify');
 assert.equal(parseIntent('Quero mapear o portal gate-6-7',p.view()).mode,'clarify');
 assert.deepEqual(parseIntent('Quero mapear o portal gate-0-1',p.view()),{mode:'action',action:{kind:'survey-gate',gate:r.id}});assert.equal(q.preview({kind:'open-gate',gate:r.id}).ok,false);assert.deepEqual(g.save(),base);
 const surveyed=act('p',parseIntent('Quero mapear o portal gate-0-1',p.view()).action);assert.equal(surveyed.type,'gate-surveyed');assert.match(outcome({kind:'survey-gate',startDay:0,endDay:3,ok:true,result:surveyed}),/Não concedeu licença/);assert.deepEqual(parseIntent('Quero solicitar licença para o portal gate-0-1',p.view()),{mode:'action',action:permit});assert.equal(p.preview(permit).ok,false);
 act('p',{kind:'talk',target:governor,topic:'Solicito avaliação pública da minha competência para estudar a passagem.'});assert.equal(p.preview(permit).ok,false);
 const first=act('p',{kind:'demonstrate-skill',mentor:governor,skill:'negotiation',days:14}),second=act('p',{kind:'demonstrate-skill',mentor:governor,skill:'negotiation',days:7});
 assert.equal(first.days,14);assert.equal(second.days,7);assert.ok(second.trust>=20);assert.ok(p.preview(permit).ok);
 const granted=act('p',permit);assert.equal(granted.type,'gate-permit');assert.ok(granted.expiry>p.view().day);
 assert.equal(q.preview({kind:'open-gate',gate:r.id}).ok,false);
 const awaken=act('p',parseIntent('Quero despertar o portal gate-0-1',p.view()).action);assert.equal(awaken.type,'gate-opened');assert.match(outcome({kind:'open-gate',startDay:0,endDay:60,ok:true,result:awaken}),/janela pode estar fechada/);assert.equal(p.preview({kind:'open-gate',gate:r.id}).ok,false);
 let gate=p.view().logistics.gates[0];if(genre==='xuanhuan'){assert.equal(gate.qualified,false);assert.equal(p.preview(travel).ok,false);act('p',{kind:'scan-vein'});gate=p.view().logistics.gates[0];assert.equal(gate.qualified,true);}else assert.equal(gate.qualified,true);
 if(!gate.open){assert.equal(p.preview(travel).ok,false);act('p',{kind:'live',days:gate.calendar.nextOpenDay-p.view().day});}
 gate=p.view().logistics.gates[0];assert.equal(gate.open,true);const day=p.view().day,inventory=p.view().world.actor.inventory,fee=gate.fee,prep=p.preview(travel);assert.ok(prep.ok);assert.equal(prep.duration,r.days);
 const session=new Session({view:slot=>g.controller(slot).view(),preview:(slot,x)=>g.controller(slot).preview(x),submit:(slot,x,rev,id)=>g.controller(slot).submit(x,rev,id)},{mode:'dupla',actor:'p',idFactory:()=> 'gate-access-crossing'});
 const proposal=await session.propose('Quero viajar para '+target);assert.equal(proposal.status,'proposta');assert.deepEqual(proposal.preview.travessia.fee,fee);assert.equal(proposal.preview.travessia.departedAt,day);assert.equal(proposal.preview.travessia.arrivesAt,day+r.days);
 const depart=await session.confirm('SIM');assert.equal(depart.status,'salvo');assert.equal(p.view().world.actor.site,origin);assert.equal(p.view().world.actor.inventory.coin,inventory.coin-fee.coin);assert.equal(p.view().world.actor.inventory.essence,inventory.essence-fee.essence);assert.equal(p.view().world.actor.inventory.materials,inventory.materials-fee.materials);
 const late=q.submit({kind:'live',days:r.days-1},q.view().revision,'gate-access-before-arrival');assert.ok(late.ok);assert.equal(p.view().world.actor.site,origin);assert.equal(p.view().day,day+r.days-1);assert.ok(p.view().world.actor.travel);
 const reach=q.submit({kind:'live',days:1},q.view().revision,'gate-access-arrival');assert.ok(reach.ok);assert.equal(p.view().world.actor.site,target);assert.equal(p.view().day,day+r.days);assert.equal(p.view().world.actor.travel,null);assert.equal(p.view().world.actor.inventory.food,inventory.food-r.days);assert.equal(p.view().world.actor.inventory.water,inventory.water-r.days);
 if(genre==='xuanhuan')assert.equal(p.view().logistics.gates[0].qualified,false); // previous world's observation is not local knowledge
 const final=g.save();assert.equal(JSON.stringify(createCampaign({save:final,ruleset:'integrated'}).save()),JSON.stringify(final));ledger(base.world,final.world);
 console.log(JSON.stringify({genre,wideLedger,proof:'prepared rank3 career boundary with no governor trust or permissions',governor,trust:second.trust,firstDemonstrationDays:first.days,secondDemonstrationDays:second.days,permitDay:granted.expiry-365,arrivalDay:p.view().day,travelDays:r.days,fee,revision:final.revision,ledger:'exact'}));
});
