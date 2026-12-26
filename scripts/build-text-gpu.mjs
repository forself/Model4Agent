// Build the browser-only accelerators without any weights, network access or installed model packs.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {semanticTokenizer} from './semantic-build.mjs';
import {makeGPUWorker} from './gpu-qwen.mjs';
import '../catalog.js';

process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const hash=(b,enc='hex')=>createHash('sha256').update(b).digest(enc);
const text=path=>fs.readFileSync(path,'utf8');
const base={bundle:true,format:'iife',platform:'browser',minify:true,legalComments:'inline',write:false,
  define:{'import.meta.url':'self.location.href'}};
const check=process.argv.includes('--check');
function publish(path,buf) {
  if(check)assert(fs.readFileSync(path).equals(Buffer.from(buf)),path+' is stale. Run npm run build:text-gpu');
  else fs.writeFileSync(path,buf);
}
const original=(await build({...base,entryPoints:['scripts/inference.mjs'],target:'es2022'})).outputFiles[0].text;
const qwen=globalThis.Model4AgentCatalog.filter(m=>m.kind==='llm');
assert.equal(qwen.length,2);
for(const m of qwen){
  assert.equal(hash(original),m.workerSHA);
  assert.equal(hash(fs.readFileSync('node_modules/@wllama/wllama/esm/wasm/wllama.wasm')),m.wasmSHA);
}
const gguf=makeGPUWorker(original);
const source=text('scripts/semantic.mjs');
const device=text('scripts/gpu-semantic.mjs');
const contents=source.replace("import * as ort from 'onnxruntime-web/wasm';",()=>device)
  .replace("ort.env.wasm.numThreads = 1;", "await bindHardware();\n  ort.env.wasm.numThreads = 1;")
  .replaceAll("self.postMessage({ type: 'error' })", "self.postMessage({type:'error',reason:gpuStage})")
  .replace("executionProviders: ['wasm']","executionProviders: [{name:'webgpu',storageBufferCacheMode:'simple'},'wasm']");
assert(contents.includes('reason:gpuStage')&&contents.includes('await bindHardware()')&&contents.includes("name:'webgpu'"));
const semantic=(await build({...base,stdin:{contents,resolveDir:process.cwd()},plugins:[semanticTokenizer()]})).outputFiles[0].contents;
const wasm=fs.readFileSync('node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm');
assert.equal(hash(wasm),'ca319e9539cd0f1e291cf56074760121eaf39650f5dbf84b6e52c07f4b2944ec');
const pins={};
for(const [group,parts] of Object.entries({qwen:[gguf],semantic:[semantic,wasm]})){
  const path=group+'-accelerator.js';
  const code='/*! Model4Agent | MIT | See THIRD_PARTY_NOTICES.md and model-notices/README.md. */\ndocument.currentScript.m4aParts='+
    JSON.stringify(parts.map(buf=>gzipSync(buf,{level:7}).toString('base64')))+';\n';
  pins[group]={path,integrity:'sha256-'+hash(code,'base64'),hashes:parts.map(buf=>hash(buf))};
  publish(path,code);
}
const manager=text('manager.js'),re=/\/\* BEGIN TEXT GPU \*\/.*?\/\* END TEXT GPU \*\//;
assert(re.test(manager));
publish('manager.js',manager.replace(re,'/* BEGIN TEXT GPU */'+JSON.stringify(pins)+'/* END TEXT GPU */'));
console.log('Verified Qwen workers, semantic accelerator, WebAssembly and offline digests.');
