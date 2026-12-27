import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import '../catalog.js';
import '../vision/vision.js';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const read=p=>fs.readFileSync(p,'utf8');
const json=p=>JSON.parse(read(p));
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
execFileSync(process.execPath,['scripts/build-ui.mjs','--check'],{stdio:'inherit'});
execFileSync(process.execPath,['vision/build-gpu.mjs','--check'],{stdio:'inherit'});
for(const script of ['scripts/build-text-gpu.mjs','engines/gpu/build.mjs']){
  execFileSync(process.execPath,[script,'--check'],{stdio:'inherit'});
}
assert(read('manager.js').includes("version:'"+json('package.json').version+"'"));
for(const [name,keys] of [
  ['engines/NOTICES.md',['WebGPU','ONNX Runtime Web 1.31.1','ort-ThirdPartyNotices.txt','MPL-2.0','translation-worker.js','INFERENCE-SOURCE.zip','OFL']],
  ...['model-notices/README.md','THIRD_PARTY_NOTICES.md'].map(file=>[file,['qwen-accelerator.js','semantic-accelerator.js','Wllama 4.1.0','ort-MIT.txt','ort-ThirdPartyNotices.txt','wllama-MIT.txt','tokenizers.txt','Apache-2.0.txt','unicode.txt']])
]){
  const sections=read(name).split('## English');
  assert.equal(sections.length,2);
  assert(sections[0].includes('## 繁體中文'));
  for(const section of sections)for(const phrase of keys)assert(section.includes(phrase),name+' missing '+phrase);
}
execFileSync(process.execPath,['scripts/image-catalog.mjs','--check'],{stdio:'inherit'});
execFileSync(process.execPath,['scripts/build-startup.mjs','--check'],{stdio:'inherit'});
for(const file of ['tests/engines.mjs','tests/retrieval.mjs'])execFileSync(process.execPath,[file],{stdio:'inherit'});
for(const file of ['vision-panel.js','vision/vision.js','vision/photo-worker.mjs','vision/biref-worker.mjs','connection.js','bridge.js','providers.js','relay.mjs','panel.js','catalog.js','app.js','manager.js'])execFileSync(process.execPath,['--check',file]);
const html=read('index.html'),app=read('vision-panel.js')+read('app.js')+read('panel.js')+read('connection.js')+read('providers.js'),loader=read('manager.js');
assert.doesNotMatch(html,/<(?:button|input|select|textarea|style|svg)\b|\s(?:style|on\w+)=|<(?:script|link)[^>]+https:/i);
assert.doesNotMatch(app,/innerHTML|createElement\(['"](?:button|textarea|select|input)['"]\)/);
assert.doesNotMatch(loader+app,/fetch\(|XMLHttpRequest|sendBeacon|localStorage|indexedDB|eval\(/);
assert.match(html,/connect-src blob:; frame-src 'self';/);
assert.deepEqual([...html.matchAll(/<(?:script|link).*?(?:src|href)="(?!data:)([^"]+)"/g)].map(m=>m[1]),['startup.css','vendor/bricks.js','startup.js']);
const bridge=read('bridge.html');
assert.equal(bridge.match(/connect-src [^;]+;/)?.[0],
  'connect-src http://127.0.0.1:17431 http://127.0.0.1:11434 http://127.0.0.1:1234;');
assert.doesNotMatch(html+bridge,/<script[^>]+(?:https?:|relay\.mjs)/);
assert.doesNotMatch(read('bridge.js'),/localStorage|indexedDB|sendBeacon/);
assert.match(read('bridge.js'),/redirect:'error'/);
assert.match(read('relay.mjs'),/127\.0\.0\.1/);
assert.match(read('connection.js'),/e\.isTrusted/);
assert.match(read('CONNECT.md'),/敏感模式/);
assert.match(read('CONNECT.md'),/## English/);
assert.doesNotMatch(read('vision-panel.css')+read('app.css')+read('panel.css')+read('connection.css'),/#[0-9a-f]{3,8}\b|url\s*\(|@import(?!\s+['"]\.)/i);
for(const file of ['THIRD_PARTY_NOTICES.md','model-notices/README.md']){
  assert.match(read(file),/繁體中文/); assert.match(read(file),/English/);
  for(const [,link]of read(file).matchAll(/\]\(([^)]+)\)/g))
    if(!link.startsWith('https:'))assert.ok(fs.existsSync(link),link);
}
const notices='model-notices/';
const attr={...json(notices+'sources.json'),...json(notices+'origins.json')};
for(const [name,meta]of Object.entries(attr)){
  if(meta.sha256)assert.equal(sha(notices+name),meta.sha256,name);
}
for(const must of ['ort-MIT.txt','ort-ThirdPartyNotices.txt','unicode.txt','qwen15.txt','tokenizers.txt','Qwen-Apache-2.0.txt',
  'wllama-MIT.txt','llama.cpp.txt','esbuild-MIT.txt','Knowledge4Agent-MIT.txt','Apache-2.0.txt'])assert.ok(attr[must]?.sha256,must);
assert.equal(sha('LICENSE'),sha(notices+'Model4Agent-MIT.txt'));
assert.equal(sha('licenses/Pdf4Agent-MIT.txt'),sha(notices+'Pdf4Agent-MIT.txt'));
const config=json('scripts/models.json'),pins=globalThis.Model4AgentCatalog;
const vision=globalThis.Model4AgentVision.catalog;
const legacy=json('vision/legacy.json');
const kinds={modnet:'portrait',u2netp:'object',waifu2x:'enhance','ppmatting-v2':'portrait',ppmatting:'portrait','swin-photo':'enhance','birefnet-lite-512':'object'};
assert.deepEqual(vision.map(m=>m.id).sort(),Object.keys(kinds).sort());
assert.equal(vision.find(m=>m.kind==='object').id,'u2netp');
assert.equal(vision.find(m=>m.id==='birefnet-lite-512').license,'MIT');
assert.equal(sha('vision/licenses/BiRefNet-MIT.txt'),'92a7089e0915fc32bc40067560b398f1e6a7a5958abd7d04eda393629a5acefb');
const readme=read('README.md');
assert(html.includes('Model4Agent '+json('package.json').version));
assert.equal(json('package-lock.json').packages[''].version,json('package.json').version);
for(const m of vision){
  const previous=legacy[m.id];
  assert.equal(m.kind,kinds[m.id]);
  assert.match(m.sha256,/^[a-f0-9]{64}$/);
  if(previous)assert.equal(m.sha256,previous.sha256,'Preserve existing ZIP '+m.id);
  const version=previous?.version||'1.5.0';
  assert.equal(m.archive,'Model4Agent-'+m.id+'-'+version+'.zip');
  assert.equal(m.url,'https://github.com/forself/Model4Agent/releases/download/v'+version+'/'+m.archive);
  assert(readme.includes(']('+m.url+')'),m.archive+' missing in README');
  const path='dist/vision/'+m.archive;
  if(fs.existsSync(path)){
    assert.equal(sha(path),m.sha256);
    assert.equal(fs.statSync(path).size,m.bytes);
    assert.equal(read(path+'.sha256').trim(),m.sha256+'  '+m.archive);
  }
}
const gpuNotices=read('THIRD_PARTY_NOTICES.md').split('## English');
assert.equal(gpuNotices.length,2);
for(const section of gpuNotices){
  for(const phrase of ['WebGPU','vision/accelerator.js','ONNX Runtime Web 1.31.1','ort-MIT.txt','ort-ThirdPartyNotices.txt','BiRefNet-MIT.txt','FP32','ZhengPeng'])assert(section.includes(phrase),phrase);
}
for(const name of ['ort-MIT.txt','ort-ThirdPartyNotices.txt','emscripten.txt','llvm.txt','musl-COPYRIGHT.txt','detect-browser.txt','wasm-feature-detect-LICENSE.txt','unicode.txt','licenses-LICENSE-jsonhpp.txt','licenses-LICENSE-shaderc.txt']){
  assert.equal(sha(notices+name),attr[name].sha256,name);
}
assert.equal(globalThis.Model4AgentVision.backend,null);
const bilingual=read('vision/NOTICES.md').split('## English');
assert.equal(bilingual.length,2);
assert(bilingual[0].includes('繁體中文'));
for(const section of bilingual){
  for(const phrase of ['MODNet','U²-NetP','waifu2x','DUTS','PP-MattingV2','PP-Matting','Swin-UNet Photo','BiRefNet Lite 512','BiRefNet-MIT.txt','model_fp16.onnx','birefnet-lite-512.onnx','40812198f12949a9e54e8d484dcbb684942905879ed2bd0f06d0d4ccfb86a35b','Apache-2.0','MIT'])assert(section.includes(phrase),phrase);
}
for(const name of ['ppmatting-Apache-2.0.txt','PaddleSeg-Apache-2.0.txt']){
  assert.match(read('vision/licenses/'+name),/Version 2.0, January 2004/);
}
for(const name of ['Bricks4Agent-MIT.txt','Apache-2.0.txt'])assert(json('vendor/sources.json').files['licenses/'+name]);
assert.deepEqual(config.map(m=>m.id),pins.map(m=>m.id));
assert.deepEqual(new Set(pins.map(m=>m.kind)),new Set(['llm','embedding','reranker']));
assert.equal(new Set(pins.map(m=>m.bytes)).size,pins.length);
for(const [i,pin] of pins.entries()){
  const m=config[i];
  for(const k of ['kind','name','publisher','variant','use','languages','memory','license','repo','revision','archive'])assert.equal(m[k],pin[k]);
  assert.equal(attr[m.id].source,'https://huggingface.co/'+m.repo+'/tree/'+m.revision);
  assert.equal(pin.chunks.length,Math.ceil(pin.bytes/pin.blockSize));
  assert.ok([pin.sha256,pin.workerSHA,pin.wasmSHA,pin.modelSHA,...pin.chunks].every(x=>/^[0-9a-f]{64}$/.test(x)));
  assert.equal(pin.url,m.legacy?json(m.legacy).url:'https://github.com/forself/Model4Agent/releases/download/v'+json('package.json').modelPackVersion+'/'+m.archive);
  if(m.legacy){for(const [k,v]of Object.entries(json(m.legacy)))assert.deepEqual(pin[k],v);continue;}
  assert.equal(pin.modelSHA,m.sha);
  assert.equal(pin.src,sha(m.kind==='llm'?'scripts/inference.mjs':'scripts/semantic.mjs'));
  if(fs.existsSync('dist/'+m.archive))assert.equal(sha('dist/'+m.archive),pin.sha256,m.archive);
}
console.log('PASS · Bricks4Agent, offline loader, catalogue, '+fs.readdirSync(notices).length+' model notice files');
