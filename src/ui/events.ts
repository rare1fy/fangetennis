import type { Paint } from './paint';
import type { Command, ScreenState } from './types';
import { changes, createPanelState, eventMark, fields, gold, mark } from './bookArt';
import { bookTitle, ticket, tile } from './book';

const tones = [1, 0, 3, 5, 4, 2, 2, 1, 5, 3, 4, 0];
const notes = [
  '基础蓄能翻倍，更快打出大招。',
  '球落地后加速前冲，提前站到落点后方。',
  '弹地高度提高 41%，小心球越过头顶。',
  '横风会吹弯球路，每分风向反转。',
  '',
  '避开香蕉，滑步时完美回击也能反击。',
  '球飞过龙卷时，气流会改变飞行弧线。',
  '在水边移动时，速度提高 12%。',
  '经过中路的球会再次加速。',
  '海鸥扰乱视线，别被假球带跑。',
  '让球击中靶心，即可恢复能量。',
  '八拍后球速加快，准备迎接快速对拉。',
  '球过网时，热气流会把球路抬高。',
];

export function events(p: Paint, s: ScreenState, back: () => void, act: Command, state = createPanelState()) {
  bookTitle(p, '事件试玩', back);
  p.text('自由体验，不计入战绩', 450, 208, 35, '#fff', 740, 'center', 900, '#1566ac');
  const current = state.event,
    a = changes(p, state, 'event', current);
  let j = 0;
  s.events.forEach(([name], id) => {
    if (id === 4) return; // Deuce is automatic, not a selectable event.
    tile(
      p,
      43 + (j % 3) * 279,
      266 + Math.floor(j / 3) * 217,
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
  ticket(p);
  mark(p, eventMark(current), 131, 1265, 115 + 10 * a.pop);
  p.ink(s.events[current][0], 215, 1242, 45, gold, 600, 'left');
  p.text(notes[current] || s.events[current][1], 215 + 22 * (1 - a.t) ** 3, 1299, 33, '#fff', 609, 'left');
  p.button(100, 1410, 700, 128, '开始试玩', () => act('event', current), 'gold', 61);
}
