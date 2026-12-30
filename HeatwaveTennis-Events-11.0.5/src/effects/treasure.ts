import type { Match } from '../core/match';
type Brush = CanvasRenderingContext2D;
type Project = (x: number, z: number, h?: number) => number[];
const ink = '#172449';
const gold = '#ffea53';
const mint = '#79ffef';

function poly(g: Brush, points: number[], color: string | CanvasGradient, edge?: string, weight = 3) {
  g.beginPath();
  g.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  if (edge) {
    g.lineWidth = weight;
    g.strokeStyle = edge;
    g.stroke();
  }
}

function gem(g: Brush, size: number) {
  g.save();
  g.scale(size, size);
  poly(g, [-31, -5, -16, -23, 16, -23, 31, -5, 0, 27], mint, ink, 5);
  poly(g, [-30, -5, 30, -5, 0, 25], '#0289ea');
  poly(g, [-13, -5, 13, -5, 0, 25], '#1ad9fc');
  poly(g, [-30, -5, -16, -22, -12, -5], '#ffffff');
  poly(g, [-12, -5, 0, -22, 13, -5], '#dffffe');
  poly(g, [-29, -4, -15, -20, -12, -4], '#ffffff');
  g.restore();
}

export function drawTreasure(game: Match, g: Brush, project: Project, font: string) {
  const c = game.treasure;
  if (!c || game.phase !== 'live') return;
  const age = game.time - c.contact;
  const done = c.route === 'steady' ? c.hits >= 2 : c.route === 'first' ? c.hits >= 1 : c.sides === 3;
  const hunt = c.gem && !c.collected;
  if (done && !hunt && age > 1.1) return;
  g.save();
  g.lineJoin = 'round';
  const pulse = game.motionOK ? Math.sin(game.time * 5) : 0;
  if (!done)
    for (let i = 0; i < 2; i++) {
      if (c.route !== 'steady' && c.sides & (1 << i)) continue;
      const lane = i ? 3 : -3;
      const [x, y, k] = project(lane, -6.35);
      g.save();
      const aim =
        c.shot &&
        c.shot === game.ball &&
        !game.ball.split &&
        !game.ball.hidden &&
        (game.ball.tx < 0 ? 0 : 1) === i;
      if (Math.abs(game.ai - lane) < 2.6 && Math.abs(game.aiZ - 6.35) < 1.8) g.globalAlpha *= 0.38;
      // Make the entire scoring lane visible, not just a pinpoint to aim at.
      const left = lane - 2.78,
        right = lane + 2.78;
      const [a, b] = project(left, -10.38),
        [d, e] = project(right, -10.38);
      const [u, v] = project(right, -2.2),
        [m, n] = project(left, -2.2);
      poly(g, [a, b, d, e, u, v, m, n], aim ? '#ffef6335' : '#ffcf5719', aim ? '#fff073ac' : '#ffd47968', 3);
      g.translate(x, y);
      g.scale(k / 40, k / 40);
      if (aim) g.scale(1.05, 1.05);
      poly(g, [-80, 14, -70, -15, 71, -15, 80, 14, 70, 26, -70, 26], '#db6714', ink, 4);
      const fill = g.createLinearGradient(0, -21, 0, 18);
      fill.addColorStop(0, '#fff795');
      fill.addColorStop(0.46, '#ffdf42');
      fill.addColorStop(1, '#ffb31f');
      poly(g, [-80, 8, -70, -21, 70, -21, 80, 8, 70, 17, -70, 17], fill, ink, 4);
      poly(g, [-72, 0, -67, -16, 66, -16, 68, -10, -34, 2], '#fffba4');
      for (const sign of [-1, 1]) {
        g.fillStyle = '#cb7218';
        g.fillRect(sign * 44, -19, 4, 33);
        g.fillStyle = '#fff9b3';
        g.fillRect(sign * 44 + 4, -17, 2, 29);
        poly(g, [sign * 66, 0, sign * 57, -6, sign * 57, 6], '#cd7418');
      }
      gem(g, 0.7);
      g.restore();
    }
  if (hunt) {
    const [x, y, k] = project(c.gem, 4.2);
    g.save();
    g.translate(x, y);
    g.beginPath();
    g.ellipse(0, 0, k * 1.1, k * 0.55, 0, 0, Math.PI * 2);
    const fade = !game.ball.to && Math.hypot(c.gem - game.ball.tx, 4.2 - game.ball.tz) < 2;
    g.globalAlpha *= fade ? 0.36 : 1;
    g.fillStyle = '#009cc162';
    g.fill();
    g.strokeStyle = '#18295d';
    g.lineWidth = 9;
    g.stroke();
    g.strokeStyle = mint;
    g.lineWidth = 5;
    g.stroke();
    g.translate(0, -k * (0.5 + 0.075 * pulse));
    gem(g, 1);
    g.translate(22, -16);
    const star = 7 + 3 * pulse;
    poly(g, [-star, 0, -2, -2, 0, -star * 1.25, 2, -2, star, 0, 2, 2, 0, star * 1.25, -2, 2], '#ffffed');
    g.restore();
  }
  if (game.motionOK && age >= 0 && age < 0.51) {
    const [x, y, k] = project(c.x, c.z);
    const u = age / 0.51;
    g.save();
    g.translate(x, y);
    g.globalAlpha *= 1 - u * u;
    g.beginPath();
    g.ellipse(0, 0, k * (0.4 + 1.4 * u), k * (0.16 + 0.53 * u), 0, 0, Math.PI * 2);
    g.lineWidth = 6 * (1 - u) + 1;
    g.strokeStyle = '#fff8af';
    g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI * 0.25;
      g.save();
      g.translate(Math.cos(a) * k * (0.48 + u * 1.6), Math.sin(a) * k * u - 3.3 * k * u * (1 - u));
      g.rotate(a + u * 5);
      poly(g, [-9, -5, 7, -7, 9, 4, -6, 7], i % 2 ? gold : mint, ink, 2);
      poly(g, [-8, -4, 6, -6, 4, -3, -7, 1], '#ffffbd');
      g.restore();
    }
    g.restore();
  }
  const label =
    done && !hunt
      ? '破砖成功 · 赢球领' + c.amount + '球'
      : hunt
        ? '跑去捡宝 · ' + c.hits + '/2砖'
        : c.route === 'first'
          ? '回球落地破砖 · 赢球领4球'
          : c.route === 'steady'
            ? '回球破砖 ' + c.hits + '/2 · 赢球领4球'
            : c.hits
              ? c.sides === 1
                ? '还差右砖'
                : '还差左砖'
              : c.route === 'double'
                ? '左右破砖 · 跑去捡宝'
                : '回球破砖 · 左右各1';
  const [x, y] = project(0, -11);
  g.translate(x, y - 75);
  g.font = '900 31px ' + font;
  const w = g.measureText(label).width / 2 + 23;
  poly(g, [-w + 15, -22, w, -22, w - 15, 22, -w, 22], '#142658ef', '#7feafa', 3);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.strokeStyle = ink;
  g.lineWidth = 8;
  g.strokeText(label, 0, 0);
  g.fillStyle = gold;
  g.fillText(label, 0, 0);
  g.restore();
}
