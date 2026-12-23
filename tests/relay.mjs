// No provider contact. Exercise the real HTTP listener against controlled upstream fixtures.
import {relay} from '../relay.mjs';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const api=globalThis.Model4AgentProviders;
const nativeFetch=globalThis.fetch;
const env=Object.fromEntries(api.services.filter(s=>s.key).map(s=>[s.key,'synthetic-'+s.id]));
const {code,server}=relay({env});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const host='http://127.0.0.1:'+server.address().port;
let count=0,attempts=0,current,expected,behavior='ok';
const pass=text=>{count++;console.log('PASS',text)};
const payload=s=>api.encode(s,'local-model','Test instruction','test question',63);
const json=x=>Response.json(x);
globalThis.fetch=async (url,opts)=>{
  ++attempts;
  assert.equal(opts.redirect,'error');
  const s=current;
  assert.ok(url===s.url||url===s.list);
  if(s.key){
    if(s.id==='anthropic'){
      assert.equal(opts.headers['x-api-key'],env[s.key]);assert.equal(opts.headers['anthropic-version'],'2023-06-01');
      assert.equal(opts.headers.Authorization,undefined);
    }else assert.equal(opts.headers.Authorization,'Bearer '+env[s.key]);
  }else assert.equal(opts.headers.Authorization,undefined);
  assert.equal(JSON.stringify(opts.headers).includes(code),false);
  if(url===s.list){
    assert.equal(opts.method,'GET');
    return json(s.id==='ollama'?{models:[{name:'local-model'},{name:'cloud-model',remote_host:'remote'},
      {name:'service:cloud'},{name:'service-cloud'}]}:{data:[{id:'local-model'}]});
  }
  assert.equal(opts.method,'POST');
  assert.equal(opts.body,JSON.stringify(expected));
  if(behavior==='denied')return new Response('secret failure upstream',{status:401});
  if(behavior==='rate')return new Response('secret failure upstream',{status:429});
  if(behavior==='bad')return json({untrusted:'raw error'});
  return json(s.id==='anthropic'?{content:[{type:'text',text:'OK'}]}:
    s.id==='ollama'?{message:{content:'OK'}}:{choices:[{message:{role:'assistant',content:'OK'}}]});
};
const send=(path,body,{token=code,origin='null',method=body?'POST':'GET',headers={}}={})=>
  nativeFetch(host+path,{method,headers:{Origin:origin,Authorization:'Bearer '+token,
    'Content-Type':'application/json',...headers},body:body?JSON.stringify(body):undefined});
try {
  current=api.find('openai');expected=payload(current);
  const pre=await send('/openai/chat',null,{method:'OPTIONS',headers:{'Access-Control-Request-Method':'POST'}});
  assert.equal(pre.status,204);assert.equal(pre.headers.get('access-control-allow-origin'),'null');
  assert.equal((await send('/openai/chat',expected,{origin:'https://untrusted.example'})).status,403);
  assert.equal((await send('/openai/chat',expected,{token:'invalid'})).status,401);
  assert.equal((await send('/openai/models')).status,404);
  assert.equal((await send('/unknown/chat',expected)).status,404);
  assert.equal(attempts,0);
  pass('Allowed origin, mandatory pairing and exact service paths');
  for(const body of [{...expected,url:'http://untrusted.example'},{...expected,tools:[{}]},
    {...expected,max_completion_tokens:2049},{...expected,messages:[...expected.messages,{role:'user',content:'other'}]}]){
    assert.equal((await send('/openai/chat',body)).status,400);
  }
  assert.equal(attempts,0);
  pass('Reject arbitrary URLs, tools, oversized token limits and history before forwarding');
  for(const s of api.services){
    current=s;expected=payload(s);
    if(s.local)assert.deepEqual((await (await send('/'+s.id+'/models')).json()).models,['local-model']);
    const r=await send('/'+s.id+'/chat',expected,{origin:'https://forself.github.io'});
    assert.equal(r.status,200);
    assert.equal(r.headers.get('cache-control'),'no-store');
    assert.deepEqual(await r.json(),{text:'OK'});
    pass(s.id+' correct endpoint, protocol, credential isolation and answer');
  }
  current=api.find('ollama');
  assert.equal((await (await send('/ollama/chat',api.encode(current,'service-cloud','','Q',8))).json()).error,'model');
  pass('Local inventory excludes cloud-backed entries');
  current=api.find('openai');expected=payload(current);
  for(const [mode,error] of [['denied','auth'],['rate','limit'],['bad','format']]){
    const before=attempts;
    behavior=mode;
    const r=await send('/openai/chat',expected);
    assert.deepEqual(await r.json(),{error});assert.equal(attempts,before+1);
    pass('Single sanitized response, no retry for '+mode);
  }
  delete env.OPENAI_API_KEY;
  const before=attempts;
  assert.deepEqual(await (await send('/openai/chat',expected)).json(),{error:'missing'});
  assert.equal(attempts,before);
  pass('Missing credentials never contact upstream');
  console.log(count+' relay checks complete');
} finally {
  globalThis.fetch=nativeFetch;
  server.close();server.closeAllConnections();
}
