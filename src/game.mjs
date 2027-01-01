/** Núcleo de jogo determinístico. A interface só lê getView e emite IDs de ação. */
import { createWorld, advanceWorld, foundSect, trainDisciple, getRegion, isValidWorld, WORLD_LIMITS } from './world.mjs';
import { initMechanics, getMechanicActions, applyMechanicAction, mechanicView, cultivationBonus, isValidMechanics } from './mechanics.mjs';

export const STAGES = Object.freeze([
  ['Mortal',90,40,5,0],
  ['Condensação do Qi',180,100,9,0],
  ['Fundação espiritual',450,260,17,0],
  ['Núcleo dourado',1200,800,29,0],
  ['Alma nascente',3500,2200,50,0],
  ['Transcendente',10000,6500,110,0],
  ['Imortal',50000,18000,250,1],
  ['Imortal verdadeiro',200000,60000,650,1],
  ['Imortal celestial',1500000,200000,1800,1],
  ['Soberano cósmico',10000000,750000,9000,2],
  ['Ancestral do Dao',100000000,2000000,25000,2],
].map(row=>Object.freeze(row)));
const MAX_YEAR=1_000_000_000_000, MAX_CHRONICLE=220, MAX_MILESTONES=64, ARCHIVE_BLOCK=64, MAX_ARCHIVE_BLOCKS=128;
const ERA_MARKS=Object.freeze([100,1000,10000,100000,1000000,10000000,100000000,1000000000,10000000000,100000000000]);
const REALMS=['Mundo mortal','Reino imortal','Céus superiores'];
const MASTERIES=Object.freeze({technique:'Técnica',formation:'Formação',alchemy:'Alquimia',combat:'Combate'});
const format=n=>Number(n).toLocaleString('pt-BR');
const integer=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const cleanName=(name,fallback='Viajante')=>typeof name==='string'&&name.trim()?name.trim().slice(0,48):fallback;
const qiMax=state=>STAGES[state.player.stage][2];
const lifespan=state=>STAGES[state.player.stage][1];
const age=state=>state.world.year-state.player.bornYear;
const currentRegion=state=>getRegion(state.world,state.player.regionId);
const activeSect=state=>state.world.sects.find(x=>x.id===state.player.sectId&&x.status==='active')??null;
const ownSect=(state,s)=>state.founded.includes(s?.id);
const money=(p,delta)=>p.stones=clamp(p.stones+delta,0,Number.MAX_SAFE_INTEGER);
const gainQi=(state,delta)=>state.player.qi=clamp(state.player.qi+Math.max(0,Math.floor(delta)),0,qiMax(state));

function random(state) {
  let x=state.rng>>>0;
  x^=x<<13; x^=x>>>17; x^=x<<5;
  state.rng=x>>>0||0x9e3779b9;
  return state.rng/4294967296;
}

// Preserve the chronology of compacted events, even after many millions of years.
function archiveEvent(state,event) {
  let block=state.historyArchive.at(-1);
  if(!block||block.count>=ARCHIVE_BLOCK) {
    block={firstYear:event.year,lastYear:event.year,count:0,kinds:[],first:{...event},last:{...event}};
    state.historyArchive.push(block);
  }
  block.count++;
  block.lastYear=event.year;
  block.last={...event};
  const entry=block.kinds.find(e=>e.kind===event.kind);
  if(entry)entry.count++;else block.kinds.push({kind:event.kind,count:1});
  while(state.historyArchive.length>MAX_ARCHIVE_BLOCKS) {
    const [a,b]=state.historyArchive.splice(0,2);
    const kinds=a.kinds.map(e=>({...e}));
    for(const k of b.kinds){
      const match=kinds.find(e=>e.kind===k.kind);
      if(match)match.count+=k.count;else kinds.push({...k});
    }
    state.historyArchive.unshift({firstYear:a.firstYear,lastYear:b.lastYear,count:a.count+b.count,kinds,first:a.first,last:b.last});
  }
}
function log(state, text, kind='jornada', year=state.world.year) {
  const event={year,kind:String(kind).slice(0,30),text:String(text).slice(0,400)};
  state.chronicle.push(event);
  state.eventCount++;
  if(state.chronicle.length>MAX_CHRONICLE) for(const e of state.chronicle.splice(0,state.chronicle.length-MAX_CHRONICLE)) archiveEvent(state,e);
  return event;
}

function milestone(state,text,kind='marco',year=state.world.year) {
  const record=log(state,text,kind,year);
  state.milestones.push({...record});
  if(state.milestones.length>MAX_MILESTONES) {
    // Preserva o primeiro marco e os marcos mais recentes.
    state.milestones.splice(1,state.milestones.length-MAX_MILESTONES);
  }
}

function makePlayer(world,name,regionId=world.regions.find(r=>r.realm===0)?.id) {
  return {name,bornYear:world.year-18,stage:0,realm:0,qi:0,health:100,healthMax:100,
    stones:20,regionId,sectId:null,path:'xianxia',laws:0,domain:0,dao:0,resolve:0,
    visited:[regionId],relations:{},masteries:[],dead:false};
}

export function newGame(seed=1,name='Viajante') {
  if(!Number.isSafeInteger(seed)) throw new TypeError('A semente precisa ser um inteiro seguro.');
  const world=createWorld(seed>>>0);
  const player=makePlayer(world,cleanName(name));
  const state={version:1,seed:seed>>>0,rng:(seed^0x85ebca6b)>>>0||1,world,player,chronicle:[],
    eventCount:0,milestones:[],historyArchive:[],generation:1,lineageName:player.name,founded:[],visitedRuins:[],
    eraMilestones:[]};
  initMechanics(state);
  milestone(state,`${player.name} inicia sua jornada em ${currentRegion(state).name}.`,'origem');
  return state;
}

function endLife(state,reason) {
  const p=state.player;
  if(p.dead&&state.chronicle.at(-1)?.kind==='morte') return;
  p.dead=true; p.health=clamp(p.health,0,p.healthMax);
  if(state.mechanics) state.mechanics.combat=null;
  milestone(state,`${p.name} morreu aos ${format(age(state))} anos (${reason}). O mundo permanece.`,'morte');
}

function elapse(state,years) {
  if(!integer(years,0,60_000_000)) throw new RangeError('Intervalo de tempo inválido.');
  if(years===0)return;
  const p=state.player, before=state.world.year;
  const remaining=Math.max(0,lifespan(state)-age(state));
  const actual=Math.min(years,remaining,MAX_YEAR-before);
  if(actual>0) {
    const events=advanceWorld(state.world,actual);
    for(const mark of ERA_MARKS) {
      if(before<mark && state.world.year>=mark && !state.eraMilestones.includes(mark)) {
        state.eraMilestones.push(mark);
        events.push({year:mark,kind:'era',text:`O mundo alcançou o ano ${format(mark)}. A memória de eras anteriores continua nas crônicas, linhagens e ruínas.`,milestone:true});
      }
    }
    events.sort((a,b)=>a.year-b.year);
    for(const event of events) {
      if(!integer(event.year,before,state.world.year))continue;
      if(event.milestone)milestone(state,event.text,event.kind,event.year);
      else log(state,event.text,event.kind,event.year);
    }
    const allIds=new Set(state.world.sects.map(s=>s.id));
    for(const key of Object.keys(p.relations)) if(!allIds.has(key)) delete p.relations[key];
    // Seitas podem cair durante reclusões. O vínculo não concede bônus a ruínas.
    if(p.sectId&&!activeSect(state)) {
      const former=state.world.sects.find(s=>s.id===p.sectId);
      log(state,`O vínculo com ${former?.name??'sua seita'} terminou durante a passagem do tempo.`,'seitas');
      p.sectId=null;
    }
  }
  if(age(state)>=lifespan(state))endLife(state,'a longevidade se esgotou');
  return actual;
}

function heal(p,amount) {p.health=clamp(p.health+Math.max(0,Math.floor(amount)),0,p.healthMax);}
function wound(state,amount,reason) {
  const p=state.player;
  p.health=clamp(p.health-Math.floor(amount),0,p.healthMax);
  if(p.health<=0)endLife(state,reason);
}
function breakthroughChance(state) {
  const p=state.player;
  return clamp(0.49+0.18*p.resolve+(p.path==='xuanhuan'?p.domain*0.06:p.dao*0.035),0,1);
}
const prepYears=stage=>[1,2,3,5,10,25,100,250,1000,5000,1][stage];
function breakthroughBlock(state) {
  const p=state.player;
  if(p.stage===STAGES.length-1)return 'Último estágio conhecido';
  if(p.qi<qiMax(state))return `Requer ${format(qiMax(state))} de Qi`;
  if(p.health<30)return 'Recupere ao menos 30 de vitalidade';
  if(currentRegion(state).realm<p.realm)return 'Viaje ao reino que sua última ascensão desbloqueou';
  if(p.stage===5&&p.masteries.length===0)return 'Demonstre maestria: Lótus de Luz Interior, Muralha dos Oito Ventos, pílula de condensação ou vitória em combate desde Fundação';
  if(p.path==='xianxia'&&p.stage>=7&&p.dao<Math.min(3,p.stage-5))return `Compreenda o Dao até o nível ${Math.min(3,p.stage-5)}`;
  if(p.path==='xuanhuan'&&p.stage>=7&&p.laws<3)return 'Compreenda três leis cósmicas';
  if(p.path==='xuanhuan'&&p.stage>=8&&p.domain<1)return 'Forme ao menos um nível de domínio';
  return '';
}
function medYears(stage) {
  if(stage<=1)return [1,5,10];
  if(stage<=3)return [1,10,50];
  if(stage<=5)return [10,50,100,500];
  if(stage<=7)return [10,100,1000,10000];
  if(stage===8)return [100,1000,10000,100000];
  if(stage===9)return [100,10000,100000,1000000];
  return [1000,10000,100000,1000000,10000000];
}
function medRate(state) {
  const p=state.player, s=activeSect(state);
  const localSect=s?.regionId===p.regionId;
  const regionBonus=0.8+(currentRegion(state).qi??50)/100;
  const pathBonus=p.path==='xuanhuan'?1+p.laws*0.07+p.domain*0.15:1+p.dao*0.08;
  const rawBonus=cultivationBonus(state);
  return Math.max(1,Math.floor(STAGES[p.stage][3]*regionBonus*pathBonus*(localSect?1.18:1)*(Number.isFinite(rawBonus)?clamp(rawBonus,0.2,10):1)));
}
function travelCost(state,r) {return 2+Math.abs(r.realm-currentRegion(state).realm)*8;}
function travelYears(state,r) {return 1+Math.abs(r.realm-currentRegion(state).realm)*3;}
function travelBlock(state,r) {
  const p=state.player;
  if(r.id===p.regionId)return 'Você já está aqui';
  if(r.realm>p.realm)return 'Ascenda para acessar este reino';
  if(r.path==='xuanhuan'&&p.path!=='xuanhuan')return 'Requer o caminho Xuanhuan';
  if(r.path==='xuanhuan'&&(p.laws<3||p.domain<1))return 'Requer três leis e domínio nível 1';
  if(p.stones<travelCost(state,r))return 'Pedras espirituais insuficientes';
  return '';
}
const action=(id,label,description,group,block='')=>({id,label,description,group,enabled:!block,reason:block});
const stoneBlock=(p,amount)=>p.stones<amount?`Requer ${format(amount)} pedras`:'';
const sectCost=p=>100+Math.min(900,p.stage*50);
const discipleCost=p=>35+p.stage*10;
function foundationBlock(state){
  const playerSect=state.world.sects.filter(s=>s.playerFounded);
  if(playerSect.length>=WORLD_LIMITS.playerFoundations)return 'Limite histórico de fundações alcançado';
  if(playerSect.filter(s=>s.status==='active').length>=WORLD_LIMITS.playerActive)return 'Limite de seitas próprias ativas alcançado';
  return stoneBlock(state.player,sectCost(state.player));
}
const lawCost=p=>40+30*p.laws;
const domainCost=p=>100+100*p.domain;

function coreActions(state) {
  const p=state.player;
  if(p.dead) return [
    action('successor','Continuar a linhagem','Um novo cultivador surge no mesmo mundo; crônicas e fundações permanecem.','Legado'),
    action('restart','Recomeçar a jornada','Cria um mundo novo com a mesma semente.','Legado')];
  const out=[];
  const remaining=lifespan(state)-age(state), rate=medRate(state);
  for(const n of medYears(p.stage)) {
    out.push(action(`meditate:${n}`,`Meditar por ${format(n)} ${n===1?'ano':'anos'}`,
      `Até ${format(Math.min(qiMax(state)-p.qi,rate*n))} Qi; recupera vitalidade. ${n>=remaining?'⚠ A longevidade acabará durante esta reclusão.':''}`.trim(),
      'Cultivação',state.world.year>=MAX_YEAR?'Limite cronológico alcançado':''));
  }
  if(p.stage<10)out.push(action('prepare','Preparar a tribulação',
    `Fortalece a resolução por ${format(prepYears(p.stage))} ${prepYears(p.stage)===1?'ano':'anos'}. Chance atual: ${Math.round(breakthroughChance(state)*100)}%. (Resolução ${p.resolve}/3)`,
    'Cultivação',p.resolve>=3?'Preparação completa':''));
  out.push(action('breakthrough','Tentar o avanço',
    p.stage<10?`Buscar o estágio ${STAGES[p.stage+1][0]} em uma tribulação. Chance de êxito: ${Math.round(breakthroughChance(state)*100)}%.`:'O Dao conhecido foi alcançado.',
    'Cultivação',breakthroughBlock(state)));
  if(p.stage===5&&!p.masteries.length)out.push(action('mastery-guide','Maestria espiritual','Escolha livremente: aprenda Lótus de Luz Interior, erga a Muralha dos Oito Ventos, refine pílula de condensação ou ganhe um combate na Fundação ou além. Não precisa completar todas.','Cultivação','Escolha uma das ações correspondentes nos outros grupos'));
  if(p.stage>=5) {
    if(p.path==='xianxia') {
      out.push(action('path-xuanhuan','Abrir a via Xuanhuan','Estude leis cósmicas e construa um domínio; abre regiões exclusivas e altera os requisitos de ascensão.','Caminho'));
      out.push(action('study-dao','Aprofundar o Dao',`Aumenta a compreensão (${p.dao}/10). Custa ${format(25+25*p.dao)} pedras e 5 anos; melhora a meditação e a tribulação.`,
        'Caminho',p.dao>=10?'Compreensão máxima':stoneBlock(p,25+25*p.dao)));
    } else {
      out.push(action('path-xianxia','Retomar a via Xianxia','A compreensão cósmica permanece na memória, mas seus bônus ficam inativos.','Caminho',currentRegion(state).path==='xuanhuan'?'Volte a uma região comum primeiro':''));
      out.push(action('study-law','Compreender leis cósmicas',`Leis ${p.laws}/12; custa ${format(lawCost(p))} pedras e 10 anos. Melhora o cultivo.`,'Caminho',p.laws>=12?'Doze leis dominadas':stoneBlock(p,lawCost(p))));
      out.push(action('form-domain','Erigir um domínio',`Domínio ${p.domain}/5. Requer três leis por nível e ${format(domainCost(p))} pedras; 25 anos. Melhora a meditação e protege na tribulação.`,
        'Caminho',p.domain>=5?'Domínio completo':p.laws<Math.min(12,3*(p.domain+1))?'Compreenda mais leis':stoneBlock(p,domainCost(p))));
    }
  }
  out.push(action('work','Prestar serviços espirituais',`Um ano de trabalho rende ${format(8+p.stage*15)} pedras e não envolve combate.`,'Mundo'));
  out.push(action('explore','Explorar a região','Busca Qi, recursos e encontros; o perigo regional pode ferir você. Um ano.','Mundo'));
  for(const r of state.world.regions) {
    if(r.id===p.regionId)continue;
    out.push(action(`travel:${r.id}`,`Viajar: ${r.name}`,`${REALMS[r.realm]} · ${travelYears(state,r)} anos · ${travelCost(state,r)} pedras`,
      'Viagem',travelBlock(state,r)));
  }
  const current=activeSect(state);
  if(p.stage>=2)out.push(action('found-sect','Fundar sua seita',
    `Estabeleça uma linhagem em ${currentRegion(state).name}; custa ${format(sectCost(p))} pedras e 5 anos.`,'Seitas',
    foundationBlock(state)));
  out.push(action('leave-sect','Deixar a seita','Abandona o vínculo sem apagar a história da instituição.','Seitas',current?'':'Sem vínculo'));
  if(current) {
    out.push(action('disciple','Treinar discípulo',`Recruta um discípulo nomeado na seita. Custa ${format(discipleCost(p))} pedras e 3 anos.`,
      'Seitas',p.stage<2?'Exige Fundação espiritual':current.regionId!==p.regionId?'Volte à região da seita':stoneBlock(p,discipleCost(p))||((current.disciples??[]).filter(d=>d.status==='active').length>=20?'Limite de discípulos alcançado':'')));
    out.push(action('invest-sect','Fortalecer a seita','Investe 30 pedras para aumentar a força e a riqueza da instituição. Um ano.','Seitas',current.regionId!==p.regionId?'Volte à região da seita':stoneBlock(p,30)));
  }
  for(const s of state.world.sects.filter(s=>s.status==='active'&&s.regionId===p.regionId)) {
    if(s.id!==p.sectId)out.push(action(`join:${s.id}`,`Associar-se: ${s.name}`,'Torna-se membro; a seita acelera o cultivo. Cinco pedras.','Seitas',stoneBlock(p,5)));
    out.push(action(`ally:${s.id}`,`Construir relação: ${s.name}`,'Eleva a reputação desta relação; boas relações dão acesso a ajuda. Dez pedras.','Seitas',p.relations[s.id]>=100?'Relação excelente':stoneBlock(p,10)));
    if((p.relations[s.id]??0)>=50)out.push(action(`aid:${s.id}`,`Solicitar auxílio: ${s.name}`,'Receba 35 pedras e gaste 50 pontos de relação.','Seitas'));
  }
  const localRuins=(state.world.ruins??[]).filter(r=>r.regionId===p.regionId);
  const ownRuins=localRuins.filter(r=>state.founded.includes(r.sectId));
  const otherRuins=localRuins.filter(r=>!state.founded.includes(r.sectId)).slice(-15);
  for(const r of [...ownRuins,...otherRuins]) {
    out.push(action(`visit-ruin:${r.id}`,`Visitar ruína: ${r.name}`,
      `Vestígios de uma linhagem desaparecida no ano ${format(r.year)}. Reconheça sua história e encontre recursos.`,
      'Ruínas',state.visitedRuins.includes(r.id)?'Ruína já revisitada':''));
  }
  return out;
}
function getActions(state) {
  if(state.player.dead)return coreActions(state);
  if(state.mechanics?.combat)return getMechanicActions(state,qiMax(state));
  return [...coreActions(state),...getMechanicActions(state,qiMax(state))];
}

function applyCore(state,id) {
  const p=state.player;
  let message='',years=0;
  if(id.startsWith('meditate:')) {
    const n=Number(id.split(':')[1]), rate=medRate(state);
    const actual=elapse(state,n);
    if(!p.dead){gainQi(state,rate*actual);heal(p,Math.max(5,actual*5));}
    message=`Reclusão de ${format(actual)} ${actual===1?'ano':'anos'}. Qi: ${format(p.qi)}/${format(qiMax(state))}.`;
    log(state,message,'cultivo');
  } else if(id==='prepare') {
    p.resolve++;
    years=prepYears(p.stage);
    heal(p,5);
    message=`Resolução fortalecida (${p.resolve}/3).`;
  } else if(id==='breakthrough') {
    const chance=breakthroughChance(state);
    if(random(state)<chance) {
      const previousRealm=p.realm;
      p.stage++;p.realm=STAGES[p.stage][4];p.qi=0;p.resolve=0;p.healthMax=100+p.stage*20;heal(p,35);
      message=`Tribulação superada: ${STAGES[p.stage][0]}! Longevidade de ${format(lifespan(state))} anos.`;
      milestone(state,message,'ascensão');
      if(p.realm>previousRealm) {
        milestone(state,`O acesso a ${REALMS[p.realm]} está aberto: novas regiões podem ser visitadas.`,'reinos');
      }
    } else {
      p.qi=Math.floor(p.qi*0.7);p.resolve=Math.min(3,p.resolve+1);
      wound(state,Math.ceil(p.healthMax*0.2),'uma tribulação fracassada');
      message='A tribulação falhou. Parte do Qi foi dispersada; a experiência fortaleceu sua resolução.';
      log(state,message,'tribulação');
    }
    years=p.dead?0:1;
  } else if(id==='path-xuanhuan'||id==='path-xianxia') {
    p.path=id==='path-xuanhuan'?'xuanhuan':'xianxia';
    if(p.path==='xianxia'&&state.mechanics.technique==='nexus')state.mechanics.technique='breath';
    message=p.path==='xuanhuan'?'Você escolheu explorar as leis cósmicas e os domínios da via Xuanhuan.':'Você retomou a via Xianxia, preservando o conhecimento adquirido.';
    milestone(state,message,'caminho');
  } else if(id==='study-dao') {
    money(p,-(25+25*p.dao));p.dao++;years=5;message=`Compreensão do Dao: ${p.dao}/10.`;
  } else if(id==='study-law') {
    money(p,-lawCost(p));p.laws++;years=10;
    message=`Lei cósmica ${p.laws}/12 compreendida. ${currentRegion(state).law??'Os conceitos se tornam mais claros.'}`;
  } else if(id==='form-domain') {
    money(p,-domainCost(p));p.domain++;years=25;message=`Seu domínio atinge o nível ${p.domain}/5.`;
    milestone(state,message,'domínio');
  } else if(id==='work') {
    const reward=8+p.stage*15;
    money(p,reward);years=1;message=`Serviços prestados: +${format(reward)} pedras espirituais.`;
  } else if(id==='explore') {
    const r=currentRegion(state), roll=random(state);
    const risk=clamp((r.danger??30)/180-p.stage*0.018,0.03,0.65);
    let reward=4+p.stage*8;
    if(roll<risk) {
      wound(state,8+Math.floor((r.danger??30)/8),'uma expedição perigosa');
      message='A exploração terminou em um encontro perigoso; você perdeu vitalidade.';
    } else {
      if(roll>0.9)reward*=3;
      money(p,reward);
      gainQi(state,Math.max(1,Math.floor(medRate(state)/2)));
      message=`Exploração bem-sucedida em ${r.name}: +${format(reward)} pedras e algum Qi.`;
    }
    years=p.dead?0:1;
  } else if(id.startsWith('travel:')) {
    const r=getRegion(state.world,id.slice('travel:'.length));
    if(!r)return {ok:false,message:'Região desconhecida.'};
    money(p,-travelCost(state,r));years=travelYears(state,r);
    p.regionId=r.id;
    if(!p.visited.includes(r.id))p.visited.push(r.id);
    message=`Você chega a ${r.name}, no ${REALMS[r.realm].toLowerCase()}.`;
  } else if(id==='found-sect') {
    const s=foundSect(state.world,p.regionId,`Pavilhão de ${p.name} ${state.founded.length+1}`,p.name);
    if(!s)return {ok:false,message:'A região ou o mundo já alcançou o limite de seitas fundadas.'};
    money(p,-sectCost(p));p.sectId=s.id;state.founded.push(s.id);p.relations[s.id]=100;
    years=5;message=`A seita ${s.name} foi fundada. Sua linhagem agora faz parte da história.`;
    milestone(state,message,'seitas');
  } else if(id==='leave-sect') {
    message=`Você deixou ${activeSect(state)?.name??'a seita'}.`;p.sectId=null;
  } else if(id==='disciple') {
    const s=activeSect(state);
    const names=['Lin Yue','Shen Lu','Mo Ran','Yun Qiao','Bai Ning','Su Zhen','Han Luo','Wei Xuan','Jiang Tao','Qin Shan'];
    const d=trainDisciple(state.world,s.id,`${names[Math.floor(random(state)*names.length)]} ${(s.disciples??[]).length+1}`);
    if(!d)return {ok:false,message:'A seita não pode acolher outro discípulo agora.'};
    money(p,-discipleCost(p));years=3;message=`${d.name} ingressou na linhagem de ${s.name}.`;
  } else if(id==='invest-sect') {
    const s=activeSect(state);money(p,-30);years=1;
    s.power=Math.min(1000,(s.power??0)+8+p.stage);
    s.wealth=Math.min(1000,(s.wealth??0)+15);
    message=`${s.name} cresceu com seu apoio.`;
  } else if(id.startsWith('join:')) {
    const s=state.world.sects.find(s=>s.id===id.slice(5)&&s.status==='active');
    if(!s)return {ok:false,message:'A seita não existe mais.'};
    p.sectId=s.id;money(p,-5);p.relations[s.id]=Math.max(10,p.relations[s.id]??0);
    message=`Você se vinculou a ${s.name}. O cultivo em sua linhagem é mais eficaz.`;
  } else if(id.startsWith('ally:')) {
    const sid=id.slice(5),s=state.world.sects.find(s=>s.id===sid);
    money(p,-10);p.relations[sid]=Math.min(100,(p.relations[sid]??0)+25);years=1;
    message=`Relação com ${s.name}: ${p.relations[sid]}/100.`;
  } else if(id.startsWith('aid:')) {
    const sid=id.slice(4),s=state.world.sects.find(s=>s.id===sid);
    p.relations[sid]-=50;money(p,35);message=`${s.name} ofereceu 35 pedras espirituais.`;
  } else if(id.startsWith('visit-ruin:')) {
    const r=state.world.ruins.find(r=>r.id===id.slice('visit-ruin:'.length));
    if(!r)return {ok:false,message:'Ruína não encontrada.'};
    state.visitedRuins.push(r.id);if(state.visitedRuins.length>1000)state.visitedRuins.shift();
    money(p,15+p.stage*5);years=1;
    message=`Você encontrou ${r.name}, fundada por ${r.founder??'uma linhagem esquecida'}, que caiu no ano ${format(r.year)}.`;
    milestone(state,message,'ruínas');
  } else if(id==='successor') {
    const previous=state.player;
    const surviving=state.world.sects.filter(s=>s.status==='active'&&ownSect(state,s));
    const s=surviving.find(s=>s.regionId===state.world.regions[0].id)??surviving.find(s=>getRegion(state.world,s.regionId).realm===0);
    state.generation++;
    state.player=makePlayer(state.world,cleanName(`${state.lineageName} · Herdeiro ${state.generation}`),s?.regionId);
    state.player.stones=20+Math.min(100,Math.floor(previous.stones*0.1));
    if(s) {state.player.sectId=s.id;state.player.relations[s.id]=50;}
    delete state.mechanics;
    initMechanics(state);
    message=`A geração ${state.generation} começa no mesmo mundo, ano ${format(state.world.year)}.`;
    milestone(state,message,'legado');
  } else return null;
  if(years>0&&!state.player.dead)elapse(state,years);
  if(!['successor','breakthrough','found-sect','path-xuanhuan','path-xianxia','form-domain','visit-ruin'].includes(id)&&!id.startsWith('meditate:')&&message)log(state,message,'jornada');
  return {ok:true,message:state.player.dead?`${message} Sua jornada terminou; você pode continuar a linhagem.`:message};
}

export function act(state,id) {
  if(typeof id!=='string'||id.length>160)return {ok:false,state,message:'Ação inválida.'};
  const available=getActions(state).find(a=>a.id===id);
  if(!available)return {ok:false,state,message:'Ação desconhecida ou indisponível nesta situação.'};
  if(!available.enabled)return {ok:false,state,message:available.reason||'Ação indisponível.'};
  if(id==='restart')return {ok:true,state:newGame(state.seed,state.lineageName),message:'Novo mundo criado.'};
  const next=structuredClone(state);
  const core=applyCore(next,id);
  if(core)return core.ok?{...core,state:next}:{...core,state};
  const prevWins=next.mechanics.victories;
  const result=applyMechanicAction(next,id,{
    random:()=>random(next),log:(text,kind='mecânica')=>log(next,text,kind),
    currentRegion:()=>currentRegion(next),qiMax:()=>qiMax(next)
  });
  if(!result?.ok)return {ok:false,state,message:result?.message??'Ação desconhecida.'};
  if(result.message)log(next,result.message,id.startsWith('combat:')?'combate':'mecânica');
  let mastery=null;
  if(['technique:learn:lotus','technique:learn:star','technique:learn:nexus'].includes(id))mastery='technique';
  if(['formation:build:ward','formation:build:constellation'].includes(id))mastery='formation';
  if(['alchemy:brew:cultivation','alchemy:brew:celestial'].includes(id))mastery='alchemy';
  if(next.mechanics.victories>prevWins&&next.player.stage>=2)mastery='combat';
  if(mastery&&!next.player.masteries.includes(mastery)){
    next.player.masteries.push(mastery);
    milestone(next,`Maestria reconhecida: ${MASTERIES[mastery]}. Uma via de ascensão foi aberta.`,'maestria');
  }
  if(next.player.dead||next.player.health<=0)endLife(next,'combate ou dano espiritual');
  else if(result.years)elapse(next,result.years);
  if(next.player.dead)return {ok:true,state:next,message:`${result.message??'Ação concluída.'} Sua jornada terminou.`};
  return {ok:true,state:next,message:result.message??'Ação concluída.'};
}

export function getView(state) {
  const p=state.player, stage=STAGES[p.stage], region=currentRegion(state), sect=activeSect(state);
  const mv=mechanicView(state);
  const regions=state.world.regions.map(r=>({...r,connections:[...(r.connections??[])],civilization:structuredClone(state.world.civilizations.find(c=>c.regionId===r.id)??null),realm:r.realm,realmName:REALMS[r.realm],visited:p.visited.includes(r.id),current:r.id===p.regionId,
    reachable:!travelBlock(state,r),locked:r.realm>p.realm||(r.path==='xuanhuan'&&(p.path!=='xuanhuan'||p.laws<3||p.domain<1))}));
  const sects=state.world.sects.filter(s=>s.status==='active'&&(s.regionId===p.regionId||s.id===p.sectId||ownSect(state,s))).map(s=>({
    id:s.id,name:s.name,region:s.regionId,status:s.status,description:`${ownSect(state,s)?'Sua linhagem · ':''}Fundador: ${s.founder??'desconhecido'} · força ${format(s.power??0)} · riqueza ${format(s.wealth??0)} · ${(s.disciples??[]).filter(d=>d.status==='active').length} discípulos vivos · relação ${p.relations[s.id]??0}/100`,
    disciples:(s.disciples??[]).filter(d=>d.status==='active').map(d=>({name:d.name,age:d.age??state.world.year-d.bornYear,realm:d.realm})),lineage:(s.lineage??[]).map(e=>({...e}))
  }));
  const ruins=(state.world.ruins??[]).filter(r=>r.regionId===p.regionId||state.founded.includes(r.sectId)).map(r=>({id:r.id,name:r.name,regionId:r.regionId,playerFounded:state.founded.includes(r.sectId),visited:state.visitedRuins.includes(r.id),generation:r.generation,lineage:(r.lineage??[]).map(e=>({...e})),description:`Ano ${format(r.year)} · ${r.reason??'linhagem desaparecida'} · fundador ${r.founder??'desconhecido'}`}));
  return {year:state.world.year,player:{name:p.name,age:age(state),realm:REALMS[p.realm],stage:stage[0],stageIndex:p.stage,qi:p.qi,qiMax:stage[2],
      life:stage[1],health:p.health,healthMax:p.healthMax,stones:p.stones,region:region.name,sect:sect?.name??'Sem seita',
      technique:mv.technique??'Respiração básica',path:p.path==='xianxia'?'Xianxia':'Xuanhuan',laws:p.laws,domain:p.domain,dao:p.dao},
    stats:[{label:'Geração',value:String(state.generation)},{label:'Longevidade restante',value:`${format(Math.max(0,stage[1]-age(state)))} anos`},
      {label:'Resolução',value:`${p.resolve}/3`},{label:'Via',value:p.path==='xuanhuan'?'Xuanhuan':'Xianxia'},
      {label:p.path==='xuanhuan'?'Leis / domínio':'Compreensão do Dao',value:p.path==='xuanhuan'?`${p.laws}/12 · ${p.domain}/5`:`${p.dao}/10`},
      {label:'Maestria',value:p.masteries.length?p.masteries.map(m=>MASTERIES[m]).join(', '):'Ainda não demonstrada'},
      {label:'Eventos históricos',value:format(state.eventCount)},{label:'Seitas fundadas',value:String(state.founded.length)},
      {label:'Guerras pelo mundo',value:format(state.world.metrics.wars)},{label:'Mudanças dinásticas',value:format(state.world.metrics.dynastyChanges)},...(mv.stats??[])],
    regions,sects,ruins,inventory:mv.inventory??[],chronicle:state.chronicle.map(e=>({...e})),
    milestones:state.milestones.map(e=>({...e})),historyArchive:structuredClone(state.historyArchive),actions:getActions(state),combat:mv.combat??null,dead:p.dead,
    goal:state.world.year>=1000000?'O primeiro milhão de anos foi alcançado. A história prossegue.':p.stage===10?'Atravesse as eras: alcance um milhão de anos.':`Próximo estágio: ${STAGES[p.stage+1][0]}. Alcance um milhão de anos.`};
}

function object(v) {return v!==null&&typeof v==='object'&&!Array.isArray(v);}
function safeText(v,max=400){return typeof v==='string'&&v.length<=max;}
function validEvents(arr,max,year){return Array.isArray(arr)&&arr.length<=max&&arr.every((e,i)=>object(e)&&integer(e.year,0,year)&&(!i||arr[i-1].year<=e.year)&&safeText(e.kind,30)&&safeText(e.text));}
function validArchive(s) {
  if(!Array.isArray(s.historyArchive)||s.historyArchive.length>MAX_ARCHIVE_BLOCKS||
     !integer(s.eventCount,1)||s.chronicle.length!==Math.min(MAX_CHRONICLE,s.eventCount)||!s.milestones.length)return false;
  const origin=s.historyArchive[0]?.first??s.chronicle[0],savedOrigin=s.milestones[0];
  if(!origin||origin.kind!=='origem'||origin.year!==0||savedOrigin.year!==0||
     savedOrigin.kind!==origin.kind||savedOrigin.text!==origin.text)return false;
  let sum=0,prevYear=0;
  for(const b of s.historyArchive){
    if(!object(b)||!integer(b.firstYear,prevYear,s.world.year)||!integer(b.lastYear,b.firstYear,s.world.year)||
       !integer(b.count,1)||!Array.isArray(b.kinds)||!b.kinds.length||b.kinds.length>64||
       !validEvents([b.first,b.last],2,s.world.year)||b.first.year!==b.firstYear||b.last.year!==b.lastYear||
       !b.kinds.every(k=>object(k)&&safeText(k.kind,30)&&integer(k.count,1,b.count))||
       new Set(b.kinds.map(k=>k.kind)).size!==b.kinds.length||b.kinds.reduce((n,k)=>n+k.count,0)!==b.count)return false;
    if(!b.kinds.some(k=>k.kind===b.first.kind)||!b.kinds.some(k=>k.kind===b.last.kind))return false;
    if(b.count===1&&(b.first.year!==b.last.year||b.first.kind!==b.last.kind||b.first.text!==b.last.text))return false;
    if(b.count>1&&b.first.kind===b.last.kind&&b.kinds.find(k=>k.kind===b.first.kind).count<2)return false;
    sum+=b.count;prevYear=b.lastYear;
  }
  return sum+s.chronicle.length===s.eventCount&&(!s.chronicle.length||prevYear<=s.chronicle[0].year);
}
function validState(s) {
  if(!object(s)||s.version!==1||!integer(s.seed,0,0xffffffff)||!integer(s.rng,1,0xffffffff)||
     !isValidWorld(s.world)||s.world.seed!==s.seed||!integer(s.world.year,0,MAX_YEAR)||!Array.isArray(s.world.regions)||s.world.regions.length<1||s.world.regions.length>100||
     !Array.isArray(s.world.sects)||s.world.sects.length>500||!Array.isArray(s.world.ruins)||s.world.ruins.length>1000)return false;
  const p=s.player,w=s.world;
  if(!object(p)||!safeText(p.name,48)||!p.name||!integer(p.stage,0,10)||p.realm!==STAGES[p.stage][4]||
     !integer(p.bornYear,-18,w.year-18)||p.healthMax!==100+p.stage*20||!integer(p.health,0,p.healthMax)||!integer(p.qi,0,STAGES[p.stage][2])||
     !integer(p.stones)||!['xianxia','xuanhuan'].includes(p.path)||!integer(p.laws,0,12)||!integer(p.domain,0,5)||
     !integer(p.dao,0,10)||!integer(p.resolve,0,3)||typeof p.dead!=='boolean'||
     !Array.isArray(p.masteries)||p.masteries.length>4||new Set(p.masteries).size!==p.masteries.length||!p.masteries.every(m=>Object.hasOwn(MASTERIES,m))||
     !Array.isArray(p.visited)||p.visited.length>100||!p.visited.every(id=>safeText(id,80))||
     !object(p.relations)||Object.keys(p.relations).length>80||!Object.entries(p.relations).every(([id,n])=>w.sects.some(x=>x.id===id)&&integer(n,0,100))||!w.regions.some(r=>r.id===p.regionId&&r.realm<=p.realm&&(r.path!=='xuanhuan'||p.path==='xuanhuan'))||
     !(p.sectId===null||w.sects.some(x=>x.id===p.sectId&&x.status==='active'))||!isValidMechanics(s))return false;
  if((p.masteries.includes('technique')&&!s.mechanics.learned.some(k=>['lotus','star','nexus'].includes(k)))||
     (p.masteries.includes('formation')&&!s.mechanics.formations.some(k=>['ward','constellation'].includes(k)))||
     (p.masteries.includes('combat')&&(p.stage<2||!s.mechanics.victories))||(p.masteries.includes('alchemy')&&p.stage<1))return false;
  if(!p.visited.includes(p.regionId)||new Set(p.visited).size!==p.visited.length||!p.visited.every(id=>w.regions.some(r=>r.id===id))||
     age(s)>lifespan(s)||(!p.dead&&(age(s)>=lifespan(s)||p.health===0))||(p.dead&&age(s)<lifespan(s)&&p.health>0)||
     (p.stage<5&&(p.path!=='xianxia'||p.laws||p.domain||p.dao))||p.laws<Math.min(12,3*p.domain)||(p.stage>=6&&!p.masteries.length)||(p.regionId&&w.regions.find(r=>r.id===p.regionId)?.path==='xuanhuan'&&(p.laws<3||p.domain<1)))return false;
  if(!validEvents(s.chronicle,MAX_CHRONICLE,w.year)||!validEvents(s.milestones,MAX_MILESTONES,w.year)||!integer(s.eventCount,s.chronicle.length)||!validArchive(s)||!integer(s.generation,1)||
     !safeText(s.lineageName,48)||!Array.isArray(s.founded)||s.founded.length>24||new Set(s.founded).size!==s.founded.length||s.founded.length!==w.sects.filter(x=>x.playerFounded).length||!s.founded.every(id=>w.sects.some(x=>x.id===id&&x.playerFounded))||
     !Array.isArray(s.visitedRuins)||s.visitedRuins.length>1000||!s.visitedRuins.every(id=>safeText(id,80))||new Set(s.visitedRuins).size!==s.visitedRuins.length||
     !Array.isArray(s.eraMilestones)||s.eraMilestones.length!==ERA_MARKS.filter(mark=>mark<=w.year).length||!s.eraMilestones.every((n,i)=>n===ERA_MARKS[i]))return false;
  if(!w.regions.every(r=>object(r)&&safeText(r.id,80)&&safeText(r.name,100)&&integer(r.realm,0,2)&&integer(r.qi,0,100)&&integer(r.danger,0,100))||
     !w.sects.every(x=>object(x)&&safeText(x.id,80)&&safeText(x.name,200)&&safeText(x.regionId,80)&&['active','fallen'].includes(x.status)&&Array.isArray(x.disciples)&&x.disciples.length<=100)||
     !w.ruins.every(r=>object(r)&&safeText(r.id,80)&&safeText(r.name,200)&&safeText(r.regionId,80)&&integer(r.year,0,w.year)))return false;
  return true;
}
export function serialize(state) {return JSON.stringify(state);}
export function deserialize(text) {
  if(typeof text!=='string'||text.length>3_000_000)throw new TypeError('Arquivo de jornada inválido ou excessivamente grande.');
  let s;try{s=JSON.parse(text);}catch{throw new TypeError('O arquivo de jornada não é JSON válido.');}
  if(!validState(s))throw new TypeError('Versão ou dados da jornada inválidos; progresso atual preservado.');
  return s;
}
