import test from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
import {createCampaign} from './engine/integral-engine.mjs';import {createWorld} from './engine/integral-world.mjs';
import {ensureActorSite,hubSiteId,siteFor} from './engine/integral-locality.mjs';import {initSociety} from './engine/integral-society.mjs';
import {openStore} from './store.mjs';import {parseIntent} from './session.mjs';import {referencesVisible} from './master-intents.mjs';
import {geoObservation,geoPreviewText,geoOutcome,restrictionText,geoSceneHint} from './geopolitical-presentation.mjs';
const cli=fileURLToPath(new URL('./play.mjs',import.meta.url));
function play(db,input,flags){const r=spawnSync(process.execPath,[cli,'--save',db,...flags],{input:input.join('\n')+'\n',encoding:'utf8',timeout:240000,maxBuffer:16*1024*1024});assert.ifError(r.error);assert.equal(r.status,0,r.stderr);return r.stdout;}
function preparedArrival(){
 const s=createWorld({seed:23,genre:'xianxia'}),edge=s.routes['gate-0-1'];initSociety(s);
 const move=(a,region)=>{a.region=region;ensureActorSite(s,a,hubSiteId(region));};
 for(const a of [s.actors.p,s.actors.q]){
  const home=s.locality.sites[a.traits.homeSite];home.cohorts.child--;home.cohorts.adult++;a.traits.cohort='adult';a.bornAt=-25*365;a.traits.profession='artisan';a.traits.familySupport=false;a.skills.cultivation=3;a.rank=a.id==='p'?3:1;move(a,edge.from);
  const site=siteFor(s,a);for(const [k,n] of Object.entries({food:6000,water:6000,coin:400,essence:100,materials:100})){assert.ok(site.stock[k]>=n);site.stock[k]-=n;a.inventory[k]+=n;}
 }
 const origin=s.actors[s.society.institutions['government-'+s.regions[edge.from].polity].leader];move(origin,edge.from);s.society.relations[origin.id+':p']=s.society.relations['p:'+origin.id]=35;
 const g=createCampaign({world:s,ruleset:'integrated',wideLedger:true,geopolitics:true,prologueYears:0}),p=g.controller('p'),q=g.controller('q');let n=0;
 const submit=(c,x)=>{const pre=c.preview(x);assert.ok(pre.ok,JSON.stringify({x,pre}));const r=c.submit(x,c.view().revision,'geo-ui-boundary-'+(++n));assert.ok(r.ok,r.reason);return r;};
 function act(x){submit(p,x);while(p.view().pending){assert.ok(q.view().needsDecision);submit(q,{kind:'live',days:p.view().pending.dueDay-g.summary().day});}return p.view().recentOutcomes.at(-1).result;}
 // Prepared adults, rank and origin trust are premises. Contact, survey,
 // permission, awakening, crossing, witness and inspection happen in engine.
 act({kind:'talk',target:'q',topic:'Correspondência durante minha travessia'});act({kind:'survey-gate',gate:edge.id});act({kind:'gate-permit',gate:edge.id});act({kind:'open-gate',gate:edge.id});
 const gate=p.view().logistics.gates[0];if(!gate.open)act({kind:'live',days:gate.calendar.nextOpenDay-g.summary().day});
 act({kind:'travel',to:hubSiteId(edge.to)});
 const incident=p.view().geopolitics.incidents[0];assert.ok(incident&&incident.kind==='unverified-arrival'&&incident.clan===null);
 for(let i=0;i<30&&p.view().geopolitics.incidents[0].status!=='inspection';i++)act({kind:'live',days:1});
 assert.equal(p.view().geopolitics.incidents[0].status,'inspection');assert.equal(q.view().geopolitics.incidents.length,0);
 assert.ok(p.preview({kind:'geo-dispatch-report',incident:incident.id,target:'q',deadlineDays:2500}).ok);
 return {g,incident,edge};
}
test('actual SQLite terminal: witnessed notable arrival, authority refusal, own border consent, physical report and stale remote receipt',{timeout:300000,skip:process.platform==='win32'||Number(process.versions.node.split('.')[0])<24},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cultivacao-geo-ui-')),db=path.join(dir,'rpg.sqlite'),raw=path.join(dir,'initial.json');
 try{
  const {g,incident}=preparedArrival(),id=incident.id,day=g.summary().day;fs.writeFileSync(raw,g.saveJSON(),{mode:0o600});
  const out=play(db,[':ator q','ver notícias políticas','viver por 30 dias','SIM',':ator p','ver geopolítica','inspecionar chegada '+id,'SIM','responder à inspeção geo-incident-999 com cumprir','SIM','responder à inspeção '+id+' com cumprir',':cancelar','SIM','responder à inspeção '+id+' com cumprir','SIM','enviar relato geopolítico '+id+' para Shen Lian em até 2500 dias','SIM','ver geopolítica',':sair'],['--new','--import-from',raw,'--modo','dupla','--geopolitics','--wide-ledger']);
  assert.match(out,/Nenhuma ocorrência geopolítica observada ou recebida/);assert.match(out,/notável sem credencial confirmada/);assert.match(out,/não se presume hostilidade ou título/);assert.match(out,/recusado: Inspeção exige autoridade competente/);assert.match(out,/Não consegui identificar a ocorrência/);assert.match(out,/Proposta cancelada/);assert.match(out,/Termos: admissão pelo governo local.*5 moedas/);assert.match(out,/Resposta cumprir registrada/);assert.match(out,/Recepção ainda não confirmada/);
  let s=await openStore({path:db,resumeOnly:true}),p=s.view('p'),q=s.view('q');const sent=p.geopolitics.reports[0];assert.ok(sent);assert.equal(p.day,day+2);assert.equal(p.geopolitics.incidents[0].status,'admitted');assert.equal(p.geopolitics.incidents[0].clan,null);assert.equal(p.recentOutcomes.filter(o=>o.kind==='geo-answer-border').length,1);assert.equal(q.geopolitics.incidents.length,0);assert.equal(q.geopolitics.reports.length,0);assert.equal(sent.status,'dispatched-as-known');s.close();
  const cold=play(db,['ver notícias políticas',':ator p','ver notícias políticas',':sair'],['--resume','--modo','dupla','--actor','q']);assert.match(cold,/Nenhuma ocorrência geopolítica observada ou recebida/);assert.match(cold,/enviado; recepção não confirmada pelo remetente/);
  s=await openStore({path:db,resumeOnly:true});assert.deepEqual(s.view('p'),p);assert.deepEqual(s.view('q'),q);s.close();
  // Physical mail crosses the actual gate calendar while two controllers
  // advance. Recipient is interrupted on delivery; no instantaneous news.
  const delivered=play(db,['viver por 2000 dias','SIM',':ator q','viver por 2000 dias','SIM','ver notícias políticas',':sair'],['--resume','--modo','dupla','--actor','p']);
  assert.match(delivered,/Estado conhecido \(pode ter mudado\) no dia/);assert.match(delivered,/Recebido dia/);
  s=await openStore({path:db,resumeOnly:true});const received=s.view('q').geopolitics.reports[0];assert.equal(received.status,'delivered');assert.ok(received.deliveredAt>sent.dispatchedAt);assert.equal(received.snapshot.asOf,sent.snapshot.asOf);assert.deepEqual(received.snapshot,sent.snapshot);assert.equal(s.view('q').geopolitics.incidents[0].asOf,sent.snapshot.asOf);assert.equal(s.view('p').geopolitics.reports[0].status,'dispatched-as-known');
  console.log(JSON.stringify({arrival:incident.observedAt,inspected:day,dispatched:sent.dispatchedAt,received:received.deliveredAt,asOf:received.snapshot.asOf,exactColdResume:true,sourceNoDeliveryOmniscience:true}));s.close();
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('diplomatic parser and model references use only known IDs; route enum of admission unchanged',()=>{
 const v={world:{actor:{id:'p'},site:{id:'A'},routes:[{id:'road-1',name:'Estrada Oeste'}]},progression:{surveys:[{gate:'gate-1'}]},clans:{branches:[{id:'branch-1'}]},geopolitics:{incidents:[{id:'geo-incident-1',route:'gate-1'}],orders:[{id:'geo-order-1'}],credentials:[{id:'geo-credential-1'}],audiences:[{id:'geo-audience-1'}]},society:{contacts:{known:{name:'Aliado'}}}};
 const examples=[
 ['pedir credencial de visita para portal gate-1 pelo pavilhão branch-1',{kind:'geo-request-credential',gate:'gate-1',branch:'branch-1',purpose:'visit'}],
 ['aceitar credencial geo-credential-1',{kind:'geo-answer-credential',credential:'geo-credential-1',answer:'accept'}],
 ['restringir estrada road-1 por 30 dias devido à ocorrência geo-incident-1',{kind:'geo-impose-closure',incident:'geo-incident-1',route:'road-1',scope:'road',term:30}],
 ['mediar ocorrência geo-incident-1',{kind:'geo-clan-response',incident:'geo-incident-1',answer:'mediate'}],
 ['pedir audiência a Aliado sobre geo-incident-1 por 30 dias oferecendo 30 moedas por 5 comida e 5 água',{kind:'geo-request-audience',incident:'geo-incident-1',target:'known',coin:30,food:5,water:5,term:30}],
 ['aceitar audiência geo-audience-1',{kind:'geo-answer-audience',audience:'geo-audience-1',answer:'accept'}],
 ['enviar relato geopolítico geo-incident-1 para Aliado em até 365 dias',{kind:'geo-dispatch-report',incident:'geo-incident-1',target:'known',deadlineDays:365}]];
 for(const [phrase,x]of examples){assert.deepEqual(parseIntent(phrase,v),{mode:'action',action:x});assert.ok(referencesVisible(x,v));}
 assert.equal(parseIntent('responder à inspeção inexistente com cumprir',v).mode,'clarify');assert.equal(referencesVisible({kind:'geo-impose-closure',incident:'geo-incident-1',route:'hidden',scope:'road',term:30},v),false);
 assert.equal(referencesVisible({kind:'apply-admission',institution:'known',tier:'outer',route:'ceremony'},v),true);
});
test('human rendering distinguishes physical legal restriction, historical hearsay and non-authorization',()=>{
 const i={id:'geo-incident-1',kind:'border-arrival',site:'B',polity:'host',observedAt:2,asOf:3,visitorName:'Viajante',classification:'lawful-visitor',credential:{kind:'clan-charter',issuer:'council'},clan:'clan-1',status:'inspection',orders:[],clanResponses:[]};
 const out=geoObservation({incidents:[i],orders:[],credentials:[],reports:[{job:'courier-1',incident:i.id,status:'delivered',snapshot:i,dispatchedAt:4,deliveredAt:20}]},{id:'A'});
 assert.match(out,/Estado conhecido \(pode ter mudado\) no dia 3/);assert.match(out,/Recebido dia 20/);
 assert.doesNotMatch(out,/Observação local/);assert.match(restrictionText({restricted:true,restriction:{id:'order-1',endsAt:30}}),/restrição legal order-1 até dia 30/);
 assert.match(geoOutcome({type:'geo-credential-requested',credential:'c',issuer:'g',gate:'gate',purpose:'challenge'}),/não autoriza entrada nem duelo/);
 assert.match(geoPreviewText({kind:'geo-request-credential'},{termosDiplomaticos:{scope:'origin-identity',coin:10,governmentCoin:5,governmentMaterials:2}}),/Custo somente se/);
 for(const [kind,terms] of [['geo-answer-credential',{scope:'origin-identity',coin:0,governmentCoin:0,governmentMaterials:0,validityDays:365}],['geo-answer-audience',{scope:'host-branch-hospitality',coin:0,hostFood:0,hostWater:0,term:30}]]){
  const declined=geoPreviewText({kind,answer:'decline'},{termosDiplomaticos:terms});assert.match(declined,/não cria/);assert.match(declined,/Nenhum pagamento ou fornecimento previsto/);assert.doesNotMatch(declined,/Validade máxima|Prazo 30 dias/);
 }

});

// Optional actual long prepared scenario checkpoint, generated by the public
// bench-geopolitical-arrival script. Never committed; not an invented transfer.
const lawfulFixture=process.env.CULTIVACAO_GEO_UI_LAWFUL;
test('actual signed clan origin terminal: distinct authorities, material consent, local pledge, explicit termination and consensual challenge',{timeout:300000,skip:!lawfulFixture||process.platform==='win32'||Number(process.versions.node.split('.')[0])<24},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cultivacao-lawful-ui-')),db=path.join(dir,'rpg.sqlite'),raw=path.join(dir,'initial.json');
 try{
  const original=fs.readFileSync(lawfulFixture);fs.writeFileSync(raw,original,{mode:0o600});
  const g=createCampaign({saveJSON:original.toString('utf8')}),p0=g.controller('p').view(),q0=g.controller('q').view(),i=p0.geopolitics.incidents.find(x=>x.kind==='border-arrival'),qName=q0.world.actor.name;
  assert.ok(i?.credential);assert.equal(i.status,'inspection');assert.equal(p0.world.actor.site,q0.world.actor.site);
  const request='pedir audiência a '+qName+' sobre '+i.id+' por 30 dias oferecendo 30 moedas por 5 comida e 5 água';
  const out=play(db,['ver credenciais','responder à inspeção '+i.id+' com cumprir','SIM',':ator q','ver geopolítica','inspecionar chegada '+i.id,'SIM','mediar ocorrência '+i.id,'SIM',':ator p',request,'SIM',':ator q','viver por 1 dia','SIM','ver audiências',':ator p',':diario',':sair'],['--new','--import-from',raw,'--modo','dupla','--geopolitics','--wide-ledger']);
  assert.match(out,/Credencial registrada/);assert.match(out,/recusado: Inspeção exige autoridade competente/);assert.match(out,/não equivale a uma ordem governamental/);assert.match(out,/Transferência somente se o anfitrião competente aceitar/);assert.match(out,/nenhuma transferência ou pacto ainda comprovado/);assert.match(out,/Audiência geo-audience-1 aguarda sua resposta como anfitrião local/);
  let s=await openStore({path:db,resumeOnly:true}),p=s.view('p'),q=s.view('q'),a=p.geopolitics.audiences[0];assert.equal(a.status,'offered');assert.equal(a.receipt,undefined);assert.equal(p.geopolitics.orders.length,0);assert.equal(p.geopolitics.incidents[0].classification,'lawful-visitor');s.close();
  const second=play(db,['aceitar audiência '+a.id,'SIM',':ator q','aceitar audiência '+a.id,'SIM',':ator p','viver por 1 dia','SIM','ver audiências',':ator q',':diario',':ator p','propor rivalidade a '+qName+' em corpo','SIM',':ator q','encerrar audiência '+a.id,'SIM',':ator p','viver por 1 dia','SIM',':ator q',':diario',':ator p','propor rivalidade a '+qName+' em corpo','SIM',':ator q','viver por 1 dia','SIM','ver desafios',':ator p',':diario',':sair'],['--resume','--modo','dupla','--actor','p']);
  assert.match(second,/Só o anfitrião competente/);assert.match(second,/Visitante entregou 30 moedas e recebeu 5 comida e 5 água/);assert.match(second,/Compromisso local/);assert.match(second,/recusado:/);assert.match(second,/não inicia combate automático/);assert.match(second,/Nenhum combate ocorreu com a proposta/);assert.match(second,/Desafio rivalry-1 aguarda sua resposta/);
  s=await openStore({path:db,resumeOnly:true});p=s.view('p');q=s.view('q');const offer=q.progression.contests.find(c=>c.stake==='hostile'&&c.status==='offered');assert.ok(offer);assert.equal(p.geopolitics.audiences[0].status,'revoked');assert.equal(p.geopolitics.audiences[0].receipt.coin,30);assert.equal(p.recentOutcomes.some(o=>o.kind==='geo-answer-audience'),false);assert.ok(q.recentOutcomes.some(o=>o.kind==='geo-answer-audience'&&o.actor===q.world.actor.id));assert.equal(p.geopolitics.incidents.filter(x=>x.kind==='leader-harm').length,0);const hpBefore=[p.world.actor.hp,q.world.actor.hp];s.close();
  const last=play(db,['responder ao desafio '+offer.id+' com enfrentar',':cancelar','SIM','ver desafios','responder ao desafio '+offer.id+' com enfrentar','SIM',':ator p','viver por 1 dia','SIM','ver geopolítica',':diario',':ator q',':diario',':sair'],['--resume','--modo','dupla','--actor','q']);
  assert.match(last,/Aceitar confronto ficcional pode ferir ou matar/);assert.match(last,/Proposta cancelada/);assert.match(last,/Confronto consentido/);
  s=await openStore({path:db,resumeOnly:true});p=s.view('p');q=s.view('q');const harm=p.geopolitics.incidents.find(x=>x.kind==='leader-harm');assert.ok(harm);assert.equal(harm.classification,'consensual-duel');assert.equal(p.recentOutcomes.some(o=>o.kind==='respond-rivalry'),false);assert.ok(q.recentOutcomes.some(o=>o.kind==='respond-rivalry'&&o.actor===q.world.actor.id));assert.equal(p.geopolitics.orders.length,0);assert.notDeepEqual([p.world.actor.hp,q.world.actor.hp],hpBefore);assert.equal(p.world.actor.faction,p0.world.actor.faction);assert.equal(q.world.actor.faction,q0.world.actor.faction);s.close();assert.deepEqual(fs.readFileSync(lawfulFixture),original);
  console.log(JSON.stringify({initialDay:p0.day,day:p.day,credential:i.credential.id,audience:a.id,pledge:'explicitly ended',rivalry:offer.id,actualHarm:harm.classification,noOrders:true,sourceBytesPreserved:true}));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('actual lawful checkpoint refusal, protest, restricted road, mediation and authority de-escalation',{timeout:300000,skip:!lawfulFixture||process.platform==='win32'||Number(process.versions.node.split('.')[0])<24},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cultivacao-geo-refusal-')),db=path.join(dir,'rpg.sqlite'),raw=path.join(dir,'initial.json');
 try{
  const original=fs.readFileSync(lawfulFixture);fs.writeFileSync(raw,original,{mode:0o600});const g=createCampaign({saveJSON:original.toString('utf8')}),p0=g.controller('p').view(),q0=g.controller('q').view(),i=p0.geopolitics.incidents.find(x=>x.kind==='border-arrival');
  const first=play(db,['responder à inspeção '+i.id+' com recusar','SIM',':ator q','protestar ocorrência '+i.id,'SIM','ver geopolítica','viver por 1 dia','SIM',':ator p','viver por 1 dia','SIM','ver geopolítica',':ver',':diario',':ator q',':diario',':sair'],['--new','--import-from',raw,'--modo','dupla','--geopolitics','--wide-ledger']);
  assert.match(first,/Resposta recusar registrada/);assert.match(first,/obstrução registrada/);assert.match(first,/Clã .*registrou intenção de protestar/);assert.match(first,/restrição legal geo-order-/);
  let s=await openStore({path:db,resumeOnly:true}),p=s.view('p'),q=s.view('q'),order=q.geopolitics.orders.find(o=>o.status==='active');assert.ok(order);assert.equal(p.geopolitics.incidents[0].status,'obstructed');const blocked=q.world.routes.find(r=>r.restriction?.id===order.id);assert.ok(blocked);assert.equal(s.preview('q',{kind:'travel',to:blocked.toSite}).ok,false);s.close();
  const second=play(db,['revogar restrição '+order.id,'SIM','mediar ocorrência '+i.id,'SIM',':ator p','viver por 1 dia','SIM','responder à inspeção '+i.id+' com cumprir','SIM',':ator q','viver por 1 dia','SIM','viver por 1 dia','SIM',':ator p','viver por 1 dia','SIM','ver geopolítica',':ver',':ator q','ver geopolítica',':diario',':sair'],['--resume','--modo','dupla','--actor','q']);
  assert.match(second,/recusado: Revogação exige autoridade/);assert.match(second,/entrada admitida após mediação/);assert.match(second,new RegExp(order.id+':.*revogada'));
  s=await openStore({path:db,resumeOnly:true});p=s.view('p');q=s.view('q');assert.equal(p.geopolitics.incidents[0].status,'admitted-after-mediation');assert.equal(q.geopolitics.orders.find(o=>o.id===order.id).status,'revoked');assert.ok(s.preview('q',{kind:'travel',to:blocked.toSite}).ok);assert.equal(p.world.actor.faction,p0.world.actor.faction);assert.equal(q.world.actor.faction,q0.world.actor.faction);assert.deepEqual(fs.readFileSync(lawfulFixture),original);s.close();
  console.log(JSON.stringify({initialDay:p0.day,day:p.day,refusal:'obstructed',protest:true,order:order.id,mediation:'admitted-after-mediation',authorityRevoked:true,roadAccessibleAgain:true,noAutomaticWar:true}));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('actual host declines audience without material exchange or automatic challenge',{timeout:300000,skip:!lawfulFixture||process.platform==='win32'||Number(process.versions.node.split('.')[0])<24},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cultivacao-geo-decline-')),db=path.join(dir,'rpg.sqlite'),raw=path.join(dir,'initial.json');
 try{
  const source=fs.readFileSync(lawfulFixture);fs.writeFileSync(raw,source,{mode:0o600});const g=createCampaign({saveJSON:source.toString('utf8')}),p0=g.controller('p').view(),q0=g.controller('q').view(),i=p0.geopolitics.incidents.find(x=>x.kind==='border-arrival');
  const first=play(db,['responder à inspeção '+i.id+' com cumprir','SIM',':ator q','viver por 1 dia','SIM',':ator p','pedir audiência a '+q0.world.actor.name+' sobre '+i.id+' por 30 dias oferecendo 30 moedas por 5 comida e 5 água','SIM',':ator q','viver por 1 dia','SIM',':ator p',':diario',':sair'],['--new','--import-from',raw,'--modo','dupla','--geopolitics','--wide-ledger']);
  assert.match(first,/nenhuma transferência ou pacto ainda comprovado/);
  let s=await openStore({path:db,resumeOnly:true}),p=s.view('p'),q=s.view('q'),a=p.geopolitics.audiences[0];assert.equal(a.status,'offered');assert.equal(a.receipt,undefined);const beforeCoin=p.world.actor.inventory.coin;s.close();
  const second=play(db,['recusar audiência '+a.id,'SIM',':ator p','viver por 1 dia','SIM','ver audiências',':ator q',':diario',':sair'],['--resume','--modo','dupla','--actor','q']);
  assert.match(second,/Audiência .*: recusada/);assert.doesNotMatch(second,/Visitante entregou 30 moedas/);
  s=await openStore({path:db,resumeOnly:true});p=s.view('p');q=s.view('q');assert.equal(p.geopolitics.audiences[0].status,'declined');assert.equal(p.geopolitics.audiences[0].receipt,undefined);assert.equal(p.world.actor.inventory.coin,beforeCoin);assert.ok(s.preview('p',{kind:'offer-rivalry',target:q.world.actor.id,discipline:'body'}).ok);assert.equal(p.progression.contests.filter(c=>c.stake==='hostile').length,p0.progression.contests.filter(c=>c.stake==='hostile').length);assert.deepEqual(fs.readFileSync(lawfulFixture),source);s.close();
  console.log(JSON.stringify({initialDay:p0.day,day:p.day,audience:a.id,declined:true,visitorCoinUnchanged:true,noNewChallenge:true}));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('scene hints are only own incoming local nonexpired diplomacy, not remote or outbound private decisions',()=>{
 const v={day:20,world:{actor:{id:'q',alive:true},site:{id:'local'}},geopolitics:{incidents:[],credentials:[
  {id:'LOCAL-CREDENTIAL',issuer:'q',site:'local',status:'offered',expiresAt:25},
  {id:'REMOTE-CREDENTIAL',issuer:'q',site:'remote',status:'offered',expiresAt:25},
  {id:'OUTBOUND-CREDENTIAL',applicant:'q',issuer:'p',site:'local',status:'offered',expiresAt:25},
  {id:'EXPIRED-CREDENTIAL',issuer:'q',site:'local',status:'offered',expiresAt:19}],
  audiences:[{id:'LOCAL-AUDIENCE',host:'q',site:'local',status:'offered',expiresAt:25},
   {id:'REMOTE-AUDIENCE',host:'q',site:'remote',status:'offered',expiresAt:25},
   {id:'OUTBOUND-AUDIENCE',visitor:'q',host:'p',site:'local',status:'offered',expiresAt:25}]},
  progression:{contests:[{id:'LOCAL-RIVALRY',stake:'hostile',to:'q',site:'local',status:'offered',expiry:25},
   {id:'REMOTE-RIVALRY',stake:'hostile',to:'q',site:'remote',status:'offered',expiry:25},
   {id:'OUTBOUND-RIVALRY',stake:'hostile',from:'q',to:'p',site:'local',status:'offered',expiry:25}]}};
 const hint=geoSceneHint(v);for(const id of ['LOCAL-CREDENTIAL','LOCAL-AUDIENCE','LOCAL-RIVALRY'])assert.ok(hint.includes(id));
 assert.doesNotMatch(hint,/REMOTE-|OUTBOUND-|EXPIRED-/);
 assert.doesNotMatch(geoSceneHint({...v,world:{...v.world,site:null}}),/LOCAL-/);
 assert.doesNotMatch(geoSceneHint({...v,world:{...v.world,actor:{...v.world.actor,alive:false}}}),/LOCAL-/);
});
