import type { Match } from './match';

type Player = Pick<Match, 'circuit' | 'islands' | 'tour'>;
// Explicit roster choices only. Trial partners and temporary opponents do not own this preference.
export const selectedHeroKey = 'tennis.selectedHero.v1';
export const joins = [0, 3, 10, 20, 30, 40] as const;
export const thresholds = [0, 30, 100, 250, 500] as const;
export const titles = ['新秀', '主力', '精英', '王牌', '传奇'];
export const honorTier = (xp: number) => thresholds.reduce<number>((n, goal, i) => xp >= goal ? i : n, 0);

export function passed(cleared: number[], n: number) {
  return n === 0 || (cleared[Math.floor((n - 1) / 10)] ?? 0) > (n - 1) % 10;
}
export function canField(s: Player, hero: number) {
  if (!Number.isInteger(hero) || hero < 0 || hero >= 6) return false;
  // Existing players keep everyone they actually played, including imported careers.
  return passed(s.islands.cleared, joins[hero]) || s.circuit.xp[hero] > 0 ||
    s.tour.appearances[hero] > 0 || s.tour.wins[hero] > 0 ||
    (s.circuit.stage > 0 && s.circuit.captain === hero);
}
export function nextRecruit(s: Player) {
  return joins.findIndex((_, i) => !canField(s, i));
}
export function joinHint(s: Player & Pick<Match, 'names'>, i: number) {
  const n = joins[i], g = Math.floor((n-1)/10);
  const left = n - g*10 - s.islands.cleared[g] +
    s.islands.cleared.slice(0,g).reduce((sum,x)=>sum+10-x,0);
  return '再过 ' + left + ' 关 · ' + s.names[i] + '入队';
}

// One distinct old court per recruit. Goals are visible in the album and on the stage.
export const reunions = [
  { slot:1, name:'闪电救场', tip:'拿下比赛', test: () => true },
  { slot:6, name:'冰封底线', tip:'赢球并精准回击 1 次', test: (s:Match) => s.stat.perfect >= 1 },
  { slot:15, name:'风中靶心', tip:'赢球且单回合达 3 拍，或零封获胜', test: (s:Match) => s.stat.longest >= 3 || !s.score[1] },
  { slot:27, name:'幻影对决', tip:'赢球并精准回击 2 次', test: (s:Match) => s.stat.perfect >= 2 },
  { slot:38, name:'星夜逆风', tip:'赢球并接风球 1 次，无风球只需赢球', test: (s:Match) => (s.court?.successes ?? 0) >= 1 || !s.court?.opportunities },
];
export const souvenirs = ['trail-tide','boat-tide','racket-tide'];
export function stampCount(bits: number) {
  return reunions.reduce((n, _, i) => n + ((bits >> i) & 1), 0);
}
export function stampRewards(bits: number) {
  return souvenirs.slice(0, Math.floor((stampCount(bits)+1)/2));
}
export function pendingVisit(s: Player, i: number) {
  const card=reunions[i];
  return card && passed(s.islands.cleared,card.slot+1) && canField(s,i+1) &&
    !(s.islands.m1.stamps & (1<<i)) ? card : undefined;
}
export function nextVisit(s: Player & Pick<Match,'hero'>) {
  return pendingVisit(s,s.hero-1) ? s.hero-1 : reunions.findIndex((_,i)=>pendingVisit(s,i));
}
export function missedVisit(s: Match, slot: number, win: boolean) {
  const i=s.hero-1, card=pendingVisit(s,i);
  if (!card || card.slot!==slot) return;
  if (!win) return '印章还差一场胜利';
  if (card.test(s)) return;
  if (i===2) return '印章需单回合 3 拍或零封';
  if (i===4) return '印章需接住 1 个风球';
  return '本场还差 '+((i===3 ? 2 : 1)-s.stat.perfect)+' 次精准回击';
}
export function stampReturn(s: Match, slot: number) {
  const i = s.hero - 1, m = s.islands.m1, card = pendingVisit(s,i);
  if (!card || card.slot !== slot || !card.test(s)) return false;
  m.stamps |= 1<<i;
  for (const id of stampRewards(m.stamps)) if (!m.owned.includes(id)) m.owned.push(id);
  return true;
}

// The second half of the tour previews its next playable rule in the same
// place as the earlier recruits. Never promise an already completed unlock.
export const checkpoints = [
  '冠军商店', '每日挑战', '三场擂台', '星璃入队',
  '馆主复仇', '六场擂台', '熔岩拖尾', '冰风精英馆', '冠军轮换赛', '巡回赛金杯',
];
// A message from the teammate at the end of the next island.
const invitations = [
  '', '', '', '「别划啦，我给你们叫了顺风！」',
  '「只给一张船票？我的分身坐哪儿？」',
  '「奖杯擦亮点，我要对着它扎头发！」',
];
export function nextInvitation(s: Player & Pick<Match,'names'>, gym: number) {
  const hero=joins.findIndex(n=>n===(gym+1)*10);
  if (!invitations[hero] || canField(s,hero)) return;
  const goal=s.names[hero]+'入队';
  return {
    hero,
    line: invitations[hero],
    unlock: goal===checkpoints[gym] ? goal : goal+'、'+checkpoints[gym],
  };
}
export const travelLines = [
  '先拿球拍。冠军的椰子，我替你冰着！',
  '导师在等你。先接一球，别忙着递椰子！',
  '霜月说别滑倒。她自己先滑到了网前。',
  '风铃的发球往左，帽子往右。你追哪个？',
  '夜瞳说请全队吃饭。来的却是分身。',
  '集齐两颗星，赶在流星前接住球！',
  '火山旁边铺闪电跑道？馆主可真会选址。',
  '黄带能提速。追错分身也会更快。',
  '风往右，冰往左。记得反向刹车！',
  '每分都换招。椰子已经上桌了！',
];
// Start on the next unfinished court, then revisit a missing star before
// falling back to the final rematch. The album calls this for completed gyms.
export function revisitSlot(stars: number[], gym?: number) {
  const start = gym === undefined ? 0 : gym * 10;
  const end = gym === undefined ? 100 : start + 10;
  for (let i=start; i<end; i++) if (stars[i]!==7) return i;
  return end-1;
}
export function starRouteLabel(slot: number, fromGym?: number) {
  const gym=Math.floor(slot/10);
  return (gym===fromGym?'去':'第'+(gym+1)+'馆 · ')+'第'+(slot%10+1)+'关补星';
}
export function tourTarget(cleared: number[]) {
  const gym=cleared.findIndex(n=>n<10);
  if(gym<4)return;
  if(gym===7 && cleared[8]===10 || gym===8 && cleared[9]===10)return;
  return {gym, left:10-cleared[gym], name:checkpoints[gym]};
}

// Keep the map exit on boss rematches, including legacy out-of-order elite wins.
export function fillingGap(cleared: number[], slot: number, before: number) {
  return slot % 10 !== 9 && !!(before & 1) && before !== 7 && cleared[Math.floor(slot/10)] === 10;
}

// A short win may leave a stamp goal incomplete. Never suggest an unrelated
// replay as the next chapter, or consume a full-tray skip on the player's behalf.
export function routeAfterWin(s: Pick<Match,'lastWin'|'activitySlot'|'islands'|'m1Result'>) {
  const r=s.m1Result, slot=s.activitySlot, {cleared,boxes,pending}=s.islands;
  if (!r || r.slot!==slot || s.lastWin!==0 || r.boss || r.master || pending) return;
  if (r.missedStamp) return {label:'再试回访',slot,confirm:boxes.length===4};
  if (r.stamped) {
    const g=cleared.findIndex(n=>n<10);
    return g<0 ? {label:'回收藏册',slot:-1,album:'stamps' as const,confirm:false} :
      {label:'回到主线',slot:g*10+cleared[g],confirm:false};
  }
  // On a star replay prefer the same conquered gym. Only a completed
  // tour should send the player to another island to finish the collection.
  const gym = Math.floor(slot / 10);
  const complete = cleared.every(n=>n===10);
  if (complete || fillingGap(cleared,slot,r.before)) {
    const stars = s.islands.m1.stars;
    if (stars[slot] !== 7) return {label:'再试补星',slot,confirm:false};
    const local = revisitSlot(stars, gym);
    const next = stars[local] !== 7 || !complete ? local : revisitSlot(stars);
    if (stars[next] !== 7) return {label:starRouteLabel(next,gym),slot:next,confirm:false};
    if (complete) return {label:'查看金杯',slot:-1,album:'cups' as const,confirm:false};
  }
  if (boxes.length===4 && slot%10!==9 && !(r.before&1) && cleared[Math.floor(slot/10)]===slot%10+1)
    return {label:'下一关',slot:slot+1,confirm:true};
}
