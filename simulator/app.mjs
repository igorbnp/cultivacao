import { newGame, command, advance, serialize, deserialize, getPlayer } from './engine.mjs';
import { PROFILES, ITEMS, price } from './rules.mjs';
import * as rules from './rules.mjs';
import { passable, findPath } from './world.mjs';

const SAVE_KEY = 'cultivacao.sim.v2';
const TICK_MS = 500;
const MAX_SAVE_BYTES = 16 * 1024 * 1024;
const $ = id => document.getElementById(id);
const fmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const format = v => typeof v === 'number' && Number.isFinite(v) ? fmt.format(v) : String(v ?? '—');
const itemLabel = id => typeof ITEMS[id] === 'string' ? ITEMS[id] : ITEMS[id]?.name || ITEMS[id]?.label || id;
const siteLabels = { village:'Aldeia', market:'Mercado', school:'Escola', farm:'Plantação', grove:'Bosque', mine:'Mina', sanctum:'Santuário', workshop:'Oficina', ruin:'Ruínas' };
const terrainLabels = { grass:'Campo', forest:'Floresta', road:'Estrada', water:'Água', mountain:'Montanhas' };
const factionLabels = { verdant:'Vertente Verdejante', ember:'Vertente da Brasa', neutral:'Sem facção', player:'Sua linhagem', wild:'Feras selvagens' };
const roleLabels = {farmer:'Lavrador',herbalist:'Herbalista',miner:'Mineiro',trader:'Comerciante',cultivator:'Cultivador',scholar:'Estudioso',artisan:'Artesão',guard:'Guarda',beast:'Fera'};
const roleLabel = role=>roleLabels[role]||role||'Habitante';
const jobLabels = { move:'Travessia', gather:'Coleta', train:'Treino', study:'Estudo', advance:'Avanço', craft:'Oficina', trade:'Comércio', rest:'Descanso', eat:'Alimentação', attack:'Confronto', guard:'Defesa', idle:'Sem ordem', successor:'Sucessão' };
const eventLabels = {
  origin:'Origem', move:'Deslocamento', arrive:'Chegada', gather:'Coleta', trade:'Comércio', craft:'Criação', train:'Treino', study:'Estudo',
  advance:'Ascensão', rest:'Descanso', eat:'Alimentação', attack:'Confronto', guard:'Defesa', death:'Morte', successor:'Sucessão',
  order:'Ordem', cancel:'Cancelamento', failure:'Imprevisto', danger:'Perigo', hunger:'Fome', economy:'Economia', world:'Mundo',
  npc:'Habitantes', conflict:'Conflito', relationship:'Relações', prosperity:'Prosperidade', arrival:'Chegada',
  'job-queued':'Ordem definida','job-complete':'Tarefa concluída','job-cancelled':'Ordem cancelada','job-failed':'Tarefa interrompida','repeat-stopped':'Ciclo encerrado','resource-regenerated':'Recurso regenerado','resource-used':'Consumo de recursos',autopilot:'Autocuidado',migration:'Migração'
};
const daysPerYear = typeof rules.DAYS_PER_YEAR === 'number' ? rules.DAYS_PER_YEAR : 365;
let state = null, playing = false, speed = 1, lastSavedText = null, storageReadable = true, conflict = false;
let selection = { type:'actor', id:'player' }, eventLimit = 20, contextSignature = '', tradeQty = 1, tradeItem = 'food', repeatOrders = true;
let camera = { zoom:1, cx:0, cy:0 }, mapTransform = null, hoverTile = null, drag = null, raf = 0;
let actorTween = new Map(), actorHits = [], lastMapStatus = '', wasDead = false, advancing = false;
const canvas = $('map-canvas'), context = canvas.getContext('2d');

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== null && text !== undefined) node.textContent = String(text);
  return node;
}
function row(label, value) {
  const line=el('div','stat');line.append(el('dt',null,label),el('dd',null,format(value)));return line;
}
function bound(v,a,b){return Math.max(a,Math.min(b,v));}
function dateParts(time){
  const hours = Math.max(0,Math.floor(Number(time)||0));
  const day = Math.floor(hours/24);
  return {year:Math.floor(day/daysPerYear)+1,day:day%daysPerYear+1,hour:hours%24};
}
function timeText(time){
  const d=dateParts(time);return 'Ano '+format(d.year)+' · Dia '+format(d.day)+' · '+String(d.hour).padStart(2,'0')+':00';
}
function profile() { return PROFILES[state?.profileId] || PROFILES.xianxia; }
function player() { return state ? getPlayer(state) : null; }
function factionLabel(id){return factionLabels[id] || state?.world?.factions?.find?.(f=>f.id===id)?.name || id || 'Sem facção';}
function siteAt(x,y){return state?.world?.sites?.find(s=>s.x===x&&s.y===y)||null;}
function actorById(id){return state?.actors?.find(a=>a.id===id)||null;}
function siteById(id){return state?.world?.sites?.find(s=>s.id===id)||null;}
function selectedEntity(){
  return selection.type==='actor'?actorById(selection.id):selection.type==='site'?siteById(selection.id):selection;
}
function setFeedback(message,kind='info',contextual=false){
  const node=$('feedback');
  node.hidden=!message;node.className='feedback feedback-'+kind;node.textContent=message||'';
  if(contextual && message){lastMapStatus=message;$('map-status').textContent=message;}
  const local=$('context-feedback');
  if(local) {
    local.hidden=!contextual||!message;
    local.textContent=contextual?message||'':'';
    local.className='feedback context-feedback feedback-'+kind;
  }
}
function saveStatus(text,bad=false){$('save-status').textContent=text;$('save-status').classList.toggle('save-warning',bad);}
function readStored() {
  try{const v=localStorage.getItem(SAVE_KEY);storageReadable=true;return v;}
  catch{storageReadable=false;return null;}
}
function showConflict(){
  conflict=true;setPlaying(false);
  $('reload-save').hidden=false;
  saveStatus('Outra janela alterou o save; simulação pausada.',true);
  setFeedback('Há outra jornada gravada neste navegador. Exporte esta versão antes de recarregar. Nenhum save foi sobrescrito automaticamente.','warning');
}
function persist(){
  if(!state)return false;
  if(conflict)return false;
  try{
    const current=readStored();
    if(!storageReadable){saveStatus('Não foi possível acessar o armazenamento local. Exporte uma cópia.',true);return false;}
    if(current!==lastSavedText){showConflict();return false;}
    const data=serialize(state);
    if(typeof data!=='string')throw Error('Save inválido');
    localStorage.setItem(SAVE_KEY,data);lastSavedText=data;
    saveStatus('Jornada salva neste navegador · '+timeText(state.time));return true;
  }catch{saveStatus('Não foi possível salvar neste navegador. Exporte uma cópia.',true);return false;}
}
function validateView(candidate){
  const p=getPlayer(candidate);
  if(!candidate||candidate.version!==2||!PROFILES[candidate.profileId]||!p||
    !candidate.world||!Number.isInteger(candidate.world.width)||!Number.isInteger(candidate.world.height)||
    !Array.isArray(candidate.world.tiles)||candidate.world.tiles.length!==candidate.world.width*candidate.world.height||
    !Array.isArray(candidate.world.sites)||!Array.isArray(candidate.actors)||!Array.isArray(candidate.events))throw Error('Estrutura de simulação incompatível.');
}
function present(){
  const active=Boolean(state);
  $('onboarding').hidden=active;$('simulator').hidden=!active;$('timebar').hidden=!active;
  for(const key of ['export-save','import-save','new-world'])$(key).hidden=!active;
  $('reload-save').hidden=!active||!conflict;
  $('continue-local').hidden=active||lastSavedText===null;
  if(active)document.body.dataset.profile=state.profileId;
}
function restore(candidate){
  validateView(candidate);
  state=candidate;playing=false;wasDead=!player().alive;selection={type:'actor',id:'player'};
  tradeItem='food';tradeQty=1;repeatOrders=true;contextSignature='';eventLimit=20;actorTween.clear();present();setPlaying(false);
  lastMapStatus='';$('map-status').textContent='Selecione um destino.';
  requestAnimationFrame(()=>{initialCamera();render(true);canvas.focus({preventScroll:true});});
}
function randomSeed(){
  const seed=new Uint32Array(1);crypto.getRandomValues(seed);$('world-seed').value=String(seed[0]);
}
function start(event){
  event.preventDefault();
  const seed=Number($('world-seed').value),name=$('character-name').value.trim(),profileId=new FormData(event.target).get('profile');
  if(!name||!Number.isInteger(seed)||seed<0||seed>4294967295||!PROFILES[profileId]){
    setFeedback('Informe um nome, tradição e semente inteira de 0 a 4.294.967.295.','warning');return;
  }
  if(lastSavedText!==null&&!confirm('Já existe uma jornada 0.2. A nova jornada substituirá a versão local. Exporte antes se quiser preservá-la. Continuar?'))return;
  try{
    restore(newGame({seed,profileId,name}));conflict=false;
    const saved=persist();setFeedback(saved?'Jornada iniciada. O mundo está pausado para você se orientar.':'Jornada iniciada em memória. Não foi possível gravar o save local. Exporte uma cópia.',saved?'success':'warning');
  }catch(e){setFeedback('Não foi possível iniciar: '+e.message,'error');}
}
function setPlaying(value){
  playing=Boolean(value&&state&&player()?.alive&&!conflict);
  $('toggle-play').textContent=playing?'Ⅱ Pausar':'▶ Continuar';
  $('toggle-play').setAttribute('aria-pressed',String(playing));
  $('map-time-state').textContent=playing?speed+'× · EM CURSO':'PAUSADO';
}
function exportSave(){
  if(!state)return;
  try{
    const blob=new Blob([serialize(state)],{type:'application/json'});
    const url=URL.createObjectURL(blob),a=el('a');
    a.href=url;a.download='cultivacao-sim-v2-'+new Date().toISOString().slice(0,19).replace(/:/g,'-')+'.json';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    setFeedback('Cópia da jornada 0.2 preparada.','success');
  }catch(e){setFeedback('Não foi possível exportar: '+e.message,'error');}
}
async function importSave(event){
  const file=event.target.files?.[0];event.target.value='';if(!file)return;
  if(file.size>MAX_SAVE_BYTES){setFeedback('Arquivo acima de 16 MiB. Jornada atual preservada.','error');return;}
  const old=state,oldPlaying=playing;setPlaying(false);
  try{
    const candidate=deserialize(await file.text());validateView(candidate);
    if((old||lastSavedText!==null)&&!confirm('A importação substituirá a jornada 0.2 atual. Confirme somente se já preservou a cópia que deseja manter.')){setPlaying(oldPlaying);return;}
    restore(candidate);
    const saved=persist();setFeedback(saved?'Jornada 0.2 importada e salva.':'Jornada importada apenas em memória. Exporte uma cópia. ',saved?'success':'warning');
  }catch(e){
    state=old;present();setPlaying(oldPlaying);
    setFeedback('Importação recusada. Seu mundo atual foi preservado: '+(e?.message||String(e)),'error');
  }
}
function newWorld(){
  setPlaying(false);
  if(!confirm('Voltar ao início? A jornada em memória será fechada; o save local permanece até você iniciar outra. Exporte-a antes se quiser preservá-la.'))return;
  state=null;present();setFeedback('Escolha uma tradição, ou continue a jornada salva.');$('character-name').focus();
}
function reloadSave(){
  if(state&&!confirm('Recarregar a versão gravada? Exporte a sessão atual antes se quiser preservá-la.'))return;
  const text=readStored();
  if(!text){setFeedback('Nenhuma jornada local acessível.','warning');return;}
  try{
    const candidate=deserialize(text);validateView(candidate);
    conflict=false;lastSavedText=text;restore(candidate);saveStatus('Jornada salva neste navegador');setFeedback('Jornada local recuperada.','success');
  }catch(e){setFeedback('Não foi possível abrir o save. A sessão em memória foi preservada: '+e.message,'error');}
}
function snapshotPositions(){
  return new Map(state.actors.filter(a=>a.alive).map(a=>[a.id,{x:a.x,y:a.y}]));
}
function tick(hours=1){
  if(!state||advancing||!player()?.alive||conflict)return;
  advancing=true;
  try{
    const before=snapshotPositions();advance(state,hours);
    const now=performance.now();actorTween.clear();
    for(const a of state.actors.filter(a=>a.alive)){
      const old=before.get(a.id);
      if(old && (old.x!==a.x||old.y!==a.y)) actorTween.set(a.id,{x:old.x,y:old.y,at:now});
    }
    if(player()?.alive===false&&!wasDead){
      wasDead=true;setPlaying(false);setFeedback('Esta vida terminou. Continue como sucessor da linhagem sem apagar o mundo.','warning',true);
    }
    keepPlayerVisible();render(false);persist();
  }catch(e){setPlaying(false);setFeedback('A simulação foi pausada: '+e.message,'error');}
  finally{advancing=false;}
}
function issue(cmd,{step=false,feedback=true}={}){
  if(!state)return false;
  try{
    const result=command(state,cmd);
    if(!result?.ok){if(feedback)setFeedback(result?.message||'Esta ordem não pode ser executada.','warning',true);return false;}
    if(feedback)setFeedback((result.message||'Ordem definida.')+(!playing&&!step&&player()?.job?' · Simulação pausada: use Continuar.':''),'success',true);
    if(cmd.type==='successor'){wasDead=false;selection={type:'actor',id:'player'};initialCamera();}
    contextSignature='';
    render(true);
    if(step&&!playing)tick(1);else persist();
    return true;
  }catch(e){setFeedback('Não foi possível executar a ordem: '+e.message,'error',true);return false;}
}

function meter(label,value,cls){
  const wrapper=el('div','meter '+cls),head=el('div','meter-label');
  head.append(el('span',null,label),el('strong',null,format(value)+'/100'));
  const bar=el('progress','meter-progress');bar.max=100;bar.value=bound(Number(value)||0,0,100);bar.setAttribute('aria-label',label);
  wrapper.append(head,bar);return wrapper;
}
function stageOf(actor){
  const progression=actor?.progress||{};
  const stage=progression.rank??progression.stage??progression.stageIndex??actor.stage??0;
  const info=profile().stages?.[stage];
  return typeof info==='string'?info:(info?.name||info?.label||String(stage));
}
function powerOf(actor){const p=actor.progress||{};return p.power??p.qi??p.foundation??actor.power??0;}
function insightOf(actor){const p=actor.progress||{};return p.insight??p.knowledge??p.dao??0;}
function jobText(actor){
  if(!actor.alive)return 'Esta vida terminou.';
  const job=actor.job;
  if(!job)return 'Sem ordem ativa.';
  const dest=siteById(job.siteId)||actorById(job.targetId);
  let text=(jobLabels[job.type]||job.type)+(dest?' · '+dest.name:'');
  if(job.phase==='moving')text+=' · a caminho ('+format(job.path?.length??0)+' passos)';
  else if(job.remaining!==undefined)text+=' · faltam '+format(job.remaining)+' h';
  if(job.repeat)text+=' · repetição até '+timeText(job.repeatUntil);
  return text;
}
function commandButton(label,cmd,{disabled=false,reason='',primary=false,id,repeatable=false}={}){
  const wrapper=el('div','context-action');
  const button=el('button',primary?'primary-button':null,label);
  button.type='button';button.dataset.command=cmd.type;button.dataset.control=id||cmd.type+(cmd.siteId?':'+cmd.siteId:'')+(cmd.targetId?':'+cmd.targetId:'');
  button.disabled=disabled;button.addEventListener('click',()=>issue(repeatable?{...cmd,repeat:repeatOrders}:cmd));
  wrapper.append(button);
  if(reason){const detail=el('small','action-reason',reason);wrapper.append(detail);}
  return wrapper;
}
function renderPlayer(force){
  const p=player();if(!p)return;
  $('player-name').textContent=p.name;$('profile-label').textContent=profile().name;
  $('player-stage').textContent=stageOf(p);
  const rank=p.progress?.rank??p.progress?.stage??0,nextStage=profile().stages?.[rank+1];
  const advanceSite=state.world.sites.find(s=>s.kind===(state.profileId==='xianxia'?'sanctum':'workshop'));
  let gate=null;
  try{gate=nextStage&&advanceSite&&rules.explainPractice?.(state.profileId,p,advanceSite,'advance');}catch{}
  $('player-goal').textContent=p.alive?(nextStage?'Próximo estágio: '+nextStage+'. '+(gate?.ok?'O requisito permite tentar o avanço em '+advanceSite.name+'.':gate?.message||'Prepare-se para avançar.'):'Você atingiu o último estágio desta região. Explore o mundo e deixe seu legado.'):'Sua linhagem pode continuar neste mundo.';
  $('vitals').replaceChildren(meter('Vitalidade',p.health,'health'),meter('Energia',p.energy,'energy'),meter('Fome',p.hunger,'hunger'));
  const stats=[['Idade',format(p.age)+' anos'],[profile().powerName,powerOf(p)],['Compreensão',insightOf(p)],['Corpo',p.progress?.body??0],['Domínio',p.progress?.mastery??0],['Tensão',p.progress?.strain??0],['Moedas',p.inventory?.coins??0]];
  if(p.faction)stats.push(['Facção',factionLabel(p.faction)]);
  $('player-stats').replaceChildren(...stats.map(([label,v])=>row(label,v)));
  $('current-job').textContent=jobText(p);$('cancel-order').disabled=!p.job;
  const inventory=$('inventory-list');inventory.replaceChildren();
  for(const item of Object.keys(ITEMS)){
    const n=p.inventory?.[item]??0,li=el('li','inventory-row');li.append(el('span',null,itemLabel(item)),el('strong',null,format(n)));inventory.append(li);
  }
  const panel=$('player-actions'),focused=document.activeElement?.dataset?.control;
  const actions=[];
  if(!p.alive)actions.push(commandButton('Continuar como sucessor',{type:'successor'},{primary:true}));
  else{
    actions.push(commandButton('Comer',{type:'eat'},{disabled:!(p.inventory?.food>0),reason:p.inventory?.food>0?'':'Sem alimento.'}));
    actions.push(commandButton('Descansar aqui',{type:'rest'},{reason:'Recuperação em terreno aberto, sem custo.'}));
    actions.push(commandButton(p.guard?'Postura defensiva':'Defender-se',{type:'guard'},{reason:'Ativa a defesa.'}));
    if(p.auto!==undefined||p.autopilot!==undefined||state.autopilot!==undefined){
      const enabled=Boolean(p.auto??p.autopilot??state.autopilot);
      actions.push(commandButton(enabled?'Autocuidado: ligado':'Autocuidado: desligado',{type:'autopilot',enabled:!enabled},{reason:'Sobrevivência automática quando sem ordem.'}));
    }
  }
  const newSignature=actions.map(n=>n.textContent+'|'+n.querySelector('button').disabled).join(';');
  if(panel.dataset.signature!==newSignature||force){
    panel.dataset.signature=newSignature;panel.replaceChildren(...actions);
    if(focused&&document.activeElement===document.body)Array.from(panel.querySelectorAll('button')).find(b=>b.dataset.control===focused&&!b.disabled)?.focus({preventScroll:true});
  }
}
function currentSelectionKey(){return selection.type+':'+(selection.id??selection.x+','+selection.y);}
function setSelection(next,{focus=false}={}){
  selection=next;contextSignature='';tradeQty=1;eventLimit=20;
  renderContext(true);renderSelect();renderChronicle();drawSoon();
  if(focus){const heading=$('context-heading'), panel=heading.closest('.context-panel');heading.focus({preventScroll:true});if(panel.scrollHeight>panel.clientHeight+5){const h=heading.getBoundingClientRect(),r=panel.getBoundingClientRect();panel.scrollTop+=h.top-r.top-24;}else heading.scrollIntoView({block:innerWidth<=620?'start':'nearest',behavior:'instant'});}
}
function renderSelect(){
  const select=$('map-target'),previous=select.value;
  const choices=[
    ['actor:player','Meu personagem'],
    ...state.world.sites.map(s=>['site:'+s.id,s.name]),
    ...state.actors.filter(a=>a.id!=='player'&&a.alive).map(a=>['actor:'+a.id,a.name])
  ];
  const fingerprint=choices.map(v=>v.join(':')).join('|');
  if(select.dataset.fingerprint!==fingerprint){
    select.dataset.fingerprint=fingerprint;select.replaceChildren(...choices.map(([value,text])=>{const o=el('option',null,text);o.value=value;return o;}));
  }
  const key=currentSelectionKey();
  if(choices.some(([v])=>v===key))select.value=key;
  else if(choices.some(([v])=>v===previous))select.value=previous;
}
function addDetails(parent,entries){
  const dl=el('dl','context-stats');for(const [label,v]of entries)dl.append(row(label,v));parent.append(dl);
}
function addTravel(parent,x,y,label='Ir até aqui'){
  const p=player();
  if(p.alive&&passable(state.world,x,y)&&(p.x!==x||p.y!==y)){
    const path=findPath(state.world,p.x,p.y,x,y);
    parent.append(commandButton(label,{type:'move',x,y},{disabled:path===null,reason:path===null?'Não existe caminho terrestre.':path?.length+' passos pela rota.'}));
  }
}
function tradeVenue(site){return ['village','school'].includes(site.kind)?{...site,kind:'market'}:site;}
function stockTable(site){
  const table=el('table','stock-table'),head=el('thead'),r=el('tr');
  for(const label of ['Recurso','Estoque','Compra','Venda'])r.append(el('th',null,label));head.append(r);table.append(head);
  const body=el('tbody');
  for(const id of Object.keys(ITEMS)){
    const tr=el('tr');let quote=null;
    try{quote=price(tradeVenue(site),id);}catch{/* no trade */}
    tr.append(el('th',null,itemLabel(id)),el('td',null,format(site.stock?.[id])+' / '+format(site.capacity?.[id])),el('td',null,quote?.buy!==undefined?format(quote.buy):'—'),el('td',null,quote?.sell!==undefined?format(quote.sell):'—'));
    body.append(tr);
  }
  table.append(body);return table;
}
function renderTrade(site,parent){
  const form=el('div','trade-form'),label=el('label',null,'Recurso');
  const items=el('select');items.id='trade-item';label.htmlFor=items.id;
  const goods=Object.keys(ITEMS).filter(id=>id!=='coins');
  if(!goods.includes(tradeItem))tradeItem=goods[0];
  for(const id of goods){const o=el('option',null,itemLabel(id));o.value=id;items.append(o);}items.value=tradeItem;
  items.dataset.control='trade-item';items.addEventListener('change',()=>{tradeItem=items.value;renderContext(true);});
  const qtyLabel=el('label',null,'Quantidade'),qty=el('input');qty.id='trade-qty';qty.type='number';qty.min='1';qty.max='20';qty.step='1';qty.value=String(tradeQty);qtyLabel.htmlFor=qty.id;qty.dataset.control='trade-qty';
  qty.addEventListener('input',()=>{tradeQty=Number(qty.value);});
  const row=el('div','trade-row');row.append(qtyLabel,qty);
  const actions=el('div','trade-actions'),quotes=el('div','trade-quotes');
  const controls=[];
  for(const direction of ['buy','sell']){
    const b=el('button',null,direction==='buy'?'Comprar':'Vender');b.type='button';b.dataset.control='trade-'+direction;
    const quote=el('small','action-reason');controls.push({direction,b,quote});
    b.dataset.command='trade';b.addEventListener('click',()=>{
      const n=Number(qty.value);if(!Number.isInteger(n)||n<1||n>20){setFeedback('Escolha uma quantidade inteira de 1 a 20.','warning',true);return;}
      tradeQty=n;issue({type:'trade',siteId:site.id,item:items.value,qty:n,direction});
    });actions.append(b);quotes.append(quote);
  }
  function quoteTrade(){
    for(const {direction,b,quote} of controls){
      const n=Number(qty.value);
      const plan=Number.isInteger(n)&&n>=1&&n<=20?rules.explainTrade?.(player(),tradeVenue(site),items.value,n,direction):{ok:false,message:'Quantidade inválida.'};
      b.disabled=plan?.ok===false;
      quote.textContent=(direction==='buy'?'Compra: ':'Venda: ')+(plan?.message||'O preço final depende da quantidade.');
    }
  }
  qty.addEventListener('input',quoteTrade);items.addEventListener('change',quoteTrade);quoteTrade();
  form.append(label,items,row,actions,quotes,el('small','trade-note','Cotação atual. O valor final pode variar durante a viagem e a execução.'));
  parent.append(form);
}
function repeatControl(parent){
  const label=el('label','repeat-control'),check=el('input');check.type='checkbox';check.checked=repeatOrders;check.dataset.control='repeat-orders';
  check.addEventListener('change',()=>{repeatOrders=check.checked;});
  label.append(check,document.createTextNode('Repetir a atividade (máximo 3 dias; para ao atingir limite ou em risco).'));parent.append(label);
}
function practiceCommand(site,kind,label,parent){
  let result;
  try{if(typeof rules.explainPractice==='function')result=rules.explainPractice(state.profileId,player(),site,kind);}catch{/* engine authoritative */}
  parent.append(commandButton(label,{type:kind,siteId:site.id},{disabled:result?.ok===false,reason:result?.message||'O efeito ocorre após concluir a atividade.',repeatable:kind!=='advance'}));
}
function renderSite(site,content,actions,nearby){
  $('context-heading').textContent=site.name;
  $('context-description').textContent=(siteLabels[site.kind]||site.kind)+' · '+factionLabel(site.faction);
  addDetails(content,[['Coordenadas',site.x+', '+site.y],['Distância',Math.abs(player().x-site.x)+Math.abs(player().y-site.y)+' passos em linha reta']]);
  content.append(stockTable(site));
  if(player().alive){
    addTravel(actions,site.x,site.y,'Viajar para '+(siteLabels[site.kind]||'o local').toLowerCase());
    const pid=state.profileId;
    if(['farm','grove','mine','school','sanctum','workshop','village'].includes(site.kind))repeatControl(actions);
    if(['farm','grove','mine'].includes(site.kind)){
      const resource={farm:'food',grove:'herbs',mine:'ore'}[site.kind];
      actions.append(commandButton('Coletar '+(resource?itemLabel(resource).toLowerCase():'recursos'),{type:'gather',siteId:site.id,...(resource?{item:resource}:{})},{repeatable:true,reason:'A coleta ocorre no local e consome tempo/energia.'}));
    }
    const practiceSites=pid==='xianxia'?['school','sanctum']:['school','workshop'];
    if(practiceSites.includes(site.kind)){
      practiceCommand(site,'train',profile().trainName||'Treinar',actions);
      practiceCommand(site,'study',profile().studyName||'Estudar',actions);
    }
    if(site.kind===(pid==='xianxia'?'sanctum':'workshop'))practiceCommand(site,'advance',profile().advanceName||'Tentar avanço',actions);
    if(site.kind==='workshop'){
      const plan=rules.explainCraft?.(player(),site);
      actions.append(commandButton('Produzir remédio',{type:'craft',siteId:site.id,item:'remedies'},{disabled:plan?.ok===false,reason:plan?.message||rules.CRAFT_RECIPE?.label||'2 ervas + 1 minério → 1 remédio.',repeatable:true}));
    }
    if(site.kind==='village')actions.append(commandButton('Descansar na aldeia',{type:'rest',siteId:site.id},{repeatable:true,disabled:(player().inventory?.coins??0)<2,reason:'Hospedagem: 2 moedas por descanso; recupera até 85 de energia.'}));
    if(['market','village','school'].includes(site.kind))renderTrade(site,actions);
  }
  const residents=state.actors.filter(a=>a.alive&&Math.abs(a.x-site.x)+Math.abs(a.y-site.y)<=2);
  renderNearby(nearby,residents);
}
function renderNearby(parent,actors){
  if(!actors.length){parent.append(el('p','muted','Nenhum habitante próximo.'));return;}
  parent.append(el('h3',null,'Habitantes próximos'));
  const list=el('div','nearby-list');
  for(const a of actors.slice(0,20)){
    const button=el('button','nearby-person',a.name+' · '+roleLabel(a.role));
    button.dataset.control='actor:'+a.id;button.type='button';button.addEventListener('click',()=>setSelection({type:'actor',id:a.id}));list.append(button);
  }
  parent.append(list);
}
function relationValue(p,a){
  const value=p.relations?.[a.id]??p.relationships?.[a.id]??state.relationships?.[p.id]?.[a.id];
  const n=value===undefined?0:typeof value==='object'?value.value??value.trust??value.label:value;
  return format(n)+(typeof n==='number'?(n<0?' · hostilidade':n>0?' · afinidade':' · neutra'):'');
}
function renderActor(a,content,actions,nearby){
  $('context-heading').textContent=a.name;
  $('context-description').textContent=(a.id==='player'?'Seu personagem':roleLabel(a.role))+' · '+factionLabel(a.faction);
  addDetails(content,[['Estado',a.alive?'Vivo':'Falecido'],['Idade',format(a.age)+' anos'],['Vitalidade',format(a.health)+'/100'],['Energia',format(a.energy)+'/100'],['Fome',format(a.hunger)+'/100'],['Posição',a.x+', '+a.y],['Atividade',jobText(a)],...(a.id!=='player'?[['Relação',relationValue(player(),a)]]:[])]);
  if(a.id!=='player'&&a.alive&&player().alive){
    addTravel(actions,a.x,a.y,'Aproximar-se');
    const styles=[['strike','Golpe físico'],state.profileId==='xianxia'?['pulse','Pulso espiritual']:['impact','Impacto material']];
    for(const [style,label] of styles){
      let result;try{result=rules.hit?.(state.profileId,structuredClone(player()),structuredClone(a),state.world.tiles[a.y*state.world.width+a.x],style);}catch{}
      actions.append(commandButton(label+' · '+a.name,{type:'attack',targetId:a.id,style},{id:'attack:'+style+':'+a.id,disabled:result?.ok===false,reason:result?.ok===false?result.message:'Um confronto pode causar ferimentos e alterar relações.'}));
    }
  }
  const site=siteAt(a.x,a.y);
  if(site){const button=el('button','secondary-button','Inspecionar '+site.name);button.type='button';button.dataset.control='site:'+site.id;button.addEventListener('click',()=>setSelection({type:'site',id:site.id}));nearby.append(button);}
}
function renderTile(tile,content,actions,nearby){
  const terrain=state.world.tiles[tile.y*state.world.width+tile.x];
  $('context-heading').textContent=terrainLabels[terrain]||'Terreno';
  $('context-description').textContent='Coordenadas '+tile.x+', '+tile.y+(passable(state.world,tile.x,tile.y)?' · Caminhável':' · Obstáculo');
  addTravel(actions,tile.x,tile.y);
  const site=siteAt(tile.x,tile.y);
  if(site){const button=el('button',null,'Inspecionar '+site.name);button.type='button';button.addEventListener('click',()=>setSelection({type:'site',id:site.id}));content.append(button);}
  renderNearby(nearby,state.actors.filter(a=>a.alive&&Math.abs(a.x-tile.x)+Math.abs(a.y-tile.y)<=1));
}
function renderContext(force=false){
  if(!state)return;
  const selected=selectedEntity();
  if(!selected){selection={type:'actor',id:'player'};return renderContext(true);}
  const p=player(),focus=document.activeElement;
  if(!force && $('context-actions').contains(focus) && ['INPUT','SELECT'].includes(focus.tagName))return;
  const signature=JSON.stringify([selection,selected,p.x,p.y,p.inventory,p.progress,p.health,p.energy,p.hunger,p.alive,p.relations,p.relationships,tradeItem,state.actors.filter(a=>a.alive&&Math.abs(a.x-selected.x)+Math.abs(a.y-selected.y)<=2).map(a=>[a.id,a.x,a.y])]);
  if(!force&&contextSignature===signature)return;
  contextSignature=signature;
  const focusKey=focus?.dataset?.control,content=$('context-content'),actions=$('context-actions'),nearby=$('context-nearby');
  content.replaceChildren();actions.replaceChildren();nearby.replaceChildren();
  if(selection.type==='site')renderSite(selected,content,actions,nearby);
  else if(selection.type==='actor')renderActor(selected,content,actions,nearby);
  else renderTile(selected,content,actions,nearby);
  if(focusKey&&document.activeElement===document.body){
    const control=Array.from($('context-content').parentElement.querySelectorAll('[data-control]')).find(n=>n.dataset.control===focusKey&&!n.disabled);control?.focus({preventScroll:true});
  }
}

function eventText(event){
  const label=eventLabels[event.kind]||jobLabels[event.kind]||event.kind||'Acontecimento';
  return {label,text:event.text||event.message||''};
}
const effectLabels={inventoryDelta:'Inventário',stockDelta:'Estoque',progressDelta:'Evolução',healthDelta:'Vitalidade',hungerDelta:'Fome',energyDelta:'Energia',targetHealthDelta:'Vitalidade do alvo',targetInventoryDelta:'Inventário do alvo',distance:'Distância',reason:'Motivo',ancestor:'Antecessor',x:'X',y:'Y',rank:'Estágio',power:'Poder',insight:'Compreensão',body:'Corpo',mastery:'Domínio',strain:'Tensão'};
function effectText(effects){
  return Object.entries(effects).flatMap(([k,v])=>{
    const label=effectLabels[k]||itemLabel(k);
    if(v&&typeof v==='object'){const detail=effectText(v);return detail?[label+': '+detail]:[];}
    if(v===0&&k.endsWith('Delta'))return [];
    return [label+': '+(typeof v==='number'&&k.endsWith('Delta')&&v>0?'+'+format(v):format(v))];
  }).join(' · ');
}
function renderChronicle(){
  const list=$('chronicle-list'),filter=$('event-filter').value;
  const id=selection.id;
  const events=state.events.filter(e=>filter==='all'||(filter==='player'&&e.actorId==='player')||(filter==='selected'&&(e.actorId===id||e.siteId===id||e.targetId===id)));
  const visible=events.slice(-eventLimit).reverse();
  const key=JSON.stringify([filter,id,eventLimit,visible]);
  if(list.dataset.key===key)return;list.dataset.key=key;list.replaceChildren();
  for(const e of visible){
    const line=el('li','chronicle-item'),body=el('div','chronicle-body'),info=eventText(e);
    body.append(el('span','event-kind',info.label),el('p',null,info.text));
    const cause=[e.type?jobLabels[e.type]||e.type:null,e.jobId?'Ordem '+format(e.jobId):null,e.siteId?siteById(e.siteId)?.name:null].filter(Boolean);
    if(cause.length)body.append(el('small','event-cause',cause.join(' · ')));
    if(e.effects&&typeof e.effects==='object'){
      const effects=Array.isArray(e.effects)?e.effects.join(' · '):effectText(e.effects);
      if(effects)body.append(el('small','event-effects',effects));
    }
    line.append(el('time',null,timeText(e.time)),body);list.append(line);
  }
  if(!visible.length)list.append(el('li','muted','Nenhum acontecimento nesta seleção.'));
  $('chronicle-more').hidden=events.length<=visible.length;
}
function render(force=false){
  if(!state)return;
  const p=player(),t=dateParts(state.time);$('era-label').textContent='Ano '+format(t.year);$('clock-label').textContent='Dia '+format(t.day)+' · '+String(t.hour).padStart(2,'0')+':00';
  $('map-title').textContent=profile().name||'Mundo';$('map-coordinates').textContent=p.x+', '+p.y;$('population-label').textContent=format(state.actors.filter(a=>a.alive).length-Number(p.alive))+' habitantes';
  $('single-step').disabled=!p.alive||conflict;$('toggle-play').disabled=!p.alive||conflict;
  if(!p.alive)setPlaying(false);renderPlayer(force);renderContext(force);renderSelect();renderChronicle();drawSoon();
}

const palettes={
  xianxia:{grass:['#8b9a71','#84936b','#94a078'],forest:['#4c694f','#526f53','#5d7959'],water:['#456e7b','#497783','#4a7282'],mountain:['#788178','#8b8a7c','#6c756c'],road:['#c5af85','#beaa80','#c8b58d'], tree:'#274d3b', treeLight:'#426b45',ridge:'#c5beb0',waterLine:'#76a0a8',grassMark:'#637653',site:'#f3d4a0',siteDark:'#6b4c3c',player:'#f4e4b4',npc:'#eab867',ember:'#c76b57',verdant:'#6abfc0',path:'#f6d07d',select:'#fff3ba',background:'#223c35'},
  xuanhuan:{grass:['#74748e','#807f98','#696983'],forest:['#4d526b','#535574','#60607f'],water:['#514d86','#5b558f','#575185'],mountain:['#79718c','#857b92','#696579'],road:['#c5a4b3','#bd9bad','#b9a2b5'],tree:'#373a63',treeLight:'#6565a0',ridge:'#baa9c0',waterLine:'#a193d7',grassMark:'#595c7b',site:'#e3c39b',siteDark:'#4e3d60',player:'#f6e0b5',npc:'#e9b66c',ember:'#e5818a',verdant:'#77c5cf',path:'#f6d07d',select:'#fff0c2',background:'#30283f'}
};
function tileHash(x,y){let h=(Math.imul(x+11,73856093)^Math.imul(y+97,19349663)^(state.seed>>>0))>>>0;h=(Math.imul(h^(h>>>16),0x7feb352d))>>>0;return h/4294967296;}
function calcTransform(){
  const w=canvas.clientWidth,h=canvas.clientHeight,world=state.world;
  if(!w||!h)return null;
  const fit=Math.min(w/world.width,h/world.height),s=fit*camera.zoom;
  const visibleW=w/s,visibleH=h/s;
  camera.cx=visibleW>=world.width?world.width/2:bound(camera.cx,visibleW/2,world.width-visibleW/2);
  camera.cy=visibleH>=world.height?world.height/2:bound(camera.cy,visibleH/2,world.height-visibleH/2);
  return {w,h,s,ox:w/2-camera.cx*s,oy:h/2-camera.cy*s};
}
function initialCamera(){
  if(!state)return;
  const p=player(),world=state.world,w=canvas.clientWidth||640,h=canvas.clientHeight||480;
  const fit=Math.min(w/world.width,h/world.height);
  camera.zoom=bound(24/fit,1.4,5);camera.cx=p.x+.5;camera.cy=p.y+.5;drawSoon();
}
function keepPlayerVisible(){
  if(!state||!mapTransform||camera.zoom===1||drag)return;
  const p=player(),{w,h,s,ox,oy}=mapTransform,x=(p.x+.5)*s+ox,y=(p.y+.5)*s+oy;
  if(x<40||x>w-40||y<40||y>h-40){camera.cx=p.x+.5;camera.cy=p.y+.5;}
}
function circle(ctx,x,y,r,fill,stroke,width=1){
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function paintTile(ctx,terrain,x,y,s,ox,oy,p){
  const dx=ox+x*s,dy=oy+y*s,h=tileHash(x,y),colors=p[terrain==='road'?'grass':terrain]||p.grass;
  ctx.fillStyle=colors[Math.floor(h*colors.length)];ctx.fillRect(dx,dy,s+.4,s+.4);
  if(terrain==='road'){
    ctx.strokeStyle=p.road[Math.floor(h*p.road.length)];ctx.lineWidth=Math.max(2,s*.48);ctx.lineCap='round';
    ctx.beginPath();const cx=dx+s/2,cy=dy+s/2;
    for(const [a,b] of [[-1,0],[1,0],[0,-1],[0,1]]){const nx=x+a,ny=y+b;if(nx>=0&&ny>=0&&nx<state.world.width&&ny<state.world.height&&state.world.tiles[ny*state.world.width+nx]==='road'){ctx.moveTo(cx,cy);ctx.lineTo(cx+a*s*.52,cy+b*s*.52);}}
    ctx.stroke();ctx.lineCap='butt';circle(ctx,cx,cy,Math.max(1,s*.22),p.road[Math.floor(h*p.road.length)]);return;
  }
  if(s<9)return;
  const lx=dx+s*.5,ly=dy+s*.5;
  if(terrain==='forest'){
    for(let i=0;i<2+Math.floor(h*3);i++){const a=tileHash(x*7+i,y*11-i),b=tileHash(x*13-i,y*5+i),px=dx+s*(.12+.76*a),py=dy+s*(.12+.76*b),r=s*(.10+.10*tileHash(x-i,y+i*3));circle(ctx,px,py,r*1.15,p.treeLight);circle(ctx,px-s*.025,py-s*.045,r,p.tree);}
  }else if(terrain==='mountain'){
    ctx.fillStyle=p.ridge;ctx.globalAlpha=.36;ctx.beginPath();ctx.moveTo(dx+s*.1,dy+s*.78);ctx.lineTo(lx,dy+s*.13);ctx.lineTo(dx+s*.9,dy+s*.78);ctx.closePath();ctx.fill();ctx.globalAlpha=1;
    ctx.strokeStyle=p.ridge;ctx.lineWidth=Math.max(.5,s*.045);ctx.beginPath();ctx.moveTo(lx,dy+s*.13);ctx.lineTo(dx+s*.4,dy+s*.43);ctx.lineTo(dx+s*.49,dy+s*.38);ctx.stroke();
  }else if(terrain==='water'){
    ctx.strokeStyle=p.waterLine;ctx.globalAlpha=.5;ctx.lineWidth=Math.max(.5,s*.045);ctx.beginPath();ctx.moveTo(dx+s*.17,ly);ctx.quadraticCurveTo(lx,ly-s*.10,dx+s*.82,ly);ctx.stroke();ctx.globalAlpha=1;
  }else if(terrain==='grass'&&h>.55){
    ctx.strokeStyle=p.grassMark;ctx.globalAlpha=.45;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(lx,ly+s*.1);ctx.lineTo(lx-s*.07,ly-s*.04);ctx.moveTo(lx,ly+s*.1);ctx.lineTo(lx+s*.06,ly-s*.06);ctx.stroke();ctx.globalAlpha=1;
  }

}
function drawPath(points,p,{preview=false}={}){
  if(!points?.length)return;const {s,ox,oy}=mapTransform;
  context.beginPath();
  const p0=player();context.moveTo(ox+(p0.x+.5)*s,oy+(p0.y+.5)*s);
  for(const step of points)context.lineTo(ox+(step.x+.5)*s,oy+(step.y+.5)*s);
  context.strokeStyle=p.path;context.globalAlpha=preview?.6:.95;context.lineWidth=Math.max(2,s*.16);context.setLineDash([Math.max(3,s*.24),Math.max(3,s*.16)]);context.stroke();context.setLineDash([]);context.globalAlpha=1;
  const last=points.at(-1);circle(context,ox+(last.x+.5)*s,oy+(last.y+.5)*s,Math.max(3,s*.2),p.path,p.siteDark,1);
}
function drawSite(site,p){
  const {w,h,s,ox,oy}=mapTransform,x=ox+(site.x+.5)*s,y=oy+(site.y+.5)*s;
  if(x<0||x>w||y<0||y>h)return;
  const size=Math.max(7,s*.38),sel=selection.type==='site'&&selection.id===site.id;
  if(sel){circle(context,x,y,size+5,'rgba(255,235,170,.14)',p.select,2);}
  context.fillStyle=p.site;context.strokeStyle=p.siteDark;context.lineWidth=Math.max(1.1,s*.06);
  context.beginPath();context.moveTo(x,y-size*1.15);context.lineTo(x+size,y-size*.12);context.lineTo(x+size*.83,y+size);context.lineTo(x-size*.83,y+size);context.lineTo(x-size,y-size*.12);context.closePath();context.fill();context.stroke();
  context.fillStyle=p.siteDark;
  const glyph={village:'⌂',market:'¤',school:'学',farm:'田',grove:'木',mine:'◆',sanctum:'月',workshop:'⚒',ruin:'□'}[site.kind]||'·';
  context.font='bold '+Math.max(9,size*1.02)+'px system-ui';context.textAlign='center';context.textBaseline='middle';context.fillText(glyph,x,y+size*.04);
  if(s>15||sel) mapLabels.push({label:site.name,x,y,offset:size+5,priority:sel?3:1});
}
let mapLabels=[];
function drawLabels(p){
  const {w,h}=mapTransform,occupied=[];
  for(const {label,x,y,offset,priority} of mapLabels.sort((a,b)=>b.priority-a.priority)){
    context.font=(priority>=3?'bold ':'600 ')+'11px system-ui';
    let text=label;while(context.measureText(text).width>w-18&&text.length>2)text=text.slice(0,-2)+'…';
    const width=context.measureText(text).width+8,height=15,left=bound(x-width/2,2,Math.max(2,w-width-2));
    const choices=priority>=4?[y-offset-height-3,y+offset+3]:[y+offset+3,y-offset-height-3];
    const top=choices.find(v=>v>=2&&v+height<h-2&&!occupied.some(r=>left<r.left+r.width+3&&left+width+3>r.left&&v<r.top+r.height+2&&v+height+2>r.top));
    if(top===undefined)continue;
    occupied.push({left,top,width,height});
    context.fillStyle=p.background;context.globalAlpha=.93;context.fillRect(left,top,width,height);context.globalAlpha=1;
    context.fillStyle='#fff2d5';context.textAlign='center';context.textBaseline='middle';context.fillText(text,left+width/2,top+height/2);
  }
}

function drawActor(a,p,index,count){
  const {w,h,s,ox,oy}=mapTransform,tw=actorTween.get(a.id),now=performance.now();
  const ratio=tw?bound((now-tw.at)/(speed>4?130:220),0,1):1;
  let ax=tw?tw.x+(a.x-tw.x)*ratio:a.x,ay=tw?tw.y+(a.y-tw.y)*ratio:a.y;
  if(count>1&&a.id!=='player'){const angle=(index/count)*Math.PI*2;ax+=Math.cos(angle)*.21;ay+=Math.sin(angle)*.21;}
  const x=ox+(ax+.5)*s,y=oy+(ay+.5)*s,rad=Math.max(3.5,Math.min(9,s*.26));
  if(x<-15||x>w+15||y<-15||y>h+15)return;
  const selected=selection.type==='actor'&&selection.id===a.id,own=a.id==='player';
  if(selected||own)circle(context,x,y,rad+4,'rgba(15,22,19,.35)',own?p.select:'#fff',2);
  const robe=own?p.player:(p[a.faction]||p.npc);
  circle(context,x,y,rad,robe,'#27312c',1.3);circle(context,x,y-rad*.40,Math.max(2,rad*.4),'#f3cdaf','#362d26',.6);
  if(own){context.fillStyle='#27312c';context.fillRect(x-rad*.32,y+rad*.1,rad*.64,rad*.31);}
  if(selected||own)mapLabels.push({label:own?'Você':a.name,x,y,offset:rad+5,priority:own?4:3});
  actorHits.push({id:a.id,x,y,r:rad+4});
}
function drawMap(){
  raf=0;if(!state||$('simulator').hidden||!context)return;
  const t=calcTransform();if(!t)return;mapTransform=t;
  const dpr=Math.min(2,devicePixelRatio||1),bw=Math.round(t.w*dpr),bh=Math.round(t.h*dpr);
  if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;}
  context.setTransform(dpr,0,0,dpr,0,0);
  const p=palettes[state.profileId]||palettes.xianxia;
  context.fillStyle=p.background;context.fillRect(0,0,t.w,t.h);
  const {s,ox,oy}=t,world=state.world;
  const x0=Math.max(0,Math.floor(-ox/s)),y0=Math.max(0,Math.floor(-oy/s)),x1=Math.min(world.width,Math.ceil((t.w-ox)/s)),y1=Math.min(world.height,Math.ceil((t.h-oy)/s));
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)paintTile(context,world.tiles[y*world.width+x],x,y,s,ox,oy,p);
  const own=player();
  if(own?.job?.path?.length)drawPath(own.job.path,p);
  else if(hoverTile&&own?.alive&&passable(world,hoverTile.x,hoverTile.y))drawPath(hoverTile.path,p,{preview:true});
  if(selection.type==='tile'){
    context.strokeStyle=p.select;context.lineWidth=2;context.strokeRect(ox+selection.x*s+1,oy+selection.y*s+1,s-2,s-2);
  }
  mapLabels=[];for(const site of world.sites)drawSite(site,p);
  const grouped=new Map();actorHits=[];
  for(const a of state.actors.filter(a=>a.alive)){const key=a.x+','+a.y;let group=grouped.get(key);if(!group)grouped.set(key,group=[]);group.push(a);}
  for(const group of grouped.values())group.sort((a,b)=>Number(a.id==='player')-Number(b.id==='player')).forEach((a,i)=>drawActor(a,p,i,group.length));
  drawLabels(p);
  if([...actorTween.values()].some(tween=>performance.now()-tween.at<220))drawSoon();else actorTween.clear();
}
function drawSoon(){if(!raf)raf=requestAnimationFrame(drawMap);}
function screenTile(ev){
  if(!mapTransform)return null;const r=canvas.getBoundingClientRect(),px=ev.clientX-r.left,py=ev.clientY-r.top,t=mapTransform;
  const x=Math.floor((px-t.ox)/t.s),y=Math.floor((py-t.oy)/t.s);
  if(x<0||y<0||x>=state.world.width||y>=state.world.height)return null;
  return {x,y,px,py};
}
function mapClick(ev){
  if(!state)return;const pos=screenTile(ev);if(!pos)return;
  const hits=actorHits.filter(a=>Math.hypot(a.x-pos.px,a.y-pos.py)<=a.r).sort((a,b)=>Math.hypot(a.x-pos.px,a.y-pos.py)-Math.hypot(b.x-pos.px,b.y-pos.py));
  if(hits.length){setSelection({type:'actor',id:hits[0].id},{focus:true});return;}
  const site=siteAt(pos.x,pos.y);
  if(site){setSelection({type:'site',id:site.id},{focus:true});return;}
  setSelection({type:'tile',x:pos.x,y:pos.y});
  if(player().alive&&passable(state.world,pos.x,pos.y))issue({type:'move',x:pos.x,y:pos.y});
  else if(!passable(state.world,pos.x,pos.y))setFeedback('Esse terreno não pode ser atravessado.','warning',true);
}
function zoomBy(factor,point=null){
  if(!state)return;
  if(point&&mapTransform){
    const old=mapTransform;
    const wx=(point.x-old.ox)/old.s,wy=(point.y-old.oy)/old.s;camera.zoom=bound(camera.zoom*factor,1,6);
    const fit=Math.min(old.w/state.world.width,old.h/state.world.height),s=fit*camera.zoom;
    camera.cx=wx-(point.x-old.w/2)/s;camera.cy=wy-(point.y-old.h/2)/s;
  }else camera.zoom=bound(camera.zoom*factor,1,6);
  drawSoon();
}
canvas.addEventListener('pointerdown',ev=>{
  if(!state||ev.button>0)return;
  drag={id:ev.pointerId,x:ev.clientX,y:ev.clientY,cx:camera.cx,cy:camera.cy,moved:false};
  canvas.setPointerCapture(ev.pointerId);canvas.focus({preventScroll:true});
});
canvas.addEventListener('pointermove',ev=>{
  if(!state)return;
  if(drag&&drag.id===ev.pointerId){
    const dx=ev.clientX-drag.x,dy=ev.clientY-drag.y;
    if(Math.abs(dx)+Math.abs(dy)>8)drag.moved=true;
    if(drag.moved&&mapTransform){camera.cx=drag.cx-dx/mapTransform.s;camera.cy=drag.cy-dy/mapTransform.s;drawSoon();return;}
  }
  const tile=screenTile(ev);
  if(tile&&(tile.x!==hoverTile?.x||tile.y!==hoverTile?.y)){
    const p=player();hoverTile={x:tile.x,y:tile.y,path:p.alive&&passable(state.world,tile.x,tile.y)?findPath(state.world,p.x,p.y,tile.x,tile.y):null};drawSoon();
  }
});
canvas.addEventListener('pointerup',ev=>{
  if(!state||drag?.id!==ev.pointerId)return;const moved=drag.moved;drag=null;
  if(canvas.hasPointerCapture(ev.pointerId))canvas.releasePointerCapture(ev.pointerId);
  if(!moved)mapClick(ev);
});
canvas.addEventListener('pointercancel',()=>{drag=null;});
canvas.addEventListener('pointerleave',()=>{hoverTile=null;drawSoon();});
canvas.addEventListener('wheel',ev=>{
  if(!state)return;ev.preventDefault();const rect=canvas.getBoundingClientRect();zoomBy(ev.deltaY<0?1.16:1/1.16,{x:ev.clientX-rect.left,y:ev.clientY-rect.top});
},{passive:false});
new ResizeObserver(()=>drawSoon()).observe(canvas);
window.addEventListener('keydown',ev=>{
  if(!state||ev.defaultPrevented||ev.ctrlKey||ev.metaKey||ev.altKey||['INPUT','TEXTAREA','SELECT','BUTTON'].includes(ev.target?.tagName)||ev.target?.isContentEditable)return;
  const direction={w:[0,-1],a:[-1,0],s:[0,1],d:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[ev.key.length===1?ev.key.toLowerCase():ev.key];
  if(direction&&player()?.alive){
    ev.preventDefault();if(ev.repeat)return;
    const p=player(),x=p.x+direction[0],y=p.y+direction[1];
    if(!passable(state.world,x,y)){setFeedback('O caminho está bloqueado.','warning',true);return;}
    setSelection({type:'actor',id:'player'});issue({type:'move',x,y},{step:true,feedback:true});
  }else if(ev.key==='Escape'){ev.preventDefault();issue({type:'cancel'});}
  else if(ev.key===' '&&document.activeElement===canvas){ev.preventDefault();setPlaying(!playing);}
});
$('start-form').addEventListener('submit',start);$('random-seed').addEventListener('click',randomSeed);
$('toggle-play').addEventListener('click',()=>setPlaying(!playing));
$('single-step').addEventListener('click',()=>{setPlaying(false);tick(1);});
for(const b of document.querySelectorAll('[data-speed]'))b.addEventListener('click',()=>{
  speed=Number(b.dataset.speed);for(const n of document.querySelectorAll('[data-speed]'))n.setAttribute('aria-pressed',String(n===b));setPlaying(playing);
});
$('zoom-out').addEventListener('click',()=>zoomBy(1/1.4));$('zoom-in').addEventListener('click',()=>zoomBy(1.4));
$('zoom-fit').addEventListener('click',()=>{if(state){camera.zoom=1;camera.cx=state.world.width/2;camera.cy=state.world.height/2;drawSoon();}});
$('focus-player').addEventListener('click',()=>{if(state){initialCamera();setSelection({type:'actor',id:'player'});canvas.focus({preventScroll:true});}});
$('inspect-target').addEventListener('click',()=>{if(state){const [type,id]=$('map-target').value.split(':');setSelection({type,id},{focus:true});}});
$('map-target').addEventListener('change',()=>{if(state){const [type,id]=$('map-target').value.split(':');setSelection({type,id});}});
$('cancel-order').addEventListener('click',()=>issue({type:'cancel'}));
$('event-filter').addEventListener('change',()=>{eventLimit=20;renderChronicle();});
$('chronicle-more').addEventListener('click',()=>{eventLimit+=40;renderChronicle();});
$('export-save').addEventListener('click',exportSave);$('import-save').addEventListener('click',()=>$('save-input').click());$('import-start').addEventListener('click',()=>$('save-input').click());
$('save-input').addEventListener('change',importSave);$('new-world').addEventListener('click',newWorld);$('reload-save').addEventListener('click',reloadSave);$('continue-local').addEventListener('click',reloadSave);
window.addEventListener('storage',ev=>{if(state&&(ev.key===SAVE_KEY||ev.key===null)&&readStored()!==lastSavedText)showConflict();});
window.addEventListener('pagehide',()=>{if(state)persist();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state){setPlaying(false);persist();}});
for(const input of document.querySelectorAll('[name=profile]'))input.addEventListener('change',()=>{document.body.dataset.profile=input.value;});
for(const id of ['xianxia','xuanhuan'])if(PROFILES[id]?.description)$('desc-'+id).textContent=PROFILES[id].description;
randomSeed();lastSavedText=readStored();
if(lastSavedText!==null){
  try{restore(deserialize(lastSavedText));saveStatus('Jornada salva neste navegador');}
  catch(e){state=null;present();setFeedback('O save 0.2 não pôde ser aberto. Importe uma cópia ou inicie outra jornada após confirmação. '+e.message,'warning');}
}else{present();if(!storageReadable)setFeedback('Armazenamento local indisponível. Exporte a jornada para preservar o progresso.','warning');}
setInterval(()=>{if(playing&&state&&!document.hidden)tick(speed);},TICK_MS);
