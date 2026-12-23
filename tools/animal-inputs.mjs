// Generate the orthographic inputs directly from our original six A-pose rigs.
// Keep intermediate views out of the game. Use the same frame for transfer.
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
const dir = process.argv[2];
if (!dir) throw Error('Provide a working directory outside the project');
await mkdir(dir, { recursive: true });
const js = await build({
  stdin: {
    contents: `
import * as T from 'three';
import { athlete } from './src/present/athletes';
import { playerLights } from './src/present/showcase';
window.source={T,athlete,playerLights}
`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  minify: true,
  define: { 'import.meta.hot': 'undefined' },
});
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});
try {
  const page = await browser.newPage({ offline: true });
  await page.addScriptTag({ content: js.outputFiles[0].text });
  await page.evaluate(() => {
    const { T, athlete, playerLights } = window.source;
    const scene = new T.Scene(),
      gl = new T.WebGLRenderer({ alpha: true, preserveDrawingBuffer: true, antialias: true });
    gl.setSize(2048, 2048);
    playerLights(scene);
    const camera = new T.OrthographicCamera(-1.95, 1.95, 1.95, -1.95, 0.01, 100);
    camera.position.set(0, 1.79, 10);
    window.plate = (i) => {
      const m = athlete(i, i, true);
      scene.add(m);
      for (const side of [-1, 1]) {
        const l = side === -1 ? 'R' : 'L';
        m.parts['Arm' + l].rotation.z = side * 0.81;
        m.parts['Hip' + l].rotation.z = side * 0.152;
        m.parts['Shoe' + l].rotation.z = -side * 0.152;
      }
      m.parts.Racket.visible = false;
      m.parts.Tail.scale.setScalar(0.001);
      function snap(angle = 0) {
        m.rotation.y = angle;
        gl.render(scene, camera);
        return gl.domElement.toDataURL().split(',')[1];
      }
      const files = { input: snap() };
      m.skin.material = new T.MeshBasicMaterial({ vertexColors: true });
      for (let j = 0; j < 4; j++) files['view' + j] = snap((-Math.PI * j) / 2);
      m.rotation.y = 0;
      m.updateMatrixWorld(true);
      const pos = [],
        pt = new T.Vector3();
      for (let j = 0; j < m.skin.geometry.attributes.position.count; j++) {
        m.skin.getVertexPosition(j, pt);
        pos.push(pt.x, pt.y, pt.z);
      }
      scene.remove(m);
      return { files, pose: pos };
    };
  });
  for (let i = 0; i < 6; i++) {
    const { files, pose } = await page.evaluate((i) => window.plate(i), i);
    for (const [k, v] of Object.entries(files)) {
      const img = sharp(Buffer.from(v, 'base64'));
      await img
        .resize(k === 'input' ? 728 : 2048)
        .png({ compressionLevel: 6 })
        .toFile(join(dir, i + (k === 'input' ? '' : '-' + k) + '.png'));
    }
    await writeFile(join(dir, i + '.pose'), new Uint8Array(new Float32Array(pose).buffer));
  }
} finally {
  await browser.close();
}
