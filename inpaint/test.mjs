// MIT · Model4Agent. Optional photos are local evaluation data only.
// node inpaint/test.mjs chrome [--gpu] [--vendor] [--photo local.png]
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL,fileURLToPath} from 'node:url';
import './inpaint.js';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const args=process.argv.slice(2),channel=args.find(x=>x==='chrome'||x==='msedge')||'chrome';
const vendor=args.includes('--vendor'),gpuRequired=args.includes('--gpu');
const unavailable=args.includes('--without-gpu');
const badge=args.includes('--badge')&&resolve(args[args.indexOf('--badge')+1]);
const photo=args.includes('--photo')&&resolve(args[args.indexOf('--photo')+1]);
const [pack]=globalThis.Model4AgentInpaint.catalog;
const root='output/inpaint',base=root+'/'+channel+(vendor?'-vendor':'')+(unavailable?'-cpu-only':'');
mkdirSync(root,{recursive:true});
const script=vendor?'../../../Image4Agent/vendor/inpaint/inpaint.js':'../../inpaint/inpaint.js';
writeFileSync(base+'.html',`<!doctype html><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; worker-src blob:; connect-src 'none'">
<input id="pack" type="file"><input id="photo" type="file"><input id="badge" type="file"><script src="${script}"></script>`);
const browser=await chromium.launch({channel,args:unavailable?['--disable-gpu','--disable-features=WebGPU','--disable-software-rasterizer']:[]});
const report={version:browser.version(),channel,vendor,sha256:pack.sha256,requests:[],errors:[]};
try{
  const page=await browser.newPage({offline:true,serviceWorkers:'block'});
  page.on('request',r=>{if(/^https?:/.test(r.url()))report.requests.push(r.url())});
  page.on('pageerror',e=>report.errors.push(e.message));
  await page.goto(pathToFileURL(resolve(base+'.html')).href);
  await page.locator('#pack').setInputFiles(resolve('dist',pack.archive));
  if(photo)await page.locator('#photo').setInputFiles(photo);
  if(badge)await page.locator('#badge').setInputFiles(badge);
  const result=await page.evaluate(async()=>{
    const check=(pass,why)=>{if(!pass)throw Error(why)};
    const expect=async (fn,code)=>{
      try{await fn()}catch(e){check(e.code===code||e.name===code,'Unexpected error '+e);return}
      throw Error('Expected '+code);
    };
    const api=Model4AgentInpaint,file=document.querySelector('#pack').files[0];
    const photo=document.querySelector('#photo').files[0];
    function canvas(width,height){
      return Object.assign(document.createElement('canvas'),{width,height});
    }
    const rgba=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    const eq=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
    const summary={runs:[],retries:[],maxDifference:0};
    async function fixture(key,w=272,h=176){
      const base=canvas(w,h),input=canvas(w,h),mask=canvas(w,h);
      const g=base.getContext('2d'),f=input.getContext('2d'),m=mask.getContext('2d');
      if(key==='photo'){
        const bitmap=await createImageBitmap(photo);
        g.drawImage(bitmap,0,0,w,h);bitmap.close();
      } else if(key==='periodic'){
        for(let y=0;y<h;y+=10)for(let x=0;x<w;x+=10){
          g.fillStyle=((x+y)/10)%2?'#ace4d4':'#824277';g.fillRect(x,y,10,10);
        }
      }else{
        const grad=g.createLinearGradient(0,0,w,h);
        grad.addColorStop(0,'#153a49');grad.addColorStop(1,'#dccd9c');g.fillStyle=grad;g.fillRect(0,0,w,h);
        if(key==='line'||key==='large'){
          g.fillStyle='#e7efe8';g.fillRect(0,Math.floor(h/2)-4,w,9);
        }
      }
      f.drawImage(base,0,0);
      const x=key==='edge'?0:key==='photo'?Math.round(w*.82):Math.round(w*.37);
      const y=key==='photo'?Math.round(h*.18):Math.round(h*.28);
      const size=key==='large'?256:key==='photo'?34:62;
      m.fillRect(x,y,size,size+12);
      f.fillStyle='#ed1c6c';f.fillRect(x,y,size,size+12);
      return {key,base,input,mask,w,h};
    }
    const sets=[];
    for(const key of ['ramp','line','periodic','edge','large'])sets.push(await fixture(key,...(key==='large'?[1024,720]:[])));
    if(photo)sets.push(await fixture('photo',600,400));
    const {input,mask}=sets[0];
    const init=async mode=>{
      const progress=[];
      const entry=await api.load(file,{backend:mode,onProgress:p=>progress.push(p)});
      check(entry.id==='inpaint'&&api.current===entry&&progress[0]===0&&progress.at(-1)===100,'init');
    };
    await expect(()=>api.run(input,mask),'empty');
    await expect(()=>api.load(file.slice(1)),'invalid');
    const modified=new Uint8Array(await file.arrayBuffer());modified[Math.floor(modified.length/2)]^=1;
    await expect(()=>api.load(new Blob([modified])),'hash');
    const cpu=new Map();
    for(const mode of ['cpu','auto']){
      await init(mode);
      if(mode==='cpu')check(api.backend==='cpu','Explicit CPU');
      for(const {key,w,h,input,mask,base} of sets){
        const before=rgba(input),target=rgba(base),paint=rgba(mask),progress=[],t=performance.now();
        const out=await api.run(input,mask,{onProgress:p=>progress.push(p)});
        const ms=Math.round(performance.now()-t),after=rgba(out);
        check(progress[0]===0&&progress.at(-1)===100&&progress.every((p,i)=>!i||p>=progress[i-1]),'progress');
        check(out!==input&&out.width===w&&out.height===h,'canvas');
        check(eq(before,rgba(input))&&eq(paint,rgba(mask)),'inputs mutated');
        let oldErr=0,newErr=0,count=0,difference=0;
        for(let i=0;i<after.length;i++){
          if(!paint[(i&~3)+3])check(after[i]===before[i],'unmasked pixel changed');
          else if(i%4!==3){oldErr+=Math.abs(before[i]-target[i]);newErr+=Math.abs(after[i]-target[i]);count++}
          if(mode!=='cpu')difference=Math.max(difference,Math.abs(after[i]-cpu.get(key)[i]));
        }
        if(mode==='cpu')cpu.set(key,after);
        const data={key,mode,backend:api.backend,vendor:api.vendor,fallback:api.fallback,ms,
          beforeMAE:+(oldErr/count).toFixed(3),afterMAE:+(newErr/count).toFixed(3),difference};
        console.log(JSON.stringify(data));
        summary.runs.push(data);
        summary.maxDifference=Math.max(difference,summary.maxDifference);
        check(newErr<oldErr*.7,'No useful repair '+JSON.stringify(data));
        if(key==='periodic')check(newErr===0,'Pattern did not continue');
        if(key==='photo'&&mode==='auto')summary.photo=[base,input,out].map(c=>c.toDataURL());
      }
    }
    // Optional NASA astronaut fixture. The actual sleeve patch has no hidden
    // ground truth. Measure only disappearance of the distinct purple fabric
    // and preservation outside the mask, never claim reconstruction accuracy.
    const badge=document.querySelector('#badge').files[0];
    if(badge){
      const bitmap=await createImageBitmap(badge);
      check(bitmap.width===512&&bitmap.height===512,'Use the original 512px astronaut image');
      const original=canvas(512,512),selection=canvas(512,512);
      original.getContext('2d').drawImage(bitmap,0,0);
      bitmap.close();
      const brush=selection.getContext('2d');
      brush.beginPath();brush.ellipse(171,386,43,42,0,0,2*Math.PI);brush.fill();
      const repaired=await api.run(original,selection);
      const before=rgba(original),after=rgba(repaired),selected=rgba(selection);
      let purpleBefore=0,purpleAfter=0;
      for(let i=0;i<before.length;i+=4){
        if(!selected[i+3]){
          for(let k=0;k<4;k++)check(before[i+k]===after[i+k],'Background changed');
        }else{
          if(before[i+2]>before[i]+20)purpleBefore++;
          if(after[i+2]>after[i]+20)purpleAfter++;
        }
      }
      check(purpleBefore>1000&&purpleAfter<.1*purpleBefore,'Badge retained');
      summary.badge={purpleBefore,purpleAfter,backend:api.backend};
      summary.badgePng=repaired.toDataURL();
    }
    // The original RGB values of removed pixels must not affect the predicted content.
    const altered=canvas(input.width,input.height),ctx=altered.getContext('2d');
    ctx.drawImage(input,0,0);ctx.drawImage(mask,0,0);
    const bw=canvas(mask.width,mask.height),b=bw.getContext('2d');
    b.fillStyle='white';b.fillRect(0,0,bw.width,bw.height);b.drawImage(mask,0,0);
    b.globalCompositeOperation='difference';b.fillRect(0,0,bw.width,bw.height);
    const regular=await api.run(input,mask);
    check(eq(rgba(regular),rgba(await api.run(altered,bw))),'Occluded colors leaked or B/W mask failed');
    const invalid=canvas(mask.width,mask.height);
    await expect(()=>api.run(input,invalid),'mask');
    invalid.getContext('2d').fillStyle='white';invalid.getContext('2d').fillRect(0,0,mask.width,mask.height);
    await expect(()=>api.run(input,invalid),'mask');
    await expect(()=>api.run(input,canvas(1,1)),'size');
    // Exercise genuine CPU retry after forcing failure at the worker channel.
    const send=Worker.prototype.postMessage;
    for(const fault of ['load','run']){
      await init('gpu');
      if(api.backend!=='webgpu')break;
      let injected=false;
      Worker.prototype.postMessage=function(data,transfer){
        if(!injected&&(fault==='load'?data.init:!!data.src)){
          injected=true;
          queueMicrotask(()=>this.dispatchEvent(new MessageEvent('message',{data:{error:'injected'}})));
          return;
        }
        return send.call(this,data,transfer);
      };
      try{
        if(fault==='load')await init('gpu');
        const retried=await api.run(input,mask);
        check(injected&&api.backend==='cpu'&&api.fallback==='gpu-worker','Failed fallback '+fault);
        check(eq(rgba(retried),cpu.get('ramp')),'Retry result');
        summary.retries.push(fault);
      }finally{Worker.prototype.postMessage=send}
    }
    const controller=new AbortController();
    await expect(()=>api.run(input,mask,{signal:controller.signal,onProgress:p=>{if(p>=10)controller.abort()}}),'AbortError');
    check(!api.current&&!api.busy,'Cancellation left state');
    await init('cpu');
    await expect(()=>api.load(new Blob([modified])),'hash');
    check(!api.current&&!api.busy,'Stale model after invalid load');
    api.unload();
    return summary;
  });
  if(result.photo){
    for(const [i,s] of result.photo.entries())writeFileSync(base+'-'+['reference','obstructed','repaired'][i]+'.png',Buffer.from(s.split(',')[1],'base64'));
    delete result.photo;
  }
  if(result.badgePng){
    writeFileSync(base+'-badge.png',Buffer.from(result.badgePng.split(',')[1],'base64'));
    delete result.badgePng;
  }
  Object.assign(report,result);
  assert.ok(report.maxDifference<=1);
  assert.deepEqual(report.errors,[]);
  assert.deepEqual(report.requests,[]);
  if(unavailable)assert.ok(report.runs.filter(r=>r.mode==='auto').every(r=>r.backend==='cpu'&&r.fallback));
  if(gpuRequired){
    assert.ok(report.runs.filter(r=>r.mode==='auto').every(r=>r.backend==='webgpu'));
    assert.deepEqual(report.retries,['load','run']);
  }
  report.pass=true;
  console.table(report.runs);
  console.log('Verified offline, integrity, masks, retry, cancellation and source preservation');
}finally{
  writeFileSync(base+'.json',JSON.stringify(report,null,2)+'\n');
  await browser.close();
}
