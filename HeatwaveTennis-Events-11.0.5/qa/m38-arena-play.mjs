import { buildSync } from 'esbuild';
import { execFileSync } from 'node:child_process';
const b = buildSync({ entryPoints: ['qa/m38-arena-play.ts'], write: false, bundle: true, platform: 'node' });
const name = process.argv[2] || 'after';
if (!/^[a-z0-9-]+$/.test(name)) throw new Error('Expected a short output label.');
const policy = process.argv[3] ?? 'random';
if (!['mobility', 'random', 'cards'].includes(policy)) throw new Error('Invalid card policy');
const plans = policy === 'cards' ? Array.from({ length: 12 }, (_, i) => String(i)) : [policy];
for (const plan of plans) for (const length of policy === 'random' ? [3, 6] : [6]) {
  const label = policy === 'cards' ? name + '-' + plan : name + length;
  console.log(label);
  execFileSync(process.execPath, ['-', '6', String(length), label, '0', plan], {
    input: b.outputFiles[0].text,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
}
