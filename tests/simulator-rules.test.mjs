import test from 'node:test';
import assert from 'node:assert/strict';
import {PROFILES,ITEMS,CRAFT_RECIPE,initialProgress,explainPractice,applyPractice,explainCraft,applyCraft,price,explainTrade,applyTrade,hit} from '../simulator/rules.mjs';

const clone=structuredClone;
const inventory=(overrides={})=>({food:8,herbs:6,ore:8,remedies:0,coins:200,...overrides});
function actor(profile='xianxia',overrides={}){
  return {health:100,hunger:0,energy:100,guard:0,inventory:inventory(),progress:initialProgress(profile),...overrides}
}
function site(kind,stock={},capacity={}){
  return {kind,stock:{food:12,herbs:8,ore:5,remedies:4,coins:200,...stock},capacity:{food:20,herbs:20,ore:20,remedies:20,coins:1000,...capacity}}
}
const school=()=>site('school'),sanctum=()=>site('sanctum'),workshop=()=>site('workshop');
function practice(profile,p,s,k,n=1){
  for(let i=0;i<n;i++)assert.equal(applyPractice(profile,p,s,k).ok,true,k+' should succeed');
}
function unchangedFailure(fn,...args){
  const before=args.map(x=>clone(x)),result=fn(...args);
  assert.equal(result.ok,false,result.message);
  assert.deepEqual(args,before,'rejected command must be observationally inert')
}

test('profiles, items and fresh progress are distinct and bounded',()=>{
  assert.deepEqual(Object.keys(PROFILES).sort(),['xianxia','xuanhuan']);
  assert.notEqual(PROFILES.xianxia.powerName,PROFILES.xuanhuan.powerName);
  assert.notDeepEqual(PROFILES.xianxia.stages,PROFILES.xuanhuan.stages);
  assert.deepEqual(Object.keys(ITEMS).sort(),['coins','food','herbs','ore','remedies']);
  const p=initialProgress('xianxia'),q=initialProgress('xianxia');assert.notEqual(p,q);
  assert.deepEqual(p,{rank:0,power:0,insight:0,body:0,mastery:0,strain:0});
  assert.throws(()=>initialProgress('constructor'),/desconhecido/)
});

test('preflight is pure; wrong site, malformed actor, exhaustion and hunger reject atomically',()=>{
  const p=actor(),s=sanctum(),before=clone(p),beforeSite=clone(s);
  assert.equal(explainPractice('xianxia',p,s,'train').ok,true);
  assert.deepEqual(p,before);assert.deepEqual(s,beforeSite);
  unchangedFailure(applyPractice,'xianxia',p,site('mine'),'train');
  unchangedFailure(applyPractice,'xuanhuan',p,s,'train');
  unchangedFailure(applyPractice,'unknown',p,s,'study');
  unchangedFailure(applyPractice,'xianxia',p,s,'invalid');
  unchangedFailure(applyPractice,'xianxia',actor('xianxia',{energy:0}),s,'train');
  unchangedFailure(applyPractice,'xianxia',actor('xianxia',{hunger:90}),s,'study');
  unchangedFailure(applyPractice,'xianxia',actor('xianxia',{health:0}),s,'train');
  unchangedFailure(applyPractice,'xianxia',actor('xianxia',{progress:{rank:0,power:NaN}}),s,'train');
});

test('Xianxia: two legitimate routes and no Qi-only or study-only advancement',()=>{
  const p=actor(),s=sanctum();
  unchangedFailure(applyPractice,'xianxia',p,s,'advance');
  practice('xianxia',p,s,'train',2);
  assert.equal(p.progress.power,12);assert.equal(p.energy,84);
  unchangedFailure(applyPractice,'xianxia',p,s,'advance');
  practice('xianxia',p,s,'study',2);
  const before=clone(p);assert.equal(explainPractice('xianxia',p,s,'advance').ok,true);assert.deepEqual(p,before);
  const r=applyPractice('xianxia',p,s,'advance');assert.equal(r.advanced,true);assert.match(r.message,/contemplativa/);
  assert.equal(p.progress.rank,1);assert.equal(p.progress.mastery,0);
  assert.equal(p.energy,64);assert.equal(p.inventory.ore,8);assert.equal(p.inventory.herbs,5);
  unchangedFailure(applyPractice,'xianxia',p,s,'advance'); // next stage not free

  const q=actor();practice('xianxia',q,school(),'train',3);
  practice('xianxia',q,school(),'study');
  assert.equal(q.progress.insight,4);assert.equal(q.progress.body,6);assert.equal(q.progress.mastery,6);
  unchangedFailure(applyPractice,'xianxia',q,school(),'advance');
  const d=applyPractice('xianxia',q,sanctum(),'advance');assert.equal(d.advanced,true);assert.match(d.message,/disciplinada/);
  assert.equal(q.progress.rank,1);assert.equal(q.inventory.herbs,6);assert.equal(q.inventory.coins,194);assert.notDeepEqual(q.progress,p.progress);
  const study=actor();practice('xianxia',study,school(),'study',3);
  assert.equal(study.progress.power,0);unchangedFailure(applyPractice,'xianxia',study,s,'advance');
});

test('Xuanhuan: physical/catalyst and knowledge routes; ore really matters',()=>{
  const a=actor('xuanhuan',{inventory:inventory({ore:3})}),w=workshop();
  practice('xuanhuan',a,w,'train',2);practice('xuanhuan',a,w,'study');
  assert.deepEqual(a.progress,{rank:0,power:12,insight:1,body:8,mastery:6,strain:6});
  assert.equal(a.inventory.ore,1);assert.equal(a.energy,76);
  unchangedFailure(applyPractice,'xuanhuan',a,sanctum(),'advance');
  const advance=applyPractice('xuanhuan',a,w,'advance');assert.equal(advance.advanced,true);
  assert.equal(a.progress.rank,1);assert.equal(a.inventory.ore,0);assert.equal(a.progress.body,10);
  assert.equal(a.energy,62);

  const b=actor('xuanhuan',{inventory:inventory({ore:1})});
  practice('xuanhuan',b,school(),'train',2);practice('xuanhuan',b,school(),'study',3);
  assert.equal(b.progress.power,4);assert.equal(b.progress.insight,6);
  assert.equal(applyPractice('xuanhuan',b,w,'advance').advanced,true);
  assert.equal(b.inventory.ore,0);assert.equal(b.progress.rank,1);
  assert.ok(b.progress.power<a.progress.power,'knowledge route need not reach catalyst route power');
  const c=actor('xuanhuan',{inventory:inventory({ore:0})});
  unchangedFailure(applyPractice,'xuanhuan',c,w,'train');
  practice('xuanhuan',c,school(),'train',2);practice('xuanhuan',c,school(),'study',3);
  unchangedFailure(applyPractice,'xuanhuan',c,w,'advance')
});

test('overstrained ascension consumes effort, hurts, and does not increase rank',()=>{
  const p=actor();Object.assign(p.progress,{power:12,insight:5,strain:100});
  const preview=explainPractice('xianxia',p,sanctum(),'advance');
  assert.equal(preview.ok,true);assert.match(preview.message,/falha/);assert.match(preview.message,/vitalidade/);
  const r=applyPractice('xianxia',p,sanctum(),'advance');
  assert.equal(r.ok,true);assert.equal(r.advanced,false);assert.equal(p.progress.rank,0);
  assert.ok(p.health<100&&p.progress.power<12);assert.equal(p.energy,88);
  assert.equal(p.inventory.ore,8);
  const q=actor('xuanhuan');Object.assign(q.progress,{body:7,mastery:4,power:8,strain:100});
  const x=applyPractice('xuanhuan',q,workshop(),'advance');
  assert.equal(x.ok,true);assert.equal(x.advanced,false);assert.equal(q.progress.rank,0);assert.ok(q.health<100);
  assert.equal(q.inventory.ore,7);assert.equal(q.energy,86);
  unchangedFailure(applyPractice,'xianxia',actor('xianxia',{health:29}),sanctum(),'advance')
});

test('all rank gates remain meaningful and advancement stops at local ceiling',()=>{
  const p=actor();Object.assign(p.progress,{rank:1,power:31,body:8,mastery:8,insight:10});
  unchangedFailure(applyPractice,'xianxia',p,sanctum(),'advance');
  practice('xianxia',p,school(),'train');
  assert.equal(applyPractice('xianxia',p,sanctum(),'advance').advanced,true);assert.equal(p.progress.rank,2);
  const q=actor('xuanhuan');Object.assign(q.progress,{rank:4,power:1000,body:100,mastery:100,insight:100});
  unchangedFailure(applyPractice,'xuanhuan',q,workshop(),'advance');
  unchangedFailure(applyPractice,'xuanhuan',actor('xuanhuan',{progress:{...q.progress,rank:5}}),workshop(),'train')
});

test('craft consumes defined inputs and creates only one remedy, never coins',()=>{
  const p=actor('xianxia',{inventory:inventory({herbs:2,ore:1})}),s=workshop(),before=clone(p),beforeSite=clone(s);
  assert.deepEqual(CRAFT_RECIPE.inputs,{herbs:2,ore:1});
  assert.equal(explainCraft(p,s).ok,true);assert.deepEqual(p,before);assert.deepEqual(s,beforeSite);
  assert.equal(applyCraft(p,s).ok,true);assert.equal(p.inventory.herbs,0);assert.equal(p.inventory.ore,0);
  assert.equal(p.inventory.remedies,1);assert.equal(p.energy,94);assert.equal(p.progress.mastery,1);assert.equal(p.inventory.coins,200);
  assert.deepEqual(s,beforeSite);
  unchangedFailure(applyCraft,p,s);
  unchangedFailure(applyCraft,actor(),site('market'))
});

test('market rates are scarce-stock dependent and reverse bulk trade cannot mint coins',()=>{
  const p=actor('xianxia',{inventory:inventory({food:0,coins:1000})}),m=site('market',{food:20,coins:50});
  const totalCoins=p.inventory.coins+m.stock.coins,totalGoods=p.inventory.food+m.stock.food;
  const before=clone(p),beforeM=clone(m),cheap=price(m,'food').buy,quote=explainTrade(p,m,'food',15,'buy');
  assert.equal(quote.ok,true);assert.deepEqual(p,before);assert.deepEqual(m,beforeM);
  const bought=applyTrade(p,m,'food',15,'buy');assert.equal(bought.total,quote.total);
  assert.equal(p.inventory.food,15);assert.equal(m.stock.food,5);assert.ok(price(m,'food').buy>cheap);
  assert.ok(bought.total>15*cheap,'bulk quote must reflect marginal scarcity');
  assert.equal(p.inventory.coins+m.stock.coins,totalCoins);assert.equal(p.inventory.food+m.stock.food,totalGoods);
  const sold=applyTrade(p,m,'food',15,'sell');
  assert.equal(sold.ok,true);assert.equal(m.stock.food,20);assert.equal(p.inventory.food,0);
  assert.ok(sold.total<bought.total);assert.ok(p.inventory.coins<1000);
  assert.equal(p.inventory.coins+m.stock.coins,totalCoins);assert.equal(p.inventory.food+m.stock.food,totalGoods);
});

test('invalid or unaffordable trade, stock, till and capacity failures are atomic',()=>{
  const p=actor(),m=site('market');
  for(const item of ['coins','bad','__proto__','constructor'])unchangedFailure(applyTrade,p,m,item,1,'buy');
  for(const qty of [0,-1,1.5,Infinity,1001,NaN])unchangedFailure(applyTrade,p,m,'food',qty,'buy');
  unchangedFailure(applyTrade,p,m,'food',1,'swap');
  unchangedFailure(applyTrade,p,site('farm'),'food',1,'buy');
  unchangedFailure(applyTrade,p,site('market',{food:0}),'food',1,'buy');
  unchangedFailure(applyTrade,p,site('market',{coins:0}),'herbs',1,'sell');
  unchangedFailure(applyTrade,p,site('market',{food:20}),'food',1,'sell');
  unchangedFailure(applyTrade,p,site('market',{coins:1000}),'food',1,'buy');
  unchangedFailure(applyTrade,actor('xianxia',{inventory:inventory({coins:0})}),m,'food',1,'buy');
  unchangedFailure(applyTrade,actor('xianxia',{inventory:inventory({food:0})}),m,'food',1,'sell');
  unchangedFailure(applyTrade,p,site('market',{food:21}),'food',1,'buy');
  assert.equal(price(site('farm'),'food'),null);assert.equal(price(m,'coins'),null)
});

test('hundreds of trading cycles conserve all materials and coins; no local arbitrage',()=>{
  const p=actor('xianxia',{inventory:inventory({coins:50000})}),m=site('market',{coins:10000},{coins:100000});
  const totals=Object.fromEntries(Object.keys(ITEMS).map(k=>[k,p.inventory[k]+m.stock[k]]));
  let rng=93274;
  for(let step=0;step<500;step++){
    rng=(Math.imul(rng,1664525)+1013904223)>>>0;
    const item=['food','herbs','ore','remedies'][rng%4],qty=1+((rng>>>8)%3);
    const beforeCoins=p.inventory.coins,stock=m.stock[item];
    if(stock<qty)continue;
    const buy=applyTrade(p,m,item,qty,'buy');assert.equal(buy.ok,true);
    const sell=applyTrade(p,m,item,qty,'sell');assert.equal(sell.ok,true);
    assert.equal(m.stock[item],stock);assert.ok(p.inventory.coins<beforeCoins);
    for(const key of Object.keys(ITEMS))assert.equal(p.inventory[key]+m.stock[key],totals[key])
  }
});

test('guard is paid, reduces and is consumed on the next real strike',()=>{
  const a=actor(),b=actor(),c=actor(),d=actor();
  const plain=hit('xianxia',a,b,'grass','strike');assert.ok(plain.damage>0);assert.equal(b.health,100-plain.damage);
  assert.equal(a.energy,95);
  assert.equal(hit('xianxia',d,null,'grass','guard').ok,true);assert.equal(d.guard,1);assert.equal(d.energy,96);
  unchangedFailure(hit,'xianxia',d,null,'grass','guard');
  const defended=hit('xianxia',c,d,'grass','strike');
  assert.ok(defended.damage<plain.damage);assert.equal(d.guard,0);assert.equal(d.health,100-defended.damage);
  assert.equal(hit('xianxia',c,d,'grass','strike').damage,plain.damage)
});

test('profile-specific powers have real costs, terrain effects and alternative attributes',()=>{
  const spiritual=actor(),wood=actor();spiritual.progress.insight=4;
  const ordinary=clone(spiritual);
  const plain=hit('xianxia',ordinary,actor(),'grass','pulse');
  const forest=hit('xianxia',spiritual,wood,'forest','pulse');
  assert.equal(forest.damage,plain.damage+2);assert.equal(spiritual.energy,91);assert.equal(spiritual.progress.strain,2);
  unchangedFailure(hit,'xuanhuan',actor('xuanhuan'),actor(),'forest','pulse');
  unchangedFailure(hit,'xianxia',actor(),actor(),'forest','pulse');
  const material=actor('xuanhuan'),rock=actor();material.progress.body=6;
  const floor=clone(material);const soft=hit('xuanhuan',floor,actor(),'grass','impact');
  const hard=hit('xuanhuan',material,rock,'mountain','impact');
  assert.equal(hard.damage,soft.damage+2);assert.equal(material.inventory.ore,7);assert.equal(material.energy,91);
  unchangedFailure(hit,'xianxia',actor(),actor(),'mountain','impact');
  unchangedFailure(hit,'xuanhuan',actor('xuanhuan',{inventory:inventory({ore:0})}),actor(),'mountain','impact')
});

test('combat rejects dead actors, malformed target and invalid styles without mutation',()=>{
  const a=actor(),b=actor();
  unchangedFailure(hit,'xianxia',actor('xianxia',{health:0}),b,'grass','strike');
  unchangedFailure(hit,'xianxia',a,actor('xianxia',{health:0}),'grass','strike');
  unchangedFailure(hit,'xianxia',a,b,'grass','unknown');
  unchangedFailure(hit,'xianxia',actor('xianxia',{energy:0}),b,'grass','strike');
  unchangedFailure(hit,'xianxia',a,{health:Infinity},'grass','strike');
  unchangedFailure(hit,'unknown',a,b,'grass','strike');
  unchangedFailure(hit,'xianxia',a,a,'grass','strike');
  b.health=1;assert.equal(hit('xianxia',a,b,'grass','strike').damage,1);assert.equal(b.health,0)
});

test('deterministic rules: replay of identical decisions produces identical state',()=>{
  function play(){
    const a=actor(),s=sanctum(),w=workshop(),m=site('market'),enemy=actor();
    practice('xianxia',a,s,'train',2);practice('xianxia',a,s,'study',2);applyPractice('xianxia',a,s,'advance');
    applyCraft(a,w);applyTrade(a,m,'remedies',1,'sell');hit('xianxia',a,enemy,'forest','pulse');
    return {a,m,enemy}
  }
  assert.deepEqual(play(),play())
});


test('contemplative advancement needs a physical stabilizer; sanctuary alone cannot open the chain',()=>{
  const hermit=actor('xianxia',{inventory:inventory({herbs:0})}),s=sanctum();
  practice('xianxia',hermit,s,'train',2);practice('xianxia',hermit,s,'study',2);
  unchangedFailure(applyPractice,'xianxia',hermit,s,'advance');
  assert.match(explainPractice('xianxia',hermit,s,'advance').message,/erva/i);
  assert.equal(hermit.progress.rank,0)
});
test('discipline charges a real school tuition, conserved with school treasury',()=>{
  const pupil=actor(),s=school(),before=pupil.inventory.coins+s.stock.coins;
  assert.equal(applyPractice('xianxia',pupil,s,'train').ok,true);
  assert.ok(pupil.inventory.coins<200,'the institutional path cannot be free');
  assert.ok(s.stock.coins>200);
  assert.equal(pupil.inventory.coins+s.stock.coins,before)
});
test('village trade uses finite local stock and treasury without minting value',()=>{
  const buyer=actor(),village=site('village');
  const beforeCoins=buyer.inventory.coins+village.stock.coins,beforeFood=buyer.inventory.food+village.stock.food;
  assert.ok(price(village,'food').buy>0);
  assert.equal(applyTrade(buyer,village,'food',2,'buy').ok,true);
  assert.equal(buyer.inventory.coins+village.stock.coins,beforeCoins);
  assert.equal(buyer.inventory.food+village.stock.food,beforeFood)
});


test('tuition failure is atomic; study is free but never gives school mastery',()=>{
  const s=school(),p=actor('xianxia',{inventory:inventory({coins:1})});
  assert.deepEqual(explainPractice('xianxia',p,s,'train').needed,{coins:2});
  unchangedFailure(applyPractice,'xianxia',p,s,'train');
  practice('xianxia',p,s,'study',4);assert.equal(p.progress.mastery,0);assert.equal(p.inventory.coins,1);
  const full=site('school',{coins:1000}),rich=actor();
  unchangedFailure(applyPractice,'xianxia',rich,full,'train');
  const aliased=school();unchangedFailure(applyPractice,'xianxia',actor('xianxia',{inventory:aliased.stock}),aliased,'train')
});
test('contemplative rank cost scales, cannot substitute chanting for goods',()=>{
  const s=sanctum();
  for(let rank=0;rank<4;rank++){
    const p=actor('xianxia',{inventory:inventory({herbs:rank})});
    Object.assign(p.progress,{rank,power:100,insight:28});
    const preview=explainPractice('xianxia',p,s,'advance');
    assert.deepEqual(preview.needed,{herbs:rank+1});
    unchangedFailure(applyPractice,'xianxia',p,s,'advance');
    p.inventory.herbs++;assert.match(explainPractice('xianxia',p,s,'advance').message,new RegExp(rank+1+' erva'));
    assert.equal(applyPractice('xianxia',p,s,'advance').advanced,true);assert.equal(p.inventory.herbs,0)
  }
});
test('tuition can circulate back via sale at the actual school ledger',()=>{
  const s=school(),p=actor(),total=s.stock.coins+p.inventory.coins;
  practice('xianxia',p,s,'train',3);assert.equal(p.inventory.coins,194);assert.equal(s.stock.coins,206);
  assert.equal(applyTrade(p,s,'food',1,'sell').ok,true);assert.ok(p.inventory.coins>194);
  assert.equal(s.stock.coins+p.inventory.coins,total)
});
