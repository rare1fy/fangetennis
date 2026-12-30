import { readFileSync, writeFileSync } from 'node:fs';
const dir = 'qa-output/m3/night3/pace/';
const { sessions } = JSON.parse(readFileSync(dir + 'result.json', 'utf8'));
const sum = (a, f = (x) => x) => a.reduce((v, x) => v + f(x), 0);
const round = (x) => Math.round(10 * x) / 10;
function pct(a, p) {
  const b = a.slice().sort((x, y) => x - y);
  return round(b[Math.max(0, Math.ceil(p * b.length) - 1)] || 0);
}
function metrics(s) {
  const games = s.flatMap((x) => x.games),
    rallies = games.flatMap((x) => x.rallies),
    wall = sum(games, (x) => x.seconds),
    live = sum(games, (x) => x.live);
  const tied = games.filter((x) => x.deuce);
  const afterTie = tied.map(
    (g) => g.seconds - g.rallies.find((x) => x.score[0] === x.score[1] && x.score[1] >= g.target - 1).wall,
  );
  const thirds = games.flatMap((g) =>
    g.rallies.filter((p) => p.score[0] === p.score[1] && p.score[0] === g.target + 1 && g.target > 5),
  );
  const over = games.filter((g) => g.seconds >= 180);
  const shoot = (g) => g.rallies.find((r) => r.score[0] === g.target + 1 && r.score[0] === r.score[1])?.point;
  const cut = games.filter((g) => g.target > 5 && shoot(g));
  return {
    sessions: s.length,
    games: games.length,
    min: round(wall / 60),
    win: round((sum(games, (x) => 1 - x.side) * 100) / games.length),
    median: pct(
      games.map((g) => g.seconds),
      0.5,
    ),
    p90: pct(
      games.map((g) => g.seconds),
      0.9,
    ),
    max: pct(
      games.map((g) => g.seconds),
      1,
    ),
    live: round((live * 100) / wall),
    drive: round((sum(games, (x) => x.drive) * 100) / wall),
    swaps: round((sum(games, (x) => x.swaps) * 60) / wall),
    attacks: round((sum(games, (x) => x.touches) * 60) / wall),
    points: rallies.length,
    p90live: pct(
      rallies.map((r) => r.seconds),
      0.9,
    ),
    maxlive: pct(
      rallies.map((r) => r.seconds),
      1,
    ),
    long: rallies.filter((r) => r.seconds >= 12).length,
    over3min: over.length,
    deciding: tied.length,
    afterTie: pct(afterTie, 0.5),
    thirdTie: thirds.length,
    reversed: cut.filter((g) => g.rallies[shoot(g)].score[g.side] < g.rallies[shoot(g)].score[1 - g.side])
      .length,
    timeLimit: round(sum(cut, (g) => g.seconds - g.rallies[shoot(g)].wall - 1.45)),
    champions: sum(s, (x) => x.champions),
  };
}
const result = { all: metrics(sessions), sets: [], scores: [], stages: [] };
for (const name of new Set(sessions.map((s) => s.name)))
  for (const slow of [false, true])
    for (const hz of [0, 30, 20, 60]) {
      const rows = sessions.filter((s) => s.name === name && s.slow === slow && (!hz || hz === s.hz));
      result.sets.push({ name, slow, hz, ...metrics(rows) });
    }
for (const target of [3, 5, 7, 11]) {
  const group = sessions
    .filter((s) => s.name !== 'champion' && s.name !== 'trial')
    .map((s) => ({ ...s, games: s.games.filter((g) => g.target === target) }))
    .filter((s) => s.games.length);
  if (group.length) result.scores.push({ target, ...metrics(group) });
}
for (const hz of [20, 30, 60]) result.stages.push({ hz, ...metrics(sessions.filter((s) => s.hz === hz)) });
writeFileSync(dir + 'metrics.json', JSON.stringify(result, null, 2));
console.log(result.all);
console.table(
  result.sets
    .filter((s) => s.hz === 0)
    .map(
      ({
        name,
        slow,
        games,
        win,
        median,
        p90,
        max,
        live,
        drive,
        swaps,
        p90live,
        over3min,
        deciding,
        champions,
      }) => ({
        name,
        slow,
        games,
        win,
        median,
        p90,
        max,
        live,
        drive,
        swaps,
        p90live,
        over3min,
        deciding,
        champions,
      }),
    ),
);
console.table(
  result.scores.map(
    ({
      target,
      games,
      win,
      median,
      p90,
      max,
      live,
      drive,
      swaps,
      p90live,
      over3min,
      deciding,
      thirdTie,
      reversed,
      timeLimit,
    }) => ({
      target,
      games,
      win,
      median,
      p90,
      max,
      live,
      drive,
      swaps,
      p90live,
      over3min,
      deciding,
      thirdTie,
      reversed,
      timeLimit,
    }),
  ),
);
