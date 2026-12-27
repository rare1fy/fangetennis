import type { Match } from "../core/match";
import { events } from "../core/data";
import {
  crowdTurns,
  gullSpan,
  inWave,
  tideBoost,
  tideHalf,
  tideMiddle,
  tideOpen,
} from "../core/courtRules";
import { eventMark } from "../ui/bookArt";

const accents = [
  "#6affda",
  "#ffac57",
  "#70f9ff",
  "#9fffe3",
  "#ffdb54",
  "#ffde41",
  "#75f8ff",
  "#72e7ff",
  "#ffdb52",
  "#fded8c",
  "#ffe075",
  "#ff99ce",
  "#ff9869",
];
// State is read directly from the current point. No independent UI clock or random trigger.
export function eventCue(s: Match): [string, boolean] {
  const p = s.ball,
    t = s.time,
    mirror = p.viewer106 || 1;
  const airborne = s.phase === "live" && !p.bounced && p.finisher !== 1;
  const recentDrop = s.lastMark && t - s.lastDrop < 0.45;
  switch (s.eventId) {
    case 0:
      return p.charge106
        ? [p.to ? "我方蓄能 ×2" : "对方蓄能 ×2", true]
        : ["回击蓄能 ×2", false];
    case 1:
      return recentDrop ? ["弹地前冲！", true] : ["留意弹地加速", false];
    case 2:
      return recentDrop ? ["反弹高度 +41%", true] : ["留意高弹球", false];
    case 3:
      return [
        (s.round % 2 ? 1 : -1) * mirror > 0 ? "强风向右 →" : "← 强风向左",
        airborne,
      ];
    case 4:
      return ["双方一格起手", s.turns === 0];
    case 5: {
      const d = s.growth[0];
      if (p.slipCounter) return [p.to ? "滑步反击！" : "对手滑步反击", true];
      if (d.slide10 > t) return [d.dir10 > 0 ? "← 左拖刹车" : "右拖刹车 →", true];
      if (d.peel) return [d.peel.at > t ? "香蕉落下！" : "绕开香蕉皮", true];
      return ["留意香蕉皮", false];
    }
    case 6: {
      const wind = (p.wind10 || 0) * mirror;
      if (!airborne || Math.abs(wind) < 0.1) return ["风向随击球变", false];
      return [wind < 0 ? "← 急转向左" : "急转向右 →", true];
    }
    case 7: {
      const lane = tideMiddle(t) ? "中路" : "边路";
      if (!tideOpen(t))
        return [lane + "涨潮 " + Math.ceil(tideHalf - (t % tideHalf)) + "秒", false];
      return inWave(t, s.x)
        ? ["移速 +" + Math.round(tideBoost * 100) + "%", true]
        : [lane + "踩浪加速", false];
    }
    case 8:
      return p.netJet ? ["过网加速！", true] : ["中路带电", false];
    case 9:
      return airborne && p.age < gullSpan(p)
        ? ["海鸥带假球", true]
        : ["盯紧落点环", false];
    case 10: {
      if (recentDrop) {
        const hit = s.lastMark,
          side = hit.z < 0 ? 0 : 1;
        if (Math.hypot(hit.x - s.growth[1 - side].target10, Math.abs(hit.z) - 8) < 1.9)
          return [side ? "对方命中！" : "我方命中！", true];
      }
      return ["命中靶心回能", false];
    }
    case 11:
      return s.turns < crowdTurns
        ? ["加速进度 " + s.turns + "/" + crowdTurns, false]
        : p.finisher < 0
          ? ["球速提升！", true]
          : ["下一拍提速", false];
    case 12:
      return airborne && !p.drop && Math.abs(p.z) < 4
        ? ["热浪顶高！", true]
        : ["注意后场落点", false];
    default:
      return ["", false];
  }
}
export function drawEventCue(
  s: Match,
  g: CanvasRenderingContext2D,
  icons: CanvasImageSource,
  project: (x: number, z: number, h?: number) => number[],
  font: string,
) {
  const p = s.ball,
    [x, y] = project(p.x, p.z, p.h);
  // At high lobs near the far baseline, yield to both the real and mirrored lanes.
  if (y > 112 && y < 294 && (x < 334 || p.split)) return;
  const [detail, lit] = eventCue(s),
    id = s.eventId,
    accent = accents[id];
  if (!detail) return;
  const heat = s.ignition(),
    tag = heat ? ["", "决燃", "炽热", "极限"][heat] : s.hot() ? "火热" : "";
  const title = events[id][0];
  g.save();
  g.translate(20, 174);
  g.textAlign = "left";
  g.textBaseline = "middle";
  g.fillStyle = lit ? "#081e41f5" : "#081d3de8";
  g.beginPath();
  g.roundRect(0, 0, 256, 59, 15);
  g.fill();
  g.strokeStyle = lit ? accent : "#6285ac";
  g.lineWidth = 2;
  g.stroke();
  if (icons) {
    const i = eventMark(id),
      size = lit ? 55 : 49;
    g.drawImage(
      icons,
      (i % 8) * 168,
      Math.floor(i / 8) * 168,
      168,
      168,
      31 - size / 2,
      29.5 - size / 2,
      size,
      size,
    );
  }
  g.fillStyle = "#ffffff";
  g.font = "900 25px " + font;
  g.fillText(title, icons ? 62 : 12, 16, 136);
  if (tag) {
    g.fillStyle = "#ffbc65";
    g.font = "800 22px " + font;
    g.fillText(tag, 200, 16, 50);
  } else if (s.turns > 0 && id !== 11) {
    g.fillStyle = "#b8d7ff";
    g.font = "700 21px " + font;
    g.fillText(s.turns + "拍", 196, 16, 52);
  }
  g.fillStyle = lit ? accent : "#c0dcfc";
  g.font = "800 23px " + font;
  g.fillText(detail, icons ? 62 : 12, 43, 182);
  g.restore();
}
