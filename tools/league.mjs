// Mirrored pairings, attack styles, delays, and event rotation from the 10.0.6 tournament.
import { build } from 'esbuild';
import a from 'node:assert/strict';
const { outputFiles } = await build({
  entryPoints: ['src/core/match.ts'],
  write: false,
  platform: 'node',
  format: 'esm',
  bundle: true,
});
const { Match } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);
const game = new Match(),
  names = game.names;
const events = [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12];
const summary = game.events.map(([name]) => ({ name, points: 0, hits: 0, short: 0, long: 0 }));

game.versus = true;
const agg = {},
  blades = Array(6).fill(0),
  rawFire = game.fire.bind(game),
  pending = [];
game.fire = function (k, quality, offset, serve) {
  const incoming = game.ball;
  rawFire(k, quality, offset, serve);
  if (!serve && incoming.combo) incoming.returnQuality = quality;
  if (game.ball.blade) blades[game.hero === game.rival ? game.hero : k ? game.rival : game.hero]++;
};
const n = Number(process.env.ROUNDS || 24),
  table = names.map(() => names.map(() => 0)),
  diff = names.map(() => 0);
for (let i = 0; i < 6; i++)
  for (let j = i + 1; j < 6; j++)
    for (let q = 0; q < n; q++) {
      const pair = q >> 1;
      let seed = (+process.env.SEED || 7432) + pair * 103 + i * 7901 + j * 1337;
      Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      game.hero = q % 2 ? j : i;
      game.rival = q % 2 ? i : j;
      game.firstServe = (pair >> 1) % 2;
      game.home();
      game.play();
      game.eventId = events[pair % events.length];
      const delayIn = [0.14, 0.22, 0.28, 0.18, 0.25][pair % 5],
        style = pair % 3;
      const input = (k) => {
        const sg = k ? -1 : 1,
          px = k ? -game.ai : game.x,
          pz = k ? game.aiZ : game.z;
        let tx = 0,
          tz = style === 2 ? 6 : 8;
        if (game.phase === 'live' && game.ball.to === k && !game.ball.hidden && game.ball.age > delayIn) {
          const err = Math.sin(19 * game.round + game.hits[k] * 7 + pair) * (0.58 + 0.36 * style);
          tx =
            (game.ball.split
              ? style === 1
                ? 0
                : Math.sign(err) * (game.ball.dest ? 5 : Math.abs(game.ball.tx))
              : sg * (game.ball.forecast ?? game.ball.tx)) + err;
          tz = Math.abs(game.ball.tz) + 0.53 + 0.73 * Math.cos(7 * game.round + game.hits[k] * 2 + pair);
          if (style === 2 && !game.ball.lift && !game.ball.split && game.turns % 3 === 1)
            tz = Math.min(tz, 4.85);
        }
        const dx = tx - px,
          dz = tz - pz,
          L = Math.max(0.43, Math.hypot(dx, dz));
        return [dx / L, dz / L];
      };
      for (let f = 0; f < 216000 && game.mode !== 'end'; f++) {
        const dt = 1 / 30;
        game.secondInput = input(1);
        const old = game.ball;
        game.time += dt;
        game.advance(dt, ...input(0));
        if (game.phase === 'point' && !old.got) {
          old.got = true;
          const row = summary[game.eventId];
          row.points++;
          row.hits += game.turns;
          row.long += Number(game.turns >= 10);
          row.short += Number(game.turns <= 2);
        }
        if (
          (old.combo && old !== game.ball && game.phase === 'live') ||
          (old.combo && game.phase === 'point' && !old.counted)
        ) {
          old.counted = true;
          const key = old.combo + Number(old.united);
          const r = (agg[key] ??= [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
          pending.push([r, 1 - old.to]);
          r[8] += Number(old.returnQuality === 2);
          r[0]++;
          r[1] += Number(game.phase === 'point');
          r[2] += old.age;
          r[3] += Number(!!old.zap);
          r[4] += Number(!!old.dash);
          r[5] += Number(!!old.bounced);
          r[6] += Number(!!old.reflected);
          r[7] += Number(!!old.locked);
        }
        if (game.phase === 'point' && pending.length) {
          for (const [row, side] of pending) row[9] += Number(game.lastWin === side);
          pending.length = 0;
        }
      }
      a.equal(
        game.mode,
        'end',
        JSON.stringify([
          game.hero,
          game.rival,
          q,
          game.phase,
          game.score,
          game.turns,
          game.ball.age,
          game.ball.duration,
        ]),
      );
      a.equal(pending.length, 0);
      table[game.hero][game.rival] += Number(game.score[0] > game.score[1]);
      table[game.rival][game.hero] += Number(game.score[0] < game.score[1]);
      diff[game.hero] += game.score[0] - game.score[1];
      diff[game.rival] += game.score[1] - game.score[0];
    }

console.log(JSON.stringify({ matches: 15 * n, table, events: summary, blades, combos: agg }, null, 2));
