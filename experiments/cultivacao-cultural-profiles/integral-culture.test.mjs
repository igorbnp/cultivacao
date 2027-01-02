import test from 'node:test';import assert from 'node:assert/strict';
import {CULTURE_PROFILES,assignCultureProfile,culturePolicy,recruitmentWindow,inRetreat,emergencyRecruitment,cultureMentoringRule,mentorInvitationWindow,deriveCulturalEvidence,validateCulture} from './integral-culture.mjs';
function fixture(profile='classical-academy',genre='xianxia',foundedAt=100,day=3000){const s={seed:20270103,day,genreProfile:{id:genre},society:{institutions:{s:{id:'s',kind:'sect',status:'active',site:'site',foundedAt,members:['m','d'],leader:'m',admissionCapacity:{outer:4,inner:2}}},contacts:{m:{a:{seenAt:day-20,site:'site'}}},relations:{'m:a':15},npcEvidence:{m:{}}},locality:{sites:{site:{pressure:10},remote:{pressure:5}}},actors:{m:{id:'m',faction:'s',alive:true,site:'site'},d:{id:'d',faction:'s',alive:true,site:'site'},a:{id:'a',alive:true,site:'site'}},events:[]};if(profile)assert.ok(assignCultureProfile(s,'s',{genre,source:day===foundedAt?'creation':'migration',profile}));return s}
const e=s=>deriveCulturalEvidence(s,s.actors.m,s.actors.a);
const setProfile=(s,id)=>{delete s.society.institutions.s.cultureProfile;assert.ok(assignCultureProfile(s,'s',{genre:s.genreProfile.id,source:'migration',profile:id}));};
function event(s,{id='work',skill='study',days=40,day=s.day,site='site',mode='record-delivered',deliver=true,actor='a',kind='worked',mentor}={}){s.events.push({id,day,actor,site,kind,days,skill,public:true,...(mentor?{mentor}:{})});if(deliver)s.society.npcEvidence.m[id]={eventId:id,recipient:'m',actor,receivedAt:s.day,site:'site',mode};}
test('eleven profiles pure deterministic after explicit adoption, legacy absent and genre mutation do not reclassify history',()=>{
 const profiles=CULTURE_PROFILES.map(p=>{const s=fixture(p),old=JSON.stringify(s),one=culturePolicy(s,'s');assert.deepEqual(one,culturePolicy(s,'s'));assert.equal(JSON.stringify(s),old);assert.match(one.origin,/fictional/);assert.ok(one.teaching.curriculum.length>=3);return one});
 assert.equal(new Set(profiles.map(p=>p.id)).size,11);assert.ok(profiles.some(p=>p.traditions.length>1));
 const s=fixture(null),old=JSON.stringify(s);assert.equal(culturePolicy(s,'s'),null);s.genreProfile.id='xuanhuan';assert.equal(culturePolicy(s,'s'),null);assert.ok(validateCulture(s));
 assert.ok(assignCultureProfile(s,'s',{genre:'xuanhuan',source:'migration'}));const adopted=culturePolicy(s,'s');s.genreProfile.id='xianxia';assert.deepEqual(culturePolicy(s,'s'),adopted);assert.equal(assignCultureProfile(s,'s',{genre:'xianxia',source:'migration'}),null);
 s.society.institutions.s.cultureProfile='unknown';assert.equal(validateCulture(s),false);
 const fresh=fixture(null,'xianxia',200,200);assert.ok(assignCultureProfile(fresh,'s',{genre:'xianxia',source:'creation'}));assert.equal(culturePolicy(fresh,'s').source,'creation');
});
test('64 seeded institutions distribute long/closed cycles; independently created Xuan culture differs',()=>{
 const build=genre=>{const s=fixture(null,genre);s.society.institutions={};for(let i=0;i<64;i++){const id='sect-'+i;s.society.institutions[id]={id,kind:'sect',status:'active',site:'site',foundedAt:i,members:[]};assert.ok(assignCultureProfile(s,id,{genre,source:'migration'}));}return s};
 const s=build('xianxia'),h=build('xuanhuan'),views=Object.keys(s.society.institutions).map(id=>culturePolicy(s,id)),other=Object.keys(h.society.institutions).map(id=>culturePolicy(h,id));
 assert.ok(new Set(views.map(p=>p.id)).size>=7);assert.ok(views.filter(p=>['closed','sponsored'].includes(p.recruitment.mode)).length>=10);
 assert.ok(views.every(p=>p.recruitment.cycleDays===0||p.recruitment.cycleDays>=365*2));assert.ok(views.filter(p=>p.recruitment.cycleDays>365*3).length>5);assert.ok(other.some(p=>p.traditions.includes('original-xuanhuan')));
 assert.ok(other.filter((p,i)=>p.id!==views[i].id).length>30);
});
test('exclusive closing boundary and season alignment for founding day',()=>{
 for(const name of ['hidden-lineage','lay-circle']){const s=fixture(name);assert.deepEqual(recruitmentWindow(s,'s').nextOpen,null);assert.equal(recruitmentWindow(s,'s').open,false);}
 for(const name of ['classical-academy','monastic-order','mountain-retreat','three-path-hall']){
  const s=fixture(name,'xianxia',193,193),p=culturePolicy(s,'s'),opening=193+p.recruitment.phaseDay;
  s.day=opening-1;assert.equal(recruitmentWindow(s,'s')?.open??false,false);s.day=opening;const w=recruitmentWindow(s,'s');assert.equal(w.open,true);assert.equal(w.closes,opening+p.recruitment.windowDays);assert.equal(inRetreat(s,'s'),false);
  s.day=w.closes-1;assert.equal(recruitmentWindow(s,'s').open,true);assert.equal(recruitmentWindow(s,'s').closes,w.closes);s.day=w.closes;assert.equal(recruitmentWindow(s,'s').open,false);
 }
});
test('exceptional 60d requires named canonical loss within60d, severe pressure and actual persistent tier capacity',()=>{
 const s=fixture('ritual-community'),arg={tier:'outer',lossEventId:'death-d'};assert.equal(emergencyRecruitment(s,'s',arg).eligible,false);
 s.locality.sites.site.pressure=90;s.actors.d.alive=false;s.actors.d.diedAt=s.day-5;assert.equal(emergencyRecruitment(s,'s',arg).eligible,false);
 s.events.push({id:'death-d',kind:'actor-death',day:s.day-5,actor:'d'});const r=emergencyRecruitment(s,'s',arg);assert.equal(r.eligible,true);assert.equal(r.vacancies,3);assert.equal(r.requiresAnnouncement,true);assert.deepEqual(r.cause,{kind:'documented-institution-crisis',confirmed:true,evidenceId:'death-d',namedLossId:'d',day:s.day-5,pressure:90});
 s.society.institutions.s.admissionCapacity.outer=1;assert.equal(emergencyRecruitment(s,'s',arg).eligible,false);s.society.institutions.s.admissionCapacity.outer=4;s.events[0].day=s.day-61;s.actors.d.diedAt=s.day-61;assert.equal(emergencyRecruitment(s,'s',arg).eligible,false);
 setProfile(s,'hidden-lineage');assert.equal(emergencyRecruitment(s,'s',arg).eligible,false);
});
test('same offer diverges by institution; curriculum evidence and retreat are real constraints',()=>{
 const s=fixture('hidden-lineage'),n=s.actors.m,a=s.actors.a;s.society.relations['m:a']=0;
 assert.equal(cultureMentoringRule(s,n,a,{transmission:'foundations'},e(s)).allowed,false);setProfile(s,'classical-academy');assert.equal(cultureMentoringRule(s,n,a,{transmission:'foundations'},e(s)).allowed,true);
 s.society.relations['m:a']=15;event(s,{skill:'craft',id:'craft'});assert.equal(cultureMentoringRule(s,n,a,{transmission:'method'},e(s)).allowed,false);event(s,{skill:'study',id:'study'});assert.equal(cultureMentoringRule(s,n,a,{transmission:'method'},e(s)).allowed,true);
 setProfile(s,'monastic-order');s.day=365*8+150;assert.equal(inRetreat(s,'s'),true);assert.equal(cultureMentoringRule(s,n,a,{transmission:'foundations'},e(s)).allowed,false);a.faction='s';s.society.institutions.s.members.push('a');assert.equal(cultureMentoringRule(s,n,a,{transmission:'foundations'},e(s)).allowed,true);
});
test('event-driven invitations require witnessed or delivered facts, not public availability alone; cooldown and dedup',()=>{
 const s=fixture('hidden-lineage'),n=s.actors.m,a=s.actors.a;
 assert.equal(mentorInvitationWindow(s,n,a,e(s)).eligible,false);
 event(s,{id:'public-only',skill:'cultivation',deliver:false});assert.equal(e(s).workDays,0);assert.equal(mentorInvitationWindow(s,n,a,e(s)).eligible,false);
 event(s,{id:'remote-record',site:'remote',skill:'cultivation',mode:'witnessed'});assert.equal(e(s).workDays,0);
 event(s,{id:'delivered',site:'remote',skill:'cultivation',mode:'record-delivered'});assert.equal(e(s).workDays,40);assert.equal(mentorInvitationWindow(s,n,a,e(s)).eligible,true);
 event(s,{id:'duplicate-day',skill:'cultivation',mode:'record-delivered'});assert.equal(e(s).workDays,40);assert.equal(e(s).skillDays.cultivation,40);
 assert.equal(mentorInvitationWindow(s,n,a,e(s),[{issuedAt:s.day-60,status:'expired'}]).eligible,false);
 s.day+=500;assert.equal(mentorInvitationWindow(s,n,a,e(s)).eligible,false);event(s,{id:'new',skill:'cultivation',deliver:false,mentor:'m'});assert.equal(mentorInvitationWindow(s,n,a,e(s),[{issuedAt:s.day-500,status:'expired'}]).eligible,true);
});
test('reviewer RED fixed: remote mentor, spoofed actor object, malformed trust and invented evidence all fail',()=>{
 const s=fixture('classical-academy'),a=s.actors.a,n=s.actors.m;event(s,{skill:'study'});const canonical=e(s);
 assert.ok(mentorInvitationWindow(s,n,a,canonical).eligible);
 n.site='remote';assert.equal(mentorInvitationWindow(s,{...n,site:'site'},a,canonical).eligible,false);assert.equal(cultureMentoringRule(s,n,a,{transmission:'foundations'},canonical).allowed,false);n.site='site';
 for(const trust of [undefined,NaN,Infinity,'15',101]){assert.equal(cultureMentoringRule(s,n,a,{transmission:'foundations'},{...canonical,trust}).allowed,false);assert.equal(mentorInvitationWindow(s,n,a,{...canonical,trust}).eligible,false);}
 assert.equal(cultureMentoringRule(s,n,a,{transmission:'method'},{...canonical,workDays:999,skillDays:{study:999}}).allowed,false);
 s.society.relations['m:a']=NaN;assert.equal(e(s),null);assert.equal(cultureMentoringRule(s,n,a,{transmission:'foundations'},canonical).allowed,false);
});
test('migration calendar starts at adoption and never manufactures an old cohort',()=>{
 const s=fixture('classical-academy','xianxia',53,7654),p=culturePolicy(s,'s');assert.equal(p.calendarEpoch,7654);assert.ok(recruitmentWindow(s,'s').nextOpen>=7654);
 const epoch=p.calendarEpoch,opening=epoch+p.recruitment.phaseDay;s.day=opening;assert.equal(recruitmentWindow(s,'s').open,true);assert.equal(recruitmentWindow(s,'s').nextOpen,opening);
 s.day=epoch-1;assert.equal(culturePolicy(s,'s'),null);
});
