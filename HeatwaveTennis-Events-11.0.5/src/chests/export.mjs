// Run from the project root with node src/chests/export.mjs [destination-directory].
import { build } from 'esbuild';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  AnimationClip,
  AnimationMixer,
  Color,
  Float32BufferAttribute,
  LoopOnce,
  MeshStandardMaterial,
  QuaternionKeyframeTrack,
  SRGBColorSpace,
  VectorKeyframeTrack,
} from 'three';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const out = resolve(process.argv[2] || '../output/Human11-Events/模型/宝箱/');
const dir = fileURLToPath(new URL('.', import.meta.url));
const bundle = await build({
  stdin: { resolveDir: dir, contents: "export * from './models.ts';export * from './motion.ts';" },
  format: 'esm',
  platform: 'node',
  bundle: true,
  write: false,
});
const {
  buildChest,
  chestSurface,
  action: pose,
  MAX_SWING,
  OPEN_MS,
} = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64')
);
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
await mkdir(out, { recursive: true });
const names = ['木质宝箱', '白银宝箱', '黄金宝箱'];
const results = [];
for (let tier = 1; tier <= 3; tier++) {
  const { root, hinge, base, barrel, latch } = buildChest(tier, chestSurface());
  // Bake authored colours into standard linear glTF vertex colours, independent of our runtime shader.
  const enamel = new MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.96 });
  enamel.name = root.name + 'Enamel';
  let triangles = 0;
  for (const mesh of [base, barrel, latch]) {
    const geo = mesh.geometry;
    const coat = geo.getAttribute('coat'),
      color = new Color(),
      rgb = [];
    for (let i = 0; i < coat.count; i++) {
      color.setRGB(coat.getX(i), coat.getY(i), coat.getZ(i), SRGBColorSpace);
      rgb.push(color.r, color.g, color.b);
    }
    geo.deleteAttribute('coat');
    geo.setAttribute('color', new Float32BufferAttribute(rgb, 3));
    mesh.material = enamel;
    triangles += geo.index.count / 3;
  }
  const times = [],
    lidKeys = [],
    shakeKeys = [],
    scaleKeys = [],
    positionKeys = [],
    latchKeys = [];
  for (let frame = 0; frame <= Math.round(OPEN_MS * 0.06); frame++) {
    const t = frame / 60;
    const { lifted, twist, squash, y, latchY, latchZ } = pose(t * 1000);
    const a = -MAX_SWING * lifted * 0.5,
      s = twist * 0.5;
    times.push(t);
    lidKeys.push(Math.sin(a), 0, 0, Math.cos(a));
    shakeKeys.push(0, 0, Math.sin(s), Math.cos(s));
    scaleKeys.push(1 + squash * 0.6, 1 - squash, 1 + squash * 0.42);
    positionKeys.push(0, y, 0);
    latchKeys.push(0, latchY, latchZ);
  }
  const open = new AnimationClip('Open', OPEN_MS / 1000, [
    new QuaternionKeyframeTrack('Hinge.quaternion', times, lidKeys),
    new QuaternionKeyframeTrack(root.name + '.quaternion', times, shakeKeys),
    new VectorKeyframeTrack(root.name + '.scale', times, scaleKeys),
    new VectorKeyframeTrack(root.name + '.position', times, positionKeys),
    new VectorKeyframeTrack('Latch.position', times, latchKeys),
  ]);
  const bytes = await new GLTFExporter().parseAsync(root, { binary: true, animations: [open] });
  const check = await new GLTFLoader().parseAsync(bytes, '');
  const pivot = check.scene.getObjectByName('Hinge');
  const bottom = check.scene.getObjectByName('ChestBody');
  assert(pivot && pivot.children[0].name === 'ChestLid' && bottom && check.animations.length === 1);
  const mixer = new AnimationMixer(check.scene);
  const action = mixer.clipAction(check.animations[0]);
  action.setLoop(LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  const clasp = check.scene.getObjectByName('Latch');
  const model = check.scene.getObjectByName(root.name);
  mixer.update(0.233);
  assert(model.scale.y < 0.88);
  mixer.update(0.217);
  assert(clasp.position.y > 0.11);
  mixer.update(0.4);
  assert(pivot.rotation.x < 0 && pivot.rotation.x > -0.09);
  mixer.update(1);
  assert(clasp.position.y < -0.27);
  assert(Math.abs(pivot.rotation.x + MAX_SWING) < 1e-5);
  assert(bottom.rotation.x === 0 && bottom.geometry.getAttribute('color') != null);
  assert(pivot.position.distanceTo(hinge.position) < 1e-5);
  const file = names[tier - 1] + '.glb';
  await writeFile(resolve(out, file), new Uint8Array(bytes));
  results.push({
    file,
    bytes: bytes.byteLength,
    triangles,
    animation: check.animations[0].name,
    duration: check.animations[0].duration,
  });
}
console.log(results);
await writeFile(
  resolve(out, '使用说明.txt'),
  [
    '热浪网球 · 木质、白银、黄金宝箱',
    '三个 GLB 各含 ChestBody 箱身、Hinge 后铰链、ChestLid 箱盖及 Latch 锁扣。Open 动画含落地挤压、摇晃锁扣、开缝及开盖回弹，时长 1.8 秒。使用单次播放并在末帧保持。',
    '游戏运行时通过同一套几何构造即时生成模型。GLB 使用标准材质与顶点色，以便其他软件导入，光照会随查看器变化。画面中的光芒、奖励卡、飘落星光属于游戏界面，未烘焙到模型。',
    ...results.map((r) => r.file + '    ' + r.triangles + ' 三角面    已重新导入并验证铰链动画'),
  ].join('\r\n'),
  'utf8',
);
