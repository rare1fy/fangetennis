import { lessons, levels, lengths, sessions } from '../core/coach';
import { mark, panelHeader } from './bookArt';
import { Paint, yellow, white } from './paint';
import type { ScreenState, Command } from './types';

export function rules(p: Paint, s: ScreenState, act: Command, back: () => void) {
  panelHeader(p, '单打赛制', 1, back);
  p.ink('比赛长度', 92, 221, 47, white, 420, 'left');
  lengths.forEach((n, i) => {
    const y = 274 + 192 * i,
      active = s.selectedTarget === n;
    p.button(56, y, 788, 157, '', () => act('length', n), active ? 'lime' : 'dark');
    mark(p, [5, 42, 46][i], 151, y + 72, 113);
    p.ink(sessions[i], 236, y + 51, 53, active ? yellow : white, 287, 'left');
    p.text(
      i === 0 ? '抢 5 分，4 平一球定胜负' : '抢 ' + n + ' 分，领先 2 分获胜',
      235,
      y + 108,
      34,
      '#fff',
      435,
      'left',
      850,
      '#102459',
    );
    p.ink(n + ' 分', 730, y + 70, 62, active ? yellow : white, 164);
  });
  p.ink('对手水平', 92, 899, 47, white, 427, 'left');
  levels.forEach((text, i) =>
    p.button(
      56 + i * 268,
      957,
      250,
      106,
      text,
      () => act('difficulty', i),
      i === s.selectedDifficulty ? 'lime' : 'blue',
      43,
    ),
  );
  p.panel(58, 1102, 784, 97, 20, '#0b2e69', '#061331', 5);
  p.ink(
    ['放慢来球，练习跑位和回击', '观察对手位置，提前回到中路', '对手会预判惯用线路，注意换节奏'][
      s.selectedDifficulty
    ],
    450,
    1149,
    36,
    '#a1efff',
    737,
  );
  p.button(63, 1250, 773, 112, '五球教学', () => act('lesson'), 'blue', 48);
  p.button(63, 1408, 773, 139, '开始比赛', () => act('play'), 'gold', 64);
}

function coachPrompt(s: ScreenState) {
  if (s.phase === 'point') return [s.lastWin === 0 ? '成功！' : '再试一次', s.lessonReason];
  if (s.phase === 'live' && s.ball.to === 1)
    return ['已回击', s.lesson === 4 ? '热身完成，准备开赛' : '准备接下一球'];
  return lessons[s.lesson];
}

export function coachBar(p: Paint, s: ScreenState, act: Command, leave: () => void) {
  const i = s.lesson;
  const [title, line] = coachPrompt(s);
  p.button(23, 33, 109, 105, '', () => act('pause'));
  for (const x of [50, 84]) p.panel(x, 50, 22, 60, 5, white, '#031136', 5);
  p.button(766, 33, 109, 105, '×', leave, 'blue', 82);
  p.button(597, 33, 150, 105, '跳过', () => act('skip'), 'dark', 39);
  p.box(153, 34, 421, 101, '#153777', '#091f52', 22);
  p.ink('热身 ' + (i + 1) + '/5', 257, 81, 39, white, 180);
  for (let j = 0; j < 5; j++) {
    p.panel(362 + j * 39, 66, 33, 30, 9, j < i ? '#8ced19' : j === i ? yellow : '#0d214a', '#040b27', 3);
  }
  const win = s.phase === 'point' && s.lastWin === 0;
  p.panel(38, 1158, 824, 135, 24, '#041b4aed', '#6ac7ff', 5);
  p.ink(title, 450, 1198, 44, win ? '#a3ff27' : yellow, 741);
  p.text(line, 450, 1255, 37, white, 767);
}

export function shotFeedback(p: Paint, s: ScreenState) {
  if (s.phase === 'point' && s.coachHint && !s.net && !s.finalPoint) {
    p.panel(117, 1178, 666, 73, 20, '#061130de');
    p.ink(s.coachHint, 450, 1214, 37, '#ffef8c', 621);
  } else if (s.phase === 'live' && s.ball?.tactic && s.ball.to === 1 && s.ball.realAge < 0.58) {
    p.ink(s.ball.tactic, 756, 1270, 42, yellow, 241);
  }
}
