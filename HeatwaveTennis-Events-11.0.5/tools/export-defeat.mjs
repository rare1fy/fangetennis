import fs from 'node:fs';
import { buildSync } from 'esbuild';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const path = 'review-next/Spine/';
fs.mkdirSync(path, { recursive: true });
const mod = buildSync({
  stdin: {
    contents: "export * from './src/present/defeat';export * from './src/present/landmarks'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'cjs',
});
const api = {};
new Function('module', 'require', mod.outputFiles[0].text)(api, createRequire(import.meta.url));
const { makeDefeat, defeatPlayer, defeatNames, rigs } = api.exports;
const result = [];
for (const [i, rig] of rigs.entries()) {
  const name = path + 'player' + i;
  const sheet = i < 3 ? 'teamSun' : 'teamSea';
  fs.copyFileSync('src/assets/' + sheet + '.png', path + sheet + '.png');
  fs.writeFileSync(
    name + '.atlas',
    sheet +
      '.png\nsize: ' +
      (i < 3 ? '1860,845' : '1859,846') +
      '\nfilter: Linear,Linear\npma: false\nplayer' +
      i +
      '\nbounds: ' +
      (i % 3) * 620 +
      ',0,619,845\n',
  );
  fs.writeFileSync(name + '.json', JSON.stringify(makeDefeat(i, rig)));
  const doc = JSON.parse(fs.readFileSync(name + '.json', 'utf8'));
  const { mesh, animate } = defeatPlayer(doc);
  const pos = new Float32Array((mesh.uvs.length / 2) * 3);
  const tri = mesh.triangles;
  let min = Infinity,
    inv = 0,
    slip = 0,
    detail = [],
    motion = 0;
  const frames = 439;
  for (let n = 0; n < frames; n++) {
    const t = n / 60;
    const blink = animate(t, pos);
    assert(Number.isFinite(blink) && blink >= 0 && blink <= 1);
    for (let j = 0; j < pos.length; j += 3) {
      const u = mesh.uvs[(j / 3) * 2],
        v = mesh.uvs[(j / 3) * 2 + 1];
      assert(Number.isFinite(pos[j]) && Number.isFinite(pos[j + 1]));
      if (v > 0.86) slip = Math.max(slip, Math.abs(pos[j] - u * 619), Math.abs(pos[j + 1] - v * 845));
      motion = Math.max(motion, Math.abs(pos[j + 1] - v * 845));
    }
    for (let j = 0; j < tri.length; j += 3) {
      const a = tri[j] * 3,
        b = tri[j + 1] * 3,
        c = tri[j + 2] * 3;
      const area =
        (pos[b + 1] - pos[a + 1]) * (pos[c] - pos[a]) - (pos[c + 1] - pos[a + 1]) * (pos[b] - pos[a]);
      if (area < min) {
        min = area;
        detail = [t, Math.round(mesh.uvs[(a / 3) * 2] * 619), Math.round(mesh.uvs[(a / 3) * 2 + 1] * 845)];
      }
      if (area <= 0) inv++;
    }
  }
  result.push({ id: i, name: defeatNames[i], frames, min, detail, inv, slip, motion });
}
console.log(
  result.map((r) => [r.id, r.inv, r.min.toFixed(3), r.detail, r.slip.toFixed(3), r.motion.toFixed(1)]),
);
fs.writeFileSync('review-next/defeat-check.json', JSON.stringify(result, null, 2));
fs.writeFileSync(
  path + '说明.txt',
  'Spine 4.2 JSON / 立绘动作。按编号加载同名 .json 和 .atlas，保持两张大厅原始 PNG 与图集同目录。\n顺序播放 defeat 一次（2.5 秒），接 settle 循环（4.8 秒）。eyelids 骨骼位移的负 Y 值是大厅着色器的闭眼权重，独立播放器要挂接同类眼皮效果。\n' +
    defeatNames.map((n, i) => i + ' ' + n).join('\n'),
);
assert(result.every((r) => !r.inv && r.slip < 0.06 && r.motion > 12));
