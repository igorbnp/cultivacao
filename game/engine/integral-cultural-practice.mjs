/** Fictional practical policies, versioned independently from profile identities.
 * They bind voluntary house duties, not the person's movement, private study,
 * household, conscience, survival, or entitlement to leave an institution. */
import {culturePolicy,inRetreat} from './integral-culture.mjs';
const essential=new Set(['farmer','collector','gatherer']);
const curriculum=(id,skill)=>id==='classical-academy'?'study':id==='lattice-institute'?'craft':skill;
const retreatAt=(id,d)=>{const day=d%365;return id==='mountain-retreat'?day>=270&&day<360:id==='monastic-order'?day>=150&&day<240:false;};
const int=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
export const culturePracticeEnabled=s=>s.society?.culturePractice?.version===1;
export function initCulturePractice(s){if(!s.admissions||!s.controlSlots||s.society?.livelihoodPolicy?.version!==1)throw Error('Cultural practice requires integrated lineage and livelihood.');s.society.culturePractice??={version:1,adoptedAt:s.day};return s;}
export function validateCulturePractice(s){const a=s.society?.culturePractice;return a===undefined||!!(a&&typeof a==='object'&&!Array.isArray(a)&&s.admissions&&s.controlSlots&&s.society.livelihoodPolicy?.version===1&&Object.keys(a).length===2&&a.version===1&&int(a.adoptedAt,0,s.day)&&a.adoptedAt>=s.society.livelihoodPolicy.adoptedAt);}
export function housePractice(s,t,day,defaultSkill){if(!culturePracticeEnabled(s))return null;const c=culturePolicy(s,t.id);if(!c)return null;const retreat=inRetreat({...s,day},t.id),curricular=curriculum(c.id,defaultSkill);
 return {version:1,profile:c.id,skill:curricular,retreat,essentialOnly:retreat&&['mountain-retreat','monastic-order'].includes(c.id),studyMaterials:c.id==='lattice-institute'?1:0,reason:c.id==='lattice-institute'?'Estudo supervisionado requer um material real por dia de experimento.':c.id==='classical-academy'?'Currículo da academia desenvolve estudo textual; prática segue a disciplina da casa.':retreat?'Recolhimento da casa reserva seus deveres ao sustento essencial e prática local.':'Dever comum conforme a política desta casa.'};}
export function houseDutyAllowed(policy,x){return !policy?.essentialOnly||x.track!=='service'||essential.has(x.profession);}
export function validateCultureDutyRun(s,r){const z=r.culturalPractice,a=s.society?.culturePractice;if(z===undefined)return !a||r.startDay<a.adoptedAt;
 if(!a||!z||typeof z!=='object'||Array.isArray(z)||r.startDay<a.adoptedAt||Object.keys(z).length!==6||z.version!==1||typeof z.profile!=='string'||typeof z.skill!=='string'||!int(z.materials,0,r.days)||!int(z.retreatDays,0,r.days)||!int(z.skillDaysSpent,0,1400))return false;
 const sect=s.society.institutions[r.sect],id=sect?.cultureProfile?.id,skill=curriculum(id,{spirit:'cultivation',body:'combat',craft:'craft'}[sect?.discipline]);if(!id||z.profile!==id||z.skill!==skill)return false;
 let retreats=0;for(let d=r.startDay+1;d<=r.lastDay;d++)if(retreatAt(id,d))retreats++;
 return (r.track==='study'&&skill!=={spirit:'cultivation',body:'combat',craft:'craft'}[sect.discipline]?z.skillDaysSpent%14===0&&(z.skillDaysSpent>0)===(r.skillsLearned>0):z.skillDaysSpent===0)&&z.retreatDays===retreats&&z.materials===(r.track==='study'&&id==='lattice-institute'?r.days:0);
}
export function validCulturalDutyAction(r,action){return action?.kind==='sect-duty'&&action.mentor===r.mentor&&action.track===r.track&&action.days===r.duration&&(r.track!=='service'||!r.culturalPractice.retreatDays||!['mountain-retreat','monastic-order'].includes(r.culturalPractice.profile)||essential.has(action.profession));}
