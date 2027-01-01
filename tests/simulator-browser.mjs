// Black-box browser acceptance for the 0.2 spatial simulator.
// Node 22+ with WebSocket, Chromium executable (CHROMIUM may override its name).
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile, readdir, stat, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
const evidence=await mkdtemp(join(tmpdir(),'cultivacao-controls-'));
const profile=join(evidence,'profile'), reviews=[], sockets=[];
const mime={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json'};
const server=createServer(async(req,res)=>{
  try {
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const file=resolve(root,'.'+(pathname==='/'||pathname==='/simulator/'?'/simulator/index.html':pathname));
    if(!file.startsWith(root+sep)){res.writeHead(403).end();return;}
    const bytes=await readFile(file);
    res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(bytes);
  }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port+'/';
const url=origin+'simulator/';
const chrome=spawn(process.env.CHROMIUM||'chromium', [
 '--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update',
 '--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'
],{stdio:'ignore'});
chrome.on('error',e=>console.error('Falha ao iniciar Chromium:',e.message));
function check(name,condition=true){assert.ok(condition,name);reviews.push(name);console.log('PASS',name);}
async function until(fn,label,timeout=10000){
  const end=Date.now()+timeout;
  while(Date.now()<end){try{const r=await fn();if(r)return r;}catch{}await delay(50);}
  throw new Error('Tempo excedido: '+label);
}
class CDP{
  constructor(address){
    this.ws=new WebSocket(address);sockets.push(this);
    this.id=0;this.pending=new Map();this.errors=[];this.external=[];this.dialogs=[];this.confirm=false;this.trace=[];
    this.ws.addEventListener('message',e=>{
      const m=JSON.parse(e.data);
      if(m.id){const p=this.pending.get(m.id);if(p){this.pending.delete(m.id);m.error?p.reject(new Error(m.error.message)):p.resolve(m.result);}}
      else if(m.method==='Runtime.exceptionThrown')this.errors.push(m.params.exceptionDetails.text+' '+(m.params.exceptionDetails.exception?.description||''));
      else if(m.method==='Network.requestWillBeSent'){
        const u=m.params.request.url;
        if(!u.startsWith(origin)&&!u.startsWith('data:')&&!u.startsWith('blob:')&&u!=='about:blank')this.external.push(u);
      }else if(m.method==='Page.javascriptDialogOpening'){
        this.dialogs.push(m.params.message);
        void this.send('Page.handleJavaScriptDialog',{accept:this.confirm}).catch(e=>this.errors.push(e.message));
      }
    });
    this.ready=new Promise((r,j)=>{this.ws.addEventListener('open',r,{once:true});this.ws.addEventListener('error',j,{once:true});});
  }
  send(method,params={}){const id=++this.id;return new Promise((r,j)=>{this.pending.set(id,{resolve:r,reject:j});this.ws.send(JSON.stringify({id,method,params}));});}
  async eval(expression){const o=await this.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(o.exceptionDetails)throw new Error(o.exceptionDetails.exception?.description||o.exceptionDetails.text);return o.result.value;}
  async click(selector){
    await this.eval('document.querySelector('+JSON.stringify(selector)+')?.scrollIntoView({block:"center",behavior:"instant"})');
    await delay(80);
    const p=await this.eval(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e||e.disabled)return null;const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);return {x,y,visible:r.width>0&&r.height>0,correct:hit===e||e.contains(hit),hit:hit?.outerHTML.slice(0,180)}})()`);
    assert.ok(p?.visible&&p.correct,selector+' inacessível: '+JSON.stringify(p));const {x,y}=p;
    await this.send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});
    await this.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x,y});
    await this.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x,y});
    await delay(80);
  }
  saved(){return this.eval("localStorage.getItem('cultivacao.sim.v2')");}
  view(){return this.eval("JSON.parse(localStorage.getItem('cultivacao.sim.v2'))");}
  async key(key,code,vk){
    await this.send('Page.bringToFront');
    await this.send('Input.dispatchKeyEvent',{type:'rawKeyDown',key,code,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk});
    if(key==='Enter')await this.send('Input.dispatchKeyEvent',{type:'char',key,code,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk,text:'\r',unmodifiedText:'\r'});
    await this.send('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk});
    await delay(140);
  }
  async viewport(width,height){await this.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await delay(100);}
  async shot(name){const p=await this.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(join(evidence,name+'.png'),Buffer.from(p.data,'base64'));}
  async upload(file){
    const doc=await this.send('DOM.getDocument');
    const node=await this.send('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'#save-input'});
    await this.send('DOM.setFileInputFiles',{nodeId:node.nodeId,files:[file]});await delay(220);
  }
}

const getPlayer=s=>s.actors.find(a=>a.id==='player');
const job=s=>getPlayer(s).job;
const site=(s,id)=>s.world.sites.find(x=>x.id===id);
const event=(s,type)=>s.events.some(e=>e.kind==='job-complete'&&e.actorId==='player'&&e.type===type);
const positions=s=>s.actors.filter(a=>a.id!=='player'&&a.alive).map(a=>a.id+':'+a.x+','+a.y).join('|');
async function canvasClick(c,x,y){
  const p=await c.eval(`(()=>{const can=document.querySelector('#map-canvas');can.scrollIntoView({block:'center',behavior:'instant'});const r=can.getBoundingClientRect(),s=JSON.parse(localStorage.getItem('cultivacao.sim.v2')),z=Math.min(r.width/s.world.width,r.height/s.world.height);return{x:r.left+(r.width-s.world.width*z)/2+(${x}+.5)*z,y:r.top+(r.height-s.world.height*z)/2+(${y}+.5)*z}})()`);
  await c.send('Input.dispatchMouseEvent',{type:'mouseMoved',...p});await c.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...p});await c.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...p});await delay(120);
}
async function select(c,type,id){
  await c.eval(`(()=>{const e=document.querySelector('#map-target');e.value=${JSON.stringify(type+':'+id)};e.dispatchEvent(new Event('change',{bubbles:true}))})()`);
}
async function start(c,profile,seed=42){
  await c.eval(`(()=>{document.querySelector('[name=profile][value='+JSON.stringify(${JSON.stringify(profile)})+']').click();document.querySelector('#character-name').value='Jade <b>literal</b>';document.querySelector('#world-seed').value=${seed}})()`);
  await c.click('#start-form [type=submit]');await until(()=>c.saved(),'início');await delay(180);
}
try{
  const [port,wsPath]=(await until(()=>readFile(join(profile,'DevToolsActivePort'),'utf8'),'porta CDP')).trim().split('\n');
  const browser=new CDP('ws://127.0.0.1:'+port+wsPath);await browser.ready;
  await browser.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:evidence,eventsEnabled:true});
  const target=await(await fetch('http://127.0.0.1:'+port+'/json/new?about:blank',{method:'PUT'})).json();
  const c=new CDP(target.webSocketDebuggerUrl);await c.ready;
  for(const domain of ['Page','Runtime','Network','DOM'])await c.send(domain+'.enable');
  await c.viewport(1440,900);await c.send('Page.navigate',{url});
  await until(()=>c.eval("document.readyState==='complete'&&!!document.querySelector('#world-seed').value"),'produto carregado');
  await c.eval("localStorage.setItem('cultivacao.save.v1','marcador-sintetico-v01')");
  await c.shot('01-onboarding');
  await start(c,'xianxia');
  let s=await c.view(),p=getPlayer(s);
  check('perfil Xianxia e mundo real',s.profileId==='xianxia'&&s.world.tiles.length===s.world.width*s.world.height&&s.actors.length>10);
  check('nome literal em texto',await c.eval("document.querySelector('#player-name').textContent==='Jade <b>literal</b>'&&!document.querySelector('#player-name b')"));
  check('canvas não vazio',await c.eval("(()=>{const c=document.querySelector('#map-canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=new Set();for(let i=0;i<d.length;i+=1000)n.add([d[i],d[i+1],d[i+2]].join());return c.width>300&&c.height>200&&n.size>8})()"));
  check('jornada inicia pausada e relógio estável',await c.eval("document.querySelector('#toggle-play').getAttribute('aria-pressed')==='false'")&&s.time===0);
  await c.shot('02-mapa-xianxia');
  const dirs=[['w','KeyW',87,0,-1],['a','KeyA',65,-1,0],['s','KeyS',83,0,1],['d','KeyD',68,1,0]];
  const dir=dirs.find(d=>['grass','road','forest'].includes(s.world.tiles[(p.y+d[4])*s.world.width+p.x+d[3]]));
  assert(dir);await c.eval("document.querySelector('#map-canvas').focus()");
  await c.key(dir[0],dir[1],dir[2]);
  let after=await c.view();check('WASD produz deslocamento físico e uma hora',getPlayer(after).x===p.x+dir[3]&&getPlayer(after).y===p.y+dir[4]&&after.time===s.time+1);
  s=after;p=getPlayer(s);
  await c.click('#zoom-fit');await delay(120);
  const dest=await c.eval("import('./world.mjs').then(m=>{const s=JSON.parse(localStorage.getItem('cultivacao.sim.v2')),p=s.actors.find(a=>a.id==='player');for(let y=2;y<s.world.height-2;y++)for(let x=2;x<s.world.width-2;x++){if(s.world.sites.some(a=>a.x===x&&a.y===y)||s.actors.some(a=>a.alive&&a.x===x&&a.y===y))continue;const path=m.findPath(s.world,p.x,p.y,x,y);if(path&&path.length>=5&&path.length<=10)return{x,y}}})");
  assert(dest);await canvasClick(c,dest.x,dest.y);after=await c.view();
  check('clique no terreno enfileira rota sem teleporte',getPlayer(after).x===p.x&&getPlayer(after).y===p.y&&job(after)?.path?.length>=5&&job(after).x===dest.x&&job(after).y===dest.y);
  await c.shot('03-rota');
  await c.click('#toggle-play');
  await until(async()=>{const n=await c.view();return n.time>=after.time+1},'mundo avançou');
  await c.click('[data-speed="16"]');
  await until(async()=>{const n=await c.view();return n.time>=after.time+17},'16x avançou');
  await c.click('#toggle-play');
  const moved=await c.view();check('NPCs se deslocam sem ação manual e relógio acelera',positions(moved)!==positions(s)&&moved.time>=after.time+17);
  check('rota completa chega ao destino',getPlayer(moved).x===dest.x&&getPlayer(moved).y===dest.y);
  check('pausa interrompe avanço automático',await c.eval("document.querySelector('#toggle-play').getAttribute('aria-pressed')==='false'"));
  const beforePause=moved.time;await delay(850);check('relógio permanece congelado',(await c.view()).time===beforePause);
  const vacant=moved.world.sites.find(z=>!moved.actors.some(a=>a.alive&&a.x===z.x&&a.y===z.y));
  assert(vacant);await c.click('#zoom-fit');await delay(100);await canvasClick(c,vacant.x,vacant.y);
  check('clique seleciona local e exibe seu contexto',await c.eval("document.querySelector('#context-heading').textContent")===vacant.name);
  // A seleção acessível alternativa usa os mesmos controles.
  await select(c,'site','market');check('mercado mostra estoque, preço e cotação',await c.eval("document.querySelector('#context-heading').textContent.includes('Mercado')&&!!document.querySelector('.stock-table')&&!!document.querySelector('.trade-quotes')"));
  const beforeTrade=await c.view(),market=site(beforeTrade,'market');
  await c.eval("document.querySelector('#trade-item').value='food';document.querySelector('#trade-item').dispatchEvent(new Event('change',{bubbles:true}))");
  await c.click('[data-control="trade-buy"]');
  s=await c.view();check('comércio gera ordem física, sem ganho instantâneo',job(s)?.type==='trade'&&job(s).siteId==='market'&&getPlayer(s).inventory.food===getPlayer(beforeTrade).inventory.food);
  await c.click('[data-speed="16"]');await c.click('#toggle-play');
  await until(async()=>event(await c.view(),'trade'),'troca concluída',15000);
  await c.click('#toggle-play');s=await c.view();
  check('comércio executado após deslocar/unidades alteradas',event(s,'trade')&&getPlayer(s).inventory.coins<getPlayer(beforeTrade).inventory.coins&&site(s,'market').stock.food!==market.stock.food);
  await select(c,'site','farm');
  check('contexto coleta possui repetição explícita',await c.eval("document.querySelector('.repeat-control input').checked&&!!document.querySelector('[data-command=gather]')"));
  if(await c.eval("!document.querySelector('[data-command=gather]').disabled")){
    await c.click('[data-command="gather"]');s=await c.view();
    check('repetição limitada a 72h registrada',job(s)?.type==='gather'&&job(s).repeat===true&&job(s).repeatUntil-s.time===72);
    await c.click('#cancel-order');check('cancelar interrompe ordem',!job(await c.view()));
  }
  await select(c,'site','school');
  check('Xianxia dispõe de cultivar e compreender',await c.eval("document.querySelector('[data-command=train]').textContent.includes('Cultivar')&&document.querySelector('[data-command=study]').textContent.includes('Compreender')"));
  check('escola possui comércio local contextual',await c.eval("!!document.querySelector('#trade-item')&&!!document.querySelector('[data-control=trade-buy]')"));
  check('crônica mostra deltas causais sem objeto bruto',await c.eval("!document.querySelector('#chronicle-list').textContent.includes('[object Object]')&&!!document.querySelector('.event-effects')"));
  const npc=(await c.view()).actors.find(a=>a.alive&&a.id!=='player');
  await select(c,'actor',npc.id);
  check('habitante tem posição, atividade, relação e contexto',await c.eval("document.querySelector('#context-content').textContent.includes('Relação')&&document.querySelector('#context-content').textContent.includes('Atividade')"));
  check('combate Xianxia expõe golpe físico e pulso espiritual',await c.eval("document.querySelector('#context-actions').textContent.includes('Golpe físico')&&document.querySelector('#context-actions').textContent.includes('Pulso espiritual')"));
  await c.shot('04-contexto-npc');
  const saved=await c.saved();await c.click('#export-save');
  const exported=await until(async()=>{const x=(await readdir(evidence)).find(x=>/^cultivacao-sim-v2-.*\.json$/.test(x));if(x&&(await stat(join(evidence,x))).size>20)return join(evidence,x);},'download');
  check('download JSON exato',await readFile(exported,'utf8')===saved);
  const bad=join(evidence,'bad.json');await writeFile(bad,'{"version":1}');await c.upload(bad);
  check('save incompatível preservado',await c.saved()===saved&&await c.eval("document.querySelector('#feedback').textContent.includes('recusada')"));
  check('save legado separado',await c.eval("localStorage.getItem('cultivacao.save.v1')")==='marcador-sintetico-v01');
  await c.viewport(375,812);check('375 px sem overflow horizontal',await c.eval('document.documentElement.scrollWidth===document.documentElement.clientWidth'));await c.shot('05-mobile');
  await c.viewport(1440,900);c.confirm=true;await c.click('#new-world');await start(c,'xuanhuan');
  check('nova jornada redefine a mensagem contextual anterior',await c.eval("document.querySelector('#map-status').textContent==='Selecione um destino.'"));
  const x=await c.view();check('Xuanhuan tem mundo e perfil estrutural distinto',x.profileId==='xuanhuan'&&JSON.stringify(x.world.tiles)!==JSON.stringify(s.world.tiles)&&x.actors[0].progress.rank===0);
  await select(c,'site','workshop');check('Xuanhuan oferece têmpera e ancoragem no local correspondente',await c.eval("document.querySelector('[data-command=train]').textContent.includes('Temperar')&&document.querySelector('[data-command=advance]').textContent.includes('Ancorar')"));await c.shot('06-xuanhuan');
  await c.upload(exported);check('import válido recupera Xianxia sem alterar save legado',(await c.view()).profileId==='xianxia'&&await c.saved()===saved);
  const secondTarget=await(await fetch('http://127.0.0.1:'+port+'/json/new?about:blank',{method:'PUT'})).json();
  const second=new CDP(secondTarget.webSocketDebuggerUrl);await second.ready;
  for(const domain of ['Page','Runtime','Network','DOM'])await second.send(domain+'.enable');
  await second.viewport(1440,900);await second.send('Page.navigate',{url});
  await until(()=>second.eval("document.readyState==='complete'&&!!document.querySelector('#world-seed').value"),'segunda aba');
  await until(()=>second.eval("!document.querySelector('#simulator').hidden"),'segunda sessão');
  await second.click('#single-step');
  const newer=await second.saved();
  await until(()=>c.eval("!document.querySelector('#reload-save').hidden"),'aviso multiaba');
  check('duas abas detectam mudança e preservam save mais recente',newer!==saved&&await c.saved()===newer&&await c.eval("document.querySelector('#toggle-play').getAttribute('aria-pressed')==='false'"));
  c.confirm=true;await c.send('Page.bringToFront');await c.click('#reload-save');
  check('recarregar versão externa recupera sessão',await c.eval("document.querySelector('#reload-save').hidden")&&await c.saved()===newer);
  check('zero exceções e requisições externas',c.errors.length===0&&c.external.length===0&&second.errors.length===0&&second.external.length===0);
  await writeFile(join(evidence,'report.json'),JSON.stringify({checks:reviews,errors:c.errors,external:c.external},null,2));
  console.log('PASS',reviews.length,'grupos',evidence);
}finally{
  for(const c of sockets)c.ws.close();chrome.kill();server.close();await delay(150);try{await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100});}catch{}
}
