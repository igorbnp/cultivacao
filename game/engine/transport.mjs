// Cultivação lab: transport boundary only, not a world authority.
export class AdapterError extends Error {
  constructor(code, message) { super(message); this.name = 'AdapterError'; this.code = code; }
}
const fail = (code, msg) => { throw new AdapterError(code, msg); };
const bytes = s => Buffer.byteLength(s, 'utf8');
const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v);

// JSON.parse silently accepts duplicate keys; reject them before accepting a
// proposal. Restrict size externally and depth here; no repair of broken JSON.
export function strictJson(s, maxDepth=64) {
  if (typeof s !== 'string') fail('INVALID_JSON', 'Expected JSON text.');
  let i=0;
  const ws=()=>{ while (i<s.length && /[ \r\n\t]/.test(s[i])) i++; };
  const str=()=>{
    if(s[i++] !== '"') fail('INVALID_JSON','Expected string.');
    const start=i-1;
    while(i<s.length) {
      if(s[i] === '\\') {i+=2; continue;}
      if(s[i++] === '"') {
        try { return JSON.parse(s.slice(start,i)); } catch { fail('INVALID_JSON','Malformed string.'); }
      }
    }
    fail('INVALID_JSON','Unterminated string.');
  };
  const parse = depth => {
    if(depth>maxDepth) fail('INVALID_JSON','JSON nesting limit exceeded.');
    ws(); const c=s[i];
    if(c==='{') {
      i++;ws();const seen=new Set(); if(s[i]==='}') {i++;return;}
      while(true) {
        ws();const key=str();
        if(seen.has(key)) fail('INVALID_JSON','Duplicate JSON key.');
        seen.add(key);ws();if(s[i++]!==':') fail('INVALID_JSON','Expected colon.');
        parse(depth+1);ws();
        if(s[i]==='}') {i++;return;}
        if(s[i++]!==',') fail('INVALID_JSON','Expected comma.');
      }
    }
    if(c==='[') {
      i++;ws();if(s[i]===']'){i++;return;}
      while(true) {
        parse(depth+1);ws();if(s[i]===']'){i++;return;}
        if(s[i++]!==',') fail('INVALID_JSON','Expected comma.');
      }
    }
    if(c==='"'){str();return;}
    const token=s.slice(i).match(/^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/)?.[0];
    if(!token) fail('INVALID_JSON','Expected value.');
    i+=token.length;
  };
  parse(0);ws();if(i!==s.length) fail('INVALID_JSON','Trailing text.');
  try {return JSON.parse(s,(_k,v)=> {if(typeof v==='number'&&!Number.isFinite(v)) fail('INVALID_JSON','Nonfinite number.');return v;});}
  catch(e){if(e instanceof AdapterError) throw e;fail('INVALID_JSON','Malformed JSON.');}
}

function ensureInt(name,n,lo,hi) {
  if(!Number.isSafeInteger(n)||n<lo||n>hi) fail('CONFIG',name+' out of range.');
}
function checkMessages(messages) {
  if(!Array.isArray(messages)||messages.length===0||[...messages].some(m=>
    !plain(m)||!['system','user','assistant'].includes(m.role)||typeof m.content!=='string'||
    Object.keys(m).some(k=>k!=='role'&&k!=='content')))
    fail('CONFIG','Invalid messages.');
}
const validLoopback = h => h==='localhost'||h==='127.0.0.1'||h==='[::1]';
function endpoint(provider,baseUrl,allowNonLoopback) {
  let url;try{url=new URL(baseUrl)}catch{fail('CONFIG','Invalid base URL.');}
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.search||url.hash)
    fail('CONFIG','Use an explicit HTTP(S) base URL without embedded secrets.');
  if(!allowNonLoopback&&!validLoopback(url.hostname)) fail('CONFIG','Non-loopback endpoint requires explicit opt-in.');
  // Base path is server root, or /v1 for OpenAI-compatible endpoint.
  let path=url.pathname.replace(/\/+$/,'');
  if(provider==='ollama') url.pathname=path+'/api/chat';
  else url.pathname=path.endsWith('/v1')?path+'/chat/completions':path+'/v1/chat/completions';
  return url.href;
}
async function readLimited(res,maxBytes) {
  const declared=res.headers?.get('content-length');
  if(declared!==null&&Number(declared)>maxBytes) fail('RESPONSE_TOO_LARGE','Response exceeds byte budget.');
  if(!res.body?.getReader) fail('TRANSPORT','Response body unavailable.');
  const reader=res.body.getReader();let n=0;const decoder=new TextDecoder('utf-8',{fatal:true});
  let out='';
  try {
    while(true) {
      const {done,value}=await reader.read();if(done)break;
      n+=value.byteLength;if(n>maxBytes) fail('RESPONSE_TOO_LARGE','Response exceeds byte budget.');
      out+=decoder.decode(value,{stream:true});
    }
    out+=decoder.decode();return out;
  } catch(e) { if(e instanceof AdapterError)throw e;fail('TRANSPORT','Unreadable response.'); }
  finally {reader.releaseLock();}
}

// Essential projection and declaration never silently truncated. History is
// optional, newest whole turns first; no hidden world data retrieval here.
export function composeMessages({system,projection,playerText,history=[],schema,maxInputBytes=32768}) {
  ensureInt('input byte limit',maxInputBytes,128,8*1024*1024);
  if(typeof system!=='string'||typeof playerText!=='string'||!Array.isArray(history)||!plain(schema)||!plain(projection))
    fail('CONFIG','Invalid prompt inputs.');
  const base=[{role:'system',content:system+'\nReturn only JSON matching this schema: '+JSON.stringify(schema)},
    {role:'user',content:JSON.stringify({projection,playerText})}];
  const size=ms=>bytes(JSON.stringify({messages:ms,schema}));
  if(size(base)>maxInputBytes) fail('CONTEXT_TOO_LARGE','Essential projection/intent exceed byte budget.');
  const kept=[];for(let i=history.length-1;i>=0;i--){
    const t=history[i];if(!plain(t)||typeof t.user!=='string'||typeof t.assistant!=='string')
      fail('CONFIG','Invalid whole history turn.');
    const pair=[{role:'user',content:t.user},{role:'assistant',content:t.assistant}];
    if(size([base[0],...pair,...kept,base[1]])>maxInputBytes)break;
    kept.unshift(...pair);
  }
  return {messages:[base[0],...kept,base[1]],droppedTurns:history.length-kept.length/2};
}

export function createAdapter({provider='openai-compatible',baseUrl,model,fetchImpl=globalThis.fetch,
  timeoutMs=30000,maxInputBytes=32768,maxResponseBytes=65536,maxOutputTokens=1024,
  allowNonLoopback=false,apiKey,structured=true}={}) {
  if(!['openai-compatible','ollama'].includes(provider)||typeof model!=='string'||!model||typeof fetchImpl!=='function')
    fail('CONFIG','Explicit model and supported transport required.');
  ensureInt('timeoutMs',timeoutMs,1,300000);ensureInt('maxInputBytes',maxInputBytes,128,8*1024*1024);
  ensureInt('maxResponseBytes',maxResponseBytes,128,8*1024*1024);ensureInt('maxOutputTokens',maxOutputTokens,1,65536);
  if(apiKey!==undefined&&(typeof apiKey!=='string'||!apiKey))fail('CONFIG','Invalid API key.');
  const url=endpoint(provider,baseUrl,allowNonLoopback);
  async function generate({messages,schema,validate,signal}={}) {
    checkMessages(messages);
    if(!plain(schema)||typeof validate!=='function') fail('CONFIG','Schema and independent validator required.');
    const body={model,messages,stream:false};
    if(provider==='ollama') {
      body.options={num_predict:maxOutputTokens};
      if(structured)body.format=schema;
    } else {
      body.max_tokens=maxOutputTokens;
      if(structured)body.response_format={type:'json_schema',json_schema:{name:'cultivacao_proposal',schema,strict:true}};
    }
    // Byte upper guard, not tokenization guarantee. No implicit remote fallback.
    const encoded=JSON.stringify(body);
    if(bytes(encoded)>maxInputBytes)fail('CONTEXT_TOO_LARGE','Request exceeds byte budget.');
    const ctl=new AbortController();let timer;let cancel;
    const deadline=new Promise((_resolve,reject)=>{
      const stop=(code,message)=>{reject(new AdapterError(code,message));ctl.abort();};
      timer=setTimeout(()=>stop('TIMEOUT','Generation timed out.'),timeoutMs);
      cancel=()=>stop('CANCELLED','Generation cancelled.');
      if(signal){if(signal.aborted)cancel();else signal.addEventListener('abort',cancel,{once:true});}
    });
    const request=async()=>{
      if(ctl.signal.aborted) fail('CANCELLED','Generation cancelled.');
      const headers={'Content-Type':'application/json'};
      if(apiKey)headers.Authorization='Bearer '+apiKey;
      const response=await fetchImpl(url,{method:'POST',headers,body:encoded,signal:ctl.signal,redirect:'error'});
      if(ctl.signal.aborted) fail('CANCELLED','Generation cancelled.');
      if(!response?.ok) fail('HTTP','Inference returned HTTP '+(response?.status??'unknown')+'.');
      const raw=await readLimited(response,maxResponseBytes);
      if(ctl.signal.aborted) fail('CANCELLED','Generation cancelled.');
      const wrapper=strictJson(raw);
      let content;
      if(provider==='ollama') {
        if(wrapper?.done!==true||wrapper?.done_reason!=='stop') fail('INCOMPLETE','Inference did not finish normally.');
        if(wrapper?.message?.tool_calls?.length) fail('INVALID_OUTPUT','Tool calls are not permitted.');
        content=wrapper?.message?.content;
      } else {
        if(wrapper?.choices?.length!==1||wrapper.choices[0]?.finish_reason!=='stop') fail('INCOMPLETE','Inference did not finish normally.');
        if(wrapper.choices[0]?.message?.tool_calls?.length) fail('INVALID_OUTPUT','Tool calls are not permitted.');
        content=wrapper.choices[0]?.message?.content;
      }
      if(typeof content!=='string') fail('INVALID_OUTPUT','Missing JSON content.');
      let value;try{value=strictJson(content);}catch{fail('INVALID_OUTPUT','Invalid proposal JSON.');}
      let valid;try{valid=validate(value);}catch{fail('INVALID_OUTPUT','Proposal validator rejected output.');}
      if(valid!==true)fail('INVALID_OUTPUT','Proposal fails independent validation.');
      return value;
    };
    try {return await Promise.race([deadline,request()]);}
    catch(e){if(e instanceof AdapterError)throw e;fail('TRANSPORT','Inference transport failed.');}
    finally {clearTimeout(timer);if(signal)signal.removeEventListener('abort',cancel);ctl.abort();}
  }
  // Retrying a proposal through the caller is explicit; transport never commits.
  return Object.freeze({generate});
}
