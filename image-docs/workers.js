// Model4Agent | MIT. Workers receive reviewed code only after ZIP verification.
// Mozilla's loader and the bridge changes are covered by MPL-2.0. See notices.
const decoder=new TextDecoder('utf-8',{fatal:true});
function localWorker(parts){
  return URL.createObjectURL(new Blob(parts,{type:'text/javascript'}));
}
function exact(code,marker,replacement){
  const parts=code.split(marker);
  if(parts.length!==2)throw Error('engine');
  return parts.join(replacement);
}
function ortBootstrap(bytes){
  // The post-export pthread bootstrap includes Node-only top-level await.
  // The browser engines explicitly run with numThreads=1.
  const parts=decoder.decode(bytes).split('export default ortWasmThreaded;');
  if(parts.length!==2)throw Error('engine');
  const code=parts[0].replaceAll('import.meta.url','self.location.href');
  return 'const imageDocsORT=(()=>{\n'+code+'\nreturn options=>ortWasmThreaded({...options,locateFile:()=>self.location.href});})();\n';
}
function embeddedRuntime(bytes){
  const code=decoder.decode(bytes).replaceAll('import.meta.url','self.location.href').replaceAll('typeof import.meta','typeof self');
  return exact(code,/\(await import\((?:\/\*webpackIgnore:true\*\/)?[$\w]+\)\)\.default/,'imageDocsORT');
}
function transformers(bytes){
  const code=embeddedRuntime(bytes);
  const split=code.lastIndexOf('export{');
  if(split<0)throw Error('engine');
  const names=new Map(code.slice(split+7).replace(/\};\s*$/,'').split(',').map(s=>{
    const [variable,name]=s.trim().split(/\s+as\s+/);
    return [name||variable,variable];
  }));
  const exports=['env','RawImage','GlmOcrForConditionalGeneration','Glm46VProcessor'].map(name=>{
    const local=names.get(name);
    if(!local||!/^[$\w]+$/.test(local))throw Error('engine');
    return name+':'+local;
  });
  return 'const imageDocsLibrary=(()=>{\n'+code.slice(0,split)+'\nreturn {'+exports.join(',')+'};})();\n';
}
function imageWorkerURL(glm,parts,ppGPU){
  // Link authenticated runtimes into the initial worker. No blob script
  // import, module fetch or unsafe-eval is required by the application CSP.
  if(glm){
    const files=parts.files;
    return localWorker([ortBootstrap(files['runtime/ort-wasm-simd-threaded.asyncify.mjs']),
      transformers(files['runtime/transformers.min.js']),workerSources.glm]);
  }
  const {runtime}=parts;
  const prefix=ppGPU?[ppGPU[0]]:[ortBootstrap(runtime.wasmLoader),embeddedRuntime(runtime.ortJS)];
  return localWorker([...prefix,'\n;',workerSources.preprocess,'\n;',workerSources.pp]);
}
async function translationWorker(js,preferGPU,signal){
  signal?.throwIfAborted();
  const pin=pack.entries.find(e=>e.group==='runtime'&&e.type==='js');
  if(!pin||await digest(js)!==pin.sha256)throw Error('pack');
  const original=decoder.decode(js);
  const sources=['const imageDocsCPU=(()=>{\n',original,'\nreturn loadBergamot;})();\n'];
  if(preferGPU){
    const modified=bridge(original);
    if(await digest(new TextEncoder().encode(modified))!==bridgedDigest)throw Error('engine');
    sources.push('const imageDocsGPU=(()=>{\n',modified,'\nreturn loadBergamot;})();\n');
  }
  signal?.throwIfAborted();
  const url=localWorker([...sources,workerSources.translation]);
  try {return new Worker(url);} finally {URL.revokeObjectURL(url);}
}
function printWorkerURL(loader,worker,wasm){
  const chunks=[];
  if(wasm.toBase64)chunks.push(wasm.toBase64());
  else for(let i=0;i<wasm.length;i+=24576)chunks.push(btoa(String.fromCharCode(...wasm.subarray(i,i+24576))));
  return localWorker([loader,'\n;(()=>{\nconst base64="',...chunks,'";\n',
    'const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(base64):Uint8Array.from(atob(base64),c=>c.charCodeAt(0));',
    'const core=self.TesseractCore;self.TesseractCore=opts=>core({...opts,wasmBinary:bytes});',
    'self.addEventListener("message",({data})=>{if(data.action==="initialize"&&Array.isArray(data.payload.langs))',
    'data.payload.langs=data.payload.langs.map(v=>typeof v==="string"?v:v.code).join("+")});})();\n',worker]);
}
