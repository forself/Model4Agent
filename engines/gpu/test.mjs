// Model4Agent | MIT. Offline tests never fetch packs or persist input images.
import {chromium} from 'playwright';
import {build} from 'esbuild';
import {resourceTest} from './resources.mjs';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const root=fileURLToPath(new URL('../../',import.meta.url));
const packs=resolve(process.env.PDF4AGENT_PACKS||resolve(root,'../Pdf4Agent/dist'));
const file=p=>pathToFileURL(resolve(root,p)).href;
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'});
const errors=[],network=[];
async function open(){
  const p=await browser.newPage({offline:true,serviceWorkers:'block'});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
  await p.goto(file('index.html'));
  await p.addScriptTag({url:file('engines/js/document-resources.js')});
  await p.addScriptTag({url:file('engines/js/ocr-runtime.js')});
  return p;
}

// Simulate a working GPU on any computer. Exercise the actual retry, pixel
// transfer, listener cleanup, accelerator verification and abort paths.
async function policy(){
  const p=await open();
  const result=await p.evaluate(async()=>{
    const check=(value,message)=>{if(!value)throw Error(message)};
    let adapter=true,fault,created=0,closed=0;
    Object.defineProperty(navigator,'gpu',{value:{requestAdapter:async()=>adapter?{info:{isFallbackAdapter:false}}:null}});
    globalThis.Pdf4AgentGlmPack={read:async pack=>{
      if(!pack.ok)throw Error('glmIncorrect');
      return {bytes:new Uint8Array([1])};
    }};
    const pack=new Uint8Array([1]);
    globalThis.Pdf4AgentHandwritingPackInfo={sha256:'4bf5122f344554c53bde2ebb8cd2b7e3d1600ad631c385a5d7cce23c7785459a',files:{ortJS:'ort',wasmLoader:'loader',wasmBinary:'wasm'}};
    globalThis.ppPreprocess=()=>{};
    globalThis.Worker=class extends EventTarget{
      constructor(){super();created++}
      terminate(){closed++}
      postMessage(input,transfer){
        const msg=structuredClone(input,{transfer});
        const init=msg.type==='init';
        if(init)this.gpu=msg.gpu;
        if(fault==='hang'&&!init)return;
        let data=init?{type:'ready'}:{type:'result',lines:[{text:String(msg.rgba[0])}]};
        if(this.gpu&&fault===msg.type)data={type:'error',reason:'private diagnostic must never escape'};
        if(this.gpu&&init&&fault?.startsWith('gpu-'))data={type:'error',reason:fault};
        if(this.gpu&&fault==='invalid'&&!init)data={type:'result'};
        if(this.gpu&&fault==='limit'&&!init)data={type:'error',code:'glmLimit'};
        queueMicrotask(()=>this.dispatchEvent(new MessageEvent('message',{data})));
      }
    };
    const pixels=()=>({width:1,height:1,data:new Uint8ClampedArray([22,23,24,255])});
    const states=[];
    const runtime=backend=>Model4AgentOCR.create({backend,loadScript:async()=>{},zip:{loadAsync:async()=>({file:()=>({async:async()=>new Uint8Array([1])})})},
      onBackend:state=>states.push(state.reason)});
    for(const [mode,opts] of [['handwriting',{pack,smartCorrection:false}],['glm',{pack:{ok:true}}]]){
      for(const failure of ['init','page','invalid']){
        fault=failure;
        const session=await runtime('gpu').handwriting({mode,...opts});
        try{
          const image=pixels(),lines=await session.recognize(image);
          check(lines[0].text==='22' && !image.data.byteLength,'transferred page must survive retry');
          check(session.backend==='cpu' && states.at(-1)===(failure==='init'?'gpu-init':'gpu-run'),'failed retry');
          check((await session.recognize(pixels()))[0].text==='22','next page');
        }finally{session.close()}
      }
      for(const stage of ['gpu-adapter','gpu-device','gpu-session','gpu-lost','gpu-validation']){
        fault=stage;
        const s=await runtime('gpu').handwriting({mode,...opts});
        check(s.backend==='cpu'&&states.at(-1)===stage,'missing stage '+stage);
        s.close();
      }
      for(const [backend,hardware,reason] of [['cpu',true,'requested'],['gpu',false,'unavailable'],['auto',true,'hardware']]){
        fault=undefined;adapter=hardware;
        const s=await runtime(backend).handwriting({mode,...opts});
        check(states.at(-1)===reason,'wrong backend');
        s.close();
      }
      for(const [failure,code] of [['limit','glmLimit'],['hang','AbortError']]){
        fault=failure;
        const ac=new AbortController();
        const s=await runtime('gpu').handwriting({mode,...opts,signal:ac.signal});
        const n=created;
        const task=s.recognize(pixels()).then(()=>'',e=>e.name==='AbortError'?e.name:e.message);
        if(failure==='hang')ac.abort();
        check(await task===code && created===n,'cancel or input limits must not retry');
        s.close();
      }
    }
    for(const [pageCount,documentPixels,expected] of [[15,2999999,'cpu'],[16,2999999,'webgpu'],[2,3000000,'webgpu']]){
      const session=await runtime('auto').handwriting({pack,smartCorrection:false,pageCount,documentPixels});
      check(session.backend===expected,'wrong PP threshold');
      session.close();
    }
    const before=created;
    for(const [mode,invalid,code] of [['glm',{},'glmIncorrect'],['handwriting',new Uint8Array([2]),'packIncorrect']]){
      const failure=await runtime('gpu').handwriting({mode,pack:invalid,smartCorrection:false}).then(()=>'',e=>e.message);
      check(failure===code && created===before,'unverified archive reached a worker');
    }
    return {created,closed};
  });
  assert(result.created>0 && result.created===result.closed);
  await p.close();
  console.log('PASS document policy, unsupported adapter, error replay, cancellation, bad packs and PP thresholds');
}

// The opt-in suite uses the actual offline packs and the same bundled translation
// worker used by file URLs. A machine without WebGPU must still pass on CPU.
async function real(){
  const p=await open();
  const translation=await build({entryPoints:[resolve(root,'engines/js/translation-engine.js')],
    bundle:true,minify:true,format:'iife',globalName:'translation',platform:'browser',
    define:{'import.meta.url':'document.baseURI'},write:false});
  await p.addInitScript({content:translation.outputFiles[0].text+'\nglobalThis.translation=translation;'});
  await p.reload();
  await p.addScriptTag({url:file('engines/js/ocr-runtime.js')});
  await p.addScriptTag({url:file('node_modules/jszip/dist/jszip.min.js')});
  await p.evaluate(()=>{const i=document.createElement('input');i.type='file';i.id='test-pack';document.body.append(i)});
  const select=name=>p.locator('#test-pack').setInputFiles(resolve(packs,'Pdf4Agent-'+name+'.zip'));
  await select('translation');
  const translations=await p.evaluate(async()=>{
    const pages=Array.from({length:6},(_,i)=>({page:i+1,source:'請核對文件中的日期和金額。所有資料都在這台電腦上處理。'}));
    const translationPack=document.getElementById('test-pack').files[0];
    const routes=[];
    for(const backend of ['auto','gpu']){
      const states=[];
      const output=await translation.translateUnits(pages,{translationPack,source:'zh-Hant',target:'ja',backend,
        onBackend:item=>states.push(item)});
      routes.push({output,states});
    }
    return routes;
  });
  assert.deepEqual(translations[0].output,translations[1].output);
  for(const result of translations){
    assert(result.output.every(t=>t.pivot && t.translation));
    assert(result.states.some(r=>r.from==='en' && r.to==='ja'));
    assert(result.states.every(r=>r.backend==='cpu'||r.dispatch>0));
  }
  assert(translations[0].states.every(r=>r.backend==='cpu'));
  console.log('PASS translation, two stages',translations[1].states.at(-1));
  for(const mode of ['handwriting','glm']){
    await select(mode==='glm'?'glm-ocr':'handwriting');
    const outputs=await p.evaluate(async mode=>{
      const pack=document.getElementById('test-pack').files[0];
      const canvas=document.createElement('canvas');
      canvas.width=260;canvas.height=88;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='white';ctx.fillRect(0,0,260,88);
      ctx.font='48px sans-serif';ctx.fillStyle='black';ctx.fillText('2026',25,60);
      const results=[];
      for(const backend of ['gpu','cpu']){
        const session=await Model4AgentOCR.create({backend}).handwriting({mode,pack,smartCorrection:false});
        try{
          const lines=await session.recognize(ctx.getImageData(0,0,260,88));
          results.push({backend:session.backend,text:lines.map(l=>l.text).join('')});
        }finally{session.close()}
      }
      return results;
    },mode);
    assert(outputs[0].text.length>0 && outputs[0].text===outputs[1].text);
    assert.equal(outputs[1].backend,'cpu');
    console.log('PASS',mode,'same output',outputs[0].backend,'and CPU');
  }
  await p.close();
}
try{
  await policy();
  await resourceTest(browser);
  if(process.argv.includes('--packs'))await real();
  assert.deepEqual(network,[]);
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
