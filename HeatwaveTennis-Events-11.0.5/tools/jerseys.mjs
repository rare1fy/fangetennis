import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

// Browser builds already decode WebP. Keep native subpackage names intact,
// and compare encoded sizes before replacing any full-resolution PNG.
export async function webAtlas(buffer) {
  const webp = await sharp(buffer).webp({ lossless: true, effort: 4 }).toBuffer();
  return webp.length < buffer.length
    ? { buffer: webp, extension: 'webp', mime: 'image/webp' }
    : { buffer, extension: 'png', mime: 'image/png' };
}

// Keep small, flat-colour kits lossless. Dense painted maps retain their
// original resolution and full chroma detail in both distribution builds.
export async function jerseyAsset(path, web = false) {
  const buffer = await readFile(path);
  if (buffer.length <= 1.35 * 1048576)
    return web ? webAtlas(buffer) : { buffer, extension: 'png', mime: 'image/png' };
  const jpeg = await sharp(buffer)
    .jpeg({ quality: 94, mozjpeg: true, chromaSubsampling: '4:4:4' })
    .toBuffer();
  return { buffer: jpeg, extension: 'jpg', mime: 'image/jpeg' };
}

// The default human has its own pack, so the first draw need not download
// the six animals along with that player's high resolution shirt.
export const nativeJersey = (id, extension) => {
  const group = id < 6 ? 'kits' : ['blue', 'book', 'prize', 'defeat', 'looks', 'players'][id - 12];
  if (!group) throw Error('Unknown outfit ' + id);
  return group + '/' + id + '.' + extension;
};
