/** Candidate only. Pure genre rules: explicit local action, elapsed days, costs,
 * verifiable observations and actual output. Integrator owns commit/clock/metabolism. */
import {createHash} from 'node:crypto';
const freeze=x=>{if(x&&typeof x==='object'){for(const v of Object.values(x))freeze(v);Object.freeze(x)}return x};
export const VERSION=1;
const TERR=['river','plain','mountain','forest','arid','coast','steppe','sacred'];
export const PROFILES=freeze({
 xianxia:{name:'Xianxia',world:'Terras do Sopro e da Garça',ethos:'Caminho, longevidade, harmonia e responsabilidade perante discípulos.',
  disciplines:['meditação','alquimia','medicina','formações'],factions:['linhagem de montanha','pavilhão de escrituras','escola de medicina','clã ancestral'],
  practice:'harmonize',economic:'distill',knowledge:'observe-cycle',
  description:'Os ritmos sazonais de fontes espirituais favorecem observação e preparação. Não basta possuir uma substância energética.'},
 xuanhuan:{name:'Xuanhuan',world:'Arquipélago das Forjas do Firmamento',ethos:'Mundos híbridos, transformação material, escolas experimentais, prestígio e ligações entre espécies.',
  disciplines:['ressonância','engenharia arcana','ecologia das criaturas','vínculos de matéria'],factions:['academia de ressonância','cooperativa de forjas','liga de navegadores','comunidade simbiôntica'],
  practice:'attune-lattice',economic:'refine-crystal',knowledge:'scan-vein',
  description:'Energia depende de propriedades materiais e infraestrutura; um artefato construído e calibrado, não uma revelação sazonal, permite progresso.'}
});
const R=['food','water','coin','materials','essence'],int=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const sid=x=>typeof x==='string'&&/^[\w.:-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const hash=(...args)=>createHash('sha256').update(JSON.stringify(args)).digest();
export function profileFor(genre){if(!Object.hasOwn(PROFILES,genre))throw new TypeError('genre');return PROFILES[genre]}
export function signature(genre){return hash(VERSION,genre,profileFor(genre)).toString('hex')}
export function ecology({genre,seed,site,terrain,day}){
 profileFor(genre); if(!int(seed)||!sid(site)||!TERR.includes(terrain)||!int(day))throw new TypeError('ecology');
 const h=hash(VERSION,genre,seed,site,terrain),season=Math.floor(day/91)%4;
 if(genre==='xianxia'){const affinity=(terrain==='forest'||terrain==='sacred'?2:0)+h[0]%3;return {kind:'spirit-spring',affinity,season,favoredSeason:h[1]%4,active:season===h[1]%4,school:'ritmo sutil'}}
 const grade=(terrain==='mountain'||terrain==='arid'?2:0)+h[0]%3;
 return {kind:'resonant-vein',grade,band:['clear','amber','deep'][h[1]%3],school:'matéria ressonante'}
}
const zero=()=>Object.fromEntries(R.map(k=>[k,0]));
export function newRecord(genre,seed,actor){if(!int(seed)||!sid(actor))throw new TypeError('record');return {version:VERSION,signature:signature(genre),genre,seed,actor,observations:[],lattices:[],progress:0,revision:0}}
const kinds={xianxia:['observe-cycle','distill','harmonize'],xuanhuan:['scan-vein','refine-crystal','build-lattice','attune-lattice']};
const goodBag=b=>b&&R.every(k=>int(b[k]));
export function validRecord(r){try{return r.version===VERSION&&r.signature===signature(r.genre)&&sid(r.actor)&&int(r.seed)&&int(r.progress)&&int(r.revision)&&Array.isArray(r.observations)&&Array.isArray(r.lattices)&&r.observations.every(o=>sid(o.site)&&TERR.includes(o.terrain)&&int(o.day)&&typeof o.kind==='string')&&r.lattices.every(l=>sid(l.site)&&['clear','amber','deep'].includes(l.band)&&int(l.builtAt));}catch{return false}}
const fail=reason=>({ok:false,reason});
export function preview(record,ctx,action){
 if(!validRecord(record)||!ctx||ctx.actor!==record.actor||!sid(ctx.site)||!TERR.includes(ctx.terrain)||!int(ctx.day)||!goodBag(ctx.inventory)||!int(ctx.energy,0,100)||!int(ctx.rank,0,8)||!int(ctx.skill,1,10)||ctx.travelling!==false)return fail('contexto inválido ou não local');
 if(!action||Object.keys(action).length!==1||!kinds[record.genre].includes(action.kind))return fail('ação de outro gênero ou desconhecida');
 const e=ecology({genre:record.genre,seed:record.seed,site:ctx.site,terrain:ctx.terrain,day:ctx.day});
 const observations=record.observations.filter(o=>o.site===ctx.site),last=observations.at(-1);
 let days=0,energy=0,costs=zero(),output=zero(),progress=0,observation=null,lattice=null;
 switch(action.kind){
 case 'observe-cycle':days=2;energy=2;if(last?.cycle===Math.floor(ctx.day/91))return fail('ciclo já registrado');observation={site:ctx.site,terrain:ctx.terrain,day:ctx.day,kind:e.kind,season:e.season,cycle:Math.floor(ctx.day/91),active:e.active};break;
 case 'distill':days=3;energy=5;if(ctx.skill<2||!last||last.cycle!==Math.floor(ctx.day/91)||!last.active||!e.active||e.affinity<2)return fail('fonte ativa observada e habilidade requeridas');costs.water=2;costs.materials=1;output.essence=1;break;
 case 'harmonize':days=14;energy=10;if(!last||!last.active||!e.active||last.cycle!==Math.floor(ctx.day/91))return fail('harmonia requer observação do ciclo ativo');costs.essence=1+ctx.rank;progress=3;break;
 case 'scan-vein':days=3;energy=3;if(last)return fail('veio já registrado');observation={site:ctx.site,terrain:ctx.terrain,day:ctx.day,kind:e.kind,grade:e.grade,band:e.band};break;
 case 'refine-crystal':days=4;energy=8;if(ctx.skill<2||!last||last.grade<2)return fail('mineral identificado e habilidade requeridos');costs.materials=3;costs.water=1;output.essence=2;break;
 case 'build-lattice':days=10;energy=12;if(ctx.skill<3||!last||last.grade<2||record.lattices.some(l=>l.site===ctx.site))return fail('veio estudado, habilidade e local sem matriz requeridos');costs.materials=8;costs.essence=2;lattice={site:ctx.site,band:last.band,builtAt:ctx.day+days};break;
 case 'attune-lattice':days=14;energy=10;if(!record.lattices.some(l=>l.site===ctx.site&&l.band===e.band))return fail('matriz calibrada no local requerida');costs.essence=2+ctx.rank;costs.materials=1;progress=5;break;
 }
 if(ctx.rank===8&&progress)return fail('limite de progressão');
 if(ctx.energy<energy||R.some(k=>ctx.inventory[k]<costs[k]||!int(ctx.inventory[k]-costs[k]+output[k])))return fail('recursos/energia insuficientes');
 return {ok:true,revision:record.revision,actor:ctx.actor,site:ctx.site,kind:action.kind,start:ctx.day,days,energy,costs,output,progress,observation,lattice,signature:record.signature};
}
/** No mutation. Integrator must reserve costs at scheduling and commit exact
 * receipt atomically on real completion; recompute the proposal at admission. */
export function resolve(record,ctx,action,{expectedRevision,finishedDay}={}){
 if(expectedRevision!==record.revision)return fail('revisão obsoleta');
 const p=preview(record,ctx,action);if(!p.ok)return p;
 if(finishedDay!==p.start+p.days)return fail('tempo não cumprido');
 const next=structuredClone(record);next.revision++;next.progress+=p.progress;
 if(!int(next.progress))return fail('overflow');
 if(p.observation)next.observations.push(p.observation);
 if(p.lattice)next.lattices.push(p.lattice);
 return {...p,finishedDay,next,inventory:Object.fromEntries(R.map(k=>[k,ctx.inventory[k]-p.costs[k]+p.output[k]])),energyAfter:ctx.energy-p.energy};
}
