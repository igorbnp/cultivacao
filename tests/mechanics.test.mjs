import test from 'node:test';
import assert from 'node:assert/strict';
import {initMechanics,getMechanicActions,applyMechanicAction,mechanicView,cultivationBonus,marketPrices,isValidMechanics,ITEMS} from '../src/mechanics.mjs';
const maxQi=[40,100,260,800,2200,6500,18000,60000,200000,750000,2000000];
function fixture(stage=0,danger=35,qi=55){
  const state={world:{regions:[{id:'r0',qi,danger}],sects:[]},player:{stage,realm:stage>=9?2:stage>=6?1:0,path:'xianxia',laws:0,qi:0,health:100,healthMax:100,stones:200,regionId:'r0',dead:false}};
  initMechanics(state);return state
}
function act(s,id,roll=()=>0.5){return applyMechanicAction(s,id,{random:roll,qiMax:()=>maxQi[s.player.stage]})}
function has(s,id){return getMechanicActions(s).find(a=>a.id===id)}
const clone=structuredClone;
function tacticalId(state){
  const intent=state.mechanics.combat.intent;
  if(intent==='gather')return 'combat:defend';
  if(intent==='guard')return 'combat:attack';
  return has(state,'combat:technique').enabled?'combat:technique':'combat:attack';
}

test('initialized state and stable views',()=>{
  const s=fixture();
  assert.equal(isValidMechanics(s),true);
  assert.equal(mechanicView(s).combat,null);
  assert.equal(mechanicView(s).inventory.length,3);
  assert.equal(new Set(getMechanicActions(s).map(a=>a.id)).size,getMechanicActions(s).length);
  assert.equal(has(s,'technique:learn:sword').enabled,false);
  assert.equal(has(s,'gather:forage').enabled,true);
  s.mechanics.items.herb=6;
  initMechanics(s);assert.equal(s.mechanics.items.herb,6)
});
test('unknown action and disabled action do not mutate',()=>{
  const s=fixture(),b=clone(s);
  assert.equal(act(s,'unknown'),null);
  for(const id of ['market:buy:__proto__','market:sell:core','alchemy:brew:celestial','formation:build:ward','combat:attack','technique:learn:nexus']){
    assert.equal(act(s,id).ok,false);
    assert.deepEqual(s,b)
  }
});
test('local prices respond to region, buy/sell cannot create money',()=>{
  const low=fixture(0,0,100),high=fixture(0,100,0);
  assert.ok(marketPrices(high,'ore').buy>marketPrices(low,'ore').buy);
  for(const key of Object.keys(ITEMS))assert.ok(marketPrices(high,key).sell<marketPrices(high,key).buy);
  const before=low.player.stones,n=low.mechanics.items.ore,{buy,sell}=marketPrices(low,'ore');
  assert.equal(act(low,'market:buy:ore').ok,true);assert.equal(low.player.stones,before-buy);assert.equal(low.mechanics.items.ore,n+1);
  assert.equal(act(low,'market:sell:ore').ok,true);assert.equal(low.player.stones,before-buy+sell);assert.equal(low.mechanics.items.ore,n)
});
test('gather safely advances one year and bounded stock',()=>{
  const s=fixture(6,10,100);
  s.mechanics.items.herb=99999;s.mechanics.items.ore=99999;
  const a=act(s,'gather:forage',()=>0);
  assert.equal(a.ok,true);assert.equal(a.years,1);assert.match(a.message,/1 ervas e 1 minérios/);
  assert.equal(s.mechanics.items.herb,100000);assert.equal(s.mechanics.items.ore,100000);
  assert.equal(s.mechanics.items.crystal,1);assert.equal(has(s,'gather:forage').enabled,false)
});
test('alchemy consumes exact ingredients and caps restore',()=>{
  const s=fixture();s.player.health=85;
  const before=s.player.stones;
  assert.equal(act(s,'alchemy:brew:healing').ok,true);
  assert.equal(s.mechanics.items.herb,0);assert.equal(s.player.stones,before-2);assert.equal(s.mechanics.items.healing,2);
  assert.equal(act(s,'alchemy:use:healing').ok,true);assert.equal(s.player.health,100);assert.equal(s.mechanics.items.healing,1);
  assert.equal(has(s,'alchemy:use:healing').enabled,false);
  const b=clone(s);assert.equal(act(s,'alchemy:brew:healing').ok,false);assert.deepEqual(b,s)
});
test('cultivation pills cap exactly; full foundation never wastes inventory',()=>{
  const s=fixture(6);s.mechanics.items.cultivation=2;s.mechanics.items.celestial=1;s.player.qi=17998;
  assert.equal(act(s,'alchemy:use:cultivation').ok,true);assert.equal(s.player.qi,18000);assert.equal(s.mechanics.items.cultivation,1);
  assert.equal(has(s,'alchemy:use:celestial').enabled,false);
  const b=clone(s);assert.equal(act(s,'alchemy:use:celestial').ok,false);assert.deepEqual(s,b);
  s.player.qi=0;assert.equal(act(s,'alchemy:use:celestial').ok,true);assert.equal(s.player.qi,4320)
});
test('formations change real bonus; equipping old equipment never charges twice',()=>{
  const s=fixture(3);s.mechanics.items.ore=7;s.mechanics.items.core=3;
  const base=cultivationBonus(s),cash=s.player.stones;
  assert.equal(act(s,'formation:build:gathering').ok,true);assert.equal(s.player.stones,cash-4);
  assert.equal(s.mechanics.items.ore,5);assert.equal(s.mechanics.items.herb,1);
  assert.ok(cultivationBonus(s)>base);
  const bought=s.player.stones;assert.equal(act(s,'formation:equip:none').ok,true);assert.equal(cultivationBonus(s),base);
  assert.equal(act(s,'formation:equip:gathering').ok,true);assert.equal(s.player.stones,bought);
  assert.equal(act(s,'artifact:build:blade').ok,true);const attack=mechanicView(s).stats.find(x=>x.label==='Ataque').value;
  assert.equal(act(s,'artifact:equip:none').ok,true);assert.ok(attack>mechanicView(s).stats.find(x=>x.label==='Ataque').value);
  assert.equal(isValidMechanics(s),true)
});
test('techniques trade offense for meditation and require route for Nexus',()=>{
  const s=fixture(9);const base=cultivationBonus(s),cash=s.player.stones;
  assert.equal(act(s,'technique:learn:lotus').ok,true);assert.ok(cultivationBonus(s)>base);
  assert.equal(act(s,'technique:equip:breath').ok,true);assert.equal(s.player.stones,cash-42);
  assert.equal(has(s,'technique:learn:nexus').enabled,false);
  s.player.path='xuanhuan';assert.equal(act(s,'technique:learn:nexus').ok,true);
  const low=cultivationBonus(s);s.player.laws=10;assert.ok(cultivationBonus(s)>low);
  s.player.path='xianxia';assert.equal(isValidMechanics(s),false);
  s.mechanics.technique='breath';assert.equal(isValidMechanics(s),true);
  assert.equal(has(s,'technique:equip:nexus').enabled,false)
});
test('real battles are isolated, defense is tactical, technique costs focus',()=>{
  const a=fixture(),b=fixture();
  for(const s of [a,b])assert.equal(act(s,'combat:hunt').ok,true);
  assert.equal(getMechanicActions(a).length,6);
  assert.ok(getMechanicActions(a).every(x=>x.group==='Combate'));
  const snapshot=clone(a);assert.equal(act(a,'market:buy:ore').ok,false);assert.deepEqual(snapshot,a);
  const max=a.mechanics.combat.focusMax;
  assert.equal(act(a,'combat:technique').ok,true);
  assert.equal(a.mechanics.combat.focus,max-3);
  assert.equal(act(a,'combat:defend').ok,true);assert.equal(a.mechanics.combat.focus,max);
  const hp=b.player.health;act(b,'combat:attack');const raw=hp-b.player.health;
  const c=fixture();act(c,'combat:hunt');act(c,'combat:defend');
  assert.ok(100-c.player.health<raw);
  assert.equal(a.player.qi,0);assert.equal(isValidMechanics(a),true)
});
test('win grants actual resources, death and flight do not reward',()=>{
  const s=fixture(),cash=s.player.stones;
  act(s,'combat:hunt');for(let i=0;s.mechanics.combat&&i<10;i++)act(s,tacticalId(s));
  assert.equal(s.mechanics.combat,null);assert.equal(s.player.dead,false);assert.equal(s.mechanics.victories,1);
  assert.ok(s.player.stones>cash&&s.mechanics.items.core>0);
  const flee=fixture();act(flee,'combat:hunt');assert.equal(act(flee,'combat:flee',()=>0).ok,true);
  assert.equal(flee.mechanics.combat,null);assert.equal(flee.mechanics.victories,0);assert.equal(flee.mechanics.items.core,0);
  const death=fixture(0,100);act(death,'combat:hunt');death.player.health=1;
  assert.equal(act(death,'combat:defend').ok,true);assert.equal(death.player.dead,true);assert.equal(death.mechanics.defeats,1);
  assert.equal(death.mechanics.combat,null);assert.equal(death.player.stones,200);assert.equal(getMechanicActions(death).length,0)
});
test('enemy intents, healing and focus require real choices',()=>{
  const s=fixture();act(s,'combat:hunt');
  assert.match(mechanicView(s).combat.description,/Postura defensiva/);
  // Basic pressure on guard, then deflect a charged move to expose the enemy.
  act(s,'combat:attack');assert.equal(s.mechanics.combat.intent,'strike');
  act(s,'combat:defend');assert.equal(s.mechanics.combat.intent,'gather');
  const before=s.player.health;const msg=act(s,'combat:defend');
  assert.ok(s.player.health<before);assert.equal(s.mechanics.combat.intent,'exposed');assert.match(msg.message,/exposta/);
  s.player.health=50;
  assert.equal(act(s,'combat:heal').ok,true);assert.ok(s.player.health>50);assert.equal(s.mechanics.items.healing,0);
  s.mechanics.items.focus=1;s.mechanics.combat.focus=0;
  assert.equal(has(s,'combat:technique').enabled,false);
  act(s,'combat:focus');assert.equal(s.mechanics.combat.focus,s.mechanics.combat.focusMax);
  assert.equal(s.mechanics.items.focus,0)
});
test('deterministic replay, finite counters, malformed saves rejected',()=>{
  const a=fixture(6),b=fixture(6);
  const rng=()=>{let x=123456;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296}};
  const ra=rng(),rb=rng();
  for(const id of ['gather:forage','gather:forage','combat:hunt','combat:attack','combat:technique','combat:attack','combat:defend','combat:technique']){
    assert.deepEqual(act(a,id,ra),act(b,id,rb));assert.deepEqual(a,b)
  }
  assert.equal(isValidMechanics(a),true);assert.equal(isValidMechanics(JSON.parse(JSON.stringify(a))),true);
  for(const change of [
    x=>{x.mechanics.items.ore=-1},
    x=>{x.mechanics.items.ore=NaN},
    x=>{x.mechanics.items.other=2},
    x=>{x.mechanics.learned=['breath','breath']},
    x=>{x.mechanics.learned=['breath',,'body']},
    x=>{x.mechanics.technique='constructor'},
    x=>{x.mechanics.artifact='mirror';x.mechanics.artifacts=['none']},
    x=>{x.mechanics.victories=Infinity},
    x=>{x.mechanics.learned.push('nexus')}
  ]){const c=clone(a);change(c);assert.equal(isValidMechanics(c),false)}
  const combat=fixture();act(combat,'combat:hunt');
  combat.mechanics.combat.focus=999;assert.equal(isValidMechanics(combat),false)
});


test('encounter tier and rare gathering depend on world realm',()=>{
  const mortal=fixture(9,40,60),immortal=fixture(9,40,60);
  mortal.world.regions[0].realm=0;immortal.world.regions[0].realm=1;
  act(mortal,'gather:forage',()=>0);act(immortal,'gather:forage',()=>0);
  assert.equal(mortal.mechanics.items.crystal,0);assert.equal(immortal.mechanics.items.crystal,1);
  act(mortal,'combat:hunt',()=>0);act(immortal,'combat:hunt',()=>0);
  assert.match(mortal.mechanics.combat.name,/Lobo/);assert.match(immortal.mechanics.combat.name,/Leão/);
  assert.ok(immortal.mechanics.combat.healthMax>mortal.mechanics.combat.healthMax);
  assert.ok(immortal.mechanics.combat.loot>mortal.mechanics.combat.loot);
  assert.equal(isValidMechanics(mortal),true);assert.equal(isValidMechanics(immortal),true)
});

test('three legitimate public-action campaigns reach Xuanhuan and two million years',async ()=>{
  const {newGame,act:gameAct,getView,serialize,deserialize}=await import('../src/game.mjs');
  for(const seed of [42,9123,54321]){
    let state=newGame(seed,'Andarilho'),steps=0;
    const go=id=>{
      assert.ok(steps++<300,'campaign must terminate');
      const previous=state,saved=serialize(previous),result=gameAct(previous,id);
      assert.equal(result.ok,true,id+': '+result.message);state=result.state;
      assert.notEqual(state,previous);assert.equal(serialize(previous),saved,'prior state was mutated');
      assert.equal(state.player.dead,false,'died after '+id);assert.deepEqual(state,deserialize(serialize(state)));
    };
    const get=id=>getView(state).actions.find(a=>a.id===id);
    const pay=id=>{for(let n=0;n<100&&!get(id)?.enabled;n++)go('work');go(id)};
    go('gather:forage');go('formation:build:gathering');
    while(state.player.stage<10){
      if(getView(state).regions.find(r=>r.current).realm<state.player.realm){
        const dest=getView(state).regions.find(r=>r.realm===state.player.realm&&r.reachable);assert.ok(dest);go('travel:'+dest.id);
      }
      while(state.player.qi<maxQi[state.player.stage]){
        const view=getView(state),opts=view.actions.filter(a=>a.id.startsWith('meditate:')&&a.enabled&&Number(a.id.slice(9))<view.player.life-view.player.age);
        assert.ok(opts.length);go(opts.at(-1).id)
      }
      if(state.player.stage===5)pay('technique:learn:lotus');
      while(get('prepare').enabled)go('prepare');
      go('breakthrough');
      if(state.player.stage===5){
        go('path-xuanhuan');for(let n=0;n<3;n++)pay('study-law');pay('form-domain')
      }
      if(state.player.stage===6){
        const dest=getView(state).regions.find(r=>r.realm===1&&r.reachable);assert.ok(dest);go('travel:'+dest.id);
        pay('technique:learn:star');
        while(state.mechanics.items.crystal<2)go('gather:forage');
        for(let n=0;n<2;n++){
          go('meditate:10');go('combat:hunt');
          let turns=0;while(state.mechanics.combat&&turns++<15)go(tacticalId(state));
          assert.equal(state.mechanics.combat,null)
        }
        while(state.mechanics.items.ore<4)go('gather:forage');
        pay('artifact:build:crown')
      }
      if(state.player.stage===9){pay('technique:learn:nexus');assert.equal(state.mechanics.technique,'nexus')}
    }
    go('meditate:1000000');
    assert.ok(state.world.year>=2000000);assert.equal(state.player.path,'xuanhuan');assert.equal(state.mechanics.artifact,'crown');
    assert.equal(state.mechanics.technique,'nexus');assert.ok(state.mechanics.victories>=2);assert.ok(serialize(state).length<3000000)
  }
});


test('three enemy profiles announce distinct stances and a guarded special is penalized',()=>{
  const stances=[0,0.5,0.9].map(roll=>{const s=fixture();act(s,'combat:hunt',()=>roll);return s.mechanics.combat.intent});
  assert.deepEqual(stances,['strike','guard','gather']);
  const guard=fixture(),open=fixture();
  act(guard,'combat:hunt');act(open,'combat:hunt');
  open.mechanics.combat.intent='exposed';
  const hg=guard.mechanics.combat.health,ho=open.mechanics.combat.health;
  act(guard,'combat:technique');act(open,'combat:technique');
  assert.ok(ho-open.mechanics.combat.health>2*(hg-guard.mechanics.combat.health));
});

test('telegraphed tactics beat blind special spam at multiple tiers, without punishing beginners',()=>{
  function fight(stage,seed,strategy){
    const state=fixture(stage,75,50);
    state.player.health=state.player.healthMax=100+20*stage;
    state.world.regions[0].realm=state.player.realm;
    let rng=seed;
    const roll=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296);
    act(state,'combat:hunt',roll);
    let turns=0;
    while(state.mechanics.combat&&turns++<50){
      const id=strategy==='tactic'?tacticalId(state):has(state,'combat:technique').enabled?'combat:technique':'combat:attack';
      assert.equal(act(state,id,roll).ok,true)
    }
    return {win:state.mechanics.victories===1,damage:state.player.healthMax-state.player.health};
  }
  for(const stage of [0,6,9]){
    const results=Object.fromEntries(['spam','tactic'].map(strategy=>[strategy,Array.from({length:100},(_,i)=>fight(stage,12345+i*10007,strategy))]));
    const wins=r=>r.filter(x=>x.win).length;
    const damage=r=>r.reduce((n,x)=>n+x.damage,0);
    assert.equal(wins(results.tactic),100);
    if(stage===0)assert.equal(wins(results.spam),100,'tutorial should still tolerate weak tactics');
    if(stage>=6)assert.ok(wins(results.tactic)>wins(results.spam));
    assert.ok(damage(results.tactic)<damage(results.spam)*0.75,'tactical timing must materially reduce damage')
  }
});
