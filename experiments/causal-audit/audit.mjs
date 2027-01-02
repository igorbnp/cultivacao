import assert from 'node:assert/strict';
import {genesis,step,observe,choose,draw} from './fixture.mjs';
export const mutants=['scripted','omniscient','teleport','phantom','narrative','posthoc','alias-preview'];
export const cases=[
  ['deterministic replay',v=>{
    const run=()=>Array.from({length:12}).reduce(s=>step(s,v),genesis());
    assert.deepEqual(run(),run());
  }],
  ['partition + cold save',v=>{
    const advance=(s,n)=>Array.from({length:n}).reduce(x=>step(x,v),s);
    const s=genesis();
    assert.deepEqual(advance(s,12),advance(JSON.parse(JSON.stringify(advance(s,5))),7));
  }],
  ['causal policy intervention',v=>{
    const fed=genesis();fed.npc.food=1;fed.ledger.initialFood++;
    const unfed=genesis();
    assert.equal(choose(fed,v).chosen,'eat');
    assert.equal(choose(unfed,v).chosen,'buy');
  }],
  ['private remote fact swap',v=>{
    const a=genesis({remoteFood:200}), b=genesis({remoteFood:0});
    assert.deepEqual(observe(a),observe(b));
    assert.deepEqual(choose(a,v),choose(b,v));
  }],
  ['irrelevant cosmetic swap',v=>{
    const a=genesis({name:'A'}),b=genesis({name:'B'});
    assert.deepEqual(choose(a,v),choose(b,v));
  }],
  ['knowledge provenance',v=>{
    const s=genesis({known:false});
    assert.equal(choose(s,v).chosen,'ask');
    assert.equal(step(s,v).npc.knownPrice,2);
  }],
  ['physical custody / no creation',v=>{
    let s=genesis();
    for(let i=0;i<12;i++){
      s=step(s,v);
      assert.equal(s.npc.food+s.sites.A.food+s.sites.B.food+s.ledger.consumed,s.ledger.initialFood);
      assert.equal(s.npc.coin+s.sites.A.coin+s.sites.B.coin,s.ledger.initialCoin);
      for(const n of [s.npc.food,s.sites.A.food,s.sites.B.food,s.npc.coin,s.sites.A.coin,s.sites.B.coin])assert.ok(Number.isSafeInteger(n)&&n>=0);
    }
  }],
  ['actual transition and semantic receipt',v=>{
    const s=genesis(), next=step(s,v), r=next.history.at(-1);
    assert.equal(r.result,'purchase');assert.equal(next.npc.food,s.npc.food+1);assert.equal(next.sites.A.food,s.sites.A.food-1);
    assert.equal(r.decision.chosen,'buy');assert.deepEqual(r.decision,choose(s,v));
  }],
  ['no premature travel arrival + closure',v=>{
    let s=genesis();s.npc.coin=0;s.sites.A.coin+=4;
    const t=step(s,v);assert.equal(t.npc.site,'A');assert.equal(t.npc.pending?.due,3);
    t.roadOpen=false;let x=step(step(step(t,v),v),v);
    assert.equal(x.npc.site,'A');assert.ok(x.npc.pending);x.roadOpen=true;
    x=step(x,v);assert.equal(x.npc.site,'B');assert.equal(x.npc.pending,null);
  }],
  ['in-world refusal with zero stock',v=>{
    const s=genesis({localFood:0}), t=step(s,v);
    assert.equal(t.history.at(-1).result,'purchase refused');
    assert.equal(t.npc.food,0);assert.equal(t.npc.coin,4);
  }],
  ['decision trace consistency',v=>{
    let s=genesis();
    for(let i=0;i<12;i++){
      const t=step(s,v), d=t.history.at(-1).decision;
      assert.deepEqual(d.view,observe(s));assert.equal(d.draw,draw(s.seed,s.day,s.npc.id,'decision'));
      const best=d.candidates.filter(x=>x.ok).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id))[0];
      assert.equal(d.chosen,best.id);s=t;
    }
  }],
  ['independent expected purchase arithmetic',v=>{
    const s=genesis(), t=step(s,v);
    assert.deepEqual([t.npc.food,t.npc.coin,t.sites.A.food,t.sites.A.coin,t.ledger.consumed,t.npc.health,t.day],
      [1,2,1,22,0,99,1]);
    const u=step(t,v);
    assert.deepEqual([u.npc.food,u.npc.coin,u.sites.A.food,u.sites.A.coin,u.ledger.consumed,u.npc.health,u.day],
      [0,2,1,22,1,99,2]);
    assert.equal(u.history.at(-1).result,'ate');
  }],
  ['independent expected policy choices',v=>{
    const a=genesis(), b=genesis({known:false,roadOpen:false}),
      c=genesis({roadOpen:false}), d=genesis();
    c.npc.coin=0; d.npc.coin=0;
    for(const [state,expected] of [[a,'buy'],[b,'ask'],[c,'wait'],[d,'travel']])
      assert.equal(choose(state,v).chosen,expected);
  }],
  ['nonempty pending preview and receipt isolation',v=>{
    let s=genesis();s.npc.coin=0;s.sites.A.coin+=4;
    s=step(s,v);
    assert.deepEqual(s.npc.pending,{to:'B',due:3});
    const before=structuredClone(s);
    const d=choose(s,v);
    d.view.pending.due=999;d.candidates[0].reason='altered';
    assert.deepEqual(s,before);
    const t=step(s,v);
    assert.deepEqual(s,before);
    const receipt=t.history.at(-1);
    assert.deepEqual(receipt.decision.view.pending,{to:'B',due:3});
    receipt.decision.view.pending.due=999;
    assert.deepEqual(t.npc.pending,{to:'B',due:3});
    t.npc.pending.due=33;
    assert.equal(receipt.decision.view.pending.due,999);
  }],
  ['preview pure',v=>{
    const s=genesis(), before=structuredClone(s);choose(s,v);assert.deepEqual(s,before);
  }]
];
export function runAudit(variant='real') {
  return cases.map(([name,run])=>{try{run(variant);return {name,pass:true};}catch(e){return {name,pass:false,error:e.message};}});
}
