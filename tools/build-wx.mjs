import { looks } from './roster.mjs';
import { jerseyAsset, nativeJersey } from './jerseys.mjs';
import { previewCast } from './preview.mjs';
import sharp from 'sharp';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const { values } = parseArgs({ options: { out: { type: 'string' } } });
const out = values.out || join(root, 'dist-wx');
const projectFile = join(out, 'project.config.json');
const project = existsSync(projectFile) ? JSON.parse(readFileSync(projectFile, 'utf8')) : {};
const subpackages = ['kits', 'looks', 'players', 'club', 'blue', 'book', 'prize', 'defeat'].map((name) => ({
  name,
  root: name + '/',
}));
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const source = (name) => readFileSync(join(root, 'src/assets', name + '.png'));

// Keep the first canvas for the runtime and the entire package free of page shims.
// The same image imports become native paths in src/platform/images.ts.
const bundle = await build({
  entryPoints: [join(root, 'src/main.ts')],
  format: 'iife',
  bundle: true,
  minify: true,
  write: false,
  target: 'es2015',
  loader: { '.wav': 'dataurl', '.jpg': 'empty', '.png': 'empty', '.txt': 'empty' },
  define: {
    globalThis: 'GameGlobal',
    __ROOM_URL__: JSON.stringify(
      process.env.TENNIS_ROOM_URL?.trim() || 'wss://save.sanplay.asia/fangetennis/room',
    ),
    'import.meta.env.DEV': 'false',
    'import.meta.env.PROD': 'true',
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
  'game.json': json({
    deviceOrientation: 'portrait',
    showStatusBar: false,
    subpackages,
  }),
  'splash.png': source('splash'),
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

// Only one subpackage blocks startup. It contains the lobby/court sheets,
// shared atlas, small skinned previews and all paths needed by the loaders.
const boot = 'club/game.js';
for (const { name } of subpackages) {
  files[name + '/game.js'] = "'use strict';\nGameGlobal.__tennisFull=GameGlobal.__tennisFull||[];\n";
  const group = name === 'prize' || name === 'defeat' ? name : 'club';
  const bytes = source(name);
  files[group + '/' + name + '.png'] =
    name === 'club' || name === 'blue'
      ? await sharp(bytes).png({ palette: true, quality: 98, dither: 0.15 }).toBuffer()
      : bytes;
}
const records = JSON.parse(readFileSync(join(root, 'src/assets/cast.txt'), 'utf8'));
const paths = [];
for (const id of looks.keys()) {
  if (!records[id]) throw Error('Missing packed outfit ' + id + '. Run npm run models before building.');
  const { extension, buffer } = await jerseyAsset(join(root, 'src/assets/jerseys', id + '.png'));
  paths[id] = nativeJersey(id, extension);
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
  if (size >= 4 * 1048576) throw Error(name + ' exceeds 4 MiB');
}
console.log('[wx] dist-wx', mib(total));
console.log('[wx] launch (main + club)', mib(packs[0][1] + bytes(join(out, 'club'))));
