import test from 'node:test';
import assert from 'node:assert/strict';
import { parseIntent,proposeIntent,Session } from './session.mjs';
import { collectFacts,narrativeSelection,renderNarrative,creativeFlavor,renderFlavor } from './master-narrative.mjs';
import { formatPlan,outcome,result } from './presentation.mjs';
import {isPlanSafeStep} from './master-intents.mjs';
import { createAdapter } from './engine/transport.mjs';

const base={revision:3,day:22,year:0,needsDecision:true,pending:null,world:{age:16,actor:{id:'p',name:'Lin Qiao',alive:true,hp:90,maxHp:100,energy:80,maxEnergy:100,rank:0,traits:{profession:'artisan',family:['p-father','p-mother']},inventory:{food:7,water:7,coin:19}},world:{name:'Jade'},site:{id:'site1',name:'Aldeia',description:'Lugar observado'},actors:[{id:'p-father',name:'Lin Bo',profession:'artisan'},{id:'p-mother',name:'Qiao Mei',profession:'farmer'}],routes:[{toSite:'site2',name:'Vale distante',days:2}],events:[]},society:{household:{members:[{id:'p-father',name:'Lin Bo',local:true},{id:'p-mother',name:'Qiao Mei',local:true}]},contacts:{'p-father':{name:'Lin Bo'},'p-mother':{name:'Qiao Mei'}},opportunities:{apprenticeships:[{mentor:'p-father',name:'Lin Bo',skill:'craft'},{mentor:'p-mother',name:'Qiao Mei',skill:'farming'}],jobs:[{profession:'artisan',coinWage:3,daily:{food:1,water:1,coin:3}}],market:{dailyFoodWaterCost:3}}},recentOutcomes:[],socialContinuity:{memory:[]}};
const clone=structuredClone;

test('natural offline speech resolves authored kinship, known skill, time words and preserves topic',()=>{
 const v=clone(base);
 assert.deepEqual(parseIntent('Quero conversar com meu pai para aprender cerâmica.',v).action,{kind:'talk',target:'p-father',topic:'aprender cerâmica.'});
 assert.deepEqual(parseIntent('Pergunto à minha mãe como cultivar alimentos?',v).action,{kind:'talk',target:'p-mother',topic:'como cultivar alimentos?'});
 assert.deepEqual(parseIntent('Gostaria de aprender cerâmica com meu pai durante uma semana.',v).action,{kind:'apprentice',mentor:'p-father',days:7});
 assert.deepEqual(parseIntent('Trabalho na lavoura durante duas semanas.',v).action,{kind:'work',profession:'farmer',days:14});
 assert.deepEqual(parseIntent('Passo três dias descansando.',v).action,{kind:'rest',days:3});
 assert.deepEqual(parseIntent('Vou até Vale distante',v).action,{kind:'travel',to:'site2'});
 assert.equal(parseIntent('Aprender cerâmica com minha mãe por dois dias',v).mode,'clarify');
 v.society.household.members=[];
 assert.equal(parseIntent('Quero conversar com meu pai para aprender cerâmica',v).mode,'clarify');
});

test('sequence only uses typed, currently known steps; ambiguous or letter prose remains unexecuted',async()=>{
 const v=clone(base);
 const plan=await proposeIntent('Quero conversar com meu pai para aprender cerâmica e depois aprender cerâmica com meu pai durante uma semana',v,null);
 assert.equal(plan.mode,'plan');assert.deepEqual(plan.steps.map(x=>x.kind),['talk','apprentice']);
 const bad=await proposeIntent('Trabalhar como artesão por dois dias e depois dominar magicamente o mundo',v,null);
 assert.equal(bad.mode,'unsupported');
 const message=await proposeIntent('Enviar carta para Lin Bo em até 30 dias: chegue e depois descanse!',v,null);
 assert.equal(message.mode,'action');assert.equal(message.action.text,'chegue e depois descanse!');
});

test('local model plan schema rejects invented IDs, deprecated actions, routines, sparse and extra fields',async()=>{
 const v=clone(base),model=x=>({generate:async()=>x});
 const plans=[
  [{kind:'talk',target:'q',topic:'Segredo'}, {kind:'rest',days:1}],
  [{kind:'talk',target:'p-father',topic:'Teste'},{kind:'send',target:'p-father',text:'atalho'}],
  [{kind:'rest',days:1},{kind:'routine',step:{kind:'rest',days:1},repeat:2,stop:{hpBelow:0,foodBelow:0,waterBelow:0,coinBelow:0}}],
  [{kind:'rest',days:1},,{kind:'rest',days:2}],
 ];
 for(const steps of plans)assert.equal((await proposeIntent('Pretendo organizar os próximos acontecimentos',v,model({mode:'plan',action:null,fields:[],steps}))).mode,'clarify');
 const okay=await proposeIntent('Pretendo organizar os próximos acontecimentos',v,model({mode:'plan',action:null,fields:[],steps:[{kind:'talk',target:'p-father',topic:'estudo'},{kind:'rest',days:1}]}));
 assert.equal(okay.mode,'plan');
});

function fakeStore({partial=false}={}){
 const v=clone(base),commands=[];
 return {v,commands,store:{
   view:()=>clone(v),
   preview:()=>({ok:true,duration:1}),
   submit:(actor,action,expected,id)=>{
      assert.equal(expected,v.revision);commands.push(clone(action));v.revision++;const startDay=v.day++;
      const o={actor,requestId:id,kind:action.kind,startDay,endDay:v.day,ok:true,result:{type:partial&&commands.length===1?'work-partial':'lived',days:1}};
      v.recentOutcomes.push(o);return {ok:true,receipt:{actor,revision:v.revision,day:v.day,completedOwn:[o]}};
   }
 }};
}

test('plan execution confirms each step, observes without cancelling, and never auto-runs remaining actions',async()=>{
 const {v,commands,store}=fakeStore();let id=0;
 const s=new Session(store,{mode:'dupla',idFactory:()=>String(++id)});
 const proposal=await s.propose('Conversar com meu pai sobre cerâmica e depois trabalhar como artesão por um dia');
 assert.equal(proposal.status,'proposta');assert.equal(proposal.plan.index,0);assert.equal(commands.length,0);
 assert.match(formatPlan(proposal.plan,v),/sem execução automática/);
 const query=await s.propose('Onde estou agora?');assert.equal(query.status,'observação');assert.equal(query.asOf.revision,3);assert.equal(s.planInfo().index,0);
 assert.equal((await s.nextPlan()).status,'não alterado');assert.equal(commands.length,0);
 await s.confirm('SIM');assert.equal(commands.length,1);assert.equal(s.planInfo().index,1);
 const next=await s.nextPlan();assert.equal(next.status,'proposta');assert.equal(next.action.kind,'work');assert.equal(commands.length,1);
 await s.confirm('SIM');assert.equal(commands.length,2);
 assert.equal((await s.nextPlan()).status,'não alterado');assert.equal(s.planInfo(),null);
});

test('partial or failed result stops future plans instead of presuming success',async()=>{
 const {commands,store}=fakeStore({partial:true});
 const s=new Session(store,{mode:'dupla'});
 await s.propose('Trabalhar como artesão por um dia e depois descansar por um dia');
 await s.confirm('SIM');const p=await s.nextPlan();
 assert.equal(p.status,'recusado');assert.match(p.reason,/resultado parcial/);assert.equal(commands.length,1);assert.equal(s.planInfo(),null);
});

test('future references are revalidated from the new projection',async()=>{
 const {store,v,commands}=fakeStore(),s=new Session(store,{mode:'dupla'});
 await s.propose('Descansar por um dia e depois conversar com meu pai sobre cerâmica');
 await s.confirm('SIM');
 v.society.contacts={};v.society.household.members=[];v.society.opportunities.apprenticeships=[];v.world.actors=[];
 delete v.world.actor.traits.family;
 const next=await s.nextPlan();assert.equal(next.status,'recusado');assert.equal(commands.length,1);
});

test('grounded history keeps own receipts, witnessed fact and attributed rumor distinct; no hidden or future records',async()=>{
 const v=clone(base);
 v.recentOutcomes=[{actor:'p',requestId:'talk-1',kind:'talk',startDay:19,endDay:20,ok:true,result:{type:'talked',target:'p-father',topic:'cerâmica',advice:{localJob:{profession:'artisan',coinWage:3}}}},{actor:'q',requestId:'secret',kind:'rest',startDay:19,endDay:20,ok:true,result:{type:'rested',days:1}}];
 v.world.events=[{id:1,kind:'regional-shock',day:21,public:true,kindOfShock:'drought',untilDay:30},{id:2,kind:'regional-shock',day:22,public:false,kindOfShock:'SECRET'},{id:3,kind:'regional-shock',day:23,public:true,kindOfShock:'FUTURE'}];
 v.socialContinuity.memory=[{id:'m1',day:21,form:'fact',verification:'witnessed',claim:{kind:'meeting',people:['p','p-father']}},{id:'m2',day:22,form:'report',verification:'attributed-unverified',speaker:'p-father',claim:{kind:'rumor',text:'A seita possui uma relíquia'}},{id:'m3',day:23,form:'fact',claim:{kind:'birth',child:'FUTURE'}}];
 const facts=collectFacts(v,outcome);assert.equal(facts.length,4);
 const rendered=renderNarrative(await narrativeSelection(v,outcome));assert.match(rendered,/Lin Bo/);assert.match(rendered,/Relato atribuído.*não confirmou a verdade/);assert.match(rendered,/seca/);
 assert.doesNotMatch(rendered,/SECRET|FUTURE|outcome:secret/);
 const bogus=await narrativeSelection(v,outcome,{query:'cerâmica',model:{generate:async()=>({ids:['outcome:secret'],tone:'counsel'})}});
 assert.equal(bogus.source,'offline');assert.doesNotMatch(renderNarrative(bogus),/SECRET/);
 const valid=await narrativeSelection(v,outcome,{query:'cerâmica',model:{generate:async({messages,validate})=>{
   const payload=JSON.parse(messages.at(-1).content);assert.doesNotMatch(JSON.stringify(payload),/SECRET|FUTURE/);
   const choice={ids:['outcome:talk-1'],tone:'counsel'};assert.ok(validate(choice));return choice;
 }}});
 assert.equal(valid.source,'model-focus');assert.equal(valid.facts.length,1);
 assert.match(renderNarrative(valid),/Foco selecionado pelo modelo local; conteúdo vem dos registros/);
});

test('rival adapter sees only q and own preview, no p task duration or private output in player receipt',async()=>{
 const p=clone(base),q=clone(base);q.world.actor.id='q';q.world.actor.name='PRIVATE-RIVAL';q.pending=null;
 const actions=[];
 const store={view:a=>clone(a==='p'?p:q),preview:(a)=>({ok:true,duration:a==='p'?1:9}),submit:(a,x,rev,id)=>{
   actions.push({a,x});if(a==='p')p.pending={dueDay:p.day+1,requestId:id};else{p.pending=null;p.day++;q.pending={dueDay:q.day+9};}
   return {ok:true,receipt:{actor:a,revision:rev+1,day:p.day,queued:{kind:x.kind}}};
 }};
 const rival={choose:async(v,opts)=>{
   assert.equal(v.world.actor.id,'q');assert.deepEqual(Object.keys(opts).sort(),['memory','preview']);
   assert.equal((await opts.preview({kind:'rest',days:9})).duration,9);
   return {status:'action',action:{kind:'rest',days:9},memory:{actor:'q'},goal:'PRIVATE-RIVAL GOAL'};
 },recordCommit:(m,v,d,r,id)=>{assert.equal(v.world.actor.id,'q');assert.equal(r.actor,'q');assert.equal(d.action.days,9);return {...m,last:id};}};
 const s=new Session(store,{rival});await s.propose('Descansar por um dia');const r=await s.confirm('SIM');
 assert.equal(actions[1].x.days,9);assert.doesNotMatch(JSON.stringify(r),/PRIVATE-RIVAL/);
});

test('failed new model translation cannot leave an old unattempted proposal awaiting accidental confirmation',async()=>{
 const {store,commands}=fakeStore();
 const s=new Session(store,{mode:'dupla',model:{generate:async()=>{throw Error('local model unavailable')}}});
 await s.propose('Descansar por um dia');
 await assert.rejects(()=>s.propose('Quero ponderar um caminho desconhecido'),/unavailable/);
 await assert.rejects(()=>s.confirm('SIM'),/Nenhuma proposta/);assert.equal(commands.length,0);
});

test('local model can ask a typed clarification rather than guessing duration or target',async()=>{
 const v=clone(base);
 const p=await proposeIntent('Gostaria de construir algo maravilhoso',v,{generate:async()=>({mode:'clarify',action:null,fields:['target','duration']})});
 assert.equal(p.mode,'clarify');assert.match(p.reason,/quem ou o que.*por quanto tempo/);
});
test('strategic rival rebuilds advisory state only from canonical q history on every decision',async()=>{
 const p=clone(base),q=clone(base);q.world.actor.id='q';q.world.actor.name='PRIVATE';let calls=0;
 const store={view:a=>clone(a==='p'?p:q),preview:()=>({ok:true,duration:4}),actorHistory:(a,o)=>{
   assert.equal(a,'q');assert.deepEqual(o,{limit:512});
   return {actor:'q',revision:q.revision,day:q.day,decisions:[{requestId:'canonical'}],outcomes:[]};
 },submit:(a,x,rev,id)=>{if(a==='p')p.pending={dueDay:p.day+1,requestId:id};else p.pending=null;return {ok:true,receipt:{actor:a,revision:rev+1,day:p.day,queued:{kind:x.kind}}}}};
 const rival={reconstruct:(v,h)=>{calls++;assert.equal(v.world.actor.id,'q');assert.equal(h.actor,'q');return {from:h.decisions[0].requestId}},choose:async(v,opts)=>{
   assert.deepEqual(Object.keys(opts).sort(),['memory','preview']);const {memory,preview}=opts;
   assert.deepEqual(memory,{from:'canonical'});await preview({kind:'rest',days:4});return {status:'action',action:{kind:'rest',days:4}};
 }};
 const s=new Session(store,{rival,rivalMemory:{wrong:'stale'}});await s.propose('Descansar por um dia');const r=await s.confirm('SIM');assert.equal(calls,1);assert.doesNotMatch(JSON.stringify(r),/canonical|PRIVATE/);
 assert.throws(()=>new Session({view:()=>q},{rival}),/histórico canônico/);
});

test('optional atmosphere and imagined dialogue are explicitly noncanonical, reject invented mechanical gains',async()=>{
 const v=clone(base);v.recentOutcomes=[{actor:'p',requestId:'t',kind:'talk',startDay:20,endDay:21,ok:true,result:{type:'talked',target:'p-father',topic:'cerâmica',advice:{localJob:{profession:'artisan',coinWage:3}}}}];
 const h=await narrativeSelection(v,outcome),before=clone(v);
 const valid=await creativeFlavor(v,h,{style:'dialogue',formatOutcome:outcome,model:{generate:async({messages,validate})=>{
   const payload=JSON.parse(messages.at(-1).content);assert.equal(payload.projection.conversation.speaker,'Lin Bo');
   const f={style:'dialogue',text:'A paciência é como a argila entre as mãos: exige cuidado e ritmo.'};assert.ok(validate(f));return f;
 }}});
 assert.equal(valid.canonical,false);assert.match(renderFlavor(valid),/não é citação, promessa ou compromisso/);
 assert.deepEqual(v,before);
 const invented=await creativeFlavor(v,h,{formatOutcome:outcome,model:{generate:async()=>({style:'atmosphere',text:'O mestre aceitou você e lhe entregou 100 moedas.'})}});
 assert.equal(invented.ok,false);assert.doesNotMatch(renderFlavor(invented),/100 moedas/);
 const fakeHistory={facts:[{id:'outcome:secret',text:'PRIVATE-OTHER'},{...h.facts[0],text:'TAMPERED'}]};
 await creativeFlavor(v,fakeHistory,{formatOutcome:outcome,model:{generate:async({messages})=>{
   assert.doesNotMatch(JSON.stringify(messages),/PRIVATE-OTHER|TAMPERED/);return {style:'atmosphere',text:'A calma da aldeia parece convidar à reflexão.'};
 }}});
 const noTalk=clone(base);assert.equal((await creativeFlavor(noTalk,h,{style:'dialogue',model:{generate:()=>{throw Error('should not call')}}})).ok,false);
});

test('domain-specific partial production and unsuccessful recruitment stop a proposed sequence',async()=>{
 for(const receipt of [
  {type:'workshop-production',worked:1,requested:3,partial:true},
  {type:'workshop-production',worked:1,requested:3},
  {type:'recruit-exam-assessed',outcome:'exam-failed'},
  {type:'recruit-consent-pending'}
 ]){
  const {commands,store,v}=fakeStore();const s=new Session(store,{mode:'dupla'});
  await s.propose('Trabalhar como artesão por um dia e depois descansar por um dia');
  await s.confirm('SIM');v.recentOutcomes.at(-1).result=receipt;
  const next=await s.nextPlan();assert.equal(next.status,'recusado',JSON.stringify(receipt));assert.equal(commands.length,1);
 }
});
test('unknown memory verification is not a witnessed fact; future dialogue never enters flavor context',async()=>{
 const v=clone(base);
 v.socialContinuity.memory=[{id:'m1',day:21,form:'fact',verification:'unknown',claim:{kind:'birth',child:'UNVERIFIED'}}];
 v.recentOutcomes=[{actor:'p',requestId:'future-talk',kind:'talk',startDay:22,endDay:23,ok:true,result:{type:'talked',target:'p-father',topic:'FUTURE-TOPIC'}}];
 const h=await narrativeSelection(v,outcome);assert.equal(h.facts.length,1);assert.equal(h.facts[0].verification,'attributed-unverified');
 assert.match(renderNarrative(h),/sem testemunho verificável/);assert.doesNotMatch(renderNarrative(h),/UNVERIFIED|FUTURE-TOPIC/);
 let calls=0;const f=await creativeFlavor(v,h,{style:'dialogue',formatOutcome:outcome,model:{generate:async()=>{calls++;throw Error('never')}}});
 assert.equal(f.ok,false);assert.equal(calls,0);
});

test('proposals and plans bind immutable actor identity; lineage choices never enter generic model plans',async()=>{
 assert.equal(isPlanSafeStep({kind:'continue-lineage',target:'child'}),false);
 assert.equal(isPlanSafeStep({kind:'retire-lineage'}),false);
 const {commands,store,v}=fakeStore();const s=new Session(store,{mode:'dupla'});
 await s.propose('Descansar por um dia e depois descansar por um dia');
 v.world.actor.id='successor';
 const r=await s.confirm('SIM');assert.equal(r.status,'recusado');assert.match(r.reason,/identidade/);assert.equal(commands.length,0);
});

test('rival preview cannot expose new actor or revision preparation to old planner',async()=>{
 for(const when of ['before','during']){
  const p=clone(base),q=clone(base);q.world.actor.id='q';let calls=0,submitted=0;
  const store={view:a=>clone(a==='p'?p:q),preview:a=>{
    if(a==='q'){calls++;if(when==='during'){q.revision++;q.world.actor.id='successor';}return {ok:true,duration:1,private:'PRIVATE-SUCCESSOR'};}
    return {ok:true,duration:1};
  },submit:(a,x,rev,id)=>{submitted++;p.pending={dueDay:p.day+1,requestId:id};return {ok:true,receipt:{actor:a,revision:rev+1,day:p.day,queued:{kind:x.kind}}};}};
  const rival={choose:async(_v,{preview})=>{
    if(when==='before'){q.revision++;q.world.actor.id='successor';}
    const r=await preview({kind:'rest',days:1});assert.equal(r.ok,false);assert.doesNotMatch(JSON.stringify(r),/PRIVATE-SUCCESSOR/);
    return {status:'stopped',reason:'PRIVATE-PLANNER'};
  },recordCommit:()=>{throw Error('never')}};
  const s=new Session(store,{rival});await s.propose('Descansar por um dia');const r=await s.confirm('SIM');
  assert.equal(submitted,1);assert.equal(calls,when==='before'?0:1);assert.doesNotMatch(JSON.stringify(r),/PRIVATE/);
 }
});

test('lost ACK replay never drives q for a newer unrelated p commitment',async()=>{
 const p=clone(base),q=clone(base);q.world.actor.id='q';let pCalls=0,qCalls=0;
 const store={view:a=>clone(a==='p'?p:q),preview:()=>({ok:true,duration:1}),submit:(a,action,revision,id)=>{
   if(a==='q'){qCalls++;return {ok:true,receipt:{revision:9}};}
   pCalls++;
   if(pCalls===1){
      // Original accepted, then another handle completed and queued its own task.
      p.revision=q.revision=7;p.pending={requestId:'newer-unrelated',dueDay:p.day+10};
      throw Error('lost ACK');
   }
   assert.equal(id,'original');assert.equal(revision,3);return {ok:true,replayed:true,receipt:{revision:4,day:22}};
 }};
 const s=new Session(store,{idFactory:()=> 'original'});await s.propose('Descansar por um dia');
 await assert.rejects(s.confirm('SIM'),/lost ACK/);
 const replay=await s.confirm('SIM');assert.equal(replay.status,'recuperado');assert.equal(qCalls,0);assert.match(replay.stopped,/nenhum outro compromisso/);
});
test('initial confirmation and auxiliary planning are pinned to the exact own pending request',async()=>{
 for(const when of ['before','during']){
  const p=clone(base),q=clone(base);q.world.actor.id='q';let qCalls=0;
  const store={view:a=>clone(a==='p'?p:q),preview:()=>({ok:true,duration:1}),submit:(a,act,rev,id)=>{
    if(a==='q'){qCalls++;return {ok:true,receipt:{revision:9}}}
    p.pending={requestId:when==='before'?'unrelated':id,dueDay:p.day+1};return {ok:true,receipt:{revision:4,day:22}};
  }};
  const rival={choose:async()=>{p.pending={requestId:'unrelated',dueDay:p.day+10};return {status:'action',action:{kind:'rest',days:1}}},recordCommit:()=>{throw Error('never')}};
  const s=new Session(store,{rival,idFactory:()=> 'original'});await s.propose('Descansar por um dia');
  const r=await s.confirm('SIM');assert.equal(r.status,'salvo');assert.equal(qCalls,0);assert.match(r.stopped,/compromisso autorizado mudou/);
 }
});

test('opt-in own-history planner receives a detached canonical q projection, legacy adapter unchanged',async()=>{
 const p=clone(base),q=clone(base);q.world.actor.id='q';let decisionHistory=null;
 const own={actor:'q',revision:q.revision,day:q.day,decisions:[{requestId:'own-only'}],outcomes:[]};
 const store={view:a=>clone(a==='p'?p:q),preview:()=>({ok:true,duration:1}),actorHistory:(a)=>{assert.equal(a,'q');return own;},submit:(a,x,rev,id)=>{if(a==='p')p.pending={dueDay:p.day+1,requestId:id};else p.pending=null;return {ok:true,receipt:{actor:a,revision:rev+1,day:p.day,queued:{kind:x.kind}}}}};
 const rival={usesOwnHistory:true,reconstruct:(v,h)=>{h.decisions[0].requestId='advisory mutation';return {};},choose:async(v,{history,preview})=>{assert.equal(v.world.actor.id,'q');decisionHistory=history;assert.equal(history.decisions[0].requestId,'own-only');history.decisions[0].requestId='local mutation';await preview({kind:'rest',days:1});return {status:'action',action:{kind:'rest',days:1}};}};
 const session=new Session(store,{rival});await session.propose('Descansar por um dia');const r=await session.confirm('SIM');assert.ok(decisionHistory);assert.equal(own.decisions[0].requestId,'own-only');assert.doesNotMatch(JSON.stringify(r),/own-only|local mutation/);
});
