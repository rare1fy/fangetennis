import { playCard, speech, storyHeading } from "./storyArt";
import { tempo } from "../core/tempo";
import {
  courtLabel,
  lavaDuration,
  lavaPenalty,
  slideDuration,
  starGoal,
  type CourtKind,
} from "../core/m2Court";
import { mark, eventMark } from "./bookArt";
import { icon } from "./m1Style";
import { type Paint, yellow } from "./paint";
import type { ScreenState } from "./types";
import { drawSticker } from "./stickerArt";
import { gearName, gearOwner } from "../equipment/gear";
import { gearIcon } from "../equipment/art";

// Stable save bits, independent of the order in which the player visits courts.
const surfaces: Record<CourtKind, [number, number, string, string]> = {
  lava: [
    13,
    10,
    "踩中熔岩，跑速降低 " +
      Math.round(lavaPenalty * 100) +
      "%，持续 " +
      lavaDuration +
      " 秒",
    "红圈亮起就绕开，再进落点圈接球",
  ],
  boost: [14, 5, "穿过黄色闪电带，跑速提升 2 秒", "顺路穿过黄带，抢先赶到落点"],
  ice: [
    15,
    33,
    "踩上冰面会顺势滑行 " + slideDuration + " 秒",
    "往反方向拖动，就能刹车",
  ],
  wind: [16, 39, "横风会把来球吹向一侧", "跟着落点圈跑，别追着球影跑"],
  phantom: [17, 40, "来球会分出一个假球", "认准带白光的真球再移动"],
  star: [
    18,
    -1,
    "集齐 " + starGoal + " 颗星，跑速提升 3 秒",
    "每分最多一颗，接球时顺路去捡",
  ],
};
const tips = [
  ["双方回击时，基础蓄能翻倍", "盯紧对手头像下方，满四格要防大招"],
  ["球落地后会突然加速", "提前站到落点圈后方"],
  ["球弹得更高，在空中停留更久", "跑到落点圈，等它落下"],
  ["每一分，横风都会换方向", "跟着落点圈移动，别按直线预判"],
  ["开局双方各有一格能量", "满四格就能放大招，回击后先回中"],
  ["踩到香蕉皮会向前滑出两米", "往反方向拖动，马上刹车"],
  ["来球先往反方向摆，再随风急转", "看准落点圈再跑，别被第一下骗了"],
  ["海浪轮流从中路和边路涌来", "踩上浪头，跑速提高 18%"],
  ["球穿过带电的球网会加速", "看到网边闪电，提前往落点跑"],
  ["海鸥会叼着假球飞走", "别追海鸥，认准落点圈接真球"],
  ["球落在靶心里，就能补充能量", "看好双方能量条，防住下一记大招"],
  ["第四拍起，普通回球会加速", "打完一拍就回中，准备接快球"],
  ["普通球过网后会被热气顶高，落得更远", "往底线退一步，别冲到网前"],
];
type Rule = {
  bit: number;
  name: string;
  effect: string;
  tip: string;
  sprite: number;
};
type Dialogue = [
  bit: number,
  title: string,
  question: string,
  reply: string,
  player?: number,
];
const lessons: Record<number, Dialogue> = {
  1: [
    1,
    "球拍也要上班",
    "宝箱里能开出我的午饭吗？",
    "是装备！开箱后去「换人」里穿上。",
  ],
  2: [
    2,
    "烫脚的球场",
    "这地板怎么还自带烤鞋功能？",
    "我劝你别试，昨天刚烤糊一双！",
  ],
  9: [
    4,
    "隔海的邀请",
    "赢了馆主，终于能开饭了吧？",
    "先拿下这场！雷霆岛的导师在等你。",
  ],
  10: [
    8,
    "拜师第一课",
    "拜师要交学费吗？我只有椰子。",
    "留着吧！打完第一分，导师就入席。",
  ],
  14: [
    16,
    "双人绝招",
    "两个人挥拍，算不算犯规？",
    "打完两分就能合体，大招自动升级！",
  ],
  59: [
    32,
    "冠军的午餐",
    "打完这场，总该包饭了吧？",
    "先看对手蓄能！满四格就回中防守。",
  ],
  99: [
    64,
    "最后一张餐券",
    "这回总能吃上冠军餐了吧？",
    "每分都会换规则。赢下这场，我请！",
  ],
};
// Dialogue may return on a court the player already knows. Its recap never
// consumes a discovery bit or adds a second confirmation.
const recaps: Record<number, [string, string, string, number]> = {
  1: [
    "穿戴装备",
    "大厅点「换人」，再点球拍、护腕或球鞋",
    "选好装备，点「立即穿戴」",
    1,
  ],
  2: ["熔岩减速", surfaces.lava[2], surfaces.lava[3], 10],
  4: [
    "挑战馆主",
    "击败馆主，前往雷霆岛",
    "从下一章开始，导师会在比赛中加入",
    1,
  ],
  8: [
    "导师入席",
    "第一分结束后，看场边的导师栏",
    "普通回击蓄能，攒满三格打出融合球",
    45,
  ],
  16: [
    "合体大招",
    "第二分结束后，导师与你合体",
    "攒满四格能量，再回击打出合体大招",
    42,
  ],
  32: [
    "预判大招",
    "留意对手头像下方的四格能量",
    "对手快满格时，提前回到中路",
    5,
  ],
  64: [
    "规则轮换",
    "每分开始时，留意场上方的提示",
    "看清新规则，再跟着落点圈跑",
    1,
  ],
  128: [
    "导师融合球",
    "普通回击加一格，完美回击加两格",
    "看下方导师栏，满三格自动打出",
    45,
  ],
};
const gearLesson = 256;
function dialogue(p: Paint, s: ScreenState, d: Dialogue, y: number) {
  const other = d[4] ?? (s.hero === 1 ? 0 : 1);
  for (let i = 0; i < 2; i++) {
    const cy = y + 60 + i * 128;
    const speaker = i ? other : s.hero;
    const x = i ? 786 : 114;
    const cx = i ? 386 : 514;
    speech(p, cx, cy, 600, 101, !!i);
    drawSticker(p, speaker + (i ? 0 : 18), x, cy, 146);
    p.text(i ? d[3] : d[2], cx, cy + 2, 36, "#0b2758", 551, "center", 900);
  }
}
function sheet(p: Paint, title: string, h: number) {
  p.targets.length = 0;
  const y = 810 - h / 2;
  p.fillScreen(
    p.grad(
      0,
      p.view.top,
      0,
      p.view.top + p.view.height,
      "#04183870",
      "#031438c9",
      "#031438b8",
    ),
  );
  storyHeading(p, title, y + 66);
  return y + 163;
}

export class StoryRules {
  private point?: ScreenState["ball"];
  private cards: Rule[] = [];
  private dialogue?: Dialogue;
  get active() {
    return !!this.dialogue || !!this.cards.length;
  }
  reset() {
    this.point = undefined;
    this.cards = [];
    this.dialogue = undefined;
  }
  confirm(s: ScreenState) {
    if (
      !this.active ||
      this.point !== s.ball ||
      s.mode !== "play" ||
      s.activity !== "island" ||
      s.net
    )
      return;
    const m = s.islands.m1;
    for (const card of this.cards) m.seenRules |= card.bit;
    if (this.dialogue) m.lessonsRead |= this.dialogue[0];
    this.cards = [];
    this.dialogue = undefined;
    s.saveIsland();
  }
  draw(p: Paint, s: ScreenState) {
    if (
      s.activity !== "island" ||
      s.net ||
      s.mode !== "play" ||
      s.phase !== "ready" ||
      s.delay > tempo.countdown
    )
      return;
    if (this.point !== s.ball) {
      this.point = s.ball;
      this.cards = [];
      const m = s.islands.m1,
        event = s.eventId;
      const mentor = s.growth[0]?.perks[0];
      const d: Dialogue | undefined = !s.round
        ? lessons[s.activitySlot]
        : s.round === 1 && mentor != null
          ? [
              128,
              s.names[mentor] + "入席",
              "师父，融合球还得按哪个键？",
              "不用按！回击攒满三格，自动打出。",
              mentor,
            ]
          : undefined;
      this.dialogue = d && !(m.lessonsRead & d[0]) ? d : undefined;
      if (tips[event] && s.events[event] && !(m.seenRules & (1 << event))) {
        this.cards.push({
          bit: 1 << event,
          name: s.events[event][0],
          effect: tips[event][0],
          tip: tips[event][1],
          sprite: eventMark(event),
        });
      }
      const kinds = s.court?.kinds;
      // Ground pickups cannot spawn together with a wave or a target.
      if (kinds?.length && event !== 5) {
        const kind = kinds[s.round % kinds.length],
          [id, sprite, effect, tip] = surfaces[kind];
        const blocked =
          (event === 7 || event === 10) &&
          kind !== "wind" &&
          kind !== "phantom";
        if (!blocked && !(m.seenRules & (1 << id)))
          this.cards.push({
            bit: 1 << id,
            name: courtLabel(kind),
            effect,
            tip,
            sprite,
          });
      }
      if (this.dialogue && !this.cards.length) {
        const [name, effect, tip, sprite] = recaps[this.dialogue[0]];
        this.cards.push({ bit: 0, name, effect, tip, sprite });
      }
    }
    if (!this.active) return;
    const d = this.dialogue;
    let y = sheet(
      p,
      d?.[1] ?? "新球场事件",
      385 + this.cards.length * 255 + (d ? 269 : 0),
    );
    if (d) {
      dialogue(p, s, d, y);
      y += 269;
    }
    for (const card of this.cards) {
      playCard(p, y, 229);
      if (card.sprite === -1) icon(p, "sys", 1, 298, y + 53, 76);
      else mark(p, card.sprite, 298, y + 53, 82);
      p.ink(card.name, 498, y + 53, 47, yellow, 312);
      p.text(card.effect, 450, y + 128, 38, "#142c56", 686, "center", 900);
      p.text(card.tip, 450, y + 186, 36, "#1250a0", 686, "center", 900);
      y += 255;
    }
    p.button(
      139,
      y + 13,
      622,
      138,
      this.cards[0]?.bit ? "知道了" : "继续比赛",
      () => this.confirm(s),
      "gold",
      57,
    );
  }
}

// Teach the route only once there is a real, unassigned drop to put on.
export function newGear(s: ScreenState) {
  if (s.islands.m1.lessonsRead & gearLesson || !s.islands.cleared[0]) return;
  for (let i = s.gear.owned.length - 1; i >= 0; i--) {
    const id = s.gear.owned[i];
    if (id >= 6 && gearOwner(s, id) < 0) return id;
  }
}
export function gearGuide(
  p: Paint,
  s: ScreenState,
  id: number,
  finish: (go: boolean) => void,
) {
  const y = sheet(p, "新装备到手", 865);
  dialogue(
    p,
    s,
    [gearLesson, "", "装备放包里，能变强吗？", "包会。快穿上再去打道馆！"],
    y,
  );
  playCard(p, y + 269, 220);
  gearIcon(p, id, 115, y + 309, 142);
  p.ink(gearName(id), 527, y + 330, 44, yellow, 490);
  p.text(
    "大厅点「换人」，选装备栏",
    527,
    y + 392,
    36,
    "#142c56",
    484,
    "center",
    900,
  );
  p.text(
    "选中装备，点「立即穿戴」",
    527,
    y + 445,
    35,
    "#1250a0",
    484,
    "center",
    900,
  );
  p.button(90, y + 532, 276, 115, "稍后", () => finish(false), "blue", 46);
  p.button(386, y + 532, 423, 115, "前往穿戴", () => finish(true), "gold", 51);
}
export function readGearGuide(s: ScreenState) {
  s.islands.m1.lessonsRead |= gearLesson;
  s.saveIsland();
}
