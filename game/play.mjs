import { createInterface } from 'node:readline';
import { homedir } from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { createAdapter } from './engine/transport.mjs';
import { Session, grammar } from './session.mjs';
import { help, scene, journal, result, safeLine, outcome, formatPlan } from './presentation.mjs';
import { narrativeSelection, renderNarrative, creativeFlavor, renderFlavor } from './master-narrative.mjs';
import { openStore } from './store.mjs';
import { validateScenario, scenarioPremise } from './scenario.mjs';
import { chooseRivalAction, reconstructRivalMemory } from './rival-planner.mjs';
import { chooseRivalWithSeries } from './series-rival-response.mjs';

const usage=`Cultivação — RPG textual de mundo persistente
node game/play.mjs [--save /absolute/save.sqlite] [--seed 20270103]
  [--genre xianxia|xuanhuan] [--prologue-years 16] [--modo solo|dupla|rival|elenco]
  [--actor p|q|cast-000001] [--provider ollama|openai-compatible --url http://127.0.0.1:11434 --model NOME]
  [--dynasty] [--livelihood] [--civic] [--regional] [--clans] [--geopolitics] [--clan-succession] [--clan-mission] [--civic-merit] [--regional-merit] [--rivalry-series] [--wide-ledger] [--cast] [--creative] [--culture-practice] [--mystery] [--npc-ambitions] [--npc-recovery] [--npc-livelihood-resilience] [--clan-crisis-exchange] [--npc-crisis-collector] [--npc-crisis-employment] [--import-from /absolute/legacy.json] [--new | --resume]
  [--scenario two-great-clans [--scenario-named 128..20000] [--full-simulation]]
  --help
O save padrão é em ~/.local/share/cultivacao/saves/default.sqlite.
Ao abrir/retomar, informe explicitamente --modo solo, dupla, rival ou elenco.
Gênero, seed e prólogo só criam um jogo novo; ao retomar o motor preserva
a partida existente. Não use o mesmo save em outra partida.
--dynasty habilita sucessão explícita; --livelihood habilita recuperação da casa e sustento do mentor.
--geopolitics habilita credenciais, ocorrências, diplomacia e notícias físicas; inclui clãs, região e mandatos.
--rivalry-series habilita confronto ficcional em rodadas, duas escolhas independentes, potencial morte; use dupla, elenco ou rival com esta flag explicitamente em cada sessão.
--regional-merit habilita testemunhas sem vínculo remunerado direto e mérito público regional verificado.
--civic-merit habilita admissão territorial, endossos independentes e comparação de candidaturas.
--clan-mission habilita provisões institucionais locais com despesas registradas.
--clan-succession exige linhagens e clãs; a morte cria vacância e o conselho local decide, não a herança pessoal.
--clans habilita clãs e administração material. --regional inclui coordenação entre sítios.
--civic habilita mandatos locais; combine com ambos --dynasty e --livelihood, ou nenhum.
--clan-crisis-exchange permite venda local limitada em crises, por oficial NPC em serviço; inclui resiliência.
--npc-crisis-collector permite coleta local emergencial com pagamento de água da própria produção; inclui troca de crise.
--npc-crisis-employment permite a adultos qualificados escolher coleta emergencial fora de seu ofício; remuneração de água sem comida só se já alimentado.
--npc-livelihood-resilience permite auxílio parcial real e trabalho alternativo durante crise; inclui recuperação.
--npc-recovery habilita recuperação real e tempo pessoal protegido de NPCs; exige fronteira sem compromissos e inclui NPC ambitions.
--npc-ambitions habilita projetos autônomos dos moradores, junto com linhagem e sustento.
--culture-practice habilita linhagem, sustento e currículos materiais das casas; exige adoção sem compromissos pendentes.
--creative habilita projetos composicionais em oficinas; adoção exige ausência de compromissos pendentes.
--mystery habilita investigações regionais. --wide-ledger habilita contadores cumulativos exatos; somente mudança de representação preserva compromissos pendentes.
--cast habilita elenco manual (até 16 pontos de vista); use --modo elenco.
Partidas já adotadas preservam os recursos. A adoção exige ambos sem compromissos pendentes.
--scenario two-great-clans: origem histórica Xianxia ou --genre xuanhuan, 2 milhões de afiliados em coortes + 10.240 nomeados/clã; 15 módulos históricos por padrão, somente com --new. Padrão dupla; --scenario-named ajusta explicitamente o número nomeado, não as coortes.
--full-simulation: somente nova origem two-great-clans; habilita os 19 módulos atuais, sem alterar saves legados. Use dupla, elenco ou rival.
Modelo externo não é usado automaticamente. Apenas endpoint local explícito.`;
function options(argv){
  const out=Object.create(null);
  const allowed=['--save','--seed','--genre','--prologue-years','--modo','--actor','--provider','--url','--model','--import-from','--scenario','--scenario-named'];
  for(let i=0;i<argv.length;){
    if(['--new','--resume','--dynasty','--livelihood','--civic','--regional','--clans','--geopolitics','--clan-succession','--clan-mission','--civic-merit','--regional-merit','--rivalry-series','--wide-ledger','--cast','--creative','--culture-practice','--mystery','--npc-ambitions','--npc-recovery','--npc-livelihood-resilience','--clan-crisis-exchange','--npc-crisis-collector','--npc-crisis-employment','--full-simulation'].includes(argv[i])){if(Object.hasOwn(out,argv[i]))throw Error('Flag repetida.');out[argv[i++]]=true;continue;}
    if(!allowed.includes(argv[i])||typeof argv[i+1]!=='string'||argv[i+1].startsWith('--')||Object.hasOwn(out,argv[i]))throw Error('Parâmetros inválidos. Use --help.');
    out[argv[i]]=argv[i+1];i+=2;
  }
  if(out['--new']&&out['--resume'])throw Error('Escolha criar ou retomar, não ambos.');
  if(out['--seed']!==undefined&&!/^\d+$/.test(out['--seed']))throw Error('Seed deve ser inteiro não negativo.');
  if(out['--prologue-years']!==undefined&&!/^\d+$/.test(out['--prologue-years']))throw Error('Prólogo deve ser inteiro não negativo.');
  for(const k of ['--seed','--prologue-years'])if(out[k]!==undefined&&!Number.isSafeInteger(Number(out[k])))throw Error('Número fora do limite.');
  if(out['--scenario-named']!==undefined&&!/^\d+$/.test(out['--scenario-named']))throw Error('--scenario-named exige inteiro.');
  return out;
}
function output(s){process.stdout.write(String(s).split('\n').map(safeLine).join('\n')+'\n')}
async function main(){
  const argv=process.argv.slice(2);
  if(argv.length===1&&argv[0]==='--help'){output(usage);return}
  const opts=options(argv),scenarioSpec=validateScenario({scenario:opts['--scenario'],fullSimulation:opts['--full-simulation']??false,scenarioNamed:opts['--scenario-named']===undefined?undefined:Number(opts['--scenario-named']),createOnly:opts['--new'],resumeOnly:opts['--resume'],seed:opts['--seed'],prologueYears:opts['--prologue-years'],genre:opts['--genre'],importFrom:opts['--import-from']}),playerMode=opts['--modo']??(scenarioSpec?'dupla':'solo'),actor=opts['--actor']??'p';
  if(!opts['--new']&&!Object.hasOwn(opts,'--modo'))throw Error('Ao abrir ou retomar uma campanha, informe explicitamente --modo solo, dupla, rival ou elenco. Para nova partida, use --new.');
  if(!['solo','dupla','rival','elenco'].includes(playerMode)||!(playerMode==='elenco'?['p','q'].includes(actor)||/^cast-[0-9]{6}$/.test(actor):['p','q'].includes(actor))||!['dupla','elenco'].includes(playerMode)&&actor!=='p')throw Error('Modo ou ator inválido.');
  if(opts['--new']&&!opts['--import-from']&&!['p','q'].includes(actor))throw Error('Uma nova origem ainda não possui pontos de vista convidados.');
  if((opts['--rivalry-series']||scenarioSpec?.fullSimulation)&&!['dupla','elenco','rival'].includes(playerMode))throw Error('Séries exigem escolhas independentes: use --modo dupla, elenco ou rival com esta opção explícita.');
  if(!scenarioSpec&&(opts['--cast']&&playerMode!=='elenco'||opts['--new']&&playerMode==='elenco'&&!opts['--cast']))throw Error('Elenco novo/adotado exige --modo elenco --cast explicitamente.');
  if(!scenarioSpec&&!(opts['--npc-ambitions']||opts['--npc-recovery']||opts['--npc-livelihood-resilience']||opts['--clan-crisis-exchange']||opts['--npc-crisis-collector']||opts['--npc-crisis-employment'])&&(opts['--civic']||opts['--regional']||opts['--clans']||opts['--clan-mission']||opts['--civic-merit']||opts['--regional-merit']||opts['--geopolitics'])&&Boolean(opts['--dynasty'])!==Boolean(opts['--livelihood']))throw Error('Combine --civic com os dois --dynasty e --livelihood, ou com nenhum.');
  const providers=['--provider','--url','--model'], useModel=providers.some(k=>opts[k]!==undefined);
  if(useModel&&!providers.every(k=>typeof opts[k]==='string'&&opts[k]))throw Error('Informe provedor, URL e modelo explicitamente.');
  const model=useModel?createAdapter({provider:opts['--provider'],baseUrl:opts['--url'],model:opts['--model'],structured:false,maxInputBytes:262144,timeoutMs:120000}):null;
  const home=path.join(homedir(),'.local','share','cultivacao','saves'), save=opts['--save']??path.join(home,'default.sqlite');
  if(!path.isAbsolute(save))throw Error('O local do save deve ser absoluto.');
  if(!opts['--save'])await fs.mkdir(home,{recursive:true,mode:0o700});
  if(scenarioSpec)output(scenarioPremise(scenarioSpec)+'\nPreparando a gravação no local privado...');
  else output(opts['--resume']?'Abrindo campanha existente...':'Abrindo campanha; uma nova origem simula a história de seu mundo e pode demorar.');
  const store=await openStore({path:save,...(scenarioSpec?{scenario:scenarioSpec.name,scenarioNamed:scenarioSpec.named,fullSimulation:scenarioSpec.fullSimulation??false}:{}),...(opts['--seed']!==undefined?{seed:Number(opts['--seed'])}:{}),...(opts['--prologue-years']!==undefined?{prologueYears:Number(opts['--prologue-years'])}:{}),...(opts['--genre']?{genre:opts['--genre']}:{}),...(opts['--import-from']?{importFrom:opts['--import-from']}:{}),ruleset:(opts['--npc-ambitions']||opts['--npc-recovery']||opts['--npc-livelihood-resilience']||opts['--clan-crisis-exchange']||opts['--npc-crisis-collector']||opts['--npc-crisis-employment'])?(opts['--civic']?'dynasty-livelihood-civic-npc-v1':'dynasty-livelihood-npc-v1'):opts['--civic']?(opts['--dynasty']?'dynasty-livelihood-civic-v1':'integrated-civic-v1'):opts['--livelihood']?(opts['--dynasty']?'dynasty-livelihood-v1':'integrated-livelihood-v1'):(opts['--dynasty']?'dynasty':'integrated'),wideLedger:opts['--wide-ledger']??false,cast:opts['--cast']??false,creative:opts['--creative']??false,culturePractice:opts['--culture-practice']??false,mystery:opts['--mystery']??false,regional:opts['--regional']??false,clans:opts['--clans']??false,geopolitics:opts['--geopolitics']??false,clanSuccession:opts['--clan-succession']??false,clanMission:opts['--clan-mission']??false,civicMerit:opts['--civic-merit']??false,regionalMerit:opts['--regional-merit']??false,rivalrySeries:opts['--rivalry-series']??false,npcRecovery:opts['--npc-recovery']??false,npcLivelihoodResilience:opts['--npc-livelihood-resilience']??false,clanCrisisExchange:opts['--clan-crisis-exchange']??false,npcCrisisCollector:opts['--npc-crisis-collector']??false,npcCrisisEmployment:opts['--npc-crisis-employment']??false,createOnly:opts['--new']??false,resumeOnly:opts['--resume']??false});
  try{
    if(scenarioSpec)output('Origem histórica gravada.');
    const castRows=store.castSummary?.();
    const rivalSeries=playerMode==='rival'&&(opts['--rivalry-series']===true||scenarioSpec?.fullSimulation===true);
    if(!['dupla','elenco'].includes(playerMode)&&!rivalSeries){const v=store.view(actor);if((v.rivalrySeries??[]).some(m=>m.status==='active')||v.pending?.action?.kind==='rivalry-series-round')throw Error('Série ativa ou rodada pendente: retome em modo dupla, elenco, ou rival com --rivalry-series explícito para cada decisão independente.');}
    if(playerMode!=='elenco'&&castRows?.some(x=>x.slot.startsWith('cast-')&&x.status==='active'&&x.alive))throw Error('Este save possui elenco convidado ativo. Retome explicitamente com --modo elenco.');
    if(playerMode==='elenco'&&!castRows&&!opts['--cast'])throw Error('Adote elenco explicitamente com --cast.');
    if(playerMode==='elenco'&&castRows&&!castRows.some(r=>r.slot===actor&&r.status!=='released'))throw Error('Ponto de vista não selecionado ou liberado.');
    const castQueue=()=>{const rows=store.castSummary?.()??['p','q'].map(slot=>{const v=store.view(slot);return {slot,actor:v.world.actor.id,name:v.world.actor.name,status:'active',alive:v.world.actor.alive,pending:!!v.pending,...(v.pending?{commitment:{kind:v.pending.action.kind,dueDay:v.pending.dueDay}}:{})}});return ['ELENCO — painel administrativo do jogador (não é conhecimento dos personagens)',...rows.map(r=>r.slot+' | '+r.name+' ['+r.actor+'] | '+(r.status!=='active'?(r.status==='released'?'liberado':'aposentado'):r.alive===false?'falecido':r.pending?'compromisso '+r.commitment?.kind+' até dia '+r.commitment?.dueDay:'aguarda decisão'))].join('\n');};
    const rival=playerMode==='rival'?{choose:rivalSeries?chooseRivalWithSeries:chooseRivalAction,reconstruct:reconstructRivalMemory,allowSeries:rivalSeries,usesOwnHistory:true}:null;
    const session=new Session(store,{mode:playerMode==='rival'?'solo':playerMode,actor,model,...(rival?{rival}:{})});
    output('CULTIVAÇÃO\n'+(model?'Interpretador: IA local explícita.':'Interpretador: frases e sequências offline (sem IA).')+'\n'+(playerMode==='rival'?'Rival: segundo protagonista toma decisões estratégicas próprias por política determinística, somente pela sua projeção e histórico; não recebe seus planos privados. Líderes de grandes clãs também consideram deveres materiais, licenças e diplomacia. Não iniciam duelos automaticamente. '+(rivalSeries?'Séries: autorização explícita nesta sessão; o rival pode recusar ou retirar-se. ':'')+'O mundo, compromissos e recursos são os do motor.':playerMode==='elenco'?'Elenco: cada ponto de vista autoriza sua própria decisão; relógio aguarda todos os vivos selecionados. :elenco mostra fila administrativa.':playerMode==='solo'?'Solo: segundo protagonista é sustentado por uma política simples, não por uma IA estratégica. O mundo e os recursos são os do motor.':'Dupla: cada sessão exibe somente a projeção do protagonista selecionado; troca manual no mesmo aparelho.')+'\nDigite :ajuda para exemplos.\n'+scene(await session.view()));
    if(typeof store.lastCommitted==='function'){
      const last=await store.lastCommitted(actor);
      if(last)output('Última decisão própria registrada: '+JSON.stringify(last.action)+', revisão '+last.receipt.revision+'. Use :ultimo para detalhes.');
    }
    const rl=createInterface({input:process.stdin,output:process.stdout,terminal:process.stdin.isTTY});
    const prompt=()=>{if(process.stdin.isTTY)process.stdout.write(session.actor+'> ')};
    try{prompt();for await(const raw of rl){
      const text=raw.trim();
      if(!text){prompt();continue}
      if(text===':sair')break;
      try{
        if(text===':ajuda')output(help);
        else if(text===':acoes')output(grammar);
        else if(playerMode==='elenco'&&text===':elenco')output(castQueue());
        else if(playerMode==='elenco'&&/^:observar (?:[pq]|cast-[0-9]{6})$/.test(text)){
          output('OBSERVAÇÃO ADMINISTRATIVA — sem trocar ou autorizar');output(scene(await store.view(text.split(' ')[1])));
        }
        else if(playerMode==='elenco'&&(text===':liberar'||text.startsWith(':controlar '))){
          const r=await session.propose(text===':liberar'?'liberar ponto de vista':'controlar '+text.slice(11));output(result(r,r.status==='proposta'?await session.view():undefined));
        }
        else if(text===':ver'||text===':cena')output(scene(await session.view()));
        else if(text===':plano')output(formatPlan(session.planInfo(),await session.view()));
        else if(text===':proximo'){const r=await session.nextPlan();output(result(r,await session.view()))}
        else if(text===':historia'||text.startsWith(':historia ')){
          const v=await session.view(),query=text.slice(':historia'.length).trim();
          output(renderNarrative(await narrativeSelection(v,outcome,{query,model})));
        }
        else if(text===':narrar'||text.startsWith(':narrar ')){
          const tail=text.slice(':narrar'.length).trim(),style=tail==='fala'||tail.startsWith('fala ')?'dialogue':'atmosphere';
          const query=style==='dialogue'?tail.slice('fala'.length).trim():tail;
          const v=await session.view(),h=await narrativeSelection(v,outcome,{query,model});
          output(renderNarrative(h));output(renderFlavor(await creativeFlavor(v,h,{model,style,formatOutcome:outcome})));
        }
        else if(text===':ficha')output(JSON.stringify((await session.view()).world.actor,null,2));
        else if(text===':ultimo')output(JSON.stringify(await store.lastCommitted(session.actor),null,2));
        else if(text===':diario')output(journal(await session.view()));
        else if(text===':detalhes')output(JSON.stringify(await session.view(),null,2));
        else if(text===':cancelar'){session.cancel();output('Proposta cancelada. Nenhum dia avançado.')}
        else if(text===':continuar'){const r=await session.continueSolo();output(result({status:'continuação',...r},await session.view()))}
        else if(/^:ator (?:[pq]|cast-[0-9]{6})$/.test(text)){session.switchActor(text.split(' ')[1]);output(scene(await session.view()))}
        else if(['SIM','AUTORIZO ROTINA','CONTINUAR LINHAGEM','ENCERRAR LINHAGEM','ADICIONAR AO ELENCO','LIBERAR DO ELENCO'].includes(text)){
          const r=await session.confirm(text);let view;try{view=await session.view()}catch{}
          output(result(r,view));if(playerMode==='elenco'&&['salvo','recuperado'].includes(r.status))output(castQueue());
        }
        else if(text.startsWith(':')&&!/^:a[cç][aã]o?\s+/iu.test(text))output('Comando desconhecido. Digite :ajuda. Nenhuma ação executada.');
        else {const r=await session.propose(text);output(result(r,r.status==='proposta'?await session.view():undefined));}
      }catch(err){output('Não confirmado: '+(err?.message??'erro')+'. Consulte :ver para o estado atual.')}
      prompt();
    }}finally{rl.close()}
  }finally{await store.close()}
}
main().catch(e=>{console.error(safeLine(e.message));process.exitCode=1});
