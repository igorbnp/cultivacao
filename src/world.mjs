// Motor de eras: estado serializável, sem DOM, relógio ou aleatoriedade externa.
// Cada acontecimento tem ano marcado; dividir um salto não muda a história.
export const WORLD_LIMITS = Object.freeze({
  yearsPerAdvance: 60_000_000, sects: 80, ruins: 96, npcActive: 28,
  playerFoundations: 24, playerActive: 6, disciplesActive: 20, disciplesArchive: 40,
  lineage: 24, civilizationArchive: 72
});

const PREFIX = ['Névoa', 'Jade', 'Âmbar', 'Lótus', 'Lua', 'Orvalho', 'Cipreste', 'Pérola', 'Ônix', 'Aurora', 'Cinábrio', 'Prata'];
const SECT_END = ['do Sino Branco', 'do Pavilhão do Vento', 'da Garça de Bronze', 'do Jardim de Jade', 'da Montanha Oca', 'da Estrela Interior', 'do Alvorecer Silencioso', 'da Chama Serena', 'da Pedra Sonhadora', 'do Espelho Velado'];
const POLITY = ['Dinastia', 'Confederação', 'Casa', 'Império', 'Liga'];
const REALMS = [
  {name:'Mundo mortal', life:100, population:24_000},
  {name:'Domínio imortal', life:4_000, population:9_000},
  {name:'Céus superiores', life:90_000, population:2_000}
];
const TERRAINS = [
  ['Vale das Candeias', 'vale agrícola atravessado por um rio espiritual', 0, 17,18, 'xianxia'],
  ['Cordilheira do Fio de Jade', 'montanhas e cavernas de meditação', 0, 47,15, 'xianxia'],
  ['Costa dos Sinos', 'portos, mercadores e ilhas de névoa', 0, 78,22, 'xianxia'],
  ['Bosque das Raízes Claras', 'bosques onde crescem ervas espirituais', 0, 27,61, 'xianxia'],
  ['Ermo das Sete Dunas', 'rotas de caravanas, vento e areia antiga', 0, 69,66, 'xianxia'],
  ['Pico da Estrela Baixa', 'terra de nuvens densas, pedras imortais e mestres errantes', 1, 16,25, 'xianxia'],
  ['Mar das Lanternas Celestes', 'arquipélago imortal, mercados e peregrinos', 1, 53,15, 'xianxia'],
  ['Jardim das Dez Fontes', 'fontes que transformam essências em novas formas', 1, 80,51, 'xianxia'],
  ['Planalto do Relâmpago Manso', 'planalto de formações antigas e tempestades espirituais', 1, 30,75, 'xianxia'],
  ['Abóbada das Nove Luas', 'céu de inscrições vivas e montanhas suspensas', 2, 19,17, 'xianxia'],
  ['Palácio do Horizonte', 'cidades flutuantes, ligadas por pontes de luz', 2, 50,39, 'xianxia'],
  ['Mar de Estrelas Silentes', 'ilhas cósmicas de meditação sobre o princípio das coisas', 2, 81,22, 'xianxia'],
  ['Floresta do Tempo Longo', 'refúgios em que as eras deixam vestígios no tronco das árvores', 2, 39,76, 'xianxia'],
  ['Coroa dos Sóis Invertidos', 'domínios de gravidade mutável e órbitas vivas', 2, 76,68, 'xuanhuan', 'Gravidade celeste'],
  ['Vazio das Máscaras Estelares', 'fronteira em que matéria e memória se dissolvem', 2, 92,84, 'xuanhuan', 'Vazio primordial']
];

function clamp(value, low, high) { return Math.min(high, Math.max(low, value)); }
function uint(value) {
  if (!Number.isSafeInteger(value)) throw new TypeError('A semente deve ser um inteiro seguro.');
  return value >>> 0;
}
function random(w) {
  w.rng = (Math.imul(1664525, w.rng) + 1013904223) >>> 0;
  return w.rng / 0x100000000;
}
function int(w, low, high) { return low + Math.floor(random(w) * (high - low + 1)); }
function pick(w, list) { return list.length > 0 ? list[int(w, 0, list.length - 1)] : null; }
const active = w => w.sects.filter(s => s.status === 'active');
const localActive = (w, regionId) => active(w).filter(s => s.regionId === regionId);
function cleanName(name, limit = 64) {
  return typeof name === 'string' ? name.trim().slice(0, limit) : '';
}
function addLineage(s, year, text) {
  s.lineage.push({year,text});
  if (s.lineage.length > WORLD_LIMITS.lineage) s.lineage.splice(1, s.lineage.length - WORLD_LIMITS.lineage);
}
function addEvent(events, year, kind, text) { events.push({year,kind,text}); }
export function getRegion(w, id) { return w.regions.find(r => r.id === id) ?? null; }
function polityName(w) { return pick(w, POLITY) + ' de ' + pick(w, PREFIX); }
function sectName(w) { return 'Seita ' + pick(w, SECT_END) + ' · ' + pick(w, PREFIX); }
function newCivilization(w, region, generation = 1) {
  const realm = REALMS[region.realm];
  return {id:'c'+(++w.nextCivilizationId), regionId:region.id, name:polityName(w),
    foundedYear:w.year, generation, population:int(w, realm.population, realm.population*4),
    wealth:int(w,35,95), stability:int(w,45,90), status:'active'};
}
function nextInterval(w) {
  const year = w.year;
  const window = year < 250 ? [4,12] : year < 2500 ? [20,60]
    : year < 25000 ? [100,320] : year < 250000 ? [800,2600]
    : year < 2500000 ? [7000,22000] : [25000,80000];
  return int(w,...window);
}
function pruneOld(w) {
  while (w.sects.length > WORLD_LIMITS.sects) {
    const i = w.sects.findIndex(s => s.status === 'fallen' && !s.playerFounded);
    if (i < 0) break;
    w.sects.splice(i,1);
  }
  while (w.ruins.length > WORLD_LIMITS.ruins) {
    const i = w.ruins.findIndex(r => !r.playerFounded);
    if (i < 0) break;
    w.ruins.splice(i,1);
  }
  if (w.civilizationHistory.length > WORLD_LIMITS.civilizationArchive)
    w.civilizationHistory.splice(0,w.civilizationHistory.length-WORLD_LIMITS.civilizationArchive);
}
function makeSect(w, region, name, founder, playerFounded) {
  const s = {
    id:'s'+(++w.nextSectId), name, regionId:region.id, founder, playerFounded,
    foundedYear:w.year, age:0, status:'active', power:playerFounded ? 40 : int(w,25,68),
    wealth:playerFounded ? 50 : int(w,25,85), reputation:int(w,20,45),
    generation:1, lineage:[], disciples:[], deceasedDisciples:0
  };
  addLineage(s,w.year,founder+' fundou '+name+'.');
  w.sects.push(s);
  w.metrics.sectFoundations++;
  pruneOld(w);
  return s;
}
export function foundSect(w, regionId, name, founder) {
  const region = getRegion(w,regionId);
  const n = cleanName(name);
  const f = cleanName(founder);
  if (!region || !n || !f || w.sects.filter(s=>s.playerFounded).length>=WORLD_LIMITS.playerFoundations
    || active(w).filter(s=>s.playerFounded).length>=WORLD_LIMITS.playerActive
    || active(w).some(s=>s.regionId===regionId && s.name===n)) return null;
  return makeSect(w,region,n,f,true);
}
export function trainDisciple(w, sectId, name) {
  const s=w.sects.find(x=>x.id===sectId);
  const n=cleanName(name);
  if(!s || s.status!=='active' || !n || s.disciples.filter(d=>d.status==='active').length>=WORLD_LIMITS.disciplesActive) return null;
  const r=getRegion(w,s.regionId);
  const age=int(w,16,28), realm=r.realm, longevity=REALMS[realm].life+int(w,0,Math.floor(REALMS[realm].life/2));
  const d={id:'d'+(++w.nextDiscipleId), name:n, bornYear:w.year-age, joinedYear:w.year,
    deathYear:w.year-age+longevity, age, realm, talent:int(w,20,95), status:'active'};
  s.disciples.push(d);
  while(s.disciples.length>WORLD_LIMITS.disciplesArchive){
    const i=s.disciples.findIndex(x=>x.status!=='active');
    if(i<0) break;
    s.disciples.splice(i,1);
  }
  s.power=clamp(s.power+2,1,1000);
  addLineage(s,w.year,n+' entrou como discípulo.');
  w.metrics.disciplesTrained++;
  return d;
}
export function createWorld(seed = 1) {
  const s=uint(seed);
  const w={seed:s,year:0,rng:s,nextSectId:0,nextDiscipleId:0,nextCivilizationId:0,nextEventYear:0,
    regions:[], sects:[], ruins:[], civilizations:[], civilizationHistory:[], epoch:0,
    metrics:{events:0, wars:0, trade:0, migrations:0, calamities:0,
      sectFoundations:0, sectCollapses:0, dynastyChanges:0, disciplesTrained:0, discipleDeaths:0, successions:0}};
  w.regions=TERRAINS.map(([base,terrain,realm,x,y,path,law],i)=>({
    id:'r'+(i+1),name:base+' · '+pick(w,PREFIX),realm,path,law:law??null,description:terrain,
    x:clamp(x+int(w,-3,3),0,100),y:clamp(y+int(w,-3,3),0,100),
    qi:int(w,25+realm*15,60+realm*17),danger:int(w,10+realm*20,35+realm*22),
    climate:int(w,35,85), prosperity:int(w,25,80), connections:[]
  }));
  // Conexões intrarreino, incluindo os dois domínios opcionais; o jogo decide o desbloqueio.
  for(const r of w.regions) {
    r.connections=w.regions.filter(v=>v.id!==r.id && v.realm===r.realm)
      .sort((a,b)=>(a.x-r.x)**2+(a.y-r.y)**2-((b.x-r.x)**2+(b.y-r.y)**2))
      .slice(0,3).map(v=>v.id);
  }
  for(const r of w.regions) {
    w.civilizations.push(newCivilization(w,r));
    makeSect(w,r,sectName(w), 'Mestre '+pick(w,PREFIX),false);
  }
  // O censo inicial não representa ainda fatos ocorridos durante o jogo.
  w.metrics.sectFoundations=0;
  w.nextEventYear=nextInterval(w);
  return w;
}
function collapse(w,s,reason,events) {
  if(s.status!=='active') return;
  s.status='fallen';
  s.fallenYear=w.year;
  s.power=0; s.wealth=0;
  addLineage(s,w.year,'Ruína: '+reason+'.');
  w.ruins.push({
    id:'ruin-'+s.id,sectId:s.id,regionId:s.regionId,name:'Ruínas de '+s.name,
    year:w.year, foundedYear:s.foundedYear, founder:s.founder, playerFounded:s.playerFounded,
    reason,lineage:s.lineage.map(e=>({...e})),generation:s.generation
  });
  w.metrics.sectCollapses++;
  addEvent(events,w.year,'ruin',s.name+' caiu em ruína: '+reason+'.');
  pruneOld(w);
}
function changeDynasty(w,c,region,events) {
  const replacement=newCivilization(w,region,c.generation+1);
  c.status='fallen';c.endedYear=w.year;
  w.civilizationHistory.push({...c});
  w.civilizations[w.civilizations.indexOf(c)]=replacement;
  w.metrics.dynastyChanges++;
  addEvent(events,w.year,'dynasty',c.name+' deu lugar a '+replacement.name+' em '+region.name+'.');
  pruneOld(w);
}
function adjust(s, power, wealth) {
  s.power=clamp(s.power+power,0,1000);
  s.wealth=clamp(s.wealth+wealth,0,1000);
}
function worldEvent(w,events) {
  const r=pick(w,w.regions);
  const c=w.civilizations.find(x=>x.regionId===r.id);
  const here=localActive(w,r.id);
  const s=pick(w,here);
  const kind=int(w,0,9);
  w.metrics.events++;
  w.epoch++;
  switch(kind) {
    case 0: {
      const boost=int(w,4,14);r.qi=clamp(r.qi+boost,1,100);
      r.prosperity=clamp(r.prosperity+boost,1,100);
      c.population=clamp(Math.round(c.population*1.12),100,1_000_000);
      c.wealth=clamp(c.wealth+boost,0,100);
      for(const f of here) adjust(f,boost,boost);
      addEvent(events,w.year,'prosperity','Uma corrente de qi fértil enriqueceu '+r.name+'; novas vilas e jardins de ervas surgiram.');
      break;
    }
    case 1: {
      r.danger=clamp(r.danger+int(w,3,13),1,100);
      r.qi=clamp(r.qi-int(w,3,11),1,100);
      r.prosperity=clamp(r.prosperity-10,1,100);
      c.stability=clamp(c.stability-18,0,100);
      c.population=Math.max(100,Math.round(c.population*0.9));
      w.metrics.calamities++;
      for(const f of here) {
        adjust(f,-int(w,4,16),-int(w,6,17));
        if(f.power<10 || f.wealth===0) collapse(w,f,'calamidade espiritual sem reservas',events);
      }
      addEvent(events,w.year,'calamity','Uma tempestade espiritual assolou '+r.name+'; as rotas e reservas enfraqueceram.');
      break;
    }
    case 2: {
      const rivals=active(w).filter(f=>f.id!==s?.id && getRegion(w,f.regionId).realm===r.realm);
      const enemy=pick(w,rivals);
      if(!s || !enemy) {
        addEvent(events,w.year,'peace','Mediadores evitaram uma disputa em '+r.name+'.');
        break;
      }
      const winner=s.power+int(w,0,50)>=enemy.power+int(w,0,50)?s:enemy;
      const loser=winner===s?enemy:s;
      const damage=int(w,10,30);
      adjust(winner,int(w,2,10),int(w,3,12));adjust(loser,-damage,-Math.floor(damage/2));
      w.metrics.wars++;
      const declaration=winner.name+' venceu '+loser.name+' numa disputa por uma veia espiritual.';
      addLineage(winner,w.year,declaration);addLineage(loser,w.year,declaration);
      addEvent(events,w.year,'war',declaration);
      if(loser.power<12 || loser.wealth===0) collapse(w,loser,'derrota na guerra',events);
      break;
    }
    case 3: {
      const trade=int(w,5,18);c.wealth=clamp(c.wealth+trade,0,100);
      r.prosperity=clamp(r.prosperity+5,1,100);
      for(const f of here) adjust(f,1,trade);
      w.metrics.trade++;
      addEvent(events,w.year,'trade','Caravanas trocaram pílulas, minérios e talismãs em '+r.name+'; o comércio cresceu.');
      break;
    }
    case 4: {
      const capacity=active(w).filter(f=>!f.playerFounded).length < WORLD_LIMITS.npcActive;
      if(capacity && here.filter(f=>!f.playerFounded).length<3) {
        const founded=makeSect(w,r,sectName(w), 'Mestre '+pick(w,PREFIX),false);
        addEvent(events,w.year,'founding',founded.name+' nasceu em '+r.name+'.');
      } else {
        if(s) adjust(s,4,6);
        addEvent(events,w.year,'alliance','Pequenos clãs de '+r.name+' uniram recursos em vez de fundar outra seita.');
      }
      break;
    }
    case 5: {
      if(!s){addEvent(events,w.year,'legacy','Escribas redescobriram inscrições em '+r.name+'.');break;}
      s.generation++;
      w.metrics.successions++;
      const d=pick(w,s.disciples.filter(x=>x.status==='active'));
      if(d){
        const oldDeath=d.deathYear;
        if(d.realm<2 && d.talent>=50) {
          d.realm++;
          d.deathYear=Math.max(oldDeath,d.bornYear+REALMS[d.realm].life);
        }
        const t=d.name+' assumiu funções de mestre na geração '+s.generation+'.';
        addLineage(s,w.year,t);addEvent(events,w.year,'succession',s.name+': '+t);
      } else {
        const t='A geração '+s.generation+' reinterpretou as técnicas da fundação.';
        addLineage(s,w.year,t);addEvent(events,w.year,'succession',s.name+': '+t);
      }
      adjust(s,3,0);
      break;
    }
    case 6: {
      const age=w.year-c.foundedYear;
      // Ruptura dinástica muda de fato a população/riqueza e a identidade regional.
      if(c.stability<=25 || age>REALMS[r.realm].life*4) changeDynasty(w,c,r,events);
      else {
        c.stability=clamp(c.stability-int(w,5,20),0,100);
        addEvent(events,w.year,'unrest',c.name+' enfrentou uma crise de sucessão; a estabilidade caiu.');
      }
      break;
    }
    case 7: {
      const old=s && w.year-s.foundedYear>REALMS[r.realm].life*3;
      const hasFollowers=s?.disciples.some(d=>d.status==='active');
      if(old && !hasFollowers && (s.power<70 || int(w,0,99)<35)) {
        collapse(w,s,'o ensinamento perdeu herdeiros ao longo das eras',events);
      } else {
        if(s) {adjust(s,-5,-8);addLineage(s,w.year,'Um período de provações exigiu reservas.');}
        r.climate=clamp(r.climate-int(w,2,9),1,100);
        addEvent(events,w.year,'decline','Os ciclos de '+r.name+' tornaram-se difíceis; mestres preservaram o que restou.');
      }
      break;
    }
    case 8: {
      const migrant=pick(w,here.filter(f=>!f.playerFounded));
      const target=pick(w,w.regions.filter(v=>v.id!==r.id && v.realm===r.realm && v.path===r.path));
      if(migrant && target && localActive(w,target.id).length<5) {
        migrant.regionId=target.id;
        w.metrics.migrations++;
        addLineage(migrant,w.year,'A seita migrou para '+target.name+'.');
        addEvent(events,w.year,'migration',migrant.name+' migrou de '+r.name+' para '+target.name+'.');
      } else {
        addEvent(events,w.year,'pilgrimage','Peregrinos percorreram os caminhos de '+r.name+' sem alterar fronteiras.');
      }
      break;
    }
    case 9: {
      r.qi=clamp(r.qi+int(w,-20,20),1,100);
      r.danger=clamp(r.danger+int(w,-15,15),1,100);
      if(r.path==='xuanhuan') addEvent(events,w.year,'cosmic','A lei de '+r.law+' se reordenou em '+r.name+'; o qi e o perigo mudaram.');
      else addEvent(events,w.year,'omens','Presságios alteraram o fluxo de qi em '+r.name+'; antigas formações despertaram.');
      break;
    }
  }
}
function nextDiscipleDeath(w) {
  let next=Infinity;
  for(const s of w.sects) for(const d of s.disciples)
    if(d.status==='active' && d.deathYear<next) next=d.deathYear;
  return next;
}
function markDeaths(w,events) {
  for(const s of w.sects) for(const d of s.disciples) {
    if(d.status!=='active'||d.deathYear>w.year) continue;
    d.status='deceased';d.diedYear=d.deathYear;d.age=d.deathYear-d.bornYear;
    s.deceasedDisciples++; w.metrics.discipleDeaths++;
    if(s.status==='active') adjust(s,-1,0);
    const text=d.name+' completou seu ciclo após '+d.age+' anos.';
    addLineage(s,d.deathYear,text);
    addEvent(events,d.deathYear,'disciple-death',s.name+': '+text);
  }
}
// Validação de snapshots antes de aceitar um save. Identidades aposentadas podem
// aparecer na crônica e nas ruínas mesmo quando a seita original foi compactada.
export function isValidWorld(w) {
  try {
    const n=(v,lo=0,hi=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi;
    const measure=(v,lo,hi)=>typeof v==='number'&&Number.isFinite(v)&&v>=lo&&v<=hi;
    const str=(v,max=300)=>typeof v==='string'&&v.length>0&&v.length<=max;
    const arr=(v,max)=>Array.isArray(v)&&v.length<=max;
    const lineage=(v)=>arr(v,WORLD_LIMITS.lineage)&&[...v].every((e,i)=>e&&n(e.year,0,w.year)
      &&str(e.text,500)&&(i===0||e.year>=v[i-1].year));
    if(!w||!n(w.year)||!n(w.seed,0,0xffffffff)||!n(w.rng,0,0xffffffff)
      ||!n(w.nextEventYear,w.year+1,w.year+80000)||!n(w.epoch)
      ||!n(w.nextSectId)||!n(w.nextDiscipleId)||!n(w.nextCivilizationId)
      ||!Array.isArray(w.regions)||w.regions.length!==TERRAINS.length
      ||!arr(w.sects,WORLD_LIMITS.sects)||!arr(w.ruins,WORLD_LIMITS.ruins)
      ||!arr(w.civilizations,TERRAINS.length)||w.civilizations.length!==TERRAINS.length
      ||!arr(w.civilizationHistory,WORLD_LIMITS.civilizationArchive))return false;
    const regionIds=new Set(),sectIds=new Set(),discipleIds=new Set(),ruinIds=new Set(),civIds=new Set();
    const hasId=(set,id,pattern,maxId)=>{
      if(typeof id!=='string'||!pattern.test(id)||set.has(id))return false;
      const suffix=Number(id.replace(/^[a-z]+/,''));
      if(!n(suffix,1,maxId))return false;
      set.add(id);return true;
    };
    for(const r of w.regions) {
      if(!r||!hasId(regionIds,r.id,/^r[1-9][0-9]*$/,TERRAINS.length)||!str(r.name)
        ||!n(r.realm,0,2)||!['xianxia','xuanhuan'].includes(r.path)
        ||(r.path==='xuanhuan'&&(r.realm!==2||!str(r.law)))
        ||!str(r.description)||!measure(r.x,0,100)||!measure(r.y,0,100)
        ||!measure(r.qi,1,100)||!measure(r.danger,1,100)
        ||!measure(r.climate,1,100)||!measure(r.prosperity,1,100)||!arr(r.connections,3))return false;
    }
    for(const r of w.regions)if([...r.connections].some(id=>!regionIds.has(id)||id===r.id))return false;
    for(const s of w.sects) {
      if(!s||!hasId(sectIds,s.id,/^s[1-9][0-9]*$/,w.nextSectId)
        ||!regionIds.has(s.regionId)||!str(s.name)||!str(s.founder)
        ||typeof s.playerFounded!=='boolean'||!['active','fallen'].includes(s.status)
        ||!n(s.foundedYear,0,w.year)||!n(s.generation,1)
        ||!n(s.age)||!measure(s.power,0,1000)||!measure(s.wealth,0,1000)
        ||!n(s.deceasedDisciples)||!lineage(s.lineage)
        ||!arr(s.disciples,WORLD_LIMITS.disciplesArchive)
        ||s.disciples.filter(d=>d?.status==='active').length>WORLD_LIMITS.disciplesActive)return false;
      if(s.status==='fallen'&&!n(s.fallenYear,s.foundedYear,w.year))return false;
      for(const d of s.disciples){
        if(!d||!hasId(discipleIds,d.id,/^d[1-9][0-9]*$/,w.nextDiscipleId)||!str(d.name)
          ||!n(d.bornYear,-28,w.year)||!n(d.joinedYear,0,w.year)||!n(d.realm,0,2)
          ||!measure(d.talent,20,95)||!n(d.deathYear,0)||!n(d.age)
          ||!['active','deceased'].includes(d.status))return false;
        if(d.status==='active'&&(d.deathYear<=w.year||d.age!==w.year-d.bornYear))return false;
        if(d.status==='deceased'&&(!n(d.diedYear,0,w.year)||d.age!==d.diedYear-d.bornYear))return false;
      }
    }
    if(w.sects.filter(s=>s.playerFounded).length>WORLD_LIMITS.playerFoundations
      ||active(w).filter(s=>s.playerFounded).length>WORLD_LIMITS.playerActive
      ||active(w).filter(s=>!s.playerFounded).length>WORLD_LIMITS.npcActive)return false;
    for(const r of w.ruins){
      if(!r||!str(r.id)||ruinIds.has(r.id)||!regionIds.has(r.regionId)
        ||!str(r.sectId)||!str(r.name)||!str(r.founder)||typeof r.playerFounded!=='boolean'
        ||!n(r.year,0,w.year)||!n(r.foundedYear,0,r.year)||!str(r.reason)||!lineage(r.lineage))return false;
      ruinIds.add(r.id);
      if(r.playerFounded&&!sectIds.has(r.sectId))return false;
    }
    const civRegions=new Set();
    const civ=(c)=>c&&hasId(civIds,c.id,/^c[1-9][0-9]*$/,w.nextCivilizationId)
      &&regionIds.has(c.regionId)&&str(c.name)&&n(c.foundedYear,0,w.year)&&n(c.generation,1)
      &&n(c.population,100,1000000)&&measure(c.wealth,0,100)&&measure(c.stability,0,100);
    for(const c of w.civilizations){
      if(!civ(c)||c.status!=='active'||civRegions.has(c.regionId))return false;
      civRegions.add(c.regionId);
    }
    for(const c of w.civilizationHistory)if(!civ(c)||c.status!=='fallen'||!n(c.endedYear,c.foundedYear,w.year))return false;
    const metrics=['events','wars','trade','migrations','calamities','sectFoundations','sectCollapses',
      'dynastyChanges','disciplesTrained','discipleDeaths','successions'];
    return metrics.every(key=>n(w.metrics?.[key]));
  } catch {return false;}
}

// Em caso de morte simultânea com evento de mundo, a morte vem primeiro.
// Cada ação de mundo consome RNG uma vez no seu ano previamente marcado.
export function advanceWorld(w,years) {
  if(!w||!Number.isSafeInteger(w.year)||w.year<0||!Number.isSafeInteger(w.nextEventYear)
      ||w.nextEventYear<=w.year||!Number.isSafeInteger(years)||years<0||years>WORLD_LIMITS.yearsPerAdvance
      ||!Number.isSafeInteger(w.year+years+100000)||nextDiscipleDeath(w)<=w.year)
    throw new RangeError('Intervalo de mundo inválido.');
  if(years===0) return [];
  const target=w.year+years, events=[];
  while(true) {
    const next=Math.min(w.nextEventYear,nextDiscipleDeath(w));
    if(next>target) break;
    w.year=next;
    markDeaths(w,events);
    if(w.nextEventYear===next) {
      worldEvent(w,events);
      w.nextEventYear=w.year+nextInterval(w);
    }
  }
  w.year=target;
  for(const s of w.sects) {
    s.age=(s.fallenYear??target)-s.foundedYear;
    for(const d of s.disciples) if(d.status==='active') d.age=target-d.bornYear;
  }
  return events;
}
