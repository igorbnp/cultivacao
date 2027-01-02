import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const required=['ordinary-life','meeting-master','study','lineage','politics','market','conflict','religion','xuanhuan','inter-world-causality','multi-player-motives','family-succession'];
const isRecord=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const validText=(x,n)=>typeof x==='string'&&x.trim().length>=n;
const exact=(x,keys)=>isRecord(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const dense=(x,min)=>Array.isArray(x)&&x.length>=min&&Array.from({length:x.length},(_,i)=>Object.hasOwn(x,i)).every(Boolean);
export function validateCorpus(c){
  assert.ok(exact(c,['version','status','language','histories']));
  assert.equal(c.status,'SPEC_NOT_EXECUTED');
  assert.equal(c.version,1);
  assert.equal(c.language,'pt-BR');
  assert.ok(dense(c.histories,8));
  const ids=new Set(), intents=new Set(), domains=new Set();
  let steps=0;
  for(const h of c.histories){
    assert.ok(exact(h,['id','domain','genre','setup','steps']));
    assert.ok(typeof h.id==='string'&&/^H\d{2}$/.test(h.id)&&!ids.has(h.id));ids.add(h.id);
    assert.ok(['xianxia','xuanhuan'].includes(h.genre));assert.ok(validText(h.setup,50));
    assert.ok(typeof h.domain==='string'&&required.includes(h.domain)&&!domains.has(h.domain));domains.add(h.domain);
    assert.ok(dense(h.steps,3));
    h.steps.forEach((s,i)=>{
      assert.ok(exact(s,['id','intent','requires','expected','forbidden','observe','branch']));
      assert.equal(s.id,h.id+'.'+(i+1));assert.ok(!ids.has(s.id));ids.add(s.id);
      assert.ok(validText(s.intent,40)&&!intents.has(s.intent.trim()));intents.add(s.intent.trim());
      for(const k of ['requires','expected','forbidden','observe'])assert.ok(dense(s[k],1)&&s[k].every(t=>validText(t,3)),s.id+' '+k);
      assert.ok(s.forbidden.length>=2,s.id);assert.ok(validText(s.branch,20),s.id);
      steps++;
    });
  }
  assert.ok(steps>=24);for(const d of required)assert.ok(domains.has(d),d);
  assert.ok(c.histories.some(h=>h.genre==='xuanhuan'&&h.domain==='xuanhuan'));
  return {schema:'PASS',histories:c.histories.length,steps,domains:[...domains],execution:c.status};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const c=JSON.parse(readFileSync(new URL('./corpus.json',import.meta.url)));
  console.log(JSON.stringify(validateCorpus(c)));
}
