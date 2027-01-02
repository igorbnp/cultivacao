import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateCorpus} from './lint.mjs';
const load=()=>JSON.parse(readFileSync(new URL('./corpus.json',import.meta.url)));
test('registered corpus structure',()=>{const r=validateCorpus(load());assert.equal(r.histories,12);assert.equal(r.steps,38);});
for(const [name,mutate] of [
  ['wrong language',c=>c.language='en'],
  ['number instead of text',c=>c.histories[0].setup=1234567890],
  ['object with length instead of text',c=>c.histories[0].steps[0].intent={length:999}],
  ['whitespace branch',c=>c.histories[0].steps[0].branch=' '.repeat(30)],
  ['non-string observable',c=>c.histories[0].steps[0].observe=[123]],
  ['sparse requirements',c=>delete c.histories[0].steps[0].requires[0]],
  ['sparse steps',c=>delete c.histories[0].steps[1]],
  ['unknown field',c=>c.histories[0].steps[0].effect='free bypass'],
  ['duplicate identity',c=>c.histories[1].id=c.histories[0].id],
  ['duplicate trimmed intent',c=>c.histories[0].steps[1].intent=' '+c.histories[0].steps[0].intent+' '],
  ['missing domain',c=>c.histories.pop()],
  ['false execution claim',c=>c.status='PASS']
])test('reject '+name,()=>{const c=load();mutate(c);assert.throws(()=>validateCorpus(c));});
