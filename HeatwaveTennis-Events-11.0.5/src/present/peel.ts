import * as T from "three";

// Solid lobes: curled tips, a cream inner rib, a cut stem and a darker outer skin.
// All four lobes share one indexed mesh and one material.
export function bananaPeel() {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const color = new T.Color();
  function add(x: number, y: number, z: number, hex: number) {
    positions.push(x, y, z);
    color.setHex(hex);
    colors.push(color.r, color.g, color.b);
  }
  function connect(start: number, count: number) {
    for (let j = 0; j < count; j++) {
      const a = start + j,
        b = start + ((j + 1) % count);
      indices.push(a, a + count, b, b, a + count, b + count);
    }
  }
  for (let i = 0; i < 4; i++) {
    const begin = indices.length;
    const a = (i * Math.PI) / 2 + 0.31,
      c = Math.cos(a),
      s = Math.sin(a);
    for (let j = 0; j <= 9; j++) {
      const t = j / 9,
        r = 0.05 + t * (i === 3 ? 0.66 : 0.81);
      const h = 0.074 + 0.25 * (1 - t) ** 4 + (i % 2 ? 0.19 : 0.27) * t ** 6;
      const w = 0.024 + 0.17 * Math.sin(Math.PI * (0.09 + t * 0.91)) ** 0.7;
      const offset = 0.13 * Math.sin(t * Math.PI);
      const start = positions.length / 3;
      for (let k = 0; k < 6; k++) {
        const d = offset + [-1, 0, 1, 1, 0, -1][k] * w;
        add(
          c * r - s * d,
          h + [0.055, 0, 0.055, -0.005, -0.057, -0.005][k],
          s * r + c * d,
          j === 9 ? 0x86411a : k === 1 ? 0xfff5a3 : k < 3 ? 0xffdd18 : k === 4 ? 0xffb309 : 0xe58506,
        );
      }
      if (j) connect(start - 6, 6);
      if (j === 9) for (let k = 1; k < 5; k++) indices.push(start, start + k, start + k + 1);
    }
    for (let j = begin; j < indices.length; j += 3)
      [indices[j], indices[j + 1]] = [indices[j + 1], indices[j]];
  }
  for (const [y, r, x, hex] of [
    [0.06, 0.16, 0, 0xb76507],
    [0.26, 0.19, 0, 0xffb008],
    [0.52, 0.12, 0.05, 0xffec37],
    [0.79, 0.09, 0.18, 0xffd829],
    [0.83, 0.106, 0.2, 0x764122],
    [0.91, 0.089, 0.24, 0x522e19],
    [0.92, 0, 0.24, 0x804527],
  ]) {
    const start = positions.length / 3;
    for (let j = 0; j < 8; j++)
      add(x + r * Math.cos((j * Math.PI) / 4), y, r * Math.sin((j * Math.PI) / 4), hex);
    if (y > 0.06) connect(start - 8, 8);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.71, side: T.DoubleSide }),
  );
  mesh.name = "Banana peel";
  mesh.visible = false;
  return mesh;
}
