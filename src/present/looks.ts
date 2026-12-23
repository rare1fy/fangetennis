import { hasLook } from './cast';
import { humanLook, isHuman, playerIds } from './squad';

// Keep the saved preference separate from the active asset. Missing variants
// stay dormant across saves until a build containing that model is installed.
const key = 'fangetennis.looks.1';
const preferred = [...playerIds];
interface Storage {
  readStore(key: string): string | null;
  writeStore(key: string, value: string): void;
}

export function choices(id: number) {
  const human = humanLook(id);
  return hasLook(human) ? [id, human] : [id];
}

export function lookName(look: number) {
  return isHuman(look) ? 'Q版人形' : '动物';
}

export function selectedLook(id: number) {
  const look = preferred[id];
  return look !== id && hasLook(look) ? look : id;
}

export function loadLooks(storage: Storage) {
  let saved: unknown;
  try {
    saved = JSON.parse(storage.readStore(key) ?? '[]');
  } catch {
    saved = [];
  }
  for (const id of playerIds) {
    const value = Array.isArray(saved) ? saved[id] : undefined;
    // New players see the chibi team. Respect explicit animal choices.
    const firstLaunch = Array.isArray(saved) && saved.length === 0;
    preferred[id] = firstLaunch || value === id + 6 || value === humanLook(id) ? humanLook(id) : id;
  }
}

export function setLook(storage: Storage, id: number, look: number) {
  if (preferred[id] === look || !playerIds.includes(id) || !choices(id).includes(look)) return false;
  preferred[id] = look;
  try {
    storage.writeStore(key, JSON.stringify(preferred));
  } catch {
    // The session choice still works when a host denies storage.
  }
  return true;
}

/** Full animal and human sheets share player-indexed slots. Also read the
 * original one-character sheet while the first chibi is being upgraded. */
export function lookTile(id: number, art: Record<string, CanvasImageSource>, head = false) {
  const chibi = isHuman(selectedLook(id)) && !!art.looks;
  const image = chibi ? art.looks : art.players;
  const width = (image as HTMLImageElement)?.width;
  const single = chibi && width === 1152 && (image as HTMLImageElement).height === 768;
  const scale = single ? 1 : (width || 2304) / 2304;
  const tile = (x: number, y: number) => ({
    image,
    x: x * scale,
    y: y * scale,
    size: (head ? 384 : 768) * scale,
  });
  if (single) return tile(head ? 768 : 0, 0);
  if (head) return tile(id * 384, 1536);
  return tile((id % 3) * 768, Math.floor(id / 3) * 768);
}
