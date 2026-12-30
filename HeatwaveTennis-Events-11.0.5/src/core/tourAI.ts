import type { Match } from './match';
import { clamp } from './data';

export const lessonsByGym = [
  '迎着重球提前站稳，别守在底线外',
  '接球后回中，预留变向距离',
  '低弹球要提前两步迎上去',
  '观察横风方向，往下风侧多走一步',
  '在中路等真假球分开再扑救',
  '留意对手蓄能，接大招时站稳',
  '挡住前两轮强攻，回中接下一拍',
  '防反方向球，回中时别冲过头',
  '长短球交替，回中后留意前场',
  '每分留意事件提示，提前调整站位',
];
export const assistSets = [0, 3, 4, 3, 8, 9, 5, 7, 2, 6];
export const assistHeroes = [2, 1, 1, 3, 5, 5, 2, 4, 0, 3];
// Keep the ten stops per gym aligned with islandTour's event table. A name
// describes the court or its story, never a second requirement for a star.
const chapters = [
  '初次登岛 左右开弓 热身升温 火热球场 熔岩守卫 烈焰发球 爆裂回击 火山边缘 炽热试炼 赤焰馆主',
  '踏浪登岸 蓄满电再跑 弹起就冲 全场起立 雷雨守擂 瞄准靶心 侧风来球 云上弹跳 先发制人 雷霆馆主',
  '冰面试跳 风穿冰谷 乘浪进港 谁丢的香蕉 冰上守擂 看台沸腾 海鸥偷球 靶心反弹 冰面决胜 冰晶馆主',
  '帽子起飞 风眼救球 小心脚下 迎浪回击 逆风守擂 海鸥逆风 飞越火山 高空急转 挡住第一拍 风铃馆主',
  '海鸥的把戏 脚下陷阱 真假靶心 风里藏球 幻影守擂 浪中寻球 侧风试探 雷雨双影 识破分身 幻影馆主',
  '星空靶场 蓄势待发 追星过网 火光照夜 流星守擂 海鸥摘星 卷进风眼 弹地追击 星光抢攻 星辉馆主',
  '落地加速 再登火山 跨过电网 开局抢攻 爆裂守擂 欢呼加速 瞄准火山口 火山遇龙卷 蓄力冲线 熔岩精英战',
  '雷云压境 先发强攻 闪电追影 星标靶场 浪尖守擂 反弹追击 雷声与喝彩 香蕉过网 蓄力穿网 雷霆精英战',
  '香蕉急刹 海鸥绕场 冰风换向 浪上漂移 旋风守擂 雷网滑行 跳出冰谷 爆裂高跳 火山高跳 冰晶精英战',
  '终岛风眼 海鸥再袭 横风变阵 小心滑倒 浪尖决斗 赛场轮转 远角靶心 火山急转 龙卷倒计时 冠军决战',
].map(row=>row.split(' '));
export const tourStageName = (slot:number) => chapters[Math.floor(slot/10)]?.[slot%10] ?? '';
const lerp = (values: number[], gym: number, k: number) => values[gym] + (values[gym + 1] - values[gym]) * k;
export function tourProfile(slot: number, losses = 0) {
  const gym = Math.floor(slot / 10),
    i = slot % 10,
    t = i / 10,
    boss = i === 9;
  // Milliseconds before the first read. Bound the court-specific bias so adjacent
  // opponents cannot skip several gyms' worth of reaction time.
  const reaction = lerp([585, 515, 460, 415, 375, 345, 320, 300, 285, 270, 255], gym, t);
  const miss = lerp([1.7, 1.48, 1.29, 1.16, 1.04, 0.94, 0.84, 0.76, 0.69, 0.63, 0.57], gym, t);
  const perfect = lerp([0.05, 0.1, 0.14, 0.18, 0.22, 0.26, 0.3, 0.34, 0.38, 0.42, 0.46], gym, t);
  const power = clamp(slot / 99 + (boss ? 0.035 : i === 4 ? 0.018 : 0), 0, 1);
  // Ease only this unbeaten stage. No change within a match, and no stacking
  // beyond the existing five-loss loan threshold.
  const relief = clamp(losses / 5, 0, 1);
  // On repeated losses in the harder gyms, give a slower player enough
  // time to reach the other sideline. Preserve the original first attempt.
  const extraTime = clamp((losses - 2) / 3, 0, 1) * clamp((slot - 29) / 40, 0, 1);
  // Elite rivals earn more attacking angles on clean contacts. Keep the same
  // reaction floor and remove this pressure progressively on retries.
  const pressure = clamp((slot - 59) / 40, 0, 1) * (1 - relief);
  // Account for unusually hard or forgiving court/rival pairings, independently of player loadout.
  const bias =
    [0, 0, 0, 0, 0.016, 0, 0, 0.006, 0.012, 0.034][i] +
    [
      [0, 0, 0, 0, 0, 0, -0.024, 0.061, 0.01, 0.059],
      [-0.035, 0.052, 0.04, -0.175, 0.14, 0.04, -0.154, -0.007, 0.045, 0.145],
      [-0.128, 0, 0.11, 0.115, -0.015, 0.047, 0.045, -0.15, 0.074, 0.014],
      [0.085, 0, -0.02, 0, -0.065, 0.147, -0.025, 0.085, -0.035, -0.048],
      [0, 0.145, -0.109, -0.009, 0.141, 0.015, 0.015, -0.021, -0.066, 0.117],
      [0.038, 0, -0.133, 0.066, 0, -0.093, 0.045, 0.04, 0.042, 0.04],
      [-0.093, 0, 0.085, 0, 0.018, 0.005, 0, -0.051, 0.115, -0.072],
      [-0.088, -0.05, 0.114, 0, -0.032, 0.082, 0, -0.027, 0.016, 0.139],
      [0, 0.104, -0.05, -0.025, -0.047, 0, -0.039, 0, 0.016, 0.112],
      [-0.044, 0.13, -0.118, 0.128, 0, 0, 0.08, 0, -0.038, 0],
    ][gym][i];
  return {
    slot,
    gym,
    i,
    boss,
    name: tourStageName(slot),
    reaction: Math.max(0.25, reaction / 1000 - 0.16 * bias) + relief * (0.075 + power * 0.19),
    jitter: 0.064 - power * 0.022,
    correction: 0.145 - power * 0.05,
    miss: miss + relief * (0.24 + power * 0.28),
    perfect: perfect * (1 - relief * 0.36),
    power,
    pace: 7.25 + power * 1.5 + 1.4 * bias - relief * 0.7 + 0.18 * pressure,
    recovery: 4.9 + power * 1.75 - relief * 0.6 + 0.4 * pressure,
    attack: (0.24 + 0.47 * power + 0.5 * bias) * (1 - relief * 0.44) + pressure * 0.13,
    adapt: 0.23 + power * 0.55,
    skill: 0.4 + 0.46 * power - relief * 0.12,
    rescue: 0.42 + 0.24 * power - relief * 0.14,
    relief,
    extraTime,
    pressure,
    secondary: i >= 7 ? [1, 1, 2, 3, 9, 0, 12, 8, 2, 6][gym] : -1,
  };
}
export type TourAI = ReturnType<typeof tourProfile>;
// Modify only the CPU's own shot after a legal contact. No look-ahead at player input.
export function tourStroke(g: Match, quality: number, serve: boolean, crushed: boolean) {
  const ai = g.tourAI,
    p = g.ball;
  if (!ai || crushed || p.reflected || p.dest || p.combo || p.finisher >= 0 || p.blade) return;
  const { power: u, slot, gym, i } = ai;
  const lane = Math.sign(g.x || p.tx || 1),
    run = g.growth[0].vx;
  const behind = run * g.x < 0 && Math.abs(run) > 3 && Math.abs(g.x) < 3.4;
  const side = behind && Math.random() < ai.adapt ? -Math.sign(run) : -lane;
  const rally = g.turns;
  function aim(x: number) {
    if (x * p.tx < 0) p.spin *= -1;
    p.tx = clamp(x, -5.64, 5.64);
  }
  if (slot === 0 || slot === 1) {
    aim(slot === 0 ? p.tx * 0.18 : (rally % 4 < 2 ? 1 : -1) * (1.9 + Math.random() * 1.45));
    p.tz = 7.8;
    p.duration = Math.max(1.02, p.duration * 1.09);
    return;
  }
  if (serve) {
    if (i === 5 || gym === 1 || gym === 7) p.duration = Math.max(0.65, p.duration * 0.97);
    return;
  }
  // A stretched return leaves room for the other player to recover.
  const attack = Math.random() < (ai.attack + (i === 2 || i === 6 ? 0.07 : 0)) * (quality ? 1 : 0.45);
  if (!p.drop && !p.pass && !p.lift && p.skill !== 16) {
    if (attack) {
      const cross = i === 6 && Math.abs(run) > 2 ? -Math.sign(run) : side;
      const angle = 2.98 + u * 1.75 + (quality === 2 ? 0.54 : 0) - ai.relief * 0.66;
      aim(cross * (angle + (quality ? ai.pressure * 0.32 : 0)));
      if (g.z < 6.7) p.tz = 9.45;
    } else aim(p.tx * (0.67 + u * 0.21 - ai.relief * 0.1));
    if (ai.extraTime && Math.abs(g.x) > 1.8 && g.x * p.tx < 0) {
      aim(p.tx * (1 - 0.29 * ai.extraTime));
    }
    const theme = slot === 99 ? g.round % 6 : gym % 6;
    if (theme === 2 && rally % 4 <= 1) {
      p.gearLow = true;
      p.tz = Math.min(7.5, p.tz);
    }
    if (theme === 3 && rally % 4 <= 1) p.spin += side * (0.34 + u * 0.36);
    if ((theme === 0 || theme === 1) && quality && i >= 3) p.duration *= 0.97;
    if (theme === 4 && !p.split && p.element !== 4 && rally % 6 === 1) {
      p.gearPhantom = true;
      p.reveal = 0.32;
      p.fakeTarget = -Math.sign(p.tx || 1) * 3.7;
    }
    if (theme === 5 && quality === 2 && i >= 4) g.energy[1] = Math.min(4, g.energy[1] + 0.18);
  }
  const tempo = 1.08 - 0.16 * u + ai.relief * 0.12 - (quality ? ai.pressure * 0.055 : 0);
  p.duration = Math.max(0.52, p.duration * tempo * (!quality ? 1.08 : attack ? 0.96 : 1));
}
