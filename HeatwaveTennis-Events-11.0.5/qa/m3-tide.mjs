// Transparent store icon rendered with the court model and its real shader.
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
const dir = 'qa-output/m3/render';
await mkdir(dir, { recursive: true });
const { outputFiles } = await build({
  stdin: {
    loader: 'ts',
    resolveDir: process.cwd(),
    contents: `
import * as T from 'three';
import { racketModel } from './src/present/rackets/design';
const gl=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
gl.setSize(512,512); document.body.style.margin='0'; document.body.append(gl.domElement);
const scene=new T.Scene(),camera=new T.OrthographicCamera(-.25,.25,.25,-.25,.1,10);
camera.position.z=1;
const m=racketModel(5,'racket-tide');
m.rotation.set(-.18,.2,-.694);
scene.add(m); m.updateMatrixWorld();
const bounds=new T.Box3().setFromObject(m,true);
m.position.sub(bounds.getCenter(new T.Vector3()));
gl.render(scene,camera);
`,
  },
  bundle: true,
  write: false,
});
const browser = await chromium.launch({ channel: 'msedge' });
try {
  const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
  page.on('pageerror', (e) => {
    throw e;
  });
  await page.addScriptTag({ content: outputFiles[0].text });
  await page.screenshot({ path: dir + '/racket-tide.png', omitBackground: true });
} finally {
  await browser.close();
}
