// Offline integration test. No images, network services, or templates needed.
import {chromium} from 'playwright';
import fs from 'node:fs';
import {pathToFileURL, fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import './vision.js';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const channel = process.argv[2] || 'chrome';
const backend = process.env.VISION_BACKEND || 'auto';
assert.ok(['auto','gpu','cpu'].includes(backend));
const root = 'output/vision/';
fs.mkdirSync(root, {recursive:true});
fs.writeFileSync(root+'test.html', `<!doctype html><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src blob:; connect-src 'none'">
<input type="file"><script src="../../vision/vision.js"></script>`);
const browser = await chromium.launch({channel});
const report = {channel, backend, packs:[], errors:[], requests:[]};
try {
  const context = await browser.newContext({offline:true, serviceWorkers:'block'});
  const page = await context.newPage();
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('request', r => { if (/^https?:/i.test(r.url())) report.requests.push(r.url()); });
  page.on('console', m => { if (m.type() === 'error') console.error(m.text()); });
  await page.goto(pathToFileURL(resolve(root+'test.html')).href);
  for (const entry of Model4AgentVision.catalog) {
    if(process.argv[3] && entry.id!==process.argv[3])continue;
    await page.locator('input').setInputFiles(resolve('dist/vision/',entry.archive));
    const result = await page.evaluate(async ({expected, backend}) => {
      const v = globalThis.Model4AgentVision;
      const file = document.querySelector('input').files[0];
      const assert = (expr, why) => { if (!expr) throw Error(why); };
      const log = [];
      function onProgress(p, stage) {
        assert(p >= (log.at(-1)?.p ?? 0) && p <= 100 && stage, 'Invalid progress');
        log.push({p, stage});
      }
      const t = performance.now();
      const tail = new Uint8Array(await file.slice(-1).arrayBuffer());
      tail[0] ^= 1;
      const bad = new Blob([file.slice(0,-1), tail]);
      await v.load(bad).then(() => {throw Error('Modified ZIP accepted');},
        e => assert(e.message.includes('SHA-256'), 'Modified ZIP did not reach verification'));
      const loaded = await v.load(file, {onProgress, backend});
      assert(loaded.id === expected.id && v.current === loaded, 'Wrong entry');
      assert(log.at(-1).p === 100, 'Incomplete loading progress');
      assert(['webgpu','cpu'].includes(v.backend), 'Engine not identified');
      if (backend === 'cpu' || (backend === 'auto' && loaded.id === 'modnet')) assert(v.backend === 'cpu', 'CPU policy violated');
      const timings = {id:loaded.id, backend:v.backend, fallback:v.fallback, initMs:Math.round(performance.now()-t), runs:[]};
      function fixture(w, h) {
        const src = new ImageData(w,h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = 4*(y*w+x), dx = x/w-.5, dy = y/h-.38;
          const body = (dx/.31)**2+((dy-.68)/.45)**2 < 1;
          const head = (dx/.19)**2+(dy/.28)**2 < 1;
          const eye = Math.abs(Math.abs(dx)-.09)<.03 && Math.abs(dy)<.025;
          const noise = (x*71+y*7+x*y*17)%31;
          const color = body ? [35,130,190] : !head ? [221,225,229] :
            dy < -.16 || eye ? [11,8,2] : [209,140,93];
          src.data.set([...color.map(c => c+noise), x === 0 ? 0 : 255],i);
        }
        return src;
      }
      async function check(w,h,task,scale=1,level=2) {
        log.length = 0;
        const input = fixture(w,h), before = input.data.slice(), start = performance.now();
        const result = await v.run(input,{task,scale,level,onProgress});
        assert(result instanceof ImageData && result.width===w*scale && result.height===h*scale, 'Bad geometry');
        assert(input.data.length === before.length && input.data.every((c,i) => c===before[i]), 'Input detached or changed');
        assert(log[0].p===0 && log.at(-1).p===100, 'Missing progress');
        const pixels = result.data;
        let min = 255, max = 0, delta = 0;
        for (let i = 0; i < pixels.length; i+=4) {
          min = Math.min(min,pixels[i+3]);
          max = Math.max(max,pixels[i+3]);
          if (scale !== 1) continue;
          if (task==='remove') {
            assert(pixels[i+3] <= before[i+3], 'Became opaque');
            assert(pixels[i]===before[i] && pixels[i+1]===before[i+1] && pixels[i+2]===before[i+2], 'Changed color');
            delta += before[i+3]-pixels[i+3];
          } else {
            assert(pixels[i+3]===before[i+3], 'Changed alpha');
            delta += Math.abs(pixels[i]-before[i]);
          }
        }
        if (w>1) {
          assert(max > 3 && min === 0, 'Invalid alpha');
          if (scale === 1) assert(delta>0, 'No image change');
          else assert(pixels.some((n,i) => i%4===1 && n>0), 'No output RGB');
        }
        const digest = await crypto.subtle.digest('SHA-256',pixels);
        const hash = Array.from(new Uint8Array(digest), n=>n.toString(16).padStart(2,'0')).join('');
        timings.runs.push({backend:v.backend,fallback:v.fallback,task,scale,level,w,h,ms:Math.round(performance.now()-start),min,max,delta,hash});
        return hash;
      }
      if (loaded.kind==='enhance') {
        const levels = new Set();
        for (let level=1; level<=3; ++level) levels.add(await check(65,39,'denoise',1,level));
        assert(levels.size===3, 'Duplicate noise levels');
        await check(203,29,'denoise');
        await check(197,33,'upscale',2);
        await check(37,29,'upscale',4);
        await check(1,1,'upscale',2);
        if(loaded.id==='swin-photo'){
          await check(1,17,'denoise');
          await check(51,1,'upscale',4);
          await check(201,19,'upscale',4);
        }
        const controller = new AbortController();
        await v.run(fixture(501,400),{task:'upscale',scale:2,signal:controller.signal,
          onProgress:p=>{if(p>=5) controller.abort();}
        }).then(()=>{throw Error('Cancellation ignored');},e=>assert(e.name==='AbortError', 'Unexpected cancellation'));
        assert(!v.current, 'Cancelled worker still active');
      } else {
        await check(229,275,'remove');
        if (loaded.id === 'birefnet-lite-512') {
          // Single-pixel axis, repeated use and preservation of existing alpha.
          const strip = fixture(1,17);
          for (let y=0; y<strip.height; ++y) strip.data[4*y+3] = y*15;
          const result = await v.run(strip,{task:'remove'});
          assert(result.width===1 && result.height===17, 'Unexpected strip geometry');
          assert(result.data.every((n,i)=>i%4===3 ? n<=strip.data[i] : n===strip.data[i]),
            'Alpha or RGB invariant failed');
          const controller = new AbortController();
          await v.run(fixture(65,39),{task:'remove',signal:controller.signal,
            onProgress:p=>{if (p>=15) controller.abort();}
          }).then(()=>{throw Error('Cancellation ignored');},e=>assert(e.name==='AbortError','Unexpected cancellation'));
          assert(!v.current,'Cancelled worker still active');
          timings.stripAndCancel = true;
        }
      }
      return timings;
    }, {expected:entry, backend});
    if (process.env.VISION_REQUIRE_GPU === '1' && !(backend === 'auto' && entry.id === 'modnet')) {
      assert.equal(result.backend,'webgpu',entry.id+' '+result.fallback);
      assert.ok(result.runs.every(r => r.backend === 'webgpu'),entry.id+' unexpectedly fell back');
    }
    console.log(JSON.stringify(result));
    report.packs.push(result);
  }
  await page.evaluate(()=>Model4AgentVision.unload());
  assert.deepEqual(report.requests, []);
  assert.deepEqual(report.errors, []);
  assert.equal(report.packs.length,process.argv[3]?1:Model4AgentVision.catalog.length);
  report.pass = true;
} finally {
  fs.writeFileSync(root+'test-'+channel+(process.argv[3]?'-'+process.argv[3]:'')+'.json', JSON.stringify(report,null,2)+'\n');
  await browser.close();
}
