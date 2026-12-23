import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';
await build({
  entryPoints: ['server/index.ts'],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'node22',
  outfile: 'dist-server/tennis.cjs',
  define: { 'process.env.WS_NO_BUFFER_UTIL': '"1"', 'process.env.WS_NO_UTF_8_VALIDATE': '"1"' },
});
writeFileSync('dist-server/index.html.gz', gzipSync(readFileSync('dist/index.html'), { level: 9 }));
console.log('dist-server/tennis.cjs + gzip');
