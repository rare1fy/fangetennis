// Run the shared browser probe from a private harness. Prefix the label
// with ctrl to compare the unshared opaque and partner hardware shaders.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const folder=resolve('qa-output/m3/night6/render');
await mkdir(folder,{recursive:true});
let code=await readFile('qa/m3-render.mjs','utf8');
function patch(from,to) {
  assert.ok(code.includes(from), 'Update QA hook '+from);
  code=code.replace(from,to);
}
patch("'./m3-long.mjs'",JSON.stringify(pathToFileURL(resolve('qa/m3-long.mjs')).href));
patch("resolve('qa-output/m3/render')","resolve('qa-output/m3/night6/render')");
patch("if (id.endsWith('/src/main.ts')) {",`if (id.endsWith('/src/present/court.ts') && label.startsWith('ctrl')) {
          assert(code.includes('const shareLayers ='));
          code=code.replace('const shareLayers =','const shareLayers = false &&');
        }
        if (id.endsWith('/src/main.ts')) {`);
patch('ts:performance.now(),gap:elapsed','ts:performance.now(),time:game.time,h:game.hitstop,age:game.ball.age,mix:game.ball.mix,gap:elapsed');
patch("name === 'solo' && cold","pages.length === 1 && cold");
patch("cold ? 12 : 7","cold ? 10 : 7");
patch("\n      g.startFusionPractice(43);","\n      window.framesQA=[];g.startFusionPractice(43);");
patch("await sleep(2450);","if(!cold)await sleep(2450);");
patch("await measure([a], 'fusion', 8);","await measure([a], 'fusion', 7);");
const file=resolve(folder,'night6-solo.mjs');
await writeFile(file,code);
await import(pathToFileURL(file).href);
