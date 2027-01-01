import { newGame, act, getView, serialize, deserialize } from './game.mjs';

const SAVE_KEY = 'cultivacao.save.v1';
const SCALE_KEY = 'cultivacao.text-scale';
const MAX_SAVE_BYTES = 8 * 1024 * 1024;
const CHRONICLE_PAGE = 40;
const byId = id => document.getElementById(id);
const nf = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
let state = null;
let lastSavedText = null;
let chronicleLimit = CHRONICLE_PAGE;
let storageReadable = true;
let lastMapRealm = null;

const format = value => typeof value === 'number' && Number.isFinite(value) ? nf.format(value) : String(value ?? '—');
const realmName = realm => ['Mortal', 'Imortal', 'Superior'][realm] ?? format(realm);
const display = value => value === undefined || value === null || value === '' ? '—' : format(value);
// Rótulos de apresentação: os identificadores do motor e os saves não mudam.
const EVENT_LABELS = Object.freeze({
  alliance: 'Aliança', calamity: 'Calamidade', cosmic: 'Evento cósmico',
  decline: 'Declínio', dynasty: 'Mudança de dinastia', founding: 'Fundação',
  legacy: 'Legado', migration: 'Migração', omens: 'Presságio', peace: 'Paz',
  pilgrimage: 'Peregrinação', prosperity: 'Prosperidade', ruin: 'Ruínas',
  succession: 'Sucessão', trade: 'Comércio', unrest: 'Agitação', war: 'Guerra',
  'disciple-death': 'Morte de discípulo',
  jornada: 'Jornada', origem: 'Origem', morte: 'Morte', era: 'Era',
  cultivo: 'Cultivo', 'ascensão': 'Ascensão', reinos: 'Reinos',
  'tribulação': 'Tribulação', caminho: 'Caminho', 'domínio': 'Domínio',
  seitas: 'Seitas', 'ruínas': 'Ruínas', legado: 'Legado', 'mecânica': 'Mecânica',
  combate: 'Combate', maestria: 'Maestria', marco: 'Marco'
});
const eventKindLabel = kind => Object.hasOwn(EVENT_LABELS, kind) ? EVENT_LABELS[kind] : String(kind ?? '');


function make(tag, className, value) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (value !== undefined && value !== null) el.textContent = String(value);
  return el;
}

function placeFeedback(anchor) {
  const node = byId('feedback');
  if (anchor?.isConnected) anchor.after(node);
  else byId('feedback-home').append(node);
  node.classList.toggle('action-feedback', Boolean(anchor?.isConnected));
}

function status(message, kind = 'info', anchor) {
  const node = byId('feedback');
  node.hidden = !message;
  node.className = 'feedback feedback-' + kind;
  node.textContent = message || '';
  placeFeedback(anchor);
}

function saveSignal(message, bad = false) {
  const node = byId('save-status');
  node.textContent = message;
  node.classList.toggle('save-warning', bad);
}

function showConflict(message) {
  byId('reload-save').hidden = false;
  saveSignal('Conflito de gravação', true);
  status(message, 'warning');
}

function refreshStoredText() {
  try {
    const text = localStorage.getItem(SAVE_KEY);
    storageReadable = true;
    return text;
  } catch {
    storageReadable = false;
    return null;
  }
}

function localPersist() {
  if (!state) return false;
  try {
    const text = serialize(state);
    if (typeof text !== 'string') throw new Error('A serialização retornou um formato inválido.');
    const current = refreshStoredText();
    if (!storageReadable) {
      saveSignal('Armazenamento indisponível', true);
      return false;
    }
    if (current !== lastSavedText) {
      showConflict('Outra janela alterou o save. A jornada atual ainda está em memória: exporte-a antes de recarregar.');
      return false;
    }
    localStorage.setItem(SAVE_KEY, text);
    lastSavedText = text;
    byId('reload-save').hidden = true;
    saveSignal('Salvo neste navegador');
    return true;
  } catch {
    saveSignal('Não foi possível salvar localmente', true);
    return false;
  }
}

function seedRandom() {
  const value = new Uint32Array(1);
  crypto.getRandomValues(value);
  byId('world-seed').value = String(value[0]);
}

function presentGame() {
  byId('game-shell').hidden = !state;
  byId('onboarding').hidden = Boolean(state);
  byId('header-tools').hidden = !state;
  byId('continue-local').hidden = Boolean(state) || lastSavedText === null;
}

function meter(label, current, max) {
  const container = make('div', 'meter');
  const n = Number(current);
  const m = Number(max);
  const id = 'meter-' + label.toLowerCase().replace(/[^a-z]/g, '');
  const top = make('div', 'meter-label');
  const title = make('span', null, label);
  title.id = id;
  top.append(title, make('span', 'meter-value', display(current) + ' / ' + display(max)));
  container.append(top);
  if (Number.isFinite(m) && m > 0 && Number.isFinite(n)) {
    const progress = make('progress', 'meter-progress');
    progress.max = m;
    progress.value = Math.max(0, Math.min(n, m));
    progress.setAttribute('aria-labelledby', id);
    progress.textContent = format(n) + ' de ' + format(m);
    container.append(progress);
  }
  return container;
}

function statRow(label, value) {
  const row = make('div', 'stat-row');
  row.append(make('dt', null, label), make('dd', null, display(value)));
  return row;
}

function renderPlayer(player, stats) {
  byId('player-name').textContent = display(player.name);
  byId('player-stage').textContent = display(player.stage) + ' · ' + realmName(player.realm);
  byId('player-meters').replaceChildren(meter('Qi', player.qi, player.qiMax), meter('Saúde', player.health, player.healthMax));
  const statValues = [
    { label: 'Idade', value: display(player.age) + ' anos' },
    { label: 'Longevidade', value: display(player.life) + (typeof player.life === 'number' ? ' anos' : '') },
    { label: 'Pedras espirituais', value: player.stones },
    { label: 'Região', value: player.region },
  ];
  byId('stats-primary').replaceChildren(...statValues.map(item => statRow(item.label, item.value)));
  const more = [
    { label: 'Seita', value: player.sect },
    { label: 'Técnica', value: player.technique },
    ...(stats || [])
  ];
  const labels = new Set(statValues.map(item=>item.label));
  byId('stats-list').replaceChildren(...more.filter(item => {
    if (labels.has(item.label)) return false;
    labels.add(item.label);
    return true;
  }).map(item => statRow(item.label, item.value)));
}

function renderCombat(combat) {
  const panel = byId('battle-panel');
  panel.hidden = !combat;
  if (!combat) return;
  byId('enemy-name').textContent = display(combat.name);
  byId('enemy-description').textContent = display(combat.description);
  byId('enemy-meter').replaceChildren(meter('Vitalidade inimiga', combat.health, combat.healthMax));
}

function renderActions(actions, dead, combatActive) {
  const list = byId('action-list');
  // Read native disclosure state before re-rendering so an action does not close its own group.
  const previousOpen = new Map(Array.from(list.querySelectorAll('details[data-group]'), el => [el.dataset.group,el.open]));
  const groups = new Map();
  for (const action of (actions || [])) {
    const group = String(action.group || 'Outras ações');
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(action);
  }
  list.replaceChildren();
  for (const [name, groupActions] of groups) {
    const primary = name === 'Cultivação' || name === 'Mundo';
    const section = make(primary ? 'section' : 'details', primary ? 'action-group' : 'action-group secondary-group');
    section.dataset.group = name;
    if (primary) section.append(make('h3', null, name));
    else {
      section.open = (combatActive && name === 'Combate') || (previousOpen.get(name) ?? false);
      const summary = make('summary');
      const enabled = groupActions.filter(action => action.enabled !== false).length;
      summary.append(make('span','group-name',name), make('span','group-count', format(enabled) + ' disponíveis de ' + format(groupActions.length)));
      section.append(summary);
    }
    const grid = make('div', 'action-grid');
    for (const action of groupActions) {
      const button = make('button', 'action-card');
      button.type = 'button';
      button.dataset.action = String(action.id);
      button.dataset.actionId = String(action.id);
      button.disabled = action.enabled === false;
      button.append(make('span', 'action-label', action.label));
      if (action.description) button.append(make('span', 'action-description', action.description));
      if (action.reason && button.disabled) button.append(make('span', 'action-reason', action.reason));
      button.addEventListener('click', () => chooseAction(String(action.id)));
      grid.append(button);
    }
    section.append(grid);
    list.append(section);
  }
  if (!groups.size) list.append(make('p', 'muted', 'Nenhuma ação disponível.'));
  byId('end-message').hidden = !dead;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const svgNode = (tag, attrs = {}) => {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key,value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
};
function regionNumber(region) { return String(region.id).replace(/^r/, ' ').trim().padStart(2, '0'); }
function createRealmMap(regions, label) {
  const located = regions.filter(r=>Number.isFinite(r.x)&&Number.isFinite(r.y));
  if (!located.length) return null;
  const map = svgNode('svg', {class:'realm-map',viewBox:'0 0 100 100',role:'img','aria-label':'Mapa de '+label+': '+located.map(r=>regionNumber(r)+' '+r.name+(r.current?' (posição atual)':'')).join(', ')});
  const title = svgNode('title');title.textContent='Rotas de '+label;map.append(title);
  const nodes = new Map(located.map(r=>[String(r.id),r]));
  const drawn = new Set();
  for (const region of located) for (const target of (region.connections || [])) {
    const other = nodes.get(String(target));
    if (!other || other.id === region.id) continue;
    const key = [region.id,other.id].sort().join(':');
    if (drawn.has(key)) continue;
    drawn.add(key);
    const line = svgNode('line',{class:'map-link',x1:region.x,y1:region.y,x2:other.x,y2:other.y});
    map.append(line);
  }
  for (const region of located) {
    const marker = svgNode('g',{class:'map-node '+(region.current?'current':region.locked?'locked':region.visited?'visited':'unvisited'),transform:'translate('+region.x+' '+region.y+')'});
    const title = svgNode('title');title.textContent=region.name+(region.current?' — você está aqui':'');
    const circle = svgNode('circle',{r:4.4,cy:0,cx:0});
    const text = svgNode('text',{'text-anchor':'middle','dominant-baseline':'central',x:0,y:0});text.textContent=regionNumber(region);
    marker.append(title,circle,text);map.append(marker);
  }
  return map;
}

function renderRegions(regions) {
  const container = byId('region-grid');
  const previousOpen = new Map(Array.from(container.querySelectorAll('details[data-realm]'), el => [el.dataset.realm, el.open]));
  const current = (regions || []).find(region=>region.current);
  const currentRealm = current ? current.realmName || realmName(current.realm) : null;
  const previousCurrent = lastMapRealm;
  lastMapRealm = currentRealm;
  const groups = new Map();
  container.replaceChildren();
  for (const region of (regions || [])) {
    const name = region.realmName || realmName(region.realm);
    if (!groups.has(name)) {
      const group = make('details', 'region-group');
      group.dataset.realm = name;
      group.open = name === currentRealm || (name !== previousCurrent && previousOpen.get(name) === true);
      const summary = make('summary',null,name);
      const grid = make('div','region-grid');
      group.append(summary,grid);
      container.append(group);
      groups.set(name,{group,grid,regions:[]});
    }
    const {group,grid,regions:groupRegions} = groups.get(name);
    groupRegions.push(region);
    if (region.current) group.open = true;
    const card = make('article', 'region-card ' + (region.current ? 'current' : region.visited ? 'visited' : 'unvisited'));
    card.dataset.region = String(region.id);
    if (region.current) card.setAttribute('aria-current', 'location');
    const header = make('div', 'region-header');
    const heading = make('h3');
    heading.append(make('span','region-number',regionNumber(region)+' '),document.createTextNode(region.name));
    header.append(heading, make('span', 'region-badge', region.realmName || realmName(region.realm)));
    card.append(header);
    if (region.description) card.append(make('p', 'region-description', region.description));
    card.append(make('p', 'region-state', region.current ? 'Você está aqui' : [region.visited ? 'Visitado' : 'Não visitado', region.locked ? 'Bloqueado' : region.reachable === false ? 'Inacessível' : region.reachable ? 'Acessível' : ''].filter(Boolean).join(' · ')));
    grid.append(card);
  }
  for (const [label,{group,grid,regions:groupRegions}] of groups) {
    const map=createRealmMap(groupRegions,label);
    if (map) grid.before(map);
    if (label === currentRealm) container.prepend(group);
  }
  if (!groups.size) container.append(make('p', 'muted', 'Ainda não há regiões conhecidas.'));
}

function renderRecords(id, rows, empty) {
  const list = byId(id);
  list.replaceChildren();
  if (!rows || !rows.length) {
    list.append(make('li', 'muted empty-record', empty));
    return;
  }
  for (const row of rows) {
    const item = make('li', 'record-row');
    const head = make('div', 'record-header');
    head.append(make('strong', null, row.name));
    if (row.quantity !== undefined && row.quantity !== null) head.append(make('span', 'record-quantity', '× ' + display(row.quantity)));
    item.append(head);
    if (row.description) item.append(make('p', null, row.description));
    const marks = [
      row.playerFounded ? 'Fundada por sua linhagem' : '',
      Number.isInteger(row.generation) ? 'Geração ' + format(row.generation) : '',
      typeof row.visited === 'boolean' ? row.visited ? 'Visitada' : 'Não visitada' : ''
    ].filter(Boolean);
    if (marks.length) item.append(make('p','muted',marks.join(' · ')));
    if (Array.isArray(row.disciples) && row.disciples.length) {
      const details = make('details', 'subsection');
      details.append(make('summary', null, 'Discípulos (' + format(row.disciples.length) + ')'));
      const members = make('ul', 'record-list');
      for (const disciple of row.disciples) members.append(make('li', null, [disciple.name, typeof disciple.age === 'number' ? format(disciple.age) + ' anos' : '', disciple.realm === undefined ? '' : realmName(disciple.realm)].filter(Boolean).join(' · ')));
      details.append(members);
      item.append(details);
    }
    if (Array.isArray(row.lineage) && row.lineage.length) {
      const details = make('details', 'subsection');
      details.append(make('summary', null, 'História da linhagem'));
      const history = make('ul', 'record-list');
      for (const event of row.lineage.slice(-20).reverse()) history.append(make('li', null, typeof event === 'string' ? event : 'Ano ' + display(event.year) + ' · ' + display(event.text)));
      details.append(history);
      item.append(details);
    }
    list.append(item);
  }
}

function renderChronicle(events) {
  const list = byId('chronicle-list');
  const source = Array.isArray(events) ? events : [];
  const recent = source.slice(-chronicleLimit).reverse();
  list.replaceChildren();
  for (const event of recent) {
    const item = make('li', 'chronicle-item');
    const year = make('time', null, 'Ano ' + display(event.year));
    const body = make('div', 'chronicle-body');
    if (event.kind) body.append(make('span', 'chronicle-kind', eventKindLabel(event.kind)));
    body.append(make('p', null, event.text));
    item.append(year, body);
    list.append(item);
  }
  if (!recent.length) list.append(make('li', 'muted empty-record', 'As primeiras páginas aguardam sua história.'));
  byId('chronicle-count').textContent = source.length ? 'Mostrando ' + format(recent.length) + ' de ' + format(source.length) + ' acontecimentos' : '';
  byId('chronicle-more').hidden = recent.length >= source.length;
}

function checkedView(candidate) {
  const view = getView(candidate);
  if (!view || typeof view.player !== 'object' || view.player === null ||
      !Number.isFinite(view.year)) throw new Error('Estado de jogo inválido.');
  for (const key of ['stats', 'regions', 'sects', 'inventory', 'chronicle', 'actions']) {
    if (!Array.isArray(view[key]) || view[key].some(item => !item || typeof item !== 'object')) {
      throw new Error('Seção de jogo inválida: ' + key);
    }
  }
  if (view.combat !== null && view.combat !== undefined && typeof view.combat !== 'object') throw new Error('Confronto inválido.');
  return view;
}

function render(view) {
  placeFeedback();
  presentGame();
  if (!state) return;
  view = view || checkedView(state);
  byId('year-title').textContent = 'Ano ' + display(view.year);
  byId('goal').textContent = view.goal || '';
  byId('realm-summary').textContent = view.dead ? 'Legado' : realmName(view.player.realm);
  renderPlayer(view.player, view.stats);
  renderCombat(view.combat);
  renderActions(view.actions, view.dead, Boolean(view.combat));
  renderRegions(view.regions);
  renderRecords('inventory-list', view.inventory, 'O inventário está vazio.');
  renderRecords('sects-list', view.sects, 'Nenhum vínculo de seita registrado.');
  renderRecords('ruins-list', view.ruins || [], 'Nenhuma ruína conhecida nesta região ou linhagem.');
  const milestones = byId('milestone-list');
  milestones.replaceChildren();
  for (const event of (view.milestones || []).slice(-30).reverse()) {
    const item = make('li', 'chronicle-item');
    item.append(make('time', null, 'Ano ' + display(event.year)), make('p', 'chronicle-body', event.text));
    milestones.append(item);
  }
  if (!milestones.childElementCount) milestones.append(make('li', 'muted', 'Nenhum marco registrado.'));
  const epochs = Array.isArray(view.historyArchive) ? view.historyArchive : [];
  byId('history-archive').hidden = !epochs.length;
  const archive = byId('archive-list');
  archive.replaceChildren();
  for (const epoch of epochs.slice().reverse()) {
    const item = make('li','chronicle-item');
    const body = make('div','chronicle-body');
    body.append(make('p','chronicle-kind', format(epoch.count) + ' acontecimentos compactados'));
    const kinds = Array.isArray(epoch.kinds) ? epoch.kinds : [];
    if (kinds.length) body.append(make('p','muted',kinds.map(k=>eventKindLabel(k.kind)+': '+format(k.count)).join(' · ')));
    for (const [name,event] of [['Primeiro',epoch.first],['Último',epoch.last]]) {
      if (event) body.append(make('p',null,name+' · Ano '+display(event.year)+' · '+display(event.text)));
    }
    item.append(make('time',null,'Anos '+display(epoch.firstYear)+' – '+display(epoch.lastYear)),body);
    archive.append(item);
  }
  renderChronicle(view.chronicle);
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

function chooseAction(id) {
  if (!state) return;
  if (id === 'restart' && !window.confirm('Iniciar uma nova história substituirá a jornada e a crônica atuais. Exporte-as antes, caso deseje preservá-las. Continuar?')) return;
  const scroll = window.scrollY;
  const combatWasActive = !byId('battle-panel').hidden;
  const clicked = Array.from(byId('action-list').querySelectorAll('button')).find(b => b.dataset.action === id);
  const group = clicked?.closest('.action-group')?.dataset.group;
  try {
    const result = act(state, id);
    if (!result || result.ok !== true) {
      status(result?.message || 'A ação não pôde ser realizada.', 'warning', clicked);
      return;
    }
    const view = checkedView(result.state);
    const previous = state;
    state = result.state;
    chronicleLimit = CHRONICLE_PAGE;
    try { render(view); } catch (error) { state = previous; render(); throw error; }
    const saved = localPersist();
    const buttons = Array.from(byId('action-list').querySelectorAll('button:not(:disabled)'));
    const next = buttons.find(b => b.dataset.action === id) ||
      buttons.find(b => b.closest('.action-group')?.dataset.group === group) ||
      buttons.find(b => !b.closest('details') || b.closest('details').open) ||
      buttons[0];
    if (next?.closest('details')) next.closest('details').open = true;
    if (saved) status(result.message || 'Decisão registrada.', 'success', next);
    else if (byId('reload-save').hidden) status((result.message || 'Decisão registrada.') + ' Aviso: o save local não foi gravado. Exporte uma cópia.', 'warning', next);
    else placeFeedback(next);
    (next || byId('actions-panel')).focus({ preventScroll: true });
    if (!combatWasActive && view.combat) {
      byId('battle-panel').scrollIntoView({ block: 'start', behavior: 'instant' });
    } else {
      window.scrollTo({ left: 0, top: scroll, behavior: 'instant' });
    }
    const target = next || byId('actions-panel');
    const bounds = target.getBoundingClientRect();
    if (bounds.bottom <= 0 || bounds.top >= window.innerHeight || (next && (bounds.top < 0 || bounds.bottom > window.innerHeight))) {
      target.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  } catch (error) {
    status('Erro ao realizar a ação: ' + errorMessage(error), 'error', clicked);
  }
}

function start(event) {
  event.preventDefault();
  const name = byId('character-name').value.trim();
  const seed = Number(byId('world-seed').value);
  if (!name || name.length > 60 || !Number.isInteger(seed) || seed < 0 || seed > 4294967295 || byId('world-seed').value.trim() === '') {
    status('Digite um nome e uma semente inteira de 0 a 4.294.967.295.', 'warning');
    return;
  }
  if (lastSavedText !== null && !window.confirm('Já existe uma jornada salva. A nova jornada substituirá a cópia local. Deseja continuar?')) return;
  try {
    const candidate = newGame(seed, name);
    const view = checkedView(candidate);
    state = candidate;
    chronicleLimit = CHRONICLE_PAGE;
    render(view);
    const saved = localPersist();
    if (saved) status('Sua jornada começou.', 'success');
    else if (byId('reload-save').hidden) status('Sua jornada começou, mas não foi salva no navegador. Exporte uma cópia.', 'warning');
    byId('year-title').focus();
  } catch (error) {
    state = null;
    presentGame();
    status('Não foi possível iniciar: ' + errorMessage(error), 'error');
  }
}

function exportSave() {
  if (!state) return;
  try {
    const blob = new Blob([serialize(state)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = make('a');
    a.href = url;
    a.download = 'cultivacao-' + new Date().toISOString().slice(0, 19).replace(/:/g, '-') + '.json';
    a.hidden = true;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status('Exportação preparada.', 'success');
  } catch (error) {
    status('Não foi possível exportar: ' + errorMessage(error), 'error');
  }
}

async function importSave(event) {
  const input = event.target;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (file.size > MAX_SAVE_BYTES) {
    status('Arquivo acima de 8 MiB. O save atual foi preservado.', 'error');
    return;
  }
  try {
    const candidate = deserialize(await file.text());
    // Validate the view before replacing any state or storage.
    const checked = checkedView(candidate);
    if ((state || lastSavedText !== null) && !window.confirm('Importar substituirá a jornada atual. Confirme somente se já guardou uma cópia da jornada que deseja manter.')) return;
    const previous = state;
    state = candidate;
    chronicleLimit = CHRONICLE_PAGE;
    try { render(checked); } catch (error) { state = previous; render(); throw error; }
    const saved = localPersist();
    if (saved) status('Jornada importada e salva neste navegador.', 'success');
    else if (byId('reload-save').hidden) status('Jornada importada em memória; não foi salva localmente. Exporte uma cópia.', 'warning');
    byId('year-title').focus();
  } catch (error) {
    status('Importação recusada. A jornada atual foi preservada: ' + errorMessage(error), 'error');
  }
}

function newLife() {
  if (!window.confirm('Voltar ao início? Sua jornada local só será substituída quando iniciar outra. Exporte-a antes se quiser manter uma cópia.')) return;
  state = null;
  chronicleLimit = CHRONICLE_PAGE;
  presentGame();
  byId('character-name').focus();
  status('Escolha um nome e uma semente, ou importe uma jornada.', 'info');
}

function reloadSave(event) {
  if (state && !window.confirm('Recarregar a jornada gravada por outra janela? Exporte primeiro a jornada atual se quiser preservá-la.')) return;
  const text = refreshStoredText();
  if (!storageReadable || text === null) {
    status('Não há um save local acessível para recarregar.', 'warning');
    return;
  }
  try {
    const candidate = deserialize(text);
    const view = checkedView(candidate);
    const previous = state;
    state = candidate;
    try { render(view); } catch (error) { state = previous; render(); throw error; }
    lastSavedText = text;
    chronicleLimit = CHRONICLE_PAGE;
    byId('reload-save').hidden = true;
    saveSignal('Salvo neste navegador');
    status('Jornada local recarregada.', 'success');
  } catch (error) {
    status('Não foi possível recarregar. Jornada em memória preservada: ' + errorMessage(error), 'error');
  }
}

function applyTextScale(scale) {
  const value = scale === 'large' ? 'large' : 'normal';
  document.documentElement.dataset.textScale = value;
  byId('text-scale').value = value;
  try { localStorage.setItem(SCALE_KEY, value); } catch { /* setting is optional */ }
}

byId('random-seed').addEventListener('click', seedRandom);
byId('start-form').addEventListener('submit', start);
byId('export-save').addEventListener('click', exportSave);
byId('import-save').addEventListener('click', () => byId('save-input').click());
byId('import-from-start').addEventListener('click', () => byId('save-input').click());
byId('save-input').addEventListener('change', importSave);
byId('new-life').addEventListener('click', newLife);
byId('reload-save').addEventListener('click', reloadSave);
byId('continue-local').addEventListener('click', reloadSave);
byId('chronicle-more').addEventListener('click', () => {
  if (!state) return;
  chronicleLimit += CHRONICLE_PAGE;
  renderChronicle(getView(state).chronicle);
});
byId('text-scale').addEventListener('change', event => applyTextScale(event.target.value));
window.addEventListener('storage', event => {
  if (state && (event.key === SAVE_KEY || event.key === null) && refreshStoredText() !== lastSavedText) {
    showConflict('Outra janela alterou o save. Exporte esta jornada ou recarregue a versão gravada.');
  }
});
seedRandom();
try { applyTextScale(localStorage.getItem(SCALE_KEY)); } catch { applyTextScale('normal'); }
lastSavedText = refreshStoredText();
if (lastSavedText !== null) {
  try {
    const candidate = deserialize(lastSavedText);
    const view = checkedView(candidate);
    state = candidate;
    render(view);
    saveSignal('Salvo neste navegador');
  } catch (error) {
    state = null;
    presentGame();
    status('O save local não pôde ser aberto. Importe uma cópia válida ou inicie outra jornada após confirmar a substituição. ' + errorMessage(error), 'warning');
  }
} else {
  presentGame();
  if (!storageReadable) status('Armazenamento local indisponível. Exporte sua jornada para não perder o progresso.', 'warning');
}
