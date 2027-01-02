import {createHash} from 'node:crypto';
export const policyVersion='v1';
export function draw(seed,day,id,channel) {
  return createHash('sha256').update(JSON.stringify([seed,day,id,channel])).digest().readUInt32BE()/2**32;
}
export function genesis({seed=17, localFood=2, remoteFood=200, roadOpen=true, known=true, name='Mei'}={}) {
  return {seed,day:0,npc:{id:'n1',name,site:'A',food:0,coin:4,health:100,knownPrice:known?2:null,
    pending:null},sites:{A:{food:localFood,coin:20},B:{food:remoteFood,coin:10}}, roadOpen,
    ledger:{initialFood:localFood+remoteFood,consumed:0,initialCoin:34}, history:[]};
}
export function observe(s) {
  const {id,site,food,coin,health,knownPrice,pending}=s.npc;
  return {day:s.day,id,site,food,coin,health,knownPrice,pending:structuredClone(pending),roadOpen:s.roadOpen};
}
export function choose(s,variant='real') {
  const view=observe(s); if(variant==='alias-preview')view.pending=s.npc.pending; const {food,coin,knownPrice,pending,site}=view;
  const candidates=[
    {id:'eat',ok:food>0,score:9,reason:food>0?'has food':'no food'},
    {id:'buy',ok:knownPrice!==null&&coin>=knownPrice,score:6,reason:knownPrice===null?'no quote':coin<knownPrice?'unaffordable':'known quote'},
    {id:'ask',ok:knownPrice===null,score:5,reason:knownPrice===null?'quote unknown':'quote known'},
    {id:'travel',ok:view.roadOpen&&site==='A',score:3,reason:view.roadOpen&&site==='A'?'known route':'route unavailable'},
    {id:'wait',ok:true,score:1,reason:'always possible'}
  ];
  if(pending) candidates.splice(0,candidates.length,{id:'continue',ok:true,score:10,reason:'existing commitment'});
  let chosen=candidates.filter(x=>x.ok).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id))[0].id;
  if(variant==='scripted') chosen='wait';
  if(variant==='omniscient' && s.sites.B.food===0 && !pending) chosen='wait';
  return {policyVersion,view,candidates,chosen,draw:draw(s.seed,s.day,view.id,'decision')};
}
export function step(state,variant='real') {
  const s=structuredClone(state), d=choose(s,variant), n=s.npc, site=s.sites[n.site];
  let result='wait'; const day=s.day;
  switch(d.chosen) {
    case 'eat':
      if(n.food>0){n.food--;s.ledger.consumed++;result='ate';}break;
    case 'buy':
      if(n.knownPrice!==null && n.coin>=n.knownPrice && site.food>0){
        n.coin-=n.knownPrice;site.coin+=n.knownPrice;site.food--;n.food++;result='purchase';
      }else{result='purchase refused';}
      break;
    case 'ask': n.knownPrice=2;result='quote learned';break;
    case 'travel':
      if(s.roadOpen){n.pending={to:'B',due:day+3};result='travel started';}break;
    case 'continue':
      if(n.pending && day+1>=n.pending.due && s.roadOpen){n.site=n.pending.to;n.pending=null;n.knownPrice=null;result='arrived';}
      else result='en route';
      break;
  }
  if(result!=='ate')n.health=Math.max(0,n.health-1);
  if(variant==='teleport' && result==='travel started'){n.site='B';n.pending=null;}
  if(variant==='phantom' && result==='purchase') site.food++;
  s.day++;
  const receipt={day:s.day,decision:d,result};
  if(variant==='narrative')receipt.result='ate';
  if(variant==='posthoc')receipt.decision.chosen='wait';
  s.history.push(receipt);
  return s;
}
