import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const before = 'const courtAthlete = (id: number, opaque = true) => athlete(id, opaque, software, shareLayers);';
const batched = [
  'const courtAthlete = (id: number, opaque = true) => {',
  '    const model = athlete(id, opaque, software, shareLayers);',
  '    if (opaque) batchCourtSkin(model);',
  '    return model;',
  '  };'
].join('\n');

// The paired build is only for alternating fixed frames and image diffs.
// Real rooms use exactly one set of resources and no mesh toggle.
export function withBatches(code,paired=false){
  const hook='transform(code, id) {';
  assert(code.includes(hook));
  const off=process.argv.includes('--base-skin');
  let src=readFileSync('src/present/court.ts','utf8').replaceAll('\r','');
  const actual='import { batchCourtSkin } from "./courtSkin";\n';
  src=src.replace("if (opaque && groupSkin) batchCourtSkin(model);", "if (opaque) batchCourtSkin(model);").replace(actual,'').replace(batched,before);
  assert(src.includes(before));
  if(!off){
    src='import { batchCourtSkin } from "./courtSkin";\n'+src.replace(before,batched);
  }
  const linked='if(id.endsWith("/src/present/court.ts"))code='+JSON.stringify(src)+';';
  const dual=paired?'if(id.endsWith("/src/present/courtSkin.ts"))return code.replace("root.remove(...parts);",'+JSON.stringify([
    'for(const p of parts)p.visible=false;',
    '(window.qaPairs??=[]).push({batch,parts});',
    'window.switchSkin=(legacy)=>{',
    'for(const pair of window.qaPairs){',
    '  pair.batch.visible=!legacy;',
    '  for(const part of pair.parts)part.visible=legacy;',
    '}};',
  ].join('\n'))+');':'';
  return code.replace(hook,()=>hook+linked+dual);
}
