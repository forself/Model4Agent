// Cold starts on the local web origin and a disconnected ZIP extraction.
// A late app script must not move the header, trial form or guide.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createServer} from 'node:http';
import {resolve,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
const args=process.argv.slice(2);
const option=(name,fallback)=>args.includes(name)?args[args.indexOf(name)+1]:fallback;
const before=args.includes('--baseline');
const runs=Number(option('--runs','3'));
assert(Number.isInteger(runs)&&runs>0&&runs<=10);
const root=resolve(option('--root','.'));
const out='output/startup-'+(before?'before':'after');
fs.mkdirSync(out,{recursive:true});
const types={'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css'};
const server=createServer((req,res)=>{
 const name=req.url.slice(1);
 if(!/^(?:vendor\/)?[A-Za-z0-9-]+\.(html|js|css)$/.test(name)||!fs.existsSync(resolve(root,name))){res.writeHead(404);res.end();return;}
 const send=()=>{res.writeHead(200,{'Content-Type':types[extname(name)],'Cache-Control':'no-store'});res.end(fs.readFileSync(resolve(root,name)))};
 setTimeout(send,40);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const results=[];
function probe(){
 const shifts=[],paints=[];
 new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)shifts.push({ms:Math.round(e.startTime),value:e.value,from:e.sources.map(s=>[s.node?.id||s.node?.nodeName,s.previousRect.y,s.currentRect.y])})}).observe({type:'layout-shift',buffered:true});
 new PerformanceObserver(list=>{for(const e of list.getEntries())paints.push(Math.round(e.startTime))}).observe({type:'largest-contentful-paint',buffered:true});
 const mounted=new MutationObserver(()=>{if(document.querySelector('#m4a-import')){window.mounted=performance.now();mounted.disconnect()}});
 mounted.observe(document,{childList:true,subtree:true});
 window.snapshot=()=>({ready:Math.round(window.mounted),fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,lcp:paints.at(-1),shifts,cls:shifts.reduce((v,e)=>v+e.value,0),overflow:document.documentElement.scrollWidth-innerWidth,controls:document.querySelectorAll('button:not([data-bricks-mounted])').length});
}
try{
 for(const [channel,width,height] of [['chrome',1440,900],['msedge',1024,768],['chrome',768,1024],['msedge',390,844]]){
  const b=await chromium.launch({channel});
  try{
   for(const offline of [false,true])for(const delay of [...Array(runs).fill(0),350]){
    const c=await b.newContext({offline,serviceWorkers:'block',viewport:{width,height},hasTouch:width<=1024,isMobile:width<=768});
    const p=await c.newPage(),errors=[],files=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('requestfailed',r=>errors.push(r.url()));
    p.on('request',r=>{
      // The Performance Resource Timing list is empty on file: documents.
      const url=new URL(r.url());
      if(offline?url.protocol!=='file:':url.origin!==origin)errors.push(r.url());
      if(r.resourceType()!=='document')files.push(url.pathname.split('/').pop());
    });
    await p.addInitScript(probe);
    // Pause the last script through CDP. This works on file: too, where routes
    // cannot be intercepted reliably with browser routing.
    const session=await c.newCDPSession(p);
    let delayed=false;
    if(delay){
      await session.send('Fetch.enable',{patterns:[{urlPattern:before?'*/app.js':'*/startup.js',requestStage:'Request'}]});
      session.on('Fetch.requestPaused',({requestId})=>{
        delayed=true;
        setTimeout(()=>session.send('Fetch.continueRequest',{requestId}),delay);
      });
    }
    await p.goto(offline?pathToFileURL(resolve(root,'index.html')).href:origin+'/index.html');
    await p.waitForSelector('#m4a-import');
    await p.waitForFunction(()=>window.snapshot().lcp && window.snapshot().fcp,null,{timeout:5000});
    await p.waitForTimeout(500);
    const metrics=await p.evaluate(()=>window.snapshot());
    assert.equal(delayed,delay>0);
    results.push({channel,width,height,offline,delay,errors,files,...metrics});
    console.log(width,offline?'file':'http',delay,metrics.ready,metrics.fcp,metrics.lcp,metrics.cls.toFixed(5),JSON.stringify(metrics.shifts[0]?.from||[]).slice(0,100));
    if(!delay&&!offline)await p.screenshot({path:out+'/'+width+'.png'});
    await c.close();
   }
  }finally{await b.close()}
 }
}finally{server.close();fs.writeFileSync(out+'/report.json',JSON.stringify(results,null,2))}
for(const r of results){
 assert.deepEqual(r.errors,[]);assert.equal(r.controls,0);assert.equal(r.overflow,0);
 assert.ok(Number.isFinite(r.ready)&&r.fcp&&r.lcp);
 if(r.delay)assert.ok(r.ready>=r.delay);
 if(!before){
   assert.ok(r.cls<=0.01,'Unexpected layout shift '+r.cls+' at '+r.width);
   assert.deepEqual(r.files.sort(),['bricks.js','startup.css','startup.js']);
 }
}
