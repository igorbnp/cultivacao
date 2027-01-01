// Exercita o produto real por HTTP e CDP; executa localmente com Chromium.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, writeFile, readdir, stat, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const evidence = await mkdtemp(join(tmpdir(), 'cultivacao-browser-'));
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.json':'application/json'};
const server = createServer(async (req,res) => {
  try {
    const path = resolve(root, '.' + decodeURIComponent(new URL(req.url,'http://localhost').pathname === '/' ? '/index.html' : new URL(req.url,'http://localhost').pathname));
    if (!path.startsWith(root + sep)) { res.writeHead(403).end(); return; }
    const bytes=await readFile(path);
    res.writeHead(200, {'Content-Type':mime[extname(path)] || 'application/octet-stream'});
    res.end(bytes);
  } catch { if(!res.headersSent)res.writeHead(404);res.end(); }
});
await new Promise(r => server.listen(0,'127.0.0.1',r));
const url = 'http://127.0.0.1:' + server.address().port + '/';
const chrome = spawn(process.env.CHROMIUM || 'chromium', [
  '--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update',
  '--remote-debugging-port=0','--user-data-dir='+join(evidence,'profile'),'about:blank'
],{stdio:'ignore'});
let ws;
const checks = [];
const errors = [];
const external = [];
let waiters = new Map(), nextId = 0, confirm = false;
function proof(name, condition=true) {assert.ok(condition,name); checks.push(name);}
async function until(fn, label, timeout=10000) {
  const end=Date.now()+timeout;
  while(Date.now()<end){ try{const result=await fn();if(result)return result;}catch{} await delay(50); }
  throw new Error('Tempo excedido: '+label);
}
try {
  const port = (await until(async()=>await readFile(join(evidence,'profile','DevToolsActivePort'),'utf8'),'porta CDP')).split('\n')[0];
  const pageInfo = (await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(p=>p.type==='page');
  ws = new WebSocket(pageInfo.webSocketDebuggerUrl);
  await new Promise((ok,no)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',no,{once:true});});
  ws.addEventListener('message',event=>{
    const m=JSON.parse(event.data);
    if(m.id){const p=waiters.get(m.id);if(p){waiters.delete(m.id);m.error?p.reject(new Error(m.error.message)):p.resolve(m.result);}}
    else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text+' '+(m.params.exceptionDetails.exception?.description||''));
    else if(m.method==='Network.requestWillBeSent'){
      const u=m.params.request.url;
      if(!u.startsWith(url)&&!u.startsWith('data:')&&!u.startsWith('blob:')&&u!=='about:blank')external.push(u);
    } else if(m.method==='Page.javascriptDialogOpening'){
      void send('Page.handleJavaScriptDialog',{accept:confirm}).catch(e=>errors.push(e.message));
    }
  });
  function send(method,params={}){const id=++nextId;return new Promise((resolve,reject)=>{waiters.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});}
  async function js(expression){const o=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(o.exceptionDetails)throw new Error(o.exceptionDetails.exception?.description||o.exceptionDetails.text);return o.result.value;}
  async function viewport(width,height){await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await delay(100);}
  async function shot(name){const p=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(join(evidence,name+'.png'),Buffer.from(p.data,'base64'));}
  async function click(selector){
    await js(`document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({block:'center',behavior:'instant'})`);
    await delay(180);
    const p=await js(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e||e.disabled||e.hidden)return null;const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;const hit=document.elementFromPoint(x,y);return r.width&&r.height?{x,y,hit:hit?.outerHTML.slice(0,180),correct:hit===e||e.contains(hit)}:null})()`);
    assert.ok(p,'controle alcançável '+selector);
    assert.ok(p.correct,'interceptação de clique '+selector+' '+JSON.stringify(p));
    delete p.hit;delete p.correct;
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',...p});
    await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...p});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...p});
    await delay(120);
  }
  const saved=()=>js("localStorage.getItem('cultivacao.save.v1')");
  const title=()=>js("document.getElementById('year-title').textContent");
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('DOM.enable');
  await send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:evidence});
  await viewport(1440,900);
  await send('Page.navigate',{url});
  await until(()=>js("document.querySelector('#world-seed')?.value"),'inicialização');
  proof('onboarding visível',await js("!document.querySelector('#onboarding').hidden"));
  await click('#random-seed');
  proof('sortear produz inteiro válido',await js("Number.isInteger(Number(document.querySelector('#world-seed').value))"));
  await click('.tutorial summary');
  proof('tutorial abre',await js("document.querySelector('.tutorial').open"));
  await click('.tutorial summary');
  await shot('01-inicio-1440');
  await js("document.querySelector('#character-name').value='Lin de Teste'; document.querySelector('#world-seed').value='42'");
  await click('#start-form button[type=submit]');
  await until(()=>js("!document.querySelector('#game-shell').hidden"),'iniciar jogo');
  proof('nome da jornada',await js("document.querySelector('#player-name').textContent==='Lin de Teste'"));
  const firstSave=await saved();
  proof('save automático inicial',typeof firstSave==='string'&&firstSave.length>20);
  const actions=await js("Array.from(document.querySelectorAll('[data-action-id]:not(:disabled)')).map(b=>({id:b.dataset.actionId,label:b.innerText}))");
  const meditate=actions.find(a=>/medit|cultiv|absorv|respir/i.test(a.label))||actions[0];
  assert.ok(meditate,'ação disponível');
  const actionSelector='[data-action-id="'+meditate.id+'"]';
  await click(actionSelector);
  await shot('02-pos-acao');
  proof('ação de jogador altera save '+meditate.id+' '+(await js("document.querySelector('#feedback').textContent")),firstSave!==await saved());
  proof('ação retorna mensagem',await js("!document.querySelector('#feedback').hidden && !document.querySelector('#feedback').classList.contains('feedback-error')"));
  await js("document.querySelector('[data-action-id='+JSON.stringify('meditate:1')+']').focus()");
  await delay(180);
  proof('botão alcança foco de teclado',await js("document.activeElement?.dataset.actionId==='meditate:1'"));
  const beforeKeyboard=await saved();
  await send('Page.bringToFront');
  await send('Input.dispatchKeyEvent',{type:'rawKeyDown',key:' ',code:'Space',windowsVirtualKeyCode:32,nativeVirtualKeyCode:32});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space',windowsVirtualKeyCode:32,nativeVirtualKeyCode:32});
  await delay(280);
  proof('ação focada responde ao teclado '+await js("document.querySelector('#feedback').textContent"),await saved()!==beforeKeyboard);
  const progressed=await saved(), progressedYear=await title();
  await js("window.scrollTo(0,0)");
  await shot('02-jogo-1440');
  for (const [w,h] of [[768,1024],[375,812]]){
    await viewport(w,h);await js("window.scrollTo(0,0)");
    proof('sem rolagem horizontal em '+w,await js('document.documentElement.scrollWidth<=innerWidth+1'));
    await shot('03-jogo-'+w);
    await click('.section-nav a[href="#world-panel"]');
    await delay(650);
    proof('atlas acessível em '+w,await js("(()=>{const r=document.querySelector('#world-panel').getBoundingClientRect();return r.top>=-2&&r.top<innerHeight-60})()"));
    await shot('04-atlas-'+w);
    await click('.section-nav a[href="#actions-panel"]');
    await delay(650);
    proof('decisões acessíveis em '+w,await js("(()=>{const r=document.querySelector('#actions-panel').getBoundingClientRect();return r.top>=-2&&r.top<innerHeight-60})()"));
    await shot('05-acoes-'+w);
  }
  await viewport(1440,900);
  for(const id of ['player-panel','actions-panel','world-panel','chronicle-panel','inventory-panel','sects-panel']){
    await click('.section-nav a[href="#'+id+'"]');
    proof('navegação '+id,await js('location.hash==='+JSON.stringify('#'+id)));
  }
  await js("(()=>{window.scrollTo(0,0);const s=document.querySelector('#text-scale');s.value='large';s.dispatchEvent(new Event('change',{bubbles:true}))})()");
  proof('modo texto ampliado',await js("document.documentElement.dataset.textScale==='large'"));
  await shot('06-texto-maior');
  await js("(()=>{const s=document.querySelector('#text-scale');s.value='normal';s.dispatchEvent(new Event('change',{bubbles:true}))})()");
  await click('#export-save');
  const jsonFile=await until(async()=>{ const x=(await readdir(evidence)).find(x=>/^cultivacao-.*\.json$/.test(x));if(x&&((await stat(join(evidence,x))).size>20))return join(evidence,x); },'download real');
  proof('exportação idêntica ao save',await readFile(jsonFile,'utf8')===progressed);
  const invalid=join(evidence,'invalid.json');await writeFile(invalid,'{"version":"impossível"}');
  async function upload(file){
    const doc=await send('DOM.getDocument');const node=await send('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'#save-input'});await send('DOM.setFileInputFiles',{nodeId:node.nodeId,files:[file]});await delay(300);
  }
  await upload(invalid);
  proof('importação inválida preserva save',await saved()===progressed);
  proof('importação inválida sinalizada',await js("document.querySelector('#feedback').textContent.includes('recusada')"));
  confirm=false;await click('#new-life');
  proof('cancelar nova jornada preserva jogo',await js("!document.querySelector('#game-shell').hidden"));
  confirm=true;await click('#new-life');
  proof('nova jornada abre início com save anterior intacto',await js("!document.querySelector('#onboarding').hidden")&&await saved()===progressed);
  await upload(jsonFile);
  await until(()=>js("!document.querySelector('#game-shell').hidden"),'importação válida');
  proof('importação válida restaura ano',await title()===progressedYear);
  await send('Page.reload');
  await until(()=>js("!document.querySelector('#game-shell').hidden && document.querySelector('#player-name').textContent==='Lin de Teste'"),'reload');
  proof('reload preserva progresso',await title()===progressedYear&&await saved()===progressed);

  // Trajeto longo via cliques reais: o oráculo lê apenas o save sintético,
  // escolhe uma ação disponível, sem editar estado ou chamar act diretamente.
  const view=()=>js("import('./src/game.mjs').then(m=>m.getView(m.deserialize(localStorage.getItem('cultivacao.save.v1'))))");
  const trace=[];
  async function take(id){
    const v=await view();
    const action=v.actions.find(a=>a.id===id);
    assert.ok(action?.enabled,'ação bloqueada '+id+' '+action?.reason);
    const before=await saved(), selector='[data-action-id='+JSON.stringify(id)+']';
    const group=await js(`(()=>{const d=document.querySelector(${JSON.stringify(selector)})?.closest('details[data-group]');return d&&!d.open?d.dataset.group:null})()`);
    if(group)await click('details[data-group='+JSON.stringify(group)+'] > summary');
    await click(selector);
    assert.notEqual(await saved(),before,'sem efeito pela interface: '+id+' '+await js("document.querySelector('#feedback').textContent"));
    trace.push(id);
    const next=await view();
    assert.ok(!next.dead,'morte durante trajeto '+id);
    return next;
  }
  async function earn(amount){
    for(let i=0;i<100;i++){if((await view()).player.stones>=amount)return;await take('work');}
    throw new Error('economia indisponível');
  }
  async function alignRealm(){
    const v=await view(),r=v.regions.find(x=>x.current),tier=v.player.stageIndex>=9?2:v.player.stageIndex>=6?1:0;
    if(r.realm<tier){
      await earn(25);
      const dest=(await view()).regions.find(x=>x.realm===tier&&x.path!=='xuanhuan'&&x.reachable);
      assert.ok(dest,'região do novo plano inacessível');
      await take('travel:'+dest.id);
    }
  }
  async function stageTo(goal){
    for(let turns=0;turns<100;turns++){
      await alignRealm();
      const v=await view();
      if(v.player.stageIndex>=goal)return;
      if(v.actions.some(a=>a.id==='prepare'&&a.enabled)){await take('prepare');continue;}
      if(v.actions.some(a=>a.id==='breakthrough'&&a.enabled)){await take('breakthrough');continue;}
      const a=v.actions.filter(a=>a.id.startsWith('meditate:')&&a.enabled).at(-1);
      assert.ok(a,'meditação indisponível');await take(a.id);
    }
    throw new Error('progressão travada');
  }
  await stageTo(2);
  await earn(260);await take('found-sect');await take('disciple');
  await stageTo(5);await earn(42);await take('technique:learn:lotus');await take('path-xuanhuan');await earn(350);
  for(let i=0;i<3;i++)await take('study-law');
  await take('form-domain');await stageTo(10);await take('meditate:10000000');
  let ancient=await view();
  proof('jornada real via UI passa 10 milhões de anos',ancient.year>=10_000_000&&!ancient.dead&&ancient.player.path==='Xuanhuan');
  proof('via Xuanhuan mantém leis e domínio',ancient.player.laws>=3&&ancient.player.domain>=1);
  const ownRuin=ancient.ruins.find(r=>r.playerFounded&&r.description.includes('Lin de Teste'));
  proof('ruína de sua linhagem ainda acessível no atlas',Boolean(ownRuin));
  if(ancient.regions.find(r=>r.current).id!==ownRuin.regionId){
    await earn(25);await take('travel:'+ownRuin.regionId);
  }
  await take('visit-ruin:'+ownRuin.id);
  proof('visita real à ruína da seita original',(await view()).ruins.some(r=>r.id===ownRuin.id&&r.visited&&r.lineage.length));
  const cosmic=(await view()).regions.find(r=>r.path==='xuanhuan'&&r.realm===2);
  await earn(25);await take('travel:'+cosmic.id);
  ancient=await view();
  proof('região Xuanhuan exclusiva visitada',ancient.regions.some(r=>r.id===cosmic.id&&r.current));
  proof('arquivo histórico de eras exposto na UI',ancient.historyArchive.length>0&&await js("!document.querySelector('#history-archive').hidden && document.querySelector('#archive-list').children.length>0"));
  await click('#history-archive summary');
  proof('resumos antigos consultáveis com clique',await js("document.querySelector('#history-archive').open"));
  await shot('08-arquivo-eras');
  proof('mapa real contém a posição atual',await js("document.querySelectorAll('.map-node.current').length===1"));
  await viewport(1440,900);await js("window.scrollTo({top:0,behavior:'instant'})");await delay(250);await shot('07-era-milionaria');
  const ancientSave=await saved(),ancientTitle=await title();
  await send('Page.reload');
  await until(()=>js("!document.querySelector('#game-shell').hidden"),'reload era antiga');
  proof('save real mantém era milionária após reload',await saved()===ancientSave&&await title()===ancientTitle);
  console.log('jornada UI '+JSON.stringify({actions:trace.length,year:ancient.year,bytes:Buffer.byteLength(ancientSave),path:ancient.player.path,archived:ancient.historyArchive.length}));

  proof('nenhum erro de página',errors.length===0);
  proof('nenhuma solicitação externa do app',external.length===0);
  console.log(JSON.stringify({result:'PASSOU',checks:checks.length,evidence,actionsAtStart:actions.map(a=>a.id),errors,external},null,2));
}catch(e){console.error(JSON.stringify({result:'FALHOU',checks:checks.length,evidence,error:String(e),errors,external},null,2));process.exitCode=1;}
finally{ws?.close();chrome.kill('SIGTERM');await new Promise(r=>server.close(r));}
