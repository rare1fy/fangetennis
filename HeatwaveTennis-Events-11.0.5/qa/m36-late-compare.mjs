import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
const out = 'qa-output/m3/night4/late/';
const read = (tag) => JSON.parse(readFileSync(out + tag + '.json', 'utf8'));
const before = read('before'),
  after = read('after'),
  rows = read('after-stats');
assert.equal(after.games.length, 4680);
assert.equal(after.paths.length, 780);
assert.equal(after.controls.length, 1170);
assert.deepEqual(before.paths, after.paths);
let n = 0;
for (const [i, g] of after.games.entries()) {
  const prev = before.games[i];
  for (const [j, m] of g.miss.entries()) {
    n++;
    const { hint, ...rest } = m,
      { hint: old, ...other } = prev.miss[j];
    assert.deepEqual(rest, other, 'changed miss ' + i + ' ' + j);
  }
  const { miss, ...values } = g,
    { miss: orig, ...base } = prev;
  assert.deepEqual(values, base, 'changed result ' + i);
  assert.equal(miss.length, orig.length);
}
const remarks = (gs) => gs.filter((g) => g.loss === 0 && g.mode === 'base');
const audit = (data) =>
  [1, 0].map((tier) => {
    const gs = remarks(data.games).filter((g) => g.tier === tier);
    const lost = gs.flatMap((g) => g.miss);
    const wide = lost.filter((m) => m.issue === 'wide');
    const late = wide.filter(({ s: [x, z, r, d, v, fx, fz] }) => Math.abs(fx) <= 0.9 && Math.abs(fz) <= 1.2);
    const away = wide.filter(({ s: [x, z, r, d, v] }) => v * x < 0 && Math.abs(v) > 1);
    const correct = (xs) => xs.filter((m) => m.hint.includes(m.s[0] < 0 ? '往左' : '往右')).length;
    const reverse = (xs) => xs.filter((m) => m.hint.includes(m.s[0] > 0 ? '往左' : '往右')).length;
    const hidden = lost.filter((m) => m.issue === 'trick');
    const finals = gs
      .filter((g) => !g.win)
      .map((g) => g.miss.at(-1))
      .filter((m) => m.issue === 'wide');
    return {
      tier,
      total: lost.length,
      wide: wide.length,
      correct: correct(wide),
      wrong: reverse(wide),
      late: late.length,
      lateTold: correct(late),
      away: away.length,
      awayTold: correct(away),
      trick: hidden.length,
      trickMention: hidden.filter((m) => m.hint.includes('真球')).length,
      finals: finals.length,
      finalTold: correct(finals),
    };
  });
const left = audit(before),
  right = audit(after);
const assist = Object.fromEntries(
  ['reaction', 'pace', 'aim'].map((mode) => [
    mode,
    after.controls.filter((g) => g.name === mode && g.win).length,
  ]),
);
console.table(left);
console.table(right);
console.log(assist, n);
writeFileSync(out + 'audit.json', JSON.stringify({ left, right, assist, verified: n }, null, 2));
const report = [];
report.push(
  '# 88～100 关失分与免费重试',
  '',
  '两档每关 30 个种子，六名球员各五次，30 Hz 虚拟摇杆加游戏内部物理分步。普通档约 285 毫秒反应、86% 推杆、横纵误差 ±0.78/0.64；慢档约 380 毫秒、76%、误差 ±1.24/0.94。两档对分身都有一半概率先追错。移动依据游戏落点及预测数据，未模拟真人读屏与选择，不能据此认定预警的真人可读性或实际关卡留存。',
  '',
  '每档每关固定种子做六组对照。保持新档初始配置时只有赤焰穿精良香蕉套，其余球员空装。将同一精良套穿给当前球员，或预设该馆推荐史诗护腕的三场试用，再各跑首战。另以同一关预置三败、五败、五败加免费整套试用进行独立比较。试用护腕预先放入隔离档，不说明其领取来源。免费整套借装优先，不扣护腕场次。所有过程没有调用广告。',
  '',
  '另将首战失利的样本保留原进度继续打，用新种子逐局重赛。此路全程不用借装，不主动送分，不看广告。总时间含分间停顿，不含菜单停留。',
  '',
  '## 初次抵达每关',
  '',
  '下表每格均为普通档 / 慢档。胜场分母各 30。失分归类先判隐藏和已追错分身，再判第一跳时横向偏差超出实际拍宽且大于等于纵向偏差，再判站位超出落点深度，其余归近身。这是落地瞬间的站位观测，不能单独证明丢分原因。',
  '',
  '| 关 | 首胜数 | 穿精良套 | 试用护腕 | 三败重试 | 五败重试 | 五败借装 | 丢分 | 横距 | 纵距 | 真假球 | 近身 | 慢档第4场人数 | 慢档过关中位 / P90 分钟 |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
);
for (let i = 0; i < rows.length; i += 2) {
  const a = rows[i],
    b = rows[i + 1];
  report.push(
    '| ' +
      [
        a.stage || '合计',
        ['initial', 'starter', 'loan', 'after3', 'after5', 'trial', 'lost', 'wide', 'depth', 'trick', 'other']
          .map((k) => a[k] + '/' + b[k])
          .join(' | '),
        b.try4,
        b.mins + ' / ' + b.p90min,
      ].join(' | ') +
      ' |',
  );
}
report.push(
  '',
  '## 区分影响因素',
  '',
  '从慢档首战的 390 场出发，原胜场 ' +
    rows.at(-1).initial +
    '。每次只把一项调回普通档，缩短反应延迟后胜 ' +
    assist.reaction +
    '，恢复推杆幅度胜 ' +
    assist.pace +
    '，收窄落点误差胜 ' +
    assist.aim +
    '。不能把三个差额相加，场上每次回击都会改变后续来球。',
  '',
);
for (const row of rows.slice(-2)) {
  report.push(
    (row.tier ? '普通' : '慢') +
      '档首战中，少于 10 拍的分失分率 ' +
      row.shortRate +
      '%，达到 10 拍的分失分率 ' +
      row.longRate +
      '%，其中合击与融合共丢 ' +
      row.fusion +
      ' 分、单人大招丢 ' +
      row.ultimate +
      ' 分。自然重赛总计 ' +
      row.attempts +
      ' 场。需要打第 2、3、4、5、6、7 场的人次分别为 ' +
      [row.try2, row.try3, row.try4, row.try5, row.try6, row.try7].join('、') +
      '。中位 ' +
      row.mins +
      ' 分钟，P90 ' +
      row.p90min +
      ' 分钟，未过关 ' +
      row.fail +
      ' 人次。',
    '',
  );
}
report.push(
  '长回合的失分比例未更高，不能从长局推导疲劳。多数慢档会在免费借装出现前靠原有重试保护通过。五败的固定对照中胜率已很高，不再额外降难，也不把借装作为唯一出口。',
  '',
  '## 末球定位复核',
  '',
  '旧提示只看第二跳终点，此时玩家可能已经跑到旧落点。精英主线现在按第一跳的拍宽和纵深判断，分身优先。方向是球相对当时站位的方位。晚到用第二跳时横差 ≤0.9、纵差 ≤1.2 且第一跳横距超出拍宽近似。反向移动指第一跳时横向速度绝对值超过 1 且方向背离落点，不把击退或打滑归咎于手势。',
  '',
  '| 档 | 首跳横距失位 | 提示同向 | 反向提示 | 晚到时同向 | 反向移动时同向 | 决胜分同向 | 分身提示 |',
  '|---|---|---|---|---|---|---|---|',
);
for (let i = 0; i < 2; i++) {
  const a = left[i],
    b = right[i];
  const pair = (key, n) => n && !b[n] ? '无样本' : a[key] + ' → ' + b[key] + (n ? ' / ' + b[n] : '');
  report.push(
    '| ' +
      [
        b.tier ? '普通' : '慢',
        b.wide,
        pair('correct'),
        pair('wrong'),
        pair('lateTold', 'late'),
        pair('awayTold', 'away'),
        pair('finalTold', 'finals'),
        pair('trickMention', 'trick'),
      ].join(' | ') +
      ' |',
  );
}
report.push(
  '',
  '普通档与慢档自动走位在横距不足的样本中均未出现持续反向奔跑。单独构造向右移动六个物理分步、落点在左侧的场景，检查真实右移速度大于 1，仍提示提前向左。另测了冲过落点、落点附近、真实分身、短球、压线深球和下一分清除。',
  '',
  '第 90、92 关慢档分别有 139、69 次纵深不足，合占 240 次纵深失位的 86.7%。第 93、99 关包揽慢档 94 次分身误判。第 96、100 关的慢档首胜均为 0/30，三败后不借装分别 24、19 胜，五败免费借装后均 30 胜。这几关应优先观察首次失利是否能带来有用反馈。',
  '',
  '同种子修改前后，4,680 场独立比赛的比分、用时、逐分拍数及 ' +
    n +
    ' 次失分的来球与站位记录逐一相同，780 条连续重试路径也一致。仅比较文案差异。统计的是核心提示，局间若触发风球或分身事件，场内专项提示仍可优先显示。',
  '',
  '[旧记录](before.json) · [复测](after.json) · [分关指标](after-stats.json) · [方向对照](audit.json)',
  '',
  '## 双屏对照与免费整套试用',
  '',
  '两轮独立 Edge 移动视口，预设五连败末球和比分，第一跳由游戏物理计算，第二跳将人物设在原落点，旧版对照只删除该球的首跳记录。第一轮发现同一存档第二次失利时新增技巧星干扰下方文字对照，第二轮在两组固定同样的旧星数。第 96、100 关分别模拟左、右来球，提示行横向保留 89.8%，不遮挡试用按钮。触屏实际点试用后，已进入幸运小丑三件套，已有史诗护腕仍余两场，零激励，旧提示消失。满箱与普通箱位下的试用和消耗还通过核心单测验证。',
  '',
  '[第一轮](first-inspection/results.json) · [96 关旧提示](screens/640-before.png) · [96 关新提示](screens/640-after.png) · [96 关借装](screens/640-free.png) · [100 关旧提示](screens/800-before.png) · [100 关新提示](screens/800-after.png) · [100 关借装](screens/800-free.png) · [点击与装备记录](screens/results.json) · [46 项相关测试](tests.log)',
  '',
  '复跑当前版本依次执行 node qa/m36-late.mjs 30 after、node qa/m36-late-metrics.mjs after、node qa/m36-late-compare.mjs。比较依赖已保存的 before.json。',
);
writeFileSync(out + '失分与免费重试.md', report.join('\n') + '\n');
