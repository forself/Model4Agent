// Model4Agent | MIT. Browser test of the generated ESM, not the PDF host.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {once} from 'node:events';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {root,out,arg} from './pack.mjs';
const dir=resolve(root,'dist/image-docs');
const runDir=resolve(root,'dist/image-docs-test');
mkdirSync(runDir,{recursive:true});
const manifest=JSON.parse(readFileSync(resolve(dir,'sources.json')));
const scripts=(await build({stdin:{contents:"import {createImageDocs, packs} from './dist/image-docs/index.js'; import JSZip from './node_modules/jszip/dist/jszip.min.js'; globalThis.docs = createImageDocs({zip:JSZip});globalThis.packs=packs;",resolveDir:root},bundle:true,format:'iife',target:'es2022',minify:true,write:false})).outputFiles[0].contents;
const sri='sha256-'+createHash('sha256').update(scripts).digest('base64');
const files=new Map([['/app.js',scripts],['/vision/ocr-accelerator.js',readFileSync(resolve(dir,manifest.accelerator.path))]]);
const html=local=>'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\';script-src '+(local?"'self'":"'"+sri+"' '"+manifest.accelerator.integrity+"'")+" 'wasm-unsafe-eval';worker-src blob:;img-src 'self' blob: data:;connect-src 'none';style-src 'self';base-uri 'none';form-action 'none'"+'"><input type=file hidden><script src="app.js" '+(local?'':'integrity="'+sri+'"')+'></script>';
for(const [name,bytes] of files){const path=resolve(runDir,'.'+name);mkdirSync(resolve(path,'..'),{recursive:true});writeFileSync(path,bytes);}
writeFileSync(resolve(runDir,'index.html'),html(true));
files.set('/',Buffer.from(html(false)));
const server=createServer((req,res)=>{
 const data=files.get(req.url);
 if(!data||req.method!=='GET'){res.writeHead(404).end();return;}
 res.writeHead(200,{'Content-Type':req.url==='/'?'text/html':'text/javascript','Content-Length':data.length});res.end(data);
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port+'/';
const launchArgs=process.env.GPU_LUID?['--use-adapter-luid='+process.env.GPU_LUID]:[];
if(process.argv.includes('--disable-gpu'))launchArgs.push('--disable-gpu');
const browser=await chromium.launch({channel:arg('--browser','chrome'),args:launchArgs,ignoreDefaultArgs:['--allow-file-access-from-files']});
const groups=[],modelDir=resolve(process.env.PDF4AGENT_PACKS||resolve(root,'../Pdf4Agent/dist'));
const verbose=process.argv.includes('--verbose'),failed=[];
async function run(width,mode){
 const offline=mode==='file';
 const page=await browser.newPage({serviceWorkers:'block',offline,hasTouch:width<1000,isMobile:width<1000,viewport:{width,height:width===390?844:960}});
 const results=[],errors=[],contacts=[];
 const group={mode,width,results,errors,contacts};groups.push(group);
 page.on('console',m=>{if(verbose&&['error','warning'].includes(m.type()))console.log(m.text().slice(0,200))});
 page.on('pageerror',e=>errors.push(e.message.slice(0,150)));
 await page.context().route(/^https?:/,r=>{
   const req=r.request();if(!offline&&req.url().startsWith(base)&&req.method()==='GET'&&files.has(new URL(req.url()).pathname))return r.continue();
   contacts.push('unexpected request');return r.abort();
 });
 await page.addInitScript(debug=>{
   globalThis.violations=[];
   document.addEventListener('securitypolicyviolation',e=>violations.push(e.effectiveDirective));
   if(debug)globalThis.Worker=class extends Worker{
     constructor(...args){super(...args);this.addEventListener('error',e=>console.error('worker error',e.message,e.lineno,e.colno));this.addEventListener('message',e=>{if(e.data?.type==='error')console.error('worker error message',e.data.reason,e.data.code)})}
   };
 },verbose);
 await page.goto(offline?pathToFileURL(resolve(runDir,'index.html')).href:base);
 assert.equal(await page.evaluate(()=>typeof globalThis.docs?.ocr),'function',errors.toString());
 const names=arg('--cases','eng,chi_tra,jpn,handwriting,glm,translation').split(',');
 for(const name of names){
   const kind=['eng','chi_tra','jpn'].includes(name)?'print':name;
   const file=kind==='print'?out:resolve(modelDir,manifest.packs[kind].name);
   await page.locator('input').setInputFiles(file);
   for(const backend of (kind==='print'?['auto']:arg('--devices','gpu,cpu').split(','))){
    const r=await page.evaluate(async({name,kind,backend})=>{
      const pack=document.querySelector('input').files[0],states=[],logs=[],begin=performance.now();
      const options={pack,backend,onBackend:s=>states.push(s),onProgress:(f,phase)=>logs.push([f,phase])};
      try{
        const bad=new Blob([new Uint8Array([0])]);
        const cancelled=new AbortController();cancelled.abort();
        const probe=opts=>kind==='translation'?docs.translate(['a'],{source:'en',target:'ja',...opts}):docs.ocr(document.createElement('canvas'),{mode:kind,...opts});
        if(await probe({pack:bad}).then(()=>false,e=>e.message==='pack')!==true)throw Error('bad pack accepted');
        if(await probe({pack,signal:cancelled.signal}).then(()=>false,e=>e.name==='AbortError')!==true)throw Error('cancelled task executed');
        if(name==='eng'){
          const forged=new Blob([new Uint8Array([0]),pack.slice(1)]);
          if(!await probe({pack:forged}).then(()=>false,e=>e.message==='pack'))throw Error('tamper accepted');
          const mid=new AbortController();
          if(!await probe({pack,signal:mid.signal,onProgress:f=>{if(f>0)mid.abort()}}).then(()=>false,e=>e.name==='AbortError'))throw Error('cancellation failed');
        }
        let content;
        if(kind==='translation'){
          const lines=Array(6).fill('今天的天氣很好。');
          content=await docs.translate(lines,{...options,source:'zh-Hant',target:'ja'});
          if(content.length!==6||!content.every(t=>t.includes('天気')))throw Error('translation: '+content[0]);
        }else{
          const text={eng:'IMAGE 2026',chi_tra:'資料分析',jpn:'今日は良い天気です'}[name]||'2026';
          const c=document.createElement('canvas');c.height=135;c.width=80+text.length*67;
          const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
          ctx.font='bold 60px '+({eng:'Arial',chi_tra:'"Microsoft JhengHei"',jpn:'Meiryo'}[name]||'sans-serif');
          ctx.fillStyle='black';ctx.fillText(text,32,84);
          content=await docs.ocr(c,{...options,mode:kind,language:kind==='print'?name:'eng',layout:'line'});
          const recognized=content.map(l=>l.text).join('').replace(/\s/g,'');
          if(!recognized.includes(({chi_tra:'分析',jpn:'天気'})[name]||'2026'))throw Error('OCR output '+recognized);
          for(const {box:[x,y,x2,y2]} of content)if(!(x>=0&&x<x2&&x2<=c.width&&y>=0&&y<y2&&y2<=c.height))throw Error('box');
        }
        if(logs.at(-1)?.[0]!==1||logs.some(([f],i)=>!Number.isFinite(f)||f<0||f>1||i>0&&f<logs[i-1][0]))throw Error('progress');
        return {name,backend,states,content:content[0],elapsed:Math.round(performance.now()-begin)};
      }catch(e){return {name,backend,states,error:e.message,stage:logs.at(-1)}}
    },{name,kind,backend});
    results.push(r);
    console.log(mode,width,JSON.stringify(r));
    if(r.error||!r.states.length||backend==='cpu'&&r.states.some(s=>s.backend!=='cpu')||process.argv.includes('--require-gpu')&&backend==='gpu'&&r.states.some(s=>s.backend!=='webgpu'))failed.push([mode,width,name,backend]);
   }
 }
 group.violations=await page.evaluate(()=>violations);
 await page.close();
 if(errors.length||contacts.length||group.violations.length)failed.push(group);
}
try{
 for(const mode of arg('--modes','file,http').split(',')){
   const widths=arg('--widths','1366,768,390').split(',').map(Number);
   if(process.argv.includes('--parallel'))await Promise.all(widths.map(w=>run(w,mode)));
   else for(const width of widths)await run(width,mode);
 }
}finally{await browser.close();server.close();writeFileSync(resolve(runDir,arg('--report','report.json')),JSON.stringify({groups,failed},null,2));}
assert.deepEqual(failed,[]);
console.log('PASS',groups.length,'image document groups');
