
import assert from 'node:assert/strict';

// Non-shipping candidate. Run only inside the Vite QA transform.
// Retain the current game as the control and fail on stale hooks.
export function trialCourt(src) {
  src=src.replaceAll('\r','');
  const attach=(find,replacement)=>{
    assert(src.includes(find), 'Stale trial hook '+find);
    src=src.replace(find,()=>replacement);
  };
  attach('import { grandstand }','import { rallyFaces } from "../../qa/m311-render-faces";\nimport { grandstand }');
  attach('const crowd = grandstand(scene, fans, choiceSeed);',
    'const crowd = grandstand(scene, fans, choiceSeed);\n  const faces = software ? rallyFaces() : undefined;\n  const activePlayers: Athlete[] = [];');
  attach('cullDeck?.(lens);','cullDeck?.(lens);\n    if (faces && compact) faces.select(lens, activePlayers);');
  attach('const { shot, swingTime, ground, leap, landing, diveDir, push } = rallyPose',
    'if (faces) activePlayers[side] = m;\n      const { shot, swingTime, ground, leap, landing, diveDir, push } = rallyPose');
  attach('warmPartner();\n    } finally {','warmPartner();\n    } finally {\n      faces?.restore();');
  attach('function resetPlayers() {','function resetPlayers() {\n    activePlayers.length = 0;');
  return src;
}

export function useTrial(code){
  if(process.argv.includes('--base-faces'))return code;
  const hook='transform(code, id) {';
  assert(code.includes(hook));
  return code.replace(hook,()=>hook+' if (id.endsWith("/src/present/court.ts"))code=('+trialCourt.toString()+')(code);')
     .replaceAll('/src/present/courtFaces.ts','/qa/m311-render-faces.ts');
}
