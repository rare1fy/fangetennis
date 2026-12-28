import { looks } from './roster.mjs';
import { jerseyAsset, nativeJersey } from './jerseys.mjs';
import { previewCast } from './preview.mjs';
import sharp from 'sharp';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';
import { loadEnv } from 'vite';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const { values } = parseArgs({ options: { out: { type: 'string' } } });
const out = values.out || join(root, 'dist-wx');
const projectFile = join(out, 'project.config.json');
const project = existsSync(projectFile) ? JSON.parse(readFileSync(projectFile, 'utf8')) : {};
const maxPack = 4 * 1048576;
const imageBudget = maxPack - 16384; // Leave room for the pack entry and metadata.
const images = new Map();
const music = new Map();
const rewarded = loadEnv('production', root, 'VITE_WX_REWARDED_ID').VITE_WX_REWARDED_ID?.trim() || '';
const json = (value) => JSON.stringify(value, null, 2) + '\n';

// Keep the first canvas for the runtime and the entire package free of page shims.
// The same image imports become native paths in src/platform/images.ts.
const bundle = await build({
  entryPoints: [join(root, 'src/main.ts')],
  format: 'iife',
  bundle: true,
  minify: true,
  write: false,
  target: 'es2015',
  loader: { '.wav': 'dataurl', '.jpg': 'empty', '.txt': 'empty' },
  plugins: [
    {
      name: 'wx-native-images',
      setup(context) {
        // The asset imports themselves are the manifest. The web build keeps Vite's URLs.
        context.onLoad({ filter: /\.png$/ }, ({ path }) => {
          const name = basename(path);
          if (images.has(name) && images.get(name) !== path) throw Error('Duplicate PNG name ' + name);
          images.set(name, path);
          return { contents: JSON.stringify(name), loader: 'json' };
        });
        // Move large BGM loops out of the 4 MiB main package into the startup club subpackage.
        context.onLoad({ filter: /[\\/]src[\\/]assets[\\/]sounds[\\/](lobby|battle|climax)\.wav$/ }, ({ path }) => {
          const name = basename(path, '.wav');
          music.set(name, path);
          return { contents: JSON.stringify('music:' + name), loader: 'json' };
        });
      },
    },
  ],
  define: {
    globalThis: 'GameGlobal',
    __ROOM_URL__: JSON.stringify(
      process.env.TENNIS_ROOM_URL?.trim() || 'wss://save.sanplay.asia/fangetennis/room',
    ),
    'import.meta.env.DEV': 'false',
    'import.meta.env.PROD': 'true',
    'import.meta.env.VITE_WX_REWARDED_ID': JSON.stringify(rewarded),
    'import.meta.hot': 'undefined',
    'import.meta.glob': 'undefined',
  },
  banner: {
    js: 'if (typeof self === "undefined") GameGlobal.self = GameGlobal;',
  },
});

// Old generated paths can still exist in a directly imported developer
// project. Exclude them from uploads without deleting any local files.
const ignore = [...(project.packOptions?.ignore || [])];
for (const value of [
  'blue/blue.png',
  'kits/kits.png',
  'players/players.png',
  'looks/looks.png',
  'book/book.png',
  'kits/12.png',
  'kits/12.jpg',
]) {
  if (existsSync(join(out, value)) && !ignore.some((entry) => entry.type === 'file' && entry.value === value))
    ignore.push({ type: 'file', value });
}
const files = {
  'game.js': bundle.outputFiles[0].contents,
  'project.config.json': json({
    ...project,
    packOptions: { ...project.packOptions, ignore },
    compileType: 'game',
    projectname: project.projectname || 'fangetennis',
    description: '热浪网球 · 热浪巡回赛',
    appid: process.env.WX_APPID?.trim() || project.appid || 'touristappid',
    libVersion: project.libVersion || '3.9.0',
    setting: { es6: false, enhance: false, minified: true, ...project.setting },
  }),
};

// Club installs the cast previews, wardrobe and image paths together.
const boot = 'club/game.js';
const subpackages = [];
function addPack(name) {
  subpackages.push({ name, root: name + '/' });
  files[name + '/game.js'] = "'use strict';\nGameGlobal.__tennisFull=GameGlobal.__tennisFull||[];\n";
}
addPack('club');
const records = JSON.parse(readFileSync(join(root, 'src/assets/cast.txt'), 'utf8'));
const paths = [];
for (const id of looks.keys()) {
  if (!records[id]) throw Error('Missing packed outfit ' + id + '. Run npm run models before building.');
  const { extension, buffer } = await jerseyAsset(join(root, 'src/assets/jerseys', id + '.png'));
  paths[id] = nativeJersey(id, extension);
  const group = paths[id].split('/')[0];
  if (!files[group + '/game.js']) addPack(group);
  files[paths[id]] = buffer;
}
const previews = await previewCast(records, (_, id) => {
  const group = paths[id].split('/')[0];
  files[group + '/game.js'] +=
    'GameGlobal.__tennisFull[' + id + ']=' + JSON.stringify(records[id].data) + ';\n';
  return group;
});
files[boot] += 'GameGlobal.__tennisJerseys=' + JSON.stringify(paths) + ';\n';
files[boot] += 'GameGlobal.__tennisCast=' + JSON.stringify(previews) + ';\n';

// Preserve the original PNG bytes whenever possible. Only oversized atlases
// need lossless horizontal strips, drawn at 1:1 on a native canvas at load time.
const sheets = {};
const strips = [];
for (const name of [...images.keys()].sort()) {
  const data = readFileSync(images.get(name));
  sheets[name] = [];
  if (data.length <= imageBudget) {
    strips.push({ name, index: 0, file: name, data });
    continue;
  }
  const { width, height } = await sharp(data).metadata();
  const rows = Math.ceil(height / Math.ceil(data.length / (3 * 1048576)));
  for (let top = 0, index = 0; top < height; top += rows, index++) {
    const part = await sharp(data)
      .extract({ left: 0, top, width, height: Math.min(rows, height - top) })
      .png()
      .toBuffer();
    strips.push({ name, index, file: name.slice(0, -4) + '-' + index + '.png', data: part });
  }
}
const bins = [];
for (const { name, index, file, data } of strips.sort((a, b) => b.data.length - a.data.length)) {
  let bin = bins.find((b) => b.free >= data.length);
  if (!bin) {
    bin = { name: 'art' + bins.length, free: imageBudget };
    bins.push(bin);
    addPack(bin.name);
  }
  if (data.length > bin.free) throw Error('Oversized PNG strip ' + file);
  bin.free -= data.length;
  const path = bin.name + '/' + file;
  if (files[path]) throw Error('Conflicting PNG path ' + path);
  sheets[name][index] = path;
  files[path] = data;
}
files[boot] += 'GameGlobal.__tennisImages=' + JSON.stringify(sheets) + ';\n';
const musicData = Object.fromEntries(
  [...music].sort(([a], [b]) => a.localeCompare(b)).map(([name, path]) => [
    name,
    'data:audio/wav;base64,' + readFileSync(path).toString('base64'),
  ]),
);
files[boot] += 'GameGlobal.__tennisMusic=' + JSON.stringify(musicData) + ';\n';
files['game.json'] = json({ deviceOrientation: 'portrait', showStatusBar: false, subpackages });
for (const [name, contents] of Object.entries(files)) {
  const path = join(out, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents);
}

// Measure the whole project on disk, including any developer-managed files.
// Do not erase imported projects or rewrite project.private.config.json.
function bytes(path) {
  const stat = statSync(path);
  if (!stat.isDirectory()) return stat.size;
  return readdirSync(path).reduce((sum, name) => sum + bytes(join(path, name)), 0);
}
const total = bytes(out);
const packs = subpackages.map(({ name }) => [name, bytes(join(out, name))]);
packs.unshift(['main', total - packs.reduce((sum, p) => sum + p[1], 0)]);
const mib = (bytes) => (bytes / 1048576).toFixed(2) + ' MiB';
for (const [name, size] of packs) {
  console.log('[wx]', name, mib(size));
  if (size >= maxPack) throw Error(name + ' exceeds 4 MiB');
}
console.log('[wx]', out, mib(total), images.size, 'PNGs, rewarded ID', rewarded ? 'configured' : 'unset');
const packaged = total - packs[0][1];
console.log('[wx] subpackages', mib(packaged), '(startup includes club and resident image packages)');
if (packaged > 30 * 1048576)
  console.warn(
    '[wx] Local verification only: subpackages exceed 30 MiB. Check the app quota and move assets to remote storage before release.',
  );
