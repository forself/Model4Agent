// Exercise the production manager's failure boundaries with tiny fake packs.
// Only platform APIs are stubbed. No model downloads, data persistence or GPU needed.
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createHash,webcrypto} from 'node:crypto';
import assert from 'node:assert/strict';
const source=readFileSync(new URL('../manager.js',import.meta.url),'utf8');
const sha=s=>createHash('sha256').update(s).digest('hex');
async function scenario(kind,backend,fault=''){
  const llm=kind==='llm',text='mock archive '+kind,file=new Blob([text]);
  const pin={id:'test',kind,bytes:file.size,worker:[0,4],wasm:[4,6],weights:[6,file.size],
    chunks:[sha(text)],blockSize:256,workerSHA:sha('mock'),wasmSHA:sha(' a')};
  const launched=[],tokens=[],loaded=[],statuses=[],pins=[];
  let job=0;
  class Worker{
    constructor(url,{name}){
      this.gpu=name.endsWith('webgpu');
      launched.push(this.gpu?'gpu':'cpu');
    }
    terminate(){this.closed=true}
    postMessage(data){
      queueMicrotask(()=>{
        const send=data=>this.onmessage({data});
        if(data.type==='load'){
          if(this.gpu&&fault==='init')return this.onerror();
          if(this.gpu&&['gpu-device','gpu-session','gpu-validation','gpu-lost','gpu-adapter','gpu-worker','gpu-no-dispatch','unknown'].includes(fault))
            return send({type:'error',reason:fault});
          return send({type:'ready'});
        }
        job++;
        if(this.gpu&&fault==='cancel'){api.unload(kind);return this.onerror()}
        if(this.gpu&&fault==='run'){
          if(llm)send({type:'text',answer:'partial'});
          this.onerror();
          send({type:'done',answer:'stale'});
          return;
        }
        if(this.gpu&&fault==='invalid')return send({type:'done',result:[NaN]});
        if(!llm)assert.deepEqual([...data.texts],['original']);
        if(llm)send({type:'text',answer:'correct'});
        send(llm?{type:'done',answer:'correct'}:{type:'done',result:kind==='embedding'?[Array(384).fill(1)]:[1]});
      });
    }
  }
  const base=fault==='offline'?'file:///test/':'https://example.invalid/';
  const document={baseURI:base,currentScript:{src:base+'pkg/manager.js'},
    createElement:()=>({remove(){}}),head:{append(node){
      if(fault==='offline')assert.equal(node.integrity,undefined);
      else assert.match(node.integrity,/^sha256-/);
      pins.push(node.integrity);
      const path=new URL(node.src).pathname;
      loaded.push(path);
      if(fault==='resource-cancel'){
        node.onerror();queueMicrotask(()=>api.unload(kind));return;
      }
      if(fault==='offline'||fault==='missing'||(fault==='transient'&&loaded.length===1))return node.onerror();
      const script=readFileSync(new URL('../'+path.split('/').at(-1),import.meta.url),'utf8');
      vm.runInNewContext(script,{document:{currentScript:node}});
      if(fault==='corrupt')node.m4aParts[0]=node.m4aParts[0].slice(30);
      node.onload();
    }}};
  const context={Blob,Worker,document,location:new URL(document.baseURI),DOMException,URL,
    crypto:webcrypto,WebAssembly,DecompressionStream,Response,atob,setTimeout,clearTimeout,
    addEventListener(){},Model4AgentCatalog:[pin],
    navigator:{gpu:{async requestAdapter(){return fault==='off'?null:{info:{isFallbackAdapter:fault==='software'},
      features:new Set(fault==='no-f16'?[]:['shader-f16'])}}}}};
  vm.runInNewContext(source,context);
  const api=context.Model4Agent;
  api.subscribe(e=>statuses.push(e.state));
  await assert.rejects(api.load(new Blob([text.replace('mock','fail')]),{backend}),/ZIP/);
  assert.equal(launched.length,0);
  if(fault==='resource-cancel'){
    await assert.rejects(api.load(file,{backend}),{name:'AbortError'});
    await new Promise(r=>setTimeout(r,400));assert.equal(loaded.length,1);assert.deepEqual(launched,[]);return;
  }
  await api.load(file,{backend});
  const texts=['original'];
  const response=llm?api.generate({prompt:'question'},{onToken:v=>tokens.push(v)}):
    kind==='embedding'?api.embed(texts):api.rank('question',texts);
  texts[0]='different';
  if(fault==='cancel'){
    await assert.rejects(response,{name:'AbortError'});
    assert.deepEqual(launched,['gpu']);assert.equal(api.backend(kind),null);return;
  }
  const result=await response;
  if(llm)assert.equal(result,'correct');else assert.equal(result.flat()[0],1);
  const useGPU=backend!=='cpu'&&(llm||backend==='gpu')&&!['off','no-f16','software','missing','corrupt','offline'].includes(fault);
  const retry=useGPU&&['run','init','invalid','gpu-device','gpu-session','gpu-validation','gpu-lost','gpu-adapter','gpu-worker','gpu-no-dispatch','unknown'].includes(fault);
  assert.deepEqual(launched,useGPU?(retry?['gpu','cpu']:['gpu']):['cpu']);
  assert.equal(api.backend(kind).backend,launched.at(-1)==='gpu'?'webgpu':'cpu');
  const state=api.backend(kind);
  if(['missing','transient'].includes(fault)){
    assert.equal(loaded.length,2);
    assert.equal(loaded[0],loaded[1]);assert.equal(pins[0],pins[1]);
    assert.equal(state.resourceRetried,true);
  }else{
    assert.equal(state.resourceRetried,undefined);
    assert.equal(loaded.length,useGPU||['offline','corrupt'].includes(fault)?1:0);
  }
  const expected={missing:'gpu-resource',offline:'gpu-resource',corrupt:'gpu-integrity',transient:'',
    unknown:'gpu-init',run:'gpu-run',init:'gpu-worker'};
  if(fault in expected||fault.startsWith('gpu-'))assert.equal(state.reason,expected[fault]??fault);
  if(fault==='run'&&llm)assert.deepEqual(tokens,['partial','','correct']);
  if(['run','invalid'].includes(fault))assert(statuses.includes('backend'));
  assert.equal(job,['run','invalid'].includes(fault)?2:1);
  api.unload();
  assert.equal(api.backend(kind),null);
}
for(const kind of ['llm','embedding','reranker']){
  for(const mode of ['auto','cpu','gpu'])await scenario(kind,mode);
  for(const fault of ['init','run','invalid','off','software','missing','corrupt','cancel'])await scenario(kind,'gpu',fault);
  console.log('PASS GPU modes, local integrity, retry, cancellation, unload',kind);
}
await scenario('llm','auto','no-f16');
for(const kind of ['llm','embedding','reranker'])for(const fault of ['transient','offline','resource-cancel','gpu-device','gpu-session','gpu-lost','gpu-validation','unknown'])
  await scenario(kind,'gpu',fault);
console.log('PASS pinned transient retry, file fallback, cancellation and sanitized stage codes');
