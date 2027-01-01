// A second black-box browser journey: tactical controls, equipment and backup.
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
    const file=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
    if(!file.startsWith(root+sep)){res.writeHead(403).end();return;}
    const bytes=await readFile(file);
    res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(bytes);
  }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/';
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
        if(!u.startsWith(url)&&!u.startsWith('data:')&&!u.startsWith('blob:')&&u!=='about:blank')this.external.push(u);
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
  saved(){return this.eval("localStorage.getItem('cultivacao.save.v1')");}
  view(){return this.eval("import('./src/game.mjs').then(m=>m.getView(m.deserialize(localStorage.getItem('cultivacao.save.v1'))))");}
  actionSelector(id){return '[data-action-id='+JSON.stringify(id)+']';}
  async openAction(id){
    const sel=this.actionSelector(id);
    const group=await this.eval(`(()=>{const details=document.querySelector(${JSON.stringify(sel)})?.closest('details[data-group]');return details&&!details.open?details.dataset.group:null})()`);
    if(group)await this.click('details[data-group='+JSON.stringify(group)+']>summary');
    return sel;
  }
  async take(id){
    const previous=await this.saved(), before=await this.view();
    const action=before.actions.find(x=>x.id===id);
    assert.ok(action?.enabled,'Ação '+id+' bloqueada: '+action?.reason);
    const selector=await this.openAction(id);await this.click(selector);
    assert.notEqual(await this.saved(),previous,'Sem efeito: '+id+' '+await this.eval("document.querySelector('#feedback').textContent"));
    const after=await this.view();this.trace.push({id,year:after.year,stage:after.player.stage,health:after.player.health});
    return after;
  }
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
const qty=(v,id)=>v.inventory.find(item=>item.id===id)?.quantity||0;
const value=(v,label)=>v.stats.find(x=>x.label===label)?.value;
let browser,a,b;
try{
  const [port,wsPath]=(await until(()=>readFile(join(profile,'DevToolsActivePort'),'utf8'),'porta CDP')).trim().split('\n');
  const base='http://127.0.0.1:'+port;
  browser=new CDP('ws://127.0.0.1:'+port+wsPath);await browser.ready;
  await browser.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:evidence,eventsEnabled:true});
  async function newTab(){
    const target=await(await fetch(base+'/json/new?about:blank',{method:'PUT'})).json();
    const c=new CDP(target.webSocketDebuggerUrl);await c.ready;
    for(const domain of ['Page','Runtime','Network','DOM'])await c.send(domain+'.enable');
    await c.viewport(1440,1000);await c.send('Page.navigate',{url});
    await until(()=>c.eval("document.readyState==='complete'&&!!document.querySelector('#world-seed').value"),'produto carregado');
    return c;
  }
  a=await newTab();
  await a.eval("document.querySelector('#character-name').value='Jade <b>literal</b>';document.querySelector('#world-seed').value=42");
  await a.click('#start-form [type=submit]');
  await until(()=>a.saved(),'iniciar');
  check('nome literal não interpreta HTML',await a.eval("document.querySelector('#player-name').textContent==='Jade <b>literal</b>'&&!document.querySelector('#player-name b')"));
  const topology=await a.eval("({nodes:document.querySelectorAll('.realm-map .map-node').length,current:document.querySelectorAll('.realm-map .map-node.current').length,links:document.querySelectorAll('.realm-map .map-link').length})");
  check('atlas vetorial com regiões e rotas',topology.nodes>=15&&topology.current===1&&topology.links>15);
  await a.click('.region-group:not([open]) > summary');
  check('grupo de reino abre por clique',await a.eval("document.querySelectorAll('.region-group[open]').length>=2"));
  let v=await a.view(),before=v;
  v=await a.take('market:buy:herb');
  check('comprar erva debita pedras e inclui item',qty(v,'herb')===qty(before,'herb')+1&&v.player.stones<before.player.stones);
  check('grupo mercado permanece aberto e botão focado',await a.eval("document.querySelector('details[data-group=Mercado]').open&&document.activeElement.dataset.actionId==='market:buy:herb'"));
  before=v;
  await a.key('Tab','Tab',9);
  check('Tab navega para a próxima ação real',await a.eval("document.activeElement.dataset.actionId==='market:sell:herb'"));
  await a.key('Enter','Enter',13);v=await a.view();
  check('Enter ativa vender e credita pedras',qty(v,'herb')===qty(before,'herb')-1&&v.player.stones>before.player.stones);
  check('foco retido após teclado',await a.eval("document.activeElement.dataset.actionId==='market:sell:herb'"));
  await a.key('Tab','Tab',9);
  check('Tab prossegue para compra de minério',await a.eval("document.activeElement.dataset.actionId==='market:buy:ore'"));
  before=v;await a.key(' ','Space',32);v=await a.view();
  check('Espaço ativa compra de minério',qty(v,'ore')===qty(before,'ore')+1&&v.player.stones<before.player.stones);
  v=await a.take('market:sell:ore');
  before=v;v=await a.take('alchemy:brew:focus');
  check('refinar pílula consome matéria e gera produto',qty(v,'focus')===qty(before,'focus')+1&&qty(v,'ore')<qty(before,'ore')&&v.year>before.year);
  v=await a.take('combat:hunt');
  check('caça abre combate com painel e inimigo',v.combat&&await a.eval("!document.querySelector('#battle-panel').hidden&&document.querySelector('details[data-group=Combate]').open"));
  check('entrada no combate mantém painel e golpe visíveis',await a.eval("(()=>{const p=document.querySelector('#battle-panel').getBoundingClientRect(),r=document.querySelector('[data-action-id=\"combat:attack\"]').getBoundingClientRect();return p.top<innerHeight&&p.bottom>0&&r.top>=0&&r.bottom<=innerHeight})()"));
  await a.shot('01-combate');
  before=v;v=await a.take('combat:technique');
  check('golpe especial consome foco e causa dano',v.combat&&v.combat.focus<before.combat.focus&&v.combat.health<before.combat.health);
  before=v;v=await a.take('combat:focus');
  check('pílula de foco restaura o recurso e é consumida',v.combat?.focus===v.combat?.focusMax&&qty(v,'focus')===qty(before,'focus')-1);
  before=v;v=await a.take('combat:defend');
  check('defesa avança a rodada sem ferir inimigo',v.combat?.round===before.combat.round+1&&v.combat.health===before.combat.health);
  before=v;v=await a.take('combat:heal');
  check('cura em batalha consome pílula e recupera saúde',qty(v,'healing')===qty(before,'healing')-1&&v.player.health>before.player.health);
  for(let i=0;i<6&&v.combat;i++)v=await a.take('combat:flee');
  check('fuga encerra combate e retorna ao mundo',!v.combat&&!v.dead&&await a.eval("document.querySelector('#battle-panel').hidden"));
  async function earn(target){let view=await a.view();for(let i=0;view.player.stones<target&&i<20;i++)view=await a.take('work');assert.ok(view.player.stones>=target&&!view.dead);return view;}
  async function buyUntil(id,amount){let view=await a.view();for(let i=0;qty(view,id)<amount&&i<10;i++)view=await a.take('market:buy:'+id);assert.ok(qty(view,id)>=amount);return view;}
  await earn(65);
  await buyUntil('herb',2);before=await a.view();v=await a.take('alchemy:brew:healing');
  check('refinar pílula de cura fora de combate',qty(v,'healing')===qty(before,'healing')+1);
  before=v;v=await a.take('alchemy:use:healing');
  check('cura fora de combate aumenta vitalidade',v.player.health>before.player.health&&qty(v,'healing')===qty(before,'healing')-1);
  await buyUntil('herb',1);await buyUntil('ore',2);before=await a.view();v=await a.take('formation:build:gathering');
  check('formação altera equipamento e bônus de cultivo',value(v,'Formação')!==value(before,'Formação')&&parseFloat(value(v,'Cultivo'))>parseFloat(value(before,'Cultivo')));
  await buyUntil('ore',3);before=await a.view();v=await a.take('artifact:build:blade');
  check('tesouro aumenta ataque',value(v,'Tesouro')!==value(before,'Tesouro')&&Number(value(v,'Ataque'))>Number(value(before,'Ataque')));
  await earn(25);
  v=await a.view();
  for(let i=0;i<7&&v.player.stageIndex===0;i++){
    while(v.player.qi<v.player.qiMax&&!v.dead)v=await a.take('meditate:5');
    for(let j=0;j<3&&v.actions.find(x=>x.id==='prepare')?.enabled;j++)v=await a.take('prepare');
    v=await a.take('breakthrough');
  }
  check('ascensão legítima abre técnicas',!v.dead&&v.player.stageIndex>=1);
  await earn(18);before=await a.view();v=await a.take('technique:learn:sword');
  check('técnica aprendida altera técnica ativa ou inventário conhecido',v.player.technique!==before.player.technique||v.actions.some(x=>x.id==='technique:equip:sword'));
  if(v.actions.some(x=>x.id==='technique:equip:sword'&&x.enabled))v=await a.take('technique:equip:sword');
  check('técnica de espada ativa',v.player.technique!==before.player.technique);
  const dest=v.regions.find(r=>r.reachable&&!r.current);
  assert.ok(dest,'viagem acessível');v=await a.take('travel:'+dest.id);
  check('viagem atualiza posição, visita e nó do mapa',v.regions.find(r=>r.id===dest.id)?.current&&await a.eval("document.querySelectorAll('.realm-map .map-node.current').length===1"));
  await a.shot('02-viagem');
  v=await a.take('combat:hunt');
  for(let i=0;i<12&&v.combat;i++)v=await a.take('combat:attack');
  check('caça por golpes comuns termina com vitória',!v.combat&&!v.dead&&Number(value(v,'Vitórias'))>=1);
  // O save vem unicamente de ações reais, nunca de edição via oráculo.
  const saved=await a.saved();
  await a.click('#export-save');
  const exported=await until(async()=>{const x=(await readdir(evidence)).find(x=>/^cultivacao-.*\.json$/.test(x));if(x&&(await stat(join(evidence,x))).size>20)return join(evidence,x);},'download');
  check('download JSON igual ao estado persistido',await readFile(exported,'utf8')===saved);
  const malformed=join(evidence,'invalid.json');await writeFile(malformed,'{"version":"invalid"}');
  await a.upload(malformed);
  check('importação inválida não troca estado',await a.saved()===saved&&await a.eval("document.querySelector('#feedback').textContent.includes('recusada')"));
  b=await newTab();await until(()=>b.eval("!document.querySelector('#game-shell').hidden"),'segunda aba');
  check('duas abas iniciam da mesma revisão',await b.saved()===saved);
  await a.take('work');await until(()=>b.eval("!document.querySelector('#reload-save').hidden"),'aviso de conflito');
  const newer=await a.saved();const staleClick=await b.openAction('work');await b.click(staleClick);
  check('segunda aba antiga não sobrescreve novo save',await b.saved()===newer&&await b.eval("document.querySelector('#feedback').textContent.includes('Outra janela')"));
  b.confirm=true;await b.click('#reload-save');
  check('recarregar conflito mostra revisão gravada',await b.saved()===newer&&await b.eval("document.querySelector('#reload-save').hidden"));
  b.confirm=false;await b.upload(exported);
  check('cancelar importação válida mantém a revisão mais recente',await b.saved()===newer);
  b.confirm=true;await b.upload(exported);
  check('confirmar importação válida restaura conteúdo exato',await b.saved()===saved);
  await b.viewport(375,812);
  check('mobile sem overflow horizontal',await b.eval('document.documentElement.scrollWidth===document.documentElement.clientWidth'));
  await b.click('.section-nav a[href="#actions-panel"]');
  await delay(500);await b.shot('03-controles-mobile');
  // Uma segunda jornada real prova morte natural e confirmação de restart.
  b.confirm=true;await b.click('#new-life');await b.click('#continue-local');
  check('voltar e continuar preserva a jornada',await b.saved()===saved);
  b.confirm=true;await b.click('#new-life');
  await b.eval("document.querySelector('#character-name').value='Mortal de Teste';document.querySelector('#world-seed').value=42");
  await b.click('#start-form [type=submit]');
  for(let i=0;i<10;i++){const x=await b.view();if(x.dead)break;await b.take('meditate:10');}
  check('morte natural após vida mortal finita',(await b.view()).dead);
  const deadSave=await b.saved();
  b.confirm=false;const restart=await b.openAction('restart');await b.click(restart);
  check('cancelar reinício pós-morte preserva história',await b.saved()===deadSave&&(await b.view()).dead&&b.dialogs.at(-1)?.includes('crônica'));
  b.confirm=true;await b.take('restart');
  check('confirmar reinício cria nova história',(await b.view()).year===0&&!(await b.view()).dead);
  check('zero exceções JavaScript',[...a.errors,...b.errors].length===0);
  check('zero requisições externas',[...a.external,...b.external].length===0);
  await writeFile(join(evidence,'report.json'),JSON.stringify({checks:reviews,trace:[...a.trace,...b.trace],external:[...a.external,...b.external],errors:[...a.errors,...b.errors]},null,2));
  console.log('PASS '+reviews.length+' grupos de controles. '+evidence);
}finally{
  for(const c of sockets)c.ws.close();
  chrome.kill();server.close();
  await delay(150);
  try{await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100});}catch{}
}
