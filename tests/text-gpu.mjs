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
  const launched=[],tokens=[],loaded=[],statuses=[];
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
  const document={baseURI:'https://example.invalid/',currentScript:{src:'https://example.invalid/pkg/manager.js'},
    createElement:()=>({remove(){}}),head:{append(node){
      assert.match(node.integrity,/^sha256-/);
      const path=new URL(node.src).pathname;
      loaded.push(path);
      if(fault==='missing')return node.onerror();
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
  const useGPU=backend!=='cpu'&&(llm||backend==='gpu')&&!['off','no-f16','software','missing','corrupt'].includes(fault);
  const retry=useGPU&&['run','init','invalid'].includes(fault);
  assert.deepEqual(launched,useGPU?(retry?['gpu','cpu']:['gpu']):['cpu']);
  assert.equal(api.backend(kind).backend,launched.at(-1)==='gpu'?'webgpu':'cpu');
  if(useGPU||['missing','corrupt'].includes(fault))assert.equal(loaded.length,1);
  else assert.equal(loaded.length,0);
  if(fault==='run'&&llm)assert.deepEqual(tokens,['partial','','correct']);
  if(retry&&fault!=='init')assert(statuses.includes('backend'));
  assert.equal(job,retry&&fault!=='init'?2:1);
  api.unload();
  assert.equal(api.backend(kind),null);
}
for(const kind of ['llm','embedding','reranker']){
  for(const mode of ['auto','cpu','gpu'])await scenario(kind,mode);
  for(const fault of ['init','run','invalid','off','software','missing','corrupt','cancel'])await scenario(kind,'gpu',fault);
  console.log('PASS GPU modes, local integrity, retry, cancellation, unload',kind);
}
await scenario('llm','auto','no-f16');
