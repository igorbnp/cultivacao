/**
 * Regras locais de Cultivação 0.2.
 * Não há relógio, RNG, DOM ou estado escondido neste módulo: o motor controla
 * posição, duração e sequência. Comandos rejeitados não alteram os argumentos.
 */
const primitiveItems=['food','herbs','ore','remedies','coins'];
export const ITEMS=Object.freeze({food:'Alimento',herbs:'Ervas',ore:'Minério',remedies:'Remédios',coins:'Moedas'});
const freezeProfile=(profile)=>Object.freeze({...profile,stages:Object.freeze(profile.stages)});
export const PROFILES=Object.freeze({
  xianxia:freezeProfile({
    name:'Xianxia',description:'Aprimore a essência interior e compreenda seus princípios. O local, a disciplina e o desgaste influenciam a travessia espiritual.',
    powerName:'Qi',trainName:'Cultivar',studyName:'Compreender',advanceName:'Enfrentar a tribulação',
    stages:['Iniciante mortal','Meridianos despertos','Fundação interior','Núcleo sereno','Espírito ascendente']
  }),
  xuanhuan:freezeProfile({
    name:'Xuanhuan',description:'A força nasce tanto do corpo quanto do domínio sobre a matéria. Catalisadores e prática permitem transformar o éter.',
    powerName:'Éter',trainName:'Temperar',studyName:'Estudar matéria',advanceName:'Ancorar o núcleo',
    stages:['Iniciante material','Corpo desperto','Nexo de éter','Vértice corpóreo','Domínio vivo']
  })
});
const PROGRESS_FIELDS=['rank','power','insight','body','mastery','strain'];
const MAX_PROGRESS=1_000_000;
const MAX_TRADE_QUANTITY=1000;
const MAX_INT=Number.MAX_SAFE_INTEGER;
const XIANXIA_GATES=Object.freeze([
  {power:12,insight:5,body:4,mastery:4},
  {power:32,insight:10,body:8,mastery:8},
  {power:60,insight:18,body:13,mastery:14},
  {power:100,insight:28,body:20,mastery:22}
]);
const XUANHUAN_GATES=Object.freeze([
  {body:6,mastery:3,power:8,insight:5},
  {body:14,mastery:8,power:20,insight:10},
  {body:25,mastery:15,power:38,insight:18},
  {body:40,mastery:25,power:68,insight:30}
]);
export const CRAFT_RECIPE=Object.freeze({
  inputs:Object.freeze({herbs:2,ore:1}),outputs:Object.freeze({remedies:1}),energy:6,
  label:'2 Ervas + 1 Minério → 1 Remédio'
});
function own(obj,key){return typeof key==='string'&&Object.hasOwn(obj,key)}
function int(v,min=0,max=MAX_INT){return Number.isSafeInteger(v)&&v>=min&&v<=max}
function clamp(v,lo,hi){return Math.min(hi,Math.max(lo,v))}
function reject(message,extra={}){return {ok:false,message,...extra}}
function permit(message,extra={}){return {ok:true,message,...extra}}
function record(x){return x!==null&&typeof x==='object'&&!Array.isArray(x)}
function validProfile(id){return own(PROFILES,id)}
function validInventory(inventory){return record(inventory)&&primitiveItems.every(k=>int(inventory[k]))}
function validProgress(profileId,p){
  return record(p)&&validProfile(profileId)&&PROGRESS_FIELDS.every(k=>int(p[k],0,k==='rank'?PROFILES[profileId].stages.length-1:k==='strain'?100:MAX_PROGRESS))
}
function validActor(actor){
  return record(actor)&&int(actor.health,0,100)&&int(actor.hunger,0,100)&&int(actor.energy,0,100)&&validInventory(actor.inventory)
}
function validAnyProgress(p){return record(p)&&PROGRESS_FIELDS.every(k=>int(p[k],0,k==='rank'?4:k==='strain'?100:MAX_PROGRESS))}
function validMarket(site){
  return record(site)&&['market','village','school'].includes(site.kind)&&validInventory(site.stock)&&validInventory(site.capacity)&&
    primitiveItems.every(k=>site.stock[k]<=site.capacity[k])
}
function addProgress(p,delta){
  for(const [key,value] of Object.entries(delta)){
    p[key]=clamp(p[key]+value,0,key==='strain'?100:MAX_PROGRESS)
  }
}
function checkEffort(actor,cost){
  if(!validActor(actor))return 'Dados do personagem inválidos.';
  if(actor.health===0)return 'O personagem está morto.';
  if(actor.energy<cost)return 'Energia insuficiente; descanse primeiro.';
  if(actor.hunger>=90)return 'Fome muito alta; alimente-se primeiro.';
  return ''
}
export function initialProgress(profileId){
  if(!validProfile(profileId))throw new TypeError('Perfil de cultivo desconhecido.');
  return {rank:0,power:0,insight:0,body:0,mastery:0,strain:0}
}

/**
 * Uma prática tem contexto físico e custo. "Compreender" não aumenta Qi
 * gratuitamente; "cultivar" sozinho não abre todos os caminhos.
 */
function practicePlan(profileId,actor,site,kind){
  if(!validProfile(profileId)||!validActor(actor)||!validProgress(profileId,actor.progress))return reject('Perfil ou personagem inválido.');
  if(!record(site)||!['train','study','advance'].includes(kind))return reject('Prática ou local inválido.');
  const p=actor.progress,zone=site.kind,isXianxia=profileId==='xianxia';
  let cost=0,ore=0,herbs=0,coins=0,delta=null,advance=false,message='',damage=0,powerLoss=0;
  if(kind==='train'){
    if(isXianxia){
      if(zone==='sanctum'){cost=8;delta={power:6,body:1,strain:5};message='No santuário, o fluxo de Qi é forte, mas exige cuidado.'}
      else if(zone==='school'){cost=6;coins=2;delta={power:4,body:2,mastery:2,strain:2};message='A escola treina a circulação de Qi com taxa de treino para sua caixa.'}
      else return reject('O cultivo exige a escola ou o santuário.')
    }else{
      if(zone==='workshop'){cost=9;ore=1;delta={power:6,body:4,mastery:1,strain:4};message='Na oficina, o catalisador transforma-se em éter integrado ao corpo.'}
      else if(zone==='school'){cost=6;delta={power:2,body:3,mastery:1,strain:2};message='A disciplina física aumenta corpo e controle, conservando minério.'}
      else return reject('A têmpera exige a escola ou a oficina.')
    }
  }else if(kind==='study'){
    if(isXianxia){
      if(zone==='school'){cost=5;delta={insight:4,strain:-3};message='O estudo esclarece os princípios da circulação interior.'}
      else if(zone==='sanctum'){cost=4;delta={insight:3,strain:-4};message='A contemplação reduz a tensão e aprofunda a compreensão.'}
      else return reject('A compreensão exige a escola ou o santuário.')
    }else{
      if(zone==='school'){cost=5;delta={insight:2,mastery:3,strain:-2};message='O estudo teórico ensina a dominar a matéria.'}
      else if(zone==='workshop'){cost=6;delta={insight:1,mastery:4,strain:-2};message='Na oficina, a prática revela o comportamento dos materiais.'}
      else return reject('O estudo exige a escola ou a oficina.')
    }
  }else{
    if(p.rank>=PROFILES[profileId].stages.length-1)return reject('Todo o avanço desta região já foi dominado.');
    if(actor.health<30)return reject('A vitalidade deve estar em ao menos 30 antes de tentar o avanço.');
    if(isXianxia){
      if(zone!=='sanctum')return reject('A travessia espiritual só pode ser tentada no santuário.');
      const g=XIANXIA_GATES[p.rank];
      if(p.power<g.power)return reject('Qi insuficiente: exige '+g.power+'.');
      // Duas vias: compreensão elevada, ou uma base de disciplina corporal e domínio.
      const deep=p.insight>=g.insight;
      const disciplined=p.body>=g.body&&p.mastery>=g.mastery&&p.insight>=Math.ceil(g.insight/3);
      if(!deep&&!disciplined)return reject('Compreenda '+g.insight+' pontos de princípio, ou pratique disciplina (corpo '+g.body+', domínio '+g.mastery+', compreensão '+Math.ceil(g.insight/3)+').');
      cost=12;
      // A disciplina já estabiliza a circulação. A contemplação pura precisa
      // queimar ervas reais de acordo com o estágio da travessia.
      herbs=disciplined?0:1+p.rank;
      const stability=disciplined?Math.min(12,Math.floor((p.body+p.mastery)/8)):3*herbs;
      const pressure=Math.max(0,p.strain-(16+5*p.rank)-stability)+Math.max(0,actor.hunger-65)+Math.max(0,50-actor.health);
      if(pressure>20){
        damage=clamp(Math.ceil(pressure/3),4,22);powerLoss=Math.max(1,Math.ceil(g.power*0.15));delta={strain:-10};
        message='A tribulação falha sob tensão excessiva: perde '+damage+' de vitalidade e '+powerLoss+' de Qi.'
      }else{
        advance=true;damage=pressure>0?Math.ceil(pressure/4):0;delta={body:1,strain:-10};
        message='A fundação espiritual se estabiliza pela via '+(disciplined?'disciplinada':'contemplativa')+'.'+(damage?' A travessia custa '+damage+' de vitalidade.':'')
      }
    }else{
      if(zone!=='workshop')return reject('O núcleo material deve ser ancorado na oficina.');
      const g=XUANHUAN_GATES[p.rank];
      if(p.body<g.body||p.mastery<g.mastery)return reject('A ancoragem exige corpo '+g.body+' e domínio da matéria '+g.mastery+'.');
      if(p.power<g.power&&p.insight<g.insight)return reject('Acumule '+g.power+' de éter ou compreenda '+g.insight+' pontos de matéria.');
      ore=1;cost=14;
      const pressure=Math.max(0,p.strain-(18+6*p.rank))+Math.max(0,actor.hunger-65)+Math.max(0,45-actor.health);
      if(pressure>20){
        damage=clamp(Math.ceil(pressure/4),3,18);delta={strain:-8};
        message='O catalisador é perdido: a ancoragem física falha e custa '+damage+' de vitalidade.'
      }else{
        advance=true;damage=pressure>0?Math.ceil(pressure/5):0;delta={body:2,power:2,strain:-8};
        message='O corpo ancora a matéria e integra um novo núcleo.'+(damage?' A pressão custa '+damage+' de vitalidade.':'')
      }
    }
  }
  const effort=checkEffort(actor,cost);if(effort)return reject(effort);
  if(actor.inventory.ore<ore)return reject('Falta minério para o catalisador.',{needed:{ore}});
  if(actor.inventory.herbs<herbs)return reject('A via contemplativa exige '+herbs+' erva(s) para estabilizar a tribulação.',{needed:{herbs}});
  if(coins){
    if(!validMarket(site)||actor.inventory===site.stock||actor.inventory===site.capacity||site.stock===site.capacity)return reject('A caixa da escola não é válida.');
    if(actor.inventory.coins<coins)return reject('O treino escolar custa '+coins+' moedas.',{needed:{coins}});
    if(site.stock.coins>site.capacity.coins-coins)return reject('A caixa da escola está cheia; a taxa de treino não pode ser recebida.')
  }
  if(kind!=='advance'&&!Object.entries(delta).some(([k,v])=>v>0&&p[k]<(k==='strain'?100:MAX_PROGRESS)||v<0&&p[k]>0))
    return reject('A prática já atingiu o limite de desenvolvimento.');
  // Prevent a preview that would promise movement above the defined rank ceiling.
  return permit(message,{plan:{cost,ore,herbs,coins,delta,advance,damage,powerLoss}})
}
/** Consulta pura para interface e IA; nenhuma reserva ou mutação de estado. */
export function explainPractice(profileId,actor,site,kind){
  const result=practicePlan(profileId,actor,site,kind);
  if(!result.ok)return result;
  const {cost,ore,herbs,coins,delta,damage}=result.plan;
  const props=Object.entries(delta).map(([k,v])=>{
    const labels={power:PROFILES[profileId].powerName,body:'corpo',mastery:'domínio',insight:'compreensão',strain:'tensão'};
    return (v>0?'+':'')+v+' '+labels[k]
  });
  return permit(result.message+' Custo: '+cost+' energia'+(ore?' e '+ore+' minério':'')+(herbs?' e '+herbs+' erva(s)':'')+(coins?' e '+coins+' moedas':'')+'. '+props.join(' · ')+(damage?' · risco previsto: '+damage+' vitalidade':'')+'.')
}
export function applyPractice(profileId,actor,site,kind){
  const result=practicePlan(profileId,actor,site,kind);
  if(!result.ok)return result;
  const {cost,ore,herbs,coins,delta,advance,damage,powerLoss}=result.plan;
  actor.energy-=cost;actor.inventory.ore-=ore;actor.inventory.herbs-=herbs;
  if(coins){actor.inventory.coins-=coins;site.stock.coins+=coins}
  addProgress(actor.progress,delta);
  if(powerLoss)actor.progress.power=Math.max(0,actor.progress.power-powerLoss);
  if(damage)actor.health=Math.max(0,actor.health-damage);
  if(advance)actor.progress.rank++;
  return permit(result.message+(advance?' Estágio: '+PROFILES[profileId].stages[actor.progress.rank]+'.':''),{advanced:advance})
}

export function explainCraft(actor,site){
  if(!record(site)||site.kind!=='workshop')return reject('A mistura exige os instrumentos da oficina.');
  if(!validActor(actor)||!validAnyProgress(actor.progress))return reject('Dados do personagem inválidos.');
  const effort=checkEffort(actor,CRAFT_RECIPE.energy);if(effort)return reject(effort);
  if(Object.entries(CRAFT_RECIPE.inputs).some(([k,v])=>actor.inventory[k]<v))return reject('Faltam 2 ervas e 1 minério.');
  if(actor.inventory.remedies===MAX_INT)return reject('O estoque pessoal está cheio.');
  return permit(CRAFT_RECIPE.label+'; custa '+CRAFT_RECIPE.energy+' energia.')
}
export function applyCraft(actor,site){
  const result=explainCraft(actor,site);if(!result.ok)return result;
  for(const [key,value] of Object.entries(CRAFT_RECIPE.inputs))actor.inventory[key]-=value;
  actor.inventory.remedies++;
  actor.energy-=CRAFT_RECIPE.energy;
  addProgress(actor.progress,{mastery:1});
  return permit('Remédio preparado; o domínio prático aumentou.')
}

const BASE_PRICE=Object.freeze({food:3,herbs:5,ore:8,remedies:12});
function buyAt(item,stock,cap){
  // A escassez local altera o preço; espaço para reabastecimento não cria moeda.
  return Math.max(2,Math.ceil(BASE_PRICE[item]*(1.7-0.9*clamp(stock/Math.max(1,cap),0,1))))
}
function sellAt(item,stock,cap){
  // Cada venda cruza a mesma aresta de estoque que sua compra inversa.
  // Desconto em relação ao preço de reversão evita ciclos lucrativos locais.
  return Math.max(1,Math.floor(buyAt(item,stock+1,cap)*0.65))
}
export function price(site,item){
  if(!validMarket(site)||!own(BASE_PRICE,item))return null;
  const s=site.stock[item],c=site.capacity[item];
  return {buy:buyAt(item,s,c),sell:sellAt(item,s,c)}
}
function tradePlan(actor,site,item,qty,direction){
  if(!validActor(actor))return reject('Dados do personagem inválidos.');
  if(actor.health===0)return reject('O personagem está morto.');
  if(!validMarket(site))return reject('A troca exige mercado, aldeia ou escola com estoque e caixa válidos.');
  if(!own(BASE_PRICE,item)||!int(qty,1,MAX_TRADE_QUANTITY)||!['buy','sell'].includes(direction))
    return reject('Mercadoria, quantidade ou direção inválida.');
  // Aliases would mutate the same ledger twice and violate conservation.
  if(actor.inventory===site.stock||actor.inventory===site.capacity||site.stock===site.capacity)
    return reject('Saldos incompatíveis.');
  const inv=actor.inventory,stock=site.stock,cap=site.capacity;
  let total=0;
  if(direction==='buy'){
    if(stock[item]<qty)return reject('O mercado não possui essa quantidade.');
    if(inv[item]>MAX_INT-qty)return reject('O estoque pessoal está cheio.');
    for(let i=0;i<qty;i++)total+=buyAt(item,stock[item]-i,cap[item]);
    if(inv.coins<total)return reject('Moedas insuficientes; a compra custa '+total+'.');
    if(stock.coins>cap.coins-total)return reject('A caixa do mercado não tem espaço para receber a venda.')
  }else{
    if(inv[item]<qty)return reject('Você não possui essa quantidade.');
    if(stock[item]>cap[item]-qty)return reject('O mercado não tem espaço para essa mercadoria.');
    for(let i=0;i<qty;i++)total+=sellAt(item,stock[item]+i,cap[item]);
    if(stock.coins<total)return reject('O mercado não tem moedas para pagar '+total+'.');
    if(inv.coins>MAX_INT-total)return reject('O saldo pessoal está cheio.')
  }
  return permit((direction==='buy'?'Comprar ':'Vender ')+qty+' × '+ITEMS[item]+' por '+total+' moedas.',{total})
}
export function explainTrade(actor,site,item,qty,direction){return tradePlan(actor,site,item,qty,direction)}
export function applyTrade(actor,site,item,qty,direction){
  const quote=tradePlan(actor,site,item,qty,direction);if(!quote.ok)return quote;
  const sign=direction==='buy'?1:-1;
  actor.inventory[item]+=sign*qty;site.stock[item]-=sign*qty;
  actor.inventory.coins-=sign*quote.total;site.stock.coins+=sign*quote.total;
  return quote
}

function guardValue(actor){return actor?.guard===undefined?0:actor.guard}
function terrainKind(terrain){
  return typeof terrain==='string'?terrain:typeof terrain?.kind==='string'?terrain.kind:typeof terrain?.type==='string'?terrain.type:'plain'
}
/** Combate determinístico. O motor verifica a geometria e os alvos no mapa. */
export function hit(profileId,attacker,target,terrain,style='strike'){
  if(!validProfile(profileId)||!validActor(attacker)||!validProgress(profileId,attacker.progress)||!int(guardValue(attacker),0,1))
    return reject('Combatente inválido.');
  if(!['strike','guard','pulse','impact'].includes(style))return reject('Postura desconhecida.');
  if(style==='guard'){
    const effort=checkEffort(attacker,4);if(effort)return reject(effort);
    if(guardValue(attacker))return reject('A postura defensiva já está ativa.');
    attacker.energy-=4;attacker.guard=1;
    return permit('A postura protege contra o próximo golpe.',{damage:0})
  }
  if(!record(target)||target===attacker||!int(target.health,1,100)||!int(guardValue(target),0,1))
    return reject('O alvo não pode ser atingido.');
  const p=attacker.progress,spiritual=profileId==='xianxia',tile=terrainKind(terrain);
  let cost=spiritual?5:6,ore=0;
  let damage=spiritual?5+3*p.rank+Math.min(12,Math.floor(p.power/10))+Math.min(6,Math.floor(p.insight/5)):
    4+2*p.rank+Math.min(15,Math.floor(p.body/2))+Math.min(8,Math.floor(p.mastery/4));
  let guardFactor=0.5;
  if(style==='pulse'){
    if(!spiritual||p.insight<4)return reject('O pulso exige compreensão espiritual de 4.');
    cost=9;damage+=5;guardFactor=0.7;
    if(['grove','forest','sanctum','sacred'].includes(tile))damage+=2
  }else if(style==='impact'){
    if(spiritual||p.body<6)return reject('O impacto exige corpo material de 6.');
    cost=9;ore=1;damage+=6;guardFactor=0.65;
    if(['mountain','mine','rock','stone'].includes(tile))damage+=2
  }
  const effort=checkEffort(attacker,cost);if(effort)return reject(effort);
  if(attacker.inventory.ore<ore)return reject('O impacto requer um catalisador de minério.');
  if(guardValue(target))damage=Math.max(1,Math.floor(damage*guardFactor));
  const actual=Math.min(target.health,damage);
  attacker.energy-=cost;attacker.inventory.ore-=ore;
  if(style==='pulse')addProgress(p,{strain:2});
  if(guardValue(target))target.guard=0;
  target.health-=actual;
  return permit((style==='pulse'?'Pulso espiritual':style==='impact'?'Impacto material':'Golpe')+' causou '+actual+' de dano.'+(target.health===0?' Alvo derrotado.':''),{damage:actual})
}
