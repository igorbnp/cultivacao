/** Structured political reports travel with existing paid physical courier.
 * The caller supplies a scoped knowledge function; no global incident lookup
 * is performed when compiling a report. The recorded snapshot never changes. */
import {prepareLogistics,completeLogistics} from './integral-logistics.mjs';
const int=(n,a=0,b=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=a&&n<=b,rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),own=(x,k)=>x!=null&&Object.hasOwn(x,k),id=x=>typeof x==='string'&&/^[\w.:-]{1,128}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x),fail=reason=>({ok:false,reason}),done=(type,extra={})=>({ok:true,result:{type,...extra}});
const R=['food','water','coin','materials','essence'],records=s=>Object.values(s.geopolitics?.reports??{}),text=i=>'Relato geopolítico '+i;
export const GEO_REPORT_KINDS=Object.freeze(['geo-dispatch-report']);
export const validGeoReportAction=x=>rec(x)&&Object.keys(x).length===4&&x.kind==='geo-dispatch-report'&&id(x.incident)&&id(x.target)&&int(x.deadlineDays,1,36500);
function courier(x){return {kind:'dispatch-courier',target:x.target,text:text(x.incident),deadlineDays:x.deadlineDays};}
function validSnapshot(snapshot,compiledAt,id){
 return rec(snapshot)&&snapshot.id===id&&int(snapshot.observedAt,0,compiledAt)&&int(snapshot.asOf,snapshot.observedAt,compiledAt)&&typeof snapshot.site==='string'&&typeof snapshot.polity==='string'&&typeof snapshot.kind==='string'&&Object.keys(snapshot).every(k=>['revision','witness','harm','id','kind','observedAt','site','region','polity','route','visitor','visitorName','originPolity','originWorld','clan','credential','classification','status','review','borderAnswer','orders','clanResponses','asOf'].includes(k));
}
export function prepareGeoReport(s,aid,x,knownGeoIncident){
 if(!s.geopolitics||!validGeoReportAction(x)||typeof knownGeoIncident!=='function')return fail('Relato político indisponível.');
 const snapshot=knownGeoIncident(s,aid,x.incident);
 if(!validSnapshot(snapshot,s.day,x.incident))return fail('O incidente ainda não foi observado ou recebido.');
 const p=prepareLogistics(s,aid,courier(x));return p.ok?{ok:true,duration:1,compiledAt:s.day,snapshot:structuredClone(snapshot),courier:p}:p;
}
export function completeGeoReport(s,aid,x,ctx){
 if(!s.geopolitics||!validGeoReportAction(x)||ctx.compiledAt!==ctx.startDay||s.day!==ctx.startDay+1||!validSnapshot(ctx.snapshot,ctx.compiledAt,x.incident)||typeof ctx.requestId!=='string')return done('geo-report-interrupted',{reason:'Compilação ou prazo mudou.'});
 const r=completeLogistics(s,aid,courier(x),{...ctx.courier,startDay:ctx.startDay});
 if(!r.ok)return done('geo-report-interrupted',{reason:r.reason});
 const job=r.result.job,report={job,incident:x.incident,sender:aid,recipient:x.target,compiledAt:ctx.compiledAt,dispatchedAt:s.day,requestId:ctx.requestId,snapshot:structuredClone(ctx.snapshot),status:'in-transit'};
 s.geopolitics.reports[job]=report;return done('geo-report-dispatched',{job,incident:x.incident,asOf:report.snapshot.asOf,posting:r.result.posting,nominalDays:r.result.nominalDays});
}
export function tickGeoReports(s){
 for(const report of records(s)){
  if(['delivered','returned'].includes(report.status))continue;
  const job=s.logistics?.jobs[report.job];
  if(job?.status==='delivered'){report.status='delivered';report.deliveredAt=job.deliveredAt;}
  else if(job?.status==='held')report.status='held';
  else if(job?.status==='collected')report.status='returned';
 }
}
export function projectGeoReports(s,aid){
 return records(s).flatMap(r=>{
  const row={job:r.job,incident:r.incident,sender:r.sender,recipient:r.recipient,compiledAt:r.compiledAt,dispatchedAt:r.dispatchedAt,snapshot:structuredClone(r.snapshot)};
  if(r.recipient===aid&&r.status==='delivered')return [{...row,status:'delivered',deliveredAt:r.deliveredAt}];
  if(r.sender===aid)return [{...row,status:r.status==='returned'?'returned':'dispatched-as-known'}];
  return [];
 });
}
export function validateGeoReports(s,validateSnapshot){
 if(s.geopolitics===undefined)return true;
 if(!rec(s.geopolitics.reports))return false;
 for(const [k,r] of Object.entries(s.geopolitics.reports)){
  const job=s.logistics?.jobs[k];if(k!==r.job||!job||!id(r.incident)||!s.geopolitics.incidents?.[r.incident]||job.from!==r.sender||job.to!==r.recipient||job.text!==text(r.incident)||R.some(k=>job.manifest[k]!==0)||r.dispatchedAt!==job.dispatchedAt||r.compiledAt!==r.dispatchedAt-1||!int(r.compiledAt,0,s.day)||typeof r.requestId!=='string'||r.requestId.length<1||r.requestId.length>128||!validSnapshot(r.snapshot,r.compiledAt,r.incident)||!['in-transit','held','returned','delivered'].includes(r.status)||typeof validateSnapshot==='function'&&!validateSnapshot(s,r))return false;
  if(r.status==='delivered'?(job.status!=='delivered'||r.deliveredAt!==job.deliveredAt):own(r,'deliveredAt'))return false;
  if(r.status==='in-transit'&&!['waiting','in-flight'].includes(job.status)||r.status==='held'&&job.status!=='held'||r.status==='returned'&&job.status!=='collected')return false;
 }
 return true;
}
export function validateGeoReportJournal(st){
 const rows=records(st.world);if(!rows.length)return true;const byRequest=new Map(st.journal.map(r=>[r.requestId,r])),used=new Set();
 for(const r of rows){const log=byRequest.get(r.requestId);if(used.has(r.requestId)||log?.actor!==r.sender||log.receipt?.queued?.startDay!==r.compiledAt||log.action?.kind!=='geo-dispatch-report'||log.action.incident!==r.incident||log.action.target!==r.recipient||log.action.deadlineDays!==st.world.logistics.jobs[r.job]?.deadline-r.dispatchedAt)return false;used.add(r.requestId);}
 return true;
}
