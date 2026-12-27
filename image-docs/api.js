// Public API. This file is linked with the audited engine sources by build.mjs.
export const packs=Object.freeze(Object.fromEntries(Object.entries(catalog).map(([id,value])=>[id,Object.freeze(value)])));
const allowedErrors=['pack','engine','mode','language','limit','empty'];
function fail(e,signal){
  if(signal?.aborted||e?.name==='AbortError')throw new DOMException('Cancelled','AbortError');
  if(['glmIncorrect','packIncorrect','PACK_INVALID'].includes(e?.message))throw Error('pack');
  if(e?.message==='glmLimit')throw Error('limit');
  throw Error(allowedErrors.includes(e?.message)?e.message:'engine');
}
function progress(signal,onProgress){
  let high=0;
  return (fraction,stage)=>{
    signal?.throwIfAborted();
    high=Math.max(high,Math.min(1,Number(fraction)||0));
    try {onProgress?.(high,stage);}catch{}
    signal?.throwIfAborted();
  };
}
function requirePack(mode,file){
  if(!(file instanceof Blob)||file.size!==packs[mode].bytes)throw Error('pack');
}
function resultLine(text,box,confidence,width,height){
  if(typeof text!=='string'||!text.trim()||!Array.isArray(box)||box.length!==4||!box.every(Number.isFinite))return null;
  const [x0,y0,x1,y1]=box.map((v,i)=>Math.min(i%2?height:width,Math.max(0,Math.round(v))));
  if(x1<=x0||y1<=y0)return null;
  return {text:text.trim(),box:[x0,y0,x1,y1],confidence:Number.isFinite(confidence)?Math.max(0,Math.min(1,confidence)):null};
}
async function printAssets(zip,file,language,signal,report){
  report(.01,'verify');
  const buf=await file.arrayBuffer();
  if(await digest(buf)!==packs.print.sha256)throw Error('pack');
  report(.05,'unpack');
  const z=await zip.loadAsync(buf);
  const prefix='vendor/tesseract/';
  const base=prefix+'tesseract-core-lstm.wasm';
  const keys=[base,base+'.js',prefix+'worker.min.js',prefix+'lang/'+language+'.traineddata.gz'];
  const parts=new Map();
  for(const key of keys){
    signal?.throwIfAborted();
    const bytes=await z.file(key).async('uint8array');
    if(await digest(bytes)!==printPins[key])throw Error('pack');
    parts.set(key,bytes);
  }
  report(.12,'worker');
  const url=printWorkerURL(parts.get(base+'.js'),parts.get(prefix+'worker.min.js'),parts.get(base));
  return {url,assets:{prepare:async()=>{},bytes:key=>parts.get(key),module:async()=>({default:printWrapper.default})}};
}
export function createImageDocs({zip,accelerator='vision/ocr-accelerator.js'}={}){
  const asset=path=>new URL(path==='js/ocr-accelerator.js'?accelerator:path,document.baseURI).href;
  async function ocr(canvas,{mode='print',language='eng',layout='auto',pack,backend='auto',signal,onProgress,onBackend}={}){
    let session,printed;
    try {
      const report=progress(signal,onProgress);
      report(0,'verify');
      if(!['print','handwriting','glm'].includes(mode)||!['cpu','auto','gpu','webgpu'].includes(backend))throw Error('mode');
      if(!ns.Model4AgentOCR.languages.includes(language))throw Error('language');
      const {width,height}=canvas;
      if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||width*height>16000000)throw Error('limit');
      requirePack(mode,pack);
      const settings={backend,asset,zip,onBackend};
      let lines=[];
      if(mode==='print'){
        printed=await printAssets(zip,pack,language,signal,report);
        session=await ns.Model4AgentOCR.create({...settings,assets:printed.assets,ocrWorker:()=>printed.url})
          .print({language,layout,signal,boxes:true,resourceProgress:(n,phase)=>report(.12+n,phase),onPage:f=>report(.25+.74*f,'recognize')});
        report(.25,'recognize');
        const result=await session.recognize(canvas);
        for(const block of result.blocks||[])for(const p of block.paragraphs||[])for(const line of p.lines||[]){
          const b=line.bbox;
          lines.push(resultLine(line.text,[b.x0,b.y0,b.x1,b.y1],line.confidence/100,width,height));
        }
      }else{
        session=await ns.Model4AgentOCR.create(settings).handwriting({mode,pack,signal,pageCount:1,
          documentPixels:width*height,smartCorrection:false,resourceProgress:(f,phase)=>report(.02+f,phase)});
        report(.25,'recognize');
        const image=canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,width,height);
        lines=(await session.recognize(image,{scale:1,onProgress:(_stage,detail)=>{
          if(detail?.total)report(.25+.74*detail.loaded/detail.total,'recognize');
        }})).map(l=>resultLine(l.text,l.box,l.confidence,width,height));
      }
      report(1,'done');
      return lines.filter(Boolean);
    }catch(e){fail(e,signal);}
    finally{session?.close();if(printed)URL.revokeObjectURL(printed.url);}
  }
  async function translate(strings,{source,target,pack,backend='auto',signal,onProgress,onBackend}={}){
    try {
      const report=progress(signal,onProgress);
      report(0,'verify');
      if(!Array.isArray(strings)||!strings.every(t=>typeof t==='string'))throw Error('empty');
      requirePack('translation',pack);
      const rows=await translateUnits(strings.map((source,i)=>({page:i+1,source})),
        {source,target,backend,signal,onProgress:report,onBackend,translationPack:pack});
      return rows.map(r=>r.translation);
    }catch(e){fail(e,signal);}
  }
  return Object.freeze({ocr,translate,packs});
}
