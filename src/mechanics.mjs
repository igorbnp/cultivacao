// Deterministic secondary mechanics. The caller owns time and progression.
const MAX_COUNT=100000;
const MAX_STONES=Number.MAX_SAFE_INTEGER;
export const ITEMS=Object.freeze({
  herb:{name:'Erva da névoa',description:'Ingrediente medicinal colhido nas encostas.'},
  ore:{name:'Minério espiritual',description:'Metal para armas e suportes rituais.'},
  core:{name:'Núcleo de fera',description:'Essência condensada de criaturas espirituais.'},
  crystal:{name:'Cristal do firmamento',description:'Matéria rara dos reinos imortais.'},
  healing:{name:'Pílula restauradora',description:'Restaura 30% da vitalidade.'},
  focus:{name:'Pílula do sopro claro',description:'Recupera todo o foco durante uma batalha.'},
  cultivation:{name:'Pílula de condensação',description:'Condensa 12% da fundação exigida no estágio atual.'},
  celestial:{name:'Pílula do céu profundo',description:'Condensa 24% da fundação no reino imortal ou superior.'}
});
export const TECHNIQUES=Object.freeze({
  breath:{name:'Respiração das Sete Montanhas',description:'Caminho equilibrado: fundação estável e golpes precisos.',stage:0,cost:0,cultivation:1.08,attack:1,guard:0,focusCost:3,strike:1.65},
  sword:{name:'Espada da Aurora Fria',description:'Técnica ofensiva: dano maior, mas consome mais foco.',stage:1,cost:18,cultivation:0.97,attack:1.15,guard:0,focusCost:5,strike:2.35},
  body:{name:'Corpo da Rocha Serena',description:'Protege o corpo; ataque pesado.',stage:1,cost:15,cultivation:1,attack:1.03,guard:0.19,focusCost:3,strike:1.75},
  lotus:{name:'Lótus de Luz Interior',description:'Acelera a meditação, sacrificando potência ofensiva.',stage:3,cost:42,cultivation:1.35,attack:0.86,guard:0.03,focusCost:3,strike:1.55},
  star:{name:'Pulso das Estrelas',description:'Canaliza energia cósmica: cultivo e ataque poderosos.',stage:6,cost:100,cultivation:1.50,attack:1.24,guard:0.07,focusCost:5,strike:2.15},
  nexus:{name:'Selo do Nexo Eterno',description:'Método xuanhuan: autoridade das leis molda o dano e a fundação.',stage:9,cost:140,path:'xuanhuan',cultivation:1.7,attack:1.3,guard:0.14,focusCost:4,strike:2.3}
});
export const FORMATIONS=Object.freeze({
  none:{name:'Sem formação',description:'Nenhum arranjo ritual.',cultivation:1,guard:0,costs:{},stones:0,stage:0},
  gathering:{name:'Círculo de Reunião do Qi',description:'Concentra energia na meditação (+25%).',cultivation:1.25,guard:0,costs:{ore:2,herb:1},stones:4,stage:0},
  ward:{name:'Muralha dos Oito Ventos',description:'Cultivo +10% e proteção em combate.',cultivation:1.1,guard:0.17,costs:{ore:3,core:1},stones:8,stage:2},
  constellation:{name:'Matriz das Nove Constelações',description:'Formação cósmica: cultivo +65% e proteção superior.',cultivation:1.65,guard:0.22,costs:{ore:3,core:2,crystal:2},stones:30,stage:6}
});
export const ARTIFACTS=Object.freeze({
  none:{name:'Mãos vazias',description:'Nenhuma arma ritual.',attack:1,guard:0,costs:{},stones:0,stage:0},
  blade:{name:'Lâmina do Vale Silencioso',description:'Aumenta o dano de golpes e técnicas (+30%).',attack:1.3,guard:0,costs:{ore:3},stones:6,stage:0},
  mirror:{name:'Espelho do Crepúsculo',description:'Reduz dano recebido e amplia o ataque (+10%).',attack:1.1,guard:0.23,costs:{ore:4,core:1},stones:15,stage:2},
  crown:{name:'Coroa de Céu Partido',description:'Tesouro imortal de ataque e proteção excepcionais.',attack:1.65,guard:0.16,costs:{ore:4,core:2,crystal:2},stones:35,stage:6}
});
const RECIPES=Object.freeze({
  healing:{costs:{herb:2},stones:2,stage:0,years:1},
  focus:{costs:{herb:1,ore:1},stones:3,stage:0,years:1},
  cultivation:{costs:{herb:2,core:1},stones:5,stage:1,years:1},
  celestial:{costs:{crystal:2,core:1},stones:10,stage:6,years:2}
});
const MARKET=Object.freeze({
  herb:{base:3,stage:0},ore:{base:4,stage:0},core:{base:8,stage:0},crystal:{base:15,stage:6},
  healing:{base:9,stage:0},focus:{base:9,stage:0},cultivation:{base:20,stage:1},celestial:{base:40,stage:6}
});
function finite(v,fallback=0){return Number.isFinite(v)?v:fallback}
function clamp(v,min,max){return Math.min(max,Math.max(min,v))}
function lookup(obj,key){return Object.hasOwn(obj,key)?obj[key]:null}
function success(message,years=0){return {ok:true,message,years}}
function fail(message){return {ok:false,message,years:0}}
export function initMechanics(state){
  if(!state.mechanics)state.mechanics={
    items:{herb:2,ore:1,core:0,crystal:0,healing:1,focus:0,cultivation:0,celestial:0},
    technique:'breath',learned:['breath'],formation:'none',formations:['none'],
    artifact:'none',artifacts:['none'],combat:null,victories:0,defeats:0
  };
  return state.mechanics
}
function regionOf(state){return state.world?.regions?.find(r=>r.id===state.player.regionId)??{qi:35,danger:35,realm:0}}
function count(m,key){return m.items[key]??0}
function canAdd(m,key,n=1){return count(m,key)+n<=MAX_COUNT}
function addItem(m,key,n=1){m.items[key]=clamp(count(m,key)+n,0,MAX_COUNT)}
function addStones(p,n){p.stones=clamp(Math.floor(finite(p.stones)+n),0,MAX_STONES)}
function hasCosts(state,costs,stones=0){return state.player.stones>=stones&&Object.entries(costs).every(([k,n])=>count(state.mechanics,k)>=n)}
function costText(costs,stones=0){return [...Object.entries(costs).map(([k,n])=>n+' × '+ITEMS[k].name),...(stones?[stones+' pedras espirituais']:[])].join(' · ')||'Sem custo'}
function spend(state,costs,stones=0){for(const [k,n] of Object.entries(costs))addItem(state.mechanics,k,-n);addStones(state.player,-stones)}
function lockReason(p,def){if(p.stage<def.stage)return 'Exige estágio '+def.stage+'.';if(def.path&&p.path!==def.path)return 'Exige o caminho xuanhuan.';return ''}
function action(id,label,description,group,reason=''){return {id,label,description,group,enabled:!reason,reason}}

/** Preços locais variam com perigos, qualidade e seitas ativas.
 * O preço de venda é sempre menor que o de compra no mesmo mercado. */
export function marketPrices(state,key){
  const def=lookup(MARKET,key);if(!def)return null;
  const r=regionOf(state),danger=clamp(finite(r.danger,35),0,100),quality=clamp(finite(r.qi,35),0,100);
  const active=state.world?.sects?.filter(s=>s.regionId===r.id&&s.status==='active').length??0;
  const factor=clamp(1+danger*0.004-quality*0.002-Math.min(3,active)*0.035,0.75,1.45);
  const buy=Math.max(2,Math.ceil(def.base*factor));
  return {buy,sell:Math.max(1,Math.floor(buy*0.65))}
}
export function cultivationBonus(state){
  const m=state.mechanics,p=state.player;if(!m)return 1;
  const technique=lookup(TECHNIQUES,m.technique)??TECHNIQUES.breath,formation=lookup(FORMATIONS,m.formation)??FORMATIONS.none;
  const laws=m.technique==='nexus'&&p.path==='xuanhuan'?1+Math.min(0.35,Math.max(0,finite(p.laws))*0.015):1;
  return technique.cultivation*formation.cultivation*laws
}
function combatStats(state){
  const p=state.player,m=state.mechanics,technique=lookup(TECHNIQUES,m.technique)??TECHNIQUES.breath,
  artifact=lookup(ARTIFACTS,m.artifact)??ARTIFACTS.none,formation=lookup(FORMATIONS,m.formation)??FORMATIONS.none;
  const laws=m.technique==='nexus'&&p.path==='xuanhuan'?1+Math.min(0.8,Math.max(0,finite(p.laws))*0.04):1;
  return {technique,attack:Math.max(1,(12+p.stage*6+Math.max(0,p.healthMax-100)*0.09)*technique.attack*artifact.attack*laws),
    guard:clamp(technique.guard+artifact.guard+formation.guard,0,0.67)}
}
// Leitura tática: três perfis com padrões distintos, previsíveis e anunciados.
// A defesa bem cronometrada interrompe um ataque pesado e deixa o oponente exposto.
const ENEMY_PROFILES=Object.freeze([
  {health:0.92,attack:1.10,pattern:['strike','gather','strike','guard'],label:'Ágil'},
  {health:1.13,attack:0.90,pattern:['guard','strike','gather','strike'],label:'Encouraçada'},
  {health:1.01,attack:1.04,pattern:['gather','strike','guard','strike'],label:'Ardilosa'}
]);
const focusCapacity=stage=>7+Math.floor(stage/2);
function createEnemy(state,roll){
  const p=state.player,r=regionOf(state),danger=clamp(finite(r.danger,35),0,100)/100;
  const realm=clamp(finite(r.realm,p.realm??0),0,p.realm??0),stage=Math.min(p.stage,[5,8,10][realm]);
  const enemyHealthMax=100+stage*20;
  const variants=realm>=2?['Devorador de constelações','Guardião de uma lei perdida','Serpente do firmamento']:
    realm>=1?['Leão de névoa estelar','Fênix cinzenta','Sentinela lunar']:['Lobo da névoa','Javali espiritual','Serpente de pedra'];
  const profile=Math.min(variants.length-1,Math.floor(roll()*variants.length)),kind=ENEMY_PROFILES[profile],name=variants[profile];
  const health=Math.max(1,Math.round((34+stage*17+(enemyHealthMax-100)*0.32)*(0.9+danger*0.55+roll()*0.16)*kind.health));
  const attack=Math.max(4,Math.round((8+stage*5+(enemyHealthMax-100)*0.075)*(0.8+danger*0.7)*kind.attack));
  const focusMax=focusCapacity(p.stage);
  return {name,health,healthMax:health,attack,focus:focusMax,focusMax,round:1,profile,intent:kind.pattern[0],danger,realm,loot:6+stage*5+Math.ceil(danger*5)}
}
function enemyIntent(b){const pattern=ENEMY_PROFILES[b.profile].pattern;return pattern[(b.round-1)%pattern.length]}
function intentText(intent){
  if(intent==='gather')return 'Ataque carregado: defenda para expor a criatura.';
  if(intent==='guard')return 'Postura defensiva: golpes especiais perdem grande parte do dano.';
  if(intent==='exposed')return 'Exposta: aproveite a abertura para um golpe decisivo.';
  return 'A criatura prepara um golpe direto.'
}
function finishVictory(state,b,roll){
  const p=state.player,m=state.mechanics;addStones(p,b.loot);addItem(m,'core',1+(roll()<0.16?1:0));
  if(roll()<0.45)addItem(m,'ore');if(b.realm>=1&&roll()<0.55)addItem(m,'crystal');
  m.victories++;m.combat=null;return ' Vitória! Recompensa: '+b.loot+' pedras espirituais e núcleo de fera.'
}
function hurtPlayer(state,damage){
  const p=state.player,m=state.mechanics;p.health=Math.max(0,p.health-damage);
  if(p.health<=0){p.dead=true;m.defeats++;m.combat=null;return ' Você sucumbiu no combate.'}
  return ''
}
function battleActions(state){
  const p=state.player,m=state.mechanics,b=m.combat,{technique}=combatStats(state);
  return [
    action('combat:attack','Golpe comum','Ataque sem custo; recupera 1 de foco.','Combate'),
    action('combat:technique',technique.name,'Golpe especial; consome '+technique.focusCost+' de foco.','Combate',b.focus<technique.focusCost?'Foco insuficiente.':''),
    action('combat:defend','Defender e respirar','Reduz dano em 60%, recupera 3 de foco e expõe inimigos com ataque carregado.','Combate'),
    action('combat:heal','Pílula restauradora','Cura 30% da vitalidade; a criatura ainda age.','Combate',count(m,'healing')<1?'Sem pílulas.':p.health>=p.healthMax?'Vitalidade cheia.':''),
    action('combat:focus','Pílula do sopro claro','Restaura o foco; a criatura ainda age.','Combate',count(m,'focus')<1?'Sem pílulas.':b.focus>=b.focusMax?'Foco cheio.':''),
    action('combat:flee','Tentar fugir','Chance de escapar; se falhar, receba um golpe.','Combate')
  ]
}
function executeTurn(state,id,roll){
  const m=state.mechanics,p=state.player,b=m.combat;
  const choice=battleActions(state).find(a=>a.id===id);if(!choice)return fail('Ação indisponível em combate.');if(!choice.enabled)return fail(choice.reason);
  const {technique,attack,guard}=combatStats(state);let message='',protect=1,mult=0;
  switch(id){
    case 'combat:attack':mult=1;b.focus=Math.min(b.focusMax,b.focus+1);break;
    case 'combat:technique':mult=technique.strike;b.focus-=technique.focusCost;break;
    case 'combat:defend':protect=0.4;b.focus=Math.min(b.focusMax,b.focus+3);message='Você estabiliza a postura e recupera foco.';break;
    case 'combat:heal':addItem(m,'healing',-1);p.health=Math.min(p.healthMax,p.health+Math.ceil(p.healthMax*0.3));message='Você restaura parte da vitalidade.';break;
    case 'combat:focus':addItem(m,'focus',-1);b.focus=b.focusMax;message='O foco retorna.';break;
    case 'combat:flee':
      if(roll()<clamp(0.65-b.danger*0.23+p.stage*0.012,0.35,0.85)){m.combat=null;return success('Você abandona a batalha sem recompensa.')}
      message='Sua fuga falhou.';protect=1.15;break;
    default:return fail('Ação de combate inválida.')
  }
  if(mult){
    const stance=b.intent==='guard'?(id==='combat:technique'?0.30:0.65):b.intent==='exposed'?1.50:1;
    const damage=Math.max(1,Math.round(attack*mult*(0.86+roll()*0.28)*stance));
    b.health=Math.max(0,b.health-damage);message='Você inflige '+damage+' de dano.';
    if(b.health===0)return success(message+finishVictory(state,b,roll))
  }
  const incoming=b.intent==='gather'?1.75:b.intent==='guard'?0.32:b.intent==='exposed'?0.18:1;
  const parry=id==='combat:defend'&&b.intent==='gather';
  const hit=Math.max(1,Math.round(b.attack*incoming*(0.88+roll()*0.24)*(1-guard)*protect));
  message+=' Você recebe '+hit+' de dano.';
  const death=hurtPlayer(state,hit);if(death)return success(message+death);
  b.round++;b.intent=parry?'exposed':enemyIntent(b);
  if(parry)message+=' Você desestabiliza a criatura; ela fica exposta.';
  if(b.round>=1000){m.combat=null;return success(message+' A criatura se retira após um confronto inconclusivo.')}
  return success(message)
}
function equipmentActions(state,dict,owned,active,prefix,group,buildVerb){
  const p=state.player;
  return Object.entries(dict).flatMap(([k,d])=>{
    if(k===active)return [];
    if(owned.includes(k))return [action(prefix+':equip:'+k,'Equipar: '+d.name,d.description,group,lockReason(p,d))];
    const reason=lockReason(p,d)||(hasCosts(state,d.costs,d.stones)?'':'Recursos insuficientes.');
    return [action(prefix+':build:'+k,buildVerb+': '+d.name,d.description+' Custo: '+costText(d.costs,d.stones)+'.',group,reason)]
  })
}
function techniqueActions(state){
  const p=state.player,m=state.mechanics;
  return Object.entries(TECHNIQUES).flatMap(([k,d])=>{
    if(k===m.technique)return [];
    const learned=m.learned.includes(k),reason=lockReason(p,d)||(learned||p.stones>=d.cost?'':'Pedras espirituais insuficientes.');
    return [action('technique:'+(learned?'equip':'learn')+':'+k,(learned?'Praticar':'Aprender')+': '+d.name,d.description+(learned?'':' Custo: '+d.cost+' pedras espirituais.'),'Técnicas',reason)]
  })
}
const QI_MAX_FALLBACK=[40,100,260,800,2200,6500,18000,60000,200000,750000,2000000];
export function getMechanicActions(state,qiMax=QI_MAX_FALLBACK[state.player.stage]){
  if(!state.mechanics||state.player.dead)return [];
  const p=state.player,m=state.mechanics,r=regionOf(state);if(m.combat)return battleActions(state);
  const general=[
    action('gather:forage','Colher nos arredores','Um ano: ervas e minério; qualidade do local '+Math.round(finite(r.qi,35))+'.','Mercado',count(m,'herb')<MAX_COUNT||count(m,'ore')<MAX_COUNT?'':'Armazém cheio.'),
    action('combat:hunt','Caçar uma fera espiritual','Um ano: confronto tático por núcleos e pedras.','Combate',p.health<Math.ceil(p.healthMax*0.3)?'Recupere vitalidade antes de caçar.':'')
  ];
  const alchemy=Object.entries(RECIPES).map(([k,d])=>action('alchemy:brew:'+k,'Refinar: '+ITEMS[k].name,ITEMS[k].description+' Custo: '+costText(d.costs,d.stones)+'; '+d.years+' ano(s).','Alquimia',
    lockReason(p,d)||(!canAdd(m,k)?'Armazém cheio.':hasCosts(state,d.costs,d.stones)?'':'Recursos insuficientes.')));
  const use=[
    action('alchemy:use:healing','Tomar pílula restauradora',ITEMS.healing.description,'Alquimia',count(m,'healing')<1?'Sem pílulas.':p.health>=p.healthMax?'Vitalidade cheia.':''),
    action('alchemy:use:cultivation','Tomar pílula de condensação',ITEMS.cultivation.description,'Alquimia',p.stage<1?'Exige estágio 1.':count(m,'cultivation')<1?'Sem pílulas.':p.qi>=qiMax?'Fundação completa; avance primeiro.':''),
    action('alchemy:use:celestial','Tomar pílula do céu profundo',ITEMS.celestial.description,'Alquimia',p.stage<6?'Exige estágio 6.':count(m,'celestial')<1?'Sem pílulas.':p.qi>=qiMax?'Fundação completa; avance primeiro.':'')
  ];
  const market=Object.entries(MARKET).flatMap(([k,d])=>{
    const price=marketPrices(state,k),locked=lockReason(p,d);
    return [action('market:buy:'+k,'Comprar: '+ITEMS[k].name,price.buy+' pedras espirituais por unidade.','Mercado',locked||(!canAdd(m,k)?'Armazém cheio.':p.stones<price.buy?'Pedras insuficientes.':'')),
      action('market:sell:'+k,'Vender: '+ITEMS[k].name,price.sell+' pedras espirituais por unidade.','Mercado',count(m,k)<1?'Nenhuma unidade.':'')]
  });
  return [...general,...techniqueActions(state),...alchemy,...use,...equipmentActions(state,FORMATIONS,m.formations,m.formation,'formation','Formações','Construir'),
    ...equipmentActions(state,ARTIFACTS,m.artifacts,m.artifact,'artifact','Tesouros','Forjar'),...market]
}
export function applyMechanicAction(state,id,helpers){
  if(typeof id!=='string')return null;
  const p=state.player,m=state.mechanics;if(!m)return null;
  const prefix=id.split(':')[0];if(!['gather','combat','technique','alchemy','formation','artifact','market'].includes(prefix))return null;
  if(p.dead)return fail('O cultivador morreu.');
  const roll=helpers.random;if(typeof roll!=='function')throw new TypeError('A simulação exige RNG determinístico.');
  if(m.combat)return executeTurn(state,id,roll);
  const qiMax=typeof helpers.qiMax==='function'?helpers.qiMax():QI_MAX_FALLBACK[p.stage];
  const selected=getMechanicActions(state,qiMax).find(a=>a.id===id);
  if(!selected)return fail('Ação desconhecida ou indisponível.');if(!selected.enabled)return fail(selected.reason);
  const [,verb,key]=id.split(':');
  switch(prefix){
    case 'gather':{
      const quality=clamp(finite(regionOf(state).qi,35),0,100),herb=1+Math.floor(quality/36)+(roll()<0.30?1:0),ore=1+(roll()<quality/130?1:0);
      const beforeHerb=count(m,'herb'),beforeOre=count(m,'ore');
      addItem(m,'herb',herb);addItem(m,'ore',ore);let extra='';
      if((regionOf(state).realm??p.realm)>=1&&roll()<0.36&&canAdd(m,'crystal')){addItem(m,'crystal');extra=' e 1 cristal'}
      return success('A coleta rende '+(count(m,'herb')-beforeHerb)+' ervas e '+(count(m,'ore')-beforeOre)+' minérios'+extra+'.',1)
    }
    case 'combat':m.combat=createEnemy(state,roll);return success('Você encontra '+m.combat.name+'. Escolha sua postura e seu golpe.',1);
    case 'technique':{
      const d=TECHNIQUES[key];if(verb==='learn'){spend(state,{},d.cost);m.learned.push(key)}
      m.technique=key;return success('Você passa a praticar '+d.name+'.',verb==='learn'?1:0)
    }
    case 'alchemy':{
      if(verb==='brew'){const d=RECIPES[key];spend(state,d.costs,d.stones);addItem(m,key);return success(ITEMS[key].name+' refinada com sucesso.',d.years)}
      if(key==='healing'){addItem(m,key,-1);p.health=Math.min(p.healthMax,p.health+Math.ceil(p.healthMax*0.30));return success('Sua vitalidade se recompõe.')}
      const max=qiMax;
      if(!Number.isSafeInteger(max)||max<=0||!Number.isSafeInteger(p.qi)||p.qi<0)return fail('Fundação inválida.');
      if(p.qi>=max)return fail('Fundação completa; avance antes de consumir outra pílula.');
      const amount=Math.min(max-p.qi,Math.max(1,Math.ceil(max*(key==='celestial'?0.24:0.12))));
      addItem(m,key,-1);p.qi=Math.min(max,p.qi+amount);return success('Energia condensada: +'+Math.round(amount)+' Qi.')
    }
    case 'formation':
    case 'artifact':{
      const dict=prefix==='formation'?FORMATIONS:ARTIFACTS,owned=prefix==='formation'?m.formations:m.artifacts,d=dict[key];
      if(verb==='build'){spend(state,d.costs,d.stones);owned.push(key)}
      m[prefix]=key;return success((prefix==='formation'?'Formação ativada: ':'Tesouro equipado: ')+d.name+'.',verb==='build'?1:0)
    }
    case 'market':{
      const {buy,sell}=marketPrices(state,key);
      if(verb==='buy'){spend(state,{},buy);addItem(m,key);return success('Você compra '+ITEMS[key].name+' por '+buy+' pedras.')}
      addItem(m,key,-1);addStones(p,sell);return success('Você vende '+ITEMS[key].name+' por '+sell+' pedras.')
    }
  }
  return fail('Ação inválida.')
}
export function mechanicView(state){
  const m=state.mechanics;if(!m)return {inventory:[],combat:null,stats:[],technique:'',formation:'',artifact:''};
  const b=m.combat,{attack,guard}=combatStats(state);
  const inventory=Object.entries(ITEMS).filter(([k])=>count(m,k)>0).map(([k,d])=>({id:k,name:d.name,description:d.description,quantity:count(m,k)}));
  return {inventory,combat:b?{name:b.name,health:b.health,healthMax:b.healthMax,description:'Turno '+b.round+' · '+ENEMY_PROFILES[b.profile].label+' · '+intentText(b.intent)+' Foco: '+b.focus+'/'+b.focusMax+'.',focus:b.focus,focusMax:b.focusMax,round:b.round,intent:b.intent,profile:ENEMY_PROFILES[b.profile].label}:null,
    technique:TECHNIQUES[m.technique].name,formation:FORMATIONS[m.formation].name,artifact:ARTIFACTS[m.artifact].name,
    stats:[{label:'Técnica',value:TECHNIQUES[m.technique].name},{label:'Formação',value:FORMATIONS[m.formation].name},
      {label:'Tesouro',value:ARTIFACTS[m.artifact].name},{label:'Cultivo',value:cultivationBonus(state).toFixed(2)+'×'},
      {label:'Ataque',value:Math.round(attack)},{label:'Proteção',value:Math.round(guard*100)+'%'},{label:'Vitórias',value:m.victories}]}
}
export function validateMechanics(state){
  const m=state?.mechanics,p=state?.player;
  if(!p||!Number.isInteger(p.stage)||p.stage<0||p.stage>10||!m||!m.items||!lookup(TECHNIQUES,m.technique)||!lookup(FORMATIONS,m.formation)||!lookup(ARTIFACTS,m.artifact))return false;
  if(Object.keys(m.items).length!==Object.keys(ITEMS).length||!Object.keys(ITEMS).every(k=>Number.isInteger(m.items[k])&&m.items[k]>=0&&m.items[k]<=MAX_COUNT))return false;
  for(const [arr,dict,active] of [[m.learned,TECHNIQUES,m.technique],[m.formations,FORMATIONS,m.formation],[m.artifacts,ARTIFACTS,m.artifact]]){
    if(!Array.isArray(arr)||arr.length>Object.keys(dict).length||new Set(arr).size!==arr.length||!arr.includes(active)||!Array.from(arr).every(k=>typeof k==='string'&&lookup(dict,k)))return false
  }
  if(lockReason(p,TECHNIQUES[m.technique])||lockReason(p,FORMATIONS[m.formation])||lockReason(p,ARTIFACTS[m.artifact]))return false;
  if(m.learned.some(k=>TECHNIQUES[k].stage>p.stage)||m.formations.some(k=>FORMATIONS[k].stage>p.stage)||m.artifacts.some(k=>ARTIFACTS[k].stage>p.stage))return false;
  if(![m.victories,m.defeats].every(x=>Number.isSafeInteger(x)&&x>=0))return false;
  if(m.combat===null)return true;
  const b=m.combat;
  if(p.dead||!b||!Number.isInteger(b.realm)||b.realm<0||b.realm>p.realm||typeof b.name!=='string'||b.name.length>100||!Number.isInteger(b.profile)||b.profile<0||b.profile>=ENEMY_PROFILES.length||!['strike','guard','gather','exposed'].includes(b.intent)||!Number.isFinite(b.danger)||b.danger<0||b.danger>1)return false;
  if(![b.health,b.healthMax,b.attack,b.focus,b.focusMax,b.round,b.loot].every(n=>Number.isSafeInteger(n)&&n>=0))return false;
  return b.health>0&&b.health<=b.healthMax&&b.focus<=b.focusMax&&b.focusMax===focusCapacity(p.stage)&&b.attack>0&&b.round>0&&b.round<1000&&b.loot>0
}


export const isValidMechanics=validateMechanics;
