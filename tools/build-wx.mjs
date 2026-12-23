import { looks } from './roster.mjs';
import { jerseyAsset, nativeJersey } from './jerseys.mjs';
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
    compileType: 'game',
    projectname: project.projectname || 'fangetennis',
    description: '热浪网球 · 热浪巡回赛',
    appid: process.env.WX_APPID?.trim() || project.appid || 'touristappid',
    libVersion: project.libVersion || '3.9.0',
    setting: { es6: false, enhance: false, minified: true, ...project.setting },
  }),
};

// A full set of skinned meshes can exceed a single native subpackage.
// Each initializer writes independent look IDs, in any load order.
const sizes = new Map();
for (const { name } of subpackages) {
  const image = source(name);
  const init =
    "'use strict';\nGameGlobal.__tennisCast=GameGlobal.__tennisCast||[];\nGameGlobal.__tennisJerseys=GameGlobal.__tennisJerseys||[];\n";
  files[name + '/game.js'] = init;
  files[name + '/' + name + '.png'] = image;
  sizes.set(name, image.length + init.length);
}
const records = JSON.parse(readFileSync(join(root, 'src/assets/cast.txt'), 'utf8'));
const chunks = [];
for (const id of looks.keys()) {
  if (!records[id]) throw Error('Missing packed outfit ' + id + '. Run npm run models before building.');
  const { extension, buffer } = await jerseyAsset(join(root, 'src/assets/jerseys', id + '.png'));
  const path = nativeJersey(id, extension),
    group = path.split('/')[0];
  const register = 'GameGlobal.__tennisJerseys[' + id + ']=' + JSON.stringify(path) + ';\n';
  files[path] = buffer;
  files[group + '/game.js'] += register;
  sizes.set(group, sizes.get(group) + buffer.length + register.length);
  chunks.push('GameGlobal.__tennisCast[' + id + ']=' + JSON.stringify(records[id]) + ';\n');
}
for (const data of chunks.sort((a, b) => b.length - a.length)) {
  const [group, size] = [...sizes].sort((a, b) => a[1] - b[1])[0];
  files[group + '/game.js'] += data;
  sizes.set(group, size + Buffer.byteLength(data));
}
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
