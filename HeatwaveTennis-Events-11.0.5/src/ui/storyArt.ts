import { type Paint, white, yellow } from "./paint";

const ink = "#06183c";

export function storyHeading(p: Paint, label: string, cy: number) {
  const g = p.g;
  g.save();
  g.translate(450, cy);
  g.rotate(-0.045);
  const r = Math.min(335, label.length * 36 + 52);
  p.shape(
    [
      [-r - 57, 24],
      [r + 64, 5],
      [r - 12, 43],
      [-r - 30, 48],
    ],
    "#33f5ed",
    ink,
    6,
  );
  for (const sign of [-1, 1]) {
    g.save();
    g.scale(sign, 1);
    for (let j = 0; j < 2; j++) {
      const x = r + 7 + j * 31;
      p.shape(
        [
          [x - 20, 13],
          [x, -31 + j * 10],
          [x + 29, -38 + j * 10],
          [x, 11],
        ],
        yellow,
        ink,
        6,
      );
    }
    g.restore();
  }
  p.ink(
    label,
    0,
    -6,
    74,
    p.grad(0, -40, 0, 29, white, "#fffac6", "#ffdd39"),
    2 * r - 45,
  );
  g.restore();
}

// Mirror the tail, never the lettering or the reaction sticker.
export function speech(
  p: Paint,
  cx: number,
  cy: number,
  w: number,
  h: number,
  right: boolean,
) {
  const g = p.g;
  g.save();
  g.translate(cx, cy);
  if (right) g.scale(-1, 1);
  const x = -w / 2,
    y = -h / 2,
    r = Math.min(40, h * 0.36);
  for (const shadow of [true, false]) {
    g.save();
    if (shadow) g.translate(0, 8);
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(-x - r, y);
    g.quadraticCurveTo(-x, y, -x, y + r);
    g.lineTo(-x, -y - r);
    g.quadraticCurveTo(-x, -y, -x - r, -y);
    g.lineTo(x + r, -y);
    g.quadraticCurveTo(x, -y, x, -y - r);
    g.lineTo(x, 15);
    g.lineTo(x - 32, 22);
    g.lineTo(x, -13);
    g.lineTo(x, y + r);
    g.quadraticCurveTo(x, y, x + r, y);
    p.finish(
      shadow ? ink : p.grad(0, y, 0, -y, white, right ? "#ffeda2" : "#caf4ff"),
      ink,
      6,
    );
    g.restore();
  }
  g.restore();
}

export function playCard(p: Paint, y: number, height: number) {
  const g = p.g;
  g.save();
  g.translate(450, y);
  p.panel(-374, 7, 748, height, 29, ink, ink, 7);
  p.panel(
    -374,
    0,
    748,
    height,
    29,
    p.grad(0, 0, 0, height, "#ffffff", "#e1f8ff"),
    ink,
    7,
  );
  p.shape(
    [
      [310, 0],
      [351, 0],
      [374, 19],
      [374, 62],
    ],
    "#51d7ff",
    ink,
    5,
  );
  for (const side of [-1, 1]) {
    g.save();
    g.scale(side, 1);
    p.shape(
      [
        [210, -12],
        [287, -20],
        [296, 9],
        [219, 17],
      ],
      "#ffdf45",
      ink,
      4,
    );
    g.restore();
  }
  g.restore();
}
