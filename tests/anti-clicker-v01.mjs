// Contraprova de profundidade do RPG v0.1 na base 9848a3d.
// Sucesso do script confirma o problema, não aprova a jogabilidade.
// Executar explicitamente: node tests/anti-clicker-v01.mjs
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {newGame,getView,act} from '../src/game.mjs';

const N=32;
function pilot(seed,path) {
  let state=newGame(seed,'Piloto Adversarial'),n=0;
  const counts={};
  const view=()=>getView(state);
  const can=id=>view().actions.some(a=>a.id===id&&a.enabled);
  function take(id){
    assert(can(id),'Ação não habilitada: '+id);
    const result=act(state,id);
    assert(result.ok,result.message);state=result.state;
    const family=id.split(':')[0];counts[family]=(counts[family]??0)+1;
    assert(++n<=400&&!view().dead);
  }
  function fund(amount){while(view().player.stones<amount)take('work')}
  while(view().player.stageIndex<10){
    const p=view().player;
    const realm=p.stageIndex>=9?2:p.stageIndex>=6?1:0;
    if(view().regions.find(r=>r.current).realm<realm){
      fund(25);
      take('travel:'+view().regions.find(r=>r.realm===realm&&r.path==='xianxia').id);
    }
    if(p.stageIndex===5){
      fund(42);take('technique:learn:lotus');
      if(path==='Xuanhuan'){
        take('path-xuanhuan');fund(460);
        while(view().player.laws<3)take('study-law');
        take('form-domain');
      }
    }
    if(path==='Xianxia'){
      const req=p.stageIndex>=8?3:p.stageIndex>=7?2:0;
      while(view().player.dao<req){fund(25+25*view().player.dao);take('study-dao')}
    }
    while(can('prepare'))take('prepare');
    let guard=0;
    while(!can('breakthrough')){
      assert(guard++<20,'Portão sem progresso: '+view().actions.find(a=>a.id==='breakthrough')?.reason);
      take(view().actions.filter(a=>a.enabled&&a.id.startsWith('meditate:')).at(-1).id);
    }
    take('breakthrough');
  }
  const final=view();
  assert(final.year>=1_000_000&&!final.dead);
  for(const forbidden of ['explore','combat','found-sect','disciple','formation','artifact','alchemy','gather','market','join','ally','aid'])
    assert(!counts[forbidden],forbidden+' seria uma decisão complementar');
  return {seed,path,year:final.year,actions:n,counts};
}
const t=performance.now(),out=[];
for(const path of ['Xianxia','Xuanhuan']){
  const rows=Array.from({length:N},(_,i)=>pilot(Math.imul(i+1,2654435761)>>>0,path));
  const expected=path==='Xianxia'?{actions:59,year:1140345}:{actions:64,year:1140388};
  assert(rows.every(r=>r.actions===expected.actions&&r.year===expected.year),'Trajetória mudou frente à base');
  out.push({path,seeds:N,sucessos:N,actions:expected.actions,year:expected.year,familias:rows[0].counts});
}
console.log(JSON.stringify({veredito:'CONTRAPROVA REPRODUZIDA: ascensão não exige decisões mundanas',base:'9848a3d',resultados:out,elapsed_ms:performance.now()-t},null,2));
