/** Trusted built-in genesis recipes. No player save, external data or second authority. */
import {makeMacroWorld} from './fixtures/macro-scenario.mjs';
import {createCampaign} from './engine/integral-engine.mjs';

export const GREAT_CLANS='two-great-clans';
export const GREAT_CLANS_DEFAULT_NAMED=10240;
export const GREAT_CLANS_AFFILIATES=2_000_000;
export function validateScenario({scenario,scenarioNamed,fullSimulation=false,createOnly,resumeOnly,seed,prologueYears,genre,importFrom}){
 if(typeof fullSimulation!=='boolean')throw Error('--full-simulation exige opção booleana explícita.');
 if(scenario===undefined){if(fullSimulation)throw Error('--full-simulation exige --new --scenario two-great-clans.');if(scenarioNamed!==undefined)throw Error('--scenario-named exige --scenario two-great-clans.');return null;}
 if(scenario!==GREAT_CLANS)throw Error('Cenário desconhecido; use --scenario two-great-clans.');
 if(!createOnly||resumeOnly||importFrom!==undefined)throw Error('O cenário histórico exige --new, sem --resume ou --import-from.');
 if(seed!==undefined||prologueYears!==undefined||genre!==undefined&&!['xianxia','xuanhuan'].includes(genre))throw Error('Cenário histórico tem seed fixo e prólogo próprio; não aceita --seed, --prologue-years ou gênero desconhecido.');
 const named=scenarioNamed??GREAT_CLANS_DEFAULT_NAMED;
 if(!Number.isSafeInteger(named)||named<128||named>20000)throw Error('--scenario-named exige inteiro de 128 a 20000.');
 return Object.freeze({name:GREAT_CLANS,named,affiliates:GREAT_CLANS_AFFILIATES,genre:genre??'xianxia',...(fullSimulation?{fullSimulation:true}:{})});
}
export function createScenario(spec,{regionalMerit=false,rivalrySeries=false,npcRecovery=false,npcLivelihoodResilience=false,clanCrisisExchange=false,npcCrisisCollector=false,npcCrisisEmployment=false}={}){
 if(spec.fullSimulation!==undefined&&typeof spec.fullSimulation!=='boolean')throw Error('Perfil integral deve ser booleano explícito.');
 if(spec.fullSimulation===true){regionalMerit=true;rivalrySeries=true;npcRecovery=true;npcLivelihoodResilience=true;}
 const {world}=makeMacroWorld({namedPerClan:spec.named,targetAffiliates:spec.affiliates,genre:spec.genre});
 return createCampaign({world,prologueYears:0,ruleset:'dynasty-livelihood-civic-npc-v1',wideLedger:true,creative:true,culturePractice:true,mystery:true,regional:true,clans:true,cast:true,geopolitics:true,clanSuccession:true,clanMission:true,civicMerit:true,regionalMerit,rivalrySeries,npcRecovery,npcLivelihoodResilience,clanCrisisExchange,npcCrisisCollector,npcCrisisEmployment});
}
export function scenarioPremise(spec){return [
 'CENÁRIO HISTÓRICO PREPARADO — Dois grandes clãs ('+(spec.genre==='xuanhuan'?'Xuanhuan':'Xianxia')+')',
 ...(spec.genre==='xuanhuan'?['Casas de forjas e ligas de ressonância material: veios, matrizes e pactos experimentais, não a prática sazonal Xianxia.']:[]),
 ...(spec.fullSimulation===true?['Perfil integral: 19 módulos atuais habilitados na origem, incluindo mérito regional, séries voluntárias, recuperação e resiliência de sustento dos NPCs. Isso não garante sobrevivência ou vitória.']:[]),
 'Dia 0: dois patriarcas veteranos de clãs distantes, em mundos distintos; poder e relações iniciais são premissas, não conquistas de uma campanha anterior.',
 'Cada clã: '+spec.affiliates.toLocaleString('pt-BR')+' afiliados em coortes agregadas + '+spec.named.toLocaleString('pt-BR')+' membros nomeados individualmente = '+(spec.affiliates+spec.named).toLocaleString('pt-BR')+' afiliados ao todo; 32 territórios de pavilhões licenciados em dois governos locais, não propriedade soberana.',
 'Rivalidade histórica, nenhuma viagem instantânea, nenhuma guerra automática. A partir daqui pessoas, estoques, permissões, tempo e consequências são reais no motor.',
 'A criação e cada compromisso podem ser pesados nesta escala; aguarde confirmação de gravação antes de sair.'
].join('\n');}
