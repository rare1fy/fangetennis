// Bake the menu cards, splash and model sheets from the same weights and poses
// as the live court. All graphics stay local, including the offline browser.
import { looks } from './roster.mjs';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const root = fileURLToPath(new URL('../', import.meta.url));
const { values } = parseArgs({ options: { out: { type: 'string' }, quick: { type: 'boolean' } } });
const dest = values.out ? resolve(values.out) : join(root, 'src/assets');
const refs = values.out ? dest : join(root, 'TennisV8/art');
await mkdir(dest, { recursive: true });
const script = await build({
  stdin: {
    contents: `
import * as T from 'three';
import {fabric} from './src/present/detail';
import {installCast} from './src/present/cast';
import { athlete,sampleAthlete,groundFeet } from './src/present/athletes';
import { prepareBackdrop } from './src/ui/backdrop';
import { playerLights } from './src/present/showcase';
window.rigs={T,fabric,installCast,athlete,sampleAthlete,groundFeet,prepareBackdrop,playerLights};
`,
    resolveDir: root,
  },
  bundle: true,
  write: false,
  minify: true,
  define: { 'import.meta.hot': 'undefined' },
});
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-background-networking'],
});
try {
  const page = await browser.newPage({ offline: true });
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.error(msg.text().slice(0, 400));
  });
  await page.addScriptTag({ content: script.outputFiles[0].text });
  await page
    .evaluate(
      async ({ images, quick, cast, ids }) => {
        const { T, athlete, sampleAthlete, groundFeet, prepareBackdrop, playerLights } = window.rigs;
        const canvas = (width, height) => Object.assign(document.createElement('canvas'), { width, height });
        const ctx = (w, h) => {
          const g = canvas(w, h).getContext('2d');
          g.imageSmoothingQuality = 'high';
          return g;
        };
        const art = {};
        for (const [k, v] of Object.entries(images)) {
          const image = (art[k] = new Image());
          image.src = v;
          await image.decode();
        }
        window.rigs.installCast(cast, art.kits);
        prepareBackdrop(art, canvas);
        const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
        const resolution = quick ? 576 : 1536;
        renderer.setSize(resolution, resolution);
        const scene = new T.Scene();
        playerLights(scene);
        const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
        const models = [];
        for (const i of ids) models[i] = athlete(i % 6, i);
        models.forEach((m, i) => (m.skin.material.map = window.rigs.fabric(art[i])));
        function render(i, clip, u, angle = 0) {
          const m = models[i],
            head = clip === 'Heads',
            sheet = clip === 'Sheet';
          scene.add(m);
          sampleAthlete(m, sheet ? 'Portrait' : clip, u, u);
          m.rotation.y += angle;
          m.parts.Racket.visible = !(head || sheet);
          if (sheet) {
            for (const j of ['L', 'R']) {
              m.parts['Arm' + j].rotation.set(-0.1, 0, j === 'L' ? 0.62 : -0.62);
              m.parts['Elbow' + j].rotation.set(-0.24, 0, 0);
              m.parts['Wrist' + j].rotation.set(0, 0, 0);
              const stance = j === 'L' ? 0.095 : -0.095;
              m.parts['Hip' + j].rotation.set(0, 0, stance);
              m.parts['Knee' + j].rotation.set(0, 0, 0);
              m.parts['Shoe' + j].rotation.set(0, 0, -stance);
            }
            for (const j of ['Head', 'Spine', 'Pelvis', 'Base']) m.parts[j].rotation.set(0, 0, 0);
            m.position.set(0, 0, 0);
            groundFeet(m);
          }
          m.updateMatrixWorld(true);
          const bb = new T.Box3().setFromObject(m.skin, true);
          if (m.parts.Racket.visible) bb.expandByObject(m.parts.Racket, true);
          const center = bb.getCenter(new T.Vector3()),
            size = bb.getSize(new T.Vector3());
          const span = head ? 1.97 : sheet ? 3.95 : Math.max(size.x, size.y) * 1.105;
          if (head) center.copy(m.parts.Head.localToWorld(new T.Vector3(0, 0.674, 0)));
          else if (sheet) center.set(0, 1.73, 0);
          else if (clip === 'Portrait') {
            center.y = span * 0.445;
            center.x = Math.min(0.035, Math.max(center.x, bb.max.x - span * 0.46));
          }
          camera.position.copy(center);
          camera.position.z += 15;
          camera.zoom = 2 / span;
          camera.updateProjectionMatrix();
          renderer.render(scene, camera);
          scene.remove(m);
          return renderer.domElement;
        }
        function decal(g, img, x, y, d, stroke = 3) {
          g.save();
          g.translate(x, y);
          const mask = ctx(d, d);
          mask.drawImage(img, 0, 0, d, d);
          mask.globalCompositeOperation = 'source-in';
          mask.fillStyle = '#101638';
          mask.fillRect(0, 0, d, d);
          g.drawImage(mask.canvas, 0, stroke * 2);
          for (let i = 0; i < 12; i++)
            g.drawImage(
              mask.canvas,
              stroke * Math.sin((i * Math.PI) / 6),
              stroke * Math.cos((i * Math.PI) / 6),
            );
          g.drawImage(img, 0, 0, d, d);
          g.restore();
        }
        const outputs = (window.outputs = {});
        for (const [name, clip, u] of [
          ['players', 'Portrait', 0],
          ['prize', 'Victory', 0.33],
          ['defeat', 'Defeat', 0.5],
        ]) {
          const mul = name === 'players' ? 1.5 : 1;
          const g = ctx(1536 * mul, (name === 'players' ? 1280 : 1024) * mul);
          g.scale(mul, mul);
          for (let i = 0; i < 6; i++) {
            decal(g, render(i, clip, u), (i % 3) * 512, Math.floor(i / 3) * 512, 512);
            if (name === 'players') g.drawImage(render(i, 'Heads', 0), 256 * i, 1024, 256, 256);
          }
          outputs[name] = g.canvas;
        }
        {
          const g = ctx(2304, 1920);
          g.scale(1.5, 1.5);
          for (const id of ids) {
            if (id < 12) continue;
            const i = id % 6;
            decal(g, render(id, 'Portrait', 0), (i % 3) * 512, Math.floor(i / 3) * 512, 512);
            g.drawImage(render(id, 'Heads', 0), 256 * i, 1024, 256, 256);
          }
          outputs.looks = g.canvas;
        }
        if (quick) {
          for (const [key, angle] of [
            ['rear', Math.PI],
            ['side', -Math.PI / 2],
            ['front', 0],
          ]) {
            const g = ctx(1536, Math.ceil(ids.length / 3) * 486);
            for (const [i, id] of ids.entries())
              g.drawImage(render(id, 'Sheet', 0, angle), (i % 3) * 512, Math.floor(i / 3) * 486, 480, 480);
            outputs[key] = g.canvas;
          }
          const g = ctx(5 * 400, ids.length * 400);
          for (const [i, id] of ids.entries()) {
            for (const [k, clip] of ['Drive', 'Sprint', 'Backhand', 'Serve', 'Dive'].entries())
              g.drawImage(render(id, clip, 0.46, k === 1 ? Math.PI : 0), k * 400, i * 400, 400, 400);
          }
          outputs.actions = g.canvas;
        }
        if (!quick)
          for (const i of ids) {
            const g = ctx(3072, 1024);
            g.scale(1024 / 600, 1024 / 600);
            const bg = g.createLinearGradient(0, 0, 0, 600);
            bg.addColorStop(0, '#163772');
            bg.addColorStop(1, '#1596dc');
            g.fillStyle = bg;
            g.fillRect(0, 0, 1800, 600);
            for (let j = 0; j < 3; j++) {
              g.fillStyle = '#09256473';
              g.beginPath();
              g.ellipse(600 * j + 300, 565, 181, 19, 0, 0, Math.PI * 2);
              g.fill();
              g.drawImage(render(i, 'Sheet', 0, (-j * Math.PI) / 2), j * 600, 0, 600, 600);
            }
            outputs[i] = g.canvas;
          }
        const poster = ctx(900, 1600);
        poster.drawImage(art.blue, 0, 0, 900, 1600);
        const sky = poster.createRadialGradient(459, 883, 12, 450, 867, 800);
        sky.addColorStop(0, '#fffcd4');
        sky.addColorStop(0.31, '#ecffffb8');
        sky.addColorStop(0.92, '#00aaff00');
        poster.fillStyle = sky;
        poster.fillRect(0, 0, 900, 1600);
        for (let k = 0; k < 36; k++) {
          poster.save();
          poster.translate(447, 846);
          poster.rotate((k * Math.PI) / 18);
          poster.fillStyle = k % 2 ? '#ffffff32' : '#0577fc30';
          poster.beginPath();
          poster.moveTo(0, 0);
          poster.lineTo(-14, 1100);
          poster.lineTo(70, 1100);
          poster.fill();
          poster.restore();
        }
        poster.drawImage(art.club, 238, 137, 427, 218, 63, 26, 774, 395);
        function actor(i, clip, u, x, y, d, angle, turn) {
          poster.save();
          poster.translate(x, y);
          poster.rotate(angle);
          const outfit = models[i + 12] ? i + 12 : i;
          decal(poster, render(outfit, clip, u, turn), -d / 2, -d / 2, d, 4);
          poster.restore();
        }
        actor(1, 'Victory', 0.28, 246, 612, 462, -0.28, 0.17);
        actor(2, 'Portrait', 0.53, 698, 539, 409, 0.23, -0.21);
        poster.fillStyle = '#00368089';
        poster.beginPath();
        poster.ellipse(486, 1331, 327, 46, 0, 0, Math.PI * 2);
        poster.fill();
        actor(0, 'Drive', 0.49, 441, 978, 809, -0.19, 0.13);
        poster.save();
        poster.translate(147, 1193);
        poster.rotate(-0.75);
        for (const s of [119, 78, 44]) {
          const tail = poster.createLinearGradient(0, 0, 300, 0);
          tail.addColorStop(0, s === 119 ? '#ffe14c' : 'white');
          tail.addColorStop(1, '#fffdd500');
          poster.fillStyle = tail;
          poster.beginPath();
          poster.moveTo(0, -s);
          poster.quadraticCurveTo(140, -s, 347, 55);
          poster.quadraticCurveTo(179, 32, 0, s);
          poster.fill();
        }
        const ball = poster.createRadialGradient(-48, -54, 5, 0, 0, 118);
        ball.addColorStop(0, '#ffffb6');
        ball.addColorStop(0.47, '#f3ff09');
        ball.addColorStop(0.84, '#c3e300');
        ball.addColorStop(1, '#85b408');
        poster.beginPath();
        poster.arc(0, 0, 113, 0, Math.PI * 2);
        poster.fillStyle = ball;
        poster.fill();
        poster.clip();
        poster.strokeStyle = '#fff';
        poster.lineWidth = 13;
        for (const j of [1, -1]) {
          poster.beginPath();
          poster.arc(0, j * 163, 125, 0, Math.PI * 2);
          poster.stroke();
        }
        poster.restore();
        outputs.splash = poster.canvas;
        return models.filter(Boolean).map((m) => {
          let tris = 0;
          m.traverse((obj) => {
            if (obj.isMesh) tris += obj.geometry.index.count / 3;
          });
          return tris;
        });
      },
      {
        ids: [...looks.keys()],
        images: Object.fromEntries(
          await Promise.all(
            ['blue', 'club', 'kits', ...looks.keys()].map(async (n) => {
              const file = join(root, 'src/assets', typeof n === 'number' ? 'jerseys' : '', n + '.png');
              return [n, 'data:image/png;base64,' + (await readFile(file)).toString('base64')];
            }),
          ),
        ),
        quick: values.quick,
        cast: await readFile(join(root, 'src/assets/cast.txt'), 'utf8'),
      },
    )
    .then((tris) => console.log('triangles', tris));
  for (const key of await page.evaluate(() => Object.keys(window.outputs))) {
    const png = await page.evaluate((k) => window.outputs[k].toDataURL().split(',')[1], key);
    const bytes = Buffer.from(png, 'base64');
    const out = /^\d+$/.test(key) ? refs : dest;
    await mkdir(out, { recursive: true });
    await writeFile(
      join(out, (Number(key) >= 12 ? looks.get(Number(key)) + 'Model' : key) + '.png'),
      values.quick
        ? bytes
        : /^\d+$/.test(key)
          ? await sharp(bytes).removeAlpha().png({ compressionLevel: 9 }).toBuffer()
          : await sharp(bytes).png({ palette: true, effort: 7, dither: 0.22 }).toBuffer(),
    );
    console.log(key);
  }
} finally {
  await browser.close();
}
