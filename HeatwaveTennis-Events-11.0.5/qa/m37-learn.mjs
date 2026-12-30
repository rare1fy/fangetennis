import { buildSync } from 'esbuild';
import { execFileSync } from 'node:child_process';
const b = buildSync({ entryPoints: ['qa/m37-learn.ts'], bundle: true, platform: 'node', write: false });
execFileSync(process.execPath, ['-', ...process.argv.slice(2)], {
  input: b.outputFiles[0].text,
  stdio: ['pipe', 'inherit', 'inherit'],
});
