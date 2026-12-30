import { buildSync } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const folder = 'qa-output/m3/night3/pace';
if (!process.argv.includes('--verify')) {
  const b = buildSync({ entryPoints: ['qa/m35-pace.ts'], bundle: true, platform: 'node', write: false });
  execFileSync(process.execPath, ['-', ...process.argv.slice(2)], {
    input: b.outputFiles[0].text,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
}
const result = JSON.parse(readFileSync(folder + '/result.json', 'utf8'));
assert.equal(result.sessions.length, 7 * 3 * 2 * result.count);
for (const session of result.sessions) {
  assert(session.live >= 600 && session.wall >= session.live);
  assert(
    session.games.length > 1 &&
      session.games.every((g) => g.done && g.rallies.length === g.score[0] + g.score[1]),
  );
  assert(session.games.every((g) => g.score[g.side] >= g.target));
  assert(session.games.every((g) => g.score[g.side] - g.score[1 - g.side] >= (g.target <= 5 ? 1 : 2)));
  assert(session.games.every((g) => g.live >= g.drive && g.drive >= 0 && g.seconds >= g.live));
}
console.log(result.sessions.length, 'sessions validated');
