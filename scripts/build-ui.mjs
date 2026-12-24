// Rebuild only from the public Bricks4Agent barrel and its published CSS.
// The Bricks4Agent sources are needed only to refresh the vendored runtime.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';

const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);
const pin = '4bedb0b9cd8443a9666b8565d7e87f34af1d1be8';
const lock = 'vendor/sources.json';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
if (process.argv.includes('--check')) {
  const record = JSON.parse(fs.readFileSync(lock, 'utf8'));
  if (record.bricks.commit !== pin)
    throw Error('Unexpected source version');
  for (const [file, hash] of Object.entries(record.files)) {
    if (digest(fs.readFileSync(file)) !== hash) throw Error('Unexpected content in ' + file);
  }
  console.log('Verified ' + Object.keys(record.files).length + ' local UI resources and licenses');
  process.exit(0);
}

const require = createRequire(import.meta.url);
const bricks = path.resolve(process.env.BRICKS4AGENT || '../Bricks4Agent');
const ui = path.join(bricks, 'packages/javascript/browser/ui_components');
const esbuild = require(require.resolve('esbuild', { paths: [root] }));
if (esbuild.version !== '0.28.2') throw Error('Require esbuild 0.28.2');
const git = (...args) => execFileSync('git', ['-C', bricks, ...args], {encoding:'utf8'}).trim();
if (git('rev-parse','HEAD') !== pin || git('status','--porcelain','--','packages/javascript/browser/ui_components'))
  throw Error('Require clean Bricks4Agent UI at ' + pin);

const components = ['BasicButton','TextInput','TextArea','Dropdown','FileInput','Progress','Icon','NativeDialog','Link','Locale'];
const files = {};
function output(file, data) {
  files[file] = digest(data);
  if (fs.existsSync(file) && digest(fs.readFileSync(file)) === files[file]) return;
  fs.mkdirSync(path.dirname(file), {recursive:true});
  fs.writeFileSync(file, data);
}
for(const [dest,name] of [['Bricks4Agent-MIT.txt','LICENSE'],['Apache-2.0.txt','licenses/Apache-2.0.txt']]){
  if(git('status','--porcelain','--',name)) throw Error('Modified upstream notice');
  output('licenses/'+dest,fs.readFileSync(path.join(bricks,name)));
}
for(const f of ['esbuild-MIT.txt','Pdf4Agent-MIT.txt'])output('licenses/'+f,fs.readFileSync('licenses/'+f));
for (const [name, src] of Object.entries({
  'palette':'palette.css', 'theme':'theme.css',
  'buttons':'common/BasicButton/BasicButton.theme.css'
})) output('vendor/' + name + '.css', fs.readFileSync(path.join(ui,src)));

const names = components.join(',');
const compiled = await esbuild.build({
  absWorkingDir:ui, bundle:true, platform:'browser', format:'iife', target:'es2022',
  treeShaking:true, logLevel:'error', charset:'utf8', write:false, minify:true, keepNames:true,
  legalComments:'inline', metafile:true, define:{'import.meta.url':'document.baseURI'},
  stdin:{sourcefile:'public.mjs',resolveDir:ui, contents:'import {' + names + '} from "./index.js";globalThis.ModelBricks=Object.freeze({' + names + '});'},
  banner:{js:'/*! Bricks4Agent ' + pin + ' via public ui_components/index.js. See THIRD_PARTY_NOTICES.md */'},
  plugins:[{
    name:'public-ui',
    setup(build) {
      build.onResolve({filter:/^\.\.?\//}, args => {
        const target = path.resolve(args.resolveDir, args.path.split('?')[0]);
        if (!target.startsWith(ui + path.sep)) throw Error('Unexpected import ' + args.path);
        return {path:target, sideEffects:target===path.join(ui,'index.js') || target.endsWith('locale.js')};
      });
    }
  }]
});
const sources = Object.keys(Object.values(compiled.metafile.outputs)[0].inputs)
  .filter(s => s !== 'public.mjs').sort();
if (sources.some(s => s.startsWith('vendor/'))) throw Error('Unused vendor source included');
for (const component of components) {
  if (!sources.some(src => component==='Locale'?src==='i18n/index.js':src.endsWith('/' + component + '.js'))) throw Error('Missing ' + component);
}
output('vendor/bricks.js',compiled.outputFiles[0].contents);
const record = {
  bricks:{repository:'https://github.com/forself/Bricks4Agent',commit:pin,components,sources},
  esbuild:esbuild.version,files
};
fs.writeFileSync(lock, JSON.stringify(record,null,2) + '\n');
console.log('Built ' + components.length + ' Bricks4Agent components with ' + Object.keys(files).length + ' files.');

