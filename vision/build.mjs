// Developer-only: node vision/build.mjs [--download] [--check].
// Build assets in output/vision and independent release files in dist/vision.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {inflateRawSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import JSZip from 'jszip';
import {buildGPU} from './build-gpu.mjs';
import {promote} from './convert-tiles.mjs';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const read = name => fs.readFileSync(name);
const sha = data => createHash('sha256').update(data).digest('hex');
const check = process.argv.includes('--check');
const download = process.argv.includes('--download');
const cache = 'output/vision/', dest = 'dist/vision/';
for (const dir of [cache, dest]) fs.mkdirSync(dir, {recursive:true});
const waifu = 'https://github.com/nagadomi/nunif/releases/download/0.0.0/waifu2x_onnx_models_20250502.zip';
const sources = {
  'birefnet-lite-512.onnx': {
    source:'https://huggingface.co/onnx-community/BiRefNet_lite-ONNX/resolve/de15b22ba131738a16dff04aab8bdf8dc32e3ac1/onnx/model_fp16.onnx',
    sourceSha256:'d39b897ceb16ae654c1731f3dba0cf9b368d9cae74b5a57459b455cc8bfec402',
    transform:'vision/convert_biref.py',
    sha256:'40812198f12949a9e54e8d484dcbb684942905879ed2bd0f06d0d4ccfb86a35b'
  },
  'portrait.onnx': {
    source:'https://huggingface.co/Xenova/modnet/resolve/fa2fa546052fba4c08921230a26cc69a333fca12/onnx/model_quantized.onnx',
    sha256:'92e49898c3e05a6d7a944fc67a8cb87c4aad754ffb6ebd949528c7d1105fee3a'
  },
  'object.onnx': {
    source:'https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx',
    sha256:'309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8'
  },
  'ppmatting_v2.onnx': {
    source:'https://github.com/yakhyo/ppmatting/releases/download/weights/ppmatting_v2.onnx',
    sha256:'7846bea9cd2ad94a81b44deeddfa1521bbcfd15bb297c181116eecb25c6f0335'
  },
  'ppmatting_v1.onnx': {
    source:'https://github.com/yakhyo/ppmatting/releases/download/weights/ppmatting_v1.onnx',
    sha256:'24639937f579f1cc06d3b1206c5305f8bb93db6951de30da475f880d72e0a4f4'
  },
  'scale2x.onnx': {sha256:'0966d74dd0739a20de358de88c8fa4eb6cb8c3489bb0e941da9751ad4dcdf495'},
  'noise1.onnx': {sha256:'2aa1f3661d3c231d83d28941a5c6d247c446bad6004186d56f0dff32e75e787c'},
  'noise2.onnx': {sha256:'f725ac3f49a60775e99fa982d44ff5562585ae7ce8360804616fe5b179516363'},
  'noise3.onnx': {sha256:'fc8d6b957ef101ef42ee8e2e00f17e78d569f5f8369e54dba76739aab675f94f'}
};
// Local header position and compressed bytes in the official release. Fetch
// only the five required files. Always authenticate extracted bytes below.
const photo = {
  'scale2x.onnx':[346790517,16107346,'008cd5c0b36fed6ddcbdb2240fc5e01a98368e929396de76c281d5f4af0c83dd'],
  'scale4x.onnx':[459539579,16107187,'2a14056c4e3af262d138e2676333ae522eec3dc22ed34699cbdcf45ffe2a829f'],
  'noise1.onnx':[362897961,16107145,'5f2203bc8c0e7d2947a60d3f8040d8604a554c5f3a7eb34b7ef6cce62fd24172'],
  'noise2.onnx':[298471131,16106422,'ccc046bc05ea6f3f859157d12a904f309665ae0c224c019f06c7e6e60ec57d02'],
  'noise3.onnx':[266256574,16106577,'99ba71a394e7537c9c0c091fc803a2009487d8b0e2494418efcaebeb78ab9574']
};
for (const [name,[,,sha256]] of Object.entries(photo)) {
  sources['photo-'+name] = {source:waifu, member:'onnx_models/swin_unet/photo/'+name, sha256};
}
// Compatibility with previously downloaded archives is part of the API.
const legacy = JSON.parse(read('vision/legacy.json'));
const packs = [
  {id:'modnet', kind:'portrait', name:'MODNet INT8', license:'Apache-2.0', weights:['portrait.onnx']},
  {id:'u2netp', kind:'object', name:'U²-NetP', license:'Apache-2.0', weights:['object.onnx']},
  {id:'waifu2x', kind:'enhance', name:'waifu2x CUnet', license:'MIT', weights:['scale2x.onnx','noise1.onnx','noise2.onnx','noise3.onnx']},
  {id:'ppmatting-v2', kind:'portrait', name:'PP-MattingV2', license:'Apache-2.0', weights:['ppmatting_v2.onnx']},
  {id:'ppmatting', kind:'portrait', name:'PP-Matting', license:'Apache-2.0', weights:['ppmatting_v1.onnx']},
  {id:'swin-photo', kind:'enhance', name:'Swin-UNet Photo', license:'MIT', weights:Object.keys(photo).map(name=>'photo-'+name)},
  {id:'birefnet-lite-512', kind:'object', name:'BiRefNet Lite 512', license:'MIT', weights:['birefnet-lite-512.onnx']}
];
async function get(url, range) {
  const r = await fetch(url, {headers:range ? {Range:'bytes='+range} : {}});
  assert.equal(r.status, range ? 206 : 200, url);
  return Buffer.from(await r.arrayBuffer());
}
// Build-time BiRefNet conversion for the immutable 512 ZIP. GPU adaptation is in-memory.
async function convertBiRefNet(path, spec) {
  const original = cache+'birefnet-lite-fp16.onnx';
  const bytes = fs.existsSync(original) ? read(original) : await get(spec.source);
  assert.equal(sha(bytes), spec.sourceSha256, original);
  if (!fs.existsSync(original)) fs.writeFileSync(original, bytes);
  const python = process.env.MODEL4AGENT_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  execFileSync(python, [spec.transform, original, path], {stdio:'inherit', windowsHide:true});
}

async function prepare() {
  // Restrict the official 701 MB release to the contiguous CUnet entries needed.
  let chunk;
  for (const [name, spec] of Object.entries(sources)) {
    const path = cache + name, archive = !spec.source;
    if (archive) Object.assign(spec, {source:waifu, member:'onnx_models/cunet/art/'+name});
    if (!fs.existsSync(path) && download && spec.transform) {
      await convertBiRefNet(path, spec);
    } else if (!fs.existsSync(path) && download) {
      let bytes;
      if (name.startsWith('photo-')) {
        const [offset,compressed] = photo[name.slice(6)];
        const buf = await get(waifu,offset+'-'+(offset+compressed+140));
        assert.equal(buf.readUInt32LE(0),0x04034b50);
        assert.equal(buf.readUInt16LE(8),8);
        assert.equal(buf.readUInt32LE(18),compressed);
        const last = 30+buf.readUInt16LE(26);
        assert.equal(buf.toString('utf8',30,last),spec.member);
        const start = last+buf.readUInt16LE(28);
        bytes = inflateRawSync(buf.subarray(start,start+compressed),{maxOutputLength:20000000});
      } else if (archive) {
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
// Verify the GPU transformations against the independently serialized ONNX
// graphs from audit-tiles.py. Reject a changed input even if its size matches.
const baseGraph = read(cache+'birefnet-lite-512.onnx');
await assert.rejects(promote(baseGraph.subarray(1)));
const changed = Buffer.from(baseGraph);
changed[2289] ^= 127;
await assert.rejects(promote(changed));
for (const [fp32, digest] of [
  [false,'b7686c51b0a4d5c6ac84b145316e3217037696665070e292e40d127ec9842515'],
  [true,'2e9edd5dc90354bb5dd385e184e19d3427c3045a7899876d6dbc5816502388b7']
]) {
  assert.equal(sha(await promote(baseGraph,fp32)), digest, fp32 ? 'GPU FP32' : 'GPU FP16');
  assert.equal(sha(baseGraph),sources['birefnet-lite-512.onnx'].sha256);
}
const bundleWorker = async path => (await build({
  entryPoints:[path], bundle:true, format:'iife', target:'es2022',
  platform:'browser', minify:true, legalComments:'inline',
  define:{'import.meta.url':'self.location.href'}, write:false
})).outputFiles[0].contents;
const worker = await bundleWorker('vision/worker.mjs');
const photoWorker = await bundleWorker('vision/photo-worker.mjs');
const birefWorker = await bundleWorker('vision/biref-worker.mjs');
const wasm = read('node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm');
assert.equal(sha(wasm), '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d');
const notices = {
  ...JSON.parse(read('model-notices/origins.json')), ...JSON.parse(read('model-notices/sources.json')),
  'BiRefNet-MIT.txt':{sha256:'92a7089e0915fc32bc40067560b398f1e6a7a5958abd7d04eda393629a5acefb',
    source:'https://raw.githubusercontent.com/ZhengPeng7/BiRefNet/2713d1293ce8a923d5878f1f30177b78770bf24c/LICENSE'},
  'PaddleSeg-Apache-2.0.txt':{sha256:'c71d239df91726fc519c6eb72d318ec65820627232b2f796219e87dcf35d0ab4',
    source:'https://raw.githubusercontent.com/PaddlePaddle/PaddleSeg/3c4db66de1d9d59d0628ed87590b6308a2f4aa2a/LICENSE'},
  'ppmatting-Apache-2.0.txt':{sha256:'c71d239df91726fc519c6eb72d318ec65820627232b2f796219e87dcf35d0ab4',
    source:'https://raw.githubusercontent.com/yakhyo/ppmatting/a3c9ef6b4da73ff33d5cf06a2194e57666fb5bcc/LICENSE'},
  'nunif-MIT.txt':{sha256:'813687b749276fce3ef04b0f1948298967cf333c67a214d8754127d07c412b58',
    source:'https://raw.githubusercontent.com/nagadomi/nunif/689c3f632252656e704ff108d378dd3a06ec9eb1/LICENSE'},
  'rembg-MIT.txt':{sha256:'90a3215072968fd304669c5389f04f1274a587abdd0507d99dead0f5511f8999',
    source:'https://raw.githubusercontent.com/danielgatis/rembg/a3ca81c096c110db568eda70e812ec5ebdbc2313/LICENSE.txt'}
};
const catalog = [];
for (const {weights, ...entry} of packs) {
  const frozen = legacy[entry.id];
  assert.ok(frozen,'Missing ZIP pin '+entry.id);
  const {version} = frozen;
  const biref = version === '1.5.0';
  const original = version === '1.3.0';
  const archive = 'Model4Agent-'+entry.id+'-'+version+'.zip';
  const zip = new JSZip(), entries = {}, regions = {};
  const add = (name, bytes, spec = {}) => {
    const sha256 = sha(bytes);
    if (spec.sha256) assert.equal(sha256, spec.sha256, name);
    zip.file(name, bytes, {date:new Date('2026-01-01T00:00:00Z'), createFolders:false});
    entries[name] = {...spec, sha256, bytes:bytes.length};
  };
  const payloads = ['worker.js', 'runtime.wasm', ...weights];
  add('worker.js', original ? worker : biref ? birefWorker : photoWorker);
  add('runtime.wasm', wasm, {source:'https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.31.1.tgz'});
  for (const name of weights) add(name, read(cache+name), sources[name]);
  const noticeText = read(!biref ? 'vision/NOTICES-'+version.slice(0,-2)+'.md' : 'vision/NOTICES.md');
  for (const header of ['## 繁體中文','## English']) assert.ok(noticeText.includes(header));
  if (!original) {
    const [zh,en] = noticeText.toString().split('## English');
    const required = ['PP-MattingV2','PP-Matting','Swin-UNet Photo','ppmatting_v1.onnx','ppmatting_v2.onnx','swin_unet/photo','nunif-MIT.txt','Apache-2.0'];
    if (biref) required.push(entry.name,'BiRefNet-MIT.txt',weights[0],'model_fp16.onnx',
      sources[weights[0]].transform,sources[weights[0]].sha256);
    for (const term of required) {
      assert.ok(zh.includes(term) && en.includes(term),'Missing bilingual notice: '+term);
    }
  }
  add('NOTICES.md', noticeText);
  if (biref) add('licenses/BiRefNet-MIT.txt', read('vision/licenses/BiRefNet-MIT.txt'), notices['BiRefNet-MIT.txt']);
  if (!original) for (const name of ['PaddleSeg-Apache-2.0.txt','ppmatting-Apache-2.0.txt']) {
    add('licenses/'+name,read('vision/licenses/'+name),notices[name]);
  }
  for (const name of ['nunif-MIT.txt','rembg-MIT.txt']) add('licenses/'+name, read('vision/licenses/'+name), notices[name]);
  for (const name of ['Model4Agent-MIT.txt','Apache-2.0.txt','ort-MIT.txt','ort-ThirdPartyNotices.txt',
      'esbuild-MIT.txt','emscripten.txt','llvm.txt','musl-COPYRIGHT.txt','detect-browser.txt',
      'wasm-feature-detect-LICENSE.txt','unicode.txt','licenses-LICENSE-jsonhpp.txt','licenses-LICENSE-shaderc.txt']) {
    add('licenses/'+name, read('model-notices/'+name), notices[name]);
  }
  const manifest = {...entry, version, runtime:'onnxruntime-web@1.31.1', entries};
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
  assert.equal(sha256,frozen.sha256,'Published '+version+' pack changed: '+entry.id);
  const path = dest + archive;
  if (check) {
    assert.equal(sha(read(path)), sha256);
    assert.equal(read(path+'.sha256').toString(), sha256+'  '+archive+'\n');
  } else {
    fs.writeFileSync(path, bytes);
    fs.writeFileSync(path+'.sha256', sha256+'  '+archive+'\n');
  }
  console.log(archive, bytes.length, sha256);
  catalog.push({...entry, archive, url:'https://github.com/forself/Model4Agent/releases/download/v'+version+'/'+archive,
    bytes:bytes.length, sha256, regions});
}
const script = 'vision/vision.js', before = read(script).toString();
const marker = /\/\* BEGIN PACKS \*\/[\s\S]*?\/\* END PACKS \*\//;
assert.match(before, marker);
const after = before.replace(marker, '/* BEGIN PACKS */'+JSON.stringify(catalog,null,2)+'/* END PACKS */');
if (check) assert.equal(after, before, 'Vision catalog is stale');
else if (before !== after) fs.writeFileSync(script, after);
await buildGPU(check);
