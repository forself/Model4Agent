// Model4Agent | MIT. Build a CSP-compatible ESM adapter from the document engines.
// The source text implementing the Mozilla loader modifications stays under MPL-2.0.
import assert from 'node:assert/strict';
import {resolve,dirname,relative} from 'node:path';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {transform} from 'esbuild';
import {root,read,sha,out,verify,record,arg} from './pack.mjs';

const check=process.argv.includes('--check');
const dir=resolve(arg('--out',resolve(root,'dist/image-docs')));
const accelerator=resolve(arg('--accelerator',resolve(dir,'vision/ocr-accelerator.js')));
const sources={},files={};
function source(path){
  const bytes=read(path);
  sources[path]=sha(bytes);
  return bytes;
}
const engine=n=>source('engines/js/'+n+'.js').toString();
const ours=n=>source('image-docs/'+n).toString();
function write(path,content){
  const data=Buffer.from(content);
  if(check)assert.equal(sha(readFileSync(path)),sha(data),path);
  else {mkdirSync(dirname(path),{recursive:true});writeFileSync(path,data);}
}
function put(name,data){
  files[name]=sha(data);
  write(resolve(dir,name),data);
}
function section(text,start,end,replacement){
  const a=text.indexOf(start),b=text.indexOf(end,a+start.length);
  assert(a>=0&&b>a&&text.lastIndexOf(start)===a,'Engine adapter needs review at '+start);
  return text.slice(0,a)+replacement+text.slice(b);
}
function single(text,pattern,replacement){
  assert.equal(text.split(pattern).length,2,'Engine adapter needs review at '+pattern);
  return text.replace(pattern,()=>replacement);
}
const registry=JSON.parse(source('engines/registry.json'));
const print=JSON.parse(ours('print.json'));
const data=readFileSync(out);
assert.deepEqual(print,record(data),'print pack pin');
const zip=await verify(data);
const printFile=path=>zip.file(path).async('nodebuffer');
const keys={handwriting:'pp-ocr',glm:'glm-ocr',translation:'translation'};
const catalog={print,...Object.fromEntries(Object.entries(keys).map(([k,v])=>[k,registry.packs[v]]))};
const printPins=Object.fromEntries(Object.entries(registry.hostAssets).filter(([k])=>k.startsWith('vendor/tesseract/')));
const wrapper=await transform(await printFile('vendor/tesseract/tesseract.esm.min.js'),{
  loader:'js',target:'es2022',format:'iife',globalName:'printWrapper',legalComments:'inline'
});
const gpu=source('engines/js/ocr-accelerator.js');
const pin='sha256-'+createHash('sha256').update(gpu).digest('base64');
let ocr=engine('ocr-runtime');
assert(ocr.includes(JSON.stringify(pin)));
write(accelerator,gpu);

// Keep verification, cancellation, device selection, progress and local fallback
// in the upstream engine. Link local worker entries in place of PDF host URLs.
ocr=single(ocr,/const \{default:Tesseract\} = await abortable\([^\n]+/,'const {default:Tesseract} = await abortable(assets.module(script,signal),signal,t);');
ocr=section(ocr,'  function scriptLoader(asset)', '  // A session owns','');
ocr=single(ocr,', loadScript = scriptLoader(asset)','');
ocr=section(ocr,'        const localFile = global.location.protocol', '        const parts = glm','');
ocr=section(ocr,"        if (global.location.protocol === 'file:') {",'        let ppGPU;','');
ocr=section(ocr,'          worker=workerURL ?', '          if(signal.aborted)worker.terminate();',
  '          workerURL=imageWorkerURL(glm,parts,ppGPU);\n          worker=new Worker(workerURL);\n');
const wrap=s=>s.replaceAll('globalThis','ns');
const runtime=[engine('document-resources'),engine('glm-pack-info'),engine('glm-pack'),engine('handwriting-pack-info'),ocr].map(wrap).join('\n');
const preprocess=engine('handwriting-preprocess');
let pp=engine('handwriting-worker').split("if (typeof document === 'undefined')")[0];
pp=single(pp,/      importScripts\(blobUrl\(ppGPU[^\n]+/,'');
pp=section(pp,'      } else self.ort.env.wasm.wasmPaths = {','      const table =',
  '      } else self.ort.env.wasm.wasmBinary=runtime.wasmBinary;\n');
pp=section(pp,'      if (smartCorrection) {','    } finally {','');
pp+='\npdf4AgentHandwritingWorker();';
let glm=engine('glm-worker').split("if (typeof document === 'undefined')")[0];
glm=single(glm,/library = await import\(source\('runtime\/transformers\.min\.js'[^\n]+/,'library=imageDocsLibrary;');
glm+='\npdf4AgentGlmWorker();';
const original=engine('translation-worker');
const bridge=original.slice(original.indexOf('function bridge(source)'),original.indexOf('    function bindMatMul'));
const bridgedDigest=original.match(/await verify\(bridged,'([0-9a-f]{64})'\)/)[1];
const translation=section(original,'      const url=URL.createObjectURL(new Blob([await prepareRuntime(js)]','      return new Promise((resolve,reject)=>{',
  '      self.loadBergamot=(await prepareRuntime(js))===js?imageDocsCPU:imageDocsGPU;\n');
const workerSources={pp,glm,preprocess,translation};
let translate=engine('translation-engine');
translate=translate.slice(translate.indexOf('export const languages='));
translate=section(translate,'async function workerForTranslation(','function request(worker,','');
translate=single(translate,'const worker=await workerForTranslation(signal,()=>{retried=true;});',
  "const worker=await translationWorker(assets.js,backend==='gpu',signal);");
const pins=single(engine('translation-pins'),'export const translationPack','const pack');
const code=[
  '/*! Model4Agent image documents | MIT. See NOTICES.zh-TW.md and NOTICES.en.md for third-party terms. */',
  'const catalog='+JSON.stringify(catalog)+';',
  'const printPins='+JSON.stringify(printPins)+';',
  'const workerSources='+JSON.stringify(workerSources)+';',
  'const bridgedDigest='+JSON.stringify(bridgedDigest)+';',
  'const ns={};if(typeof document!=="undefined"){Object.assign(ns,{navigator,location});',runtime,'}',
  wrapper.code,pins,translate,bridge,ours('workers.js'),ours('api.js')
].join('\n');
await transform(code,{target:'es2022',format:'esm'});
put('index.js',code);
for(const lang of ['zh-TW','en']){
  put('NOTICES.'+lang+'.md',ours('NOTICES.'+lang+'.md'));
  put('licenses/PRINT.'+lang+'.md',ours('PRINT.'+lang+'.md'));
}
for(const p of Object.keys(zip.files).sort()){
  if(p.startsWith('vendor/licenses/'))put('licenses/'+p,await printFile(p));
  if(p.startsWith('licenses/'))put(p,await printFile(p));
}
for(const f of ['ort-MIT.txt','ort-ThirdPartyNotices.txt','esbuild-MIT.txt','README.md']){
  const path='model-notices/'+f;
  put('licenses/'+path,source(path));
}
put('licenses/document-engines.md',source('engines/NOTICES.md'));
put('licenses/source/translation-worker.js',original);
for(const f of ['build.mjs','workers.js','api.js','pack.mjs'])put('licenses/source/'+f,ours(f));
const manifest={project:'Model4Agent',version:'1.8.0',packs:catalog,accelerator:{
  path:relative(dir,accelerator).replaceAll('\\','/'),sha256:sha(gpu),integrity:pin,bytes:gpu.length
},sources,files};
write(resolve(dir,'sources.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(check?'Verified':'Built',dir,Object.keys(files).length,'files plus accelerator',pin);
