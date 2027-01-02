import test from 'node:test';
import assert from 'node:assert/strict';
import { Session, parseIntent, proposeIntent, companionChoices } from './session.mjs';
import {createAdapter} from './engine/transport.mjs';
import { scene, journal, safeLine, outcome, result } from './presentation.mjs';
const view={revision:3,day:22,year:0,needsDecision:true,world:{age:16,actor:{id:'p',name:'Lin Qiao',alive:true,hp:90,maxHp:100,energy:60,maxEnergy:100,rank:0,traits:{profession:'artisan'},inventory:{food:5,water:4,coin:19}},world:{name:'Jade'},site:{name:'Aldeia',description:'Lugar conhecido'},actors:[{id:'p-father',name:'Lin Bo'}],routes:[{toSite:'sitex',name:'Vale distante',days:2}],events:[]},society:{contacts:{'p-father':{name:'Lin Bo'}},opportunities:{apprenticeships:[{mentor:'p-father',name:'Lin Bo'}],jobs:[{profession:'artisan',coinWage:3,daily:{food:1,water:1,coin:3}}],market:{dailyFoodWaterCost:3}}},recentOutcomes:[]};
const a=(text)=>parseIntent(text,view).action;
test('offline phrases preserve exact amounts and turn known names into IDs',()=>{
  assert.deepEqual(a('Quero trabalhar como artesão por 7 dias.'),{kind:'work',profession:'artisan',days:7});
  assert.deepEqual(a('trabalhar como aprendiz com Lin Bo por 9 dias'),{kind:'apprentice',mentor:'p-father',days:9});
  assert.deepEqual(a('conversar com Lin Bo sobre técnicas de cerâmica'),{kind:'talk',target:'p-father',topic:'técnicas de cerâmica'});
  assert.deepEqual(a('ir para Vale distante'),{kind:'travel',to:'sitex'});
  assert.deepEqual(a('abastecer 5 comida e 5 água'),{kind:'basket',food:5,water:5});
  assert.deepEqual(a(':ação {"kind":"rest","days":2}'),{kind:'rest',days:2});
});
test('ambiguous/malformed input never silently becomes partial action',()=>{
  for(const t of ['trabalhar como artesão por 7 dias e descansar','comprar 8 comida extra','viajar para Palácio Secreto',':ação {"kind":"rest","days":2,"days":5}','descansar por 900 dias','{:}'])assert.ok(!['action','observe'].includes(parseIntent(t,view).mode),t);
  const ambiguous=structuredClone(view);ambiguous.world.actors.push({id:'otro',name:'Lin Bo'});
  assert.equal(parseIntent('conversar com Lin Bo sobre cultivo',ambiguous).mode,'clarify');
});
test('untrusted model cannot add fields, issue routine, or request prototype',async()=>{
  const model=proposal=>({generate:async()=>proposal});
  const bad=[
    {mode:'action',action:{kind:'rest',days:1,hidden:42},fields:[]},
    {mode:'observe',action:null,fields:['world.constructor']},
    {mode:'action',action:{kind:'routine',step:{kind:'rest',days:1},repeat:2,stop:{hpBelow:0,foodBelow:0,waterBelow:0,coinBelow:0}},fields:[]}
  ];
  for(const p of bad)assert.equal((await proposeIntent('faça algo que requer IA',view,model(p))).mode,'clarify');
  const before=structuredClone(view);
  const proposed=await proposeIntent('quero recuperar meu fôlego',view,{generate:async({messages,validate})=>{
    assert.equal(JSON.parse(messages.at(-1).content).projection.world.actor.id,'p');
    const p={mode:'action',action:{kind:'rest',days:2},fields:[]};assert.equal(validate(p),true);return p;
  }});
  assert.equal(proposed.action.days,2);assert.deepEqual(view,before);
});
test('proposal/observations never mutate; stale confirmation refuses; exact confirmation passes once',async()=>{
  let version=3,submitted=0;
  const store={view:()=>({...structuredClone(view),revision:version}),preview:()=>({ok:true,duration:1,hidden:'must-not-expose'}),submit:(_a,_x,_r,_id)=>{submitted++;return {ok:true,receipt:{revision:++version}}}};
  const s=new Session(store,{mode:'dupla',idFactory:()=> 'same'});
  assert.equal((await s.propose('onde estou')).status,'observação');assert.equal(submitted,0);
  const p=await s.propose('descansar 1 dia');assert.ok(!Object.hasOwn(p.preview,'hidden'));
  await assert.rejects(s.confirm('sim'));assert.equal(submitted,0);
  version++;assert.equal((await s.confirm('SIM')).status,'recusado');assert.equal(submitted,0);
  await s.propose('descansar 1 dia');assert.equal((await s.confirm('SIM')).status,'salvo');assert.equal(submitted,1);
  await assert.rejects(s.confirm('SIM'));assert.equal(submitted,1);
});
test('solo steward never uses p projection or reveals q outcomes; actual action validity checked by store',async()=>{
  const p=structuredClone(view),q=structuredClone(view);q.world.actor.id='q';q.world.actor.name='SECRET-Q';p.pending=null;
  const actions=[];
  const store={view:actor=>structuredClone(actor==='p'?p:q),preview:()=>({ok:true,duration:3}),submit:(aid,act,_rev,id)=>{
    actions.push([aid,act]);if(aid==='p')p.pending={dueDay:p.day+3,requestId:id};else{p.day+=3;p.pending=null;}return {ok:true,receipt:aid==='p'?{revision:4}:{name:'SECRET-Q'}};
  }};
  const s=new Session(store,{idFactory:()=>String(actions.length)});await s.propose('descansar 3 dias');
  const r=await s.confirm('SIM');assert.deepEqual(actions.map(x=>x[0]),['p','q']);assert.equal(r.companionDecisions,1);
  assert.ok(!JSON.stringify(r).includes('SECRET-Q'));assert.throws(()=>s.switchActor('q'));assert.equal(companionChoices(q,2)[0].kind,'rest');
});
test('display uses actual scene values and strips untrusted terminal controls',()=>{
  assert.match(scene(view),/DIA 22/);assert.match(scene(view),/Lin Qiao/);assert.match(scene(view),/moedas: 19/);
  assert.match(journal(view),/Nenhum resultado recente/);assert.equal(safeLine('\x1b[31mfoo\x00'),' [31mfoo ');
});
test('a committed player decision is not falsely reported unconfirmed when auxiliary stewardship fails', async()=>{
 const p=structuredClone(view),q=structuredClone(view);p.pending=null;q.world.actor.id='q';
 const s=new Session({view:a=>a==='p'?p:q,preview:()=>({ok:true,duration:1}),submit:(a,_act,_rev,id)=>{
   if(a==='q')throw Error('fault after player commit');
   p.pending={dueDay:p.day+1,requestId:id};return {ok:true,receipt:{revision:4,day:p.day}};
 }},{idFactory:()=>'request'});
 await s.propose('descansar por 1 dia');
 const r=await s.confirm('SIM');
 assert.equal(r.status,'salvo');assert.match(r.stopped,/Sua decisão foi gravada/);
});

test('optional local-model transport receives only projected actor and cannot auto-commit',async()=>{
  assert.throws(()=>createAdapter({provider:'ollama',baseUrl:'https://example.com',model:'fixture'}),/Non-loopback/);
  let calls=0,submitted=0;
  const model=createAdapter({provider:'ollama',baseUrl:'http://127.0.0.1:11434',model:'fixture',maxInputBytes:262144,fetchImpl:async(url,request)=>{
    calls++;assert.equal(new URL(url).pathname,'/api/chat');
    const body=JSON.parse(request.body),message=JSON.parse(body.messages.at(-1).content);
    assert.equal(message.projection.world.actor.id,'p');assert.ok(!JSON.stringify(body).includes('SECRET-Q'));
    const content=JSON.stringify({mode:'action',action:{kind:'rest',days:2},fields:[]});
    return new Response(JSON.stringify({done:true,done_reason:'stop',message:{content}}));
  }});
  const store={view:actor=>{if(actor!=='p')throw Error('SECRET-Q');return view},preview:()=>({ok:true,duration:2}),submit:()=>{submitted++;return {ok:true,receipt:{revision:4}}}};
  const s=new Session(store,{mode:'dupla',model});const r=await s.propose('Respirar um pouco e cuidar da saúde');
  assert.equal(calls,1);assert.equal(r.status,'proposta');assert.equal(submitted,0);
  await s.confirm('SIM');assert.equal(submitted,1);
});

test('recorded-result narration distinguishes exam reservation, mentorship and actual delivery from completion claims',()=>{
 const o=(kind,result)=>outcome({startDay:100,endDay:102,kind,ok:true,result});
 assert.match(o('take-exam',{type:'exam-passed',application:'a1',attendedDays:2,result:{score:7,threshold:6}}),/aprovado.*2 dia.*7.*6/);
 assert.match(o('grant-admission',{type:'seat-granted',seat:'s1',application:'a1'}),/aceitação do candidato ainda é necessária/);
 assert.match(o('request-mentor',{type:'mentor-offered',teacher:'m1',offer:'o1',days:7,coinPerDay:3}),/Estudo ainda não começou/);
 assert.match(o('accept-mentor',{type:'mentorship-completed',mentor:'m1',skill:'craft',days:7,coinPaid:21,learned:false}),/21 moedas pagas.*Sem ganho de nível/);
 assert.match(o('plan-descendant',{type:'descendant-planned',gestation:'g1',offer:'o1',dueDay:370}),/não nascimento garantido/);
 assert.match(o('dispatch-courier',{type:'courier-dispatched',job:'j1',shipTo:'site1',posting:2,cargo:{food:3},nominalDays:4,deadline:110}),/Entrega não confirmada/);
 assert.match(o('offer-compact',{type:'compact-offered',compact:'c1',resource:'food',amountPerInstitution:2,months:3,expiresAt:114}),/Aguarda resposta/);
});

test('child companion lives under projected household support, never attempts invented adult work',()=>{
 const v=structuredClone(view);v.world.age=4;v.world.actor.traits.familySupport=true;
 assert.deepEqual(companionChoices(v,15),[{kind:'rest',days:7}]);
 v.world.actor.traits.familySupport=false;assert.deepEqual(companionChoices(v,7),[]);
});

test('physical courier requires explicit deadline and legacy instant send is not offered',async()=>{
 const p=parseIntent('enviar carta para Lin Bo em até 30 dias: Até breve!',view);
 assert.deepEqual(p.action,{kind:'dispatch-courier',target:'p-father',deadlineDays:30,text:'Até breve!'});
 assert.equal(parseIntent('enviar carta para Lin Bo: oi',view).mode,'clarify');
 const s=new Session({view:()=>view,preview:()=>{throw Error('legacy should not reach preview')}},{mode:'dupla'});
 const r=await s.propose(':ação {"kind":"send","target":"p-father","text":"oi"}');
 assert.ok(['recusado','não alterado'].includes(r.status));
});

test('lost acknowledgement retrieves the original idempotent request even after revision advances',async()=>{
 let rev=3,calls=0;
 const store={view:()=>({...view,revision:rev}),preview:()=>({ok:true,duration:1}),submit:(actor,action,expected,id)=>{
   calls++;assert.equal(id,'same-id');assert.equal(expected,3);
   if(calls===1){rev=4;throw Error('lost acknowledgement');}
   return {ok:true,replayed:true,receipt:{revision:4,actor}};
 }};
 const s=new Session(store,{mode:'dupla',idFactory:()=> 'same-id'});
 await s.propose('descansar 1 dia');
 await assert.rejects(()=>s.confirm('SIM'),/lost acknowledgement/);
 assert.match((await s.propose('descansar 1 dia')).reason,/resultado anterior é incerto/i);
 assert.throws(()=>s.cancel(),/cancelar não garante/);
 assert.equal((await s.confirm('SIM')).status,'recuperado');assert.equal(calls,2);
});
test('model proposal generated from stale projection cannot be presented',async()=>{
 let rev=3;
 const model={generate:async()=>{rev=4;return {mode:'action',action:{kind:'rest',days:1},fields:[]};}};
 const s=new Session({view:()=>({...view,revision:rev}),preview:()=>({ok:true,duration:1})},{mode:'dupla',model});
 assert.match((await s.propose('Quero descansar à sombra enquanto penso')).reason,/estado mudou/);
 await assert.rejects(s.confirm('SIM'),/Nenhuma proposta/);
});
test('durable own completion receipt suffices when post-commit view cannot be read',()=>{
 const output=result({status:'salvo',requestId:'req',receipt:{day:23,revision:4,completedOwn:[{requestId:'req',actor:'p',kind:'rest',startDay:22,endDay:23,ok:true,result:{type:'rested',days:1,energy:70,hp:100}}]}});
 assert.match(output,/Descansou 1 dia/);assert.doesNotMatch(output,/Nenhuma conclusão/);
});
