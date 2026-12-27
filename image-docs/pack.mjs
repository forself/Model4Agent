// Model4Agent | MIT. Repackage an audited local Pdf4Agent checkout, without downloads.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import JSZip from 'jszip';

export const here=dirname(fileURLToPath(import.meta.url)),root=resolve(here,'..');
export const sha=b=>createHash('sha256').update(b).digest('hex');
export const arg=(name,fallback)=>process.argv.includes(name)?process.argv[process.argv.indexOf(name)+1]:fallback;
export const read=p=>readFileSync(resolve(root,p));
const name='Model4Agent-Tesseract.zip';
const notices=['PRINT.zh-TW.md','PRINT.en.md'];
const digest='047abff128bf118c233601e4d32e066546a220fa11bd07493324064f448967ec';
export const out=resolve(root,'dist',name);
const pins=JSON.parse(read('engines/registry.json')).hostAssets;
export async function verify(bytes){
  const zip=await JSZip.loadAsync(bytes,{checkCRC32:true});
  const file=async path=>zip.file(path).async('nodebuffer');
  const info=await file('licenses/ocr.json');
  assert.equal(sha(info),digest);
  const {assets}=JSON.parse(info);
  const expected=new Set(['licenses/ocr.json','licenses/Model4Agent-MIT.txt','licenses/Pdf4Agent-MIT.txt',...notices,...assets.map(f=>f.path)]);
  assert.deepEqual(new Set(Object.keys(zip.files)),expected);
  for(const row of assets){
    const data=await file(row.path);
    assert.equal(data.length,row.bytes,row.path);
    assert.equal(sha(data),row.sha256,row.path);
    if(row.path.startsWith('vendor/tesseract/'))assert.equal(pins[row.path],row.sha256,row.path);
  }
  for(const path of notices)assert.deepEqual(await file(path),read('image-docs/'+path));
  assert.deepEqual(await file('licenses/Model4Agent-MIT.txt'),read('LICENSE'));
  assert.deepEqual(await file('licenses/Pdf4Agent-MIT.txt'),read('model-notices/Pdf4Agent-MIT.txt'));
  return zip;
}
export async function buildPack(pdf){
  const info=readFileSync(resolve(pdf,'licenses/ocr.json'));
  assert.equal(sha(info),digest,'OCR upstream metadata must match the reviewed release');
  const zip=new JSZip();
  const put=(path,data)=>zip.file(path,data,{createFolders:false,date:new Date('2026-01-01T00:00:00.000Z')});
  for(const f of JSON.parse(info).assets){
    const bytes=readFileSync(resolve(pdf,f.path));
    assert.equal(sha(bytes),f.sha256,f.path);
    put(f.path,bytes);
  }
  put('licenses/ocr.json',info);
  for(const f of notices)put(f,read('image-docs/'+f));
  put('licenses/Model4Agent-MIT.txt',read('LICENSE'));
  put('licenses/Pdf4Agent-MIT.txt',read('model-notices/Pdf4Agent-MIT.txt'));
  return zip.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:9},platform:'DOS'});
}
export const record=bytes=>({name,bytes:bytes.length,sha256:sha(bytes),
  url:'https://github.com/forself/Model4Agent/releases/download/v1.8.0/'+name});
if(resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const check=process.argv.includes('--check');
  const data=check&&!process.argv.includes('--pdf')?readFileSync(out):await buildPack(resolve(arg('--pdf',process.env.PDF4AGENT_ROOT||resolve(root,'../Pdf4Agent'))));
  await verify(data);
  const meta=record(data);
  const writes=[[out,data],[out+'.sha256',Buffer.from(meta.sha256+'  '+name+'\n')],[resolve(here,'print.json'),Buffer.from(JSON.stringify(meta,null,2)+'\n')]];
  mkdirSync(dirname(out),{recursive:true});
  for(const [path,bytes] of writes){
    if(check)assert.equal(sha(readFileSync(path)),sha(bytes),path);
    else writeFileSync(path,bytes);
  }
  console.log('PASS',meta);
}
