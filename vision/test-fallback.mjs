// Model4Agent · MIT. Exercise the retry paths without requiring a hardware GPU.
// Emulate faults at the WebGPU worker boundary. CPU work, ZIP verification,
// decompression, integrity checks and the DOM all run in a real offline browser.
import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import './vision.js';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const root = 'output/vision/';
const pack = Model4AgentVision.catalog.find(p => p.id === 'u2netp');
const script = fs.readFileSync('vision/vision.js','utf8');
const pins = JSON.parse(script.split('/* BEGIN PACKS */')[1].split('/* END PACKS */')[0]);
const [start, end] = pins.find(p => p.id === pack.id).regions['runtime.wasm'];
const channel = process.argv[2] || 'chrome';
fs.mkdirSync(root, {recursive:true});
fs.writeFileSync(root+'test-fallback.html', `<!doctype html>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src blob:; connect-src 'none'">
<input type="file"><script src="../../vision/vision.js"></script>`);
const browser = await chromium.launch({channel, args:['--disable-gpu']});
const report = {channel, version:browser.version(), simulatedGPU:true, cases:[], errors:[], requests:[]};
try {
  const page = await browser.newPage({offline:true, serviceWorkers:'block'});
  page.on('request', r => { if (/^https?:/.test(r.url())) report.requests.push(r.url()); });
  page.on('pageerror', e => report.errors.push(e.message));
  await page.goto(pathToFileURL(resolve(root+'test-fallback.html')).href);
  await page.locator('input').setInputFiles(resolve('dist/vision/',pack.archive));
  await page.evaluate(cpuWasmSize => {
    const api = Model4AgentVision, file = document.querySelector('input').files[0];
    const input = new ImageData(67,41);
    for (let i=0; i<input.data.length; ++i) input.data[i] = i%4 === 3 ? 255 : (i*1057)%249;
    const digest = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
      v => v.toString(16).padStart(2,'0')).join('');
    const send = Worker.prototype.postMessage, delay = window.setTimeout.bind(window);
    let mode, trials, worker, control, loadScripts, adapterCalls;
    const reply = (w, data) => w.dispatchEvent(new MessageEvent('message',{data}));
    const fault = (w, error, reason) => reply(w,{error,reason});
    const append = document.head.append.bind(document.head);
    document.head.append = element => {
      ++loadScripts;
      if (mode === 'missing') return queueMicrotask(() => element.onerror());
      if (mode === 'assetTimeout') return;
      if (mode === 'digest') {
        let encoded;
        Object.defineProperty(element,'m4aParts',{configurable:true,get:()=>encoded,set:value=>{
          value[0]=value[1];encoded=value;
        }});
      }
      append(element);
    };
    const deadlines={timeout:90000,assetTimeout:35000,adapterTimeout:10000,initTimeout:45000};
    window.setTimeout = (fn,ms,...args) => delay(fn,deadlines[mode]===ms?30:ms,...args);
    Worker.prototype.postMessage = function(data, transfers) {
      if (data.parts) {
        if (data.parts['runtime.wasm'].size === cpuWasmSize) {
          trials.push('cpu');
          if (mode === 'both') return queueMicrotask(() => fault(this, 'CPU failed'));
          return send.call(this,data,transfers);
        }
        trials.push('gpu');
        worker = this;
        return queueMicrotask(() => {
          reply(this,{percent:70,stage:'init'});
          if (mode === 'initTimeout') return;
          if (mode === 'init') fault(this,'Unable to initialize','unrecognized-private-error');
          else if (['gpu-device','gpu-validation','gpu-session'].includes(mode)) fault(this,'ignored text',mode);
          else reply(this,{ready:true,gpu:{}});
        });
      }
      if (worker !== this) return send.call(this,data,transfers);
      // Detach the transferred pixels as a real worker would, then discard them.
      structuredClone(data,{transfer:transfers});
      queueMicrotask(() => {
        reply(this,{percent:65,stage:'remove'});
        if (mode === 'cancel') return control.abort();
        if (mode === 'timeout') return;
        if (mode === 'shape') return reply(this,{pixels:new Uint8ClampedArray(4),width:1,height:1});
        fault(this,'ignored text',mode==='lost'?'gpu-lost':undefined);
      });
    };
    globalThis.scenario = async name => {
      api.unload();
      mode = name;
      loadScripts = adapterCalls = 0;
      trials = [];
      const before = await digest(input.data);
      const adapter = async () => {
        ++adapterCalls;
        if(name==='adapterTimeout')return new Promise(()=>{});
        if(name==='adapterFail')throw Error('Adapter failure');
        if (name === 'none') return null;
        return {info:{isFallbackAdapter:name === 'software'}};
      };
      Object.defineProperty(navigator,'gpu',{configurable:true,value:name === 'unsupported' ? undefined : {requestAdapter:adapter}});
      control = new AbortController();
      let error, output, last = 0;
      const onProgress = p => {
        if (!Number.isFinite(p) || p < last || p > 100) throw Error('Invalid progress '+last+' to '+p);
        last = p;
      };
      try {
        const zip = name === 'badZip' ? new Blob([new Uint8Array(10),file.slice(10)]) : file;
        const options = {onProgress,signal:control.signal};
        if (name === 'cpu') options.backend = 'cpu';
        if (name === 'software') options.backend = 'gpu';
        await api.load(zip,options);
        if (last !== 100) throw Error('Missing load progress');
        if (name === 'idle') fault(worker,'ignored text','gpu-lost');
        last = 0;
        const result = await api.run(input,{task:'remove',onProgress,signal:control.signal});
        if (last !== 100) throw Error('Missing inference progress');
        output = await digest(result.data);
      } catch (e) { error = e.name+': '+e.message; }
      if (await digest(input.data) !== before) throw Error('Modified input pixels');
      return {name,trials,loadScripts,adapterCalls,output,error,backend:api.backend,fallback:api.fallback,retried:api.resourceRetried};
    };
  }, end-start);
  let expected;
  const cases = {cpu:'',badZip:null,unsupported:'unsupported',none:'unsupported',software:'unsupported',
    adapterTimeout:'gpu-adapter-timeout',adapterFail:'gpu-adapter',assetTimeout:'gpu-resource-timeout',
    missing:'gpu-resource',digest:'gpu-integrity',init:'gpu-init',initTimeout:'gpu-init-timeout',
    'gpu-device':'gpu-device','gpu-validation':'gpu-validation','gpu-session':'gpu-session',
    error:'gpu-run',lost:'gpu-lost',idle:'gpu-lost',shape:'gpu-run',timeout:'gpu-timeout',cancel:null,both:null};
  for (const [name, reason] of Object.entries(cases)) {
    const row = await page.evaluate(name => scenario(name),name);
    report.cases.push(row);
    console.log(name,row.trials.join(' -> '),row.fallback,row.error || '');
    assert.equal(row.retried,false,'file:// must never retry a resource');
    if (['cpu','badZip','unsupported','none','software','adapterTimeout','adapterFail'].includes(name)) assert.equal(row.loadScripts,0);
    if (['cpu','badZip','unsupported'].includes(name)) assert.equal(row.adapterCalls,0);
    if (['missing','digest','init','assetTimeout'].includes(name)) assert.equal(row.loadScripts,1);
    if (name === 'badZip') {
      assert.match(row.error,/SHA-256/);
      assert.deepEqual(row.trials,[]);
    } else if (name === 'cancel' || name === 'both') {
      assert.match(row.error,name === 'cancel' ? /AbortError/ : /CPU failed/);
      assert.equal(row.backend,null);
      assert.deepEqual(row.trials,name === 'cancel' ? ['gpu'] : ['gpu','cpu']);
    } else {
      assert.equal(row.error,undefined);
      assert.equal(row.backend,'cpu');
      assert.equal(row.fallback,reason);
      assert.match(row.output,/^[a-f0-9]{64}$/);
      if (!expected) expected = row.output;
      assert.equal(row.output,expected);
      const cpuOnly = ['cpu','unsupported','none','software','missing','digest','adapterTimeout','adapterFail','assetTimeout'].includes(name);
      assert.deepEqual(row.trials,cpuOnly ? ['cpu'] : ['gpu','cpu']);
    }
  }
  await page.evaluate(() => Model4AgentVision.unload());
  assert.deepEqual(report.requests,[]);
  assert.deepEqual(report.errors,[]);
  report.pass = true;
} finally {
  fs.writeFileSync(root+'fallback-'+channel+'.json',JSON.stringify(report,null,2)+'\n');
  await browser.close();
}
