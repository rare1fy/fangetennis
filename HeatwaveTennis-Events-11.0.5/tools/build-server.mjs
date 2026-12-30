import { build } from 'esbuild';
import { build as viteBuild } from 'vite';
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import sharp from 'sharp';
import { readFileSync, writeFileSync } from 'node:fs';
import { jerseyAsset, webAtlas } from './jerseys.mjs';
import { previewCast } from './preview.mjs';

const { values } = parseArgs({ options: { out: { type: 'string' } } });
const out = resolve(values.out || 'dist-server');
const assets = new Map();
const add = (bytes, extension) => {
  const name = createHash('sha256').update(bytes).digest('hex') + '.' + extension;
  assets.set(name, bytes);
  return './assets/' + name;
};
const moduleFor = (value) => 'export default ' + JSON.stringify(value) + ';';

// Keep the portable and studio builds fully embedded. Only this distribution
// replaces imports with relative, content-addressed URLs behind the same proxy.
const site = await viteBuild({
  mode: 'online',
  build: { outDir: out, write: false },
  plugins: [
    {
      name: 'tennis-stream',
      enforce: 'pre',
      async load(id) {
        const path = id.split('?')[0];
        if (/\/src\/assets\/cast\.txt$/.test(path)) {
          const cast = JSON.parse(readFileSync(path, 'utf8'));
          const preview = await previewCast(cast, (bytes) => add(bytes, 'mesh'));
          return moduleFor(JSON.stringify(preview));
        }
        if (/\/src\/assets\/jerseys\/\d+\.png$/.test(path)) {
          const { buffer, extension } = await jerseyAsset(path, true);
          return moduleFor(add(buffer, extension));
        }
        if (/\/src\/assets\/sounds\/(lobby|battle|climax)\.wav$/.test(path)) {
          return moduleFor(add(readFileSync(path), 'wav'));
        }
        if (!/\/src\/assets\/[^/]+\.png$/.test(path)) return;
        const bytes = readFileSync(path);
        // Keep the source size and alpha mask for canvas atlas coordinates.
        const webp = await sharp(bytes)
          .webp({ quality: 91, alphaQuality: 100, smartSubsample: true, effort: 5 })
          .toBuffer();
        if (path.endsWith('/splash.png'))
          return moduleFor('data:image/webp;base64,' + webp.toString('base64'));
        if (webp.length < bytes.length) return moduleFor(add(webp, 'webp'));
        const atlas = await webAtlas(bytes);
        return moduleFor(add(atlas.buffer, atlas.extension));
      },
    },
  ],
});
const html = site.output.find((file) => file.fileName === 'index.html').source;
const page = gzipSync(html, { level: 9 });
// Store just a bounded index and contiguous blobs. The server sends a range
// of this file for each URL, never decompressing the whole asset library.
const entries = [...assets].sort(([a], [b]) => a.localeCompare(b));
const index = Buffer.from(JSON.stringify(entries.map(([name, data]) => [name, data.length])) + '\n');
if (index.length > 16384 || !entries.length) throw Error('Invalid asset index');
const pack = Buffer.concat([index, ...entries.map(([, bytes]) => bytes)]);
await build({
  entryPoints: ['server/index.ts'],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'node22',
  outfile: resolve(out, 'tennis.cjs'),
  define: { 'process.env.WS_NO_BUFFER_UTIL': '"1"', 'process.env.WS_NO_UTF_8_VALIDATE': '"1"' },
});
writeFileSync(resolve(out, 'assets.pack'), pack);
writeFileSync(resolve(out, 'index.html.gz'), page);
console.log(
  'tennis.cjs + index.html.gz (%d bytes) + %d assets (%d bytes)',
  page.length,
  entries.length,
  pack.length,
);
