// Model4Agent · MIT. Build with Node.js. End users need only the ZIP and a browser.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {createModel} from './model.mjs';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const check=process.argv.includes('--check'),vendor=process.argv.includes('--vendor');
const read=name=>fs.readFileSync('inpaint/'+name);
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const write=(file,bytes)=>{
  if(check)assert.equal(digest(fs.readFileSync(file)),digest(bytes),'Stale file '+file);
  else if(!fs.existsSync(file)||digest(fs.readFileSync(file))!==digest(bytes))fs.writeFileSync(file,bytes);
};
const id='inpaint',name='Model4Agent Inpaint',version='1.8.0',license='MIT',kind='inpaint';
const archive='Model4Agent-inpaint-'+version+'.zip';
const url='https://github.com/forself/Model4Agent/releases/download/v'+version+'/'+archive;
const model=JSON.parse(read('model.json'));
assert.equal(model.id,id);assert.equal(model.version,version);
assert.equal(model.weights.length,createModel().count);
assert.ok(model.metrics.learnedMSE<model.metrics.equalWeightMSE);
assert.deepEqual(read('LICENSE'),fs.readFileSync('LICENSE'));
const notice=read('NOTICES.md').toString();
for(const s of ['## 繁體中文','## English','MIT','16,384','LICENSE','商用','Commercial use'])assert(notice.includes(s));
const zip=new JSZip(),entries={},regions={};
function add(file,value){
  const buf=Buffer.from(value);
  entries[file]={bytes:buf.length,sha256:digest(buf)};
  zip.file(file,buf,{date:new Date('2026-01-01T00:00:00Z'),createFolders:false});
}
const worker="'use strict';\n"+createModel.toString()+'\nconst shaderSource='+JSON.stringify(read('repair.wgsl').toString())+';\n'+read('worker.js').toString();
add('worker.js',worker);
for(const file of ['model.json','LICENSE','NOTICES.md'])add(file,read(file));
add('manifest.json',JSON.stringify({id,name,version,kind,license,entries},null,2)+'\n');
const bytes=await zip.generateAsync({type:'nodebuffer',compression:'STORE'});
const unpacked=await JSZip.loadAsync(bytes,{checkCRC32:true});
let offset=0;
for(const [file,item] of Object.entries(entries)){
  assert.equal(bytes.readUInt32LE(offset),0x04034b50);
  assert.equal(bytes.readUInt16LE(offset+8),0);
  const len=bytes.readUInt16LE(offset+26);
  const begin=offset+30+len+bytes.readUInt16LE(offset+28);
  assert.equal(bytes.toString('utf8',offset+30,offset+30+len),file);
  offset=begin+item.bytes;
  assert.equal(digest(bytes.subarray(begin,offset)),item.sha256);
  assert.equal(digest(await unpacked.file(file).async('nodebuffer')),item.sha256);
  if(['model.json','worker.js'].includes(file))regions[file]=[begin,offset];
}
const pin={id,kind,name,version,archive,url,license,bytes:bytes.length,sha256:digest(bytes),regions};
const old=read('inpaint.js').toString(),pattern=/\/\* BEGIN PIN \*\/[\s\S]*?\/\* END PIN \*\//;
assert.match(old,pattern);
const client=old.replace(pattern,'/* BEGIN PIN */'+JSON.stringify(pin,null,2)+'/* END PIN */');
if(!check)fs.mkdirSync('dist',{recursive:true});
write('dist/'+archive,bytes);
write('dist/'+archive+'.sha256',pin.sha256+'  '+archive+'\n');
write('inpaint/inpaint.js',client);
if(vendor){
  const dest='../Image4Agent/vendor/inpaint/';
  if(!check)fs.mkdirSync(dest,{recursive:true});
  for(const file of ['inpaint.js','NOTICES.md','LICENSE'])write(dest+file,read(file));
}
console.log(archive,bytes.length,pin.sha256);
