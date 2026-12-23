import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { playerStems, playerIds, humanLook, humanStem } from '../src/present/squad.ts';

export const modelDir = fileURLToPath(new URL('../TennisV8/models/', import.meta.url));
export function roster(dir = modelDir) {
  const result = new Map(playerIds.map((id) => [id, playerStems[id]]));
  for (const id of playerIds) {
    const stem = humanStem(id);
    if (existsSync(join(dir, stem + '.glb'))) result.set(humanLook(id), stem);
  }
  return result;
}

export const looks = roster();
