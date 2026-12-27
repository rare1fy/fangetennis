// From project root: node src/islands/export.mjs [destination]
import { build } from 'esbuild';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as T from 'three';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const out = resolve(process.argv[2] ?? '../output/Human11-Events/模型/海岛/');
const { outputFiles } = await build({
  stdin: {
    contents: `
export {makeIsland} from './landmarks';export {toyMaterial} from './model';
export {cay,boat} from './sea';export {level,laurel} from './index';
`,
    loader: 'ts',
    resolveDir: fileURLToPath(new URL('.', import.meta.url)),
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
});
const { makeIsland, toyMaterial, cay, boat, level, laurel } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const source = toyMaterial();
const records = [];
await mkdir(out, { recursive: true });
async function exportAsset(id, title, obj, updates = [], period = 0) {
  const tracks = [];
  const names = [];
  let triangles = 0;
  obj.name = id;
  const surface = new T.MeshStandardMaterial({
    name: 'Enamel',
    roughness: 0.41,
    metalness: 0.06,
    vertexColors: true,
  });
  obj.traverse((node) => {
    names.push(node.name);
    if (!node.isMesh) return;
    const g = node.geometry,
      tint = g.attributes.tint;
    const rgb = [],
      color = new T.Color();
    for (let i = 0; i < tint.count; i++) {
      color.setRGB(tint.getX(i), tint.getY(i), tint.getZ(i), T.SRGBColorSpace);
      rgb.push(color.r, color.g, color.b);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    g.deleteAttribute('tint');
    node.material = surface;
    triangles += g.index.count / 3;
  });
  const sample = (t) => updates.forEach((fn) => fn(t));
  sample(0);
  if (period) {
    obj.traverse((n) => {
      const count = Math.ceil(period * 30),
        times = [],
        qs = [],
        scales = [],
        pos = [];
      for (let frame = 0; frame <= count; frame++) {
        const t = (period * frame) / count;
        sample(t);
        times.push(t);
        qs.push(...n.quaternion.toArray());
        pos.push(...n.position.toArray());
        scales.push(...n.scale.toArray());
      }
      if (qs.some((v, i) => Math.abs(qs[i % 4] - v) > 1e-6))
        tracks.push(new T.QuaternionKeyframeTrack(n.name + '.quaternion', times, qs).optimize());
      if (scales.some((v, i) => Math.abs(scales[i % 3] - v) > 1e-6))
        tracks.push(new T.VectorKeyframeTrack(n.name + '.scale', times, scales).optimize());
      if (pos.some((v, i) => Math.abs(pos[i % 3] - v) > 1e-6))
        tracks.push(new T.VectorKeyframeTrack(n.name + '.position', times, pos).optimize());
      sample(0);
    });
  }
  obj.scale.setScalar(0.01);
  obj.updateMatrixWorld(true);
  const clips = tracks.length ? [new T.AnimationClip('Idle', period, tracks)] : [];
  const buffer = await new GLTFExporter().parseAsync(obj, { binary: true, animations: clips });
  const check = await new GLTFLoader().parseAsync(buffer, '');
  assert.equal(check.animations.length, clips.length);
  for (const name of names) assert(check.scene.getObjectByName(name));
  let actual = 0;
  check.scene.traverse((node) => {
    if (node.isMesh) {
      const g = node.geometry;
      assert(g.attributes.color);
      assert(g.attributes.position.array.every(Number.isFinite));
      actual += g.index.count / 3;
    }
  });
  assert.equal(actual, triangles);
  if (tracks.length) {
    const mixer = new T.AnimationMixer(check.scene);
    mixer.clipAction(check.animations[0]).play();
    mixer.update(period * 0.25);
    sample(period * 0.25);
    for (const name of names) {
      const a = obj.getObjectByName(name),
        b = check.scene.getObjectByName(name);
      assert(a.position.distanceTo(b.position) < 0.12 && Math.abs(a.quaternion.dot(b.quaternion)) > 0.9999);
    }
  }
  const file = title + '.glb';
  await writeFile(resolve(out, file), Buffer.from(buffer));
  records.push([file, triangles, tracks.length ? 'Idle' : '静态', buffer.byteLength]);
}
for (let i = 0; i < 7; i++) {
  const { group, updates } = makeIsland(i, source);
  const name = ['熔岩岛', '雷霆岛', '冰晶岛', '风铃岛', '幻影岛', '星辉岛', '冠军场'][i];
  const phase = [1 / Math.PI, 1 / 2.5, 1 / 1.3, 1 / 0.54, 1 / 0.68, 10, 10][i];
  await exportAsset('Island' + (i + 1), '0' + (i + 1) + '-' + name, group, updates, Math.PI * 2 * phase);
}
await exportAsset('PalmKey', '装饰-椰树礁', cay(source));
await exportAsset('FishingBoat', '装饰-渔船', boat(source, true));
await exportAsset('Speedboat', '装饰-快艇', boat(source));
for (let i = 0; i < 3; i++) {
  await exportAsset('Platform' + i, '关卡-' + ['未通关', '通过', '选中'][i], level(source, i));
}
await exportAsset('Laurel', '关卡-馆主桂冠', laurel(source));
console.table(records);
await writeFile(
  resolve(out, '模型说明.md'),
  `# 海岛巡回赛 · 模型
与游戏共享几何构造，所有文件为独立 GLB。单位采用每 100 个游戏设计单位对应 1 米，Y 轴向上，海平面为高度 0，渔船及快艇朝向 -Z。导入后切换到材质预览或渲染视图查看顶点色。海面、波纹、地图航线、天气粒子与 UI 在运行时绘制，不包含在单体模型里。
岛屿的 Court 节点是岛基与球场，Landmark 是主题物件。Blades 和 Swirl 各有独立旋转轴心。带 Idle 的七个模型按运行时运动采样可循环动画。游戏使用风格化光照，导出版本使用标准 glTF 材质和 COLOR_0，外部查看器中的光泽和阴影取决于场景灯光。\n\n|文件|三角面|动画|字节|\n|---|---:|---|---:|\n` +
    records.map((r) => '|' + r.join('|') + '|').join('\n'),
);
