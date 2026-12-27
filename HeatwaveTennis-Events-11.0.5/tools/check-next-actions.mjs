import { buildSync } from "esbuild";
import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
function audit() {
  let seed = 49478;
  Math.random = () =>
    ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const reports = [],
    problems = [];
  let frames = 0,
    maxHand = 0,
    maxError = 0,
    maxFreeze = 0,
    maxPost = 0;
  const dt = 1 / 60,
    vec = () => new Vector3();
  for (let id = 0; id < 6; id++) {
    const actor = athlete(id),
      hand = actor.getObjectByName("Hand_R"),
      racket = actor.parts.Racket;
    const center = () => racket.localToWorld(new Vector3(0, 0.31, 0));
    for (let side of [0, 1]) {
      const sign = side ? -1 : 1;
      function test(kind, guest = -1, united = false, lane = 1) {
        const dive = kind === "dive" || kind === "misDive";
        const mis = kind.startsWith("mis") || kind === "read";
        const guard = kind === "guard",
          crush = kind === "crush",
          brace = kind === "brace" || guard || crush;
        const shooter = mis ? 4 : brace ? 0 : 3;
        const g = new Match();
        g.versus = true;
        g.hero = side ? shooter : id;
        g.rival = side ? id : shooter;
        g.play();
        g.phase = "live";
        g.eventId = -1;
        g.time = 3;
        const pose = createRallyPose();
        const report = {
          id,
          side,
          kind,
          guest,
          united,
          lane,
          pre: 0,
          post: 0,
          wrong: 0,
          brace: 0,
          interrupt: false,
        };
        reports.push(report);
        const check = (condition, why) => {
          if (!condition)
            problems.push({ id, side, kind, guest, united, lane, why });
        };
        if (guest >= 0)
          Object.assign(g.growth[side], {
            level: united ? 2 : 1,
            perks: [guest],
            meter: 2,
            perfect: 2,
          });
        g.energy[side] = united || guard ? 4 : 0;
        if (guard) g.growth[side].perfect = 2;
        g.ball = { x: 0, z: -9 * sign, h: 1.8, to: side, tx: 0, tz: 0 };
        if (mis)
          Object.assign(g.growth[1 - side], { level: 1, perks: [3], meter: 2 });
        if (brace) g.energy[1 - side] = 4;
        g.fire(1 - side, mis || brace ? 2 : 1, 0, !mis && !brace);
        const incoming = g.ball;
        const x = mis ? (dive ? 1.8 : 0.4) : dive ? 2.4 : crush ? 1.12 : 0.43;
        Object.assign(incoming, {
          tx: x * lane * sign,
          tz: 9 * sign,
          duration: mis ? 1.12 : 0.88,
          spin: 0,
        });
        if (mis)
          Object.assign(incoming, { reveal: 0.59, drop: false, iceCut: 0 });
        let concealed = false,
          pressed = false,
          wrongAt = -10,
          braceAt = -10,
          contact = false;
        const render = () => {
          const r = pose(actor, g, side, id);
          frames++;
          const { clip, overlay } = actor.userData;
          const err = hand
            .getWorldPosition(vec())
            .distanceTo(racket.getWorldPosition(vec()));
          maxHand = Math.max(maxHand, err);
          if (!Number.isFinite(err) || err > 1e-6) check(false, "grip");
          if (overlay?.fusion === id) {
            if (g.ball === incoming) report.pre++;
            else report.post++;
          }
          if (overlay?.defense === "wrong") {
            check(!g.ball.split && !g.ball.hidden, "revealed too soon");
            if (!report.wrong++) wrongAt = g.time;
            report.wrongClip = clip;
          }
          if (overlay?.defense === "brace") {
            if (!report.brace++) braceAt = g.time;
            report.braceClip = clip;
          }
          if (
            g.time - wrongAt < 0.42 &&
            [
              6, 7, 12, 13, 15, 17, 22, 23, 24, 25, 26, 27, 31, 32, 35, 36, 37,
              38,
            ].includes(clip) &&
            !overlay?.defense
          )
            report.interrupt = true;
          if (
            g.time - braceAt < 0.43 &&
            g.ball.to === side &&
            !overlay?.defense
          )
            report.interrupt = true;
          return r;
        };
        render();
        if (g.hitstop > 0) g.matchDelta(g.hitstop);
        for (let n = 0; n < 105 && g.phase === "live"; n++) {
          let dx = 0;
          if (mis && incoming.split) {
            concealed = true;
            if (Math.abs(side ? g.ai : g.x) < 0.85)
              dx = (kind === "read" ? 1 : -1) * lane;
          }
          g.secondInput = [side ? dx : 0, 0];
          // Fix only the rescue roll; the simulation still decides reach and eligibility.
          const rng = Math.random;
          if (dive) Math.random = () => 0.001;
          g.time += dt;
          g.advance(dt, side ? 0 : dx, 0);
          Math.random = rng;
          render();
          if (mis && !g.ball.split && concealed && !report.reveal)
            report.reveal = [
              g.time - 3,
              side ? g.ai : g.x,
              g.ball.tx,
              g.ball.reveal,
              actor.userData.clip,
            ];
          if (g.ball === incoming) continue;
          contact = true;
          const target = new Vector3(g.ball.sx, g.ball.sh, g.ball.sz);
          const before = center().distanceTo(target);
          maxFreeze = Math.max(maxFreeze, before);
          while (g.hitstop > 0) {
            g.matchDelta(Math.min(dt, g.hitstop));
            render();
          }
          const err = center().distanceTo(target);
          maxError = Math.max(maxError, err);
          Object.assign(report, {
            err,
            before,
            clip: actor.userData.clip,
            combo: g.ball.combo,
            ult: g.ball.united,
            didDive: g.dive[side] === g.time,
          });
          check(err < 0.001, "miss " + err);
          if (guest >= 0) {
            check(
              g.ball.combo === String(id) + guest && g.ball.united === united,
              "combo",
            );
            check(
              actor.userData.overlay?.fusion === id &&
                actor.userData.overlay?.guest === guest &&
                actor.userData.overlay?.united === united,
              "overlay",
            );
          }
          if (dive)
            check(report.didDive && [26, 27].includes(report.clip), "dive");
          break;
        }
        check(contact, "no contact");
        if (mis) {
          check(concealed, "no decoy");
          check(kind === "read" ? !report.wrong : !!report.wrong, "wrong");
          if (kind !== "read") check(report.interrupt, "reaction preemption");
        }
        if (!contact) return;
        const released = g.ball;
        for (let i = 0; i < (brace ? 60 : 14) && g.phase === "live"; i++) {
          const delta = g.matchDelta(dt);
          g.time += delta;
          if (delta > 0) g.advance(delta, 0, 0);
          render();
          if (guard && report.brace === 2 && g.ball === released) {
            // Force the opponent to return quickly; next incoming ball must cancel the pose.
            g.fire(1 - side, 1, 0);
            render();
            check(!actor.userData.overlay?.defense, "brace interrupted");
            check(report.interrupt, "guard preemption");
          }
          if (g.ball !== released) break;
        }
        if (brace && !crush) {
          check(
            !!report.brace ===
              (g.growth[side].recoil.guard ||
                g.growth[side].recoil.power > 0.3),
            "brace trigger",
          );
          if (report.brace)
            check(report.braceClip === (guard ? 29 : 39), "brace type");
        }
        if (guest >= 0) check(report.post > 1, "follow-through");
        if (kind === "fusion") check(report.pre > 0, "no anticipation");
        if (crush) check(g.fall[side] >= 3 && !report.brace, "no knockdown");
      }
      for (let guest = 0; guest < 6; guest++)
        if (guest !== id)
          for (let united of [false, true])
            test("fusion", guest, united, guest % 2 ? 1 : -1);
      for (let lane of [-1, 1]) {
        test("dive", (id + 1) % 6, false, lane);
        test("mis", -1, false, lane);
        test("misDive", -1, false, lane);
        test("read", -1, false, lane);
      }
      test("brace");
      test("guard");
      test("crush");
    }
    actor.userData.vinyl.dispose();
  }
  return { frames, maxHand, maxError, maxFreeze, reports, problems };
}
const js = buildSync({
  stdin: {
    contents: `import {Match} from './src/core/match';import {athlete} from './src/present/vinyl';import {createRallyPose} from './src/present/eventsPose';import {Vector3} from 'three';window.audit=${audit.toString()};`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: "browser",
  format: "iife",
}).outputFiles[0].text;
const b = await chromium.launch({ channel: "msedge", headless: true });
try {
  const p = await b.newPage();
  await p.addScriptTag({ content: js });
  const result = await p.evaluate(() => window.audit());
  fs.writeFileSync(
    "review-next/live/results.json",
    JSON.stringify(result, null, 1),
  );
  const { reports, problems, ...summary } = result;
  console.log(summary, reports.length, problems.length);
  console.log(problems.slice(0, 3));
  assert.equal(problems.length, 0);
} finally {
  await b.close();
}
