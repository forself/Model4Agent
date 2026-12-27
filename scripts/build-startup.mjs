// Bundle the standalone UI only. Hosts keep their original API files and
// the public Bricks runtime stays independently pinned in vendor/sources.json.
import {build} from 'esbuild';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url));
const groups={
  js:['image-catalog.js','catalog.js','manager.js','panel.js','providers.js','connection.js','vision/vision.js','vision-panel.js','app.js'],
  css:['vendor/theme.css','vendor/buttons.css','panel.css','connection.css','vision-panel.css','app.css']
};
for(const [kind,files] of Object.entries(groups)){
  const contents=files.map(file=>kind==='js'?'import "./'+file+'";':'@import "./'+file+'";').join('\n');
  const name='startup.'+kind;
  const compiled=await build({
    absWorkingDir:root,stdin:{contents,resolveDir:root,loader:kind},outfile:name,
    write:false,metafile:true,bundle:true,minify:true,legalComments:'inline',
    target:'es2022',charset:'utf8',logLevel:'error'
  });
  assert.equal(compiled.outputFiles.length,1);
  const included=Object.keys(compiled.metafile.inputs).filter(s=>s!=='<stdin>').sort();
  assert.deepEqual(included,[...files,...(kind==='css'?['vendor/palette.css']:[])].sort());
  const bytes=Buffer.from(compiled.outputFiles[0].contents);
  const target=new URL('../'+name,import.meta.url);
  if(process.argv.includes('--check'))assert.ok(readFileSync(target).equals(bytes),'Run npm run build:startup to refresh '+name);
  else writeFileSync(target,bytes);
  console.log(name,bytes.length,'bytes ·',included.length,'verified inputs');
}
