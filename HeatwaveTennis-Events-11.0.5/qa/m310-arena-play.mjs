import { buildSync } from 'esbuild';
import { execFileSync } from 'node:child_process';
const output = process.argv[2] || 'after';
if (!/^[a-z0-9_-]+$/.test(output)) throw Error('Bad output name');
const b = buildSync({ entryPoints: ['qa/m310-arena-play.ts'], write: false, bundle: true, platform: 'node',
  define:{'import.meta.env.DEV':'true', 'import.meta.env.VITE_WX_REWARDED_ID':'undefined'} });
execFileSync(process.execPath, ['-', output, process.argv[3] ?? '2', process.argv[4] ?? 'default'], {
  input: b.outputFiles[0].text,
  stdio: ['pipe', 'inherit', 'inherit'],
});
