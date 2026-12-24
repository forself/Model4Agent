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
execFileSync(process.execPath,['scripts/build-startup.mjs','--check'],{stdio:'inherit'});
for(const file of ['tests/engines.mjs','tests/retrieval.mjs'])execFileSync(process.execPath,[file],{stdio:'inherit'});
for(const file of ['connection.js','bridge.js','providers.js','relay.mjs','panel.js','catalog.js','app.js','manager.js'])execFileSync(process.execPath,['--check',file]);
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
assert.doesNotMatch(read('app.css')+read('panel.css')+read('connection.css'),/#[0-9a-f]{3,8}\b|url\s*\(|@import(?!\s+['"]\.)/i);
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
assert.deepEqual(vision.map(m=>m.kind),['portrait','object','enhance']);
for(const m of vision){
  assert.match(m.sha256,/^[a-f0-9]{64}$/);
  assert.equal(m.url,'https://github.com/forself/Model4Agent/releases/download/v1.3.0/'+m.archive);
  const path='dist/vision/'+m.archive;
  if(fs.existsSync(path)){assert.equal(sha(path),m.sha256);assert.equal(fs.statSync(path).size,m.bytes);}
}
for(const phrase of ['繁體中文','English','MODNet','U²-NetP','waifu2x','DUTS'])assert(read('vision/NOTICES.md').includes(phrase));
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
