// From project root: node src/present/rackets/export.mjs
import { build } from 'esbuild';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as T from 'three';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const target = resolve(process.argv[2] ?? '../output/Human11-Events/模型/球拍');
await mkdir(target, { recursive: true });
const { outputFiles } = await build({
  stdin: {
    contents: `
export {gearSets} from './src/equipment/gear';
export {racketModel} from './src/present/rackets/design';
`,
    loader: 'ts',
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
});
const { gearSets, racketModel } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);
globalThis.FileReader = class {
  async readAsArrayBuffer(b) {
    this.result = await b.arrayBuffer();
    this.onloadend();
  }
};
const rows = [];
for (let i = 0; i < 10; i++) {
  const source = racketModel(i),
    g = source.geometry;
  const tint = g.attributes.tint,
    color = new T.Color(),
    rgb = [];
  for (let j = 0; j < tint.count; j++) {
    color.setRGB(tint.getX(j), tint.getY(j), tint.getZ(j), T.SRGBColorSpace);
    rgb.push(color.r, color.g, color.b);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  g.deleteAttribute('tint');
  const asset = new T.Mesh(
    g,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.07, side: T.DoubleSide }),
  );
  asset.name = source.name;
  asset.userData = {
    theme: i,
    pivot: 'Racket',
    gripRadius: 0.0129,
    faceCenter: [0, 0.31, 0],
    axis: '+Y',
    front: '+Z',
  };
  const center = new T.Object3D();
  center.name = 'StringCenter';
  center.position.y = 0.31;
  asset.add(center);
  const buffer = await new GLTFExporter().parseAsync(asset, { binary: true });
  const check = await new GLTFLoader().parseAsync(buffer, '');
  const root = check.scene.getObjectByName(asset.name);
  assert(root && root.geometry && root.geometry.attributes.color);
  assert.equal(root.geometry.index.count, g.index.count);
  assert(root.geometry.attributes.position.array.every(Number.isFinite));
  assert(Math.abs(root.getObjectByName('StringCenter').position.y - 0.31) < 1e-6);
  const box = new T.Box3().setFromObject(root);
  assert(Math.abs(box.min.y + 0.059) < 0.002 && box.max.y > 0.42 && box.max.y < 0.51);
  const file = String(i + 1).padStart(2, '0') + '-' + gearSets[i] + '.glb';
  await writeFile(resolve(target, file), Buffer.from(buffer));
  rows.push([file, g.index.count / 3, buffer.byteLength]);
}
console.table(rows);
await writeFile(
  resolve(target, '球拍说明.md'),
  `# 球拍模型
每套一件，精良、稀有和史诗共用几何。单位为米，握柄轴心位于原点，沿 +Y 指向拍头，拍面法线 +Z，StringCenter 位于 (0, 0.31, 0)。与 Vinyl42 对接时挂在 Racket 节点下，局部位置和旋转清零，缩放为 1。隐藏旧球拍子物件，保留原握拍节点和击球判定。

模型为双面标准 glTF 材质，颜色保存在 COLOR_0。游戏内着色与品质特效在 src/present/rackets 中实现。GLB 只包含球拍实体和拍面中心定位点。关闭动效时仅显示实体。

|模型|三角面|字节|
|---|---:|---:|
` +
    rows.map((r) => '|' + r.join('|') + '|').join('\n') +
    '\n',
);
