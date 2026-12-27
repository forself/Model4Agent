// Model4Agent · MIT. Build the optional, offline-capable WebGPU execution provider.
// No downloads or model weights are needed. Do not change the released CPU workers.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {gzipSync, gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {build} from 'esbuild';

const base = fileURLToPath(new URL('./', import.meta.url));
const read = file => fs.readFileSync(base + file);
const text = file => read(file).toString('utf8').replaceAll('\r\n', '\n');
const sha = (data, format = 'hex') => createHash('sha256').update(data).digest(format);
const names = ['worker', 'photo-worker', 'biref-worker'];
const wasmPin = 'ca319e9539cd0f1e291cf56074760121eaf39650f5dbf84b6e52c07f4b2944ec';
function replaceOnce(code, from, to) {
  assert.equal(code.split(from).length, 2, 'Unexpected worker code near '+from);
  return code.replace(from, () => to);
}

function imageWorker(name, i) {
  let code = replaceOnce(text(name+'.mjs'), "import * as ort from 'onnxruntime-web/wasm';", '');
  // The published CPU-only ZIPs are immutable. Reuse exactly the same pixel transforms.
  const layout = i === 1 ? "...(name==='ppmatting_v1.onnx'?{preferredLayout:'NCHW'}:{})," : '';
  code = replaceOnce(code, /executionProviders:\s*\['wasm'\]/,
    "executionProviders:[{name:'webgpu',"+layout+"storageBufferCacheMode:'simple'},'wasm']");
  code = replaceOnce(code, 'self.onmessage = async', 'return async');
  if (!i) code = replaceOnce(code, 'return result[name];',
    "if(!result[name].data.every(Number.isFinite))throw Error('Invalid inference output');return result[name];");
  return 'function init'+i+'(){'+code+'\n}';
}

export async function buildGPU(check = false) {
  const ort = '../node_modules/onnxruntime-web/';
  assert.equal(JSON.parse(text(ort+'package.json')).version, '1.31.1');
  const wasm = read(ort+'dist/ort-wasm-simd-threaded.asyncify.wasm');
  assert.equal(sha(wasm), wasmPin, 'WebGPU runtime changed');
  const src = "import {promote} from './convert-tiles.mjs';import * as ort from 'onnxruntime-web/webgpu';\n"
    + names.map(imageWorker).join('\n')+'\n'+text('gpu-entry.mjs');
  const out = await build({
    stdin:{contents:src, resolveDir:base}, bundle:true, format:'iife', platform:'browser',
    minify:true, legalComments:'inline', write:false, define:{'import.meta.url':'self.location.href'}
  });
  const parts = [out.outputFiles[0].contents, wasm];
  const hashes = parts.map(p => sha(p));
  const header = 'document.currentScript.m4aParts=';
  const accelerator = header+JSON.stringify(parts.map(bytes => {
    const data = gzipSync(bytes, {level:8});
    data[9] = 255; // Neutral OS field in gzip for a stable file across build platforms.
    return data.toString('base64');
  }))+';\n';
  const constants = '/* BEGIN GPU */'+JSON.stringify({hashes, integrity:'sha256-'+sha(accelerator,'base64')})+'/* END GPU */';
  const existing = text('vision.js');
  const script = replaceOnce(existing, /\/\* BEGIN GPU \*\/[\s\S]*?\/\* END GPU \*\//, constants);
  if (check) {
    assert.equal(existing === script, true, 'Stale accelerator digests in vision.js');
    assert.equal(sha(read('accelerator.js')), sha(accelerator), 'Stale vision/accelerator.js');
    const packed = JSON.parse(text('accelerator.js').trim().slice(header.length, -1));
    assert.deepEqual(packed.map(encoded => sha(gunzipSync(Buffer.from(encoded, 'base64')))), hashes);
  } else {
    if (!fs.existsSync(base+'accelerator.js') || sha(read('accelerator.js')) !== sha(accelerator)) {
      fs.writeFileSync(base+'accelerator.js', accelerator);
    }
    if (existing !== script) fs.writeFileSync(base+'vision.js', script);
  }
  console.log('WebGPU', check ? 'verified' : 'built', accelerator.length, sha(accelerator));
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  await buildGPU(process.argv.includes('--check'));
}
