import {build} from 'esbuild';
import {gzipSync} from 'node:zlib';
import {writeFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {withBatches} from './m312-render-patch.mjs';
const out={};
for(const label of ['on','off']){
  if(label==='off')process.argv.push('--base-skin');
  const generated=withBatches('transform(code, id) {return code;}');
  const instrument=Function('return ({'+generated+'})')().transform;
  const path=resolve('src/present/court.ts').replaceAll('\\','/');
  const src=instrument('',path);
  const {outputFiles}=await build({stdin:{contents:src,loader:'ts',resolveDir:dirname(path)},target:'es2020',format:'esm',platform:'browser',bundle:true,write:false,minify:true});
  out[label]={raw:outputFiles[0].contents.byteLength,gzip:gzipSync(outputFiles[0].contents).byteLength};
}
console.log(out);
writeFileSync('qa-output/m3/night10/render/bundle.json',JSON.stringify(out,null,2));
