import test from 'node:test';import assert from 'node:assert/strict';
import {FEATURE_ORDER,createFeatureRegistry,WIDE_LEDGER_DESCRIPTOR} from './integral-feature-registry.mjs';
const r=(actionSchema,rulesetFeatures,extra={})=>({actionSchema,...(rulesetFeatures===undefined?{}:{rulesetFeatures}),action:{kind:'rest'},...extra});
const standard=createFeatureRegistry();
test('published map ABI preserved; reserved names are disabled by default',()=>{
 assert.deepEqual(FEATURE_ORDER.slice(0,3),['dynasty','livelihood','civic']);
 for(const [rec,names]of [[r(4),[]],[r(5),[]],[r(6),[]],[r(7),[]],[r(8,undefined,{slot:'p'}),['dynasty']],[r(9,{livelihood:1}),['livelihood']],[r(11),['civic']],[r(13,{dynasty:1,livelihood:1},{slot:'q'}),['dynasty','livelihood']],[r(13,{civic:1}),['civic']],[r(13,{dynasty:1,livelihood:1,civic:1},{slot:'p'}),['dynasty','livelihood','civic']]])assert.deepEqual(standard.names(rec),names);
 for(const rec of [r(10),r(12),r(13,{}),r(13,{civic:1,livelihood:1,dynasty:1}),r(13,{dynasty:1,civic:1}),r(13,{dynasty:1}),r(13,{livelihood:1}),r(13,{civic:2}),r(13,{civic:'1'}),r(13,{civic:1,mystery:1}),r(13,{wideLedger:1}),r(13,{creative:1}),r(13,{clans:1}),r(8,{}),r(9,{livelihood:1,wideLedger:1}),r(11,{civic:1})])assert.equal(standard.names(rec),null);
 assert.deepEqual(standard.recordFields(['civic','dynasty','livelihood'],'p'),{actionSchema:13,slot:'p',rulesetFeatures:{dynasty:1,livelihood:1,civic:1}});
 assert.deepEqual(standard.recordFields(['civic'],'p',true),{actionSchema:11});
 assert.equal(standard.validateRecord(r(13,{civic:1},{slot:'p'})),false);
 assert.equal(standard.validateRecord(r(13,{civic:1},{action:{kind:'continue-lineage'}}),{isLineageAction:x=>x.kind==='continue-lineage'}),false);
 assert.throws(()=>standard.recordFields(['wideLedger'],'p'));
});
const wide=createFeatureRegistry({extensions:{wideLedger:WIDE_LEDGER_DESCRIPTOR},combinations:[['wideLedger'],['dynasty','wideLedger'],['livelihood','wideLedger'],['civic','wideLedger'],['dynasty','livelihood','wideLedger'],['dynasty','livelihood','civic','wideLedger']]});
test('explicit wide combinations, no accidental activation of future features',()=>{
 assert.deepEqual(wide.recordFields(['wideLedger','civic','livelihood','dynasty'],'q'),{actionSchema:13,slot:'q',rulesetFeatures:{dynasty:1,livelihood:1,civic:1,wideLedger:1}});
 assert.deepEqual(wide.names(r(10)),['wideLedger']);assert.deepEqual(wide.names(r(13,{wideLedger:1})),['wideLedger']);
 assert.equal(wide.names(r(13,{civic:1,creative:1,wideLedger:1})),null);assert.equal(wide.names(r(13,{wideLedger:1,civic:1})),null);
 assert.throws(()=>wide.recordFields(['wideLedger','civic','dynasty'],'p'));
 const descriptor={version:1,marker:w=>w.regional??null,requires:['civic']};
 assert.throws(()=>createFeatureRegistry({extensions:{regional:descriptor},combinations:[['regional']]}));
 assert.throws(()=>createFeatureRegistry({extensions:{regional:{...descriptor,legacySchema:12}},combinations:[]}));
 assert.throws(()=>createFeatureRegistry({extensions:{regional:descriptor},combinations:[['regional','civic']]}));
 const reg=createFeatureRegistry({extensions:{regional:descriptor},combinations:[['civic','regional']]});assert.deepEqual(reg.names(r(13,{civic:1,regional:1})),['civic','regional']);
 assert.equal(reg.names(r(13,{civic:1,regional:2})),null);
 assert.throws(()=>createFeatureRegistry({extensions:{regional:{...descriptor,requires:['mystery']}},combinations:[]}));
});
test('monotonic feature activation, no map downgrades, exact adoption boundary, legacy pending only wide',()=>{
 const make=(a,i,day,features)=>r(a,features,{expectedRevision:i,receipt:{day,queued:{startDay:day}}});
 const j=[make(7,0,5),make(13,1,6,{wideLedger:1})],st={world:{day:6,wideLedger:{version:1,adoptedAt:6,adoptedRevision:1}},revision:2,journal:j};
 assert.ok(wide.checkSequence(st));assert.ok(wide.carryLegacyPending(j[0],st,{startDay:5},'p'));assert.equal(wide.carryLegacyPending(j[1],st,{startDay:6},'p'),false);assert.equal(wide.carryLegacyPending(j[0],st,{startDay:7},'p'),false);
 assert.equal(wide.checkSequence({...st,revision:3,journal:[...j,make(7,2,6)]}),false);assert.equal(wide.checkSequence({...st,revision:3,journal:[...j,make(10,2,6)]}),false);
 assert.equal(wide.checkSequence({...st,world:{...st.world,wideLedger:{...st.world.wideLedger,adoptedRevision:0}}}),false);
 assert.equal(wide.checkSequence({...st,world:{...st.world,wideLedger:{...st.world.wideLedger,adoptedAt:5}}}),false);
 assert.equal(wide.checkSequence({...st,world:{day:6}}),false);
 assert.equal(wide.checkSequence({...st,world:{...st.world,civic:{adoptedAt:6}}}),false);
});
