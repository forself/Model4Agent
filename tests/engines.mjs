import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
// Capture the worker entry point in isolation under Node.
globalThis.self={};
const {languages,pivoted,translateUnits,verifyPack,pack}=await import('../engines/js/translation-engine.js');
assert.equal(typeof self.onmessage,'function');
delete globalThis.self;
import '../engines/js/glm-pack-info.js';
import '../engines/js/handwriting-pack-info.js';
import '../engines/js/uvdoc-pack.js';

process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const registry=JSON.parse(fs.readFileSync('engines/registry.json'));
const files=[...Object.values(registry.engines).flat(), ...registry.recipes];
assert.equal(Object.keys(registry.engines).length,7);
assert.deepEqual(files.sort(),['js','scripts'].flatMap(d=>fs.readdirSync('engines/'+d).map(f=>d+'/'+f)).sort());
for(const f of files) {
  assert.match(f,/^(?:js|scripts)\/[\w-]+\.(?:m?js|py)$/);
  if(f.endsWith('js'))execFileSync(process.execPath,['--check','engines/'+f]);
  if(f.startsWith('js/'))assert.doesNotMatch(fs.readFileSync('engines/'+f,'utf8'),/sendBeacon|XMLHttpRequest|localStorage|indexedDB|fetch\(\s*['"]https?:/);
}
const sources={'glm-ocr':globalThis.Pdf4AgentGlmPackInfo,'pp-ocr':globalThis.Pdf4AgentHandwritingPackInfo,translation:pack,uvdoc:globalThis.PdfUVPack};
for(const [id,info] of Object.entries(sources)){
  const item=registry.packs[id];
  assert.equal(item.sha256,info.sha256);
  if(info.bytes||info.size) assert.equal(item.bytes,info.bytes||info.size);
  assert.ok(item.url.endsWith('/'+item.name));
  if(process.env.PDF4AGENT_PACKS){
    const bytes=fs.readFileSync(process.env.PDF4AGENT_PACKS+'/'+item.name);
    assert.equal(bytes.length,item.bytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),item.sha256);
  }
}
assert.deepEqual(languages,['zh-Hant','en','ja']);
for(const a of languages)for(const b of languages)if(a!==b)assert.equal(pivoted(a,b),![a,b].includes('en'));
await assert.rejects(verifyPack(new Blob(['bad'])),/pack/);
await assert.rejects(translateUnits([],{source:'ja',target:'ja'}),/language/);
await assert.rejects(translateUnits([],{source:'ja',target:'en'}),/empty/);
const ac=new AbortController(); ac.abort();
await assert.rejects(verifyPack(null,{signal:ac.signal}),{name:'AbortError'});
console.log('PASS document inventory, archived pack pins, translation routes and early rejection');
