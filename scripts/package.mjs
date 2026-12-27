import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import JSZip from 'jszip';
import './verify.mjs';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const files=['image-catalog.js','qwen-accelerator.js','semantic-accelerator.js','engines/NOTICES.md','vision-panel.js','vision-panel.css','engines/registry.json','engines/README.md','.gitignore','.gitattributes','.nojekyll','LICENSE','README.md','THIRD_PARTY_NOTICES.md','index.html','startup.js','startup.css','app.js','app.css','catalog.js','manager.js','retrieval.js','panel.js','panel.css','CONNECT.md','connection.js','connection.css','bridge.html','bridge.js','providers.js','relay.mjs','package.json','package-lock.json'];
for (const dir of ['image-docs','inpaint','vision','vision/licenses','engines/js','engines/gpu','engines/scripts','scripts','tests','vendor','licenses','model-notices']) {
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    if(dir==='vision'&&entry.name==='licenses'&&entry.isDirectory())continue;
    const name=dir+'/'+entry.name;
    assert.ok(entry.isFile() && /^[\w.-]+$/.test(entry.name) && (name==='inpaint/LICENSE'||/\.(?:js|css|json|txt|mjs|md|py|wgsl)$/.test(entry.name)),name);
    files.push(name);
  }
}
for (const required of ['image-catalog.js','image-docs/NOTICES.en.md','image-docs/NOTICES.zh-TW.md','image-docs/PRINT.en.md','image-docs/PRINT.zh-TW.md','inpaint/LICENSE','inpaint/NOTICES.md','inpaint/inpaint.js','inpaint/repair.wgsl','engines/NOTICES.md','engines/js/ocr-accelerator.js','engines/js/translation-worker.js','qwen-accelerator.js','semantic-accelerator.js','model-notices/README.md','model-notices/wllama-MIT.txt','model-notices/tokenizers.txt','vision/accelerator.js','THIRD_PARTY_NOTICES.md','vision/NOTICES.md','vision/licenses/BiRefNet-MIT.txt','model-notices/ort-MIT.txt','model-notices/ort-ThirdPartyNotices.txt','licenses/Bricks4Agent-MIT.txt'])assert(files.includes(required),required);
const zip=new JSZip();
const date=new Date('2026-01-01T00:00:00Z');
const entries={};
for(const path of files.sort()){
  const bytes=fs.readFileSync(path);
  entries[path]=hash(bytes);
  zip.file(path,bytes,{date,createFolders:false});
}
const {version}=JSON.parse(fs.readFileSync('package.json'));
const pin=JSON.stringify({version,entries},null,2)+'\n';
zip.file('manifest.json',pin,{date});
const bytes=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:9}});
const checked=await JSZip.loadAsync(bytes,{checkCRC32:true});
assert.equal(await checked.file('manifest.json').async('string'),pin);
assert.equal(Object.keys(checked.files).length,files.length+1);
const dest='output/extracted-'+hash(bytes).slice(0,12);
for(const f of [...files,'manifest.json']){
  const actual=await checked.file(f).async('nodebuffer');
  if(f!=='manifest.json')assert.equal(hash(actual),entries[f],f);
  const target=dest+'/'+f;
  fs.mkdirSync(target.slice(0,target.lastIndexOf('/')),{recursive:true});
  fs.writeFileSync(target,actual);
}
for(const d of ['dist','downloads']){
  fs.mkdirSync(d,{recursive:true});
  fs.writeFileSync(d+'/Model4Agent.zip',bytes);
  fs.writeFileSync(d+'/Model4Agent.zip.sha256',hash(bytes)+'  Model4Agent.zip\n');
}
fs.writeFileSync('manifest.json',pin);
console.log({files:files.length+1,bytes:bytes.length,sha256:hash(bytes),dest});
