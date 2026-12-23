import { installWardrobe } from '../present/detail';
import { selectedLook } from '../present/looks';
import { readJersey } from './jerseys';
import { installCast } from '../present/cast';
import data from '../assets/cast.txt?raw';
import kits from '../assets/kits.png';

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
  );
  await wardrobe.request(selectedLook(0)).ready;
}
