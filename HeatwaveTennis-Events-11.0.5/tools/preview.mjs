import { MeshoptSimplifier } from 'meshoptimizer';
import { deflateRawSync, inflateRawSync } from 'node:zlib';

// Simplification picks existing vertices. Copy all packed attributes verbatim,
// including UV islands, weights, normals and joint indices. The full stream is
// the exact deflate block from cast.txt, never a re-exported mesh.
export async function previewCast(records, publish) {
  await MeshoptSimplifier.ready;
  return records.map((src, id) => {
    if (!src || id === 12) return src; // First launch always shows the original Ember.
    const packed = Buffer.from(src.data, 'base64');
    const bytes = inflateRawSync(packed);
    const old = new Uint16Array(bytes.buffer, bytes.byteOffset, src.faces * 3);
    const xyz = new Uint16Array(bytes.buffer, bytes.byteOffset + old.byteLength, src.count * 3);
    const [indices] = MeshoptSimplifier.simplify(
      new Uint32Array(old),
      new Float32Array(xyz),
      3,
      (id < 6 ? 2000 : 3800) * 3,
      0.008,
    );
    const [mapping, count] = MeshoptSimplifier.compactMesh(indices);
    const parts = [Buffer.from(Uint16Array.from(indices).buffer)];
    let start = old.byteLength;
    for (const stride of [6, src.uv ? 4 : 0, 3, 4, 4, src.color ? 3 : 0]) {
      if (!stride) continue;
      const part = Buffer.alloc(count * stride);
      for (let i = 0; i < src.count; i++) {
        const to = mapping[i];
        if (to < count) bytes.copy(part, to * stride, start + i * stride, start + (i + 1) * stride);
      }
      parts.push(part);
      start += src.count * stride;
    }
    if (start !== bytes.length || indices.some((i) => i >= count)) throw Error('Invalid preview ' + id);
    return {
      ...src,
      count,
      faces: indices.length / 3,
      data: deflateRawSync(Buffer.concat(parts), { level: 9 }).toString('base64'),
      detail: { count: src.count, faces: src.faces, path: publish(packed, id) },
    };
  });
}
