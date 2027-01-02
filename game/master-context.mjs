/** Overflow-only selection of already-authorized, historical received mail.
 * Never removes anything from the engine, never infers remote delivery of
 * sent mail, and never presents a subset as a complete diary. */
import {fold} from './master-intents.mjs';
const bytes=x=>Buffer.byteLength(JSON.stringify(x),'utf8');
const terms=text=>[...new Set(fold(text).split(/[^\p{L}\p{N}_.:-]+/u).filter(x=>x.length>=3))].slice(0,60);
export function selectMasterMail(view,query,maxArchiveBytes){
 if(!Array.isArray(view?.logistics?.received)||!Number.isSafeInteger(maxArchiveBytes)||maxArchiveBytes<2)return null;
 const rows=view.logistics.received,words=terms(query),exact=fold(query),ranked=rows.map((r,i)=>{
  const ids=[r.id,r.from,r.address,r.acknowledges].filter(x=>typeof x==='string'&&x.length>=3).map(fold);
  const hit=ids.some(id=>exact.includes(id))?1000:0,hay=fold(JSON.stringify(r));const matches=words.reduce((n,w)=>n+(hay.includes(w)?1:0),0);
  return {r,i,score:hit+matches,bytes:bytes(r),day:Number.isSafeInteger(r.deliveredAt)?r.deliveredAt:0};
 }).sort((a,b)=>b.score-a.score||b.day-a.day||b.i-a.i);
 let used=2;const keep=[];
 for(const x of ranked){const n=x.bytes+(keep.length?1:0);if(used+n<=maxArchiveBytes){keep.push(x);used+=n;}}
 keep.sort((a,b)=>a.i-b.i);
 const selected=keep.map(x=>x.r),omitted=rows.length-selected.length;
 if(!omitted)return null;
 const projection={...view,logistics:{...view.logistics,received:selected},masterContext:{partial:true,asOf:{day:view.day,revision:view.revision},selection:{path:'logistics.received',total:rows.length,included:selected.length,omitted},scope:'Recorte de cartas próprias já recebidas, por relevância textual e data. Não prova ausência de carta ou notícia. Nenhuma carta enviada, remessa recuperável, autoridade, compromisso, lista de pessoas visíveis ou outro campo foi removido. A leitura completa continua disponível em ver correio.'}};
 return {projection,omitted,unstablePath:'logistics.received'};
}
