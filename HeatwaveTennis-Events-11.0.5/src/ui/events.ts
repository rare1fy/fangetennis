import type { Paint } from "./paint";
import type { Command, ScreenState } from "./types";
import {
  changes,
  createPanelState,
  eventMark,
  fields,
  gold,
  mark,
} from "./bookArt";
import { bookTitle, ticket, tile } from "./book";

const tones = [1, 0, 3, 5, 4, 2, 2, 1, 5, 3, 4, 0];
const notes = [
  "基础蓄能翻倍，更快打出大招。",
  "弹地后前冲，提前站到落点后方",
  "弹跳提高 41%，留意高球",
  "横风每分换向，盯紧落点环",
  "",
  "踩中滑约 2 米，反向拖动刹车",
  "击球时定风向，先反摆再急转",
  "中路边路轮换，踩蓝浪加速 18%",
  "经过中路的球会再次加速。",
  "海鸥带走假球，认准落点环",
  "让球击中靶心，即可恢复能量。",
  "第 4 拍起，普通球后程提速",
  "热浪顶高来球，落点更深，提前后撤",
];

export function events(
  p: Paint,
  s: ScreenState,
  back: () => void,
  act: Command,
  state = createPanelState(),
) {
  const live = s.mode === "play" || s.mode === "pause";
  bookTitle(p, "球场事件", back);
  p.text(
    live ? "选择事件查看效果" : "自由体验，不计入战绩",
    450,
    208 - 0.47 * p.edge,
    34,
    "#fff",
    740,
    "center",
    900,
    "#1566ac",
  );
  // Keep the selected description, grid and action moving together.
  const current = state.event,
    a = changes(p, state, "event", current);
  let j = 0;
  s.events.forEach(([name], id) => {
    if (id === 4) return; // Deuce is automatic, not a selectable event.
    tile(
      p,
      43 + (j % 3) * 279,
      266 - 0.36 * p.edge + Math.floor(j / 3) * (217 + 0.18 * p.edge),
      256,
      190,
      name,
      eventMark(id),
      fields[tones[j]],
      id === current,
      () => {
        state.event = id;
      },
      a.pop,
    );
    j++;
  });
  p.shiftY(0.35 * p.edge, () => {
    ticket(p);
    mark(p, eventMark(current), 131, 1265, 115 + 10 * a.pop);
    p.ink(s.events[current][0], 215, 1242, 45, gold, 600, "left");
    p.text(
      notes[current] || s.events[current][1],
      215 + 22 * (1 - a.t) ** 3,
      1299,
      34,
      "#e0f7ff",
      621,
      "left",
    );
    p.button(
      100,
      1410,
      700,
      128,
      live ? "返回设置" : "开始试玩",
      live ? back : () => act("event", current),
      live ? "blue" : "gold",
      61,
    );
  });
}
