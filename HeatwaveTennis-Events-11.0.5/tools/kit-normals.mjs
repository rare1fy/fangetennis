import { Vector3 } from 'three';

// Fair the actual rest surface, not just the lighting. The reverse step
// compensates for shrinkage, especially in the cuffs, chin and short limbs.
// The second pass through the exporter must never relax the mesh again.
function fairSurface(points, vertices, index) {
  const triangles = [];
  const edge = new Vector3(),
    cross = new Vector3();

  for (let i = 0; i < index.length; i += 3) {
    const a = vertices[index[i]],
      b = vertices[index[i + 1]],
      c = vertices[index[i + 2]];
    a.near.add(b).add(c);
    b.near.add(c).add(a);
    c.near.add(a).add(b);
    const original = new Vector3().subVectors(b.p, a.p).cross(edge.subVectors(c.p, a.p));
    triangles.push({ a, b, c, original });
  }
  for (const a of points) {
    a.rest = a.p.clone();
    a.delta = new Vector3();
    // Keep the contact plane fixed. Narrow features get a smaller step.
    a.strength = Math.min(1, Math.max(0, (a.p.y - 0.04) / 0.08));
    a.ring = [...a.near].map((b) => ({ b, weight: Math.max(0.003, b.p.distanceTo(a.p)) ** -0.65 }));
    const total = a.ring.reduce((sum, e) => sum + e.weight, 0);
    for (const e of a.ring) e.weight /= total;
  }
  for (let pass = 0; pass < 14; pass++) {
    const step = pass % 2 ? -0.42 : 0.61;
    for (const a of points) {
      a.delta.set(0, 0, 0);
      for (const { b, weight } of a.ring) a.delta.addScaledVector(edge.subVectors(b.p, a.p), weight);
    }
    for (const a of points) a.p.addScaledVector(a.delta, step * a.strength);
  }

  // Keep fabric stripes and hair borders from slipping along the surface.
  for (const a of points) {
    a.p.sub(a.rest);
    const along = a.p.dot(a.baseNormal);
    const slide =
      a.rest.y < 1.6 ? 0.065 : a.rest.z > 0.29 && a.rest.y < 2.31 && Math.abs(a.rest.x) < 0.4 ? 0.87 : 0.16;
    a.p.multiplyScalar(slide).addScaledVector(a.baseNormal, along * (1 - slide));
    a.p.add(a.rest);
  }
  // Project high-frequency bumps onto the local tangent planes. Opposing
  // normals at clothing folds and deep seams do not share a plane.
  for (let pass = 0; pass < 6; pass++) {
    for (const a of points) a.n.set(0, 0, 0);
    for (const { a, b, c } of triangles) {
      cross.subVectors(b.p, a.p).cross(edge.subVectors(c.p, a.p)).normalize();
      a.n.add(cross);
      b.n.add(cross);
      c.n.add(cross);
    }
    for (const a of points) a.n.normalize();
    for (const a of points) {
      let shift = 0;
      for (const { b, weight } of a.ring) {
        const alignment = Math.max(0, a.n.dot(b.n));
        shift += edge.subVectors(b.p, a.p).dot(cross.addVectors(a.n, b.n)) * weight * 0.5 * alignment ** 2;
      }
      a.delta.copy(a.n).multiplyScalar(shift * a.strength);
    }
    for (const a of points) a.p.addScaledVector(a.delta, 0.57);
  }
  for (const a of points) a.p.sub(a.rest).clampLength(0, 0.02).add(a.rest);
  // Protect sliver triangles at the UV seams and under the brim. Limit
  // displacement locally instead of disconnecting the shared edge.
  for (let k = 0; k < 30; k++) {
    let safe = true;
    for (const { a, b, c, original } of triangles) {
      cross.subVectors(b.p, a.p).cross(edge.subVectors(c.p, a.p));
      if (cross.dot(original) >= 0.18 * original.lengthSq()) continue;
      for (const v of [a, b, c]) v.p.lerp(v.rest, 0.55);
      safe = false;
    }
    if (safe) return;
  }
  throw Error('Cannot preserve triangle winding while smoothing');
}

// Hunyuan duplicates vertices along UV boundaries. Move those copies as
// one point while preserving each UV, joint index and influence weight.
export function polishNormals(g, body) {
  const { position, normal } = g.attributes,
    index = g.index.array;
  const byPoint = new Map(),
    vertex = [];
  for (let i = 0; i < position.count; i++) {
    const p = new Vector3().fromBufferAttribute(position, i);
    const key = p.toArray().join('/');
    if (!byPoint.has(key)) byPoint.set(key, { p, n: new Vector3(), near: new Set() });
    const a = byPoint.get(key);
    if (body?.stance && !body.surfaceVersion && !a.baseNormal)
      a.baseNormal = new Vector3().fromBufferAttribute(normal, i).normalize();
    vertex.push(a);
  }
  if (body?.stance && !body.surfaceVersion) {
    fairSurface([...byPoint.values()], vertex, index);
    vertex.forEach(({ p, n }, i) => {
      position.setXYZ(i, p.x, p.y, p.z);
      p.fromBufferAttribute(position, i);
      n.set(0, 0, 0);
    });
    body.surfaceVersion = 1;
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
  for (let pass = 0; pass < (body?.stance ? 4 : 2); pass++) {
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
