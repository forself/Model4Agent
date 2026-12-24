// Developer-only: node vision/build.mjs [--download] [--check].
// Build assets in output/vision and independent release files in dist/vision.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {inflateRawSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import JSZip from 'jszip';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const read = name => fs.readFileSync(name);
const sha = data => createHash('sha256').update(data).digest('hex');
const check = process.argv.includes('--check');
const download = process.argv.includes('--download');
const cache = 'output/vision/', dest = 'dist/vision/';
for (const dir of [cache, dest]) fs.mkdirSync(dir, {recursive:true});
const waifu = 'https://github.com/nagadomi/nunif/releases/download/0.0.0/waifu2x_onnx_models_20250502.zip';
const sources = {
  'portrait.onnx': {
    source:'https://huggingface.co/Xenova/modnet/resolve/fa2fa546052fba4c08921230a26cc69a333fca12/onnx/model_quantized.onnx',
    sha256:'92e49898c3e05a6d7a944fc67a8cb87c4aad754ffb6ebd949528c7d1105fee3a'
  },
  'object.onnx': {
    source:'https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx',
    sha256:'309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8'
  },
  'scale2x.onnx': {sha256:'0966d74dd0739a20de358de88c8fa4eb6cb8c3489bb0e941da9751ad4dcdf495'},
  'noise1.onnx': {sha256:'2aa1f3661d3c231d83d28941a5c6d247c446bad6004186d56f0dff32e75e787c'},
  'noise2.onnx': {sha256:'f725ac3f49a60775e99fa982d44ff5562585ae7ce8360804616fe5b179516363'},
  'noise3.onnx': {sha256:'fc8d6b957ef101ef42ee8e2e00f17e78d569f5f8369e54dba76739aab675f94f'}
};
const packs = [
  {id:'modnet', kind:'portrait', name:'MODNet INT8', license:'Apache-2.0', weights:['portrait.onnx']},
  {id:'u2netp', kind:'object', name:'U²-NetP', license:'Apache-2.0', weights:['object.onnx']},
  {id:'waifu2x', kind:'enhance', name:'waifu2x CUnet', license:'MIT', weights:['scale2x.onnx','noise1.onnx','noise2.onnx','noise3.onnx']}
];
async function get(url, range) {
  const r = await fetch(url, {headers:range ? {Range:'bytes='+range} : {}});
  assert.equal(r.status, range ? 206 : 200, url);
  return Buffer.from(await r.arrayBuffer());
}
async function prepare() {
  // Restrict the official 701 MB release to the contiguous CUnet entries needed.
  let chunk;
  for (const [name, spec] of Object.entries(sources)) {
    const path = cache + name, archive = !spec.source;
    if (archive) Object.assign(spec, {source:waifu, member:'onnx_models/cunet/art/'+name});
    if (!fs.existsSync(path) && download) {
      let bytes;
      if (archive) {
        if (!chunk) {
          chunk = await get(waifu, '4776697-28669673');
          assert.equal(sha(chunk), '283eae6413c2723eae9218947bf0d756b11e9877d1b52b03017ac3109d00580a');
        }
        for (let p = 0; p < chunk.length;) {
          assert.equal(chunk.readUInt32LE(p), 0x04034b50);
          const len = chunk.readUInt16LE(p+26);
          const start = p+30+len+chunk.readUInt16LE(p+28);
          const end = start+chunk.readUInt32LE(p+18);
          if (chunk.toString('utf8', p+30, p+30+len) === spec.member) {
            bytes = inflateRawSync(chunk.subarray(start, end), {maxOutputLength:8*1024*1024});
            break;
          }
          p = end;
        }
      } else bytes = await get(spec.source);
      assert.ok(bytes, name);
      assert.equal(sha(bytes), spec.sha256, name);
      fs.writeFileSync(path, bytes);
    }
    assert.ok(fs.existsSync(path), 'Missing '+name+'. Run node vision/build.mjs --download');
    assert.equal(sha(read(path)), spec.sha256, name);
  }
}

await prepare();
const worker = (await build({
  entryPoints:['vision/worker.mjs'], bundle:true, format:'iife', target:'es2022',
  platform:'browser', minify:true, legalComments:'inline',
  define:{'import.meta.url':'self.location.href'}, write:false
})).outputFiles[0].contents;
const wasm = read('node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm');
assert.equal(sha(wasm), '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d');
const notices = {
  ...JSON.parse(read('model-notices/origins.json')), ...JSON.parse(read('model-notices/sources.json')),
  'nunif-MIT.txt':{sha256:'813687b749276fce3ef04b0f1948298967cf333c67a214d8754127d07c412b58',
    source:'https://raw.githubusercontent.com/nagadomi/nunif/689c3f632252656e704ff108d378dd3a06ec9eb1/LICENSE'},
  'rembg-MIT.txt':{sha256:'90a3215072968fd304669c5389f04f1274a587abdd0507d99dead0f5511f8999',
    source:'https://raw.githubusercontent.com/danielgatis/rembg/a3ca81c096c110db568eda70e812ec5ebdbc2313/LICENSE.txt'}
};
const catalog = [];
for (const {weights, ...entry} of packs) {
  const archive = 'Model4Agent-'+entry.id+'-1.3.0.zip';
  const zip = new JSZip(), entries = {}, regions = {};
  const add = (name, bytes, spec = {}) => {
    const sha256 = sha(bytes);
    if (spec.sha256) assert.equal(sha256, spec.sha256, name);
    zip.file(name, bytes, {date:new Date('2026-01-01T00:00:00Z'), createFolders:false});
    entries[name] = {...spec, sha256, bytes:bytes.length};
  };
  const payloads = ['worker.js', 'runtime.wasm', ...weights];
  add('worker.js', worker);
  add('runtime.wasm', wasm, {source:'https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.31.1.tgz'});
  for (const name of weights) add(name, read(cache+name), sources[name]);
  add('NOTICES.md', read('vision/NOTICES.md'));
  for (const name of ['nunif-MIT.txt','rembg-MIT.txt']) add('licenses/'+name, read('vision/licenses/'+name), notices[name]);
  for (const name of ['Model4Agent-MIT.txt','Apache-2.0.txt','ort-MIT.txt','ort-ThirdPartyNotices.txt',
      'esbuild-MIT.txt','emscripten.txt','llvm.txt','musl-COPYRIGHT.txt','detect-browser.txt',
      'wasm-feature-detect-LICENSE.txt','unicode.txt','licenses-LICENSE-jsonhpp.txt','licenses-LICENSE-shaderc.txt']) {
    add('licenses/'+name, read('model-notices/'+name), notices[name]);
  }
  const manifest = {...entry, version:'1.3.0', runtime:'onnxruntime-web@1.31.1', entries};
  add('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2)+'\n'));
  const bytes = await zip.generateAsync({type:'nodebuffer', compression:'STORE'});
  const unpacked = await JSZip.loadAsync(bytes, {checkCRC32:true});
  let pos = 0;
  for (const [name,item] of Object.entries(entries)) {
    assert.equal(sha(await unpacked.file(name).async('nodebuffer')), item.sha256, name);
    assert.equal(bytes.readUInt32LE(pos), 0x04034b50);
    assert.equal(bytes.readUInt16LE(pos+8), 0);
    const n = bytes.readUInt16LE(pos+26);
    assert.equal(bytes.toString('utf8', pos+30, pos+30+n), name);
    const start = pos+30+n+bytes.readUInt16LE(pos+28);
    pos = start+item.bytes;
    assert.equal(sha(bytes.subarray(start,pos)), item.sha256);
    if (payloads.includes(name)) regions[name] = [start,pos];
  }
  const sha256 = sha(bytes);
  const path = dest + archive;
  if (check) {
    assert.equal(sha(read(path)), sha256);
    assert.equal(read(path+'.sha256').toString(), sha256+'  '+archive+'\n');
  } else {
    fs.writeFileSync(path, bytes);
    fs.writeFileSync(path+'.sha256', sha256+'  '+archive+'\n');
  }
  console.log(archive, bytes.length, sha256);
  catalog.push({...entry, archive, url:'https://github.com/forself/Model4Agent/releases/download/v1.3.0/'+archive,
    bytes:bytes.length, sha256, regions});
}
const script = 'vision/vision.js', before = read(script).toString();
const marker = /\/\* BEGIN PACKS \*\/[\s\S]*?\/\* END PACKS \*\//;
assert.match(before, marker);
const after = before.replace(marker, '/* BEGIN PACKS */'+JSON.stringify(catalog,null,2)+'/* END PACKS */');
if (check) assert.equal(after, before, 'Vision catalog is stale');
else if (before !== after) fs.writeFileSync(script, after);
