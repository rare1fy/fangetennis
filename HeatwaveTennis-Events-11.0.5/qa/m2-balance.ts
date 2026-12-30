// Bundle with esbuild for Node, then run node balance.cjs 12 label 10 all.
// Use STRATEGY=collect, avoid or wrong for the optional alternate routes.
import { Match } from '../src/core/match';
import { gearSets } from '../src/equipment/gear';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const n = Number(process.argv[2] || 12),
  label = process.argv[3] || 'trial';
const slots =
  (isMainThread ? process.argv[5] : workerData.mode) === 'all'
    ? Array.from({ length: 100 }, (_, i) => i)
    : [2, 14, 25, 37, 49, 53, 64, 76, 88, 99];
const kits = ['无装备', '史诗散件', ...gearSets];
const rng = (seed: number) => () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
if (isMainThread) {
  const rows: any[] = [];
  const started = Date.now();
  const workers = Number(process.argv[4] || 10);
  let done = 0;
  for (let w = 0; w < workers; w++) {
    const worker = new Worker(__filename, { workerData: { w, workers, n, mode: process.argv[5] } });
    worker.on('message', (data) => {
      rows.push(...data);
      if (++done === workers) {
        const csv = [
          '方案,角色ID,关卡,模拟水平,种子,胜利,我方分数,对手分数,对手回击,对手完美,套装反馈次数,融合击球,融合直得,大招击球,大招直得,合体击球,合体直得,二阶可用,入席可用,普通击球,普通直得,导师序号从1起无导师为0,对手融合,对手融合得,对手大招,对手大招得,对手合体,对手合体得,决燃觉醒,我方合体局,我方融合局,首次二阶分数和,机制,机会,达成,本场星位,策略',
          ...rows.map((r) => r.join(',')),
        ];
        mkdirSync('qa-output/m2', {recursive:true});
        writeFileSync('qa-output/m2/' + label + '.csv', '\ufeff' + csv.join('\r\n'));
        console.log(rows.length, (Date.now() - started) / 1000);
        for (const [key, cols] of [
          [0, kits],
          [1, [0, 1, 2, 3, 4, 5]],
          [2, slots.map((s) => s + 1)],
          [3, [0, 1, 2]],
        ] as const) {
          for (const c of cols) {
            const a = rows.filter((r) => r[key] === c),
              sum = (f: number) => a.reduce((s, r) => s + r[f], 0);
            console.log(
              key,
              c,
              a.length,
              ((100 * sum(5)) / a.length).toFixed(2),
              ((100 * sum(9)) / Math.max(1, sum(8))).toFixed(1),
              sum(10),
            );
          }
        }
      }
    });
  }
} else {
  const { w, workers, n } = workerData;
  const rows = [];
  for (let task = w; task < 6 * slots.length * n; task += workers) {
    const h = Math.floor(task / n) % 6,
      slot = slots[Math.floor(task / (6 * n))],
      level = ((task % n) + h + slot) % 3;
    const seed = (Number(process.env.CAMPAIGN_SEED) || 3300001) + task * 139;
    for (let k = 0; k < 12; k++) {
      Math.random = rng(seed);
      const control = rng(seed + 13291);
      const g = new Match();
      g.hero = h;
      g.islands.cleared.fill(10);
      g.gear.slots[h] = [0, 1, 2].map((j) => (k === 0 ? -1 : 60 + 3 * (k === 1 ? j : k - 2) + j));
      g.beginActivity('island', slot);
      assert(g.islandGear);
      let count = 0,
        perfect = 0,
        effects = 0,
        awaken = 0,
        promoted = 0;
      const call = g.callout.bind(g);
      g.callout = (...a: Parameters<typeof g.callout>) => {
        if (!a[0] && (a[2] === '决燃觉醒' || (a[1] === '幻步' && g.ignition()))) awaken++;
        if (!a[0] && (gearSets.includes(a[1]) || a[1] === '磁力吸附' || a[1] === '凤凰扑救')) effects++;
        return call(...a);
      };
      const counts = Array(17).fill(0);
      let last = -1;
      const fire = g.fire.bind(g),
        won = g.won.bind(g);
      g.fire = (who, q, o, serve = false) => {
        fire(who, q, o, serve);
        const p = g.ball;
        last = serve ? -1 : p.combo ? (p.united ? 4 : 0) : p.finisher >= 0 ? 2 : 8;
        if (who && last >= 0) last = last === 8 ? -1 : last + 11;
        if (last >= 0) counts[last]++;
        if (!who && g.growth[0].level) {
          counts[7] = 1;
          counts[10] = g.growth[0].perks[0] + 1;
          if (g.growth[0].level === 2) {
            counts[6] = 1;
            promoted ||= g.round;
          }
        }
      };
      g.won = (side) => {
        if (last >= 0 && side === +(last >= 11)) counts[last + 1]++;
        last = -1;
        won(side);
      };
      let prev: any,
        err = 0,
        depth = 0,
        delay = 0,
        wrong = false;
      for (let frame = 0; g.mode !== 'end' && frame < 26000; frame++) {
        const p = g.ball;
        if (p !== prev) {
          prev = p;
          err = (control() * 2 - 1) * [1.24, 0.78, 0.42][level];
          depth = (control() * 2 - 1) * [0.94, 0.64, 0.32][level];
          delay = [0.38, 0.285, 0.195][level] + 0.1 * (control() - 0.5);
          wrong = control() < 0.5;
        }
        const follow = p.to === 0 && p.age > delay && !p.hidden;
        let x = follow ? (p.split && wrong ? p.ghost : (p.forecast ?? p.tx)) + err : 0;
        let z = follow ? Math.abs(p.tz) + depth : 7.6;
        const zone = g.court?.zone;
        const strategy = process.env.STRATEGY;
        if (zone && strategy && g.time < zone.until && g.phase === 'live') {
          const hazard = ['lava','ice'].includes(zone.kind);
          const collect = ['boost','star'].includes(zone.kind);
          if (strategy === 'wrong' && hazard || strategy === 'collect' && collect && !follow) {
            x = zone.x; z = zone.z;
          }
          if (strategy === 'avoid' && hazard && Math.abs(x-zone.x) < zone.rx + .5 && Math.abs(z-zone.z) < zone.rz + .5) {
            x = zone.x + (zone.x < 0 ? 1 : -1) * (zone.rx + .8);
          }
          if (strategy === 'wrong' && zone.kind === 'phantom' && p.split) x = p.ghost;
        }
        const speed = [0.74, 0.85, 0.96][level];
        const dx = x - g.x,
          dz = z - g.z;
        g.frame(
          0.05,
          Math.abs(dx) < 0.52 ? 0 : Math.sign(dx) * speed,
          Math.abs(dz) < 0.54 ? 0 : Math.sign(dz) * speed,
        );
        if (
          g.ball !== p &&
          g.phase === 'live' &&
          g.ball.to === 0 &&
          g.otherGrade &&
          g.time - g.otherGrade.time < 0.05
        ) {
          count++;
          perfect += +(g.otherGrade.quality === 2);
        }
        if (!Number.isFinite(g.x + g.ai + g.z + g.aiZ)) throw Error('invalid player ' + seed);
      }
      assert.equal(g.mode, 'end', String(seed));
      rows.push([
        kits[k],
        h,
        slot + 1,
        level,
        seed,
        +(g.score[0] > g.score[1]),
        ...g.score,
        count,
        perfect,
        effects,
        ...counts,
        awaken,
        +(counts[4] > 0),
        +(counts[0] > 0),
        promoted,
        g.court?.kinds?.join('+') ?? '', g.court?.opportunities ?? 0, g.court?.successes ?? 0,
        g.m1Result?.earned ?? 0, process.env.STRATEGY || 'normal',
      ]);
    }
  }
  parentPort.postMessage(rows);
}
