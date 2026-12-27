import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'node:http';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import '../image-catalog.js';
const args=process.argv.slice(2),arg=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const root=path.resolve(arg('--root','.')),url=arg('--url',''),report=[];
const out='output/management180';fs.mkdirSync(out,{recursive:true});
const list=globalThis.Model4AgentImagePacks;
const srv=createServer((req,res)=>{
 const key=req.url==='/'?'index.html':req.url.slice(1);
 if(!['index.html','startup.js','startup.css','vendor/bricks.js'].includes(key)){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',key.endsWith('.js')?'application/javascript':key.endsWith('.css')?'text/css':'text/html');
 fs.createReadStream(path.join(root,key)).pipe(res)
});
srv.listen(0,'127.0.0.1');await once(srv,'listening');
const browser=await chromium.launch({channel:'chrome'});
try{
 for(const mode of (url?['azure']:['file','http']))for(const width of [1366,768,390]){
  const ctx=await browser.newContext({offline:mode==='file',viewport:{width,height:width===390?844:950},hasTouch:width<1000,isMobile:width<1000});
  const page=await ctx.newPage(),errors=[],external=[];
  const base=url||(mode==='file'?pathToFileURL(path.join(root,'index.html')).href:'http://127.0.0.1:'+srv.address().port+'/');
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(new URL(r.url()).origin!==new URL(base).origin)external.push(r.url())});
  page.setDefaultTimeout(35000);
  await page.goto(base);
  const sel='#pictureCatalog',file=page.locator('#picturePackFile');
  await page.locator(sel+' article').first().waitFor();
  assert.equal(await page.locator(sel+' article').count(),5);
  await page.locator(sel).scrollIntoViewIfNeeded();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  const metric={mode,width,checks:[],errors,external};
  for(const pack of list){
   const link=page.locator(sel+' [data-model="'+pack.id+'"] a');
   assert.equal(await link.getAttribute('href'),pack.url);
   const filename=(pack.archive.startsWith('Pdf4Agent-')?'../Pdf4Agent/':'')+'dist/'+pack.archive;
   await file.setInputFiles(path.resolve(filename));
   await page.waitForFunction(id=>document.querySelector('#pictureStatus').innerText.includes(id+' · SHA-256 驗證通過'),pack.label);
   metric.checks.push(pack.id);
  }
  const bad=Buffer.alloc(list.at(-1).bytes);
  await file.setInputFiles({name:'modified.zip',mimeType:'application/zip',buffer:bad});
  await page.waitForFunction(()=>document.querySelector('#pictureStatus').innerText.includes('雜湊不符'));
  await page.screenshot({path:out+'/'+mode+width+'.png'});
  const priv=await ctx.newPage();await priv.goto(base+'#private');
  await priv.locator(sel+' article').first().waitFor();
  assert.equal(await priv.locator(sel+' a').count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  metric.pass=true;report.push(metric);
  console.log('PASS',mode,width,metric.checks.join(','),'tamper + private');await ctx.close();
 }
}finally{fs.writeFileSync(out+'/'+(url?'azure':'local')+'.json',JSON.stringify(report,null,2));await browser.close();srv.close()}
