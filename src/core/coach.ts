import type { Match } from './match';

export const lessons = [
  ['向左跑进金环', '拖动移动，靠近后自动挥拍', -3.55, 8.25],
  ['换到右侧', '看落点跑，不用追着球跑', 4.25, 8.2],
  ['向前接短球', '往左前方跑，踏进金环', -2.5, 4.8],
  ['提前站稳', '到位后松手，等球落地打出完美', 2.4, 7.1],
  ['挑个方向进攻', '接球前点右下的左或右，也可短划', -2.7, 7.7],
] as const;
export const levels = ['新手', '标准', '高手'];
export const lengths = [5, 7, 11];
export const sessions = ['闪电单打', '标准单打', '海岛单打'];

export function missHint(s: Match) {
  const p = s.ball;
  if (p.hidden || p.split || p.fooled) return '先守中线，等真球出现';
  if (p.lift && s.z < 6) return '被挑过头了，向后撤';
  const x = p.tx - s.x,
    z = Math.abs(p.tz) - s.z;
  if (Math.abs(z) > Math.abs(x) && Math.abs(z) > 1.2)
    return z < 0 ? '落点偏短，提前向前跑' : '球压底线，往后退一步';
  if (Math.abs(x) > 0.9) return x < 0 ? '提前往左，瞄准金环' : '提前往右，瞄准金环';
  return '早点回中，站稳再接';
}
export function feedLesson(s: Match) {
  const [, , tx, tz] = lessons[s.lesson];
  const p = s.ball;
  Object.assign(p, {
    tx,
    tz,
    spin: 0,
    skill: -1,
    element: -1,
    mix: -1,
    finisher: -1,
    drop: false,
    lift: false,
    forecast: tx,
    duration: (s.lesson === 0 ? 2.6 : 2.12) + Math.min(1.4, 0.38 * s.lessonMisses),
    speed: 9,
    emberServe: false,
  });
  s.tries = [true, true];
  s.calls = [[], []];
}
// Keep normal movement, first-bounce and stroke logic for the entire drill.
// A failed return repeats the same feed, without touching career records.
export function gradeLesson(s: Match, returned: boolean) {
  let ok = returned,
    reason = returned ? '接得好！' : missHint(s);
  if (returned && s.lesson === 3) {
    ok = s.grade?.quality === 2;
    reason = ok ? '完美！下球试试选线' : '靠近金环中心，等它变绿';
  }
  if (returned && s.lesson === 4) {
    ok = !!s.ball.tactic || !!s.ball.chosen;
    reason = ok ? '学会了！进入正式比赛' : '接球前按右下方向区选线';
  }
  s.lessonReason = reason;
  s.phase = 'point';
  s.lastWin = ok ? 0 : 1;
  s.delay = ok ? 1.03 : 1.45;
  s.focus = null;
  s.hitstop = 0;
  s.trail = [];
  s.playCue(ok ? 'point' : 'tap', 0);
}
