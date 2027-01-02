import {NPC_CRISIS_COLLECTOR_DESCRIPTOR,npcCrisisCollectorEnabled,initNPCCrisisCollector,validateNPCCrisisCollector,NPC_CRISIS_EMPLOYMENT_DESCRIPTOR,npcCrisisEmploymentEnabled,initNPCCrisisEmployment,validateNPCCrisisEmployment} from './integral-npc-crisis-collector.mjs';
import {CLAN_CRISIS_EXCHANGE_DESCRIPTOR,clanCrisisExchangeEnabled,initClanCrisisExchange,validateClanCrisisExchange} from './integral-clan-crisis-exchange.mjs';
import {NPC_LIVELIHOOD_RESILIENCE_DESCRIPTOR,npcLivelihoodResilienceEnabled,initNPCLivelihoodResilience,validateNPCLivelihoodResilience} from './integral-npc-livelihood-resilience.mjs';
import {REGIONAL_MERIT_DESCRIPTOR,regionalMeritEnabled,initRegionalMerit,validateRegionalMerit,validateRegionalMeritJournal} from './integral-public-independence.mjs';
import {cloneTransactionBody,sealImportedNPCTasks,exactSnapshotHash,canonicalJSONEquals} from './integral-snapshot-memory.mjs';
import {geoPactBlocksRivalry} from './integral-geopolitical-audience.mjs';
import {GEO_KINDS,validGeoAction,initGeopolitics,geopoliticsEnabled,GEOPOLITICS_DESCRIPTOR,prepareGeo,completeGeo,beginGeoCrossing,recordRivalryConsequences,tickGeopolitics,geoDecisionPeople,projectGeopolitics,knownGeoIncident,validateGeopolitics,validateGeopoliticsJournal,validateGeoReportSnapshot} from './integral-geopolitics.mjs';
import {GEO_REPORT_KINDS,validGeoReportAction,prepareGeoReport,completeGeoReport,tickGeoReports,projectGeoReports,validateGeoReports,validateGeoReportJournal} from './integral-geopolitical-reports.mjs';
import {NPC_RECOVERY_DESCRIPTOR,npcRecoveryEnabled,initNPCRecovery,validateNPCRecovery} from "./integral-npc-recovery.mjs";
import {SERIES_DESCRIPTOR,isSeriesAction,validSeriesAction,initSeries,seriesBlocks,seriesPairOpen,prepareSeries,settleSeriesDay,tickSeriesDay,completeSeries,projectSeries,validateSeries} from './integral-rivalry-series.mjs';
import {MISSION_KINDS,MISSION_DESCRIPTOR,validMissionAction,initClanMission,prepareClanMission,completeClanMission,recordMissionOutcome,projectClanMission,validateClanMission,validateClanMissionJournal} from './integral-clan-mission.mjs';
import {CLAN_SUCCESSION_KINDS,CLAN_SUCCESSION_DESCRIPTOR,isClanSuccessionAction,validClanSuccessionAction,initClanSuccession,prepareClanSuccession,completeClanSuccession,clanSuccessionPeople,noticeClanDeathAfterAction,projectClanSuccession,validateClanSuccession} from './integral-clan-succession.mjs';
import {validateClanRegionalJournal} from './integral-clan-provenance.mjs';
import {REGIONAL_KINDS,validRegionalAction,prepareRegional,completeRegional,projectRegional,validateRegional,tickRegional,initRegional,regionalDecisionPeople} from './integral-regional.mjs';
import {CLAN_KINDS,validClanAction,prepareClan,completeClan,projectClans,validateClans,tickClans,initClans,clanDecisionPeople} from './integral-clans.mjs';
import {taskParticipants,reservedParticipants,overlappingParticipants,scheduledAdmissionIndex,overlapsSchedule} from './integral-occupations.mjs';
import {culturePracticeEnabled,initCulturePractice,validateCulturePractice,validCulturalDutyAction} from './integral-cultural-practice.mjs';
import {CREATIVE_KINDS,creativeState,initCreative,projectCreative,validateCreativeJournal} from './integral-creative.mjs';
import {CAST_DESCRIPTOR,isCastAction,validCastAction,initCast,prepareCast,applyCast,validateCast,castSummary} from './integral-cast.mjs';
import {wideLedgerEnabled,adoptWideLedger,resourceLedgerDelta,populationLedgerDelta} from './integral-wide-ledger.mjs';
import {createFeatureRegistry,WIDE_LEDGER_DESCRIPTOR,NPC_AMBITIONS_DESCRIPTOR} from './integral-feature-registry.mjs';
import {canonicalJournalIndex} from './integral-journal-provenance.mjs';
import {npcAmbitionsEnabled,initNPCambitions,npcAmbitionBusy} from './integral-npc-ambition-state.mjs';
import {SLOT_IDS,allSlotIds,activeSlotIds,actorForSlot,slotForActor,initControlSlots,validLineageAction,isLineageAction,eligibleSuccessor,adoptSuccessor,eligibleRetirement,retireLineage,projectDynasty,validateControlSlots} from './integral-controller-slots.mjs';
import {createHash} from 'node:crypto';
import {createWorld,advanceWorld,projectWorld,totals,validateWorld,populationTotal,emit} from './integral-world.mjs';
import {initLocality,siteFor,localRoute,projectLocality,validateLocality,reconcileLocality,waterAccess} from './integral-locality.mjs';
import {PROGRESSION_KINDS,validProgressionAction,initProgression,prepareProgression,completeProgression,dayProgression,tickProgression,projectProgression,validateProgression} from './integral-progression.mjs';
import {ENTERPRISE_KINDS,validEnterpriseAction,initEnterprise,prepareEnterprise,completeEnterprise,dayEnterprise,preflightDayEnterprise,tickEnterprise,projectEnterprise,validateEnterprise} from './integral-enterprise.mjs';
import {TECHNIQUE_KINDS,validTechniqueAction,initTechnique,prepareTechnique,completeTechnique,tickTechnique,projectTechnique,validateTechnique} from './integral-technique.mjs';
import {GATHER_KINDS,validGatherAction,initGathering,prepareGather,completeGather,projectGather,validateGather} from './integral-gathering.mjs';
import {GENRE_KINDS,validGenreAction,initGenre,prepareGenre,completeGenre,projectGenre,validateGenre} from './integral-genre.mjs';
import {initSociety,tickSociety,prepareSociety,completeSociety,projectSociety,validateSociety,SOCIETY_KINDS,validSocietyAction,interruptFor,daySociety,householdTransfers,preflightDaySociety,finishSocietyBlocked} from './integral-society.mjs';
import {LIVELIHOOD_KINDS,livelihoodEnabled,initLivelihoodPolicy,finishLivelihood,recoveryPaidToday} from './integral-livelihood.mjs';
import {ADMISSION_KINDS,validAdmissionAction,initAdmissions,admissionsView,prepareAdmission,completeAdmission,dayAdmission,afterAdmissionDay,tickAdmissions,decideAdmissionGrants,projectAdmissions,validateAdmissions} from './integral-admissions.mjs';
import {SOCIAL_CONTINUITY_KINDS,validSocialContinuityAction,initializeSocialContinuity,prepareSocialContinuity,completeSocialContinuity,projectSocialContinuity,validateSocialContinuity,tickSocialContinuity} from './integral-social-continuity.mjs';
import {LOGISTICS_KINDS,validLogisticsAction,initLogistics,prepareLogistics,completeLogistics,prepareLogisticsTravel,beginLogisticsTravel,tickLogistics,interruptLogistics,projectLogistics,projectLogisticsWorld,validateLogistics} from './integral-logistics.mjs';
import {GOVERNANCE_KINDS,validGovernanceAction,prepareGovernance,completeGovernance,projectGovernance,validateGovernance,tickGovernance} from './integral-governance.mjs';
import {CIVIC_KINDS,validCivicAction,prepareCivic,completeCivic,projectCivic,validateCivic,tickCivic,initCivicPolicy,CIVIC_MERIT_DESCRIPTOR,civicMeritEnabled,initCivicMerit,validateCivicMerit,validateCivicMeritJournal,CIVIC_MERIT_KINDS} from "./integral-civic.mjs";
import {MYSTERY_KINDS,validMysteryAction,initMystery,mysteryEnabled,MYSTERY_DESCRIPTOR,prepareMystery,completeMystery,projectMystery,validateMystery,validateMysteryJournal} from './integral-mystery.mjs';
const extendedKinds=[...MISSION_KINDS,...CLAN_SUCCESSION_KINDS,...GEO_KINDS,...GEO_REPORT_KINDS,...CLAN_KINDS,...REGIONAL_KINDS,...MYSTERY_KINDS,...CIVIC_KINDS,...ADMISSION_KINDS,...SOCIAL_CONTINUITY_KINDS,...LOGISTICS_KINDS,...GOVERNANCE_KINDS];
const integratedState=s=>!!s.admissions;
function initIntegrated(s){initAdmissions(s);initializeSocialContinuity(s);initLogistics(s);return s;}
function tickIntegrated(s){if(!integratedState(s))return;tickAdmissions(s);tickLogistics(s);tickGovernance(s);tickCivic(s);tickRegional(s);tickClans(s);if(s.geopolitics){tickGeoReports(s);tickGeopolitics(s,emit);}}
function prepExtended(s,aid,x){if(!integratedState(s))return {ok:false,reason:'Ação disponível somente na campanha integrada.'};return MISSION_KINDS.includes(x.kind)?prepareClanMission(s,aid,x):isClanSuccessionAction(x)?prepareClanSuccession(s,aid,x):GEO_REPORT_KINDS.includes(x.kind)?prepareGeoReport(s,aid,x,knownGeoIncident):GEO_KINDS.includes(x.kind)?prepareGeo(s,aid,x):CLAN_KINDS.includes(x.kind)?prepareClan(s,aid,x):REGIONAL_KINDS.includes(x.kind)?prepareRegional(s,aid,x):MYSTERY_KINDS.includes(x.kind)?prepareMystery(s,aid,x):CIVIC_KINDS.includes(x.kind)?prepareCivic(s,aid,x):ADMISSION_KINDS.includes(x.kind)?prepareAdmission(s,aid,x):SOCIAL_CONTINUITY_KINDS.includes(x.kind)?prepareSocialContinuity(s,aid,x):LOGISTICS_KINDS.includes(x.kind)?prepareLogistics(s,aid,x):prepareGovernance(s,aid,x);}
function completeExtended(s,t,ctx){const x=t.action;return MISSION_KINDS.includes(x.kind)?completeClanMission(s,t.actor,x,ctx):isClanSuccessionAction(x)?completeClanSuccession(s,t.actor,x,ctx):GEO_REPORT_KINDS.includes(x.kind)?completeGeoReport(s,t.actor,x,ctx):GEO_KINDS.includes(x.kind)?completeGeo(s,t.actor,x,ctx,emit):CLAN_KINDS.includes(x.kind)?completeClan(s,t.actor,x,ctx):REGIONAL_KINDS.includes(x.kind)?completeRegional(s,t.actor,x,ctx):MYSTERY_KINDS.includes(x.kind)?completeMystery(s,t):CIVIC_KINDS.includes(x.kind)?completeCivic(s,t.actor,x,ctx):ADMISSION_KINDS.includes(x.kind)?completeAdmission(s,t.actor,x,t):SOCIAL_CONTINUITY_KINDS.includes(x.kind)?completeSocialContinuity(s,t.actor,x,ctx):LOGISTICS_KINDS.includes(x.kind)?completeLogistics(s,t.actor,x,ctx):completeGovernance(s,t.actor,x,ctx);}
const IDs=SLOT_IDS,isMetaAction=x=>isLineageAction(x)||isCastAction(x), clone=x=>structuredClone(x), hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex'), digest=s=>{const {journal,initialHash,stateHash,...body}=s;return exactSnapshotHash(body)}, eq=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
const integer=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const str=x=>typeof x==='string'&&x.length>=1&&x.length<=128;
const fail=reason=>({ok:false,reason}), ok=result=>({ok:true,result});
function keys(x,k){return rec(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y))}
export function validAction(x){
 if(!rec(x))return false;
 if(isSeriesAction(x))return validSeriesAction(x);
 if(isCastAction(x))return validCastAction(x);
 if(isLineageAction(x))return validLineageAction(x);
 if(x.kind==='routine')return keys(x,['kind','step','repeat','stop'])&&['work','apprentice','rest','live','cultivate','study','practice-method','produce-workshop'].includes(x.step?.kind)&&validAction(x.step)&&integer(x.repeat,1,24)&&(keys(x.stop,['hpBelow','foodBelow','waterBelow','coinBelow'])||keys(x.stop,['hpBelow','energyBelow','foodBelow','waterBelow','coinBelow']))&&Object.values(x.stop).every(v=>integer(v,0));
 if(x.kind==='live'||x.kind==='rest')return keys(x,['kind','days'])&&integer(x.days,1,x.kind==='live'?36500:90);
 if(x.kind==='travel')return keys(x,['kind','to'])&&str(x.to);
 if(x.kind==='draw-water')return keys(x,['kind','amount'])&&integer(x.amount,1,8);
 if(x.kind==='provision')return keys(x,['kind','enabled'])&&typeof x.enabled==='boolean';
 return extendedKinds.includes(x.kind)&&(validMissionAction(x)||validClanSuccessionAction(x)||validGeoAction(x)||validGeoReportAction(x)||validClanAction(x)||validRegionalAction(x)||validMysteryAction(x)||validCivicAction(x)||validAdmissionAction(x)||validSocialContinuityAction(x)||validLogisticsAction(x)||validGovernanceAction(x))||SOCIETY_KINDS.includes(x.kind)&&validSocietyAction(x)||PROGRESSION_KINDS.includes(x.kind)&&validProgressionAction(x)||ENTERPRISE_KINDS.includes(x.kind)&&validEnterpriseAction(x)||TECHNIQUE_KINDS.includes(x.kind)&&validTechniqueAction(x)||GATHER_KINDS.includes(x.kind)&&validGatherAction(x)||GENRE_KINDS.includes(x.kind)&&validGenreAction(x);
}
// V4 has different physical custody; prior world schemas are deliberately rejected.
const v6Kinds=[...TECHNIQUE_KINDS,...GATHER_KINDS,...GENRE_KINDS];
// Separate immutable historical feature grammars. 8=dynasty-only, 9=livelihood-only,
// 13=combined dynasty+livelihood; 10/11/12 are reserved by other independent work.
const precedingCombinations=[['wideLedger'],['dynasty','wideLedger'],['livelihood','wideLedger'],['civic','wideLedger'],['dynasty','livelihood','wideLedger'],['dynasty','livelihood','civic','wideLedger'],['creative'],['dynasty','creative'],['livelihood','creative'],['civic','creative'],['dynasty','livelihood','creative'],['dynasty','livelihood','civic','creative'],['wideLedger','creative'],['dynasty','wideLedger','creative'],['livelihood','wideLedger','creative'],['civic','wideLedger','creative'],['dynasty','livelihood','wideLedger','creative'],['dynasty','livelihood','civic','wideLedger','creative'],['dynasty','livelihood','culturePractice'],['dynasty','livelihood','civic','culturePractice'],['dynasty','livelihood','wideLedger','culturePractice'],['dynasty','livelihood','civic','wideLedger','culturePractice'],['dynasty','livelihood','creative','culturePractice'],['dynasty','livelihood','civic','creative','culturePractice'],['dynasty','livelihood','wideLedger','creative','culturePractice'],['dynasty','livelihood','civic','wideLedger','creative','culturePractice']];
const mysteryCombinations=[[],['dynasty'],['livelihood'],['civic'],['dynasty','livelihood'],['dynasty','livelihood','civic'],...precedingCombinations].map(x=>[...x,'mystery']);
const npcCombinations=[['dynasty','livelihood'],['dynasty','livelihood','civic'],...precedingCombinations,...mysteryCombinations].filter(v=>v.includes('dynasty')&&v.includes('livelihood')).map(v=>[...v.filter(k=>k!=='mystery'),'npcAmbitions',...v.filter(k=>k==='mystery')]);
const regionalCombinations=[['civic'],['dynasty','livelihood','civic'],...precedingCombinations,...mysteryCombinations,...npcCombinations].filter(x=>x.includes('civic')).map(x=>[...x.filter(k=>!['npcAmbitions','mystery'].includes(k)),'regional',...x.filter(k=>['npcAmbitions','mystery'].includes(k))]);
const clanCombinations=regionalCombinations.map(x=>[...x,'clans']);
const geopoliticalCombinations=clanCombinations.flatMap(x=>x.includes('dynasty')?[[...x,'geopolitics'],[...x,'cast','geopolitics']]:[[...x,'geopolitics']]);
const regionalDescriptor={version:1,requires:['civic'],marker:w=>w.regional?{adoptedAt:w.regional.adoptedAt}:null},clansDescriptor={version:1,requires:['civic','regional'],marker:w=>w.clans?{adoptedAt:w.clans.adoptedAt}:null};
const featureRegistry=createFeatureRegistry({extensions:{npcCrisisEmployment:NPC_CRISIS_EMPLOYMENT_DESCRIPTOR,npcCrisisCollector:NPC_CRISIS_COLLECTOR_DESCRIPTOR,clanCrisisExchange:CLAN_CRISIS_EXCHANGE_DESCRIPTOR,npcLivelihoodResilience:NPC_LIVELIHOOD_RESILIENCE_DESCRIPTOR,npcRecovery:NPC_RECOVERY_DESCRIPTOR,rivalrySeries:SERIES_DESCRIPTOR,clanMission:MISSION_DESCRIPTOR,clanSuccession:CLAN_SUCCESSION_DESCRIPTOR,cast:CAST_DESCRIPTOR,wideLedger:WIDE_LEDGER_DESCRIPTOR,creative:{version:1,legacySchema:12,legacyMap:false,topLevel:false,marker:w=>w.enterprise?.creative??null},culturePractice:{version:1,topLevel:false,requires:['dynasty','livelihood'],marker:w=>w.society?.culturePractice??null},mystery:MYSTERY_DESCRIPTOR,npcAmbitions:NPC_AMBITIONS_DESCRIPTOR,regional:regionalDescriptor,clans:clansDescriptor,geopolitics:GEOPOLITICS_DESCRIPTOR,civicMerit:CIVIC_MERIT_DESCRIPTOR,regionalMerit:REGIONAL_MERIT_DESCRIPTOR},legacyCombinations:[['culturePractice','dynasty','livelihood']],combinations:[...precedingCombinations,...mysteryCombinations,...npcCombinations,...regionalCombinations,...clanCombinations].flatMap(xs=>xs.includes('dynasty')?[xs,[...xs,'cast']]:[xs]).concat([['dynasty','cast'],['dynasty','livelihood','cast'],['dynasty','livelihood','civic','cast']],geopoliticalCombinations).flatMap(xs=>xs.includes('dynasty')&&xs.includes('clans')?[xs,[...xs,'clanSuccession']]:[xs]).flatMap(xs=>xs.includes('clans')?[xs,[...xs,'clanMission']]:[xs]).flatMap(xs=>xs.includes('geopolitics')?[xs,[...xs,'civicMerit']]:[xs]).flatMap(xs=>xs.includes('civicMerit')?[xs,[...xs,'regionalMerit']]:[xs]).flatMap(xs=>xs.includes('dynasty')?[xs,[...xs,'rivalrySeries']]:[xs]).concat([['dynasty','rivalrySeries'],['dynasty','livelihood','rivalrySeries'],['dynasty','livelihood','civic','rivalrySeries']]).flatMap(xs=>xs.includes('npcAmbitions')?[xs,[...xs,'npcRecovery']]:[xs]).flatMap(xs=>xs.includes('npcRecovery')?[xs,[...xs,'npcLivelihoodResilience']]:[xs]).flatMap(xs=>xs.includes('clans')&&xs.includes('npcLivelihoodResilience')?[xs,[...xs,'clanCrisisExchange']]:[xs]).flatMap(xs=>xs.includes('clanCrisisExchange')?[xs,[...xs,'npcCrisisCollector']]:[xs]).flatMap(xs=>xs.includes('npcCrisisCollector')?[xs,[...xs,'npcCrisisEmployment']]:[xs])});
const recordHasSeries=r=>featureRegistry.has(r,'rivalrySeries');
const recordHasClanSuccession=r=>featureRegistry.has(r,'clanSuccession');
const recordHasMystery=r=>featureRegistry.has(r,'mystery');
const recordHasCast=r=>featureRegistry.has(r,'cast');
const recordHasDynasty=r=>featureRegistry.has(r,'dynasty');
const recordHasLivelihood=r=>featureRegistry.has(r,'livelihood');
const recordHasCivicMap=r=>r?.actionSchema===13&&featureRegistry.has(r,'civic');
const recordHasCivic=r=>featureRegistry.has(r,'civic');
const recordHasCreative=r=>featureRegistry.has(r,'creative');
const recordHasCulturePractice=r=>featureRegistry.has(r,'culturePractice');
function validRecordedAction(r){if(isSeriesAction(r.action)&&!recordHasSeries(r))return false;if((MISSION_KINDS.includes(r.action?.kind)||MISSION_KINDS.includes(r.action?.step?.kind))&&!featureRegistry.has(r,'clanMission'))return false;if(isClanSuccessionAction(r.action)&&!recordHasClanSuccession(r))return false;if(isCastAction(r.action)&&!recordHasCast(r))return false;const k=r.action?.kind,step=r.action?.step?.kind,geoAction=GEO_KINDS.includes(k)||GEO_REPORT_KINDS.includes(k)||GEO_KINDS.includes(step)||GEO_REPORT_KINDS.includes(step),clanAction=CLAN_KINDS.includes(k)||CLAN_KINDS.includes(step),regionalAction=REGIONAL_KINDS.includes(k)||REGIONAL_KINDS.includes(step),civicAction=CIVIC_KINDS.includes(k)||CIVIC_KINDS.includes(step),livelihoodAction=LIVELIHOOD_KINDS.includes(k)||LIVELIHOOD_KINDS.includes(step),creativeAction=CREATIVE_KINDS.includes(k)||CREATIVE_KINDS.includes(step),mysteryAction=MYSTERY_KINDS.includes(k)||MYSTERY_KINDS.includes(step);if((CIVIC_MERIT_KINDS.includes(k)||CIVIC_MERIT_KINDS.includes(step))&&!featureRegistry.has(r,'civicMerit'))return false;if(geoAction&&!featureRegistry.has(r,'geopolitics'))return false;if(clanAction&&!featureRegistry.has(r,'clans')||regionalAction&&!featureRegistry.has(r,'regional'))return false;if(mysteryAction&&!recordHasMystery(r))return false;if(creativeAction&&!recordHasCreative(r))return false;if(r.actionSchema===13)return featureRegistry.validateRecord(r,{isLineageAction,actionAllowed:()=>!civicAction||recordHasCivicMap(r)})&&(!livelihoodAction||recordHasLivelihood(r))&&validAction(r.action);if(r.actionSchema===12)return featureRegistry.validateRecord(r,{isLineageAction})&&!civicAction&&!livelihoodAction&&validAction(r.action);if(r.actionSchema===10)return featureRegistry.validateRecord(r,{isLineageAction})&&!civicAction&&!livelihoodAction&&validAction(r.action);if(r.actionSchema===11)return r.rulesetFeatures===undefined&&r.slot===undefined&&!isLineageAction(r.action)&&!livelihoodAction&&validAction(r.action);if(civicAction)return false;if(r.actionSchema===9)return keys(r.rulesetFeatures,['livelihood'])&&r.rulesetFeatures.livelihood===1&&r.slot===undefined&&!isLineageAction(r.action)&&validAction(r.action);if(r.rulesetFeatures!==undefined||livelihoodAction)return false;return (r.actionSchema===8||!isLineageAction(r.action)&&(r.actionSchema===7||(!extendedKinds.includes(k)&&!extendedKinds.includes(step)&&(r.actionSchema===6||r.actionSchema===5&&!v6Kinds.includes(k)&&!v6Kinds.includes(step)||r.actionSchema===4&&!v6Kinds.includes(k)&&!v6Kinds.includes(step)&&!ENTERPRISE_KINDS.includes(k)&&!ENTERPRISE_KINDS.includes(step)))))&&validAction(r.action)}
function routeAt(s,a,to){return localRoute(s,a.id,to)}
function below(a,x){const z=x.stop;return a.hp<z.hpBelow?'HP threshold':a.energy<(z.energyBelow??0)?'Energy threshold':a.inventory.food<z.foodBelow?'Food threshold':a.inventory.water<z.waterBelow?'Water threshold':a.inventory.coin<z.coinBelow?'Coin threshold':null}
function routineStage(t,pre,day){const i=t.steps.length;return {actor:t.actor,requestId:'#routine:'+hash([t.requestId,i]),action:clone(t.action.step),prepared:clone(pre),startDay:day,dueDay:day+pre.duration,duration:pre.duration}}
function activeTask(t){return t?.action.kind==='routine'?t.current:t}
function prepareUnchecked(st,aid,x){
 const s=st.world,a=s.actors[aid];if(!a?.alive||!validAction(x)||isMetaAction(x))return fail('Invalid actor or action.');
 if(a.travel)return fail('Actor in transit.');if(x.kind==='offer-rivalry'&&seriesPairOpen(s,aid,x.target))return fail('Série presencial concorrente já proposta.');if(seriesBlocks(st,aid,x))return fail('Série ativa: escolha rodada própria ou retirada explícita.');if(s.geopolitics&&x.kind==='offer-rivalry'&&geoPactBlocksRivalry(s,aid,x.target))return fail('Pacto local de audiência vigente; encerre explicitamente antes de propor confronto.');
 // Newly born successors remain developmentally dependent. Older legacy
 // protagonists retain their original action grammar and exact replay.
 if(s.controlSlots&&a.traits.continuityBorn){const age=Math.floor((s.day-a.bornAt)/365),allowed=age<3?['live','rest']:age<6?['live','rest','talk']:age<12?['live','rest','talk','seek','study','buy','basket']:null;if(allowed&&!allowed.includes(x.kind))return fail('Infância dependente: ações disponíveis somente de acordo com o desenvolvimento e cuidado real.');}
 if(integratedState(s)&&x.kind==='send')return fail('Use dispatch-courier: correspondência exige endereço observado, tarifa e prazo de custódia reais.');
 if(integratedState(s)&&(x.kind==='join-sect'||x.kind==='recruit'||x.kind==='learn-method'||x.kind==='study'&&x.mentor))return fail('Use o processo institucional: candidatura, exame, oferta e consentimento; não há adesão ou transmissão instantânea.');
 if(isSeriesAction(x))return prepareSeries(st,aid,x);
 if(extendedKinds.includes(x.kind))return prepExtended(s,aid,x);
 if(x.kind==='routine'){const stop=below(a,x);if(stop)return fail(stop);const p=prepare(st,aid,x.step);return p.ok&&p.duration*x.repeat<=36500?{ok:true,duration:p.duration,estimatedMaxDays:p.duration*x.repeat,step:p}:fail(p.reason??'Routine duration exceeds bound.');}
 if(x.kind==='live'||x.kind==='rest')return {ok:true,duration:x.days};
 if(x.kind==='provision')return {ok:true,duration:1};
 if(x.kind==='draw-water'){const v=waterAccess(s,a);return v.allowed&&a.energy>=1&&v.available>=x.amount?{ok:true,duration:1,site:a.site}:fail('Actual communal water/reserve unavailable.');}
 if(x.kind==='travel'){
  if(integratedState(s)){const gate=prepareLogisticsTravel(s,aid,x);if(gate!==null)return gate;}
  const r=routeAt(s,a,x.to);if(!r||r.open!==true)return fail('No open physical route.');
  if(a.inventory.food<r.days||a.inventory.water<r.days)return fail('Insufficient daily provisions.');
  return {ok:true,duration:r.days,routeId:r.id,routeKind:r.kind,from:r.from,to:r.to,fromSite:r.fromSite,toSite:r.toSite};
 }
 return GENRE_KINDS.includes(x.kind)?prepareGenre(s,aid,x):GATHER_KINDS.includes(x.kind)?prepareGather(s,aid,x):TECHNIQUE_KINDS.includes(x.kind)?prepareTechnique(s,aid,x):ENTERPRISE_KINDS.includes(x.kind)?prepareEnterprise(s,aid,x):PROGRESSION_KINDS.includes(x.kind)?prepareProgression(s,aid,x):prepareSociety(s,aid,x);
}
function dailyMentor(x,p){if(!x||!p)return null;if(x.kind==='routine')return dailyMentor(x.step,p.step);if(x.kind==='sect-duty')return p.sectDuty?.mentor??null;if(['apprentice','demonstrate-skill','take-exam','examine-recruit'].includes(x.kind))return p.mentor??null;if(x.kind==='accept-mentor')return p.teacher??null;if(x.kind==='interview-witness')return p.witness??null;if(x.kind==='contract')return x.target;if(x.kind==='hire-worker')return x.worker;return null;}
// Witness reservation uses the real pending task calendar, not a second
// schedule. The same participant reference adapter can be reused by NPC
// ambitions when composed; legacy unrelated actions keep their old grammar.
function NPCreferences(s,x,p){
 if(npcAmbitionsEnabled(s)||s.regional)return taskParticipants(s,x,p).filter(r=>r.mode==='exclusive').map(r=>r.actor);
 // Preserve the previously published mystery-only reservation grammar.
 if(x?.kind==='routine')return NPCreferences(s,x.step,p?.step);
 return [...new Set([dailyMentor(x,p),p?.mentor,p?.teacher,p?.leader,p?.official,p?.witness,x?.witness,x?.kind==='civic-grant'?s.civic?.petitions?.[x.petition]?.official:null,x?.target,x?.worker,x?.sponsor,x?.kind==='accept-instruction'?s.technique?.offers?.[x.offer]?.teacher:null].filter(id=>s.actors[id]))];
}
function witnessOf(x,p){return x?.kind==='interview-witness'&&p?.witness===x.witness?x.witness:null;}
function protectedMysteryNPCs(st,day){
 if(npcAmbitionsEnabled(st.world)||st.world.regional)return [...reservedParticipants(st.world,st.pending,day),...regionalDecisionPeople(st.world),...clanDecisionPeople(st.world),...geoDecisionPeople(st.world),...clanSuccessionPeople(st.world,day)];
 if(!mysteryEnabled(st.world))return [];
 return activeSlotIds(st.world).flatMap(k=>{const t=activeTask(st.pending[k]),w=witnessOf(t?.action,t?.prepared);return w&&t.startDay<day&&day<=t.dueDay?[w]:[];});
}
function validMysteryReservations(st){
 if(!mysteryEnabled(st.world))return true;
 const tasks=activeSlotIds(st.world).map(k=>activeTask(st.pending[k])).filter(Boolean);
 for(const t of tasks)if(t.action.kind==='interview-witness'){
  const w=witnessOf(t.action,t.prepared),a=st.world.actors[t.actor],n=w&&st.world.actors[w];
  if(!w||!a||!n||t.duration!==1||t.startDay!==st.world.day||t.dueDay!==t.startDay+1||t.prepared.site!==a.site||n.site!==a.site||tasks.some(other=>other!==t&&NPCreferences(st.world,other.action,other.prepared).includes(w)))return false;
 }
 return true;
}
function prepare(st,aid,x){const p=prepareUnchecked(st,aid,x);if(!p.ok||!integratedState(st.world))return p;
 if(npcAmbitionsEnabled(st.world)||st.world.regional){
  const refs=NPCreferences(st.world,x,p),from=st.world.day+1,through=st.world.day+(x.kind==='routine'?p.step.duration:p.duration);
  if(refs.some(id=>npcAmbitionBusy(st.world,id)||clanSuccessionPeople(st.world,st.world.day+1).includes(id)))return fail('Pessoa comprometida com tarefa própria no momento.');
  if(overlappingParticipants(st.world,st.pending,x,p,from,through,aid))return fail('Participante já reservado para outro compromisso presencial.');
  const ownExam=['take-exam','examine-recruit'].includes(x.kind)?p.application:null;
  if(overlapsSchedule(scheduledAdmissionIndex(st.world,st.pending,ownExam),refs,from,through))return fail('Participante já reservado para exame, estudo ou demonstração agendada.');
 }
 if(mysteryEnabled(st.world)){
  const witness=witnessOf(x,p),refs=NPCreferences(st.world,x,p);
  for(const k of activeSlotIds(st.world)){if(actorForSlot(st.world,k)===aid)continue;const t=activeTask(st.pending[k]);if(!t)continue;const otherWitness=witnessOf(t.action,t.prepared);
   if(witness&&NPCreferences(st.world,t.action,t.prepared).includes(witness)||otherWitness&&refs.includes(otherWitness))return fail('Testemunha reservada para outro compromisso presencial neste dia.');
  }
 }
 const mentor=dailyMentor(x,p);if(mentor&&activeSlotIds(st.world).some(k=>{const t=actorForSlot(st.world,k)!==aid&&activeTask(st.pending[k]);return t&&dailyMentor(t.action,t.prepared)===mentor;}))return fail('Mentor já assumiu compromisso concorrente com outra pessoa.');return p;}
function completeRoutine(st,t){
 const a=st.world.actors[t.actor],stage=t.current;
 let result;
 if(stage.societyBlocked)result=finishSocietyBlocked(st.world,stage,stage.societyBlocked);
 if(!result&&(stage.interrupted||!a.alive)&&['work','apprentice'].includes(stage.action.kind)){
  const c=st.world.society.workContracts?.[JSON.stringify(stage.requestId)];
  if(c){c.closed=true;result=ok({type:'work-partial',days:c.paidDays,plannedDays:c.duration,wage:c.coins,rations:{food:c.food,water:c.water},production:clone(c.output),skillsLearned:c.learned,...(c.mentorSupport?{mentorSupport:clone(c.mentorSupport)}:{}),reason:stage.interrupted??'Actor died.'});}
 }
 result??=complete(st,stage);
 if(result.retry){t.dueDay=stage.dueDay;return result;}
 t.steps.push({kind:stage.action.kind,startDay:stage.startDay,endDay:st.world.day,...result});
 const reason=stage.interrupted??(!a.alive?'Actor died.':!result.ok?result.reason:below(a,t.action));
 if(reason||t.steps.length>=t.action.repeat)return ok({type:reason?'routine-interrupted':'routine-completed',reason:reason??null,completedSteps:t.steps.length,steps:clone(t.steps),days:st.world.day-t.startDay});
 const pre=prepare(st,t.actor,t.action.step);
 if(!pre.ok)return ok({type:'routine-interrupted',reason:pre.reason,completedSteps:t.steps.length,steps:clone(t.steps),days:st.world.day-t.startDay});
 if(st.world.day+pre.duration>t.startDay+36500)return ok({type:'routine-interrupted',reason:'Routine horizon bound',completedSteps:t.steps.length,steps:clone(t.steps),days:st.world.day-t.startDay});
 t.current=routineStage(t,pre,st.world.day);t.dueDay=t.current.dueDay;return {retry:true};
}
function completeGatherReceipt(s,aid,x,ctx){const r=completeGather(s,aid,x,ctx);if(!r.ok)return r;const {ok:_,...result}=r;return {ok:true,result};}
function completeGeoProgression(s,aid,x,ctx){const r=completeProgression(s,aid,x,ctx);if(x.kind==='respond-rivalry'&&s.geopolitics)recordRivalryConsequences(s,aid,ctx.requestId,r,emit);return r;}
function complete(st,t){
 const s=st.world,a=s.actors[t.actor],x=t.action;
 if(isSeriesAction(x))return completeSeries(st,t);
 if(x.kind==='routine')return completeRoutine(st,t);
 if(ADMISSION_KINDS.includes(x.kind))return completeAdmission(s,t.actor,x,t);
 if(LIVELIHOOD_KINDS.includes(x.kind))return finishLivelihood(s,t,t.societyBlocked);
 if(t.societyBlocked)return finishSocietyBlocked(s,t,t.societyBlocked);
 if((x.kind==='produce-workshop'||CREATIVE_KINDS.includes(x.kind))&&(t.enterpriseBlocked||t.interrupted||!a?.alive))return completeEnterprise(s,t.actor,x,{...clone(t.prepared),startDay:t.startDay,duration:t.duration,dueDay:t.dueDay,requestId:t.requestId,blockedReason:t.enterpriseBlocked??t.interrupted??'Actor died.'});
 if(!a?.alive)return fail('Actor died.');
 if(t.interrupted)return ok({type:'interrupted',cause:t.interrupted,days:s.day-t.startDay});
 if(x.kind==='provision')return ok({type:'provision-preference',enabled:a.traits.autoProvision});
 if(x.kind==='draw-water'){if(!t.progress?.water)return fail('Water no longer available.');emit(s,'water-drawn',{region:a.region,site:a.site,actorId:a.id,amount:t.progress.water,public:false});return ok({type:'water-drawn',amount:t.progress.water,site:a.site});}
 if(x.kind==='live')return ok({type:'lived',days:s.day-t.startDay});
 if(x.kind==='rest'){return ok({type:'rested',energy:a.energy,hp:a.hp,days:s.day-t.startDay,householdTransfers:householdTransfers(s,t.actor,t.startDay+1,s.day)});}
 if(x.kind==='travel'){
  if(a.travel&&integer(a.travel.arrivesAt,s.day+1)){t.dueDay=a.travel.arrivesAt;return {retry:true};}
  return a.site===x.to?ok({type:'arrived',region:a.region,site:a.site,days:s.day-t.startDay}):fail('Travel ended without arrival.');
 }
 const ctx={...clone(t.prepared),startDay:t.startDay,duration:t.duration,dueDay:t.dueDay,requestId:t.requestId};if(extendedKinds.includes(x.kind))return completeExtended(s,t,ctx);return GENRE_KINDS.includes(x.kind)?completeGenre(s,t.actor,x,ctx):GATHER_KINDS.includes(x.kind)?completeGatherReceipt(s,t.actor,x,ctx):TECHNIQUE_KINDS.includes(x.kind)?completeTechnique(s,t.actor,x,ctx):ENTERPRISE_KINDS.includes(x.kind)?completeEnterprise(s,t.actor,x,ctx):PROGRESSION_KINDS.includes(x.kind)?completeGeoProgression(s,t.actor,x,ctx):completeSociety(s,t.actor,x,ctx);
}
function remember(st,t,r){
 recordMissionOutcome(st.world,t,r);
 const entry={actor:t.actor,requestId:t.requestId,kind:t.action.kind,startDay:t.startDay,endDay:st.world.day,...r};
 st.outcomes[slotForActor(st.world,t.actor)].push(entry);return entry;
}
function advancePending(st){
 const done=[];const s=st.world;
 const livingSlots=()=>activeSlotIds(s).filter(k=>s.actors[actorForSlot(s,k)].alive);
 while(livingSlots().every(k=>st.pending[k])&&livingSlots().length){
  const living=livingSlots(),soon=Math.min(...living.map(k=>st.pending[k].dueDay)),span=Math.max(1,soon-s.day);
  const blocked=(wrapper,t,reason,day)=>{if(ENTERPRISE_KINDS.includes(t.action.kind))t.enterpriseBlocked=reason.reason??String(reason);else t.societyBlocked=reason;t.interrupted=reason.reason??String(reason);t.dueDay=day;wrapper.dueDay=day;};
  advanceWorld(s,span,{beforeDay:(world,nextDay)=>{
   // Preflight *all* active daily work before any debit/mutation.
   let stopped=false;
   for(const slot of activeSlotIds(world)){const aid=actorForSlot(world,slot),wrapper=st.pending[slot],t=activeTask(wrapper);if(!t||!world.actors[aid].alive)continue;
    const check=isSeriesAction(t.action)||extendedKinds.includes(t.action.kind)?null:ENTERPRISE_KINDS.includes(t.action.kind)?preflightDayEnterprise(world,t,nextDay):preflightDaySociety(world,t,nextDay);
    if(check?.ok===false){blocked(wrapper,t,check,world.day);stopped=true;}
   }
   if(stopped)return false;
   for(const slot of activeSlotIds(world)){const aid=actorForSlot(world,slot),wrapper=st.pending[slot],t=activeTask(wrapper);if(!t||!world.actors[aid].alive)continue;
    const a=world.actors[aid],x=t.action;
    if(x.kind==='draw-water'){const v=waterAccess(world,a),r=siteFor(world,a);if(v.allowed&&v.available>=x.amount&&a.energy>=1&&t.prepared.site===a.site){r.stock.water-=x.amount;a.inventory.water+=x.amount;a.energy--;t.progress={water:x.amount};}}
    else if(x.kind==='provision')a.traits.autoProvision=x.enabled;
    else if(ADMISSION_KINDS.includes(x.kind)){dayAdmission(world,t,nextDay);if(t.admissionInterrupted){t.dueDay=nextDay;wrapper.dueDay=nextDay;}}
    else if(isSeriesAction(x)||extendedKinds.includes(x.kind)){}
    else if(ENTERPRISE_KINDS.includes(x.kind)){const made=dayEnterprise(world,t,nextDay);if(made?.blocked)blocked(wrapper,t,made,nextDay);}
    else if(PROGRESSION_KINDS.includes(x.kind))dayProgression(world,t);
    else {const paid=daySociety(world,t);if(paid?.blocked)blocked(wrapper,t,paid,nextDay);}
   }
   return true;
  },protectedNPCs:world=>protectedMysteryNPCs(st,world.day),onDay:(world)=>{
   if(integratedState(world))tickSocialContinuity(world);tickSociety(world,1,{deferLocality:true,...((mysteryEnabled(world)||npcAmbitionsEnabled(world)||world.regional)?{protectedNPCs:protectedMysteryNPCs(st,world.day),...(npcAmbitionsEnabled(world)?{futureNPCs:scheduledAdmissionIndex(world,st.pending)}:{})}:{})});tickProgression(world);tickEnterprise(world);tickTechnique(world);tickIntegrated(world);tickSeriesDay(st);
   for(const k of activeSlotIds(world)){const aid=actorForSlot(world,k),a=world.actors[aid],wrapper=st.pending[k],t=activeTask(wrapper);
    if(t&&ADMISSION_KINDS.includes(t.action.kind)){afterAdmissionDay(world,t);if(t.admissionInterrupted){t.dueDay=world.day;wrapper.dueDay=world.day;}}
    if((t?.action.kind==='rest'||t?.action.kind==='sect-recovery'&&recoveryPaidToday(world,t))&&a.alive&&!a.travel&&a.traits.foodMissed===0&&a.traits.waterMissed===0){
     a.energy=Math.min(a.maxEnergy,a.energy+2);a.hp=Math.min(a.maxHp,a.hp+1);
    }
    const reason=wrapper?.action.kind==='routine'?(below(a,wrapper.action)??((interruptFor(world,aid).length||interruptLogistics(world,aid))?'Addressed message arrived.':null)):t&&['live','rest','sect-recovery'].includes(t.action.kind)&&(interruptFor(world,aid).length||interruptLogistics(world,aid))?'Addressed message arrived.':null;
    if(reason&&t){t.dueDay=world.day;wrapper.dueDay=world.day;t.interrupted=reason;}
   }
   return !living.some(k=>!world.actors[actorForSlot(world,k)].alive||st.pending[k].dueDay<=world.day);
  }});
  settleSeriesDay(st);
  for(const k of activeSlotIds(s)){const t=st.pending[k];if(!t||s.actors[actorForSlot(s,k)].alive&&t.dueDay>s.day)continue;
   const r=complete(st,t);if(r.retry)continue;done.push(remember(st,t,r));st.pending[k]=null;
  }
  if(integratedState(s)){noticeClanDeathAfterAction(s);decideAdmissionGrants(s);tickCivic(s);tickRegional(s);tickClans(s);if(s.geopolitics){tickGeoReports(s);tickGeopolitics(s,emit);}}
  // Stop at the actual death boundary before a surviving actor's long
  // commitment advances years beyond an available successor decision.
  if(s.controlSlots&&living.some(k=>IDs.includes(k)&&!s.actors[actorForSlot(s,k)].alive&&projectDynasty(s,k,st.pending).status==='succession-available'))break;
  if(livingSlots().some(k=>!st.pending[k]))break;
 }
 return done;
}
function projection(st,slot,integrated=false,dynasty=false,livelihood=false,civic=false,culturePractice=false,mystery=false,regional=false,clans=false,geopolitics=false,clanSuccession=false,clanMission=false,rivalrySeries=false){
 const s=st.world,mayShow=!activeSlotIds(s).some(k=>st.pending[k]),shadow=mayShow&&(livelihood&&!livelihoodEnabled(s)||culturePractice&&!culturePracticeEnabled(s))?{...s,society:{...s.society,...(livelihood&&!livelihoodEnabled(s)?{livelihoodPolicy:{version:1,adoptedAt:s.day}}:{}),...(culturePractice&&!culturePracticeEnabled(s)?{culturePractice:{version:1,adoptedAt:s.day}}:{})}}:s,aid=actorForSlot(s,slot),p=st.pending[slot],a=s.actors[aid],line=dynasty&&IDs.includes(slot)?projectDynasty(s,slot,st.pending):null;
 if(dynasty&&!a.alive){
  // A dead character has no ongoing field of view. The player can inspect a
  // memorial and choose an eligible known descendant, but no live site.
  const v=projectWorld(s,aid),actor={id:a.id,name:a.name,bornAt:a.bornAt,alive:false,hp:0,maxHp:a.maxHp,energy:a.energy,maxEnergy:a.maxEnergy,rank:a.rank,traits:{profession:a.traits.profession,family:v.actor.traits.family},inventory:{}};
  const death=a.traits.continuityDeathDay??s.events.findLast(e=>e.kind==='actor-died'&&e.actorId===aid)?.day;
  return {revision:st.revision,day:s.day,year:Math.floor(s.day/365),needsDecision:false,world:{actor,age:death===undefined?null:Math.floor((death-a.bornAt)/365),world:{name:'Memorial'},site:null,region:null,actors:[],routes:[],events:[]},pending:null,recentOutcomes:clone(st.outcomes[slot].filter(o=>o.actor===aid&&!isCastAction(o)).slice(-20)),dynasty:line};
 }
 return {revision:st.revision,day:s.day,year:Math.floor(s.day/365),needsDecision:s.actors[aid].alive&&!p,world:integratedState(s)?projectLogisticsWorld(s,aid):projectWorld(s,aid),communalWater:integratedState(s)&&s.actors[aid].travel?{allowed:false,reserve:null,maxPerDay:0,available:0}:waterAccess(s,s.actors[aid]),locality:projectLocality(s,aid),society:projectSociety(integrated&&!integratedState(s)?admissionsView(shadow):shadow,aid),progression:projectProgression(s,aid),enterprise:projectEnterprise(s,aid),...(creativeState(s)?{creative:projectCreative(s,aid)}:{}),technique:projectTechnique(s,aid),gathering:projectGather(s,aid),genre:projectGenre(s,aid),...(mystery||mysteryEnabled(s)?{mystery:projectMystery(s,aid)}:{}),...(integrated||integratedState(s)?{admissions:projectAdmissions(s,aid),socialContinuity:projectSocialContinuity(s,aid),logistics:projectLogistics(s,aid),governance:projectGovernance(s,aid),...(civic||s.civic?{civic:projectCivic(s,aid)}:{}),...(regional||s.regional?{regional:projectRegional(s,aid)}:{}),...(clans||s.clans?{clans:projectClans(s,aid)}:{}),...(clanSuccession||s.clanSuccession?{clanSuccession:projectClanSuccession(s,aid)}:{}),...(clanMission||s.clanMission?{clanMission:projectClanMission(s,aid)??{records:[]}}:{}),...(rivalrySeries||s.rivalrySeries?{rivalrySeries:projectSeries(s,aid)}:{}),...(geopolitics||s.geopolitics?{geopolitics:{...projectGeopolitics(s,aid),reports:projectGeoReports(s,aid)}}:{})}:{}),pending:p?{...(integrated?{requestId:p.requestId}:{}),action:clone(p.action),startDay:p.startDay,dueDay:p.dueDay,...(p.action.kind==='routine'?{completedSteps:p.steps.length,completedReceipts:clone(p.steps),current:clone(p.current.action)}:{})}:null,recentOutcomes:clone(st.outcomes[slot].filter(o=>o.actor===aid&&!isCastAction(o)).slice(-20)),...(line?{dynasty:line}:{})};
}
function pendingValid(p,aid,day){if(p===null)return true;if(p?.actor!==aid||(!validAction(p.action)||isMetaAction(p.action))||!integer(p.startDay,0,day)||!integer(p.dueDay,day+1))return false;if(p.action.kind!=='routine')return true;return Array.isArray(p.steps)&&p.steps.length<p.action.repeat&&p.current?.actor===aid&&eq(p.current.action,p.action.step)&&p.current.dueDay===p.dueDay&&integer(p.current.startDay,p.startDay,day)&&integer(p.current.duration,1,36500);}
/** Validate new lineage records against actual authorized requests, ownership
 * and completion records. Old schema4-7 receipts remain uninterpreted; once
 * adoption is explicit, even historical outcomes must reference an actual
 * original request owned by their immutable historic actor. */
function validDynastyJournal(st){
 const lineage=st.world.controlSlots;if(!lineage)return true;
 try{
  const sources=new Map();for(const r of st.journal){if(sources.has(r.requestId))return false;sources.set(r.requestId,r);}
  const outcomes=new Map(),pendingById=new Map();
  for(const slot of allSlotIds(st.world)){
   for(const o of st.outcomes[slot]){
    const r=sources.get(o.requestId);if(!r||outcomes.has(o.requestId))return false;
    const expectedSlot=recordHasDynasty(r)?r.slot:r.actor,expectedActor=r.action.kind==='continue-lineage'?r.action.target:r.actor;
    if(expectedSlot!==slot||o.actor!==expectedActor)return false;outcomes.set(o.requestId,o);
    if(recordHasDynasty(r)&&(o.kind!==r.action.kind||o.startDay!==r.receipt.queued.startDay||!integer(o.endDay,o.startDay,st.world.day)||typeof o.ok!=='boolean'||o.ok&&!rec(o.result)))return false;
   }
   const p=st.pending[slot];if(p){
    const r=sources.get(p.requestId);if(!r||!recordHasDynasty(r)||r.slot!==slot||r.actor!==p.actor||!eq(r.action,p.action)||r.receipt.queued.startDay!==p.startDay||pendingById.has(p.requestId)||outcomes.has(p.requestId))return false;
    pendingById.set(p.requestId,p);
   }
  }
  let lastDay=0;
  for(const r of st.journal){
   if(!recordHasDynasty(r))continue;
   const a=r.action,receipt=r.receipt,q=receipt?.queued,meta=isMetaAction(a),own=receipt?.completedOwn,out=outcomes.get(r.requestId),pending=pendingById.get(r.requestId);
   if(!allSlotIds(st.world).includes(r.slot)||!keys(receipt,['actor','slot','revision','day','queued','completedOwn'])||receipt.actor!==r.actor||receipt.slot!==r.slot||receipt.revision!==r.expectedRevision+1||
    !integer(receipt.day,lastDay,st.world.day)||!rec(q)||q.kind!==a.kind||!integer(q.startDay,0,receipt.day)||!integer(q.duration,meta?0:1,meta?0:36500)||
    !keys(q,a.kind==='routine'?['kind','duration','startDay','plannedSteps','estimatedMaxDays']:['kind','duration','startDay'])||
    !Array.isArray(own)||own.length>1||!!out===!!pending||own.length===1&&(!out||!eq(own[0],out))||meta&&(!out||own.length!==1||out.startDay!==out.endDay||!out.ok))return false;
   lastDay=receipt.day;
   if(a.kind==='continue-lineage'){
    const h=lineage.slots[r.slot].history,index=h.findIndex(x=>x.revision===receipt.revision),v=out.result;
    if(index<1||!keys(v,['type','slot','previous','actor','day','generation'])||v.type!=='lineage-continued'||v.slot!==r.slot||v.previous!==r.actor||v.actor!==a.target||v.day!==q.startDay||v.generation!==index+1||receipt.day!==q.startDay||h[index].actor!==v.actor||h[index].previous!==v.previous||h[index].day!==v.day)return false;
   }
   if(a.kind==='retire-lineage'){
    const end=lineage.slots[r.slot].retired,v=out.result;
    if(!end||!keys(v,['type','slot','actor','retiredAt','permanent'])||v.type!=='lineage-retired'||v.slot!==r.slot||v.actor!==r.actor||v.retiredAt!==q.startDay||v.permanent!==true||end.day!==v.retiredAt||end.revision!==receipt.revision||end.actor!==r.actor)return false;
   }
  }
  return true;
 }catch{return false;}
}
/** Structural source consistency for the livelihood ledger. Hashes are not
 * authentication against a database owner; no orphan custody can present itself
 * as a witnessed decision. Recovery is never a routine child. */
function validLivelihoodJournal(st){
 if(!livelihoodEnabled(st.world))return true;
 try{
  const sources=new Map(),outcomes=new Map(),pending=new Map();
  for(const r of st.journal){if(sources.has(r.requestId))return false;sources.set(r.requestId,r);}
  for(const slot of allSlotIds(st.world)){
   for(const o of st.outcomes[slot]){
    const r=sources.get(o.requestId),actualSlot=recordHasDynasty(r)?r.slot:r?.actor,actualActor=r?.action.kind==='continue-lineage'?r.action.target:r?.actor;
    if(!r||actualSlot!==slot||actualActor!==o.actor||r.action.kind!==o.kind||outcomes.has(o.requestId)||!integer(o.endDay,0,st.world.day))return false;
    if(recordHasLivelihood(r)&&(o.startDay!==r.receipt?.queued?.startDay||!integer(o.endDay,o.startDay,st.world.day)||typeof o.ok!=='boolean'||o.ok&&!rec(o.result)))return false;
    outcomes.set(o.requestId,o);
   }
   const p=st.pending[slot];if(p){
    const r=sources.get(p.requestId);
    if(!r||!recordHasLivelihood(r)||(recordHasDynasty(r)?r.slot:r.actor)!==slot||r.actor!==p.actor||!eq(r.action,p.action)||r.receipt?.queued?.startDay!==p.startDay||pending.has(p.requestId)||outcomes.has(p.requestId))return false;
    pending.set(p.requestId,p);
   }
  }
  const z=st.world.society.sectRecovery??{runs:{},authorizations:{}},usedRuns=new Set(),usedAuth=new Set();let lastDay=0;
  for(const r of st.journal){
   if(!recordHasLivelihood(r))continue;
   const a=r.action,receipt=r.receipt,q=receipt?.queued,meta=isMetaAction(a),own=receipt?.completedOwn,out=outcomes.get(r.requestId),p=pending.get(r.requestId);
   if(!integer(receipt?.day,lastDay,st.world.day)||!rec(q)||!integer(q.startDay,0,receipt.day)||!integer(q.duration,meta?0:1,meta?0:36500)||!keys(q,a.kind==='routine'?['kind','duration','startDay','plannedSteps','estimatedMaxDays']:['kind','duration','startDay'])||!Array.isArray(own)||own.length>1||!!out===!!p||own.length===1&&(!out||!eq(own[0],out)))return false;
   lastDay=receipt.day;
   if(a.kind==='sect-recovery'){
    const key=JSON.stringify(r.requestId),run=z.runs[key],v=out?.result;
    if(q.duration!==a.days)return false;
    if(run){
     if(run.actor!==r.actor||run.startDay!==q.startDay||run.duration!==q.duration||run.authorization!==(a.authorization??null)||!!run.authorization!==(run.decision==='explicit-player')||(run.decision==='self-authority')!==(run.actor===run.leader)||run.closed!==!!out||run.lastDay>st.world.day)return false;
     if(out&&(!out.ok||!['sect-recovered','sect-recovery-partial'].includes(v?.type)||v.sect!==run.sect||v.leader!==run.leader||v.days!==run.days||v.plannedDays!==run.duration||v.treasurySpend!==run.spentCoin||v.studyCreditChange!==0||!eq(v.provided,run.provided)||!eq(v.purchased,run.purchased)||out.endDay<run.lastDay||v.type==='sect-recovered'&&(run.days!==run.duration||v.reason!==null)))return false;
     if(p&&(p.duration!==run.duration||p.prepared?.sect!==run.sect||p.prepared?.site!==run.site||p.prepared?.leader!==run.leader||p.dueDay!==q.startDay+q.duration))return false;
     usedRuns.add(key);
    }else if(out?.ok&&(!v||v.type!=='sect-recovery-partial'||v.days!==0||v.plannedDays!==a.days||v.treasurySpend!==0||v.studyCreditChange!==0||!eq(v.provided,{food:0,water:0})||!eq(v.purchased,{food:0,water:0})))return false;
   }
   if(a.kind==='authorize-sect-recovery'&&out?.ok){
    const v=out.result,o=z.authorizations[v?.authorization];
    if(q.duration!==1||v?.type!=='recovery-authorized'||!o||usedAuth.has(o.id)||o.leader!==r.actor||o.actor!==a.target||o.maxDays!==a.days||o.issuedAt!==out.endDay||o.expires!==v.expires||o.expires!==o.issuedAt+7||v.actor!==a.target||v.days!==a.days)return false;
    usedAuth.add(o.id);
   }
  }
  return usedRuns.size===Object.keys(z.runs).length&&usedAuth.size===Object.keys(z.authorizations).length&&(z.sequence??0)===usedAuth.size&&Object.keys(z.authorizations).every(k=>/^recovery-authorization-[1-9][0-9]*$/.test(k)&&integer(Number(k.slice('recovery-authorization-'.length)),1,usedAuth.size));
 }catch{return false;}
}
function validCultureJournal(st){
 if(!culturePracticeEnabled(st.world))return true;
 try{
  const source=new Map(st.journal.map(r=>[JSON.stringify(r.requestId),r])),outcomes=new Map(allSlotIds(st.world).flatMap(slot=>st.outcomes[slot].map(o=>[o.requestId,o]))),pending=new Map(allSlotIds(st.world).flatMap(slot=>st.pending[slot]?[[st.pending[slot].requestId,st.pending[slot]]]:[]));
  for(const [key,run]of Object.entries(st.world.society.sectDutyRuns??{})){
   if(!run.culturalPractice)continue;
   const r=source.get(key),o=r&&outcomes.get(r.requestId),p=r&&pending.get(r.requestId);
   if(!r||!recordHasCulturePractice(r)||r.actor!==run.actor||r.receipt.queued.startDay!==run.startDay||r.receipt.queued.duration!==run.duration||!validCulturalDutyAction(run,r.action)||run.closed!==!!o)return false;
   if(o&&(!o.ok||!eq(o.result?.culturalPractice,run.culturalPractice)||o.result.days!==run.days||o.result.sect!==run.sect||o.result.mentor!==run.mentor))return false;
   if(p&&(p.actor!==run.actor||p.prepared?.sectDuty?.sect!==run.sect))return false;
  }
  for(const r of st.journal){
   if(!recordHasCulturePractice(r)||r.action.kind!=='sect-duty')continue;
   const o=outcomes.get(r.requestId),run=st.world.society.sectDutyRuns?.[JSON.stringify(r.requestId)];
   if(o?.ok&&o.result?.days>0&&!run?.culturalPractice)return false;
  }
  return true;
 }catch{return false;}
}
function validState(st){
 if(!rec(st)||st.version!==4||!integer(st.revision)||!integer(st.prologueYears,0,100)||!Array.isArray(st.journal)||st.revision!==st.journal.length||validateWorld(st.world)!==true||validateLocality(st.world)!==true||validateSociety(st.world)!==true||validateProgression(st.world)!==true||validateEnterprise(st.world)!==true||validateTechnique(st.world)!==true||validateGather(st.world)!==true||validateGenre(st.world)!==true||validateAdmissions(st.world)!==true||validateSocialContinuity(st.world)!==true||validateLogistics(st.world)!==true||validateGovernance(st.world)!==true||validateCivic(st.world)!==true||!validateCivicMerit(st.world)||!validateRegionalMerit(st.world)||validateRegional(st.world)!==true||validateClans(st.world)!==true||!validateGeopolitics(st.world)||!validateGeoReports(st.world,validateGeoReportSnapshot)||validateControlSlots(st.world,st.revision)!==true||!validDynastyJournal(st)||!validLivelihoodJournal(st)||!validateCulturePractice(st.world)||!validCultureJournal(st)||!validateCreativeJournal(st,{recordHasCreative,slotRecord:recordHasDynasty})||!validateCast(st,recordHasCast)||!validateClanSuccession(st,recordHasClanSuccession)||!validateClanMission(st.world)||!validateSeries(st,recordHasSeries)||!validateNPCRecovery(st.world,st.revision)||!validateNPCLivelihoodResilience(st.world,st.revision)||!validateClanCrisisExchange(st.world,st.revision)||!validateNPCCrisisCollector(st.world,st.revision)||!validateNPCCrisisEmployment(st.world,st.revision)||!featureRegistry.checkSequence(st)||!validateMystery(st.world)||!validMysteryReservations(st))return false;
 const provenance=canonicalJournalIndex(st,{strictEnabled:st.journal.some(r=>r.actionSchema>=8),strictRecord:r=>featureRegistry.names(r)?.length>0,slotRecord:recordHasDynasty,carryLegacyPending:featureRegistry.carryLegacyPending,slots:allSlotIds(st.world),metaAction:isMetaAction});
 if(npcAmbitionsEnabled(st.world)&&st.journal.some(r=>typeof r.requestId==='string'&&r.requestId.startsWith(st.world.society.npcAmbitions.prefix)))return false;
 if(!provenance||!validateClanMissionJournal(st,provenance)||!validateMysteryJournal(st,provenance,recordHasMystery)||!validateClanRegionalJournal(st,provenance,(r,k)=>featureRegistry.has(r,k))||!validateGeopoliticsJournal(st,provenance)||!validateCivicMeritJournal(st,provenance)||!validateRegionalMeritJournal(st,provenance)||!validateGeoReportJournal(st))return false;
 const wide=st.world.wideLedger;if(wide&&(wide.adoptedRevision>st.revision||wide.adoptedRevision>0&&wide.adoptedRevision===st.revision))return false;
 return allSlotIds(st.world).every(k=>{const aid=actorForSlot(st.world,k);return st.world.actors[aid]&&Array.isArray(st.outcomes[k])&&pendingValid(st.pending[k],aid,st.world.day);});
}
function check(st){
 if(!validState(st)||digest(st)!==st.stateHash||typeof st.initialHash!=='string')throw Error('Invalid save.');
 let previous=st.initialHash,featureSeen=false,civicSeen=false,civicMapSeen=false;const seen=new Set(),active=Object.fromEntries(IDs.map(k=>[k,k])),lineage=st.world.controlSlots,historyPositions={p:1,q:1},retired={p:false,q:false};
 for(const [i,r]of st.journal.entries()){
  const {recordHash,...body}=r;if(!validRecordedAction(r))throw Error('Invalid journal.');if(civicSeen&&!recordHasCivic(r)||civicMapSeen&&!recordHasCivicMap(r))throw Error('Civic ruleset downgraded in journal.');if(recordHasCivic(r)){if(recordHasCivicMap(r)){const adoptedAt=st.world.civic?.adoptedAt,q=r.receipt?.queued;if(!integer(adoptedAt,0,st.world.day)||!integer(q?.startDay,adoptedAt,st.world.day)||(!civicMapSeen&&i>0&&q.startDay!==adoptedAt))throw Error('Invalid civic activation boundary.');civicMapSeen=true;}civicSeen=true;}if(featureSeen&&!recordHasLivelihood(r))throw Error('Livelihood ruleset downgraded in journal.');if(recordHasLivelihood(r)){const receipt=r.receipt,q=receipt?.queued,adoptedAt=st.world.society.livelihoodPolicy?.adoptedAt;if(!livelihoodEnabled(st.world)||!integer(q?.startDay,adoptedAt,st.world.day)||(!featureSeen&&i>0&&q.startDay!==adoptedAt)||receipt.actor!==r.actor||receipt.revision!==i+1||q.kind!==r.action.kind||!integer(receipt.day,q.startDay,st.world.day)||!Array.isArray(receipt.completedOwn)||receipt.completedOwn.some(o=>o.actor!==r.actor&&!isLineageAction(r.action))||!recordHasDynasty(r)&&(!keys(receipt,['actor','revision','day','queued','completedOwn'])||!integer(q.duration,1,36500)))throw Error('Invalid livelihood activation boundary or receipt.');featureSeen=true;}const slot=recordHasDynasty(r)?r.slot:r.actor;
  if(!allSlotIds(st.world).includes(slot)||retired[slot]||r.actor!==active[slot]||recordHasDynasty(r)&&(!lineage||i<lineage.adoptedRevision)||!recordHasDynasty(r)&&lineage&&i>=lineage.adoptedRevision||r.expectedRevision!==i||r.previousHash!==previous||!str(r.requestId)||seen.has(r.requestId)||!validRecordedAction(r)||hash(body)!==recordHash)throw Error('Invalid journal.');
  if(r.action.kind==='continue-lineage'){
   const next=lineage?.slots[slot].history[historyPositions[slot]++];if(!recordHasDynasty(r)||!next||next.actor!==r.action.target||next.previous!==r.actor||next.revision!==i+1||next.day!==r.receipt.day||r.receipt.completedOwn?.[0]?.result?.type!=='lineage-continued')throw Error('Invalid lineage transition.');
   active[slot]=next.actor;
  }else if(r.action.kind==='retire-lineage'){
   const end=lineage?.slots[slot].retired,out=r.receipt.completedOwn?.[0]?.result;
   if(!recordHasDynasty(r)||!end||end.actor!==r.actor||end.revision!==i+1||end.day!==out?.retiredAt||out.type!=='lineage-retired'||r.receipt.queued?.startDay!==end.day||r.receipt.queued.duration!==0||r.receipt.day<end.day)throw Error('Invalid lineage retirement.');
   retired[slot]=true;
  }
  if(isCastAction(r.action)){const v=r.receipt.completedOwn[0].result;if(r.action.kind==='enroll-cast')active[v.slot]=v.actor;else delete active[v.slot];}
  previous=recordHash;seen.add(r.requestId);
 }
 if(lineage&&IDs.some(k=>lineage.slots[k].actor!==active[k]||lineage.slots[k].history.length!==historyPositions[k]||!!lineage.slots[k].retired!==retired[k]))throw Error('Invalid lineage history.');
 if(civicMapSeen!==(st.world.civic?.adoptedAt!==undefined)&&st.journal.length||st.world.civic&&!civicSeen&&st.journal.length)throw Error("Civic activation missing or unrecorded.");
 if(featureSeen!==livelihoodEnabled(st.world)&&st.journal.length)throw Error('Livelihood activation missing or unrecorded.');
 if(st.journal.length&&st.journal.at(-1).stateHash!==st.stateHash)throw Error('Final state mismatch.');
}
/** Exact existing genesis background day path. This is not player progression.
 * Runner checkpoints are passive world experiments, never campaign saves. */
export function advanceAutonomousPrologue(w,days){return advanceWorld(w,days,{protectedNPCs:s=>[...regionalDecisionPeople(s),...clanDecisionPeople(s),...geoDecisionPeople(s),...clanSuccessionPeople(s)],onDay:s=>{if(integratedState(s))tickSocialContinuity(s);tickSociety(s,1,{deferLocality:true,...(s.clanSuccession?{protectedNPCs:clanSuccessionPeople(s)}:{})});tickProgression(s);tickEnterprise(s);tickTechnique(s);tickIntegrated(s)}});}
export function validatePassiveWorld(w){return integratedState(w)&&wideLedgerEnabled(w)&&w.wideLedger.adoptedRevision===0&&validState({version:4,revision:0,prologueYears:0,world:w,journal:[],pending:{p:null,q:null},outcomes:{p:[],q:[]}});}
export function createCampaign({seed=20270103,save=null,saveJSON,world=null,prologueYears=16,genre,ruleset='v6',wideLedger=false,creative=false,culturePractice=false,mystery=false,npcAmbitions=false,regional=false,clans=false,cast=false,geopolitics=false,clanSuccession=false,clanMission=false,civicMerit=false,regionalMerit=false,rivalrySeries=false,npcRecovery=false,npcLivelihoodResilience=false,clanCrisisExchange=false,npcCrisisCollector=false,npcCrisisEmployment=false}={}){
 if(typeof npcCrisisEmployment!=='boolean')throw TypeError('Explicit npcCrisisEmployment must be boolean.');
 if(typeof npcCrisisCollector!=='boolean')throw TypeError('Explicit npcCrisisCollector must be boolean.');
 if(typeof clanCrisisExchange!=='boolean')throw TypeError('Explicit clanCrisisExchange must be boolean.');
 if(typeof npcLivelihoodResilience!=='boolean')throw TypeError('Explicit npcLivelihoodResilience must be boolean.');
 if(typeof npcRecovery!=='boolean')throw TypeError('Explicit npcRecovery must be boolean.');
 npcCrisisCollector=npcCrisisCollector||npcCrisisEmployment;
 clanCrisisExchange=clanCrisisExchange||npcCrisisCollector;
 npcLivelihoodResilience=npcLivelihoodResilience||clanCrisisExchange;
 npcRecovery=npcRecovery||npcLivelihoodResilience;
 if(typeof rivalrySeries!=='boolean')throw TypeError('Explicit rivalrySeries must be boolean.');
 if(typeof clanMission!=='boolean')throw TypeError('Explicit clanMission must be boolean.');
 if(typeof clanSuccession!=='boolean')throw TypeError('Explicit clanSuccession must be boolean.');
 if(typeof cast!=='boolean')throw TypeError('Explicit cast must be boolean.');
 if(!['v6','integrated','dynasty','integrated-livelihood-v1','dynasty-livelihood-v1','integrated-civic-v1','dynasty-livelihood-civic-v1','creative','dynasty-livelihood-culture-v1','dynasty-livelihood-npc-v1','dynasty-livelihood-civic-npc-v1','integrated-regional-v1','dynasty-livelihood-regional-v1','integrated-clans-v1','dynasty-livelihood-clans-v1'].includes(ruleset))throw Error('Unknown ruleset');
 if(typeof regionalMerit!=='boolean')throw TypeError('Explicit regionalMerit must be boolean.');if(regionalMerit)civicMerit=true;
 if(typeof civicMerit!=='boolean')throw TypeError('Explicit civicMerit must be boolean.');if(civicMerit)geopolitics=true;
 if(typeof geopolitics!=='boolean')throw TypeError('Explicit geopolitics must be boolean.');if(geopolitics)clans=true;
 if(typeof regional!=='boolean'||typeof clans!=='boolean')throw TypeError('Explicit regional/clans must be boolean.');clans=clans||clanMission||clanCrisisExchange||['integrated-clans-v1','dynasty-livelihood-clans-v1'].includes(ruleset);regional=regional||clans||['integrated-regional-v1','dynasty-livelihood-regional-v1'].includes(ruleset);
 if(typeof npcAmbitions!=='boolean')throw TypeError('Explicit npcAmbitions must be boolean.');
 npcAmbitions=npcAmbitions||npcRecovery||['dynasty-livelihood-npc-v1','dynasty-livelihood-civic-npc-v1'].includes(ruleset);
 if(typeof mystery!=='boolean')throw TypeError('Explicit mystery must be boolean.');
 if(typeof culturePractice!=='boolean')throw TypeError('Explicit culturePractice must be boolean.');
 if(typeof creative!=='boolean')throw TypeError('Explicit creative must be boolean.');
 if(typeof wideLedger!=='boolean')throw TypeError('Explicit wideLedger must be boolean.');
 let st;
 // Canonical string input has no caller-owned mutable aliases. Validate it
 // like the object path, then retain its exclusively owned parsed state.
 if(saveJSON!==undefined){
  if(save!==null||world!==null||typeof saveJSON!=='string')throw TypeError('Choose canonical save JSON or an object, not both.');
  try{save=JSON.parse(saveJSON)}catch{throw Error('Invalid save JSON.');}
  if(!rec(save))throw Error('Save JSON is not canonical.');
 }
 if(save){if(genre!==undefined&&save.world?.genreProfile?.id!==genre)throw Error('Genre profile is selected only at fresh genesis; cannot change an existing save.');if(save.version!==4)throw Error('Incompatible save: V4 has site-scoped custody; preserve and open older saves in their original version.');check(save);st=saveJSON===undefined?clone(save):save;sealImportedNPCTasks(st.world,{detach:saveJSON===undefined});}
 else{
  if(!integer(prologueYears,0,100))throw TypeError('Invalid prologue');
  const w=world?clone(world):createWorld({seed,...(genre===undefined?{}:{genre})});initLocality(w);initSociety(w);initProgression(w);initEnterprise(w);initTechnique(w);initGathering(w);initGenre(w,genre??w.genreProfile?.id);if(ruleset!=='v6'||creative||culturePractice||mystery||npcAmbitions||regional||cast||rivalrySeries)initIntegrated(w);if(mystery)initMystery(w,0);if(rivalrySeries||cast||npcAmbitions||culturePractice||['dynasty','dynasty-livelihood-v1','dynasty-livelihood-civic-v1','dynasty-livelihood-culture-v1','dynasty-livelihood-npc-v1','dynasty-livelihood-civic-npc-v1','dynasty-livelihood-regional-v1','dynasty-livelihood-clans-v1'].includes(ruleset))initControlSlots(w,0);if(npcAmbitions||culturePractice||['integrated-livelihood-v1','dynasty-livelihood-v1','dynasty-livelihood-civic-v1','dynasty-livelihood-culture-v1','dynasty-livelihood-npc-v1','dynasty-livelihood-civic-npc-v1','dynasty-livelihood-regional-v1','dynasty-livelihood-clans-v1'].includes(ruleset))initLivelihoodPolicy(w);if(regional||['integrated-civic-v1','dynasty-livelihood-civic-v1','dynasty-livelihood-civic-npc-v1'].includes(ruleset))initCivicPolicy(w);if(regional)initRegional(w);if(clans)initClans(w);if(clanMission)initClanMission(w);if(clanSuccession)initClanSuccession(w,0);if(geopolitics)initGeopolitics(w);if(civicMerit)initCivicMerit(w);if(regionalMerit)initRegionalMerit(w);if(wideLedger&&!wideLedgerEnabled(w))adoptWideLedger(w,0);if((creative||ruleset==='creative')&&!creativeState(w))initCreative(w,0);if((culturePractice||ruleset==='dynasty-livelihood-culture-v1')&&!culturePracticeEnabled(w))initCulturePractice(w);if(npcAmbitions&&!npcAmbitionsEnabled(w))initNPCambitions(w);if(npcRecovery)initNPCRecovery(w,0);if(npcLivelihoodResilience)initNPCLivelihoodResilience(w,0);if(clanCrisisExchange)initClanCrisisExchange(w,0);if(npcCrisisCollector)initNPCCrisisCollector(w,0);if(npcCrisisEmployment)initNPCCrisisEmployment(w,0);if(cast)initCast(w,0);if(rivalrySeries)initSeries(w,0);
  if(prologueYears)advanceAutonomousPrologue(w,365*prologueYears);
  st={version:4,revision:0,prologueYears,world:w,pending:{p:null,q:null},outcomes:{p:[],q:[]},journal:[]};
  st.initialHash=st.stateHash=digest(st);check(st);sealImportedNPCTasks(st.world,{detach:!!world});
 }
 npcCrisisEmployment=npcCrisisEmployment||npcCrisisEmploymentEnabled(st.world);npcCrisisCollector=npcCrisisCollector||npcCrisisEmployment||npcCrisisCollectorEnabled(st.world);clanCrisisExchange=clanCrisisExchange||npcCrisisCollector||clanCrisisExchangeEnabled(st.world);npcLivelihoodResilience=npcLivelihoodResilience||clanCrisisExchange||npcLivelihoodResilienceEnabled(st.world);npcRecovery=npcRecovery||npcLivelihoodResilience||npcRecoveryEnabled(st.world);npcAmbitions=npcAmbitions||npcRecovery||npcAmbitionsEnabled(st.world);
 mystery=mystery||mysteryEnabled(st.world);
 const cultureEnabled=culturePractice||ruleset==='dynasty-livelihood-culture-v1'||culturePracticeEnabled(st.world);
 const creativeEnabled=creative||ruleset==='creative'||creativeState(st.world);
 regionalMerit=regionalMerit||regionalMeritEnabled(st.world);civicMerit=civicMerit||regionalMerit||civicMeritEnabled(st.world);geopolitics=geopolitics||civicMerit||geopoliticsEnabled(st.world);clans=clans||geopolitics||!!st.world.clans;regional=regional||clans||!!st.world.regional;
 clanMission=clanMission||!!st.world.clanMission;clans=clans||clanMission;regional=regional||clans;clanSuccession=clanSuccession||!!st.world.clanSuccession;if(clanSuccession&&!clans)throw Error('Clan succession requires clan rules.');
 const civicRequested=regional||['integrated-civic-v1','dynasty-livelihood-civic-v1','dynasty-livelihood-civic-npc-v1'].includes(ruleset),legacyCivic=st.journal.some(r=>r.actionSchema===11)&&st.world.civic?.adoptedAt===undefined&&!civicRequested,civic=civicRequested||legacyCivic||!!st.world.civic;
 const castEnabled=cast||!!st.world.cast,seriesEnabled=rivalrySeries||!!st.world.rivalrySeries;
 const dynasty=seriesEnabled||castEnabled||npcAmbitions||cultureEnabled||['dynasty','dynasty-livelihood-v1','dynasty-livelihood-civic-v1','dynasty-livelihood-regional-v1','dynasty-livelihood-clans-v1'].includes(ruleset)||!!st.world.controlSlots,livelihood=npcAmbitions||cultureEnabled||['integrated-livelihood-v1','dynasty-livelihood-v1','dynasty-livelihood-civic-v1','dynasty-livelihood-regional-v1','dynasty-livelihood-clans-v1'].includes(ruleset)||livelihoodEnabled(st.world),integrated=npcAmbitions||mystery||creativeEnabled||dynasty||livelihood||civic||ruleset==='integrated'||integratedState(st.world);
 if(clanSuccession&&!dynasty)throw Error('Clan succession requires dynasty rules.');
 const wideEncoding=wideLedger||wideLedgerEnabled(st.world);if(legacyCivic&&(wideEncoding||creativeEnabled||cultureEnabled||mystery||npcAmbitions||regional||castEnabled||seriesEnabled))throw Error('Cívica histórica (schema11) precisa de adoção comportamental explícita --civic antes de novas features.');
 if(civic&&dynasty!==livelihood||legacyCivic&&(dynasty||livelihood))throw Error('Combinação cívica requer os dois domínios de linhagem e sustento, ou nenhum; escolha a adoção explícita conjunta.');
 function adopt(s,revision){if(integrated&&!integratedState(s))initIntegrated(s);if(dynasty&&!s.controlSlots)initControlSlots(s,revision);if(livelihood&&!livelihoodEnabled(s))initLivelihoodPolicy(s);if(civic&&!legacyCivic&&s.civic?.adoptedAt===undefined)initCivicPolicy(s);if(regional&&!s.regional)initRegional(s);if(clans&&!s.clans)initClans(s);if(clanMission&&!s.clanMission)initClanMission(s);if(clanSuccession&&!s.clanSuccession)initClanSuccession(s,revision);if(geopolitics&&!s.geopolitics)initGeopolitics(s);if(civicMerit&&!s.civicMerit)initCivicMerit(s);if(regionalMerit&&!s.regionalMerit)initRegionalMerit(s);if(wideEncoding&&!wideLedgerEnabled(s))adoptWideLedger(s,revision);if(creativeEnabled&&!creativeState(s))initCreative(s,revision);if(cultureEnabled&&!culturePracticeEnabled(s))initCulturePractice(s);if(mystery&&!mysteryEnabled(s))initMystery(s,revision);if(npcAmbitions&&!npcAmbitionsEnabled(s))initNPCambitions(s,st.journal);if(npcRecovery&&!npcRecoveryEnabled(s))initNPCRecovery(s,revision);if(npcLivelihoodResilience&&!npcLivelihoodResilienceEnabled(s))initNPCLivelihoodResilience(s,revision);if(clanCrisisExchange&&!clanCrisisExchangeEnabled(s))initClanCrisisExchange(s,revision);if(npcCrisisCollector&&!npcCrisisCollectorEnabled(s))initNPCCrisisCollector(s,revision);if(npcCrisisEmployment&&!npcCrisisEmploymentEnabled(s))initNPCCrisisEmployment(s,revision);if(castEnabled&&!s.cast)initCast(s,revision);if(seriesEnabled&&!s.rivalrySeries)initSeries(s,revision);return s;}
 function adoptionPreview(){const behaviorChange=(integrated&&!integratedState(st.world))||(dynasty&&!st.world.controlSlots)||(livelihood&&!livelihoodEnabled(st.world))||(civic&&!legacyCivic&&st.world.civic?.adoptedAt===undefined)||(creativeEnabled&&!creativeState(st.world))||(cultureEnabled&&!culturePracticeEnabled(st.world))||(mystery&&!mysteryEnabled(st.world))||(npcAmbitions&&!npcAmbitionsEnabled(st.world))||(regional&&!st.world.regional)||(clans&&!st.world.clans)||(geopolitics&&!st.world.geopolitics)||(civicMerit&&!st.world.civicMerit)||(regionalMerit&&!st.world.regionalMerit)||(castEnabled&&!st.world.cast)||(clanSuccession&&!st.world.clanSuccession)||(clanMission&&!st.world.clanMission)||(seriesEnabled&&!st.world.rivalrySeries)||(npcRecovery&&!npcRecoveryEnabled(st.world))||(npcLivelihoodResilience&&!npcLivelihoodResilienceEnabled(st.world))||(clanCrisisExchange&&!clanCrisisExchangeEnabled(st.world))||(npcCrisisCollector&&!npcCrisisCollectorEnabled(st.world))||(npcCrisisEmployment&&!npcCrisisEmploymentEnabled(st.world)),representationChange=wideEncoding&&!wideLedgerEnabled(st.world);if(!behaviorChange&&!representationChange)return st;if(behaviorChange&&activeSlotIds(st.world).some(k=>st.pending[k]))return null;return {...st,world:adopt(clone(st.world),st.revision)};}
 function recordFields(slot){return featureRegistry.recordFields([...(dynasty?['dynasty']:[]),...(livelihood?['livelihood']:[]),...(civic?['civic']:[]),...(wideEncoding?['wideLedger']:[]),...(creativeEnabled?['creative']:[]),...(cultureEnabled?['culturePractice']:[]),...(regional?['regional']:[]),...(npcAmbitions?['npcAmbitions']:[]),...(mystery?['mystery']:[]),...(clans?['clans']:[]),...(castEnabled?['cast']:[]),...(geopolitics?['geopolitics']:[]),...(clanSuccession?['clanSuccession']:[]),...(clanMission?['clanMission']:[]),...(civicMerit?['civicMerit']:[]),...(regionalMerit?['regionalMerit']:[]),...(seriesEnabled?['rivalrySeries']:[]),...(npcRecovery?['npcRecovery']:[]),...(npcLivelihoodResilience?['npcLivelihoodResilience']:[]),...(clanCrisisExchange?['clanCrisisExchange']:[]),...(npcCrisisCollector?['npcCrisisCollector']:[]),...(npcCrisisEmployment?['npcCrisisEmployment']:[])],slot,legacyCivic)??{actionSchema:integrated?7:6};}
 const index=new Map(st.journal.map(r=>[r.requestId,r]));
 function currentActor(slot){if(!allSlotIds(st.world).includes(slot))throw Error('Unknown protagonist slot.');return actorForSlot(st.world,slot);}
 function ownsRecord(record,slot,aid,includeTransition=false){
  if(recordHasDynasty(record))return record.slot===slot&&(record.actor===aid||includeTransition&&record.action.kind==='continue-lineage'&&record.action.target===aid);
  return record?.actor===aid&&aid===slot;
 }
 function lastCommitted(slot){
  const aid=currentActor(slot),r=st.journal.findLast(v=>ownsRecord(v,slot,aid,true));if(!r)return null;
  const {requestId,action,expectedRevision,receipt}=r;return clone({requestId,action,expectedRevision,receipt});
 }
 function actorHistory(slot,options={}){
  const aid=currentActor(slot);
  if(!activeSlotIds(st.world).includes(slot))throw Error('Released cast viewpoint.');
  if(!rec(options)||Object.keys(options).some(k=>k!=='limit'))throw Error('Invalid actor history options.');
  const limit=Object.hasOwn(options,'limit')?options.limit:512;if(!integer(limit,1,512))throw Error('Actor history limit must be 1..512.');
  // Controller history is intentionally scoped to the current immutable person,
  // not the lineage. A takeover record belongs to its old actor and is not a
  // new person's strategic activity; lastCommitted handles its special ACK.
  const decisions=[],generation=st.world.controlSlots?.slots?.[slot]?.history.at(-1),from=generation?.previous?generation.revision:0;
  for(let i=st.journal.length-1;i>=from&&decisions.length<limit;i--){const r=st.journal[i];if(!ownsRecord(r,slot,aid)||isMetaAction(r.action))continue;
   const {requestId,action,expectedRevision,receipt}=r;
   if(receipt?.actor!==aid||receipt.queued?.kind!==action.kind||!Array.isArray(receipt.completedOwn)||receipt.completedOwn.some(o=>o.actor!==aid))throw Error('Invalid actor history receipt source.');
   decisions.push({requestId,action,expectedRevision,receipt});
  }
  const outcomes=[];
  for(let i=st.outcomes[slot].length-1;i>=0&&outcomes.length<limit;i--){const o=st.outcomes[slot][i];if(o.actor!==aid||isMetaAction(o))continue;
   const source=index.get(o.requestId);if(!ownsRecord(source,slot,aid)||source.action.kind!==o.kind||!integer(o.endDay,0,st.world.day))throw Error('Invalid actor history outcome source.');
   outcomes.push(o);
  }
  const assets=Object.values(st.world.enterprise?.workshops??{}).filter(w=>w.owner===aid).sort((a,b)=>a.openedAt-b.openedAt||(a.id<b.id?-1:a.id>b.id?1:0)).slice(-limit).map(({id,site,openedAt})=>({id,site,openedAt}));
  return clone({actor:aid,revision:st.revision,day:st.world.day,decisions:decisions.reverse(),outcomes:outcomes.reverse(),assets});
 }
 function controller(slot){
  if(!allSlotIds(st.world).includes(slot))throw Error('Unknown protagonist slot.');
  const current=()=>actorForSlot(st.world,slot);
  function evaluate(shadow,x){if(!activeSlotIds(shadow.world).includes(slot))return fail('Released cast viewpoint.');if(seriesBlocks(shadow,current(),x))return fail('Série ativa requer rodada própria ou retirada explícita.');if(isCastAction(x))return castEnabled?prepareCast(shadow.world,slot,x,shadow.pending):fail('Elenco exige adoção explícita.');if(MISSION_KINDS.includes(x?.kind)&&!clanMission)return fail('Ative missão institucional explicitamente.');if(CLAN_KINDS.includes(x?.kind)&&!clans||REGIONAL_KINDS.includes(x?.kind)&&!regional)return fail('Ative regras regionais/de clã explicitamente.');if(CIVIC_KINDS.includes(x?.kind)&&!civic)return fail("Ative regras cívicas explicitamente.");
   if(isLineageAction(x))return !dynasty?fail('Continuidade dinástica exige modo explicitamente adotado.'):x.kind==='continue-lineage'?eligibleSuccessor(shadow.world,slot,x.target,shadow.pending):eligibleRetirement(shadow.world,slot,shadow.pending);
   return prepare(shadow,current(),x);
  }
  function commit(d,r,receipt){d.stateHash=digest(d);r.stateHash=d.stateHash;r.recordHash=hash(r);d.journal.push(r);
   if(!validState(d))return fail('Uncommitted invalid state.');
   let observation;try{observation=activeSlotIds(d.world).includes(slot)?projection(d,slot,integrated,dynasty,livelihood,civic,cultureEnabled,mystery,regional,clans,geopolitics,clanSuccession,clanMission,seriesEnabled):{revision:d.revision,day:d.world.day,needsDecision:false,cast:{slot,status:'released'}};}catch(e){return fail('Uncommitted projection: '+e.message);}
   st=d;index.set(r.requestId,r);return {ok:true,receipt:clone(receipt),observation};
  }
  return {
   view:()=>{if(!activeSlotIds(st.world).includes(slot))throw Error('Released cast viewpoint.');return projection(st,slot,integrated,dynasty,livelihood,civic,cultureEnabled,mystery,regional,clans,geopolitics,clanSuccession,clanMission,seriesEnabled);},
   preview:x=>{if(st.pending[slot])return fail('Task already queued.');const shadow=adoptionPreview();return shadow?clone(evaluate(shadow,x)):fail('Migração exige ambas trajetórias sem tarefas antigas pendentes.')},
   submit:(x,rev,requestId)=>{
    if(!str(requestId)||requestId.startsWith('#routine:')||!validAction(x))return fail('Invalid request/action.');
    const aid=current(),prior=index.get(requestId);
    if(prior){
     const sameActor=prior.actor===aid,ownTransition=recordHasDynasty(prior)&&prior.slot===slot&&prior.action.kind==='continue-lineage'&&prior.action.target===aid;
     if(!(sameActor||ownTransition)||prior.expectedRevision!==rev||!eq(prior.action,x))return fail('Conflicting request ID.');
     return {ok:true,replayed:true,receipt:clone(prior.receipt)};
    }
    if(!activeSlotIds(st.world).includes(slot)||rev!==st.revision||st.pending[slot])return fail('Stale revision or busy protagonist.');
    const shadow=adoptionPreview();if(!shadow)return fail('Migração exige ambas trajetórias sem tarefas antigas pendentes.');
    if(npcAmbitionsEnabled(shadow.world)&&requestId.startsWith(shadow.world.society.npcAmbitions.prefix))return fail('Request ID namespace reserved for world NPCs.');const pre=evaluate(shadow,x);if(!pre.ok||!isMetaAction(x)&&!integer(pre.duration,1,36500))return fail(pre.reason??'Invalid duration.');
    // Keep historical entries immutable; only new body cloned.
    const {journal,...body}=st,d={...cloneTransactionBody(body),journal:[...journal]},s=adopt(d.world,d.revision),a=s.actors[aid];
    if(isCastAction(x)){
     const day=s.day,outcome=applyCast(s,slot,x,d.revision+1,d.pending,d.outcomes);if(!outcome.ok)return outcome;
     if(x.kind==='release-cast'){try{advancePending(d);reconcileLocality(s);}catch(e){return fail('Uncommitted release continuation: '+e.message);}}
     d.revision++;const entry={actor:aid,requestId,kind:x.kind,startDay:day,endDay:day,...outcome};d.outcomes[slot].push(entry);
     const receipt={actor:aid,slot,revision:d.revision,day:s.day,queued:{kind:x.kind,duration:0,startDay:day},completedOwn:[entry]};
     return commit(d,{...recordFields(slot),actor:aid,requestId,expectedRevision:rev,action:clone(x),receipt:clone(receipt),previousHash:journal.at(-1)?.recordHash??d.initialHash},receipt);
    }
    if(x.kind==='retire-lineage'){
     const day=s.day,outcome=retireLineage(s,slot,d.revision+1,d.pending);if(!outcome.ok)return outcome;
     // This is a meta decision, not a new world task. Only previously
     // authorized commitments may now progress. Their outcomes belong to
     // the surviving controllers, never to the retired player's receipt.
     try{advancePending(d);reconcileLocality(s);}catch(e){return fail('Uncommitted continuation: '+e.message);}
     d.revision++;const entry={actor:aid,requestId,kind:x.kind,startDay:day,endDay:day,...outcome};d.outcomes[slot].push(entry);
     const receipt={actor:aid,slot,revision:d.revision,day:s.day,queued:{kind:x.kind,duration:0,startDay:day},completedOwn:[entry]};
     return commit(d,{...recordFields(slot),actor:aid,requestId,expectedRevision:rev,action:clone(x),receipt:clone(receipt),previousHash:journal.at(-1)?.recordHash??d.initialHash},receipt);
    }
    if(x.kind==='continue-lineage'){
     const outcome=adoptSuccessor(s,slot,x.target,d.revision+1,d.pending);if(!outcome.ok)return outcome;
     // Explicit player/meta transition. Neither physical time nor resources
     // change, and the successor's own prior inventory/skills/title stay intact.
     d.revision++;const entry={actor:x.target,requestId,kind:x.kind,startDay:s.day,endDay:s.day,...outcome};d.outcomes[slot].push(entry);
     const receipt={actor:aid,slot,revision:d.revision,day:s.day,queued:{kind:x.kind,duration:0,startDay:s.day},completedOwn:[entry]};
     return commit(d,{...recordFields(slot),actor:aid,requestId,expectedRevision:rev,action:clone(x),receipt:clone(receipt),previousHash:journal.at(-1)?.recordHash??d.initialHash},receipt);
    }
    const t={actor:aid,requestId,action:clone(x),prepared:clone(pre),startDay:s.day,dueDay:s.day+pre.duration,duration:pre.duration};
    d.pending[slot]=t;if(x.kind==='routine'){t.steps=[];t.current=routineStage(t,pre.step,s.day);t.dueDay=t.current.dueDay;}
    if(x.kind==='travel')a.travel={routeId:pre.routeId,kind:pre.routeKind,from:pre.from,to:pre.to,fromSite:pre.fromSite,toSite:pre.toSite,departedAt:s.day,arrivesAt:t.dueDay};
    let completed;try{if(x.kind==='travel'&&pre.gatePassage){beginLogisticsTravel(s,aid,pre);if(s.geopolitics)beginGeoCrossing(s,aid,pre,requestId);}completed=advancePending(d);reconcileLocality(s);}catch(e){return fail('Uncommitted transition: '+e.message);}
    d.revision++;
    const receipt={actor:aid,...(dynasty?{slot}:{}),revision:d.revision,day:s.day,queued:{kind:x.kind,duration:t.duration,startDay:t.startDay,...(x.kind==='routine'?{plannedSteps:x.repeat,estimatedMaxDays:pre.estimatedMaxDays}: {})},completedOwn:completed.filter(c=>c.actor===aid)};
    return commit(d,{...recordFields(slot),actor:aid,requestId,expectedRevision:rev,action:clone(x),receipt:clone(receipt),previousHash:journal.at(-1)?.recordHash??d.initialHash},receipt);
   }
  }
 }
 // Validate bytes after initialization, never convert a historical save implicitly.
 if(saveJSON!==undefined&&!canonicalJSONEquals(st,saveJSON))throw Error('Save JSON is not canonical.');
 return {controller,summary:()=>({seed:st.world.seed,genre:st.world.genreProfile?.id??'xianxia',revision:st.revision,day:st.world.day,year:Math.floor(st.world.day/365),worlds:Object.keys(st.world.worlds).length,polities:Object.keys(st.world.polities).length,regions:Object.keys(st.world.regions).length,sites:Object.keys(st.world.locality?.sites??{}).length,population:populationTotal(st.world),...(wideLedgerEnabled(st.world)?{ledgerEncoding:'wide-v1'}:{}),actors:activeSlotIds(st.world).map(k=>{const actorId=actorForSlot(st.world,k);return {id:k,...(dynasty?{actorId}:{}),alive:st.world.actors[actorId].alive,pending:!!st.pending[k]};})}),save:()=>clone(st),saveJSON:()=>JSON.stringify(st),lastCommitted,actorHistory,castSummary:()=>clone(castSummary(st.world,st.pending))};
}
export function simulateHorizon({seed=20270103,years=100,genre,wideLedger=false}={}){
 if(typeof culturePractice!=='boolean')throw TypeError('Explicit culturePractice must be boolean.');
 if(typeof creative!=='boolean')throw TypeError('Explicit creative must be boolean.');
 if(typeof wideLedger!=='boolean')throw TypeError('Explicit wideLedger must be boolean.');
 if(!integer(years,1,500))throw Error('Bounded benchmark years 1..500.');
 let s=createWorld({seed,...(genre===undefined?{}:{genre})});initLocality(s);initSociety(s);initProgression(s);initEnterprise(s);initTechnique(s);initGathering(s);initGenre(s,genre??s.genreProfile?.id);if(wideLedger)adoptWideLedger(s,0);const initialMetrics=clone(s.metrics),initial=totals(s),populationInitial=populationTotal(s),t=performance.now();advanceWorld(s,365*years,{onDay:v=>{tickSociety(v,1,{deferLocality:true});tickProgression(v);tickEnterprise(v);tickTechnique(v)}});
 if(!validateWorld(s)||!validateLocality(s)||!validateSociety(s)||!validateProgression(s)||!validateEnterprise(s)||!validateTechnique(s)||!validateGather(s)||!validateGenre(s))throw Error('Invalid world after horizon.');
 const final=totals(s),populationFinal=populationTotal(s);const resourceLedger=Object.fromEntries(Object.keys(initial).map(k=>[k,BigInt(final[k])-BigInt(initial[k])===resourceLedgerDelta(initialMetrics,s.metrics,k)]));
 return {seed,years,day:s.day,populationInitial,populationFinal,populationLedger:BigInt(populationFinal)-BigInt(populationInitial)===populationLedgerDelta(initialMetrics,s.metrics),resourceLedger,namedActors:Object.keys(s.actors).length,institutions:Object.keys(s.society.institutions).length,retainedEvents:s.events.length,archive:s.archive,elapsedMs:performance.now()-t,rssBytes:process.memoryUsage().rss,saveBytes:Buffer.byteLength(JSON.stringify(s)),worlds:Object.keys(s.worlds).length,polities:Object.keys(s.polities).length,regions:Object.keys(s.regions).length,sites:Object.keys(s.locality?.sites??{}).length,initial,final,metrics:s.metrics,world:s};
}
