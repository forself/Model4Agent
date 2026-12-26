import {chromium} from 'playwright';
import {mkdir,writeFile,stat} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import '../catalog.js';
const args=process.argv.slice(2),arg=(n,d)=>args.includes(n)?args[args.indexOf(n)+1]:d;
const site=new URL(arg('--url',pathToFileURL(resolve(arg('--root','.'),'index.html')).href));
const local=site.protocol==='file:',full=args.includes('--packs');
const channel=arg('--browser','chrome'),width=Number(arg('--width','1366'));
const checkGPU=args.includes('--gpu');
const resultDir=arg('--out','output/170-'+(local?'file':site.hostname)+'-'+channel+'-'+width+'-'+(full?'full':'ui'));
await mkdir(resultDir,{recursive:true});
const check={pass:false,channel,width,site:site.href,tests:[],inference:[],errors:[],network:[],extraScript:0};
const browser=await chromium.launch({channel,args:process.env.GPU_LUID?['--use-adapter-luid='+process.env.GPU_LUID]:[]});
const ctx=await browser.newContext({offline:local,serviceWorkers:'block',viewport:{width,height:900},hasTouch:width<=768,isMobile:width<=768});
const p=await ctx.newPage();
const allowed=new Set(['','index.html','startup.css','vendor/bricks.js','startup.js'].map(x=>new URL(x,site).href));
let started=false;
await ctx.route(/^https?:/i,route=>{
  const r=route.request();
  if(!local&&started&&r.method()==='GET'&&r.resourceType()==='script'&&['semantic-accelerator.js','qwen-accelerator.js'].some(name=>new URL(name,site).href===r.url()))return route.continue();
  if(!local&&!started&&allowed.has(r.url())&&r.method()==='GET')return route.continue();
  if(!local&&!started&&r.resourceType()==='script')check.extraScript++;
  else check.network.push(r.url());
  return route.abort();
});
p.on('pageerror',e=>check.errors.push(e.message));
p.on('response',r=>{if(r.status()>=400)check.errors.push([r.url(),r.status()]);});
const test=label=>{check.tests.push(label);console.log('PASS',label)};
const ids=globalThis.Model4AgentCatalog;
const click=selector=>width<=768?p.tap(selector):p.click(selector);
const wait=async fn=>p.waitForFunction(fn,undefined,{timeout:180000});
const shot=name=>p.screenshot({path:resultDir+'/'+name+'.png',fullPage:true});
const fit=async()=>assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
const active=()=>p.evaluate(()=>['llm','embedding','reranker'].map(kind=>Model4Agent.active(kind)?.id||null));
async function openPage(privateSession=false){
  started=false;
  await ctx.setOffline(local);
  await p.goto(new URL(privateSession?'index.html#private':site.href,site).href);
  await p.waitForSelector('#m4a-import');
  if(!local&&!checkGPU)await ctx.setOffline(true);
  started=true;
}
try{
  await openPage();
  assert.equal(await p.locator('button:not([data-bricks-mounted])').count(),0);
  assert.equal(await p.locator('#run:disabled').count(),1);
  await fit();await shot('manager');
  test('Cold start, Bricks controls, no model or horizontal overflow');
  for(const m of ids){
    await click('#m4a-pick-'+m.id);
    assert.equal(await p.locator('#m4a-download').getAttribute('href'),m.url);
    assert.equal(await p.locator('.m4a-title').textContent(),m.name);
    await click('.m4a-source summary');
    assert.ok((await p.locator('.m4a-source code').innerText()).includes(m.sha256));
    await fit();
    await click('.m4a-source summary');
    test('Select, download and inspect '+m.id);
  }
  await p.setInputFiles('#m4a-file',{name:'invalid.zip',mimeType:'application/zip',buffer:Buffer.from('incorrect')});
  await wait(()=>document.querySelector('#m4a-status').dataset.error==='true');
  assert.deepEqual(await active(),[null,null,null]);
  test('Reject unsupported ZIP');
  if(full){
    const paths=ids.map(m=>resolve(m.id==='qwen-05'?arg('--legacy','../Knowledge4Agent/dist/Knowledge4Agent-Qwen.zip'):'dist/'+m.archive));
    for(const [i,m]of ids.entries())assert.equal((await stat(paths[i])).size,m.bytes);
    await p.setInputFiles('#m4a-file',paths[2]);
    await p.locator('#m4a-cancel').waitFor({state:'visible'});
    await click('#m4a-cancel');
    await wait(()=>document.querySelector('#m4a-status').innerText.includes('取消'));
    assert.deepEqual(await active(),[null,null,null]);
    test('Cancel load and clear pending worker');
    const tamper=await p.evaluate(async()=>{
      const m=Model4AgentCatalog[2];
      const original=window.Worker;
      let starts=0;
      window.Worker=class extends original {constructor(...a){starts++;super(...a)}};
      const input=document.querySelector('#m4a-file');
      try {
        const dummy=new Blob([new Uint8Array(m.bytes)]);
        try {await Model4Agent.load(dummy);return false;} catch {return starts===0;}
      }finally{window.Worker=original;}
    });
    assert.ok(tamper);
    test('Reject a same-size invalid pack before worker creation');
    for(const i of [0,2,3,1]){
      const m=ids[i];
      const requested=i===0?'auto':'gpu';
      if(checkGPU&&i===2){
        await click('#m4a-compute .dropdown__selector');
        await click('.dropdown__menu:visible [data-value="gpu"]');
      }
      const t=Date.now();
      const picker=p.waitForEvent('filechooser');
      await click('#m4a-import');
      await (await picker).setFiles(paths[i]);
      await wait(()=>!document.querySelector('#m4a-status').hidden && document.querySelector('#m4a-progress').hidden);
      if(!((await active()).includes(m.id)))throw Error('load '+m.id+' '+await p.locator('#m4a-status').textContent());
      const loadMs=Date.now()-t;
      assert.equal(await p.locator('#run:enabled').count(),1);
      const runAt=Date.now();
      await click('#run');
      await wait(()=>!document.querySelector('#run').disabled||!document.querySelector('#runtime').innerText.includes('執行'));
      const output=await p.locator('#result').textContent();
      const device=await p.evaluate(kind=>Model4Agent.backend(kind),m.kind);
      if(checkGPU){assert.equal(device.requested,requested);assert.equal(device.backend,'webgpu',JSON.stringify(device))}
      check.inference.push({id:m.id,device,loadMs,inferenceMs:Date.now()-runAt,output});
      assert.ok(m.kind==='llm'?/七|7/.test(output):output.startsWith('第 1 段'),m.id+' '+output);
      await fit();await shot(m.id);
      test('Load, execute, validate results '+m.id);
    }
    assert.deepEqual(await active(),['qwen-15','minilm','mmarco']);
    test('LLM replacement preserves embedding and reranking');
    await click('#run');
    await click('#stop');
    assert.deepEqual(await active(),[null,'minilm','mmarco']);
    assert.ok(await p.locator('#result').isHidden());
    await click('#m4a-unload-reranker');await click('#m4a-unload-embedding');
    assert.deepEqual(await active(),[null,null,null]);
    test('Interrupt generation, clear text and unload independently');
    if(checkGPU){
      await click('#m4a-compute .dropdown__selector');
      await click('.dropdown__menu:visible [data-value="cpu"]');
      await p.setInputFiles('#m4a-file',paths[2]);
      await wait(()=>Model4Agent.active('embedding')?.id==='minilm');
      assert.equal(await p.evaluate(()=>Model4Agent.backend('embedding').reason),'requested');
      await click('#run');
      await wait(()=>document.querySelector('#result').innerText.startsWith('第 1 段'));
      await fit();
      test('Manual CPU inference');
    }
  }
  await p.goto('about:blank');
  await openPage(true);
  assert.equal(await p.locator('a[href^=http]:visible').count(),0);
  assert.equal(await p.locator('#m4a-download').getAttribute('href'),null);
  assert.deepEqual(await active(),[null,null,null]);
  assert.equal(await p.evaluate(async()=>localStorage.length+(await indexedDB.databases()).length),0);
  assert.deepEqual(check.network,[]);assert.deepEqual(check.errors,[]);
  test('Private mode, no external links, storage or unexpected inference requests');
  check.pass=true;
} catch(e){await shot('error').catch(()=>{});throw e;}
finally{await writeFile(resultDir+'/report.json',JSON.stringify(check,null,2));await browser.close();}
