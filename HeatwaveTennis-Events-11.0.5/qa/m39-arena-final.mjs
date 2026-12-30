import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const output = process.argv[2] || 'after';
if (!/^[a-z0-9_-]+$/.test(output)) throw Error('Bad output name');
const variant = process.argv[5];
if (variant && !['receive', 'player'].includes(variant)) throw Error('Unknown QA intervention');
// Only this transient Node test bundle gets the alternate player pace. Leave the CPU and disk untouched.
const plugins = !variant ? [] : [{
  name: 'qa-isolate-footwork',
  setup(b) {
    b.onLoad({filter: /[\\/]core[\\/]movement\.ts$/}, ({path}) => {
      const source = readFileSync(path, 'utf8');
      const original = ': footwork(id)) *';
      if (source.split(original).length !== 2) throw Error('Unexpected movement formula');
      const gate = variant === 'receive' ? '!who && !k' : '!who';
      return { contents: source.replace(original, ': game.arena && ' + gate + ' ? 1 : footwork(id)) *'), loader:'ts' };
    });
  },
}];
const b = await build({ entryPoints: ['qa/m39-arena-final.ts'], write: false, bundle: true, platform: 'node', plugins });
execFileSync(process.execPath, ['-', output, process.argv[3] ?? '3', process.argv[4] ?? 'default'], {
  input: b.outputFiles[0].text,
  stdio: ['pipe', 'inherit', 'inherit'],
});
