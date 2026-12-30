// Run from the project root. Only the generated control copy neutralises the
// message, leaving the actual stamp rules and the application source intact.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { buildSync } from "esbuild";

const out = "qa-output/m3/returns/";
if (!process.argv.includes("--verify")) {
  mkdirSync(out, { recursive: true });
  const code = buildSync({
    entryPoints: ["qa/m34-stamps.ts"],
    bundle: true,
    platform: "node",
    write: false,
  }).outputFiles[0].text;
  const marker = "const missedStamp = missedVisit(s, slot, win);";
  assert.equal(
    code.split(marker).length,
    2,
    "Check the control replacement against the current settlement logic",
  );
  for (const label of ["baseline", "after"]) {
    const js =
      label === "baseline"
        ? code.replace(marker, "const missedStamp = undefined;")
        : code;
    execFileSync(process.execPath, ["-", label], {
      input: js,
      stdio: ["pipe", "inherit", "inherit"],
    });
  }
}
const load = (label) => JSON.parse(readFileSync(out + label + ".json", "utf8"));
const before = load("baseline"),
  after = load("after");
const normalize = (obj) =>
  JSON.stringify(obj, (k, v) =>
    ["miss", "warning"].includes(k) ? undefined : v,
  );
assert(
  normalize(before) === normalize(after),
  "Unexpected difference outside the receipt notices",
);
const alerts = (batch) => batch.filter((g) => g.miss).length;
assert.equal(
  alerts([
    ...before.path.actions,
    ...before.reviews,
    ...before.edge,
    ...before.route,
    ...before.boost,
  ]),
  0,
);
assert.equal(alerts([...after.route, ...after.boost, ...after.edge]), 0);
for (const g of after.reviews) assert.equal(Boolean(g.miss), !g.stamp);
for (const g of after.path.actions)
  assert.equal(
    Boolean(g.miss),
    ["lost-reunion", "won-but-missed"].includes(g.tag),
  );
assert.equal(after.path.log.length, 5);
assert.equal(after.path.actions.length, 74);
assert.equal(after.edge.length, 3);
assert.equal(after.reviews.length, 720);
assert.equal(after.route.length, 414);
assert.equal(after.boost.length, 18);
const stats = (games) => ({
  games: games.length,
  wins: games.filter((g) => g.win).length,
  three: games.filter((g) => g.after === 7).length,
  lossFull: games.filter((g) => !g.win && g.after === 7).length,
  stamps: games.filter((g) => g.stamp).length,
  alerts: alerts(games),
});
const tierStats = (games) =>
  [0, 1, 2].map((t) => stats(games.filter((g) => g.tier === t)));
const result = {
  identicalExceptNotices: true,
  baseline: stats(before.reviews),
  after: stats(after.reviews),
  byTier: tierStats(after.reviews),
  firstByTier: tierStats(after.route),
  story: [
    [7, 10],
    [11, 19],
    [20, 20],
    [21, 29],
  ].map(([lo, hi]) => ({
    lo,
    hi,
    tiers: tierStats(after.route.filter((g) => g.n >= lo && g.n <= hi)),
  })),
  controlledActions: after.path.actions.length,
  missing: after.path.actions
    .filter((g) => g.miss)
    .map(({ n, win, miss }) => ({ n, win, miss })),
  example: after.reviews.filter((g) => g.n === 16 && g.seed === 226582),
};
writeFileSync(out + "comparison.json", JSON.stringify(result, null, 2) + "\n");
console.log(result.baseline, result.after, result.firstByTier);
