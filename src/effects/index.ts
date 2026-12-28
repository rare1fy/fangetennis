import { actionPulse, showingUltimate, ultimateCard, pointCard } from './presentation';
import { readAim, stanceAim } from '../core/aim';
import { tempo } from '../core/tempo';
import { designFrame, type ScreenFrame } from '../ui/backdrop';
import { frameImpact as impactTransform } from '../present/motion';
import { clamp, events, names, pairs, fxColors, awakenNames, palette, ult } from '../core/data';
import { easeFlight } from '../core/flight';

import type { Match } from '../core/match';
export function createEffects(
  game: Match,
  g: CanvasRenderingContext2D,
  images: Record<string, CanvasImageSource>,
  proj: (x: number, z: number, h?: number) => number[],
) {
  let view = designFrame;
  // Cyan chevrons on the far court show the intended lane. The amber ring
  // on the near court is the actual feed. Contact quality still affects depth.
  function previewLane() {
    const serve = game.phase === 'ready' && game.ball.to === 1;
    if (!serve && !(game.phase === 'live' && game.ball.to === 0)) return;
    const a = readAim(game.aim[0]) ?? (!serve ? stanceAim(game) : undefined);
    if (!a || (serve && !a.lane)) return;
    const side = a.lane || -Math.sign(game.ai || 1);
    const x = side * (serve ? 2.9 + a.strength : (4.1 + a.strength) * (a.depth > 0 ? 0.75 : 1));
    const z = serve ? -5.6 : a.depth > 0 ? -10.1 : a.depth < 0 ? -8.9 : -7.4;
    const [u, v] = proj(x, z);
    g.save();
    g.translate(u, v);
    const beat = game.motionOK ? Math.sin(game.time * 13) : 0;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.beginPath();
    for (const sign of [-1, 1]) {
      const d = (35 + beat * 5) * sign;
      g.moveTo(d, -12);
      g.lineTo(d - sign * 14, 0);
      g.lineTo(d, 12);
    }
    g.strokeStyle = '#04173a';
    g.lineWidth = 13;
    g.stroke();
    g.strokeStyle = '#71fffa';
    g.lineWidth = 7;
    g.stroke();
    g.restore();
  }
  function eventDraw10() {
    if (game.training >= 0 || game.phase !== 'live') return;
    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    function mark(a, b, h, txt, col = '#ffdf64', size = 42) {
      const [u, v] = proj(a, b, h);
      g.fillStyle = col;
      g.font = '900 ' + size + 'px system-ui';
      g.strokeStyle = '#0a1c49';
      g.lineWidth = 4;
      g.strokeText(txt, u, v);
      g.fillText(txt, u, v);
    }
    const p = game.ball,
      tm = game.motionOK ? game.time : 0,
      pi = Math.PI,
      vis = !p.hidden && !p.split;
    const [bx, by] = proj(p.x, p.z, p.h),
      [ux, uy] = proj(p.tx, p.tz, 0);
    const air = p.bounced ? clamp((p.age - p.touchAge) / p.airTime, 0, 1) : 0;
    const line = (pts, c, w = 3) => {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      pts.forEach(([u, v], j) => (j ? g.lineTo(u, v) : g.moveTo(u, v)));
      g.stroke();
    };
    const ring = (a, b, r, c, w) => {
      const arr = [];
      for (let j = 0; j <= 36; j++)
        arr.push(proj(a + r * Math.cos((j * pi) / 18), b + r * Math.sin((j * pi) / 18), 0.025));
      line(arr, c, w);
    };
    function streak(x, y, angle, len, color, width) {
      const u = Math.cos(angle),
        v = Math.sin(angle);
      line(
        [
          [x, y],
          [x + u * len, y + v * len],
        ],
        color,
        width,
      );
    }
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (game.eventId === 0 && p.charge106 && p.age < 0.42) {
      const f = clamp(p.age / 0.42, 0, 1),
        [x, y] = proj(p.sx, p.sz, 1.6);
      g.globalAlpha = Math.min(1, (1 - f) * 4);
      for (let j = 0; j < 2; j++)
        line(
          [
            [x - 23, y - 12 - 28 * j - f * 55],
            [x, y - 25 - 28 * j - f * 55],
            [x + 23, y - 12 - 28 * j - f * 55],
          ],
          j ? '#faffaa' : '#58faff',
          7,
        );
      g.globalAlpha = 1;
    }
    if ((game.eventId === 1 || game.eventId === 2) && p.bounced) {
      const bounce = game.eventId === 2,
        c = bounce ? '#78faff' : '#ffbe4d';
      g.globalAlpha = 0.88 * (1 - air);
      ring(p.tx, p.tz, 0.34 + air * 1.55, c, 4);
      for (let j = 0; j < 9; j++) {
        const a = (2 * pi * j) / 9,
          r = 20 + air * 48;
        if (bounce)
          streak(
            ux + (j - 4) * 13,
            uy - 14 - air * 64 - 9 * Math.sin(j * 5),
            -pi / 2,
            12 + (j % 3) * 8,
            c,
            4,
          );
        else
          streak(
            ux + Math.cos(a) * r,
            uy + Math.sin(a) * r * 0.55,
            a,
            12 + (j % 3) * 11,
            j % 2 ? c : '#fff1af',
            5,
          );
      }
      g.globalAlpha = 1;
    }
    if (game.eventId === 3) {
      const dir = (game.round % 2 ? 1 : -1) * (p.viewer106 || 1);
      for (let j = 0; j < 6; j++) {
        const a = (tm * 0.75 + j * 0.37) % 1,
          xx = (dir > 0 ? a : 1 - a) * 1200 - 150,
          yy = 380 + j * 158;
        line(
          [
            [xx, yy],
            [xx - dir * 90, yy - 4],
            [xx - dir * 180, yy + 6],
          ],
          '#d6fff882',
          3,
        );
        line(
          [
            [xx - dir * 12, yy - 7],
            [xx, yy],
            [xx - dir * 12, yy + 7],
          ],
          '#eaffffbd',
          4,
        );
      }
    }
    if (game.eventId === 4) {
      for (const s of [-1, 1])
        for (let j = 0; j < 3; j++)
          line(
            [
              [450 + s * (275 + j * 34), 320],
              [450 + s * (259 + j * 34), 346],
              [450 + s * (275 + j * 34), 372],
            ],
            '#ffe090b0',
            6,
          );
    }

    for (let k = 0; k < 2; k++) {
      const d = game.growth[k],
        sg = k ? -1 : 1,
        b = d.peel;
      if (b && game.eventId === 5) {
        const t = clamp((b.at - game.time) / 1.2, 0, 1);
        mark(b.x, b.z * sg, 0, '◎', '#ffec33', 58);
        const [u, v] = proj(b.x + (k ? -6 : 6) * t, (b.z + 3 * t) * sg, Math.sin(t * 2.6) * 3 + 0.24);
        g.save();
        g.translate(u, v);
        g.rotate(t * 10);
        g.beginPath();
        g.moveTo(0, -25);
        g.quadraticCurveTo(8, -3, 32, -2);
        g.quadraticCurveTo(22, 11, 3, 1);
        g.lineTo(-3, 13);
        g.lineTo(-10, 2);
        g.quadraticCurveTo(-29, 8, -29, -6);
        g.quadraticCurveTo(-4, 0, -5, -24);
        g.closePath();
        g.fillStyle = '#ffe737';
        g.strokeStyle = '#602b13';
        g.lineWidth = 3;
        g.stroke();
        g.fill();
        g.restore();
        if (t > 0.45) mark(k ? -6 : 6, sg * 10, 2.6, '😎');
      }
      if (game.eventId === 10) {
        for (const radius of [0.55, 1.15, 1.9])
          ring(
            d.target10,
            sg * 8,
            radius,
            radius === 0.55 ? '#fff682' : '#ffed8ab0',
            radius === 0.55 ? 5 : 3,
          );
      }
      if (game.eventId === 7 && game.time % 10 < 4) {
        const edge = [],
          outer = [];
        for (let j = -11; j <= 11; j += 0.5) {
          edge.push(proj(sg * (4 + 0.07 * Math.sin(j * 2 + tm * 5)), j, 0));
          outer.unshift(proj(sg * 6.5, j, 0));
        }
        g.globalAlpha = Math.min(1, (4 - (game.time % 10)) * 4);
        line(edge, '#cffeffad', 4);
        outer.forEach(([u, v]) => g.lineTo(u, v));
        g.fillStyle = '#36dcff38';
        g.fill();
        for (let j = -10; j <= 10; j += 2) {
          const [u, v] = proj(sg * (4.8 + 0.37 * Math.sin(j + tm * 4)), j, 0);
          streak(u, v, 0.12, 18, '#a9fffacd', 3);
        }
        g.globalAlpha = 1;
      }
    }
    if (game.eventId === 6)
      for (let j = 0; j < 7; j++) {
        const [u, v] = proj((p.wind10 ?? 0) * 2.4 * (p.viewer106 || 1), 0, j * 0.36);
        g.beginPath();
        g.ellipse(u, v, 9 + j * 6, 5 + j, 0.14, game.time * 9 + j, game.time * 9 + j + 4.7);
        g.strokeStyle = '#adf9ffab';
        g.lineWidth = 4;
        g.stroke();
      }
    if (game.eventId === 8) {
      for (const s of [-1, 1]) mark(s * 3.5, 0, 0.35, 'ϟ', '#ffdb45', 36);
      if (vis && p.jet10 && p.age / p.duration > 0.41 && !p.bounced)
        for (const s of [-1, 1]) {
          const off = 8 * Math.sin(tm * 39);
          line(
            [
              [bx + s * 23, by],
              [bx + s * 40, by - 23],
              [bx + s * (33 + off), by - 21],
              [bx + s * 58, by - 52],
            ],
            '#69eaff',
            6,
          );
          line(
            [
              [bx + s * 23, by],
              [bx + s * 40, by - 23],
              [bx + s * (33 + off), by - 21],
              [bx + s * 58, by - 52],
            ],
            '#fffcbe',
            2,
          );
        }
    }
    if (game.eventId === 9 && game.ball.age < 0.42 && vis) {
      const [u, v] = proj(
        game.ball.x - Math.sign(game.ball.x || 1) * Math.max(1.75, Math.abs(game.ball.x) * 1.7),
        game.ball.z,
        game.ball.h + 0.5,
      );
      g.beginPath();
      g.arc(u, v, 10, 0, 7);
      g.fillStyle = '#f7ff77bd';
      g.fill();
      const a = Math.sin(game.time * 21) * 14;
      g.beginPath();
      g.moveTo(u - 44, v - 34 + a);
      g.quadraticCurveTo(u - 22, v - 45, u, v - 20);
      g.quadraticCurveTo(u + 22, v - 45, u + 44, v - 34 + a);
      g.strokeStyle = 'white';
      g.lineWidth = 7;
      g.stroke();
    }
    if (game.eventId === 11 && game.turns >= 8)
      for (const side of [-1, 1])
        for (let j = 0; j < 16; j++) {
          const u = 450 + side * (328 + 62 * Math.sin(j * 5 + tm)),
            v = 300 + ((j * 173 + tm * 370) % 850);
          streak(u, v, j + tm * 6, 14, ['#ffdd68', '#ff7a9b', '#63efff'][j % 3], 5);
        }
    if (game.eventId === 12)
      for (let j = 0; j < 14; j++) {
        const t = (tm * 1.4 + j * 0.31) % 1;
        const [u, v] = proj(Math.sin(j * 7) * 5 + 0.1 * Math.sin(8 * t), 0, t * 3.5);
        g.globalAlpha = 0.65 * Math.sin(t * pi);
        streak(u, v, -1.56, 12 + t * 24, j % 2 ? '#fff4a2' : '#ff743e', 3);
      }
    g.globalAlpha = 1;
    if (game.growth[0].read10 > game.time) mark(game.ai > 0 ? -4 : 4, -8, 0, '◇', '#b9fcff');
    g.restore();
  }
  const matchFace = '"PingFang SC","Microsoft YaHei UI",system-ui,sans-serif';
  function plaque(x, y, w, h, r, color) {
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  }

  function stamp(label: string, x: number, y: number, size: number, tint: string) {
    g.save();
    g.font = '900 ' + size + 'px ' + matchFace;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = size * 0.18;
    g.lineJoin = 'round';
    g.strokeStyle = '#051029';
    g.strokeText(label, x, y + size * 0.075, 795);
    g.strokeText(label, x, y, 795);
    g.fillStyle = tint;
    g.fillText(label, x, y, 795);
    g.restore();
  }
  function showMomentum() {
    if (game.training >= 0 || game.lesson >= 0 || game.eventId < 0) return;
    const d = game.growth[0];
    const flowing = d.flow > 0,
      tint = flowing ? '#73fff2' : '#ffe392';
    g.save();
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    const hint =
      game.phase === 'ready' && game.round === 0 && game.delay <= tempo.countdown && game.delay > tempo.toss;
    const label = game.ignition()
      ? ['', '决燃', '炽热', '极限'][game.ignition()] +
        ' · ' +
        (game.turns ? game.turns + ' 拍' : events[game.eventId][0])
      : game.turns >= 6
        ? game.turns + '拍 · ' + (game.turns >= 16 ? '决胜' : game.turns >= 10 ? '加压' : '提速')
        : game.hot() && game.time - d.hotAt < 1.3
          ? '手感火热'
          : hint
            ? events[game.eventId].join(' · ')
            : events[game.eventId][0];
    g.font = '600 25px ' + matchFace;

    // Keep the server, ball and return target clear. The full event hint appears before the first serve.
    if (hint) {
      plaque(122, 1308, 656, 63, 20, '#08162ee0');
      g.fillStyle = tint;
      g.font = '800 31px ' + matchFace;
      g.fillText(label, 450, 1340, 620);
    } else if (game.phase !== 'point' && (game.ignition() || game.hot() || game.turns < 1)) {
      const w = game.ignition() ? 263 : game.turns >= 6 ? 229 : 195;
      plaque(20, 173, w, 51, 14, game.ignition() ? '#741f35ed' : '#0b2349e5');
      g.fillStyle = game.ignition() ? '#ffdc8b' : '#edf5ff';
      g.fillText(label, 20 + w / 2, 199, w - 15);
    }
    for (let i = 0; i < 2; i++) {
      const penalty = game.growth[i].scars;
      if (!penalty) continue;
      const cx = i ? 794 : 106;
      plaque(cx - 86, 238, 172, 42, 16, '#301921e6');
      g.fillStyle = '#ffbc87';
      g.font = '700 24px ' + matchFace;
      g.fillText('灼伤 −' + Number((penalty * 100).toFixed(2)) + '%', cx, 259, 151);
    }
    if (
      d.level &&
      game.time - d.promoted < 1.65 &&
      !game.calls[0].some((e) => e.ultimate && game.time - e.t < 1.12)
    ) {
      const elapsed = game.time - d.promoted;
      g.save();
      if (elapsed < 1.65) {
        const item = [names[d.perks[0]], pairs[game.duoKey(0)][d.level - 1]];
        g.translate(450, 195);
        g.globalAlpha = Math.min(1, (1.65 - elapsed) * 4);
        const pop = 1 + 0.09 * Math.sin(Math.min(1, elapsed * 4) * Math.PI);
        g.scale(pop, pop);
        plaque(-159, -29, 318, 58, 19, '#071838ee');
        g.font = '800 29px ' + matchFace;
        g.fillStyle = '#ffdb69';
        g.fillText('↑ ' + item[0], -105, 1, 88);
        g.fillStyle = '#ffffff';
        g.font = '600 24px ' + matchFace;
        g.fillText(item[1], 43, 1, 218);
      }

      g.restore();
    }

    g.restore();
  }
  // Match the court palette without covering the player with a second HUD.
  const callDock: { key?: string; time?: number; dir?: number }[] = [{}, {}];
  function callMark(kind, c) {
    g.strokeStyle = g.fillStyle = c;
    g.lineWidth = 2.5;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.beginPath();
    switch (kind) {
      case 0:
        g.moveTo(-1, -11);
        g.bezierCurveTo(11, -3, 9, 7, 2, 9);
        g.quadraticCurveTo(4, 4, 0, 1);
        g.quadraticCurveTo(-4, 5, -2, 9);
        g.quadraticCurveTo(-11, 6, -6, -4);
        g.lineTo(-4, 0);
        g.quadraticCurveTo(0, -4, -1, -11);
        break;
      case 1:
        g.moveTo(0, -10);
        g.lineTo(9, -10);
        g.lineTo(2, -2);
        g.lineTo(8, -2);
        g.lineTo(-6, 11);
        g.lineTo(-2, 2);
        g.lineTo(-8, 2);
        break;
      case 2:
        for (let i = 0; i < 6; i++) {
          g.rotate(Math.PI / 3);
          g.moveTo(0, 0);
          g.lineTo(0, -9);
          g.moveTo(-3, -8);
          g.lineTo(0, -5);
          g.lineTo(3, -8);
        }
        g.stroke();
        return;
      case 3:
        g.moveTo(-9, -2);
        g.lineTo(4, -2);
        g.bezierCurveTo(12, -2, 8, -12, 2, -7);
        g.moveTo(-6, 3);
        g.lineTo(3, 3);
        g.quadraticCurveTo(9, 4, 4, 8);
        g.stroke();
        return;
      case 4:
        g.moveTo(-10, 0);
        g.quadraticCurveTo(0, -12, 10, 0);
        g.quadraticCurveTo(0, 12, -10, 0);
        g.stroke();
        g.beginPath();
        g.arc(0, 0, 2.9, 0, Math.PI * 2);
        break;
      default:
        for (let i = 0; i < 4; i++) {
          g.rotate(Math.PI / 2);
          g.lineTo(0, -11);
          g.lineTo(2.8, -2.8);
        }
    }
    g.closePath();
    g.fill();
  }
  function showCalls() {
    if (game.phase === 'ready') return;
    const hazards = [],
      used = [];
    if (game.phase === 'live' && !game.ball.hidden) {
      hazards.push(proj(game.ball.x, game.ball.z, game.ball.h));
      if (game.ball.split) {
        hazards.push(proj(game.ball.ghost, game.ball.ghostZ ?? game.ball.z, game.ball.h));
        if (game.ball.dest && !game.ball.trimmed)
          hazards.push(proj(game.ball.third, game.ball.z, game.ball.h));
      }
      if (!game.ball.bounced) hazards.push(proj(game.ball.forecast ?? game.ball.tx, game.ball.tz));
    }
    const rank = (e) =>
      e.ultimate ? 4 : e.guest >= 0 ? 3 : e.name === '极限扑救' || e.name === '冰镜救球' ? 2 : 1;
    for (let side = 0; side < 2; side++) {
      const list = (game.calls[side] = game.calls[side].filter(
        (e) => game.time - e.t < (e.ultimate ? 1.12 : e.guest >= 0 ? 0.98 : 0.79),
      ));
      if (!list.length || showingUltimate(game)) continue;
      const newest = list[list.length - 1];
      const e = list.reduce((best, v) => (newest.t - v.t < 0.49 && rank(v) > rank(best) ? v : best), newest);
      const age = Math.max(0, game.time - e.t),
        hi = e.ultimate,
        mix = e.guest >= 0;
      const life = hi ? 0.96 : mix ? 0.84 : 0.72;
      if (age >= life) continue;
      const kind = mix ? e.guest : e.kind,
        c = ['#ff9366', '#ffdc53', '#9eefff', '#6effbc', '#e0abff', '#ffe797'][kind] || '#fff';
      const [px, head] = proj(
        side ? game.ai : game.x,
        side ? -game.aiZ : game.z,
        [2.69, 2.68, 2.42, 2.39, 2.79, 2.62][side ? game.opponent() : game.hero],
      );
      const dock = callDock[side],
        key = e.t + '|' + e.name;
      const same = dock.key === key && game.time >= dock.time;
      const size = (hi ? 27 : 25) - (side ? 1 : 0);
      g.save();
      g.font = '800 ' + size + 'px ' + matchFace;
      const tw = Math.min(156, Math.ceil(g.measureText(e.name).width)),
        w = (tw + 45) / 2;
      const center = clamp(px, 25, 875),
        inward = center < 450 ? 1 : -1;
      let best;
      // Pick a clear shoulder before using the space above the player.
      for (const dir of [inward, -inward, 0]) {
        const cx = clamp(center + dir * (w + 53), w + 18, 882 - w);
        const cy = clamp(head + (dir ? 5 : -47), game.ace ? 281 : 232, 1330);
        let score = (dir ? 0 : 7) + (same && dir !== dock.dir ? 24 : 0);
        if (dir && Math.abs(cx - center) < w + 40) score += 180;
        for (const [tx, ty] of hazards)
          if (Math.abs(cx - tx) < w + 30 && Math.abs(cy - ty) < 49) score += 100;
        for (const [ox, oy, ow] of used)
          if (Math.abs(cx - ox) < w + ow + 8 && Math.abs(cy - oy) < 47) score += 140;
        if (!best || score < best.score) best = { cx, cy, dir, score };
      }
      const { cx, cy, dir } = best;
      used.push([cx, cy, w]);
      Object.assign(dock, { key, time: game.time, dir });
      const enter = game.motionOK ? 1 - easeFlight(age / (kind === 1 ? 0.083 : 0.135)) : 0;
      const end = easeFlight((age - life + 0.185) / 0.185);
      const shift = game.motionOK ? end : 0;
      const a = (0.56 + 0.44 * (1 - enter)) * (1 - end) * (best.score >= 100 ? 0.52 : 1);
      const sign = dir || inward,
        tilt = kind === 3 ? Math.sin(enter * Math.PI) : 0;
      g.translate(
        cx + sign * ((kind === 1 ? -14 : -5) * enter + shift * 5),
        cy + enter * (kind === 0 ? 9 : 4) - tilt * 5 - shift * 8,
      );
      g.globalAlpha = a;
      // A feathered ink stroke gives contrast on the white lines without a framed card.
      const ink = g.createLinearGradient(-w - 6, 0, w + 9, 0);
      ink.addColorStop(0, '#07142a00');
      ink.addColorStop(0.12, '#07142acb');
      ink.addColorStop(0.7, '#07142ac2');
      ink.addColorStop(1, '#07142a00');
      g.save();
      g.transform(1, 0, -0.2, 1, 0, 0);
      g.fillStyle = ink;
      g.fillRect(-w - 6, -17, 2 * w + 15, 34);
      g.restore();
      g.save();
      g.translate(-w + 16, 0);
      if (kind === 2 || kind === 5) g.rotate(0.52 * enter);
      if (kind === 4 && enter) {
        g.globalAlpha = a * enter * 0.45;
        g.translate(-8, 0);
        callMark(kind, c);
        g.translate(8, 0);
        g.globalAlpha = a;
      }
      g.scale(1 + 0.22 * enter, 1 + 0.22 * enter);
      callMark(kind, c);
      g.restore();
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      g.lineWidth = 3.4;
      g.strokeStyle = '#07132ae0';
      g.strokeText(e.name, -w + 32, 1, tw);
      g.fillStyle = hi ? '#fff5d5' : '#fff';
      g.fillText(e.name, -w + 32, 1, tw);
      if (mix || hi) {
        const band = g.createLinearGradient(-w, 0, w, 0);
        band.addColorStop(0, fxColors[e.kind] || c);
        band.addColorStop(0.55, c);
        band.addColorStop(1, c + '00');
        g.fillStyle = band;
        g.fillRect(-w + 7, 16, (2 * w - 4) * (1 - enter * 0.8), 2);
      }
      g.restore();
    }
  }
  function drawStick(dx, dz) {
    g.save();
    g.translate(game.joy[0], game.joy[1]);
    const amount = Math.hypot(dx, dz);
    oval(0, 0, 94, 94, '#091d386b');
    g.strokeStyle = '#d6f8ff99';
    g.lineWidth = 3;
    g.stroke();
    if (amount > 0.03) {
      const a = Math.atan2(dz, dx);
      g.beginPath();
      g.arc(0, 0, 93, a - 0.56, a + 0.56);
      g.strokeStyle = '#7ffff0';
      g.lineWidth = 7;
      g.lineCap = 'round';
      g.stroke();
    }
    g.translate(dx * game.stickRadius, dz * game.stickRadius);
    oval(0, 4, 39, 39, '#05173888');
    oval(0, 0, 36, 36, '#ecffffcf');
    oval(0, 0, 26, 26, '#87eaf8bd');
    g.restore();
  }
  function oval(a, b, w, h, c) {
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(a, b, w, h, 0, 0, 7);
    g.fill();
  }
  function line(a, b, c, d, color, w) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(a, b);
    g.lineTo(c, d);
    g.stroke();
  }
  let beatStamp = '';
  function heatSound() {
    if (!(game.hot() || game.ignition()) || game.phase !== 'live' || !game.sound || !game.audio) return;
    const n = Math.floor(
        game.ignition()
          ? game.time * (game.ignition() >= 2 ? 4.4 : 4)
          : (game.time - game.growth[0].hotAt) * 3.5,
      ),
      tag = game.round + '-' + n;
    if (beatStamp === tag) return;
    beatStamp = tag;
    game.playCue('beat', n);
    if (game.ignition() && n % 4 === 2) game.playCue('accent');
    if (n === 0) game.playCue('heat');
  }
  let cueKey = '';
  function ignitionFX() {
    const tier = game.ignition();
    if (!tier) return;
    g.save();
    for (const side of [0, 1]) {
      g.save();
      g.translate(view.left + side * view.width, view.top);
      g.scale(side ? -1 : 1, 1);
      const grad = g.createLinearGradient(0, 0, 76, 0);
      grad.addColorStop(0, tier > 1 ? '#ff481967' : '#ff722942');
      grad.addColorStop(1, '#ff442200');
      g.fillStyle = grad;
      g.fillRect(0, 0, 76, view.height);
      if (game.motionOK)
        for (let i = 0; i < 14; i++) {
          const y =
              view.height - 30 - ((game.time * (185 + i * 7) + i * 229 + side * 327) % (view.height - 50)),
            u = 5 + ((i * 47) % 62);
          g.fillStyle = i % 3 ? '#ffb14f9a' : '#fff8acb5';
          g.beginPath();
          g.moveTo(u, y);
          g.lineTo(u + 4, y + 9);
          g.lineTo(u - 5, y + 26 + (i % 4) * 8);
          g.fill();
        }
      g.restore();
      if (game.motionOK && game.phase === 'live') {
        const [px, py] = proj(side ? game.ai : game.x, side ? -game.aiZ : game.z, 1);
        for (let i = 0; i < 6; i++) {
          const t = (game.time * 1.65 + i * 0.17) % 1;
          g.globalAlpha = 0.7 * Math.sin(t * Math.PI);
          g.fillStyle = i % 2 ? '#ffb451' : '#fff4bc';
          g.fillRect(px + (i % 2 ? 1 : -1) * (24 + i * 4 + 6 * Math.sin(t * 5)), py + 38 - 96 * t, 3, 6);
        }
        g.globalAlpha = 1;
      }
    }

    g.restore();
  }
  function courtAnnouncement() {
    if (game.ignition() && game.phase === 'ready' && game.stages.includes(game.round)) {
      if (game.delay <= 0.15) return;
      const age = tempo.serve - game.delay,
        tier = game.ignition();
      if (cueKey !== 'ignite' + game.round) {
        cueKey = 'ignite' + game.round;
        game.playCue('heat');
        game.playCue('ignite');
      }
      g.save();
      g.translate(450, 660);
      if (game.motionOK) {
        const t = clamp(age / 0.78, 0, 1);
        g.globalAlpha = (1 - t) * 0.68;
        g.strokeStyle = '#ffefac';
        g.lineWidth = 16 * (1 - t) + 1;
        g.beginPath();
        g.arc(0, 0, 80 + 540 * easeFlight(t), 0, 7);
        g.stroke();
        g.globalAlpha = clamp(age * 10, 0, 1) * clamp((game.delay - 0.15) * 5, 0, 1);
        g.translate(-130 * (1 - easeFlight(age / 0.2)), 0);
      }
      g.rotate(-0.085);
      stamp(['', '决燃时刻', '炽热加速', '极限对决'][tier], 0, -24, 96, '#ffdd24');

      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 7;
      g.strokeStyle = '#050b34';
      g.fillStyle = '#fff';
      g.font = '900 30px ' + matchFace;
      plaque(-288, 34, 576, 54, 19, '#0b1a39e8');
      g.fillStyle = '#ffffff';
      g.fillText(
        [
          '',
          awakenNames[game.hero] + ' 觉醒  ·  ' + (game.ball.to === 1 ? '我方' : '对方') + '发球',
          '节奏再提速  ·  守住落点',
          '场地事件关闭  ·  双方一格起手',
        ][tier],
        0,
        61,
      );
      g.restore();
      return;
    }

    if (game.training >= 0 || game.drilling) return;
    if (game.round === 0 && game.phase === 'ready' && game.delay > tempo.countdown) return;
    const initial = game.round === 0 && game.phase === 'ready' && game.delay > 0.9;
    const number = initial ? Math.min(3, Math.ceil((game.delay - 0.9) / 0.6)) : 0;
    const mark =
      game.score[0] >= game.finishLine && game.score[0] === game.score[1]
        ? game.quick
          ? '决胜球'
          : '平分'
        : game.ace
          ? game.score[0] > game.score[1]
            ? '我方赛点'
            : '对方赛点'
          : '';
    const serve = game.ball.to === 1 ? '我方发球' : '对方发球';
    let label = initial
      ? String(number)
      : game.phase === 'ready'
        ? game.delay > 1 && mark
          ? mark
          : serve
        : game.phase === 'live' && game.round === 0 && game.turns === 0 && game.ball.age < 0.34
          ? '开赛！'
          : '';
    if (!label) return;
    const key = game.round + '/' + label;
    if (cueKey !== key) {
      cueKey = key;
      if (initial) game.playCue('count');
    }
    const blue = game.ball.to === 1,
      accent = initial || label === mark ? '#ffdb5e' : blue ? '#65eeff' : '#ffa171';
    const age = initial
      ? number - (game.delay - 0.9) / 0.6
      : game.phase === 'ready'
        ? 1.35 - game.delay
        : game.ball.age;
    const pop = game.motionOK ? 1 + 0.115 * Math.sin(Math.PI * clamp(age / 0.23, 0, 1)) : 1;
    g.save();
    g.translate(450, initial ? 675 : game.phase === 'ready' ? 682 : 322);
    g.scale(pop, pop);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (initial) {
      const beat = game.motionOK ? Math.sin(Math.PI * age) : 0;
      oval(0, 0, 123 + beat * 9, 123 + beat * 9, '#0e173744');
      oval(0, 0, 114, 114, '#ffe875');
      oval(0, 0, 108, 108, '#081830f7');
      for (let k of [-1, 1]) {
        for (let j = 0; j < 3; j++) {
          const px = k * (139 + beat * 17 + j * 24);
          line(px, -17, px - k * 10, 0, '#fff7bd', 8);
          line(px - k * 10, 0, px, 17, '#fff7bd', 8);
        }
      }
      g.strokeStyle = accent;
      g.lineWidth = 10;
      g.lineCap = 'round';
      g.beginPath();
      g.arc(0, 0, 99, -Math.PI / 2, Math.PI * (1.5 - 2 * age));
      g.stroke();
      g.fillStyle = '#fff';
      g.font = '900 143px Arial';
      g.fillText(label, 0, 7);
    } else {
      if (game.phase === 'live') g.globalAlpha = clamp((0.34 - age) * 7, 0, 1);
      g.transform(1, -0.04, -0.1, 1, 0, 0);
      stamp(label, 0, 0, game.phase === 'live' ? 80 : 65, accent);
    }
    g.restore();
  }
  // Screen-space ball, lit from the upper left. All illusion lanes share this paint.
  // Count down to contact during the existing wind-up, then decay with the outgoing shot.
  function contactAge(p) {
    return (p.age || 0) + Math.max(0, (p.stop || 0) - game.hitstop);
  }
  // The shell closes during the actual pause. The break tracks simulation time.
  function drawFusionCue(p, bx, by) {
    if (!game.motionOK || p.bounced || p.camping) return;
    const t = p.age / p.duration;
    const ice = p.iceCut && p.finisher !== 1;
    if (ice) {
      const start = p.iceCut - 0.13;
      const hold = 0.13 * p.duration;
      const age = (t - start) * p.duration;
      if (age < -0.055 || age > hold + 0.16) return;
      const release = clamp((age - hold) / 0.16, 0, 1),
        form = clamp((age + 0.055) / 0.095, 0, 1);
      g.save();
      g.translate(bx, by);
      g.rotate(0.18 + release * 0.42);
      g.globalAlpha = 0.87 * form * (1 - release);
      for (let i = 0; i < 6; i++) {
        g.rotate(Math.PI / 3);
        const radius = 25 + 17 * (1 - form) + release * (i % 2 ? 48 : 77);
        g.beginPath();
        g.moveTo(radius, -9);
        g.lineTo(radius + 15, 0);
        g.lineTo(radius, 11);
        g.lineTo(radius + 4, 0);
        g.closePath();
        g.fillStyle = i % 2 ? '#92eaffae' : '#d6ffff94';
        g.fill();
        g.strokeStyle = '#eaffff';
        g.lineWidth = 1.8;
        g.stroke();
        if (i % 2 && release > 0) {
          line(radius, 0, radius + 9, -7, '#ffe448', 3);
          line(radius + 9, -7, radius + 22, 1, '#fffac7', 2);
        }
      }
      g.restore();
    } else if (p.mix === 1 && p.dash && game.time - p.flashAt < 0.17) {
      const u = (game.time - p.flashAt) / 0.17;
      g.save();
      g.translate(bx, by);
      g.rotate(p.dash === 2 ? 0.41 : -0.41);
      g.globalAlpha = 0.85 * (1 - u);
      for (const side of [-1, 1]) {
        g.scale(-1, 1);
        g.beginPath();
        g.ellipse(0, 0, 46 + u * 62, 23 + u * 26, 0, -1.1, 1.1);
        g.strokeStyle = side === 1 ? '#99ffef' : '#ffed73';
        g.lineWidth = 5 - 3 * u;
        g.stroke();
      }
      g.restore();
    }
  }
  function drawBlade() {
    const p = game.ball,
      id = p.volleyId;
    if (!p.blade || id == null || game.phase !== 'live' || !game.motionOK || p.age > 0.46) return;
    const [a, b, s] = proj(p.sx, p.sz, p.sh),
      u = p.age / 0.46,
      e = 1 - (1 - u) ** 3;
    const hue = palette[id],
      side = Math.sign(p.tx - p.sx) || 1;
    const scale = clamp(s / 57, 0.69, 1.29);
    g.save();
    g.translate(a + side * scale * (18 + 60 * e), b + (p.to ? -1 : 1) * scale * 28 * e);
    g.scale(side * scale, (p.to ? 1 : -1) * scale);
    function bow(radius, bend, weight, color, alpha) {
      g.globalAlpha = alpha * (1 - u) ** 1.32;
      g.beginPath();
      g.moveTo(-radius, 0);
      g.quadraticCurveTo(-0.12 * radius, -bend, radius, 0);
      g.quadraticCurveTo(0, -bend + weight, -radius, 0);
      g.fillStyle = color;
      g.fill();
    }
    g.rotate([-0.29, -0.41, 0.19, -0.36, -0.21, -0.24][id]);
    const r = 49 + e * 92;
    bow(r, r * 0.65, 24, hue, 0.84);
    bow(r * 0.96, r * 0.68, 9, '#ffffff', 0.99);
    if (id === 0) {
      // Expanding ember cone and a second pressure rim.
      g.translate(0, 18);
      bow(r * 1.14, 108, 26, '#ffad27', 0.89);
      for (let j = 0; j < 12; j++) {
        const v = j * 2.4,
          k = 20 + ((j % 3) + 2) * 26 * e;
        g.globalAlpha = 0.91 * (1 - u);
        line(
          Math.cos(v) * k,
          Math.sin(v) * k * 0.73,
          Math.cos(v) * (k + 17),
          Math.sin(v) * (k + 17) * 0.73,
          j % 2 ? '#ff6c21' : '#ffe699',
          5 - (j % 3),
        );
      }
    } else if (id === 1) {
      for (let j = -1; j < 2; j++) {
        const y = j * 29 + 12,
          rush = r * (j ? 0.93 : 1.5);
        g.globalAlpha = 0.76 * (1 - u) ** 2;
        for (const w of [13, 3]) {
          g.strokeStyle = w === 3 ? '#fffef3' : '#ffcc30';
          g.lineWidth = w;
          g.beginPath();
          g.moveTo(-rush, y + 22);
          g.lineTo(-13, y);
          g.lineTo(-31, y + 15);
          g.lineTo(rush, y - 36);
          g.stroke();
        }
      }
    } else if (id === 2) {
      for (let j = 0; j < 8; j++) {
        g.save();
        g.rotate((j * Math.PI) / 4 + e * 0.3);
        g.translate(0, -31 - e * (39 + 13 * (j % 2)));
        g.globalAlpha = 0.8 * (1 - u);
        g.fillStyle = j % 2 ? '#73eaff' : '#d7ffff';
        g.beginPath();
        g.moveTo(0, -20);
        g.lineTo(7, 1);
        g.lineTo(0, 16);
        g.lineTo(-5, 3);
        g.closePath();
        g.fill();
        line(0, -15, 0, 13, 'white', 1.5);
        g.restore();
      }
    } else if (id === 3) {
      g.rotate(e * 2.6);
      g.scale(1, 0.57);
      for (let j = 0; j < 3; j++) {
        g.rotate(2.094);
        g.translate(0, 21);
        bow(r * 0.84, 139, 34, j === 1 ? 'white' : '#5dffcc', 0.82);
      }
    } else if (id === 4) {
      for (const j of [-1, 1]) {
        g.save();
        g.translate(j * e * 77, j * 20);
        g.rotate(j * 0.62);
        bow(r * 0.85, r * 0.92, 23, j === 1 ? '#c383ff' : '#ff78cf', 0.88);
        g.restore();
      }
    } else {
      for (let j = 0; j < 5; j++) {
        const angle = e * 0.94 + j * 1.257,
          x = Math.cos(angle) * r * 0.87,
          y = Math.sin(angle) * r * 0.58;
        g.save();
        g.translate(x, y);
        g.rotate(0.31);
        g.globalAlpha = 1 - u;
        g.fillStyle = '#fff8b4';
        g.beginPath();
        for (let i = 0; i < 8; i++) {
          const size = i % 2 ? 5 : 21;
          g.lineTo(size * Math.cos(i * 0.7854), size * Math.sin(i * 0.7854));
        }
        g.closePath();
        g.fill();
        g.restore();
      }
    }
    g.restore();
  }
  function drawSlide() {
    if (game.phase !== 'live') return;
    for (let i = 0; i < 2; i++) {
      const d = game.growth[i],
        r = d.recoil;
      if (!r) continue;
      const t = game.time - r.at;
      if (t < 0 || t > 0.68) continue;
      const dir = i ? -1 : 1;
      const [px, py, sc] = proj(i ? game.ai : game.x, dir * (i ? game.aiZ : game.z));
      const amount = clamp(r.power * 1.2, 0.28, 1);
      g.save();
      g.translate(px, py);
      g.scale(sc, sc * dir);
      g.globalAlpha = clamp((0.51 - t) * 3.7, 0, 1) * amount;
      const reach = clamp((i ? game.aiZ : game.z) - r.depth, 0, 1.6) + 0.65;
      for (const side of [-1, 1]) {
        const fx = side * 0.32;
        const trail = g.createLinearGradient(0, -reach, 0, 0.18);
        trail.addColorStop(0, '#ff592200');
        trail.addColorStop(0.7, '#ff4211');
        trail.addColorStop(1, '#fff5a9');
        g.fillStyle = trail;
        g.beginPath();
        g.moveTo(fx - 0.085, 0.14);
        g.lineTo(fx * 0.86, -reach);
        g.lineTo(fx + 0.09, 0.14);
        g.fill();
        for (let j = 0; j < 5; j++) {
          const u = clamp(t * 2.9 - j * 0.085, 0, 1),
            a = fx + side * u * (0.65 + 0.22 * j),
            b = -u * reach * 0.87 - Math.sin(u * Math.PI) * (0.14 + j * 0.09);
          line(a, b, a - side * 0.12, b + 0.11, j % 2 ? '#fff6a0' : '#ff771d', 0.054 * (1 - u) + 0.01);
        }
      }
      g.restore();
      if ((r.guard || r.power > 0.41) && !game.calls[i].some((e) => game.time - e.t < 0.8)) {
        g.save();
        g.globalAlpha = clamp((0.68 - t) * 5, 0, 1);
        g.translate(clamp(px + (px > 450 ? -1 : 1) * (sc * 0.98 + 92), 100, 800), py - sc * 0.83);
        const w = r.guard ? 164 : 182;
        plaque(-w / 2, -23, w, 46, 13, '#501e18eb');
        g.fillStyle = '#ffdf8a';
        g.textBaseline = 'middle';
        g.textAlign = 'center';
        g.font = '800 28px ' + matchFace;
        g.fillText(
          r.guard
            ? '格挡震退'
            : r.depth > 11.17
              ? '底线压制'
              : '震退 ' + Math.min(r.power, 11.4 - r.depth).toFixed(1) + 'm',
          0,
          0,
        );
        g.restore();
      }
    }
  }
  function frameImpact() {
    const { x, y, zoom } = impactTransform(game.ball, game.hitstop, game.phase, game.motionOK);
    if (zoom === 1) return;
    g.translate(450 + x, 800 + y);
    g.scale(zoom, zoom);
    g.translate(-450, -800);
  }
  // Ink wedges share the outgoing direction and leave the ball centre clear.
  function inkBurst(px, py, t, power) {
    const [tx, ty] = proj(game.ball.tx, game.ball.tz);
    const k = 1 - t / 0.19,
      hue = fxColors[game.ball.element] || '#7efbff';
    g.save();
    g.rotate(Math.atan2(ty - py, tx - px));
    for (let j = 0; j < 13; j++) {
      const a = j * 2.4,
        len = (j % 3 === 0 ? 148 : 68) + ((j * 17) % 57);
      const start = 28 + (1 - k) * len,
        w = ((j % 4) + 2) * k;
      g.save();
      g.rotate(a);
      g.globalAlpha = k * k * 0.86;
      g.fillStyle = j % 3 === 0 ? '#1c1c42' : j % 3 === 1 ? hue : '#fff';
      g.beginPath();
      g.moveTo(start, 0);
      g.lineTo(start + len * 0.18, w);
      g.lineTo(start + len * k * (power === 4 ? 1.25 : 0.85), 0);
      g.lineTo(start + len * 0.23, -w);
      g.fill();
      g.restore();
    }
    g.restore();
  }
  function contactLight() {
    if (!game.motionOK || game.phase !== 'live') return;
    const t = contactAge(game.ball),
      power = game.ball.force || 0;
    const life = power >= 3 ? 0.215 : 0.155;
    if (!(t >= 0 && t < life)) return;
    const f = t / life;
    const [x, y] = proj(game.ball.sx, game.ball.sz, game.ball.sh);
    g.save();
    g.translate(x, y);
    const radius = [51, 67, 88, 128, 174][power] * (1 + f * 0.55);
    const heading = Math.atan2((game.ball.tz - game.ball.sz) * 0.75, game.ball.tx - game.ball.sx);
    g.save();
    g.rotate(heading);
    g.lineCap = 'round';
    g.globalAlpha = 1 - f * f;
    const color = power >= 4 ? fxColors[game.focus?.id ?? game.hero] : '#ffe126';
    const count = power >= 3 ? 15 : 9;
    for (let i = 0; i < count; i++) {
      g.rotate((Math.PI * 2) / count);
      const r = (0.55 + 0.055 * ((i * 7) % 9)) * radius,
        lo = (0.12 + 0.71 * f) * r,
        hi = (0.68 + 0.35 * f) * r;
      g.beginPath();
      g.moveTo(lo, -4 * (1 - f));
      g.lineTo(hi, 0);
      g.lineTo(lo, 5 * (1 - f));
      g.fillStyle = i % 3 === 0 ? color : '#ffffef';
      g.fill();
      if (power > 1 && i % 2 === 0) oval(hi * 1.2, 0, 4 * (1 - f), 4 * (1 - f), color);
    }
    g.beginPath();
    g.arc(0, 0, 14 + f * radius * 0.6, 0, Math.PI * 2);
    g.strokeStyle = '#fffece';
    g.lineWidth = 6 * (1 - f);
    g.stroke();
    g.restore();
    const light = g.createRadialGradient(0, 0, 0, 0, 0, radius);
    light.addColorStop(0, '#ffffff');
    light.addColorStop(0.24, '#fffffaaf');
    light.addColorStop(1, '#ffffff00');
    g.globalAlpha = (1 - f) ** 2 * (power === 2 ? 0.46 : 0.9);
    g.fillStyle = light;
    g.fillRect(-radius, -radius, radius * 2, radius * 2);
    if (power >= 3) {
      inkBurst(x, y, t, power);
      g.globalAlpha = (1 - f) ** 3 * (power === 4 ? 0.13 : 0.065);
      g.fillStyle = '#fff';
      g.fillRect(view.left - x - 40, view.top - y - 40, view.width + 80, view.height + 80);
      g.globalAlpha = (1 - f) ** 2 * 0.85;
      g.rotate(-0.32);
      for (let i = 0; i < 4; i++) {
        g.rotate(Math.PI / 2);
        g.beginPath();
        g.moveTo(18, -5);
        g.lineTo(radius * (i % 2 ? 0.91 : 0.54), 0);
        g.lineTo(18, 5);
        g.fill();
      }
    }
    g.restore();
  }
  function squashBall(p) {
    if (!game.motionOK || (!p.force && !p.bounced)) return;
    let stretch = 1,
      angle = 0;
    if (p.bounced) {
      const f = clamp((p.age - p.touchAge) / 0.14, 0, 1);
      stretch = 1 + 0.66 * (1 - f) ** 1.6 * Math.cos(f * 6.9);
    } else {
      const age = contactAge(p);
      if (age < 0 || age > 0.22) return;
      const [ax, ay] = proj(p.sx, p.sz, p.sh),
        [bx, by] = proj(p.tx, p.tz);
      angle = Math.atan2(by - ay, bx - ax);
      const depth = [0, 0.33, 0.39, 0.46, 0.51][p.force];
      const f = clamp(p.age / 0.17, 0, 1);
      // Flatten on the strings, then stretch along the actual departure vector.
      stretch =
        1 -
        depth * (1 - clamp(f / 0.31, 0, 1)) ** 2 +
        depth * 1.24 * Math.sin(Math.PI * clamp((f - 0.08) / 0.92, 0, 1)) ** 1.6;
    }
    g.rotate(angle);
    g.scale(stretch, stretch ** -0.84);
    g.rotate(-angle);
  }
  function tennisBall(px, py, scale, p) {
    const release = game.phase === 'ready' ? clamp(1 - game.delay / tempo.toss, 0, 1) : 1;
    const size = clamp(scale * 0.398, 15, 27) * (0.69 + 0.31 * release),
      t = p.age ?? game.time;
    const kind = p.element ?? -1;
    g.save();
    g.translate(px, py);
    g.scale(size, size);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (kind >= 0) {
      g.save();
      const tint = fxColors[kind],
        radius = p.finisher >= 0 ? 2.4 : 1.75;
      let halo = g.createRadialGradient(0, 0, 1, 0, 0, radius);
      halo.addColorStop(0, tint + 'a8');
      halo.addColorStop(1, tint + '00');
      oval(0, 0, radius, radius, halo);
      g.rotate(t * (kind === 3 ? 7 : 4));
      for (let j = 0; j < 3; j++) {
        g.rotate(2.0944);
        g.strokeStyle = j === 0 ? '#fff9dc' : tint;
        g.lineWidth = 0.09;
        g.globalAlpha = 0.85;
        g.beginPath();
        if (kind === 1) {
          g.moveTo(0.97, -0.36);
          g.lineTo(1.58, -0.1);
          g.lineTo(1.24, 0.09);
          g.lineTo(1.4, 0.51);
        } else if (kind === 2 || kind === 5) {
          const tip = 1.52 + 0.16 * Math.cos(16 * t + j);
          g.moveTo(1.06, 0);
          g.lineTo(1.28, -0.1);
          g.lineTo(tip, 0);
          g.lineTo(1.28, 0.1);
          g.closePath();
          g.fillStyle = kind === 5 ? '#ffe983' : '#a2f6ff';
          g.fill();
        } else if (kind === 0) {
          g.moveTo(0.95, -0.34);
          g.quadraticCurveTo(1.61, -0.12, 1.22, 0.88 + 0.22 * Math.sin(22 * t + j));
          g.quadraticCurveTo(1.2, 0.42, 0.94, 0.31);
          g.fillStyle = j ? '#ff7339' : '#ffcb40';
          g.fill();
        } else {
          g.ellipse(0, 0, kind === 4 ? 1.6 : 1.45, 1.16, 0.35, -0.73, 0.48);
        }
        g.stroke();
      }
      g.restore();
    }
    squashBall(p);
    const felt = g.createRadialGradient(-0.36, -0.5, 0.05, -0.2, -0.24, 1.22);
    felt.addColorStop(0, '#fff98a');
    felt.addColorStop(0.48, '#ecf425');
    felt.addColorStop(0.78, '#badd12');
    felt.addColorStop(1, '#67a927');
    oval(0, 0, 1.04, 1.04, '#ffffff');
    oval(0, 0, 0.96, 0.96, felt);
    g.save();
    g.clip();
    g.rotate(-0.62 + t * (p.spin < 0 ? -1 : 1) * (3.7 + Math.min(3, Math.abs(p.spin || 0))));
    g.beginPath();
    for (const sign of [-1, 1]) {
      const bias = 0.13 * Math.sin(t * 7);
      g.moveTo(sign * 0.94 + bias, -0.73);
      g.bezierCurveTo(sign * 0.17 + bias, -0.57, sign * 0.17 + bias, 0.57, sign * 0.94 + bias, 0.73);
    }
    g.strokeStyle = '#709522';
    g.lineWidth = 0.235;
    g.stroke();
    g.strokeStyle = '#fffef0';
    g.lineWidth = 0.16;
    g.stroke();
    g.restore();
    g.beginPath();
    g.arc(0, 0, 0.94, 0, Math.PI * 2);
    g.strokeStyle = '#14373b';
    g.lineWidth = 0.115;
    g.stroke();
    g.beginPath();
    g.arc(0, 0, 0.8, 3.62, 4.74);
    g.strokeStyle = '#ffffdc';
    g.lineWidth = 0.107;
    g.stroke();
    oval(-0.35, -0.53, 0.135, 0.088, '#ffffffeb');
    g.restore();
  }
  function draw(dx: number, dz: number, screen: ScreenFrame = designFrame) {
    view = screen;
    heatSound();
    g.save();
    frameImpact();
    drawBlade();
    drawSlide();
    contactLight();
    let [l, m] = proj(game.ball.forecast ?? game.ball.tx, game.ball.tz);
    if (game.phase === 'live' && game.ball.finisher === 1 && game.ball.hidden && game.ball.age > 0.24) {
      g.save();
      g.fillStyle = '#161b4152';
      g.fillRect(view.left, view.top, view.width, view.height);
      for (let j = 0; j < 12; j++)
        oval(
          j * 90 - 35 + 16 * Math.sin(game.time * 6 + j),
          view.top - 27 + 18 * Math.cos(j),
          139,
          120 + (j % 3) * 14,
          '#25224b99',
        );
      g.restore();
    }
    if (game.ball.finisher === 1 && game.ball.strike != null && game.time - game.ball.strike < 0.32) {
      const t = game.time - game.ball.strike,
        [px, py] = proj(game.ball.tx, game.ball.tz);
      g.save();
      g.globalAlpha = Math.max(0, 1 - t / 0.32);
      if (game.motionOK) {
        g.fillStyle = '#dbeaff2b';
        g.fillRect(view.left, view.top, view.width, view.height);
      }
      for (let j = -1; j <= 1; j++)
        for (let i = 0; i < 10; i++) {
          const h = (n) =>
            px + j * (10 - n) * 14 + (n === 10 ? 0 : Math.sin(n * 7.7 + j + Math.floor(t * 17)) * 26);
          line(
            h(i),
            view.top + ((py - view.top) * i) / 10,
            h(i + 1),
            view.top + ((py - view.top) * (i + 1)) / 10,
            j ? '#ac79ff' : '#499dff',
            j ? 6 : 20,
          );
          line(
            h(i),
            view.top + ((py - view.top) * i) / 10,
            h(i + 1),
            view.top + ((py - view.top) * (i + 1)) / 10,
            '#f3fcff',
            j ? 2 : 7,
          );
        }
      g.restore();
    }
    if (game.ball.decoy && game.time - game.ball.decoy < 0.12 && game.ball.hidden) {
      const [fx, fy] = proj(game.ball.fakeX, game.ball.tz);
      for (let i = 0; i < 8; i++)
        line(
          fx + (i % 2) * 22,
          view.top + ((fy - view.top) * i) / 8,
          fx + ((i + 1) % 2) * 22,
          view.top + ((fy - view.top) * (i + 1)) / 8,
          '#c696ff',
          9,
        );
    }
    if (game.phase === 'live' && game.ball.combo && !game.ball.hidden) {
      const [bx, by] = proj(game.ball.x, game.ball.z, game.ball.h);
      g.save();
      drawFusionCue(game.ball, bx, by);
      if (game.ball.locked && game.time - game.ball.locked < 0.32 && !game.ball.split) {
        const f = (game.time - game.ball.locked) / 0.32;
        g.save();
        g.translate(l, m);
        g.globalAlpha = 1 - f;
        g.strokeStyle = '#ffe077';
        g.lineWidth = 4;
        for (let j = 0; j < 4; j++) {
          g.rotate(Math.PI * 0.5);
          g.beginPath();
          g.arc(0, 0, 27 + 18 * (1 - f), 0.14, 1.19);
          g.stroke();
        }
        g.restore();
        g.globalAlpha = 1 - f;
        for (let j = 1; j <= 4; j++) {
          const a = j / 4,
            px = bx + (l - bx) * a,
            py = by + (m - by) * a - 68 * Math.sin(a * Math.PI);
          const b = a - 0.25;
          line(bx + (l - bx) * b, by + (m - by) * b - 68 * Math.sin(b * Math.PI), px, py, '#ffd14e', 3);
          const sz = (j === 4 ? 28 : 10) * (1 + f);
          line(px - sz, py, px + sz, py, '#ffcf38', 6);
          line(px, py - sz, px, py + sz, '#fffbe9', 5);
        }
      }
      if (game.ball.flashAt && game.time - game.ball.flashAt < 0.14) {
        g.globalAlpha = 1 - (game.time - game.ball.flashAt) / 0.14;
        for (let i = -3; i <= 3; i++)
          line(
            bx + i * 12,
            by,
            bx + i * 27 + (game.ball.sx - game.ball.tx) * 14,
            by + (game.ball.to ? 145 : -145),
            i % 2 ? '#ffea50' : '#f2ffff',
            i % 2 ? 5 : 3,
          );
      }
      g.restore();
    }
    if (
      !game.ball.hidden &&
      game.phase === 'live' &&
      !game.ball.to &&
      (!game.ball.bounced || game.time - game.lastDrop < 0.26)
    ) {
      const locked = game.contactZone().ready;
      if (locked && !game.ball.arrived) {
        game.ball.arrived = true;
        game.playCue('ready');
      }
      for (let px of game.ball.split && game.ball.dest
        ? game.ball.dest
            .filter((_, i) => !game.ball.trimmed || i !== game.ball.cutLane)
            .map((n) => proj(n, game.ball.tz)[0])
        : game.ball.split
          ? [l, proj(game.ball.fakeTarget ?? -game.ball.tx, game.ball.tz)[0]]
          : [l]) {
        if (px < 18 || px > 882) {
          g.save();
          g.font = 'bold 36px Arial';
          g.fillStyle = '#ffe778';
          g.fillText(px < 18 ? '◀' : '▶', px < 18 ? 6 : 855, m);
          g.restore();
        }
      }
    }
    if (game.phase !== 'point' && (!game.ball.hidden || game.ball.age < 0.29)) {
      for (let fake of game.ball.split && game.ball.dest && !game.ball.trimmed
        ? [2, 1, 0]
        : game.ball.split
          ? [1, 0]
          : [0]) {
        let [center, ballY, ballScale] = proj(
          fake === 2 ? game.ball.third : fake ? game.ball.ghost : game.ball.x,
          fake === 1 && game.ball.ghostZ != null ? game.ball.ghostZ : game.ball.z,
          Math.max(0.18, game.ball.h),
        );

        if (!fake && game.ball.split && game.ball.age > 0.16 && game.ball.age < 0.31) {
          const pulse = Math.sin((Math.PI * (game.ball.age - 0.16)) / 0.15),
            y = ballY - ballScale * 0.2 - 22;
          g.save();
          g.translate(center, y);
          g.scale(0.65 + 0.55 * pulse, 0.65 + 0.55 * pulse);
          g.shadowColor = '#b6eaff';
          g.shadowBlur = 12;
          g.fillStyle = '#fff';
          g.beginPath();
          g.moveTo(0, -18);
          for (const [dx, dy] of [
            [4, -4],
            [15, 0],
            [4, 4],
            [0, 18],
            [-4, 4],
            [-15, 0],
            [-4, -4],
          ])
            g.lineTo(dx, dy);
          g.closePath();
          g.fill();
          g.restore();
        }
        tennisBall(center, ballY, ballScale, game.ball);
      }
    }
    game.sparks = game.sparks.filter((e) => game.time - e.time < 0.28);
    for (const e of game.sparks) {
      let t = (game.time - e.time) / 0.28,
        [a, b, s] = proj(e.a, e.b, e.h),
        y = b,
        d = e.size * (0.25 + t);
      g.save();
      g.globalAlpha = Math.max(0, 1 - t);
      for (let j = 0; j < 10; j++) {
        let angle = j * 0.6283,
          dx = Math.cos(angle) * d,
          dy = Math.sin(angle) * d * (e.h ? 1 : 0.4);
        line(a + dx * 0.65, y + dy * 0.65, a + dx, y + dy, e.col, 5);
      }
      g.restore();
    }
    game.extraFX = game.extraFX.filter((e) => game.time - e.time < 0.33);
    for (let e of game.extraFX) {
      const [u, v, s] = proj(e.x, e.z, e.h),
        t = (game.time - e.time) / 0.33;
      g.save();
      g.globalAlpha = 1 - t;
      g.strokeStyle = e.col;
      g.lineWidth = 8 * (1 - t);
      g.beginPath();
      g.ellipse(u, v, 12 + e.r * t * s * 1.65, 7 + e.r * t * s * 0.81, 0, 0, 7);
      g.stroke();
      g.restore();
    }
    g.restore();
    if (game.ace && game.training < 0) {
      g.save();
      g.strokeStyle = '#ff622d';
      g.globalAlpha = 0.45 + 0.25 * Math.sin(game.time * 6);
      g.lineWidth = 14;
      g.strokeRect(view.left, view.top, view.width, view.height);
      g.restore();
    }
    if (game.hot() && game.phase === 'live') {
      const t = game.time - (game.growth[0].rush ?? -10);
      g.save();
      g.globalAlpha = 0.35 + 0.13 * Math.sin(game.time * 14);
      const edge = g.createLinearGradient(view.left, 0, view.left + view.width, 0);
      edge.addColorStop(0, '#ff6825');
      edge.addColorStop(0.055, '#ff792600');
      edge.addColorStop(0.945, '#ff792600');
      edge.addColorStop(1, '#ff6825');
      g.fillStyle = edge;
      g.fillRect(view.left, view.top, view.width, view.height);
      if ((t >= 0 && t < 0.34) || (game.ball.surgeShot && game.ball.age < 0.22)) {
        for (let j = 0; j < 14; j++) {
          const x0 = view.left + (j % 2) * view.width,
            y0 = view.top + ((j + 1) * view.height) / 15;
          line(
            x0,
            y0,
            x0 + (450 - x0) * (0.13 + 0.08 * Math.sin(27 * j + game.time * 22)),
            y0 + (800 - y0) * 0.1,
            '#ffef9a',
            3,
          );
        }
      }
      g.restore();
    }

    if (showingUltimate(game)) {
      const [x, y] = proj(game.focus.sx, game.focus.sz, game.focus.sh);
      actionPulse(game, g, view, x, y);
    }
    if (game.focus && game.phase === 'live' && game.time - game.focus.time < 0.32) {
      let u = clamp((game.time - game.focus.time + 0.38 - game.hitstop) / 0.7, 0, 1),
        v = Math.sin(u * Math.PI);
      const [ox, oy] = proj(game.focus.sx, game.focus.sz, game.focus.sh),
        c = fxColors[game.focus.id];
      g.save();
      const shade = g.createRadialGradient(ox, oy, 125, ox, oy, 1230);
      shade.addColorStop(0, '#060b2300');
      shade.addColorStop(1, '#080d2ac9');
      g.globalAlpha = v;
      g.fillStyle = shade;
      g.fillRect(view.left, view.top, view.width, view.height);
      g.translate(ox, oy);
      g.globalCompositeOperation = 'lighter';
      // The contact flash peaks at racquet extension, then falls away before the bounce.
      const flashAmt = game.motionOK ? 0.45 * Math.pow(v, 7) : 0;
      g.globalAlpha = flashAmt;
      const flare = g.createRadialGradient(0, 0, 0, 0, 0, 78);
      flare.addColorStop(0, 'white');
      flare.addColorStop(0.22, c + 'bd');
      flare.addColorStop(1, c + '00');
      g.fillStyle = flare;
      g.fillRect(-114, -114, 228, 228);
      g.rotate(-0.24);
      g.scale(1, 0.058);
      g.scale(2, 1);
      g.fillRect(-114, -114, 228, 228);
      g.restore();
    }

    if (game.phase === 'live') {
      const [u, v] = proj(game.x, game.z),
        age = game.grade ? game.time - game.grade.time : 10;
      const planted = !game.ball.to && !game.ball.bounced && game.contactZone().ready;
      const pop = age >= 0 && age < 0.54,
        perfect = pop && game.grade.quality === 2;
      if (planted || (pop && !showingUltimate(game))) {
        const shot = game.swings[0];
        const action =
          shot && shot.t === game.grade?.time
            ? game.dive[0] === shot.t
              ? '扑救!'
              : shot.volleyId >= 0
                ? '截击!'
                : shot.high
                  ? '扣杀!'
                  : shot.volley
                    ? '拦网!'
                    : ''
            : '';
        const txt = planted
          ? '已到位'
          : action || (perfect ? '完美!' : game.grade.quality === 1 ? '很棒!' : '回击!');
        const lift = pop && game.motionOK && !planted ? Math.sin(Math.PI * clamp(age / 0.22, 0, 1)) : 0;
        g.save();
        g.globalAlpha = planted ? 1 : clamp((0.54 - age) * 6, 0, 1);
        const dir = u > 465 ? -1 : 1;
        g.translate(clamp(u + dir * 191, 132, 768), clamp(v - 231 - (planted ? 0 : age * 95), 487, 1275));
        g.rotate(-0.11);
        g.scale(1 + lift * 0.22, 1 + lift * 0.22);
        stamp(
          txt,
          0,
          0,
          planted ? 51 : perfect ? 78 : 55,
          planted ? '#acff14' : perfect ? '#ffdf10' : '#fff',
        );
        if (planted && game.ball.plant > 0) {
          plaque(-75, 36, 150, 11, 5, '#10234b');
          plaque(-73, 38, 146 * clamp(game.ball.plant / 0.19, 0, 1), 7, 3, '#abff17');
        }
        g.restore();
      }
    }
    previewLane();
    eventDraw10();
    ignitionFX();
    if (game.phase === 'point') {
      if (game.lesson < 0 && !game.drilling) pointCard(game, g, view);
    } else {
      if (!showingUltimate(game)) showMomentum();
      showCalls();
      courtAnnouncement();
      ultimateCard(game, g, images, view);
    }
    if (game.joy) drawStick(dx, dz);
  }

  return draw;
}
