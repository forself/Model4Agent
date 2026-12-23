// Developer only. No automatic download and no loose model copied to the website.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {build} from 'esbuild';
import {pipeline} from 'node:stream/promises';

process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const file=process.argv[2]||'output/qwen.gguf';
const modelSHA='74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db';
const version='1.1.0';
const modelName='qwen2.5-0.5b-instruct-q4_k_m.gguf';
const name='Knowledge4Agent-Qwen.zip';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const wasm='node_modules/@wllama/wllama/esm/wasm/wllama.wasm';
const read=p=>fs.readFileSync(p);
const zip=new JSZip();
const entries={};
const date=new Date('2026-01-01T00:00:00Z');
function add(path,bytes){
  entries[path]={length:bytes.length,sha256:hash(bytes)};
  zip.file(path,bytes,{date,compression:'STORE',createFolders:false});
}
const worker=(await build({entryPoints:['scripts/inference.mjs'],format:'iife',minify:true,bundle:true,
  target:'es2022',platform:'browser',legalComments:'inline',write:false})).outputFiles[0].contents;
add('inference.js',worker);
add('wllama.wasm',read(wasm));
const weights=read(file);
assert.equal(hash(weights),modelSHA,'Unexpected model weights');
add(modelName,weights);
const original=[...Object.keys(JSON.parse(read('model-notices/sources.json'))),'sources.json','README.md'];
for(const f of original.sort())add('model-notices/'+f,read('model-notices/'+(f==='README.md'?'Qwen-original.md':f)));
add('README.md',read('model-notices/Qwen-original.md'));
const manifest={name,version,source:'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/qwen2.5-0.5b-instruct-q4_k_m.gguf',runtime:'@wllama/wllama@4.1.0',entries};
zip.file('manifest.json',JSON.stringify(manifest,null,2)+'\n',{date,createFolders:false});
fs.mkdirSync('dist',{recursive:true});
const out='dist/'+name;
await pipeline(zip.generateNodeStream({type:'nodebuffer',streamFiles:false,compression:'STORE'}),
  fs.createWriteStream(out+'.tmp'));
fs.renameSync(out+'.tmp',out);
// Verify the exact archive layout and every entry. Offsets reference stored files
// so the browser only needs slices of the original file, never an inflated copy.
const raw=read(out);
let pos=0;
for(const [path,meta] of Object.entries(entries)){
  assert.equal(raw.readUInt32LE(pos),0x04034b50);
  assert.equal(raw.readUInt16LE(pos+8),0);
  assert.equal(raw.readUInt32LE(pos+18),meta.length);
  const end=pos+30+raw.readUInt16LE(pos+26);
  assert.equal(raw.toString('utf8',pos+30,end),path);
  const start=end+raw.readUInt16LE(pos+28);
  pos=start+meta.length;
  assert.equal(hash(raw.subarray(start,pos)),meta.sha256,path);
  meta.start=start;
}
const archive=await JSZip.loadAsync(raw);
for(const [path,meta] of Object.entries(entries)){
  assert.equal(hash(await archive.file(path).async('nodebuffer')),meta.sha256,path);
}
const blockSize=8*1024*1024;
const chunks=[];
for(let i=0;i<raw.length;i+=blockSize)chunks.push(hash(raw.subarray(i,i+blockSize)));
const region=path=>[entries[path].start,entries[path].start+entries[path].length];
const pin={
  url:'https://github.com/forself/Knowledge4Agent/releases/download/v'+version+'/'+name,
  sha256:hash(raw),bytes:raw.length,blockSize,chunks,worker:region('inference.js'),
  workerSHA:entries['inference.js'].sha256,wasmSHA:entries['wllama.wasm'].sha256,wasm:region('wllama.wasm'),weights:region(modelName),modelSHA,
  src:hash(read('scripts/inference.mjs')),licenses:hash(read('model-notices/sources.json')),
  readme:hash(read('model-notices/Qwen-original.md'))
};
assert.deepEqual(pin,JSON.parse(read('scripts/qwen-original.json')),'Must reproduce the original 1.1.0 pack');
fs.writeFileSync(out+'.sha256',pin.sha256+'  '+name+'\n');
console.log('Verified',Object.keys(entries).length+1,'offline pack files',pin.bytes,pin.sha256);
