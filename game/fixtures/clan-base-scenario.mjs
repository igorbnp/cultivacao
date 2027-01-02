import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createWorld,totals,populationTotal,validateWorld} from '../engine/integral-world.mjs';
import {initSociety,validateSociety} from '../engine/integral-society.mjs';
import {ensureActorSite,hubSiteId,validateLocality} from '../engine/integral-locality.mjs';
import {createCampaign} from '../engine/integral-engine.mjs';
export const params={seed:20270121,genre:'xianxia',prologueYears:0,ruleset:'dynasty-livelihood-v1'};
const clone=structuredClone;
export function scenarioWorld({genre=params.genre}={}){
 const s=createWorld({seed:params.seed,genre,names:genre==='xuanhuan'?{p:'Arquim Narel',q:'Sira Vey'}:{p:'Lin Zhen',q:'Shen Wei'}});initSociety(s);const originalPopulation=populationTotal(s),initial=totals(s);
 const fund=(site,target,amounts)=>{for(const [k,n]of Object.entries(amounts)){assert.ok(site.stock[k]>=n);site.stock[k]-=n;target[k]+=n;}};
 const relocate=(a,region,age,rank)=>{const old=s.locality.sites[a.traits.homeSite],c=a.traits.cohort;assert.ok(old.cohorts[c]>0);old.cohorts[c]--;old.population--;a.region=region;const site=ensureActorSite(s,a,hubSiteId(region)),cohort=age>=65?'elder':age>=16?'adult':'child';site.cohorts[cohort]++;site.population++;a.bornAt=-age*365;a.rank=rank;a.traits.home=region;a.traits.homeSite=site.id;a.traits.cohort=cohort;return site;};
 const specs=[{slot:'p',region:'w0-p7-r15',name:'Clã da Montanha de Jade',names:['Lin Yun','Lin Mei','Lin Xue','Lin Jian','Lin Hai','Lin Fei','Han Ru','Xu Ning','Bao Lan','Mo Zhi'],combat:6},{slot:'q',region:'w1-p0-r0',name:'Clã da Maré Celestial',names:['Shen Yue','Shen Hao','Shen Qing','Shen Yi','Shen Lu','Shen Wen','Jiang Xin','Wu Yu','Bai Li','Yan Qiu'],combat:7}];
 if(genre==='xuanhuan'){
  specs[0].name='Casa das Forjas Prismáticas';specs[0].names=['Narel Amon','Narel Lyra','Narel Daran','Narel Mina','Narel Sol','Narel Thal','Kiva Ru','Iren Voss','Tavi Lorn','Mira Zi'];
  specs[1].name='Liga das Marés de Ópala';specs[1].names=['Vey Iris','Vey Oran','Vey Sera','Vey Nym','Vey Dax','Vey Runa','Jorin Kae','Wira Voss','Bai Tev','Yara Lorn'];
 }
 for(const z of specs){const a=s.actors[z.slot],polity=s.regions[z.region].polity,t=s.society.institutions['sect-'+polity],site=relocate(a,z.region,250,6);a.traits.profession='mentor';a.traits.origin='powerful-clan-scenario';a.skills={cultivation:6,combat:z.combat,craft:6,medicine:4,negotiation:6,study:6,hauling:4,masonry:4,farming:4};a.goals=genre==='xuanhuan'?['Preservar os membros da casa','Manter redes de forjas e alianças consentidas','Investigar as passagens entre mundos e ressonância material','Resolver a antiga rivalidade']:['Preservar os membros do clã','Criar uma linhagem duradoura','Investigar a passagem celeste','Resolver a antiga rivalidade'];a.faction=t.id;
  // Starting premise established clan: no earned rank or title claim, no foreign contact, no open gates.
  for(const p of [s.actors[z.slot+'-father'],s.actors[z.slot+'-mother']]){relocate(p,z.region,280,5);p.traits.profession='elder';p.faction=t.id;fund(site,p.inventory,{food:100,water:100,coin:100,materials:20,essence:20});}
  const former=s.actors[t.leader],oldDisc=s.actors[t.members[1]];relocate(former,z.region,180,5);relocate(oldDisc,z.region,70,3);former.skills.cultivation=6;former.skills.combat=5;oldDisc.skills.cultivation=4;oldDisc.skills.combat=4;fund(site,former.inventory,{food:100,water:100,coin:80,materials:20,essence:20});fund(site,oldDisc.inventory,{food:100,water:100,coin:80,materials:20,essence:20});
  t.name=z.name;t.region=z.region;t.site=site.id;t.leader=a.id;t.members=[a.id,former.id,oldDisc.id,z.slot+'-father',z.slot+'-mother'];t.siteInfluence={[site.id]:30};t.influence={[z.region]:30};
  fund(site,a.inventory,{food:2000,water:2000,coin:1500,materials:300,essence:300});fund(site,t.treasury,{food:12000,water:12000,coin:8000,materials:2000,essence:1000});
  // Individual NPCs identified from existing local adult cohorts, not population generated from nothing.
  for(const [i,name] of z.names.entries()){const id=`${z.slot}-clan-${i+1}`,role=['artisan','medicine','teacher','gatherer','farmer','trader','artisan','farmer','teacher','gatherer'][i],age=20+i*4,b=clone(oldDisc);Object.assign(b,{id,name,region:z.region,site:site.id,bornAt:-365*age,rank:i<3?2:1,xp:0,inventory:{food:0,water:0,coin:0,materials:0,essence:0},skills:{cultivation:2,craft:i===0||i===6?5:2,medicine:i===1?5:2,negotiation:i===5?5:2,combat:2,hauling:2,masonry:2,farming:2,study:2},traits:{profession:role,home:z.region,homeSite:site.id,family:[],foodMissed:0,waterMissed:0,autoProvision:true,familySupport:true,shareRations:true,identifiedFromCohort:true,countedPopulation:true,cohort:'adult'},knowledge:[],goals:[['Aperfeiçoar a cerâmica','Cuidar dos doentes','Ensinar','Explorar','Cultivar','Comerciar','Inventar ferramentas','Proteger a colheita','Pesquisar textos','Buscar recursos'][i],'Manter a comunidade'],faction:t.id,travel:null});delete b.mentor;s.actors[id]=b;t.members.push(id);fund(site,b.inventory,{food:100,water:100,coin:80,materials:12,essence:8});}
  for(const k of t.members){if(k===a.id)continue;const b=s.actors[k];s.society.contacts[a.id]??={};s.society.contacts[b.id]??={};s.society.contacts[a.id][b.id]={name:b.name,region:b.region,site:b.site,seenAt:0};s.society.contacts[b.id][a.id]={name:a.name,region:a.region,site:a.site,seenAt:0};s.society.relations[`${a.id}:${b.id}`]=10;s.society.relations[`${b.id}:${a.id}`]=10;}
 }
 // Historic feud is an explicit scenario premise, not a live remote contact.
 s.society.relations['p:q']=s.society.relations['q:p']=-25;s.relations['p:q']=s.relations['q:p']=-25;s.society.metrics.named=Object.keys(s.actors).length;
 assert.equal(populationTotal(s),originalPopulation);assert.deepEqual(totals(s),initial);assert.ok(validateWorld(s));assert.ok(validateLocality(s));assert.ok(validateSociety(s));return s;
}
export function makeScenario(){return createCampaign({...params,world:scenarioWorld()});}
export function ledger(before,after){const a=totals(before),b=totals(after),resources={};for(const k of Object.keys(a))resources[k]=b[k]-a[k]===after.metrics.created[k]-before.metrics.created[k]-(after.metrics.consumed[k]-before.metrics.consumed[k])-(after.metrics.lost[k]-before.metrics.lost[k]);return {resources,population:populationTotal(after)-populationTotal(before)===after.metrics.births-before.metrics.births-after.metrics.deaths+before.metrics.deaths};}
export const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
