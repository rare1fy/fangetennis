// Runtime geometry is generated from the final artist GLBs. Local UVs and
// textures in those files stay at source resolution, independent of game LOD.
import { deflateRawSync } from 'node:zlib';
import { writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { readMesh } from './mesh-io.mjs';

import { roster } from './roster.mjs';
export { looks } from './roster.mjs';

// Some tiny edges are shorter than one position quantization step. Omit
// collapsed triangles from the runtime index only. Keep the full GLB intact.
function packedIndices(indices, xyz) {
  const out = new Uint16Array(indices.length);
  let count = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3,
      b = indices[i + 1] * 3,
      c = indices[i + 2] * 3;
    const ux = xyz[b] - xyz[a],
      uy = xyz[b + 1] - xyz[a + 1],
      uz = xyz[b + 2] - xyz[a + 2];
    const vx = xyz[c] - xyz[a],
      vy = xyz[c + 1] - xyz[a + 1],
      vz = xyz[c + 2] - xyz[a + 2];
    if (uy * vz === uz * vy && uz * vx === ux * vz && ux * vy === uy * vx) continue;
    out[count++] = indices[i];
    out[count++] = indices[i + 1];
    out[count++] = indices[i + 2];
  }
  return out.subarray(0, count);
}

export async function packCast(dir, dest, looks = roster(dir)) {
  const jerseys = join(dest, 'jerseys');
  await mkdir(jerseys, { recursive: true });
  const files = [],
    images = [];
  for (const [id, name] of looks.entries()) {
    const { g, bones, body, texture } = readMesh(join(dir, name + '.glb'));
    const { position, normal, uv, color, skinIndex, skinWeight } = g.attributes;
    const count = position.count;
    if (count >= 65536) throw Error(name + ' needs 32bit indices');
    if (!texture || !uv) throw Error('Missing albedo or UVs for ' + name);
    let box;
    {
      const { width, height } = await sharp(texture).metadata();
      const detail = await sharp(texture)
        .resize({ width: 2048, withoutEnlargement: true })
        .removeAlpha()
        .png({ compressionLevel: 9 })
        .toBuffer();
      await writeFile(join(jerseys, id + '.png'), detail);
      console.log(name, width + 'x' + height, 'detail bytes', detail.length);
      // The top 1152 rows hold the six double-width animal maps. Reserve
      // fixed slots for the Q line below so sparse releases keep the same UVs.
      const animal = id < 6,
        slot = id % 6;
      const size = animal ? [768, 384] : [680, 448];
      const left = (slot % (animal ? 2 : 3)) * size[0];
      const top = animal ? Math.floor(slot / 2) * 384 : 1152 + Math.floor(slot / 3) * 448;
      box = [left + 4, top + 4, size[0] - 8, size[1] - 8];
      images.push({
        left,
        top,
        input: await sharp(texture)
          .resize(box[2], box[3], { fit: 'fill' })
          .extend({ left: 4, right: 4, top: 4, bottom: 4, extendWith: 'copy' })
          .png()
          .toBuffer(),
      });
    }
    const parts = [];
    function add(a) {
      parts.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength));
    }
    const xyz = Uint16Array.from(position.array, (v) => 32768 + Math.round(v * 7000));
    const indices = packedIndices(g.index.array, xyz);
    add(indices);
    add(xyz);
    if (uv) add(Uint16Array.from(uv.array, (v) => Math.max(0, Math.min(65535, Math.round(v * 65535)))));
    add(Int8Array.from(normal.array, (v) => Math.round(v * 127)));
    add(Uint8Array.from(skinIndex.array));
    const weights = new Uint8Array(4 * count);
    for (let i = 0; i < count; i++) {
      let sum = 0,
        total = 0;
      for (let k = 0; k < 4; k++) {
        sum += skinWeight.getComponent(i, k);
        const next = k === 3 ? 255 : Math.min(255, Math.round(sum * 255));
        weights[4 * i + k] = next - total;
        total = next;
      }
      if (Math.abs(sum - 1) > 0.0001) throw Error(name + ' invalid skin ' + i);
    }
    add(weights);
    if (color) add(Uint8Array.from(color.array, (v) => Math.round(v * 255)));
    const data = deflateRawSync(Buffer.concat(parts), { level: 9 }).toString('base64');
    files[id] = {
      count,
      faces: indices.length / 3,
      joints: bones.map((b) => b.translation ?? [0, 0, 0]),
      uv: box,
      color: !!color,
      body,
      data,
    };
  }
  const raw = JSON.stringify(files);
  await writeFile(join(dest, 'cast.txt'), raw);
  await sharp({ create: { width: 2048, height: 2048, channels: 3, background: '#ffffff' } })
    .composite(images)
    .png({ palette: true, dither: 0.24, effort: 8 })
    .toFile(join(dest, 'kits.png'));
  console.log('cast bytes', raw.length);
}
