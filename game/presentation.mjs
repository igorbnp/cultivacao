// Rendering is read-only: no prose below invents NPC speech, intent, or effects.
import {knownName} from './master-narrative.mjs';
import {geoSceneHint,geoObservation,geoActionLabel,geoOutcome,geoPreviewText,restrictionText,rivalryObservation} from './geopolitical-presentation.mjs';
const resourceNames={food:'comida',water:'água',coin:'moedas',materials:'materiais',essence:'essência'};
const resourceLine=inventory=>Object.entries(inventory??{}).map(([kind,n])=>`${resourceNames[kind]??kind}: ${n}`).join(' | ');
const stripControls=s=>s.replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/gu,' ');
const stringify=x=>JSON.stringify(x,null,2);
const roleNames={artisan:'artesão',farmer:'agricultor',worker:'trabalhador',miner:'mineiro',collector:'aguadeiro',gatherer:'coletor',mentor:'mestre',teacher:'professor',merchant:'mercador',trader:'comerciante',healer:'curandeiro',governor:'regente',cultivator:'cultivador',child:'criança'};
const kindNames={rest:'descanso',work:'trabalho',live:'tempo livre',apprentice:'aprendizado',talk:'conversa',travel:'viagem',seek:'procura',buy:'compra',basket:'abastecimento',cultivate:'cultivo',study:'estudo','take-exam':'exame'};
export const safeLine = s=>stripControls(String(s));
function row(s) {return safeLine(s)}
function section(s,entries){return entries.length?`\n${s}\n`+entries.map(row).join('\n'):''}
function jobName(j){return roleNames[j]??j}
export function scene(v,{compact=false}={}){
  const w=v.world,a=w.actor;
  const title=`DIA ${v.day}  •  ANO ${v.year}  •  ${safeLine(v.genre?.profile?.name??v.genre?.id??'Mundo de cultivo')}`;
  const state=`${a.name} | ${w.age===null?'idade final não registrada':w.age+' anos'} | ${a.alive?'Vivo':'Morto'} | nível ${a.rank} | saúde ${a.hp}/${a.maxHp} | energia ${a.energy}/${a.maxEnergy}`;
  const location=`${w.site?.name??w.region?.name??'Local não projetado'} • ${w.world.name}`;
  const introduction=a.alive?`${a.name} está em ${w.site?.name??w.region?.name??'um local não detalhado'}, no mundo ${w.world?.name??'não identificado'}.`:`A trajetória de ${a.name} terminou; o mundo continua.`;
  const lines=[title,row(introduction),row(state),row(location),row(w.site?.description??''),row(resourceLine(a.inventory)),v.pending?row(`Compromisso em curso: ${kindNames[v.pending.action.kind]??v.pending.action.kind} até o dia ${v.pending.dueDay}.`):v.needsDecision?'Você pode agir.':'Nenhuma decisão disponível.'];
  if(v.dynasty){
   const d=v.dynasty;
   lines.push(row(`LINHAGEM ${d.slot} | geração ${d.generation} | ${({living:'viva','succession-available':'sucessão disponível','line-ended-or-waiting':'sem sucessor disponível',retired:'encerrada'})[d.status]??d.status}`));
   if(d.status==='succession-available')lines.push(row('Descendentes conhecidos disponíveis: '+d.candidates.filter(c=>c.available).map(c=>c.name+' ['+c.id+']').join('; ')+'. Continuar linhagem não transfere posses, nível ou autoridade.'));
   if(['succession-available','line-ended-or-waiting'].includes(d.status))lines.push('Use "ver linhagem" para consultar; "encerrar linhagem" é definitivo.');
  }
  const houseDuty=(v.society?.opportunities?.sectDuties??[]).find(d=>d.member&&d.culturalPractice);if(houseDuty)lines.push(row('Prática da casa: '+houseDuty.culturalPractice.reason+' Currículo: '+houseDuty.culturalPractice.skill+'. Use "ver deveres".'));
  const recovery=v.society?.opportunities?.sectRecovery;if(recovery?.entitlement)lines.push(row('Recuperação da casa: '+recovery.entitlement.remaining+' dia(s) adquiridos; atualmente '+recovery.maxDays+' disponível(is). '+(recovery.eligible?'Digite "pedir recuperação por N dias".':recovery.reason??'')));
  if(v.clanSuccession?.length)lines.push('Sucessão institucional: use "ver sucessão do clã". Designação não transfere título; a herança pessoal é separada.');
  if(v.rivalrySeries?.some(m=>['offered','active'].includes(m.status)))lines.push('Série presencial conhecida: ver séries de rivalidade; cada rodada depende da sua decisão e da outra pessoa. Retirada é possível.');
  if(compact)return lines.join('\n')+geoSceneHint(v)+'\nUse :ver para pessoas e possibilidades no local; :historia para a crônica conhecida.';
  const family=(v.society?.household?.members??[]).map(n=>`  ${n.name} [${n.id}]${n.local?' — presente':''}`);
  const near=(v.society?.localPeople??w.actors??[]).map(n=>`  ${n.name} [${n.id}] — ${jobName(n.role??n.profession)}; vínculo ${n.relation??'desconhecido'}`);
  const work=(v.society?.opportunities?.jobs??[]).map(j=>`  ${jobName(j.profession)} — ${j.daily?.coin??j.coinWage} moedas/dia, ${j.daily?.food??0} comida, ${j.daily?.water??0} água.`);
  const apprentice=(v.society?.opportunities?.apprenticeships??[]).map(j=>`  ${j.name} [${j.mentor}] — ${j.skill}; experiência ${j.progress}/${j.neededDays} dias.`);
  const routes=(w.routes??[]).map(r=>`  ${r.name} [${r.toSite??r.to} | rota ${r.id??'não identificada'}] — ${r.days} dia(s).`+restrictionText(r));
  const institutions=(v.society?.institutions??[]).map(i=>`  ${i.name??i.id} [${i.id}]`);
  return lines.join('\n')+geoSceneHint(v)+section('FAMÍLIA',family)+section('PESSOAS NO LOCAL',near)+section('TRABALHO LOCAL OBSERVADO (requisitos na prévia)',work)+section('APRENDIZADO LOCAL OBSERVADO',apprentice)+section('CAMINHOS',routes)+section('INSTITUIÇÕES CONHECIDAS',institutions)+(v.admissions?'\nAdmissões e compromissos: digite "ver admissões".':'')+(v.socialContinuity?'\nFamília, heranças e memórias: digite "ver família".':'')+(v.governance?'\nPactos e política: digite "ver pactos".':'')+(v.clans?'\nClãs e pavilhões: digite "ver clã".':'')+(v.clanMission?'\nMissões institucionais: digite "ver missões".':'')+(v.regional?'\nCoordenação regional: digite "ver assentos regionais".':'')+(v.civic?'\nMandatos cívicos: digite "ver mandatos".':'')+(v.logistics?'\nPortais e correio: digite "ver portais".':'')+(v.mystery?'\nExploração regional: digite "ver mistérios" ou "investigar ruínas" no centro regional.':'')+(v.creative?'\nProjetos e artefatos próprios: digite "ver projetos".':'');
}
export function journal(view){
 const outcomes=view.recentOutcomes??[];
 return outcomes.length?outcomes.map(o=>outcome(o,view)).join('\n'):'Nenhum resultado recente registrado para este protagonista.';
}
export function outcome(o,view=null){
 const r=o.result??{}, interval=`Dia ${o.startDay}→${o.endDay}`, label=kindNames[o.kind]??o.kind;
 let desc;const political=geoOutcome(r);
 if(!o.ok)desc='Não concluído: '+(o.reason??'motivo não registrado');
 else if(political!==null)desc=political;
 else if(['worked','apprenticed','work-partial'].includes(r.type))desc=`${r.days}/${r.plannedDays} dias realizados. Salário: ${r.wage} moedas. Produção: ${r.production?.resource?String(r.production.amount)+' '+(resourceNames[r.production.resource]??r.production.resource):resourceLine(r.production)}.`+(r.type==='work-partial'?` Interrompido: ${r.reason??'motivo não registrado'}.`:'');

 else if(r.type==='talked'){
   const advice=r.advice??{}, job=advice.localJob, training=advice.apprenticeship;
   desc=`Conversa com ${knownName(view,r.target)}. Você falou sobre: ${r.topic}.`;
   if(r.observedGoals?.length)desc+=' Motivos conhecidos: '+r.observedGoals.join('; ')+'.';
   if(job)desc+=` Conselho registrado: há trabalho de ${jobName(job.profession)}, ${job.daily?.coin??job.coinWage} moedas/dia.`;
   if(training)desc+=` ${training.name} aparece como opção de aprendizado: ${training.progress}/${training.neededDays} dias de experiência; a presença e os meios ainda precisam ser confirmados.`;
   if(advice.sectOpportunities?.length)desc+=` ${advice.sectOpportunities.length} oportunidade(s) de serviço em seita conhecidas.`;
   if(advice.market)desc+=` Preços locais: ${resourceLine(advice.market)}.`;
 }
 else if(r.type==='ruin-survey-empty')desc=`Após ${r.days} dias de investigação, não encontrou vestígios deste tipo de ruína no sítio ${r.site}.`;
 else if(r.type==='ruin-discovered')desc=`Você encontrou vestígios da ruína ${r.case}. ${r.clue.description} Hipóteses compatíveis: ${r.clue.compatible.join(', ')}. Os caminhos ${r.leads.map(l=>l.site+' ('+l.days+' dias)').join(' e ')} levam a possíveis rastros; nenhuma conclusão foi verificada.`;
 else if(r.type==='ruin-trace-inspected'||r.type==='ruin-witness-report')desc=`${r.type==='ruin-trace-inspected'?'Observei diretamente':'Relato atribuído a '+r.clue.witness}: ${r.clue.description} Compatível com: ${r.clue.compatible.join(', ')}. ${r.scope}`;
 else if(r.type==='ruin-hypothesis-tested')desc=`Hipótese ${r.hypothesis}: ${r.status==='verified'?'verificada':r.status==='contradicted'?'contradita':'inconclusiva'}. ${r.scope} Materiais gastos: ${r.materials}.`;
 else if(r.type==='ruin-relic-recovered')desc=`Custódia física recuperada de ${r.case}: ${resourceLine(r.goods)}. O local agora não contém nova relíquia.`;
 else if(r.type==='gate-surveyed')desc=`Levantamento de ${r.gate} concluído no extremo ${r.endpoint}; destino identificado: ${r.destination}. Travessia nominal de ${r.days} dias. Não concedeu licença nem despertou o portal.`;
 else if(r.type==='gate-permit')desc=`Licença de despertar de ${r.gate} registrada até o dia ${r.expiry}. O portal ainda exige ativação física e custos próprios.`;
 else if(r.type==='gate-opened')desc=`Despertar de ${r.gate??'portal'} concluído. Travessia nominal de ${r.days} dias; consulte o ciclo antes de partir, a janela pode estar fechada.`;
 else if(r.type==='arrived')desc=`Chegou a ${knownName(view,r.site)} após ${r.days} dias.`;
 else if(r.type==='cast-enrolled'||r.type==='cast-reactivated')desc='Ponto de vista '+r.slot+' atribuído à pessoa existente '+r.actor+'. Nenhuma posse, autoridade ou população foi criada.';
 else if(r.type==='cast-released')desc='Ponto de vista '+r.slot+' liberado. A pessoa continua no mundo; compromissos autorizados dos outros são preservados.';
 else if(r.type==='lineage-continued')desc='Controle transferido para '+knownName(view,r.actor)+', geração '+r.generation+'. Nenhum nível, posse ou autoridade foi herdado automaticamente.';
 else if(r.type==='lineage-retired')desc='Linhagem encerrada definitivamente no dia '+r.retiredAt+'. O mundo continua; compromissos previamente autorizados do outro protagonista são preservados.';
 else if(r.type==='sect-duty-completed'||r.type==='sect-duty-interrupted')desc=`Dever da seita: ${r.days}/${r.plannedDays} dias; saldo de crédito ${r.creditChange}; prática ${r.practice}; moedas para a casa ${r.treasuryWage}.`+(r.culturalPractice?` Currículo ${r.culturalPractice.skill}; insumos ${r.culturalPractice.materials}; dias de recolhimento ${r.culturalPractice.retreatDays}.`:'')+(r.reason?' Interrompido: '+r.reason:'');
 else if(r.type==='sect-recovered'||r.type==='sect-recovery-partial')desc=`Recuperação da casa: ${r.days}/${r.plannedDays} dia(s); rações ${resourceLine(r.provided)}; custo do tesouro ${r.treasurySpend} moedas; energia ${r.energy}, saúde ${r.hp}. Sem crédito de estudo novo.`+(r.reason?' Interrompido: '+r.reason:'');
 else if(r.type==='recovery-authorized')desc=`Autorização ${r.authorization}, para ${knownName(view,r.actor)}, ${r.days} dia(s), válida até dia ${r.expires}. Nenhuma ração foi distribuída ainda.`;
 else if(r.type==='creative-project-success')desc=`O protótipo ${r.name} foi instalado após ${r.worked} dias e ${resourceLine(r.paid)} consumidos. Qualidade ${r.artifact.quality}; ${r.artifact.initialUses} usos iniciais. Efeitos de produção: ${stringify(r.artifact.effects)}. Avaliação ${r.roll}/${r.chance}.`;
 else if(r.type==='creative-project-failed'||r.type==='creative-project-interrupted')desc=`O projeto ${r.name} ${r.type.endsWith('failed')?'falhou':'foi interrompido'}: ${r.worked}/${r.requested} dias reais, ${resourceLine(r.paid)} consumidos. ${r.reason??''} Nenhum novo artefato instalado.`;
 else if(r.type==='rested')desc=`Descansou ${r.days} dia(s); energia ${r.energy}, saúde ${r.hp}.`;
 else if(r.type==='bought'||r.type==='basket-bought')desc=`Pagou ${r.coin} moedas; comprou ${resourceLine(r.goods)}.`;
 else if(r.type==='sought')desc=`Pessoas encontradas: ${(r.matches??[]).map(m=>m.name+' ['+m.id+']').join(', ')||'nenhuma'}.`;
 else if(r.type==='interrupted'||r.type==='society-interrupted')desc=`Interrompido: ${r.cause??r.reason}.`;

 else if(r.type==='admission-inquired')desc=`A liderança de ${r.institution} informou as condições de ingresso (${r.mode==='periodic'?'cerimônia periódica':r.mode==='sponsored'?'patrocínio':r.mode==='closed'?'ingresso fechado':r.mode}). ${r.reason??''}`+(r.calendar?` Inscrições: dias ${r.calendar.opens} a ${r.calendar.closes}; janela de exames: ${r.calendar.examFrom} a ${r.calendar.examUntil}.`:'');
 else if(r.type==='sponsorship-granted')desc=`Patrocínio concedido por ${knownName(view,r.sponsor)} para ${knownName(view,r.institution)}, estágio ${r.tier}. ${r.reason}.`;
 else if(r.type==='application-filed')desc=`Candidatura ${r.application} registrada. Examinador: ${r.examiner}; comparecimento no dia ${r.examDay}, por ${r.examDuration} dia(s).`;
 else if(r.type==='exam-passed'||r.type==='exam-failed')desc=`Exame ${r.application??''}: ${r.type==='exam-passed'?'aprovado':'reprovado'}; presença registrada em ${r.attendedDays??0} dia(s).`+(r.result?` Avaliação ${r.result.score}; mínimo ${r.result.threshold}.`:'')+(r.reason?' Motivo: '+r.reason:'');
 else if(r.type==='seat-granted')desc=`Vaga ${r.seat} reservada para candidatura ${r.application}. A aceitação do candidato ainda é necessária.`;
 else if(r.type==='seat-declined')desc=`Vaga ${r.seat} recusada. Nenhuma admissão ocorreu.`;
 else if(r.type==='admitted')desc=`Entrou em ${r.institution}, estágio ${r.tier}, pela candidatura ${r.application} e aceitação da vaga ${r.seat}.`;
 else if(r.type==='demonstration-completed'||r.type==='demonstration-interrupted')desc=`Demonstração ${r.type==='demonstration-completed'?'concluída':'interrompida'}: ${r.days} dia(s) praticados diante de ${r.mentor}.`+(r.skill?` Competência: ${r.skill}.`:'')+(r.trust!==undefined?` Vínculo registrado: ${r.trust}.`:'');
 else if(r.type==='mentor-offered')desc=`${knownName(view,r.teacher)} apresentou a oferta ${r.offer}, ${r.days} dia(s) a ${r.coinPerDay} moedas/dia. ${r.reason??''} Estudo ainda não começou.`;
 else if(r.type==='mentor-declined')desc=`Oferta de orientação ${r.offer} recusada.`;
 else if(r.type==='mentorship-completed'||r.type==='mentorship-interrupted')desc=`Orientação ${r.type==='mentorship-completed'?'concluída':'interrompida'}: ${r.days} dia(s) de ensino, ${r.coinPaid} moedas pagas.`+(r.mentor?` Mestre: ${knownName(view,r.mentor)}.`:'')+(r.skill?` Competência: ${r.skill}.`:'')+(r.learned===true?' Houve ganho de competência.':r.learned===false?' Sem ganho de nível registrado.':'')+(r.method?` Método aprendido: ${r.method}.`:'');
 else if(r.type==='recruit-application-filed')desc=`Candidato ${r.candidate} aceitou convite e marcou exame ${r.application} no dia ${r.examDay} por ${r.examDuration} dia(s). A admissão não ocorreu ainda.`;
 else if(r.type==='recruit-consent-pending')desc=`O convite não virou candidatura. ${r.reason??''}`;
 else if(r.type==='recruit-exam-assessed')desc=`Exame do candidato ${r.candidate}: ${r.outcome==='exam-passed'?'aprovado':'reprovado'} após ${r.attendance} dia(s) de presença.`;
 else if(r.type==='social-proposed')desc=`Proposta ${r.offer} entregue a ${r.target}; ${r.npcDecisionPending?'aguarda decisão do morador':'aguarda decisão do outro participante'}. Não há acordo ainda.`;
 else if(r.type==='social-declined')desc=`Proposta ${r.offer} recusada.`;
 else if(r.type==='household-formed')desc=`Núcleo familiar ${r.household} formado pelo acordo ${r.offer}.`;
 else if(r.type==='household-contribution'||r.type==='household-withdrawn')desc=`${r.type==='household-contribution'?'Contribuição':'Retirada'} da família ${r.household}: ${r.amount} de ${resourceNames[r.resource]??r.resource}.`;
 else if(r.type==='household-separated')desc=`Saída do núcleo ${r.household} registrada.`;
 else if(r.type==='descendant-planned')desc=`Plano de descendência ${r.gestation}, acordado por ${r.offer}; previsão para o dia ${r.dueDay}, não nascimento garantido.`;
 else if(r.type==='descendant-plan-cancelled')desc=`Consentimento retirado; plano ${r.gestation} encerrado.`;
 else if(r.type==='guardianship-established')desc=`Tutela de ${r.child} concedida a ${r.guardian} pelo acordo ${r.offer}.`;
 else if(r.type==='will-recorded')desc=`Testamento registrado em favor de ${r.heir}.`;
 else if(r.type==='estate-claimed'||r.type==='inherited-household-share')desc=`Herança retirada da custódia: ${resourceLine(r.goods)}.`;
 else if(r.type==='memory-shared'||r.type==='rumor-told')desc=`${r.type==='memory-shared'?'Memória':'Relato'} ${r.memory} comunicado a ${r.target}.`+(r.type==='rumor-told'?' Relato não é fato confirmado.':'');
 else if(r.type==='courier-dispatched')desc=`Correio ${r.job} saiu rumo a ${r.shipTo}; postagem ${r.posting} moedas; carga: ${resourceLine(r.cargo)}. Prazo estimado: ${r.nominalDays} dia(s), limite dia ${r.deadline}. Entrega não confirmada.`;
 else if(r.type==='courier-collected')desc=`Carga ${r.job} retirada: ${resourceLine(r.cargo)}.`;
 else if(r.type==='compact-offered')desc=`Pacto ${r.compact} oferecido até o dia ${r.expiresAt}; ${r.amountPerInstitution} de ${resourceNames[r.resource]??r.resource} por instituição, durante ${r.months} meses. Aguarda resposta.`;
 else if(r.type==='compact-ratified'||r.type==='compact-declined')desc=`Pacto ${r.compact} ${r.type==='compact-ratified'?'ratificado':'recusado'}. Motivo registrado: ${r.reason}.`;
 else if(r.type==='compact-withdrawn')desc=`Pacto ${r.compact} encerrado por renúncia.`;
 else if(r.type==='civic-service-delivered'||r.type==='civic-commission-delivered')desc=`Serviço material entregue no sítio ${r.site}: ${r.amount} de ${resourceNames[r.resource]??r.resource}.`;
 else if(r.type==='civic-endorsement-requested')desc=`Pedido ${r.endorsement} a ${r.resident} (${r.role==='public-adviser'?'conselheiro público que não adjudica':'morador independente'}). Aguarda manifestação, não é mandato.`;
 else if(r.type==='civic-endorsement-support'||r.type==='civic-endorsement-oppose')desc=`Endosso ${r.endorsement}: ${r.type.endsWith('support')?'apoio':'oposição'} independente registrado; decisão do conselho ainda necessária.`;
 else if(r.type==='civic-round-declined')desc=`Rodada ${r.round} recusada: nenhuma autoridade concedida.`;
 else if(r.type==='civic-petition-filed')desc=`Pedido ${r.petition} apresentado ao conselho para ${r.site}; aguarda consentimento até dia ${r.offerExpiresAt}.${r.round?' Rodada '+r.round+' recebe candidaturas até dia '+r.closesAt+'; não há garantia ao primeiro requerente.':''}`;
 else if(r.type==='civic-grant-issued')desc=`Auxílio ${r.petition}: ${r.amount} de ${resourceNames[r.resource]??r.resource} retirados da tesouraria; transporte e entrega local ainda necessários.`;
 else if(r.type==='civic-mandate-granted'||r.type==='civic-mandate-revoked'||r.type==='civic-mandate-declined')desc=`Mandato ${r.petition}: ${r.type==='civic-mandate-granted'?'concedido até dia '+r.endsAt:r.type==='civic-mandate-revoked'?'revogado':'recusado'}.`;
 else if(r.type==='rivalry-series-offered')desc='Série '+r.offer+' oferecida; aguarda decisões independentes até dia '+r.expiry+'. Nenhum dano ocorreu.';
 else if(r.type==='rivalry-series-round')desc='Rodada '+r.round+' de '+r.offer+' concluída após as duas decisões. Saúde posterior: '+r.participants.map((id,j)=>id+' '+r.hp[j]+(r.alive[j]?'':' (morto)')).join('; ')+(r.politicalIncident?'; ocorrência testemunhada '+r.politicalIncident:'')+'. Nenhum título transferido.';
 else if(r.type==='rivalry-series-withdrawn')desc='Série encerrada por retirada; esta rodada não causou dano.';
 else if(r.type==='rivalry-series-interrupted')desc='Série interrompida; nenhuma rodada concluída neste compromisso.';
 else if(r.type==='clan-mission-issued')desc=`Missão ${r.mission}: provisões reais ${resourceLine(r.provided)}; gasto da tesouraria no mercado ${r.expense} moedas; prazo dia ${r.expiresAt}. Não é saque de dinheiro pessoal nem missão já cumprida.`;
 else if(r.type==='clan-mission-closed')desc=`Missão ${r.mission} encerrada (${r.status}); devolução física ${resourceLine(r.returned)}, despesa registrada ${r.expense} moedas.`;
 else if(r.type==='clan-successor-offered')desc='Designação '+r.offer+' oferecida a '+(view?knownName(view,r.candidate):r.candidate)+'. Aguarda consentimento até dia '+r.expiresAt+'; nenhum título mudou.';
 else if(r.type==='clan-successor-designation')desc=(r.accepted?'Designação aceita':'Designação recusada')+'; nenhum título, posses ou autoridade transferidos.';
 else if(r.type==='clan-death-testified')desc='Testemunho local registrado. A sede conhece a morte e o prazo de luto começa; ainda não houve reconhecimento de sucessor.';
 else if(r.type==='clan-interrupted')desc='Administração interrompida: '+r.reason;
 else if(r.type?.startsWith('clan-'))desc=stringify(r);
 else if(r.type==='regional-interrupted')desc='Coordenação interrompida: '+r.reason;
 else if(r.type?.startsWith('regional-'))desc=stringify(r);
 else if(r.type==='civic-interrupted')desc=`Ação cívica interrompida: ${r.reason}.`;
 else if(r.type==='governance-interrupted')desc=`Negociação interrompida: ${r.reason}.`; else desc=stringify(r);
 return row(`${interval} | ${label}: ${desc}`);
}
export function describeAction(x,view=null){
 const person=id=>knownName(view,id),political=geoActionLabel(x,person);
 if(political!==null)return political;
 switch(x.kind){
  case 'offer-rivalry-series':return 'Oferecer série ficcional de '+x.roundLimit+' rodadas a '+person(x.target)+'; convite, não combate iniciado';
  case 'rivalry-series-round':return 'Comprometer própria rodada '+x.round+' de '+x.offer+' ('+(x.stance==='focus'?'foco':'guarda')+'); exige outra decisão independente, risco de morte';
  case 'withdraw-rivalry-series':return 'Retirar-se de '+x.offer+' sem dano nesta rodada';
  case 'clan-mission-provision':return `Solicitar provisões institucionais para ${x.purpose==='office-duty'?'dever local':'expedição'} em ${x.destination}, ${x.days} dias; tesouraria física e reservas`;
  case 'clan-mission-close':return `Encerrar missão ${x.mission}, devolver ${x.food} comida e ${x.water} água realmente disponíveis`;
  case 'clan-offer-successor':return 'Oferecer designação sucessória a '+person(x.target)+' (consentimento independente; nenhum título muda)';
  case 'clan-answer-successor':return (x.accept?'Aceitar':'Recusar')+' a própria designação '+x.offer+' (não equivale a assumir o clã)';
  case 'clan-testify-death':return 'Testemunhar pessoalmente na sede de '+x.clan+' a morte observada de '+person(x.leader);
  case 'civic-request-endorsement':return `Pedir apreciação independente de ${x.resident} sobre serviços reais no sítio ${x.site}; testemunho não é mandato`;
  case 'civic-answer-endorsement':return `Manifestar ${x.answer==='support'?'apoio':'oposição'} ao pedido ${x.endorsement}`;
  case 'civic-service':return `Prestar serviço cívico com ${x.amount} de ${resourceNames[x.resource]??x.resource}`;
  case 'civic-petition':return `Pedir mandato no sítio ${x.site} por ${x.term} dias (depende de consentimento do conselho)`;
  case 'civic-grant':return `Solicitar auxílio de ${x.amount} de ${resourceNames[x.resource]??x.resource} no mandato ${x.petition}`;
  case 'civic-commission':return `Entregar ${x.amount} de ${resourceNames[x.resource]??x.resource} na jurisdição de ${x.petition}`;
  case 'enroll-cast':return 'Selecionar ponto de vista de '+person(x.target)+' para o elenco (decisão administrativa, sem mudar a pessoa)';
  case 'release-cast':return 'Liberar ponto de vista convidado; a pessoa volta às ações autônomas';
  case 'continue-lineage':return 'Continuar a linhagem com '+person(x.target)+' (sem transferência automática de posses, nível ou autoridade)';
  case 'retire-lineage':return 'Encerrar definitivamente esta linhagem';
  case 'talk':return `Conversar com ${person(x.target)} sobre ${x.topic}`;
  case 'apprentice':return `Aprender com ${person(x.mentor)} por ${x.days} dias`;
  case 'work':return `Trabalhar como ${jobName(x.profession)} por ${x.days} dias`;
  case 'sect-duty':return x.track==='study'?`Estudar na seita com ${person(x.mentor)} por ${x.days} dias`:`Servir à seita como ${jobName(x.profession)} por ${x.days} dias`;
  case 'sect-recovery':return `Pedir recuperação na seita por ${x.days} dia(s)`+(x.authorization?' com autorização '+x.authorization:'');
  case 'authorize-sect-recovery':return `Autorizar recuperação de ${person(x.target)} por ${x.days} dia(s)`;
  case 'rest':return `Descansar por ${x.days} dias`;
  case 'live':return `Deixar passar ${x.days} dias`;
  case 'seek':return `Procurar ${jobName(x.role)} no local`;
  case 'buy':return `Comprar ${x.amount} de ${resourceNames[x.resource]??x.resource}`;
  case 'basket':return `Abastecer: ${resourceLine(Object.fromEntries(Object.entries(x).filter(([k])=>k!=='kind')))}`;
  case 'travel':return `Viajar para ${person(x.to)}`;
  case 'cultivate':return `Praticar ${x.discipline} por ${x.days} dias`;
  case 'survey-ruins':return 'Investigar vestígios no centro regional';
  case 'inspect-trace':return `Examinar fisicamente o rastro de ${x.case}`;
  case 'interview-witness':return `Conversar com ${person(x.witness)} diante do rastro de ${x.case}`;
  case 'test-hypothesis':return `Confrontar a hipótese ${x.hypothesis} com as pistas de ${x.case}`;
  case 'recover-relic':return `Recuperar a custódia física da ruína ${x.case}`;
  case 'request-mentor':return `Solicitar formação ${x.skill} com ${person(x.mentor)} por ${x.days} dias`;
  case 'apply-admission':return `Candidatar-se à instituição ${person(x.institution)}, via ${x.route}`;
  default:return safeLine(stringify(x));
 }
}
export function formatPlan(plan,view=null){
 if(!plan)return 'Não há plano de intenções em curso.';
 return [`Plano de intenções (${plan.source==='model'?'modelo local':'frases offline'}), sem execução automática:`,...plan.steps.map((s,i)=>`  ${i+1}. ${i<plan.index?'[decisão registrada]':i===plan.index?'[próxima confirmação]':'[depende do estado futuro]'} ${describeAction(s,view)}`),'As etapas seguintes não estão autorizadas nem têm sucesso garantido. O plano sugerido não é gravado no save; apenas decisões confirmadas. Use :proximo para reavaliar a próxima, ou :cancelar para abandonar.'].join('\n');
}
function observationText(r){
 const f=r.fields??{},lines=[];
 if(Object.hasOwn(f,'world.site')&&f['world.site']){
   const s=f['world.site'];lines.push(`Você observa ${s.name??s.id}. ${s.description??''}`);
 }
 if(Object.hasOwn(f,'world.actors'))lines.push('Pessoas visíveis: '+(f['world.actors'].map(a=>`${a.name} [${a.id}]`).join(', ')||'nenhuma'));
 if(Object.hasOwn(f,'world.routes'))lines.push('Caminhos conhecidos: '+(f['world.routes'].map(a=>`${a.name}, ${a.days} dia(s)`+restrictionText(a)).join('; ')||'nenhum'));
 if(Object.hasOwn(f,'world.actor')){
   const a=f['world.actor'];lines.push(`${a.name}: saúde ${a.hp}/${a.maxHp}, energia ${a.energy}/${a.maxEnergy}, nível ${a.rank}. ${resourceLine(a.inventory)}`);
 }
 if(Object.hasOwn(f,'recentOutcomes'))lines.push((f.recentOutcomes??[]).slice(-6).map(o=>outcome(o)).join('\n')||'Nenhum desfecho recente registrado.');
 if(Object.hasOwn(f,'mystery')){
   const m=f.mystery;
   if(!m.cases?.length)lines.push('Nenhum mistério próprio descoberto. '+String(m.surveys?.length??0)+' levantamento(s) registrado(s).');
   for(const c of m.cases??[]){
     const label=id=>c.hypotheses.find(h=>h.id===id)?.label??id;
     lines.push(`\n${c.id} • origem ${c.origin}`,c.verified?'Conclusão verificada: '+label(c.conclusion):'Conclusão não verificada. Compatibilidades atuais: '+c.candidates.map(label).join(' ou '));
     for(const clue of c.clues)lines.push(`  Dia ${clue.day}, ${clue.site} — ${clue.source==='witness'?'relato de '+clue.witness:'observação direta'}: ${clue.description} Compatível com: ${clue.compatible.map(label).join(' ou ')}.`);
     for(const lead of c.leads)lines.push(`  Rastro possível pela estrada ${lead.route} → ${lead.site} (${lead.days} dias nominais).`);
     for(const a of c.attempts)lines.push(`  Dia ${a.day}: hipótese ${label(a.hypothesis)} — ${{inconclusive:'inconclusiva',contradicted:'contradita',verified:'verificada'}[a.status]}.`);
     if(Object.hasOwn(c,'cacheAvailable'))lines.push(c.cacheAvailable?'Custódia física disponível aqui.':'Nenhuma reserva recuperável neste local.');
     if(c.ownRecovery)lines.push('Recuperação própria registrada: '+resourceLine(c.ownRecovery.goods)+'.');
   }
 }
 if(Object.hasOwn(f,'progression.contests'))lines.push(rivalryObservation(f['progression.contests']));
 if(Object.hasOwn(f,'rivalrySeries')){const list=f.rivalrySeries??[];if(!list.length)lines.push('Nenhuma série própria conhecida.');for(const m of list){lines.push('Série '+m.id+': '+m.from+' e '+m.to+' — '+({offered:'oferta pendente',active:'em curso',withdrawn:'retirada',ended:'encerrada'}[m.status]??m.status)+', limite '+m.roundLimit+' rodadas, prazo dia '+m.expiresAt+'.');for(const r of m.rounds??[])lines.push('  Rodada '+r.round+', dia '+r.day+': '+r.participants.map((id,j)=>id+' saúde '+r.hp[j]+(r.alive[j]?'':' (morto)')).join('; ')+(r.politicalIncident?'; ocorrência '+r.politicalIncident:'')+'.');if(['active','offered'].includes(m.status))lines.push('Próxima rodada '+(m.rounds.length+1)+': escolha sua participação ou retirada; intenção alheia não é revelada antes das decisões.');}}
 if(Object.hasOwn(f,'geopolitics'))lines.push(geoObservation(f.geopolitics,f['world.site']));
 if(Object.hasOwn(f,'clans')){
   const c=f.clans;
   lines.push(c.identity?'Clã '+c.identity.name+' ['+c.identity.id+'] — '+(c.identity.role==='leader'?'patriarca':'oficial ou membro')+'. Sede: '+c.headquarters+'.':'Nenhum clã próprio conhecido.');
   if(c.eligibleToRegister)lines.push('Registro de clã disponível para consulta na sede; confira :acoes.');
   lines.push((c.branches?.length??0)+' pavilhão(ões) visíveis. Relatos remotos são datados, não informações atuais nem propriedade soberana.');
   for(const b of c.branches??[]){
     const license=({'active':'ativa','offered':'oferecida','declined':'recusada','revoked':'revogada','expired':'expirada','unknown':'desconhecida'})[b.licenseStatus]??b.licenseStatus;
     const report=b.report;
     lines.push('  '+b.id+' — '+b.site+' | '+(b.local?'presença local':report?'relato dia '+report.day:'sem relatório recebido')+' | licença '+license+(b.licenseEndsAt!==null&&b.licenseEndsAt!==undefined?' até dia '+b.licenseEndsAt:'')+(b.officer?' | oficial '+b.officer:''));
     if(report)lines.push('    Afiliados em coortes: '+Object.values(report.affiliates??{}).reduce((a,n)=>a+n,0)+' | nomeados: '+report.namedCount+' | residentes cobertos: '+report.coveredResidents+' | estoque: '+resourceLine(report.stock)+'.');
   }
   for(const [k,label] of Object.entries({transfers:'Transferências',directives:'Diretrizes',gatePetitions:'Pedidos de portal',gatePetitionTargets:'Portais sujeitos a pedido',pendingLicenses:'Licenças pendentes',pendingRenewals:'Renovações pendentes',licenseTargets:'Possíveis licenças'}))if(c[k]?.length)lines.push(label+': '+c[k].length+' registro(s): '+c[k].map(x=>x.id??x.job??x.branch??x.gate??x.seat??'consulte detalhes').join(', ')+'.');
   const localBranch=c.branches?.find(b=>b.local);if(localBranch)lines.push('Exemplo: inspecionar pavilhão '+localBranch.id+' (prévia verifica presença e autoridade).');
   lines.push('Use :detalhes para todos os dados da sua projeção e :acoes para comandos.');
 }
 if(Object.hasOwn(f,'clanMission')){const m=f.clanMission;lines.push('Missões próprias:');for(const r of m.records??[])lines.push(`${r.id} — ${r.purpose==='office-duty'?'dever local':'expedição'} para ${r.destination}; ${r.status}; emitida dia ${r.issuedAt}, prazo ${r.expiresAt}; provisões ${resourceLine(r.provided)}, despesa ${r.cost} moedas; ${r.performed?'atividade comprovada dia '+r.performed.day:'atividade ainda não comprovada'}.`);if(!m.records?.length)lines.push('Nenhuma missão registrada.');}
 if(Object.hasOwn(f,'clanSuccession')){
   const known=f.clanSuccession??[];if(!known.length)lines.push('Nenhum conhecimento sucessório institucional disponível nesta visão.');
   for(const c of known){
     lines.push('Sucessão de '+c.clan+' na sede '+c.headquarters+'. '+c.notice);
     if(c.leaderPresence!==null)lines.push('Presença local do líder: '+({'present':'presente','not-present':'não presente','vacancy-known':'vacância conhecida'}[c.leaderPresence]??c.leaderPresence)+'.');
     for(const n of c.nominations??[])lines.push('Designação '+n.id+': '+n.candidate+' — '+({'offered':'oferecida, aguarda resposta','accepted':'consentida, não é título','declined':'recusada','expired':'expirada'}[n.status]??n.status)+'.');
     for(const v of c.vacancies??[]){lines.push('Morte conhecida/observada de '+v.leader+' no dia '+v.deathDay+(v.knownAt===null?'; conhecimento ainda não confirmado na sede.':'; notícia registrada na sede no dia '+v.knownAt+'.'));if(v.successor!==null)lines.push('Sucessor reconhecido pelo conselho: '+v.successor+', no dia '+v.recognizedAt+'.');else if(v.reviewAfter!==null)lines.push('Revisão local após o luto: dia '+v.reviewAfter+'; sem título novo.');for(const m of v.councils??[])lines.push('Conselho '+m.date+': '+m.status+'.');}
   }
 }

 if(f.regional?.publicMeritEnabled){lines.push('Mérito regional: exige serviços proporcionais, duas manifestações locais independentes, prazos vigentes e decisão competente. Não é soberania.');for(const r of f.regional.seats??[])if(r.publicMerit)lines.push(`Assento ${r.id}: decisão dia ${r.publicMerit.day}; ${r.publicMerit.qualified?'mérito documentado':'mérito não confirmado'}; ${r.publicMerit.support.length} testemunhos, ${r.publicMerit.opposition.length} manifestações contrárias. A autoridade local permanece competente.`);}
 if(f.civic?.merit){const m=f.civic.merit;lines.push('Mérito cívico local; não equivale a soberania.'+(m.independenceRequired?' Vínculo remunerado direto impede endosso atual.':''));for(const r of m.rounds??[])lines.push(`Rodada ${r.id} no sítio ${r.site}: candidaturas até dia ${r.closesAt}; ${r.accepting?r.remaining+' vaga(s)':'aguarda decisão competente'}.`);for(const e of m.endorsements??[])lines.push(`Endosso ${e.id}: ${e.role==='public-adviser'?'conselheiro público não adjudicador':'morador independente'} ${e.resident}; ${({offered:'aguarda resposta',support:'apoio',oppose:'oposição',expired:'expirado'})[e.status]??e.status} (não é voto da população inteira).`);}
 const shown=new Set(['world.site','world.actors','world.routes','world.actor','recentOutcomes','mystery','geopolitics','progression.contests','clanSuccession','clanMission','rivalrySeries','clans']);
 const other=Object.fromEntries(Object.entries(f).filter(([k])=>!shown.has(k)).map(([k,v])=>k==='civic'&&v?.merit?[k,{services:v.services,petitions:v.petitions}]:[k,v]));
 if(Object.keys(other).length)lines.push(stringify(other));
 return lines.join('\n');
}
export function result(r,view){
 switch(r.status){
  case 'observação': return `Observação${r.asOf?' do dia '+r.asOf.day+', revisão '+r.asOf.revision:''} — nenhum dia avançado.\n`+observationText(r);
  case 'proposta': return 'Intenção proposta (não executada): '+describeAction(r.action,view)+geoPreviewText(r.action,r.preview)+'\nAção exata: '+stringify(r.action)+'\nPrevisão (não garantia): '+stringify(r.preview)+(r.plan?'\n'+formatPlan(r.plan,view):'')+'\nNecessidades diárias continuam; confirme '+r.confirmation+' ou :cancelar.';
  case 'salvo':case 'recuperado': {
    let out=`Decisão registrada no dia ${r.receipt.day}, revisão ${r.receipt.revision}.\n`;
    const recorded=[...(r.receipt.completedOwn??[]),...(view?.recentOutcomes??[])].filter(o=>o.requestId===r.requestId);
    const receipts=[...new Map(recorded.map(o=>[o.requestId,o])).values()];
    out+=receipts.length?receipts.map(o=>outcome(o,view)).join('\n'):'Nenhuma conclusão registrada ainda; ação pode estar em curso.';
    if(r.stopped)out+='\n'+r.stopped;
    if(r.plan)out+='\n'+formatPlan(r.plan,view);
    return out+(view?'\n'+scene(view,{compact:true}):'\nProjeção indisponível; retome e consulte :ultimo e :diario.');
  }
  default:return (r.status??'informação')+': '+(r.reason??r.stopped??'')+(view&&r.companionDecisions!==undefined?'\n'+scene(view):'');
 }
}
export const help=`COMANDOS E INTENÇÕES
:ver          cena atual (sem passar tempo)
:ficha        habilidades, posses e saúde
:diario       resultados recentes registrados pelo motor
:historia [assunto]    crônica conhecida; modelo local opcional só seleciona o foco
:narrar [fala] [assunto]   ambientação literária opcional, não canônica e não gravada
:plano        intenções sugeridas em curso
:proximo      revalidar a próxima etapa; ainda exige confirmação
:detalhes     projeção integral do seu personagem (JSON)
:ultimo       última decisão própria registrada (para retomada segura)
:acoes        contrato de ações para intenções avançadas
:cancelar     abandonar proposta sem agir
:continuar    retomar tarefa pendente no modo solo
:ator p|q|cast-000001  alternar ponto de vista (dupla/elenco)
:elenco       fila administrativa de compromissos no modo elenco
:observar ID  observar ponto de vista selecionado sem agir
:controlar NOME  propor adição de pessoa conhecida e presente ao elenco
:liberar      propor liberação do ponto de vista convidado atual
:sair         fechar; decisões aceitas permanecem gravadas

Você pode agir por texto, por exemplo:
  ver missões / provisionar dever por 7 dias
  provisionar expedição para [destino conhecido] por [dias da rota + 7] dias
  encerrar missão [ID próprio] devolvendo N comida e N água
  ver sucessão do clã
  designar [membro conhecido presente] como sucessor do clã
  aceitar / recusar designação sucessória [ID próprio]
  testemunhar morte de [líder observado] no clã [ID próprio]
  Quero conversar com meu pai para aprender cerâmica
  Quero conversar com Lin Bo sobre aprender o ofício e depois trabalhar como artesão por três dias
  aprender com Lin Bo por 7 dias
  trabalhar como agricultor por 3 dias
  comprar 5 comida
  descansar por 2 dias
  procurar um mestre
  viajar para [nome ou ID de caminho visível]
  abastecer 5 comida e 5 água
  cultivar espírito por 7 dias
  ver admissões / consultar admissão na [instituição conhecida]
  ver família / ver memória / ver herança
  ver recuperação / pedir recuperação por N dias [com autorização ID]
  autorizar recuperação de [pessoa presente] por N dias
  ver linhagem / continuar linhagem com [ID conhecido] / encerrar linhagem
  ver pactos / ver portais / ver correio / ver licenças de passagem
  mapear portal [ID local] / solicitar licença para portal [ID levantado]
  despertar portal [ID local] / viajar para [destino de caminho visível]
  ver geopolítica / ver notícias políticas / ver credenciais
  pedir credencial de visita para portal [ID levantado] pelo pavilhão [ID]
  aceitar credencial [ID] / recusar credencial [ID] (autoridade competente)
  inspecionar chegada [ID] / acolher chegada [ID] / monitorar ocorrência [ID]
  responder à inspeção [ID] com cumprir|retirar-se|recusar
  mediar ocorrência [ID] / protestar ocorrência [ID] (clã local licenciado)
  restringir estrada [rota ID] por 30 dias devido à ocorrência [ID] (autoridade)
  pedir audiência a [pessoa] sobre [ocorrência] por 30 dias oferecendo 30 moedas por 5 comida e 5 água
  aceitar audiência [ID] / recusar audiência [ID] / encerrar audiência [ID]
  ver séries de rivalidade / propor série a [pessoa presente] em corpo por 6 rodadas
  escolher rodada 1 da série [ID] com foco|guarda / retirar-se da série [ID]
  ver desafios / propor rivalidade a [pessoa presente] em corpo
  responder ao desafio [ID] com enfrentar|recuar (confronto pode ser fatal)
  revogar restrição [ID] / enviar relato geopolítico [ID] para [pessoa conhecida] em até 365 dias
  investigar ruínas / ver mistérios / examinar rastro de [ID]
  entrevistar [pessoa local] sobre [ID] / testar hipótese [nome] no [ID]
  recuperar relíquia de [ID] (somente após confirmação e retorno físico)
  projetar "Compasso das Brumas" na oficina-1 para calibrar cerâmica, com estrutura 3 e guia 2, por 8 dias (regras criativas)
  ver projetos / artefatos
  ver deveres / ver currículo / servir a seita como [ofício] por N dias
  estudar na seita por N dias
  enviar carta para Lin Bo em até 30 dias: mensagem
Para ações fora da tradução de frases, use :ação seguido de objeto JSON.
O modo offline reconhece frases e sequências explícitas sem IA. Configure modelo local
com --provider ollama ou openai-compatible, --url e --model para interpretar
intenções adicionais. Cada proposta exige confirmação, inclusive da IA.
O modelo não controla o mundo; decisão aceita não implica sucesso.`;
