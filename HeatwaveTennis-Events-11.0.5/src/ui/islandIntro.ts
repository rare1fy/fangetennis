import { playCard, speech, storyHeading } from "./storyArt";
import { stageInfo } from "../core/islandTour";
import { type Paint, yellow, white } from "./paint";
import { drawSticker } from "./stickerArt";
import type { ScreenState } from "./types";

const first = stageInfo(0);
const lines = [
  ["传单上写着「包吃包住」！", "我的椰子呢？怎么只发球拍？"],
  ["你把大拇指挪开。", "前面还有俩字——「冠军」！"],
  ["……那我先把午饭赢回来。", "这第一场，怎么打？"],
  [
    "单指拖动，跑进落点圈。",
    "靠近球就会自动回击，先拿 " + first.length + " 分就赢！",
  ],
];
export const introLength = lines.length;

// Dialogue portraits are illustrations only. They never grant or equip reactions.
export function islandIntro(
  p: Paint,
  s: ScreenState,
  beat: number,
  age: number,
  next: () => void,
  skip: () => void,
) {
  const { left, top, width, height } = p.view;
  const rival = s.hero === first.rival ? 0 : first.rival;
  const speaking = beat % 2;
  const last = beat === lines.length - 1;
  const ease = p.motion ? 1 - Math.max(0, 1 - age / 210) ** 3 : 1;
  const y = 980 + p.edge * 0.48;
  p.image("m1Horizon0", left, top, width, height);
  p.fillScreen(
    p.grad(0, top, 0, top + height, "#05266292", "#07326800", "#032059fa"),
  );
  p.shiftY(-p.edge, () => {
    p.ink("序章  ·  熔岩岛", 450, 86, 42, white, 440);
    p.button(697, 32, 171, 102, "跳过", skip, "dark", 39);
  });
  storyHeading(p, "免费的午餐？", 232 - p.edge * 0.5);

  for (const side of [1 - speaking, speaking]) {
    const who = side ? rival : s.hero;
    const active = side === speaking;
    const h = active ? 686 + 38 * ease : 617;
    const x = side ? 665 : 235;
    p.g.save();
    p.g.translate(x, y + 38);
    if (side) p.g.scale(-1, 1);
    if (!active) p.g.globalAlpha *= 0.9;
    if (!p.athlete(who, 0, 0, h)) p.avatar(who, -265, -620, 530);
    p.g.restore();
  }
  const lineY = y + 93;
  const cx = speaking ? 386 : 514;
  const hero = speaking ? rival : s.hero;
  speech(p, cx, lineY, 600, 173, !!speaking);
  drawSticker(p, hero + [18, 0, 6, 0][beat], speaking ? 786 : 114, lineY, 160);
  lines[beat].forEach((line, i) =>
    p.text(line, cx, lineY - 30 + i * 65, 41, "#0b2758", 551, "center", 900),
  );
  if (last) {
    playCard(p, y + 217, 152);
    p.ink(
      "第一关 · 先得 " + first.length + " 分",
      450,
      y + 264,
      47,
      yellow,
      564,
    );
    p.text(
      "拖动跑位  ·  靠近来球自动回击",
      450,
      y + 329,
      39,
      "#1250a0",
      660,
      "center",
      900,
    );
  } else {
    for (let i = 0; i < lines.length; i++)
      p.circle(
        390 + i * 40,
        y + 278,
        i === beat ? 13 : 9,
        i === beat ? yellow : "#9bbede",
        "#234e8b",
        3,
      );
  }
  p.button(
    115,
    1410 + p.edge * 0.78,
    670,
    142,
    last ? "去打第一关" : "继续",
    next,
    "gold",
    59,
    100,
  );
  if (!last) p.hit(38, y + 10, 824, 330, next);
}
