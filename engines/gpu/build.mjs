// Model4Agent | MIT. Rebuild local PP code and the GLM CPU embedding graph.
// Neither downloaded model packs nor third-party weights are build inputs.
import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {embeddingGraph} from './embedding.mjs';

const check=process.argv.includes('--check');
const root=fileURLToPath(new URL('../../',import.meta.url));
const read=name=>readFileSync(root+name);
const sha=(data,enc='hex')=>createHash('sha256').update(data).digest(enc);
const runtime='engines/js/ocr-runtime.js';
const glm='engines/js/glm-worker.js';
const accelerator='engines/js/ocr-accelerator.js';
const ort='node_modules/onnxruntime-web/';
assert.equal(JSON.parse(read(ort+'package.json')).version,'1.31.1');
const wasm=read(ort+'dist/ort-wasm-simd-threaded.asyncify.wasm');
assert.equal(sha(wasm),'ca319e9539cd0f1e291cf56074760121eaf39650f5dbf84b6e52c07f4b2944ec');
const bundle=await build({
  stdin:{contents:"import * as ort from 'onnxruntime-web/webgpu';globalThis.ort=ort;",resolveDir:root},
  bundle:true,format:'iife',platform:'browser',minify:true,legalComments:'inline',
  write:false,define:{'import.meta.url':'self.location.href'}
});
assert.match(bundle.outputFiles[0].text,/Copyright \(c\) Microsoft Corporation/);
const parts=[bundle.outputFiles[0].contents,wasm];
const encoded=parts.map(bytes=>{
  const gzip=gzipSync(bytes,{level:8});
  gzip[9]=255; // No host platform marker.
  return gzip.toString('base64');
});
const content='/*! Model4Agent PP-OCR WebGPU · ONNX Runtime Web 1.31.1. See engine notices. */\n'+
  'document.currentScript.m4aParts='+JSON.stringify(encoded)+';\n';
const hashes=parts.map(b=>sha(b));
const sri='sha256-'+sha(content,'base64');
const graph=embeddingGraph().toString('base64');

function replace(source,pattern,replacement) {
  assert.equal(source.split(pattern).length,2,'Exactly one generated constant required');
  return source.replace(pattern,()=>replacement);
}
function update(file,source){
  if(existsSync(root+file) && sha(read(file))===sha(source))return;
  if(check)throw Error('Outdated '+file+' — run node engines/gpu/build.mjs');
  writeFileSync(root+file,source);
}
const withPins=replace(read(runtime).toString(),/\/\* SRI \*\/ "[^"]+"/,'/* SRI */ '+JSON.stringify(sri));
const runtimeJS=replace(withPins,/\/\* PARTS \*\/ \[[^\]]+\]/,'/* PARTS */ '+JSON.stringify(hashes));
const worker=replace(read(glm).toString(),/\/\* Q4 \*\/ '[^']+'/, "/* Q4 */ '"+graph+"'");
update(accelerator,content);
update(runtime,runtimeJS);
update(glm,worker);
assert.deepEqual(encoded.map(b=>sha(gunzipSync(Buffer.from(b,'base64')))),hashes);
console.log('Document GPU',check?'verified':'built',content.length,sri);
