import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {openStore} from '../store.mjs';
import {Session} from '../session.mjs';
import {createCampaign,validAction} from './integral-engine.mjs';
import {createWorld,totals,populationTotal} from './integral-world.mjs';
import {initSociety} from './integral-society.mjs';
import {siteFor,ensureActorSite} from './integral-locality.mjs';
import {actorForSlot,isControlledActor,wasControlledActor,validateControlSlots,eligibleSuccessor} from './integral-controller-slots.mjs';

function fixture({elder=81}={}){
 const w=createWorld({seed:201,genre:'xianxia'});initSociety(w);
 for(const aid of ['p','q']){const a=w.actors[aid],home=w.locality.sites[a.traits.homeSite];home.cohorts.child--;const cohort=aid==='p'&&elder>=65?'elder':'adult';home.cohorts[cohort]++;a.traits.cohort=cohort;a.bornAt=-365*(aid==='p'?elder:25);}
 // Keep the constructed elder's own antecedents older, not younger than
 // their child; extended lifespans belong to their pre-existing rank.
 if(elder>=65)for(const id of ['p-father','p-mother']){const a=w.actors[id],home=w.locality.sites[a.traits.homeSite];home.cohorts[a.traits.cohort]--;home.cohorts.elder++;a.traits.cohort='elder';a.bornAt=-365*(elder+25);a.rank=1;}
 const p=w.actors.p,q=w.actors.q;
 q.region=p.region;ensureActorSite(w,q,p.site);
 for(const a of [p,q])for(const [k,n] of Object.entries({food:2000,water:2000,coin:100,materials:30})){siteFor(w,a).stock[k]-=n;a.inventory[k]+=n;}
 return w;
}
// Structural negative controls after coordinated hashes are recomputed. This
// tests semantic consistency, not authentication against an owner rewriting
// their entire database and history.
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function rehashLast(save){const {journal,initialHash,stateHash,...body}=save;save.stateHash=sha(body);const record=journal.at(-1);record.stateHash=save.stateHash;const {recordHash,...rest}=record;record.recordHash=sha(rest);return save;}
const checkLedger=(a,b)=>{assert.equal(populationTotal(b)-populationTotal(a),b.metrics.births-a.metrics.births-(b.metrics.deaths-a.metrics.deaths));for(const k of Object.keys(totals(a)))assert.equal(totals(b)[k]-totals(a)[k],b.metrics.created[k]-a.metrics.created[k]-(b.metrics.consumed[k]-a.metrics.consumed[k])-(b.metrics.lost[k]-a.metrics.lost[k]),k)};

function play(g){
 let i=0;const v=slot=>g.controller(slot).view();
 function submit(slot,x){const c=g.controller(slot),pre=c.preview(x);assert.ok(pre.ok,JSON.stringify({slot,x,pre}));const rev=g.summary().revision,key='dynasty-'+(++i),r=c.submit(x,rev,key);assert.ok(r.ok,r.reason);return {...r,key,priorRevision:rev};}
 function action(slot,x){const out=submit(slot,x);if(v(slot).pending){const other=slot==='p'?'q':'p';if(v(other).needsDecision)submit(other,{kind:'live',days:v(slot).pending.dueDay-g.summary().day});}return v(slot).recentOutcomes.at(-1)?.result??out.receipt;}
 return {v,submit,action};
}
function createChild(g){
 const p=play(g);p.action('p',{kind:'talk',target:'q',topic:'Uma família'});
 const offer=p.action('p',{kind:'propose-household',target:'q'}).offer;const h=p.action('q',{kind:'respond-household',offer,accept:true}).household;
 for(const k of ['food','water'])p.action('q',{kind:'household-contribute',resource:k,amount:800});
 p.action('q',{kind:'care-policy',enabled:true});p.action('p',{kind:'care-policy',enabled:true});
 const o=p.action('q',{kind:'plan-descendant',target:'p',name:'Herdeiro da história'}).offer,plan=p.action('p',{kind:'respond-descendant',offer:o,accept:true});
 p.action('q',{kind:'live',days:plan.dueDay-g.summary().day});
 const child=g.save().world.society.continuity.gestations[plan.gestation].child;assert.ok(child);
 return {...p,child,household:h};
}
test('actual scheduler birth, natural death, same-clock explicit succession and own-state continuation',{timeout:300000},async()=>{
 const g=createCampaign({world:fixture(),genre:'xianxia',prologueYears:0,ruleset:'dynasty'}),start=g.save().world;
 const p=createChild(g),target=p.child,old=g.save();
 assert.ok(old.world.actors.p.alive);const denied=g.controller('p').preview({kind:'continue-lineage',target});assert.equal(denied.ok,false);
 // Private action remains in deceased predecessor's history, not new POV.
 p.action('p',{kind:'tell-rumor',target:'q',text:'PRIVATE-PREDECESSOR-ONLY'});
 p.action('p',{kind:'write-will',heir:target});
 p.submit('q',{kind:'live',days:400-g.summary().day});p.submit('p',{kind:'live',days:365-g.summary().day});
 assert.equal(g.summary().day,365);assert.equal(p.v('q').pending.dueDay,400,'surviving long commitment pauses at lineage decision boundary');
 const dead=g.save(),v=p.v('p');assert.equal(dead.world.actors.p.alive,false);assert.equal(dead.world.actors.p.traits.continuityDeathDay,365);assert.ok(dead.world.actors[target].alive);
 assert.equal(v.world.world.name,'Memorial');assert.equal(v.world.site,null);assert.equal(v.world.actors.length,0);assert.equal(v.dynasty.candidates[0].id,target);assert.equal(v.dynasty.candidates[0].available,true);
 const raw=JSON.stringify(dead);
 // Declining the available heir is an alternate actual trajectory from the
 // exact paused death boundary, not a fabricated fixture completion.
 const retireGame=createCampaign({save:dead,ruleset:'dynasty'}),ret=retireGame.controller('p'),retireAction={kind:'retire-lineage'},retireRev=retireGame.summary().revision,pendingQ=dead.pending.q;
 assert.ok(ret.preview(retireAction).ok);assert.equal(JSON.stringify(retireGame.save()),raw);assert.equal(retireGame.controller('q').preview(retireAction).ok,false);
 const retired=ret.submit(retireAction,retireRev,'decline-lineage-real');assert.ok(retired.ok,retired.reason);const end=retireGame.save();
 assert.equal(end.world.day,400);assert.equal(end.pending.q,null);assert.equal(end.world.controlSlots.slots.p.retired.day,365);assert.equal(end.world.controlSlots.slots.p.actor,'p');assert.equal(end.world.actors.p.alive,false);assert.equal(end.world.actors[target].alive,true);assert.equal(isControlledActor(end.world,target),false);
 assert.equal(retired.receipt.day,400);assert.equal(retired.receipt.queued.startDay,365);assert.equal(retired.receipt.queued.duration,0);assert.equal(retired.receipt.completedOwn.length,1);assert.equal(retired.receipt.completedOwn[0].result.type,'lineage-retired');assert.equal(retireGame.controller('q').view().recentOutcomes.at(-1).requestId,pendingQ.requestId);assert.equal(retireGame.controller('q').view().recentOutcomes.at(-1).endDay,400);assert.equal(ret.view().dynasty.status,'retired');assert.equal(ret.view().dynasty.candidates.length,0);assert.equal(ret.preview({kind:'continue-lineage',target}).ok,false);assert.equal(ret.preview(retireAction).ok,false);assert.equal(ret.submit(retireAction,retireRev,'decline-lineage-real').replayed,true);
 assert.equal(retireGame.lastCommitted('p').action.kind,'retire-lineage');assert.ok(!retireGame.actorHistory('p').decisions.some(x=>x.action.kind==='retire-lineage'));assert.ok(!retireGame.actorHistory('p').outcomes.some(x=>x.kind==='retire-lineage'));assert.ok(retireGame.actorHistory('q').outcomes.some(x=>x.requestId===pendingQ.requestId));
 assert.deepEqual(end.world.actors.p.inventory,dead.world.actors.p.inventory);assert.equal(end.world.actors[target].rank,dead.world.actors[target].rank);assert.equal(end.world.actors[target].faction,dead.world.actors[target].faction);assert.deepEqual(end.journal.slice(0,dead.journal.length),dead.journal);checkLedger(dead.world,end.world);assert.deepEqual(createCampaign({save:end}).save(),end);const wrongRetire=structuredClone(end);wrongRetire.journal.at(-1).receipt.completedOwn[0].result.actor='q';assert.throws(()=>createCampaign({save:rehashLast(wrongRetire)}),/Invalid save/);
 const qNext=retireGame.controller('q').submit({kind:'rest',days:1},end.revision,'after-retired');assert.ok(qNext.ok);assert.equal(retireGame.summary().day,401);assert.equal(retireGame.controller('p').view().dynasty.status,'retired');
 assert.equal(g.controller('p').preview({kind:'continue-lineage',target:'p-father'}).ok,false);assert.equal(g.controller('q').preview({kind:'continue-lineage',target}).ok,false);assert.equal(JSON.stringify(g.save()),raw);
 // The exact pre-succession state is also imported into the real durable CLI.
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'cult-dynasty-cli-'));try{
  const source=path.join(tmp,'source.json'),db=path.join(tmp,'campaign.sqlite');fs.writeFileSync(source,JSON.stringify(dead),{mode:0o600});
  const repo=path.resolve(new URL('../../',import.meta.url).pathname),cli=spawnSync(process.execPath,[path.join(repo,'game/play.mjs'),'--dynasty','--new','--save',db,'--import-from',source,'--modo','dupla'],{encoding:'utf8',input:'ver linhagem\ncontinuar linhagem com '+target+'\nSIM\nCONTINUAR LINHAGEM\n:ficha\n:ultimo\n:sair\n',timeout:120000,maxBuffer:2*1024*1024});
  assert.equal(cli.status,0,cli.stderr);assert.match(cli.stdout,/LINHAGEM/);assert.match(cli.stdout,/CONTINUAR LINHAGEM/);assert.match(cli.stdout,/Confirmação explícita necessária/);assert.match(cli.stdout,new RegExp(target));assert.ok(!cli.stdout.includes('PRIVATE-PREDECESSOR-ONLY'));
  const reopened=await openStore({path:db,resumeOnly:true});try{assert.equal(reopened.view('p').world.actor.id,target);assert.equal(reopened.view('q').pending.dueDay,400);assert.equal(reopened.lastCommitted('p').action.kind,'continue-lineage');assert.equal(reopened.view('p').day,365);const h=reopened.actorHistory('p');assert.equal(h.actor,target);assert.deepEqual(h.decisions,[]);assert.deepEqual(h.outcomes,[]);assert.deepEqual(h.assets,[]);assert.ok(!JSON.stringify(h).includes('PRIVATE-PREDECESSOR-ONLY'));}finally{reopened.close();}
  // Simulate a lost response *after* the real SQLite transaction commits:
  // immutable actor changes on success, only this same transition can replay.
  const ackDB=path.join(tmp,'ack.sqlite'),ackStore=await openStore({path:ackDB,importFrom:source,createOnly:true,ruleset:'dynasty'});
  try{
    let calls=0;const bridge={view:(...args)=>ackStore.view(...args),preview:(...args)=>ackStore.preview(...args),submit:(...args)=>{const r=ackStore.submit(...args);calls++;if(calls===1){assert.ok(r.ok);throw Error('ACK intentionally lost after commit');}return r;}};
    const session=new Session(bridge,{mode:'solo',idFactory:()=> 'lost-lineage-ack'});
    const proposal=await session.propose('continuar linhagem com '+target);assert.equal(proposal.confirmation,'CONTINUAR LINHAGEM');
    await assert.rejects(session.confirm('SIM'),/Confirmação explícita/);assert.equal(calls,0);
    await assert.rejects(session.confirm('CONTINUAR LINHAGEM'),/ACK intentionally lost/);assert.equal(ackStore.view('p').world.actor.id,target);
    assert.match((await session.propose('descansar por 1 dia')).reason,/CONTINUAR LINHAGEM/);
    const before=ackStore.view('p').revision,receipt=await session.confirm('CONTINUAR LINHAGEM');
    assert.equal(receipt.status,'recuperado');assert.equal(ackStore.view('p').revision,before);assert.equal(calls,2);assert.equal(ackStore.view('q').pending.dueDay,400);
    assert.deepEqual(ackStore.actorHistory('p').decisions,[]);assert.equal(ackStore.lastCommitted('p').action.kind,'continue-lineage');
  }finally{ackStore.close();}
  const retiredDB=path.join(tmp,'retired.sqlite'),decline=spawnSync(process.execPath,[path.join(repo,'game/play.mjs'),'--dynasty','--new','--save',retiredDB,'--import-from',source,'--modo','dupla'],{encoding:'utf8',input:'encerrar linhagem\nSIM\nENCERRAR LINHAGEM\n:ultimo\n:sair\n',timeout:120000,maxBuffer:2*1024*1024});
  assert.equal(decline.status,0,decline.stderr);assert.match(decline.stdout,/ENCERRAR LINHAGEM/);assert.match(decline.stdout,/Confirmação explícita necessária/);
  const retiredStore=await openStore({path:retiredDB,resumeOnly:true});try{assert.equal(retiredStore.view('p').dynasty.status,'retired');assert.equal(retiredStore.view('q').pending,null);assert.equal(retiredStore.view('q').day,400);assert.equal(retiredStore.lastCommitted('p').action.kind,'retire-lineage');}finally{retiredStore.close();}
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
 const r=p.submit('p',{kind:'continue-lineage',target}),switched=g.save(),view=p.v('p');
 assert.equal(switched.world.day,dead.world.day);assert.equal(view.world.actor.id,target);assert.equal(view.dynasty.generation,2);assert.equal(view.dynasty.history[0].actor,'p');
 assert.deepEqual(switched.world.actors,dead.world.actors);assert.deepEqual(switched.world.society,dead.world.society);assert.deepEqual(switched.world.progression,dead.world.progression);
 assert.deepEqual(totals(switched.world),totals(dead.world));assert.equal(populationTotal(switched.world),populationTotal(dead.world));assert.deepEqual(switched.journal.slice(0,dead.journal.length),dead.journal);
 assert.equal(view.world.actor.rank,dead.world.actors[target].rank);
 assert.equal(g.controller('p').preview({kind:'claim-estate',estate:'p'}).ok,false);
 assert.equal(g.controller('p').preview({kind:'draw-water',amount:1}).ok,false);
 assert.equal(g.controller('p').preview({kind:'travel',to:dead.world.actors[target].site}).ok,false);
 assert.equal(g.controller('p').preview({kind:'tell-rumor',target:'q',text:'No infant agency'}).ok,false);assert.equal(view.world.actor.faction,dead.world.actors[target].faction);assert.equal(view.socialContinuity.memory.some(m=>JSON.stringify(m).includes('PRIVATE-PREDECESSOR-ONLY')),false);assert.equal(view.recentOutcomes.some(m=>JSON.stringify(m).includes('PRIVATE-PREDECESSOR-ONLY')),false);
 assert.equal(isControlledActor(switched.world,target),true);assert.equal(isControlledActor(switched.world,'p'),false);assert.equal(wasControlledActor(switched.world,'p'),true);assert.equal(g.summary().actors[0].actorId,target);
 assert.equal(g.controller('p').submit({kind:'continue-lineage',target},r.priorRevision,r.key).replayed,true);
 const history=g.actorHistory('p');assert.equal(history.actor,target);assert.deepEqual(history.decisions,[]);assert.deepEqual(history.outcomes,[]);assert.deepEqual(history.assets,[]);assert.equal(g.lastCommitted('p').action.kind,'continue-lineage');assert.ok(!JSON.stringify(history).includes('PRIVATE-PREDECESSOR-ONLY'));const oldRequest=switched.journal.find(v=>v.actor==='p'&&v.action.kind==='tell-rumor');assert.equal(g.controller('p').submit(oldRequest.action,oldRequest.expectedRevision,oldRequest.requestId).ok,false);assert.equal(g.controller('q').submit({kind:'continue-lineage',target},r.priorRevision,r.key).ok,false);
 const reload=createCampaign({save:switched,ruleset:'dynasty'});assert.deepEqual(reload.save(),switched);
 const wrongReceipt=structuredClone(switched),lr=wrongReceipt.journal.at(-1);lr.receipt.actor='q';lr.receipt.completedOwn[0].actor='q';lr.receipt.completedOwn[0].result.actor='q';assert.throws(()=>createCampaign({save:rehashLast(wrongReceipt)}),/Invalid save/);
 const wrongSource=structuredClone(switched);wrongSource.outcomes.p.push({actor:target,requestId:'fabricated-source',kind:'rest',startDay:switched.world.day,endDay:switched.world.day,ok:true,result:{type:'rested'}});assert.throws(()=>createCampaign({save:rehashLast(wrongSource)}),/Invalid save/);
 const duplicate=structuredClone(switched);duplicate.outcomes.p.push(structuredClone(duplicate.outcomes.p.at(-1)));assert.throws(()=>createCampaign({save:rehashLast(duplicate)}),/Invalid save/);
 const missing=structuredClone(switched);missing.outcomes.p.pop();assert.throws(()=>createCampaign({save:rehashLast(missing)}),/Invalid save/);

 // Continuing as a child is a regular scheduler action; no old position,
 // pending task, inventory, rank, or skill inherited.
 const next=p.submit('p',{kind:'live',days:2});if(p.v('p').pending)p.submit('q',{kind:'live',days:2});
 const after=g.save();const last=after.journal.findLast(r=>r.slot==='p');assert.equal(last.actionSchema,8);assert.equal(last.slot,'p');assert.equal(last.actor,target);assert.ok(after.world.day===367);
 const wrongOrdinary=structuredClone(after);wrongOrdinary.journal.at(-1).receipt.slot='q';assert.throws(()=>createCampaign({save:rehashLast(wrongOrdinary)}),/Invalid save/);
 const missingPending=structuredClone(after);missingPending.pending.q=null;assert.throws(()=>createCampaign({save:rehashLast(missingPending)}),/Invalid save/);assert.equal(after.pending.q.dueDay,400);
 const successorHistory=g.actorHistory('p');assert.deepEqual(successorHistory.decisions.map(x=>x.action.kind),['live']);assert.deepEqual(successorHistory.outcomes.map(x=>x.kind),['live']);assert.ok(successorHistory.decisions.every(x=>x.receipt.actor===target));assert.equal(g.lastCommitted('p').receipt.actor,target);const rawReload=createCampaign({saveJSON:g.saveJSON()});assert.equal(rawReload.saveJSON(),g.saveJSON());assert.deepEqual(rawReload.actorHistory('p'),successorHistory);
 const corrupt=structuredClone(after.world);corrupt.controlSlots.slots.q.actor=target;assert.equal(validateControlSlots(corrupt,after.revision),false);
 const lineageCorrupt=structuredClone(after.world);lineageCorrupt.controlSlots.slots.p.history[1].previous='q';assert.equal(validateControlSlots(lineageCorrupt,after.revision),false);
 const fakeDual=structuredClone(after.world);fakeDual.actors.q.alive=false;fakeDual.actors.q.hp=0;assert.equal(eligibleSuccessor(fakeDual,'q',target).ok,false);
 const occupied=structuredClone(dead.world);assert.equal(eligibleSuccessor(occupied,'p',target,{p:null,q:{actor:'q',action:{kind:'apprentice'},prepared:{mentor:target}}}).ok,false);
 assert.equal(after.world.actors[target].traits.workDays,undefined);assert.equal(after.world.actors.p.alive,false);assert.equal(after.world.society.continuity.estates.p.status,'held');assert.ok(validateControlSlots(after.world,after.revision));checkLedger(start,after.world);
 assert.deepEqual(createCampaign({save:after}).save(),after);
 const replay=createCampaign({world:fixture(),genre:'xianxia',prologueYears:0,ruleset:'dynasty'});for(const record of after.journal){assert.equal(actorForSlot(replay.save().world,record.slot),record.actor);const result=replay.controller(record.slot).submit(record.action,record.expectedRevision,record.requestId);assert.ok(result.ok,result.reason);assert.deepEqual(result.receipt,record.receipt);}
 assert.deepEqual(replay.save(),after,'complete deterministic replay from the same synthetic origin, not only reload');
});
test('schema8 adoption is explicit, legacy real fixture remains unmodified and replay prefix preserved',{skip:!process.env.CULTIVACAO_V6_FIXTURE,timeout:300000},()=>{
 const raw=JSON.parse(fs.readFileSync(process.env.CULTIVACAO_V6_FIXTURE,'utf8')),g=createCampaign({save:raw,ruleset:'dynasty'});assert.deepEqual(g.save(),raw);assert.equal(g.controller('p').view().dynasty.generation,1);
 assert.equal(g.controller('p').preview({kind:'continue-lineage',target:'p-father'}).ok,false);
 const p=play(g);p.submit('p',{kind:'rest',days:1});p.submit('q',{kind:'rest',days:1});const after=g.save();assert.equal(after.world.controlSlots.adoptedRevision,raw.revision);assert.equal(after.journal.at(-1).actionSchema,8);assert.deepEqual(after.journal.slice(0,raw.journal.length),raw.journal);assert.deepEqual(createCampaign({save:after}).save(),after);
});
