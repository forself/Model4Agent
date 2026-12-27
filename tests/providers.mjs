// Consent & transport integration with synthetic text only. All service hosts are intercepted.
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const args=process.argv.slice(2),arg=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const site=new URL(arg('--url',pathToFileURL(resolve(arg('--root','.'),'index.html')).href));
const local=site.protocol==='file:', width=Number(arg('--width',1366)), mobile=width<=768, channel=arg('--browser','chrome');
const dir='output/connect120-'+(local?'file':site.hostname)+'-'+channel+'-'+width;
await mkdir(dir,{recursive:true});
const report={pass:false,channel,width,fixture:true,tests:[],externalStartup:0,posts:0,lists:0,unexpected:[],errors:[]};
const browser=await chromium.launch({channel});
const ctx=await browser.newContext({viewport:{width,height:860},offline:local,isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});
const p=await ctx.newPage();
p.setDefaultTimeout(12000);
const key='a'.repeat(32);
const requests=[], assets=new Set(['','index.html','startup.css','vendor/bricks.js','startup.js','bridge.html','bridge.js'].map(s=>new URL(s,site).href));
let expected=null,loading=true,frames=0;
const bridge=new URL('bridge.html',site).href;
p.on('request',r=>{if(r.url()===bridge)frames++;});
p.on('pageerror',e=>report.errors.push(e.message.slice(0,160)));
await ctx.route(/^https?:/,route=>{
  const r=route.request(),url=new URL(r.url()),verb=r.method();
  if(!local&&assets.has(url.href)&&verb==='GET')return route.continue();
  if(['127.0.0.1:17431','127.0.0.1:11434','127.0.0.1:1234'].includes(url.host)){
    const headers={'access-control-allow-origin':r.headers().origin||'*','access-control-allow-methods':'POST,GET,OPTIONS',
      'access-control-allow-headers':'content-type,authorization','access-control-allow-private-network':'true'};
    if(!expected){report.unexpected.push(verb+' '+url.pathname);return route.abort();}
    if(verb==='OPTIONS')return route.fulfill({status:204,headers});
    const direct=url.port!=='17431';
    if(r.headers().cookie||r.headers().referer||r.headers().authorization!==(direct?undefined:'Bearer '+key)){
      report.errors.push('credential policy');return route.abort();
    }
    if(verb==='GET'){
      report.lists++;
      if(expected.dropOnce){expected.dropOnce=false;return route.abort('connectionreset')}
      if(expected.refuse)return route.fulfill({status:503,headers,json:{error:'busy'}});
      const rows=[{name:'test-chat'}];
      return route.fulfill({status:200,headers,json:direct?{models:rows}:{models:['test-chat']}});
    }
    requests.push([url.pathname,r.postData()]);
    report.posts++;
    if(expected.path!==url.pathname||JSON.stringify(expected.body)!==r.postData()){
      report.errors.push('request differed from preview');return route.abort();
    }
    const result={text:'Test answer <img id="invalid-render">'};
    const response=expected.error?{status:502,json:{error:'not-public-details'}}:
      {status:200,json:direct?{message:{content:result.text}}:result};
    expected=null;
    return route.fulfill({...response,headers});
  }
  if(loading&&!local&&r.resourceType()==='script')report.externalStartup++;
  else report.unexpected.push(url.host);
  return route.abort();
});
const ui=s=>p.locator(s);
const click=s=>mobile?p.tap(s):p.click(s);
async function select(id,value) {
  await click('#m4a-'+id+' [role=combobox]');
  await click('.dropdown__option[data-value="'+value+'"]:visible');
}
const checks=label=>{report.tests.push(label);console.log('PASS',label);};
const snap=s=>p.screenshot({path:dir+'/'+s+'.png'});
const fit=async()=>assert.ok(await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog[open]')].every(n=>n.scrollWidth<=n.clientWidth+1)));
const ready=()=>p.waitForFunction(()=>!document.getElementById('run').disabled);
async function preview(){
  const n=frames,posts=report.posts;
  await click('#run');
  await ui('#m4a-preview[open]').waitFor();
  assert.equal(frames,n);assert.equal(report.posts,posts);
  await fit();
  const raw=await ui('#m4a-payload').innerText();
  assert.ok(!raw.includes(key));
  assert.ok((await ui('#m4a-preview').innerText()).includes('確認本次傳送'));
  return JSON.parse(raw);
}
async function submit(path,body,error=false) {
  const n=requests.length;
  expected={path,body,error};
  await click('#m4a-confirm');
  await ready();
  assert.equal(requests.length,n+1);assert.equal(expected,null);
  if(error){
    assert.ok(!(await p.locator('body').innerText()).includes('not-public-details'));
    assert.ok(await ui('#result').isHidden());
  }else{
    assert.match(await ui('#result').textContent(),/Test answer/);
    assert.equal(await ui('#invalid-render').count(),0);
  }
}
try{
  await p.goto(site.href);
  await ui('#m4a-mode').waitFor();
  loading=false;
  assert.ok(await ui('#m4a-pair').isHidden());assert.equal(frames,0);
  await fit();
  checks('Offline default, no connector loaded');
  await select('mode','local');
  await click('#run');
  assert.equal(frames,0);assert.match(await ui('#runtime').textContent(),/配對碼/);
  await ui('#m4a-pair').fill(key);
  expected={};
  await click('#m4a-list');await p.waitForFunction(()=>!document.getElementById('m4a-list').disabled);
  expected=null;
  assert.equal(report.lists,1);assert.equal(await ui('#m4a-model').inputValue(),'test-chat');
  checks('Pair required, explicit local discovery without a prompt');
  await preview();await click('#m4a-decline');await ready();
  await preview();await p.keyboard.press('Escape');await ready();
  assert.equal(report.posts,0);checks('Cancel and Escape transmit nothing');
  await select('route','direct');
  const direct=await preview();await submit('/api/chat',direct);
  assert.equal(report.lists,2);
  checks('Direct localhost checks inventory, no pairing sent');
  expected={dropOnce:true};
  const requestList=async()=>{await click('#m4a-list');await p.waitForFunction(()=>!document.getElementById('m4a-list').disabled)};
  await requestList();
  assert.equal(report.lists,4);assert.equal(await ui('#m4a-model').inputValue(),'test-chat');
  expected={refuse:true};await requestList();assert.equal(report.lists,6);
  expected=null;checks('GET discovery retries once and stops after two transient failures');
  await select('route','relay');
  for(const id of ['ollama','lmstudio','openai','anthropic','gemini','deepseek']){
    if(id==='openai')await select('mode','cloud');
    await select('provider',id);
    await ui('#m4a-pair').fill(key);
    await ui('#m4a-model').fill('chosen-model');
    await ui('#m4a-max').fill('64');
    await ui('#query').fill('請核對文件 '+id);
    await ui('#passages').fill('一段測試文字。');
    const body=await preview();
    if(id==='openai')await snap('confirmation');
    assert.equal(body.model,'chosen-model');
    assert.match(body.messages.at(-1).content,new RegExp(id));
    assert.ok(body.messages.at(-1).content.includes('一段測試文字'));
    if(id==='anthropic')assert.equal(body.messages.length,1);
    await submit('/'+id+'/chat',body);
    checks(id+' exact reviewed payload, one click, plain text output');
  }
  await select('mode','hybrid');
  await ui('#m4a-pair').fill(key);
  await ui('#query').fill('發票含稅總額');
  await ui('#passages').fill('發票含稅總額為 6800 元。\n發票含稅說明。\nconfidential not selected');
  await ui('#connection').scrollIntoViewIfNeeded();await snap('hybrid');
  const chosen=await preview();
  assert.ok(chosen.messages.at(-1).content.includes('6800')&&!JSON.stringify(chosen).includes('confidential'));
  await submit('/openai/chat',chosen);
  checks('Local filtering before hybrid confirmation');
  await submit('/openai/chat',await preview(),true);
  checks('Failed request does not leak details, retry or switch provider');
  await preview();const before=[frames,report.posts];
  loading=true;
  await p.evaluate(()=>{location.hash='#private';});
  await p.waitForSelector('#m4a-mode',{state:'detached'});
  await ui('#m4a-import').waitFor();
  loading=false;
  assert.equal(await ui('#m4a-pair').count(),0);assert.equal(await ui('iframe').count(),0);
  assert.deepEqual([frames,report.posts],before);
  await p.evaluate(()=>{location.hash='';});
  assert.equal(await ui('#m4a-mode').count(),0);
  assert.deepEqual(await p.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
  checks('Sensitive lock cancels pending approval, clears controls and persists through hash removal');
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.unexpected,[]);
  report.pass=true;
}catch(e){await snap('error').catch(()=>{});throw e;}
finally{await writeFile(dir+'/report.json',JSON.stringify(report,null,2));await browser.close();}
