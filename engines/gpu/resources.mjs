// Document loading regression test. All traffic stays on an ephemeral loopback
// server. No user files, production requests or actual model packs are needed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {once} from 'node:events';

export async function resourceTest(browser) {
  const workers=['handwriting-worker','glm-worker','translation-worker','scan-detector','scan-unwarp','scan-palm-worker'];
  const scripts=new Map(['document-resources','ocr-runtime','ocr-accelerator','handwriting-preprocess',...workers]
    .map(name=>[name,readFileSync(new URL('../js/'+name+'.js',import.meta.url))]));
  const fixture='globalThis.ScanFixture={ok:true};';
  const hash=createHash('sha256').update(fixture).digest('hex');
  const logs=[],outside=[];
  let condition;
  const server=createServer((req,res)=>{
    const name=req.url.split('/').pop().replace('.js','');
    if(req.url==='/'){
      res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':
        "default-src 'self'; worker-src 'self'; script-src 'self' 'wasm-unsafe-eval'"});
      return res.end('<!doctype html><title>Local engine test</title><script src="js/document-resources.js"></script><script src="js/ocr-runtime.js"></script>');
    }
    const n=logs.filter(x=>x.url===req.url).length;
    logs.push({url:req.url,method:req.method,time:Date.now()});
    const data=scripts.get(name);
    if((workers.includes(name)||name==='scan-fixture') && !n){
      res.writeHead(503);return res.end();
    }
    res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});
    if(name==='scan-fixture')return res.end(fixture);
    if(name==='ocr-accelerator' && (!n||condition==='sri')){
      if(condition==='sri')return res.end('globalThis.unsafe=true;');
      // Truncate a response after valid HTTP headers.
      res.write(data.subarray(0,32768));
      setTimeout(()=>res.destroy(),45);return;
    }
    if(name==='boot')return res.end("self.postMessage({type:'loaded'});self.onmessage=()=>self.postMessage({type:'ready'});");
    res.end(data||'');
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const page=await browser.newPage({serviceWorkers:'block'});
  await page.context().route(/^https?:/,route=>{
    const r=route.request();
    if(r.method()==='GET'&&r.url().startsWith(origin+'/'))return route.continue();
    outside.push('unexpected request');return route.abort();
  });
  function check(path,count=2){
    const rows=logs.filter(row=>row.url===path);
    assert.equal(rows.length,count,path);
    assert(rows.every(r=>r.method==='GET'));
    if(count===2)assert(rows[1].time-rows[0].time>=340,path+' backoff');
  }
  try{
    await page.goto(origin);
    for(const name of workers){
      const retries=await page.evaluate(async name=>{
        let retries=0;
        const worker=await Model4AgentResources.worker('js/'+name+'.js',undefined,()=>retries++);
        worker.terminate();
        return retries;
      },name);
      assert.equal(retries,1);
      check('/js/'+name+'.js');
    }
    const asset=await page.evaluate(async hash=>{
      const path='scan-fixture.js';
      globalThis.Pdf4AgentPins={hashes:{[path]:hash}};
      const scan=await Model4AgentResources.scan(path,path,'ScanFixture');
      const blocked=await Model4AgentResources.script(path,'https://example.invalid/'+path).catch(e=>e.reason);
      return [scan.ok,blocked,!!globalThis.ScanFixture];
    },hash);
    assert.deepEqual(asset,[true,'gpu-origin',false]);
    check('/scan-fixture.js');
    for (condition of ['retry','sri','cancel','shared']){
      logs.length=0;
      await page.goto(origin);
      const result=await page.evaluate(async condition=>{
        Object.defineProperty(navigator,'gpu',{value:{requestAdapter:async()=>({info:{}})}});
        globalThis.Pdf4AgentHandwritingPackInfo={sha256:'4bf5122f344554c53bde2ebb8cd2b7e3d1600ad631c385a5d7cce23c7785459a',
          files:{ortJS:'ort',wasmLoader:'loader',wasmBinary:'wasm'}};
        const states=[];
        const runtime=Model4AgentOCR.create({backend:'gpu',loadScript:async()=>{},
          asset:path=>path.endsWith('worker.js')?'boot.js':path,
          zip:{loadAsync:async()=>({file:()=>({async:async()=>new Uint8Array([1])})})},
          onBackend:state=>states.push(state)});
        const controller=new AbortController();
        const start=signal=>runtime.handwriting({signal,smartCorrection:false,pack:new Uint8Array([1])})
          .then(session=>{session.close();return 'ready';},e=>e.name);
        if(condition==='cancel'||condition==='shared'){
          document.addEventListener('error',e=>{
            if(e.target.src?.includes('/ocr-accelerator.js'))setTimeout(()=>controller.abort(),60);
          },true);
        }
        const status=await Promise.all([start(controller.signal),...(condition==='shared'?[start()]:[])]);
        if(condition==='cancel')await new Promise(resolve=>setTimeout(resolve,450));
        return {states,status,unsafe:!!globalThis.unsafe};
      },condition);
      assert.equal(result.unsafe,false);
      check('/js/ocr-accelerator.js',condition==='cancel'?1:2);
      check('/boot.js',condition==='cancel'?0:1);
      if(condition==='cancel'){
        assert.deepEqual(result.status,['AbortError']);
        assert.deepEqual(result.states,[]);
        continue;
      }
      assert.deepEqual(result.status,condition==='shared'?['AbortError','ready']:['ready']);
      assert.deepEqual(result.states,[{mode:'handwriting',backend:condition==='sri'?'cpu':'webgpu',
        reason:condition==='sri'?'gpu-resource':'hardware',resourceRetried:true}]);
    }
    assert.deepEqual(outside,[]);
    console.log('PASS six document worker bootstraps, scan asset, bounded retries, SRI rejection, origin, cancellation and shared load');
  }finally{await page.close();server.close();}
}
