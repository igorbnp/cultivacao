/** Exact transaction-memory reductions. Historical NPC tasks are immutable
 * records; their objects are shared internally only after deep sealing.
 * Canonical JSON remains the same bytes and public save() stays detached. */
import {createHash} from 'node:crypto';

// Only this module can certify a fully traversed, immutable record. Calling
// Object.freeze on the root alone does not seal mutable nested references.
const certified=new WeakSet();
export function sealTerminalNPCTask(task){
 if(task?.status==='active')throw Error('Cannot seal active NPC commitment.');
 const visiting=new WeakSet();
 function seal(v){
  if(v===null||typeof v!=='object'||certified.has(v))return v;
  if(visiting.has(v))throw Error('Cyclic NPC task record.');
  const proto=Object.getPrototypeOf(v);
  if(!Array.isArray(v)&&proto!==Object.prototype&&proto!==null)throw Error('Non-plain NPC task record.');
  visiting.add(v);
  for(const key of Reflect.ownKeys(v)){
   const d=Object.getOwnPropertyDescriptor(v,key);
   if(!Object.hasOwn(d,'value'))throw Error('Accessor in NPC task record.');
   if(typeof d.value==='function')throw Error('Function in NPC task record.');
   seal(d.value);
  }
  Object.freeze(v);visiting.delete(v);return v;
 }
 const result=seal(task);if(result&&typeof result==='object')certified.add(result);return result;
}
export function sealImportedNPCTasks(world,{detach=false}={}){
 const tasks=world.society?.npcAmbitions?.tasks;if(!tasks)return;
 for(const id of Object.keys(tasks)){const task=tasks[id];if(task.status!=='active'&&!certified.has(task))tasks[id]=sealTerminalNPCTask(detach?structuredClone(task):task);}
}
export function cloneTransactionBody(body){
 const w=body.world,s=w.society,n=s?.npcAmbitions,tasks=n?.tasks;
 if(!tasks)return structuredClone(body);
 // Object spread replacement preserves original insertion positions. Clone
 // the mutable graph without the archive; reconstruct its ordered map.
 const shadow={...body,world:{...w,society:{...s,npcAmbitions:{...n,tasks:{}}}}};
 const d=structuredClone(shadow),dst=d.world.society.npcAmbitions.tasks;
 for(const id of Object.keys(tasks)){
  const t=tasks[id];dst[id]=t.status==='active'?structuredClone(t):certified.has(t)?t:sealTerminalNPCTask(structuredClone(t));
 }
 return d;
}

// Split trusted plain JSON containers, use native JSON.stringify on their
// individual children. Do not synthesize numeric/string escaping or change
// property order. Unknown subtrees remain native. This is not compression.
const split=new Set(['','world','world.actors','world.society','world.society.npcAmbitions','world.society.npcAmbitions.tasks','world.society.npcAmbitions.people','world.society.continuity','world.locality','world.gathering','world.events','journal','outcomes']);
const plain=v=>v!==null&&typeof v==='object'&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
function propertyJSON(key,value){
 // Native toJSON receives the actual containing key. Preserve it if an
 // object-form input has a native serializable custom value.
 if(value&&typeof value.toJSON==='function'){
  const label=JSON.stringify(key),wrapped=JSON.stringify({[key]:value});
  return wrapped==='{}'?undefined:wrapped.slice(label.length+2,-1);
 }
 return JSON.stringify(value);
}
function* chunks(v,path=''){
 if(!split.has(path)||v&&typeof v.toJSON==='function'||!plain(v)&&!Array.isArray(v)){
  yield JSON.stringify(v);return;
 }
 if(Array.isArray(v)){
  yield '[';for(let i=0;i<v.length;i++){if(i)yield ',';yield propertyJSON(String(i),v[i])??'null';}yield ']';return;
 }
 yield '{';let first=true;
 for(const k of Object.keys(v)){
  const value=v[k],child=path?path+'.'+k:k;
  // Match object property omission in native JSON.stringify.
  if(value===undefined||typeof value==='function'||typeof value==='symbol')continue;
  const useSplit=split.has(child)&&(plain(value)||Array.isArray(value))&&typeof value.toJSON!=='function';
  const serialized=useSplit?undefined:propertyJSON(k,value);
  if(!useSplit&&serialized===undefined)continue;
  if(!first)yield ',';first=false;yield JSON.stringify(k);yield ':';
  if(useSplit)yield* chunks(value,child);else yield serialized;
 }
 yield '}';
}
export function* canonicalJSONChunks(value){let buffer='';for(const piece of chunks(value)){if(piece===undefined)throw Error('Snapshot is not representable as JSON.');buffer+=piece;if(buffer.length>=65536){yield buffer;buffer='';}}if(buffer)yield buffer;}
export function exactSnapshotHash(value){const h=createHash('sha256');for(const c of canonicalJSONChunks(value))h.update(c);return h.digest('hex');}
export function canonicalJSONEquals(value,raw){let n=0;for(const c of canonicalJSONChunks(value)){if(!raw.startsWith(c,n))return false;n+=c.length;}return n===raw.length;}
