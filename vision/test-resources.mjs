// Exercise real signed accelerator downloads and fault recovery in Model4Agent
// and Image4Agent. Failed operations must never send a file or input pixels.
// node vision/test-resources.mjs --app image --root ../Image4Agent/dist/web --all --width 390
// --file tests an extracted ZIP. --url tests only the specified website.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import './vision.js';

const str={type:'string'},flag={type:'boolean'};
const {values:opt}=parseArgs({options:{
  app:str,root:str,url:str,file:flag,width:str,all:flag,only:str,browser:str,'use-adapter-luid':str,'packs-dir':str
}});
const project=fileURLToPath(new URL('../',import.meta.url));
const image=opt.app==='image',channel=opt.browser||'chrome';
assert(image||opt.app==='model');
assert(!(opt.url&&(opt.file||opt.root)));
const widths=opt.width?[+opt.width]:[1366,768,390];
const adapter=opt['use-adapter-luid'];
assert(!adapter||/^\d+,\d+$/.test(adapter));
const root=resolve(opt.root||(image?resolve(project,'../Image4Agent'):project));
const acc='vision/accelerator.js';
const sri='sha256-'+createHash('sha256').update(await readFile(resolve(project,acc))).digest('base64');
const files=['index.html',acc,...(image?['assets/studio.js','assets/studio.css']:['vendor/bricks.js','startup.css','startup.js'])];
const all=Model4AgentVision.catalog;
const packs=opt.only?all.filter(m=>opt.only.split(',').includes(m.id)):opt.all?all:all.filter(m=>m.id==='u2netp');
assert(packs.length&&(!opt.all||packs.length===7));
assert(!opt.only||packs.length===opt.only.split(',').length);
const zip=pack=>resolve(opt['packs-dir']||resolve(project,'dist/vision'),pack.archive);
for(const pack of packs)assert.equal(createHash('sha256').update(await readFile(zip(pack))).digest('hex'),pack.sha256);
const browser=await chromium.launch({channel,args:adapter?['--use-adapter-luid='+adapter]:[]});
let base,server;
try {
  if(opt.url){
    base=new URL(opt.url);
    assert.equal(base.protocol,'https:');assert(!base.search&&!base.hash&&!base.username&&!base.password);
    if(!base.pathname.endsWith('/'))base.pathname+='/';
  }else if(opt.file){
    base=pathToFileURL(resolve(root,'index.html'));
  }else{
    server=createServer(async(req,res)=>{
      const name=req.url==='/'?'index.html':req.url.slice(1);
      if(req.method!=='GET'||!files.includes(name))return res.writeHead(404).end();
      try{
        const content=await readFile(resolve(root,name));
        const type=name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html';
        res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store'}).end(content);
      }catch{res.writeHead(500).end()}
    });
    server.listen(0,'127.0.0.1');await once(server,'listening');
    base=new URL('http://127.0.0.1:'+server.address().port+'/');
  }
  for(const width of widths)await exercise(width);
}finally{server?.close();await browser.close()}

async function exercise(width){
  assert(width>=320&&width<=3840);
  const touch=width<1000,height=touch?(width>=750?1024:844):900;
  const target=new URL(acc,base).href;
  const allowed=new Set([base.href,...files.map(f=>new URL(f,base).href)]);
  const results={app:opt.app,width,channel,version:browser.version(),touch,protocol:base.protocol,rows:[],pass:false};
  const output=resolve(project,'output/vision/resources-'+opt.app+'-'+base.protocol.slice(0,-1)+'-'+width+'.json');
  await mkdir(resolve(project,'output/vision'),{recursive:true});
  try{
    const cases=opt.file?['missing','corrupt']:['transient','missing','tamper','corrupt','cancel','cpu'];
    for(const name of cases){
      const list=['transient','missing'].includes(name)?packs:[packs.find(m=>m.id==='u2netp')||packs[0]];
      for(const pack of list){
        const context=await browser.newContext({offline:!!opt.file,serviceWorkers:'block',viewport:{width,height},hasTouch:touch,isMobile:touch});
        try{
          const page=await context.newPage();
          const errors=[];
          let count=0;
          page.on('pageerror',e=>errors.push(e.message));
          page.on('websocket',()=>errors.push('WebSocket'));
          await context.route(/^https?:/i,route=>{
            const req=route.request(),url=req.url();
            if(opt.file||req.method()!=='GET'||req.postDataBuffer()||!allowed.has(url)){
              errors.push('Unexpected request '+req.method()+' '+url.split('?')[0]);
              return route.abort();
            }
            if(url===target){
              ++count;
              if(name==='missing'||name==='cancel'||(name==='transient'&&count===1))return route.abort('connectionreset');
              if(name==='tamper')return route.fulfill({contentType:'text/javascript',body:'window.executedUntrusted=true;'});
            }
            return route.continue();
          });
          await page.goto(base.href);
          await page.waitForFunction(()=>!!globalThis.Model4AgentVision);
          assert.equal(count,0,'Early accelerator request');
          await page.evaluate(({name,local})=>{
            const field=document.createElement('input');field.type='file';field.hidden=true;
            field.id='test-vision-file';document.body.append(field);
            const append=document.head.append.bind(document.head);
            globalThis.attempts=[];
            document.head.append=script=>{
              if(script.tagName!=='SCRIPT')return append(script);
              attempts.push({src:script.src,sri:script.integrity,ms:performance.now()});
              if(local&&name==='missing')return queueMicrotask(()=>script.onerror());
              if(name==='corrupt'){
                let payload;
                Object.defineProperty(script,'m4aParts',{configurable:true,
                  set:v=>{v[0]=v[1];payload=v;},get:()=>payload});
              }
              return append(script);
            };
          },{name,local:!!opt.file});
          await page.locator('#test-vision-file').setInputFiles(zip(pack));
          const data=await page.evaluate(async name=>{
            const v=Model4AgentVision,control=new AbortController(),stages=[];
            let error;
            const options={backend:name==='cpu'?'cpu':'gpu',signal:control.signal,onProgress:(p,stage)=>{
              stages.push(stage);
              if(name==='cancel'&&stage==='resource-retry')setTimeout(()=>control.abort(),35);
            }};
            try{await v.load(document.querySelector('#test-vision-file').files[0],options)}
            catch(e){error=e.name}
            if(name==='cancel')await new Promise(resolve=>setTimeout(resolve,430));
            let pixels=0;
            if(name==='transient'||(name==='missing'&&v.current?.id==='u2netp')){
              const data=new ImageData(64,48);
              for(let i=0;i<data.data.length;i++)data.data[i]=i%4===3?255:i%179;
              const task=v.current.kind==='enhance'?'denoise':'remove';
              const out=await v.run(data,{task,level:2});
              pixels=out.data.length;
            }
            const status={active:v.current?.id||'',backend:v.backend,reason:v.fallback,retried:v.resourceRetried,
              attempts,stages,error,pixels,tampered:!!globalThis.executedUntrusted};
            v.unload();
            if(v.resourceRetried||v.fallback||v.current||v.backend)throw Error('Unload did not clear status');
            return status;
          },name);
          const {attempts,reason,retried,active,backend,error,stages,pixels}=data;
          results.rows.push({id:pack.id,name,active,backend,reason,retried,error,pixels,stages,network:count,
            attempts:attempts.map(a=>({sri:a.sri,ms:a.ms})),errors});
          assert.deepEqual(errors,[]);assert.equal(data.tampered,false);
          const expected=name==='cpu'?0:opt.file||name==='cancel'||name==='corrupt'?1:2;
          assert.equal(attempts.length,expected,JSON.stringify(data));
          assert.equal(count,opt.file?0:expected);
          for(const a of attempts){assert.equal(a.sri,opt.file?'':sri);assert.equal(a.src,target)}
          if(expected===2)assert(attempts[1].ms-attempts[0].ms>=345,'Early retry');
          assert.equal(retried,expected===2);
          assert.equal(stages.includes('resource-retry'),expected===2||name==='cancel');
          if(name==='cancel'){
            assert.equal(error,'AbortError');assert.equal(active,'');assert.equal(backend,null);
          }else{
            assert.equal(error,undefined);
            assert.equal(active,pack.id);
            assert.equal(backend,name==='transient'?'webgpu':'cpu',JSON.stringify(data));
            assert.equal(reason,name==='corrupt'?'gpu-integrity':name==='missing'||name==='tamper'?'gpu-resource':'');
            if(name==='transient'||(name==='missing'&&pack.id==='u2netp'))assert.equal(pixels,64*48*4);
          }
          console.log(width,pack.id,name,expected,backend,reason,'PASS');
        }finally{await context.close()}
      }
    }
    results.pass=true;
  }catch(e){results.error=e.message;throw e}
  finally{await writeFile(output,JSON.stringify(results,null,2)+'\n')}
}
