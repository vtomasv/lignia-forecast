import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const workshop = resolve(root, 'public/workshop');
const output = process.argv[2] ? resolve(process.argv[2]) : resolve(root,'dist/LignIA_Taller_CMPC.html');
const read = path => readFile(resolve(workshop,path),'utf8');
const result = await build({
  root,configFile:false,publicDir:false,logLevel:'error',
  build:{write:false,minify:false,lib:{entry:resolve(workshop,'workshop.mjs'),formats:['iife'],name:'LigniaWorkshop'}}
});
const chunk = (Array.isArray(result)?result[0]:result).output.find(part => part.type==='chunk');
if(!chunk) throw new Error('No se generó el código del taller.');
const [template,css,vega,vl,vegaLicense,vlLicense]=await Promise.all([
  read('index.html'),read('workshop.css'),read('vendor/vega.min.js'),read('vendor/vega-lite.min.js'),
  read('vendor/LICENSE-vega.txt'),read('vendor/LICENSE-vega-lite.txt')
]);
const inline=code=>'<script>'+code.replace(/^\s*\/\/# sourceMappingURL=.*$/gm,'').replace(/<\/script/gi,'<\\/script')+'</script>';
const html=template.replace('<link rel="stylesheet" href="./workshop.css">',()=>'<style>'+css+'</style>')
  .replace('<script src="./vendor/vega.min.js"></script>',()=>inline('/* Vega 5.25.0\n'+vegaLicense+'*/\n'+vega))
  .replace('<script src="./vendor/vega-lite.min.js"></script>',()=>inline('/* Vega-Lite 5.8.0\n'+vlLicense+'*/\n'+vl))
  .replace('<script type="module" src="./workshop.mjs"></script>',()=>inline(chunk.code));
if(/<(?:script[^>]*\bsrc=|link[^>]*\brel="stylesheet")/i.test(html)) throw new Error('Quedan recursos externos de ejecución.');
await mkdir(dirname(output),{recursive:true});
await writeFile(output,html);
console.log(output);
