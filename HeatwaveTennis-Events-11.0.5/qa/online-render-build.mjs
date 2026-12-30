// Rebuild for a fresh local QA run. Keep existing evidence immutable.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const root='qa-output/m3/online-final/render';
const read=p=>readFileSync(p,'utf8').replaceAll('\r','');
const updated=read('src/present/court.ts'),landing=read('src/present/index.ts');
const source=updated
.replace(/  \/\/ r162 defers shader reflection[\s\S]+?  function prepare\(hero: number, idle = false\) \{/,'  function prepare(hero: number) {')
.replace(/    if \(!queuedShaders\) \{[\s\S]+?    return menuPrograms\.length === 0;/,[
  '    if (queuedShaders) return;',
  '    if (renderer.extensions.has("KHR_parallel_shader_compile")) renderer.compile(scene, camera);',
  '    queuedShaders = true;',
].join('\n'))
.replaceAll('    if (menuPrograms.length) menuPrograms.length = 0;\n','')
.replaceAll('    menuPrograms.length = 0;\n','');
const entry=landing.replace('    return court.prepare(frame.hero, true);','    court.prepare(frame.hero);\n    return true;');
assert(updated.includes('menuPrograms.push')&&!source.includes('menuPrograms')&&entry!==landing);
if(process.argv.includes('--check')){
  assert.equal(source,read(root+'/base/court.ts.txt'));
  assert.equal(entry,read(root+'/base/index.ts.txt'));
  assert.equal(landing,read(root+'/idle/index.ts.txt'));
  assert.equal(updated,read(root+'/idle/court.ts.txt').replace('    state = frame;\n    // Resolve at most one completed link','    state = frame;\n    if (menuPrograms.length) menuPrograms.length = 0;\n    // Resolve at most one completed link'));
  console.log('Matched original snapshots and early-entry cleanup');
  process.exit(0);
}
assert(!existsSync(root+'/base')&&!existsSync(root+'/idle'),'Existing QA packages are immutable. Use a clean QA workspace.');
mkdirSync(root,{recursive:true});
const builder=read('tools/build-server.mjs').replaceAll("from './","from '../../../../tools/").replace('  plugins: [',[
  '  plugins: [',
  '    { name:"qa-court", enforce:"pre", transform(code,id){',
  '      for(const key of ["court","index"])if(id.endsWith("/src/present/"+key+".ts"))return readFileSync(resolve(out,key+".ts.txt"),"utf8");',
  '    }},'
].join('\n'));
const helper=resolve(root,'online-render-builder.mjs');
writeFileSync(helper,builder.replace("values.out || 'dist-server'","values.out"));
for(const version of ['base','idle']){
 const out=resolve(root,version);
 mkdirSync(out,{recursive:true});
 writeFileSync(resolve(out,'court.ts.txt'),version==='base'?source:updated);
 writeFileSync(resolve(out,'index.ts.txt'),version==='base'?entry:landing);
 const child=spawnSync(process.execPath,[helper,'--out',out],{stdio:'inherit',windowsHide:true});
 assert.equal(child.status,0);
}
