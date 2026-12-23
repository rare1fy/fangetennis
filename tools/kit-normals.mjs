import { Vector3 } from 'three';

// Hunyuan splits vertices at UV islands. Compute a common normal there,
// preserving sharp transitions at the jaw, cuffs, shoes and hair tips.
// Only change NORMAL. All rest points and all influence weights stay put.
export function polishNormals(g) {
  const { position, normal } = g.attributes,
    index = g.index.array;
  const byPoint = new Map(),
    vertex = [];
  for (let i = 0; i < position.count; i++) {
    const p = new Vector3().fromBufferAttribute(position, i);
    const key = p.toArray().join('/');
    if (!byPoint.has(key)) byPoint.set(key, { p, n: new Vector3(), near: new Set() });
    vertex.push(byPoint.get(key));
  }
  const u = new Vector3(),
    v = new Vector3(),
    face = new Vector3();
  for (let i = 0; i < index.length; i += 3) {
    const tri = [vertex[index[i]], vertex[index[i + 1]], vertex[index[i + 2]]];
    for (let j = 0; j < 3; j++) {
      const a = tri[j],
        b = tri[(j + 1) % 3],
        c = tri[(j + 2) % 3];
      u.subVectors(b.p, a.p);
      v.subVectors(c.p, a.p);
      face.crossVectors(u, v);
      if (face.lengthSq() < 1e-18) continue;
      const angle = Math.atan2(face.length(), u.dot(v));
      a.n.addScaledVector(face.normalize(), angle);
      a.near.add(b);
      a.near.add(c);
    }
  }
  for (const a of byPoint.values()) a.n.normalize();
  for (let pass = 0; pass < 2; pass++) {
    for (const a of byPoint.values()) {
      const dst = a.n.clone().multiplyScalar(3);
      for (const b of a.near) {
        const smooth = Math.max(0, (a.n.dot(b.n) - 0.48) / 0.52);
        dst.addScaledVector(b.n, smooth * smooth);
      }
      a.next = dst.normalize();
    }
    for (const a of byPoint.values()) a.n = a.next;
  }
  vertex.forEach(({ n }, i) => {
    if (n.lengthSq() > 0.9) normal.setXYZ(i, n.x, n.y, n.z);
  });
}
