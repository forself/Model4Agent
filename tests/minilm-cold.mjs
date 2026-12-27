// Real first loads with a fresh browser context and verified Model4Agent-MiniLM.zip.
// node tests/minilm-cold.mjs --root output/extracted-... [--url https://.../ --repeat 3]
// --model minilm|mmarco|qwen-05|qwen-15, --fault-only for interrupted and tampered transfers.
import '../catalog.js';
import { chromium } from 'playwright';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { once } from 'node:events';
const argv=process.argv.slice(2);
const arg=(name,def)=>argv.includes(name)?argv[argv.indexOf(name)+1]:def;
const root=resolve(arg('--root','.')),out=arg('--out','output/minilm-cold');
const remote=arg('--url',''),channel=arg('--browser','chrome'),repeat=Number(arg('--repeat','3'));
assert(Number.isInteger(repeat)&&repeat>=1);
const digest=(b,enc='hex')=>createHash('sha256').update(b).digest(enc);
const read=path=>readFileSync(resolve(root,path));
const manifest=JSON.parse(read('manifest.json'));
const id=arg('--model','minilm'),model=Model4AgentCatalog.find(m=>m.id===id);assert(model);
const llm=model.kind==='llm',faultOnly=argv.includes('--fault-only');
const asset=llm?'qwen-accelerator.js':'semantic-accelerator.js',pin='sha256-'+digest(read(asset),'base64');
for(const path of ['startup.js',asset,'index.html','vendor/bricks.js'])assert.equal(digest(read(path)),manifest.entries[path]);
const zip=resolve(arg('--pack','dist/'+model.archive));
const file=pathToFileURL(resolve(root,'index.html')).href,results=[];
mkdirSync(out,{recursive:true});
let calls=0,fault='';
const srv=createServer((req,res)=>{
  const name=req.url==='/'?'index.html':req.url.slice(1);
  if(!Object.hasOwn(manifest.entries,name))return res.writeHead(404).end();
  const b=read(name);
  const mime=name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html';
  res.writeHead(200,{'Content-Type':mime,'Content-Length':b.length,'Cache-Control':'no-store'});
  if(name===asset){
    calls++;
    if(fault==='disconnect'&&calls===1){
      res.write(b.subarray(0,Math.min(131072,Math.floor(b.length/2))));setTimeout(()=>res.destroy(),50);return;
    }
    if(fault==='sri')b[b.length-1]^=1;
  }
  res.end(b);
});
if(!remote){srv.listen(0,'127.0.0.1');await once(srv,'listening')}
const site=remote||'http://127.0.0.1:'+srv.address().port+'/';
const browser=await chromium.launch({channel,args:process.env.GPU_LUID?['--use-adapter-luid='+process.env.GPU_LUID]:[]});
async function trial(mode,width,iteration,failure=''){
  calls=0;fault=failure;
  const local=mode==='file',url=local?file:site,ctx=await browser.newContext({offline:local,
    viewport:{width,height:width===1366?900:1024},hasTouch:width<1000,isMobile:width<1000,serviceWorkers:'block'});
  const p=await ctx.newPage(),requests=[],errors=[],unexpected=[],workers=[];
  const expected=new URL(asset,url).href;
  await ctx.route(/^https?:/,route=>{
    const r=route.request(),allow=['','index.html','startup.css','vendor/bricks.js','startup.js',asset];
    if(!local&&r.method()==='GET'&&allow.some(v=>new URL(v,url).href===r.url()))return route.continue();
    unexpected.push(r.resourceType());return route.abort();
  });
  p.on('pageerror',e=>errors.push(e.name));
  p.on('worker',w=>workers.push(w.url().split(':')[0]));
  p.on('request',r=>{if(r.url()===expected)requests.push({start:Date.now()})});
  p.on('response',r=>{if(r.url()===expected)requests.at(-1).status=r.status()});
  p.on('requestfailed',r=>{if(r.url()===expected)requests.at(-1).failure=r.failure()?.errorText});
  p.on('requestfinished',r=>{if(r.url()===expected)requests.at(-1).complete=true});
  try{
    await p.goto(url,{waitUntil:'load'});
    await p.waitForSelector('#m4a-import');
    assert.equal(await p.evaluate(()=>Model4Agent.version),manifest.version);
    await p.evaluate(asset=>{
      window.pins=[];
      new MutationObserver(events=>{
        for(const event of events)for(const n of event.addedNodes)
          if(n.tagName==='SCRIPT'&&n.src.endsWith('/'+asset))window.pins.push(n.integrity);
      }).observe(document.head,{childList:true});
    },asset);
    const click=s=>width<1000?p.tap(s):p.click(s);
    await click('#m4a-compute .dropdown__selector');
    await click('.dropdown__menu:visible [data-value="gpu"]');
    const start=Date.now(),chooser=p.waitForEvent('filechooser');
    await click('#m4a-import');await (await chooser).setFiles(zip);
    await p.waitForFunction(m=>Model4Agent.active(m.kind)?.id===m.id,model,{timeout:150000});
    const loadMs=Date.now()-start;
    await click('#run');
    await p.waitForFunction(isLLM=>{const text=document.querySelector('#result').textContent;return !document.querySelector('#run').disabled&&(isLLM?/七|7/.test(text):text.startsWith('第 1 段'))},llm,{timeout:90000});
    const state=await p.evaluate(kind=>({device:Model4Agent.backend(kind),pins:window.pins,
      overflow:document.documentElement.scrollWidth-innerWidth,bricks:document.querySelectorAll('button:not([data-bricks-mounted])').length}),model.kind);
    const row={id,mode,width,iteration,failure,loadMs,runMs:Date.now()-start-loadMs,...state,requests,workers,unexpected,errors};
    results.push(row);
    assert.equal(state.device.backend,failure==='sri'?'cpu':'webgpu',JSON.stringify(row));
    assert.equal(state.device.reason,failure==='sri'?'gpu-resource':'');
    assert.equal(!!state.device.resourceRetried,!!failure);
    assert.deepEqual(state.pins,Array(failure?2:1).fill(local?'':pin));
    if(!local)assert.equal(requests.length,failure?2:1);
    if(failure)assert.equal(calls,2);
    if(failure==='disconnect')assert(requests[0].failure&&requests[1].complete);
    assert.equal(state.overflow,0);assert.equal(state.bricks,0);
    assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
    row.pass=true;console.log('PASS',mode,width,iteration,failure||'cold',state.device.backend,loadMs);
  }finally{
    writeFileSync(out+'/results.json',JSON.stringify({version:manifest.version,channel,browser:browser.version(),assetHash:manifest.entries[asset],results},null,2));
    await ctx.close();
  }
}
try{
  if(!remote){
    await trial('http',1366,1,'disconnect');
    await trial('http',390,1,'sri');
  }
  if(!faultOnly)for(const mode of remote?['azure']:['file','http'])for(let i=1;i<=repeat;i++)
    for(const width of [1366,768,390])await trial(mode,width,i);
}finally{await browser.close();if(!remote)srv.close()}
