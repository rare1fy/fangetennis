import { lessons, levels, lengths, sessions } from '../core/coach';
import { mark, panelHeader } from './bookArt';
import { Paint, yellow, white } from './paint';
import type { ScreenState, Command } from './types';

export function rules(p: Paint, s: ScreenState, act: Command, back: () => void) {
  panelHeader(p, '单打赛制', 1, back);
  // Keep the controls on a common grid independent of the safe-area margins.
  p.ink('比赛长度', 70, 231, 46, white, 392, 'left');
  p.ink(s.names[s.hero] + '出战', 827, 231, 34, '#d4f8ff', 330, 'right');
  lengths.forEach((n, i) => {
    const y = 289 + 190 * i,
      active = s.selectedTarget === n;
    const dy = p.hit(66, y, 768, 157, () => act('length', n)) ? 5 : 0;
    const top = y + dy;
    p.keyFace(
      66,
      top,
      768,
      157,
      active ? '#11a6ff' : '#fbfdff',
      active ? '#0653d7' : '#daefff',
      active ? '#043d9c' : '#94b5e0',
      !!dy,
      active ? '#ffe71d' : '#031834',
    );
    mark(p, [5, 42, 46][i], 143, top + 72, 116);
    const type = active ? white : '#081e46';
    p.text(sessions[i], 227, top + 48, 47, type, 338, 'left', 950, undefined, true);
    p.text(
      i === 0 ? '抢 5 分，4 平一球定胜负' : '抢 ' + n + ' 分，领先 2 分获胜',
      227,
      top + 107,
      31,
      type,
      398,
      'left',
      800,
    );
    p.text(n + ' 分', 720, top + 72, 59, active ? yellow : '#0753a6', 155, 'center', 950, undefined, true);
    if (active) {
      p.circle(808, top + 14, 27, '#ffea2e', '#061633', 5);
      p.text('✓', 808, top + 13, 39, '#061633');
    }
  });
  p.ink('对手水平', 70, 899, 46, white, 427, 'left');
  levels.forEach((text, i) =>
    p.button(
      66 + i * 262,
      957,
      244,
      115,
      (i === s.selectedDifficulty ? '✓ ' : '') + text,
      () => act('difficulty', i),
      i === s.selectedDifficulty ? 'gold' : 'dark',
      44,
    ),
  );
  p.veil(0, 1116, 900, 205);
  p.ink(
    sessions[lengths.indexOf(s.selectedTarget)] + ' · ' + levels[s.selectedDifficulty],
    450,
    1176,
    48,
    yellow,
    710,
  );
  p.ink(
    ['放慢来球，练习跑位和回击', '经典节奏，提前站稳打出完美', '对手追球更快，注意回中防守'][
      s.selectedDifficulty
    ],
    450,
    1260,
    38,
    '#d6faff',
    724,
  );
  p.button(66, 1362, 768, 150, '开始比赛', () => act('play'), 'gold', 65);
}
export function coachBar(p: Paint, s: ScreenState, act: Command, leave: () => void) {
  const i = s.lesson;
  const [title, message] = lessons[i];
  p.shiftY(-p.edge, () => {
    p.button(23, 33, 109, 105, '', () => act('pause'));
    for (const x of [50, 84]) p.panel(x, 50, 22, 60, 5, white, '#031136', 5);
    p.button(766, 33, 109, 105, '×', leave, 'blue', 82);
    p.button(597, 33, 150, 105, '跳过', () => act('skip'), 'dark', 39);
    p.box(153, 34, 421, 101, '#153777', '#091f52', 22);
    p.ink('热身 ' + (i + 1) + '/5', 257, 81, 39, white, 180);
    for (let j = 0; j < 5; j++) {
      p.panel(362 + j * 39, 66, 33, 30, 9, j < i ? '#8ced19' : j === i ? yellow : '#0d214a', '#040b27', 3);
    }
  });
  const win = s.phase === 'point' && s.lastWin === 0;
  const line = s.phase === 'point' ? s.lessonReason : message;
  p.panel(38, 1158, 824, 135, 24, '#041b4aed', '#6ac7ff', 5);
  p.ink(
    s.phase === 'point' ? (win ? '成功！' : '再试一次') : title,
    450,
    1198,
    44,
    win ? '#a3ff27' : yellow,
    741,
  );
  p.text(line, 450, 1255, 37, white, 767);
}

export function coachHint(p: Paint, s: ScreenState) {
  if (s.lesson >= 0 || s.drilling) return;
  if (s.phase === 'point' && s.coachHint && !s.net && !s.finalPoint) {
    p.panel(117, 1178, 666, 73, 20, '#061130de');
    const hint = s.court?.feedback === '追错幻影' ? '看清白光，跟住真球' :
      s.court?.feedback === '漏接风球' ? '顺着风向，提前跑到落点' : s.coachHint;
    p.ink(hint, 450, 1214, 37, '#ffef8c', 621);
  }
}
