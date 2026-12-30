import type { Paint } from "./paint";
import { mark } from "./bookArt";
import { avatarById } from "../core/identity";

const cells = {
  boxes: [45, 90, 432, 393],
  shop: [539, 75, 450, 412],
  collection: [1025, 110, 489, 374],
  rank: [16, 570, 492, 400],
  practice: [544, 559, 433, 415],
  rules: [1019, 562, 493, 413],
};
export function navIcon(
  p: Paint,
  key: keyof typeof cells,
  cx: number,
  cy: number,
  size: number,
) {
  const [x, y, w, h] = cells[key],
    r = Math.min(size / w, 81 / h);
  if (p.art.m1nav05)
    p.g.drawImage(
      p.art.m1nav05,
      x,
      y,
      w,
      h,
      cx - (w * r) / 2,
      cy - (h * r) / 2,
      w * r,
      h * r,
    );
}

// The same sticker art can serve two different roles. A match always resolves
// its portrait by athlete, independent of the account's saved cosmetic.
const faces = [
  [0, 0, 504, 490],
  [512, 0, 502, 490],
  [1020, 0, 515, 490],
  [0, 513, 500, 489],
  [507, 513, 492, 489],
  [1006, 513, 526, 489],
];
const colors = [
  "#ef6953",
  "#ffb122",
  "#32baff",
  "#27ce93",
  "#ae67ed",
  "#ed903a",
];
function portrait(
  p: Paint,
  tile: number,
  x: number,
  y: number,
  size: number,
  round: boolean,
  avatar?: ReturnType<typeof avatarById>,
) {
  const g = p.g,
    [sx, sy, w, h] = faces[tile] ?? faces[0];
  g.save();
  const expression = avatar?.expression, ace = avatar?.tier === "王牌";
  const variant = expression !== undefined && p.art.stickers;
  const fill = !variant ? p.grad(x, y, x, y + size, "#fff6be", colors[tile] ?? colors[0])
    : ace ? p.grad(x, y, x, y + size, "#e34a15", "#ffbc22", "#fff783", "#da3f26")
    : p.grad(x, y, x, y + size, "#2831be", "#3cdfff", "#4c56ff", "#3828b5");
  if (round) p.circle(x + size / 2, y + size / 2, size / 2, fill);
  else p.panel(x, y, size, size, size * 0.18, fill);
  g.clip();
  const span = (size * w) / h;
  if (variant) {
    // Separate the three tiers even at thumbnail size. The crest is inset,
    // leaving the outer edge for the player's equipped cosmetic frame.
    g.translate(x,y);
    g.scale(size / 100,size / 100);
    if (ace) {
      g.save();
      g.translate(50,58);
      g.beginPath();
      for (let i = 0; i < 14; i++) {
        g.moveTo(0,0);
        g.lineTo(90,-8);
        g.lineTo(90,8);
        g.rotate(Math.PI / 7);
      }
      g.fillStyle="#fff999cc";
      g.fill();
      g.restore();
    } else {
      for (const offset of [-48,-16,16,48,80]) {
        p.shape([[offset,0],[offset+11,0],[offset+65,100],[offset+36,75]], "#6ffbff99");
      }
    }
    // This reads the art only, never the draw inventory or match loadout.
    const cell = 224;
    g.drawImage(p.art.stickers, (expression % 6) * cell, Math.floor(expression / 6) * cell,
      cell, cell, 2, 4, 96, 96);
    const band = ace ? "#9f2303" : "#131269";
    const light = ace ? "#ffcd35" : "#28e6ff";
    p.shape([[0,67],[45,100],[0,100]], band, light, 3);
    mark(p,ace ? 4 : 5,round ? 26 : 19,round ? 77 : 81,ace ? 40 : 39);
  } else if (p.art.m1faces05)
    g.drawImage(
      p.art.m1faces05,
      sx,
      sy,
      w,
      h,
      x + (size - span) / 2,
      y + size * 0.018,
      span,
      size,
    );
  g.restore();
}
export function playerFace(
  p: Paint,
  id: number,
  x: number,
  y: number,
  size: number,
  round = false,
) {
  const face = avatarById(id);
  portrait(p, face?.tile ?? 0, x, y, size, round, face);
}
export function matchFace(
  p: Paint,
  hero: number,
  cx: number,
  cy: number,
  size: number,
  round = true,
) {
  if (round) p.circle(cx, cy, size / 2 + 3, "#eefaff");
  else
    p.panel(
      cx - size / 2 - 3,
      cy - size / 2 - 3,
      size + 6,
      size + 6,
      size * 0.2,
      "#06173a",
    );
  portrait(p, hero, cx - size / 2, cy - size / 2, size, round);
}
