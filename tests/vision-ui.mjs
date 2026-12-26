// UI verification with real ZIPs, a synthetic local PNG and no live model requests.
// node tests/vision-ui.mjs [--root PATH | --url BASE_URL] [--browser chrome|msedge] [--width 390]
import {chromium} from 'playwright';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import '../vision/vision.js';

const args = process.argv.slice(2);
const arg = (key, fallback) => args.includes(key) ? args[args.indexOf(key)+1] : fallback;
const channel = arg('--browser', 'chrome'), root = arg('--root', '.');
const site = new URL(arg('--url', pathToFileURL(resolve(root,'index.html')).href));
if (!site.pathname.endsWith('/') && !site.pathname.endsWith('.html')) site.pathname += '/';
const local = site.protocol === 'file:';
const widths = arg('--width') ? [Number(arg('--width'))] : [1366, 768, 390];
const packs = Model4AgentVision.catalog;
assert.deepEqual(packs.map(p=>p.id).sort(),['birefnet-lite-512','modnet','ppmatting','ppmatting-v2','swin-photo','u2netp','waifu2x']);
const packPath = m => resolve(arg('--packs-dir','dist/vision'), m.archive);
for (const pack of packs) {
  const bytes = await readFile(packPath(pack));
  assert.equal(bytes.length, pack.bytes, pack.archive);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), pack.sha256, pack.archive);
}

async function run(browser, width) {
  const mobile = width <= 768;
  const height = width === 768 ? 1024 : mobile ? 844 : 900;
  const folder = 'output/vision/ui-'+(local ? root==='.' ? 'file' : 'zip' : site.hostname)+'-'+channel+'-'+width;
  await mkdir(folder, {recursive:true});
  const report = {pass:false, site:site.href, channel, width, height, runs:[], checks:[], network:[], errors:[]};
  const context = await browser.newContext({
    viewport:{width,height}, hasTouch:mobile, isMobile:mobile, offline:local, serviceWorkers:'block'
  });
  const page = await context.newPage();
  const allowed = new Set(['','index.html','startup.css','vendor/bricks.js','startup.js'].map(name=>new URL(name,site).href));
  let loading = true;
  await context.route(/^https?:/i, route => {
    const r = route.request(), url = new URL(r.url()); url.hash='';
    if (!local && !loading && r.method()==='GET' && url.href===new URL('vision/accelerator.js',site).href && r.resourceType()==='script') return route.continue();
    if (!local && loading && allowed.has(url.href) && r.method()==='GET') return route.continue();
    report.network.push([r.method(),r.url()]);
    return route.abort();
  });
  page.on('pageerror', e => report.errors.push(e.message));
  page.on('response', r => {if (r.status()>=400) report.errors.push([r.status(),r.url()]);});
  const click = sel => mobile ? page.tap(sel) : page.click(sel);
  const $ = sel => page.locator(sel);
  const wait = fn => page.waitForFunction(fn, undefined, {timeout:90000});
  const status = () => $('#vpStatus').textContent();
  const shot = async label => {
    const size = await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);
    assert.ok(size[0]<=size[1], 'Horizontal scroll at '+label+': '+size);
    await $('#images').screenshot({path:folder+'/'+label+'.png'});
  };
  const selectFile = async (button, input, file) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'),click(button)]);
    assert.ok(await chooser.element().evaluate((el, selector)=>el.matches(selector), input));
    await chooser.setFiles(file);
  };
  const idle = async () => {
    await wait(()=>document.querySelector('.vp').getAttribute('aria-busy')==='false');
    assert.equal(await $('#vpStatus').getAttribute('data-error'),'false',await status());
    assert.ok(await $('#vpProgress').isHidden());
    assert.ok(await $('#vpStop').isHidden());
  };
  async function ready(privateMode) {
    await $('#trialPicture').waitFor();
    if (privateMode) await wait(()=>document.querySelector('#privacy').textContent.includes('僅限本機'));
    await page.waitForLoadState('load');
    // The hosted app may only request its pinned same-origin accelerator. File tests stay disconnected.
    loading = false;
    assert.deepEqual(await page.evaluate(()=>Model4AgentVision.catalog),packs);
    assert.equal(await $('#images :is(button,a,input,progress):not([data-bricks-mounted])').count(),0);
    assert.ok(await $('#trialPicture').isDisabled());
    assert.ok(await $('#visionPreview').isHidden());
    assert.equal(await $('#visionHost a').count(),privateMode ? 0 : packs.length);
    assert.equal(await $('#vpModel').getAttribute('data-bricks-mounted'),'Dropdown');
    assert.equal(await $('.vp').getAttribute('data-selected-id'),'modnet');
    assert.equal(await $('.vp-options button').count(),3);
    assert.equal(await $('.vp').getAttribute('data-mode'),'auto');
    assert.ok(await $('#vpBackend').isVisible());
    await page.evaluate(()=>{
      const bar = document.querySelector('#vpProgress');
      window.observedVisionProgress = [];
      new MutationObserver(()=>{
        if (!bar.hidden) window.observedVisionProgress.push(bar.value);
      }).observe(bar, {attributes:true});
    });
  }
  async function choose(pack,privateMode=false) {
    await click('#vp-'+pack.kind);
    assert.equal(await $('.vp').getAttribute('data-selected'),pack.kind);
    assert.equal(await $('#vp-'+pack.kind).getAttribute('aria-pressed'),'true');
    const choices=packs.filter(p=>p.kind===pack.kind);
    assert.equal(await $('#vpModel').isVisible(),choices.length>1);
    if(choices.length>1){
      await click('#vpModel .dropdown__selector');
      assert.deepEqual(await $('#vpModel [role=option]').evaluateAll(a=>a.map(e=>e.dataset.value)),choices.map(p=>p.id));
      await click('#vpModel [data-value="'+pack.id+'"]');
      assert.ok((await $('#vpModel .dropdown__selector').textContent()).includes(pack.name));
    }
    assert.equal(await $('.vp').getAttribute('data-selected-id'),pack.id);
    if(pack.id==='birefnet-lite-512')assert.match(await $('#vpHint').textContent(),/省記憶體.*U²-NetP/);
    assert.match(await $('#vpHint').textContent(),/[\u4e00-\u9fff]/);
    assert.ok((await $('.vp-size').textContent()).includes((pack.bytes/1048576).toFixed(1)+' MiB'));
    assert.ok((await $('.vp-size').textContent()).includes(pack.license));
    assert.equal(await $('.vp-details code').textContent(),pack.sha256);
    assert.ok((await $('.vp-details p').textContent()).includes(pack.license));
    if (!privateMode) {
      assert.equal(await $('#visionHost a:visible').count(),1);
      assert.equal(await $('#vp-download-'+pack.id).getAttribute('href'),pack.url);
    }
  }
  async function load(pack,privateMode=false) {
    await choose(pack,privateMode);
    const start = Date.now();
    await selectFile('#vpLoad','#vpFile',packPath(pack));
    await wait(()=>document.querySelector('.vp').dataset.active || document.querySelector('#vpStatus').dataset.error==='true');
    await idle();
    assert.equal(await $('.vp').getAttribute('data-active'),pack.kind);
    assert.equal(await $('.vp').getAttribute('data-active-id'),pack.id);
    assert.equal(await page.evaluate(()=>Model4AgentVision.current?.id),pack.id);
    assert.ok(await $('#trialPicture').isEnabled());
    assert.match(await status(), /已載入/);
    return Date.now()-start;
  }
  async function unload() {
    await click('#vpUnload');
    await idle();
    assert.equal(await page.evaluate(()=>Model4AgentVision.current),null);
    assert.equal(await $('.vp').getAttribute('data-active'),'');
    assert.equal(await $('.vp').getAttribute('data-active-id'),'');
    assert.ok(await $('#trialPicture').isDisabled());
    assert.ok(await $('#vpUnload').isHidden());
    assert.ok(await $('#visionPreview').isHidden(), 'Unload must hide the previous result');
  }
  let picture;
  async function trial(pack,initMs,privateMode=false) {
    await page.evaluate(()=>window.observedVisionProgress.length=0);
    const start = Date.now();
    await selectFile('#trialPicture','#visionTrial input[type=file]',picture);
    await wait(()=>!document.querySelector('#visionPreview').hidden || document.querySelector('#vpStatus').dataset.error==='true');
    await idle();
    const runMs = Date.now()-start;
    const result = await page.evaluate(()=>{
      const c = document.querySelector('#visionPreview');
      const rgba = c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      let min=255, max=0, rgb=0;
      for (let i=0; i<rgba.length; i+=4) {
        min=Math.min(min,rgba[i+3]);max=Math.max(max,rgba[i+3]);rgb+=rgba[i]+rgba[i+1]+rgba[i+2];
      }
      return {width:c.width,height:c.height,min,max,rgb,progress:[...new Set(window.observedVisionProgress)]};
    });
    const enhance = pack.kind==='enhance';
    assert.deepEqual([result.width,result.height],enhance ? [384,512] : [192,256]);
    assert.ok(result.rgb>0);
    if (enhance) assert.equal(result.min,255);
    else assert.ok(result.min<80 && result.max>180, pack.id+' mask lacks contrast '+result.min+'–'+result.max);
    assert.ok(result.progress.some(n=>n>0 && n<100),'No intermediate progress');
    assert.ok((await status()).includes(result.width+' × '+result.height));
    const backend=await page.evaluate(()=>Model4AgentVision.backend);
    assert.equal(await $('.vp').getAttribute('data-backend'),backend);
    assert.match(await $('#vpBackendStatus').innerText(),backend==='webgpu'?/WebGPU.*推論/:/CPU.*推論/);
    report.runs.push({id:pack.id,backend,privateMode,initMs,runMs,...result});
    await shot((privateMode?'sensitive-':'')+pack.id);
  }
  try {
    await page.goto(site.href);
    await ready(false);
    await click('#vp-object');
    assert.equal(await $('.vp').getAttribute('data-selected-id'),'u2netp');
    assert.ok((await $('#vpHint').textContent()).includes('快速'));
    await click('.vp-details summary');
    await shot('catalog');
    await click('.vp-details summary');
    const png = await page.evaluate(()=>{
      const c=document.createElement('canvas');c.width=300;c.height=400;
      const ctx=c.getContext('2d');
      const circle=(x,y,rx,ry,color)=>{
        ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,2*Math.PI);ctx.fill();
      };
      ctx.fillStyle='#e9f2fd';ctx.fillRect(0,0,300,400);
      circle(150,385,118,125,'#234993');
      circle(150,150,81,114,'#382920');
      circle(150,180,70,97,'#f8c59f');
      for (const x of [123,177]) circle(x,169,8,11,'#241523');
      circle(150,222,18,5,'#a13c34');
      return c.toDataURL('image/png').split(',')[1];
    });
    picture={name:'local-test.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')};
    await page.setInputFiles('#vpFile',{name:'invalid.zip',mimeType:'application/zip',buffer:Buffer.from('invalid')});
    await wait(()=>document.querySelector('#vpStatus').dataset.error==='true');
    assert.ok(await $('#trialPicture').isDisabled());
    report.checks.push('Invalid ZIP refused');
    for (const pack of packs) {
      const initMs = await load(pack);
      await trial(pack,initMs);
      const alternate=packs.find(m=>m.kind===pack.kind&&m.id!==pack.id);
      if(alternate){
        await choose(alternate);
        assert.ok(await $('#trialPicture').isDisabled());
        assert.ok(await $('#visionPreview').isHidden());
        assert.equal(await $('.vp').getAttribute('data-active-id'),pack.id);
        assert.equal(await page.evaluate(()=>Model4AgentVision.current?.id),pack.id);
        await click(pack.kind==='object'?'#vp-portrait':'#vp-object');
        await click('#vp-'+pack.kind);
        assert.equal(await $('.vp').getAttribute('data-selected-id'),alternate.id);
        await choose(pack);
        assert.ok(await $('#trialPicture').isEnabled());
        assert.ok(await $('#visionPreview').isHidden());
        report.checks.push(pack.id+' switched safely within the same category');
      }
      if (pack.kind==='enhance'||pack.id==='birefnet-lite-512') {
        await selectFile('#trialPicture','#visionTrial input[type=file]',picture);
        await $('#vpStop').waitFor({state:'visible'});
        await click('#vpStop');
        await wait(()=>document.querySelector('#vpStatus').textContent.includes('取消'));
        await idle();
        assert.ok(await $('#trialPicture').isDisabled());
        assert.equal(await page.evaluate(()=>Model4AgentVision.current),null);
        assert.ok(await $('#visionPreview').isHidden());
        report.checks.push('Cancel interrupted inference and unloaded worker');
      } else await unload();
    }
    loading=true;
    if (!local) await context.setOffline(false);
    await click('#privacy button');
    await ready(true);
    assert.ok(await $('#external').isHidden());
    assert.match(await $('#visionHost small').textContent(),/敏感/);
    const pack=packs.find(item=>item.id==='birefnet-lite-512');
    await trial(pack,await load(pack,true),true);
    await unload();
    report.checks.push('Sensitive mode excluded download links and ran a local ZIP');
    assert.deepEqual(report.errors,[]);
    assert.deepEqual(report.network,[]);
    report.pass=true;
    console.log('PASS',site.href,channel,width,report.runs.map(r=>r.id+' '+r.runMs+'ms').join(', '));
  } catch(error) {
    report.failure=String(error);
    report.status=await status().catch(()=>'');
    await page.screenshot({path:folder+'/failure.png',fullPage:true}).catch(()=>{});
    throw error;
  } finally {
    await writeFile(folder+'/report.json',JSON.stringify(report,null,2)+'\n');
    await context.close();
  }
}
const browser=await chromium.launch({channel});
try { for (const width of widths) await run(browser,width); }
finally { await browser.close(); }
