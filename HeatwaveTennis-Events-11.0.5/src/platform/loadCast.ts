import { installWardrobe } from '../present/detail';
import { selectedLook } from '../present/looks';
import { readJersey } from './jerseys';
import { mini } from './mini';
import { fetchAsset, loadPack, readPackBytes } from './stream';
import { installCast } from '../present/cast';
import data from '../assets/cast.txt?raw';
import kits from '../assets/kits.png';

async function fullMesh(path: string, id: number) {
  if (mini) {
    if (path.endsWith('.bin')) return new Uint8Array(await readPackBytes(path));
    await loadPack(path);
    const packed = (globalThis as typeof globalThis & { __tennisFull?: string[] }).__tennisFull?.[id];
    if (!packed) throw Error('缺少高清模型 ' + id);
    return packed;
  }
  return new Uint8Array(await (await fetchAsset(path)).arrayBuffer());
}

export async function loadCast(image?: CanvasImageSource) {
  if (!image) {
    const tex = new Image();
    tex.src = kits;
    await tex.decode();
    image = tex;
  }
  const wardrobe = installWardrobe(readJersey);
  installCast(
    (globalThis as typeof globalThis & { __tennisCast?: Parameters<typeof installCast>[0] }).__tennisCast ||
      data,
    image,
    fullMesh,
  );
  if (!mini && !kits.startsWith('./assets/')) await wardrobe.request(selectedLook(0)).ready;
}
