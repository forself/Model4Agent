// From Model4Agent with the seven official archives under dist/vision:
// node tests/webgpu-matrix.mjs --app image --root ../Image4Agent --parallel --full --require-gpu
// node tests/webgpu-matrix.mjs --app model --url https://example.org/model/ --browser msedge --width 390 --cpu-device
// No downloads are initiated. Local tests set Playwright offline before navigation.
// The Model4Agent trial UI supports remove and 2x. Its other operations are verified
// directly through its public API on the same session loaded through the UI.
import {createServer} from 'node:http';
import {once} from 'node:events';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {parseArgs} from 'node:util';
import {resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import '../vision/vision.js';

const flag={type:'boolean'},str={type:'string'};
const {values:o}=parseArgs({options:{
  app:str,root:str,url:str,serve:flag,browser:str,width:str,parallel:flag,full:flag,
  'use-adapter-luid':str,mode:str,'cpu-device':flag,'require-gpu':flag,'packs-dir':str,only:str,label:str
}});
const project=fileURLToPath(new URL('../',import.meta.url));
const mode=o.mode||'auto';
assert(['auto','gpu'].includes(mode));
const image=o.app==='image',cpu=!!o['cpu-device'],strict=!!o['require-gpu'];
const channel=o.browser||'chrome';
assert(image||o.app==='model','Specify --app image or --app model');
assert(['chrome','msedge'].includes(channel));
assert(!(cpu&&strict),'Choose --require-gpu or --cpu-device');
assert(!((o.root||o.serve)&&o.url),'Use --root or --url; --serve runs a loopback server for --root');
assert(!o.label||/^[a-z0-9_-]+$/i.test(o.label));
const root=resolve(o.root||(image?resolve(project,'../Image4Agent'):project));
const accelerator='vision/accelerator.js';
const assets=image?['assets/studio.js','assets/studio.css']:['startup.css','startup.js','vendor/bricks.js'];
const acceleratorSha=sha256(await readFile(resolve(project,accelerator)));
const sri='sha256-'+Buffer.from(acceleratorSha,'hex').toString('base64');
function sha256(data){return createHash('sha256').update(data).digest('hex')}
let site=o.url?new URL(o.url):pathToFileURL(resolve(root,'index.html'));
if(!site.pathname.endsWith('/')&&!site.pathname.endsWith('.html'))site.pathname+='/';
const offline=site.protocol==='file:'&&!o.serve;
assert(!site.username&&!site.password&&!site.search&&!site.hash);
assert(o.serve||offline||site.protocol==='https:'||(site.protocol==='http:'&&['localhost','127.0.0.1'].includes(site.hostname)));
const widths=o.width?[Number(o.width)]:[1366,768,390];
assert(widths.every(w=>Number.isInteger(w)&&w>=320&&w<=3840));
const packs=Model4AgentVision.catalog.filter(p=>!o.only||o.only.split(',').includes(p.id));
assert.equal(packs.length,o.only?o.only.split(',').length:7,'Unknown/missing model');
const packPath=pack=>resolve(o['packs-dir']||resolve(project,'dist/vision'),pack.archive);
for(const p of packs)assert.equal(sha256(await readFile(packPath(p))),p.sha256,p.archive);

function fixtures(){
  // Local deterministic fixtures. A portrait for cutouts and a textured test
  // image small enough to exercise every denoiser even in software fallback.
  return [[192,256],[64,48]].map(([w,h],kind)=>{
    const c=document.createElement('canvas');c.width=w;c.height=h;
    const g=c.getContext('2d');
    if(kind===0){
      g.scale(w/300,h/400);
      const ellipse=(x,y,rx,ry,col)=>{g.fillStyle=col;g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);g.fill()};
      g.fillStyle='#e9f2fd';g.fillRect(0,0,300,400);
      ellipse(150,385,118,125,'#234993');ellipse(150,150,81,114,'#382920');
      ellipse(150,180,70,97,'#f8c59f');
      for(const x of [123,177])ellipse(x,169,8,11,'#241523');
      ellipse(150,222,18,5,'#a13c34');
    }else{
      const im=g.createImageData(w,h);
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const noise=(x*71+y*7+x*y*17)%43;
        im.data.set([20+2*x+noise,32+3*y+noise,((x^y)&16?180:50)+noise,255],4*(y*w+x));
      }
      g.putImageData(im,0,0);
    }
    return {w,h,base64:c.toDataURL('image/png').split(',')[1]};
  });
}
async function sample({canvas,extra}){
  const api=globalThis.Model4AgentVision;
  let im;
  if(extra){
    const src=await createImageBitmap(new Blob([Uint8Array.from(atob(extra.png),x=>x.charCodeAt(0))],{type:'image/png'}));
    const g=new OffscreenCanvas(src.width,src.height).getContext('2d');g.drawImage(src,0,0);src.close();
    im=await api.run(g.getImageData(0,0,g.canvas.width,g.canvas.height),extra.task);
  }else{
    const c=document.querySelector(canvas);
    im=c.getContext('2d').getImageData(0,0,c.width,c.height);
  }
  const {width:w,height:h,data}=im;
  let min=255,max=0,visible=0,lo=255,hi=0;
  for(let i=0;i<data.length;i+=4){
    min=Math.min(min,data[i+3]);max=Math.max(max,data[i+3]);if(data[i+3]>127)visible++;
    lo=Math.min(lo,data[i]);hi=Math.max(hi,data[i]);
  }
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('');
  return {w,h,min,max,visible,lo,hi,hash,backend:api.backend,fallback:api.fallback||'',active:api.current?.id};
}

async function exercise(browser,width){
  const touch=width<1000,height=width>=1000?900:width>=700?1024:844;
  const label=o.label||(!offline?site.host.replaceAll(':','-'):'offline');
  const dir=resolve(project,'output/gpu-release',[o.app,label,channel,width,cpu?'cpu':mode,o.full?'full':'quick'].join('-'));
  await mkdir(dir,{recursive:true});
  const report={site:offline?'file://index.html':site.href,app:o.app,channel,version:browser.version(),offline,
    width,height,touch,mode,cpu,strict,full:!!o.full,files:[],runs:[],errors:[],passed:false};
  const save=()=>writeFile(resolve(dir,'report.json'),JSON.stringify(report,null,2)+'\n');
  const context=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,offline,serviceWorkers:'block'});
  const page=await context.newPage();
  page.setDefaultTimeout(18000);
  let response;
  const allowed=new Map(['',...assets,accelerator].map(s=>[s?new URL(s,site).href:site.href,s||'index.html']));
  // Match complete URLs and verbs. Block all document, pixel, ZIP or API traffic.
  const errors=report.errors;
  await context.route(/^https?:/i,route=>{
    const req=route.request();
    if(!offline&&req.method()==='GET'&&!req.postDataBuffer()&&allowed.has(req.url()))return route.continue();
    errors.push('Unexpected '+req.method()+' '+req.url().split('?')[0]);return route.abort();
  });
  page.on('request',r=>{if(allowed.has(r.url()))report.files.push(allowed.get(r.url()))});
  page.on('response',r=>{
    if(r.status()>=400)errors.push([r.status(),r.url()]);
    if(allowed.get(r.url())===accelerator)response=r;
  });
  page.on('pageerror',e=>errors.push(e.message));
  page.on('websocket',()=>errors.push('Unexpected WebSocket'));
  const $=s=>page.locator(s),panel=$('.vp');
  const click=s=>$(s)[touch?'tap':'click']();
  const wait=fn=>page.waitForFunction(fn,undefined,{timeout:150000});
  const upload=async(button,file)=>{
    const [picker]=await Promise.all([page.waitForEvent('filechooser'),click(button)]);
    await picker.setFiles(file);
  };
  async function layout(stage,shot=false){
    const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll(
      '#images,#visionHost,dialog[open],#imageLab,.lab-stage,.vp,#vpModel,#vpBackend,.lab-end'
    )].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+1).map(el=>[el.id||el.className,el.clientWidth,el.scrollWidth]));
    assert.deepEqual(overflow,[],stage+' horizontal overflow '+JSON.stringify(overflow));
    assert.deepEqual(errors,[]);
    if(shot)await page.screenshot({path:resolve(dir,stage+'.png')});
  }
  const meta=()=>page.evaluate(()=>{
    const {mode,backend,fallback,activeId}=document.querySelector('.vp').dataset;
    return {mode,backend,fallback,activeId,status:document.querySelector('#vpBackendStatus').textContent,
      progress:document.querySelector('#vpProgress').value,error:document.querySelector('#vpStatus').dataset.error};
  });
  async function load(pack){
    if((await panel.getAttribute('data-selected'))!==pack.kind)await click('#vp-'+pack.kind);
    if((await panel.getAttribute('data-selected-id'))!==pack.id){
      await click('#vpModel .dropdown__selector');
      await click('#vpModel [data-value="'+pack.id+'"]');
    }
    assert.equal(await panel.getAttribute('data-selected-id'),pack.id);
    assert.equal(await panel.getAttribute('data-mode'),mode);
    assert.equal(await $('.vp-details code').textContent(),pack.sha256);
    assert.equal(await $('#vp-download-'+pack.id).getAttribute('href'),pack.url);
    const start=Date.now();
    await upload('#vpLoad',packPath(pack));
    await wait(()=>document.querySelector('.vp').getAttribute('aria-busy')==='false'&&
      (document.querySelector('.vp').dataset.activeId||document.querySelector('#vpStatus').dataset.error==='true'));
    const loaded=await meta();
    assert.equal(loaded.activeId,pack.id,await $('#vpStatus').textContent());
    assert.equal(loaded.progress,100);
    assert.equal(loaded.error,'false');
    assert(['cpu','webgpu'].includes(loaded.backend));
    assert(loaded.status.includes(loaded.backend==='cpu'?'CPU':'WebGPU'));
    const loadMs=Date.now()-start;
    await layout(pack.id+'-load');
    return loadMs;
  }

  const ready=()=>wait(()=>document.documentElement.dataset.ready==='true');
  const runs=new Set();
  async function trial(pack,input,loadMs,task){
    const {scale=1,level=2}=task;
    const extra=!image&&(task.task==='denoise'||scale===4);
    const label=task.task==='remove'?'remove':task.task==='upscale'?scale+'x':'noise'+level;
    if(image&&pack.kind==='enhance'){
      await click('#lab-'+({1:'denoise',2:'twice',4:'four'})[scale]);
      if(scale===1)await click('#lab-'+[null,'mild','normal','strong'][level]);
    }
    const start=Date.now();
    if(!extra){
      if(image){
        await click('#labRun');
        await wait(()=>!document.querySelector('#labRun').disabled);
        assert.equal(await $('#labCanvas').getAttribute('data-result'),'true',await $('#labStatus').textContent());
        assert(await $('#labApply').isEnabled());
      }else{
        await upload('#trialPicture',input.file);
        await wait(()=>!document.querySelector('#visionPreview').hidden||document.querySelector('#vpStatus').dataset.error==='true');
        assert(await $('#visionPreview').isVisible(),await $('#vpStatus').textContent());
      }
    }
    const result=await page.evaluate(sample,{canvas:image?'#labCanvas':'#visionPreview',extra:extra?{png:input.base64,task}:null});
    const ms=Date.now()-start,ui=await meta();
    assert.equal(result.active,pack.id);
    assert.equal(ui.mode,mode);
    assert.equal(ui.activeId,pack.id);
    assert.equal(ui.progress,100);
    assert.equal(ui.error,'false');
    assert.equal(ui.backend,result.backend);
    assert.equal(ui.fallback,result.fallback);
    const text=result.backend==='webgpu'?'WebGPU':'CPU';
    assert(['webgpu','cpu'].includes(result.backend));
    assert(ui.status.includes(text)&&ui.status.includes('載入')&&ui.status.includes('推論'),ui.status);
    if(image)assert((await $('#labHint').textContent()).includes(text));
    if(result.backend==='webgpu'){
      assert(!cpu&&report.files.includes(accelerator));
      assert.equal(result.fallback,'');
    }else{
      assert(result.fallback,'CPU auto selection requires a reason');
      if(strict||cpu)assert(['policy','unsupported'].includes(result.fallback),ui.status);
    }
    if(strict)assert.equal(result.backend,mode==='auto'&&pack.id==='modnet'?'cpu':'webgpu',ui.status);
    if(cpu)assert.equal(result.backend,'cpu');
    assert.deepEqual([result.w,result.h],[input.w*scale,input.h*scale]);
    assert(result.hi>result.lo,'Flat RGB output');
    if(pack.kind==='enhance')assert.equal(result.min,255);
    else assert(result.min<80&&result.max>180&&result.visible>0&&result.visible<result.w*result.h,JSON.stringify(result));
    assert(!runs.has(result.hash),'Duplicate result for '+pack.id+' '+label);
    runs.add(result.hash);
    await layout(pack.id+'-'+label,!extra&&(label==='remove'||label==='2x'||label==='noise2'));
    report.runs.push({id:pack.id,label,route:extra?'sdk':'ui',loadMs,ms,...result,status:ui.status});
    await save();
    console.log(o.app,width,pack.id,label,result.backend,result.fallback||'',ms+' ms',result.hash.slice(0,10));
  }
  try{
    await page.goto(site.href);
    if(image)await ready();
    else await $('#trialPicture').waitFor();
    await layout('home',true);
    await page.evaluate(()=>{
      globalThis.matrixIntegrity=[];
      new MutationObserver(records=>{
        for(const r of records)for(const n of r.addedNodes)
          if(n.tagName==='SCRIPT'&&n.src.endsWith('/vision/accelerator.js'))matrixIntegrity.push(n.integrity);
      }).observe(document.head,{childList:true});
    });
    assert.deepEqual(await page.evaluate(()=>Model4AgentVision.catalog),Model4AgentVision.catalog);
    assert(!report.files.includes(accelerator),'Accelerator requested on startup');
    const inputs=(await page.evaluate(fixtures)).map((v,i)=>({...v,file:{name:'matrix-'+i+'.png',mimeType:'image/png',buffer:Buffer.from(v.base64,'base64')}}));
    // Rotate the groups by viewport so large models are not loaded together.
    const groups=['portrait','object','enhance'];
    const start=width>=1000?0:width>=700?1:2;
    for(const kind of [...groups.slice(start),...groups.slice(0,start)]){
      const selected=packs.filter(p=>p.kind===kind);
      if(!selected.length)continue;
      const enhance=kind==='enhance',input=inputs[enhance?1:0];
      if(image){
        await upload('#pickFiles',input.file);await ready();
        await $('.entry .remove').first().waitFor();
        await click(enhance?'#openEnhance':'#openCutout');
        await $('#labRun:enabled').waitFor();
        await wait(()=>document.querySelector('#labCanvas').width>1);
      }
      if(mode==='gpu'&&(await panel.getAttribute('data-mode'))!=='gpu'){
        await click('#vpBackend .dropdown__selector');
        await click('#vpBackend [data-value="gpu"]');
      }
      assert.equal(await panel.getAttribute('data-mode'),mode);
      for(const id of ['vpModel','vpBackend'])assert.equal(await $('#'+id).getAttribute('data-bricks-mounted'),'Dropdown');
      for(const pack of selected){
        if(!report.runs.length)assert(!report.files.includes(accelerator));
        const loadMs=await load(pack);
        if(!enhance)await trial(pack,input,loadMs,{task:'remove'});
        else{
          for(const scale of o.full?[2,4]:[2])await trial(pack,input,loadMs,{task:'upscale',scale});
          for(const level of o.full?[1,2,3]:[2])await trial(pack,input,loadMs,{task:'denoise',level});
        }
        await click('#vpUnload');
        assert.equal(await panel.getAttribute('data-active-id'),'');
        assert(await page.evaluate(()=>!Model4AgentVision.current&&!Model4AgentVision.backend));
        if(image)assert(await $('#labApply').isDisabled());else assert(await $('#visionPreview').isHidden());
      }
      if(image){
        await click('#labClose');await $('#imageLab').waitFor({state:'hidden'});await ready();
        await click('.entry .remove');await $('.entry .remove').waitFor({state:'detached'});await ready();
      }
    }
    assert.equal(report.runs.length,packs.reduce((n,p)=>n+(p.kind==='enhance'?(o.full?5:2):1),0));
    assert.deepEqual(errors,[]);
    assert(report.files.filter(s=>s===accelerator).length<=1,'Repeated accelerator request');
    report.integrity=await page.evaluate(()=>globalThis.matrixIntegrity);
    if(report.files.includes(accelerator)){
      report.acceleratorSha=sha256(await response.body());
      assert.equal(report.acceleratorSha,acceleratorSha,'Unexpected accelerator bytes');
      assert.deepEqual(report.integrity,[offline?'':sri],'Unexpected accelerator SRI');
    }
    report.passed=true;
    console.log('PASS',o.app,width,report.runs.length,'tasks',dir);
  }catch(e){
    report.failure=String(e);
    report.status=await $('#vpStatus,#labStatus,#vpBackendStatus,#labHint').allTextContents().catch(()=>[]);
    console.error(o.app,width,report.failure,report.status,errors);
    await page.screenshot({path:resolve(dir,'failure.png')}).catch(()=>{});
    throw e;
  }finally{
    await save();
    await context.close();
  }
}

const browser=await chromium.launch({channel,args:cpu?['--disable-gpu']:o['use-adapter-luid']?['--use-adapter-luid='+o['use-adapter-luid']]:[]});
let server;
try{
  if(o.serve){
    const available=new Set(['index.html',...assets,accelerator]);
    server=createServer(async(req,res)=>{
      const name=req.url==='/'?'index.html':req.url.slice(1);
      if(req.method!=='GET'||!available.has(name))return res.writeHead(404).end();
      try{
        const data=await readFile(resolve(root,name));
        const type=name.endsWith('.css')?'text/css':name.endsWith('.js')?'text/javascript':'text/html';
        res.writeHead(200,{'Cache-Control':'no-store','Content-Type':type+';charset=utf-8'}).end(data);
      }catch{res.writeHead(500).end()}
    });
    server.listen(0,'127.0.0.1');await once(server,'listening');
    site=new URL('http://127.0.0.1:'+server.address().port+'/');
  }
  if(o.parallel){
    const settled=await Promise.allSettled(widths.map(width=>exercise(browser,width)));
    const failure=settled.find(r=>r.status==='rejected');
    if(failure)throw failure.reason;
  }else for(const width of widths)await exercise(browser,width);
}finally{server?.close();await browser.close()}
