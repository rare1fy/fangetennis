import { readFileSync } from 'node:fs';
import { installCast, hasLook } from '../src/present/cast';
import { looks as roster } from '../tools/roster.mjs';
import { describe, expect, it } from 'vitest';
import { Match } from '../src/core/match';
import { tourFrom } from '../src/core/islandTour';
import { choices, loadLooks, lookTile, selectedLook, setLook } from '../src/present/looks';
import { createUI } from '../src/ui';

/** A deliberately small mini-game canvas. Unsupported calls fail instead of falling back to a browser. */
function harness(edge = 0) {
  const text: string[] = [];
  const images: number[][] = [];
  let depth = 0,
    now = 0,
    touchId = 0;
  const noop = () => {};
  const gradient = () => ({ addColorStop: noop });
  const ctx = {
    createLinearGradient: gradient,
    createRadialGradient: gradient,
    save() {
      depth++;
    },
    restore() {
      if (--depth < 0) throw Error('Unbalanced canvas restore');
    },
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    bezierCurveTo: noop,
    closePath: noop,
    fill: noop,
    stroke: noop,
    setLineDash: noop,
    arc: noop,
    ellipse: noop,
    fillRect: noop,
    clip: noop,
    drawImage(_img: CanvasImageSource, ...values: number[]) {
      if (values.some((n) => !Number.isFinite(n))) throw Error('Non-finite image rectangle');
      images.push(values);
    },
    strokeText: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    transform: noop,
    fillText(value: string) {
      text.push(value);
    },
  } as unknown as CanvasRenderingContext2D;
  const game = new Match();
  const actions: [string, (string | number)?][] = [];
  const atlas = {} as CanvasImageSource;
  const ui = createUI(
    {
      players: atlas,
      stickers: atlas,
      book: atlas,
      blue: atlas,
      club: atlas,
      prize: atlas,
      defeat: atlas,
    },
    (cmd, value) => {
      if (cmd === 'cue') return;
      actions.push([cmd, value]);
      switch (cmd) {
        case 'stickers':
          game.stickerSlots = JSON.parse(String(value));
          break;
        case 'look':
          setLook({ readStore: () => null, writeStore: () => {} }, game.hero, Number(value));
          break;
        case 'hero':
          game.hero = Number(value);
          break;
        case 'island':
          game.beginActivity('island', Number(value));
          break;
        case 'trial':
          game.beginActivity('island', Number(value), true);
          break;
        case 'rematch':
          game.replay();
          break;
        case 'play':
          game.startSolo();
          break;
        case 'length':
          game.selectRules(Number(value), game.selectedDifficulty);
          break;
        case 'difficulty':
          game.selectRules(game.selectedTarget, Number(value));
          break;
        case 'pause':
          game.pauseGame();
          break;
        case 'resume':
          game.play(false);
          break;
        case 'home':
          game.home();
          break;
        case 'event':
          game.demo10 = Number(value);
          game.play();
          break;
        case 'practiceSlow':
        case 'practice':
          game.startFusionPractice(Number(value), cmd === 'practiceSlow');
          break;
        case 'lesson':
          game.startSolo(true);
          break;
        case 'skip':
          game.finishLesson();
          break;
        case 'hideRivalStickers':
          game.hideRivalStickers = !game.hideRivalStickers;
          break;
        case 'pref':
          if (value === 'sound' || value === 'music' || value === 'quality' || value === 'follow' || value === 'motion')
            game.changePref(value);
          break;
        case 'follow':
          if (game.follow !== Boolean(value)) game.changePref('follow');
          break;
        case 'quality':
          if (['自动', '流畅', '高清'].includes(String(value))) {
            for (let step = 0; step < 2 && game.qualityMode !== value; step++) game.changePref('quality');
          }
          break;
        case 'lan':
          game.reset('lan');
          game.lan = { status: 'menu' };
          break;
      }
    },
  );
  function frame(step = 16) {
    text.length = 0;
    images.length = 0;
    ui.draw(ctx, game, (now += step), edge ? { left: 0, top: -edge, width: 900, height: 1600 + 2 * edge, edge } : undefined);
    expect(depth).toBe(0);
  }
  function gesture(x: number, y: number, u = x, v = y, cancel = false) {
    const id = ++touchId;
    if (!ui.pointer('down', x, y, id)) return false;
    frame();
    ui.pointer('move', u, v, id);
    ui.pointer(cancel ? 'cancel' : 'up', u, v, id);
    frame();
    return true;
  }
  function key(k: string) {
    expect(ui.key(k)).toBe(true);
    frame();
  }
  frame();
  function court() {
    game.delay = Math.min(2.6, game.delay);
    frame();
  }
  return { game, ui, frame, court, text, images, actions, tap: gesture, key };
}

describe('Canvas game screens without a document', () => {
  it('skips the island celebration, inspects match details and advances with exactly one chest', () => {
    const { game, tap, key, frame, text } = harness();
    game.beginActivity('island', 0);
    frame();
    game.stat.longest = 9;
    game.stat.perfect = 2;
    game.score = [2, 1];
    game.won(0);
    game.showResult(0);
    frame();
    tap(440, 660);
    expect(text).toEqual(expect.arrayContaining(['木质宝箱已入库', '3/5', '浪花拖尾已解锁', '下一关', '详情']));
    expect(text).not.toContain('最长回合');
    const original = JSON.stringify(game.islands);
    tap(771, 1018);
    expect(text).toEqual(expect.arrayContaining(['比赛详情', '3 : 1', '最长回合', '9 拍', '2 次', '导师融合']));
    key('Escape');
    expect(text).not.toContain('比赛详情');
    // The score is also tappable. The panel absorbs clicks, and both close controls work.
    tap(444, 992);
    tap(640, 770);
    expect(text).toContain('比赛详情');
    tap(790, 262);
    expect(text).not.toContain('比赛详情');
    tap(780, 991);
    tap(446, 1296);
    expect(text).not.toContain('比赛详情');
    expect(JSON.stringify(game.islands)).toBe(original);
    tap(640, 1500);
    expect(game.mode).toBe('play');
    expect(game.activitySlot).toBe(1);
    expect(game.islands.boxes).toHaveLength(1);
  });

  it('keeps earned loss stars, allows equipment adjustment, retry or one loan after five losses', () => {
    for (const action of ['adjust', 'retry', 'loan']) {
      const { game, ui, tap, frame, text } = harness();
      game.islands.losses[0] = 4;
      game.beginActivity('island', 0);
      frame();
      game.score = [0, 2];
      game.stat.perfect = 1;
      game.won(1);
      game.showResult(1);
      frame();
      frame(1600);
      expect(text).toEqual(expect.arrayContaining(['技巧星已保留', '精准回击 1 次', '调整装备', '再来一次', '试用一局']));
      expect(game.islands.boxes).toHaveLength(0);
      if (action === 'adjust') {
        tap(164, 1490);
        expect(game.mode).toBe('home');
        expect(ui.page).toBe('gear0');
      } else {
        if (action === 'loan') tap(720, 1280);
        else tap(610, 1490);
        expect(game.mode).toBe('play');
        expect(game.activitySlot).toBe(0);
        expect(game.islandTrial).toBe(action === 'loan');
      }
      expect(game.islands.m1.stars[0]).toBe(4);
    }
  });
  it('claims the highlighted island sticker once, then assigns it to first score', () => {
    const { game, ui, tap, key, frame, text } = harness();
    game.islands = tourFrom({ cleared: [2], m1: { stars: [7, 3] } });
    frame();
    expect(text).toContain('可以领取');
    tap(445, 1270);
    expect(ui.page).toBe('islands');
    expect(text).toContain('星级奖励');
    tap(763, 440);
    expect(game.islands.m1.stickers).toEqual([66]);
    expect(game.islands.m1.claimed[0]).toBe(1);
    key('Escape');
    tap(763, 440);
    expect(text).toContain('星级奖励');
    expect(game.islands.m1.stickers).toEqual([66]);
    key('Escape');
    key('Escape');
    expect(ui.page).toBe('base');
    tap(612, 1054);
    tap(427, 818);
    expect(text).toContain('收藏贴纸');
    tap(111, 937);
    expect(text).toContain('前往冠军商店解锁');
    tap(111, 1197);
    expect(text).toContain('开启道馆宝箱有机会获得');
    tap(810, 819);
    tap(247, 937);
    expect(text.join('')).toContain('雷霆岛');
    tap(111, 937);
    tap(450, 1505);
    expect(game.stickerSlots).toEqual([3, 66, 38, 5, 40]);
  });

  it('previews, buys and equips ice felt with a single charge even on rapid taps', () => {
    const { game, ui, tap, frame, text } = harness();
    game.islands = tourFrom({ cleared: [10], m1: { balls: 120 } });
    frame();
    tap(84, 680);
    expect(ui.page).toBe('shop');
    expect(text).toContain('冰晶网球');
    tap(648, 837);
    expect(text).toContain('替换比赛中的网球外观');
    tap(645, 1496);
    expect(game.islands.m1.balls).toBe(120);
    frame(300);
    tap(645, 1496);
    expect(text).toContain('购买成功！');
    tap(645, 1496);
    expect(game.islands.m1.wear.ball).toBeUndefined();
    frame(450);
    tap(645, 1496);
    expect(game.islands.m1.wear.ball).toBe('ball-ice');
    expect(game.islands.m1.balls).toBe(0);
    expect(text).toContain('使用中');
    tap(648, 837);
    frame(300);
    expect(text).toContain('恢复默认');
    tap(645, 1496);
    expect(game.islands.m1.wear.ball).toBeUndefined();
    expect(game.islands.m1.owned).toContain('ball-ice');
  });
  it('navigates the island map without starting matches on drag or locked nodes', () => {
    const { tap,ui,game,text }=harness();
    tap(620,1492);
    expect(ui.page).toBe('islands');
    tap(630,719);
    expect(text.join('')).toContain('先通过');
    tap(445,510,442,1140);
    expect(ui.page).toBe('islands');
    tap(680,1490);
    expect(ui.page).toBe('stages');
    tap(630, 400);
    expect(text.join('')).toContain('先完成');
    tap(680,1490);
    expect(game.mode).toBe('play');
    expect(game.activity).toBe('island');
    expect(game.activitySlot).toBe(0);
  });
  it.each([0, 135])('separates lobby swipes, side buttons and the sticker tray at inset %i', (edge) => {
    const { game, tap, text, ui, key } = harness(edge);
    tap(817, 86 - edge);
    expect(ui.page).toBe('settings');
    ui.key('ArrowRight');
    key('Escape');
    const side = 360 - 0.52 * edge;
    tap(815, side, 235, side);
    expect([ui.page, game.hero]).toEqual(['base', 0]);
    tap(635, 608, 316, 608);
    expect([ui.page, game.hero]).toEqual(['base', 1]);
    tap(440, 608);
    expect(ui.page).toBe('pick');
    key('Escape');
    tap(611, 1050 + edge);
    const bottom = 1375 + 0.36 * edge;
    tap(100, bottom, 652, bottom);
    expect(text).toContain('2/2');
    key('Escape');
    expect([ui.page, game.hero]).toEqual(['base', 1]);
  });
  it.each([0, 135])('keeps map headers and the replay reward row outside the drag area at inset %i', (edge) => {
    const { game, tap, text, ui, key } = harness(edge);
    game.islands = tourFrom({ cleared: Array(10).fill(10), m1: { stars: Array(100).fill(3) } });
    const tapHeader = (x: number) => tap(x, 226 - edge, x + 2, 245 - edge);
    tap(630, 1470 + edge);
    tapHeader(124);
    expect(text).toContain('返回海图');
    key('Enter');
    key('ArrowDown');
    tap(819, 88 - edge);
    expect(ui.page).toBe('islands');
    expect(text).toContain('返回海图');
    key('Escape');
    expect(text).not.toContain('返回海图');
    for (const page of ['islands', 'stages']) {
      if (page === 'stages') tap(630, 1470 + edge);
      expect(ui.page).toBe(page);
      tapHeader(520);
      expect(text).toContain('星级奖励');
      key('Escape');
      expect(text).not.toContain('星级奖励');
      expect(ui.page).toBe(page);
      expect(game.mode).toBe('home');
    }
    tap(450, 1310 + edge, 451, 1329 + edge);
    expect(text).toContain('星级奖励');
    expect(game.mode).toBe('home');
  });
  it('discards pending exit taps after Escape and between cancel and the next frame', () => {
    const { game, tap, text, ui, court, frame, key } = harness();
    game.guided = true;
    game.startSolo();
    court();
    tap(75, 83);
    tap(185, 1470);
    expect(text).toContain('退出比赛？');
    key('ArrowDown');
    key('Enter');
    expect(text).toContain('退出比赛？');
    ui.pointer('down', 610, 975, 11);
    key('Escape');
    ui.pointer('up', 610, 975, 11);
    frame();
    expect([ui.page, game.mode]).toEqual(['settings', 'pause']);
    expect(text).not.toContain('退出比赛？');

    tap(185, 1470);
    expect(text).toContain('退出比赛？');
    ui.pointer('down', 220, 975, 12);
    ui.pointer('up', 220, 975, 12);
    ui.pointer('down', 610, 975, 13);
    frame();
    ui.pointer('up', 610, 975, 13);
    frame();
    expect([ui.page, game.mode]).toEqual(['settings', 'pause']);
    expect(text).not.toContain('退出比赛？');
    tap(185, 1470);
    tap(610, 975);
    expect([ui.page, game.mode]).toEqual(['base', 'home']);
  });
  it('loads a human for every old look without changing progression', () => {
    const packed = JSON.parse(readFileSync('src/assets/cast.txt', 'utf8'));
    installCast(packed);
    expect(packed.filter(Boolean)).toHaveLength(6);
    for (const save of ['[0,1,2,3,4,5]', '[6,7,8,9,10,11]', '[]']) {
      loadLooks({
        readStore: () => save,
        writeStore: () => {
          throw Error('unexpected write');
        },
      });
      for (let i = 0; i < 6; i++) {
        expect(hasLook(i)).toBe(false);
        expect(selectedLook(i)).toBe(i + 12);
        expect(choices(i)).toEqual([i + 12]);
      }
    }
  });
  it('offers only the installed looks with touch and keyboard input for each player', () => {
    installCast(readFileSync('src/assets/cast.txt', 'utf8'));
    const { tap, text, key, actions, game, ui } = harness();
    tap(280, 1054);
    for (let id = 0; id < 6; id++) {
      expect(game.hero).toBe(id);
      expect(text).not.toContain('动物');
      expect(text).not.toContain('Q版人形');
      const count = actions.length;
      ui.key('Q');
      ui.key('E');
      expect(actions).toHaveLength(count);
      key('ArrowRight');
    }
  });

  it('switches six players, opens every skill, and returns to the page that opened it', () => {
    const { game, tap, key, text, ui } = harness();
    expect(typeof document).toBe('undefined');
    tap(280, 1054);
    expect(ui.page).toBe('pick');
    tap(849, 1220);
    expect(game.hero).toBe(1);
    for (const i of [1, 2, 3, 4, 5, 0]) {
      tap(159 + 116 * i, 1226);
      expect(game.hero).toBe(i);
      expect(text).toContain(game.playStyles[i]);
      tap(165, 1475);
      expect(ui.page).toBe('skills');
      const labels = [
        game.gifts97[i][0],
        ...game.kit[i].map((k) => game.upgrades[k][0]),
        game.ult[i][0],
        game.netArts[i][0],
        '基础扑救率 ' + game.diveBase(i) + '%',
      ];
      labels.forEach((label, j) => {
        tap(77 + 125.5 * j, 888);
        expect(text).toContain(label);
      });
      key('ArrowRight');
      expect(text).toContain(labels[0]);
      tap(586, 1490);
      expect(game.mode).toBe('home');
      expect(ui.page).toBe('pick');
    }
    tap(360, 450, 119, 451);
    expect(game.hero).toBe(1);
    tap(360, 450, 119, 451, true);
    expect(game.hero).toBe(1);
    key('ArrowLeft');
    expect(game.hero).toBe(0);
    tap(675, 546);
    expect(text).toContain('球速与击退');
    tap(675, 546);
    expect(text).not.toContain('球速与击退');
    tap(610, 1475);
    expect(ui.page).toBe('base');
    expect(text).not.toContain('技能');
    expect(text).not.toContain('事件');
    expect(text).toContain('贴纸');
    tap(612, 1054);
    expect(ui.page).toBe('stickers');
    tap(83, 80);
    expect(ui.page).toBe('base');
  });

  it('edits five sticker triggers, discards drafts, and saves only on confirmation', () => {
    const { game, ui, text, tap, key, actions, images } = harness();
    const saved = game.stickerSlots.slice();
    tap(612, 1054);
    expect(text).toEqual(
      expect.arrayContaining(['我的贴纸', '进入比赛', '首次得分', '赛点', '获胜', '连胜', '确认', '1/2']),
    );
    expect(images.filter((r) => r[2] === 224 && r[3] === 224)).toHaveLength(29);
    tap(710, 950, 250, 970);
    expect(text).toContain('2/2');
    tap(111, 937);
    key('Escape');
    expect(ui.page).toBe('base');
    expect(actions).toEqual([]);
    expect(game.stickerSlots).toEqual(saved);
    tap(612, 1054);
    tap(311, 301);
    tap(246, 937);
    tap(589, 301);
    tap(810, 819);
    expect(text).toContain('2/2');
    tap(789, 1327);
    tap(311, 574);
    tap(111, 1197);
    tap(589, 574);
    expect(text).toContain('1/2');
    tap(111, 1067);
    tap(450, 422);
    expect(text).toContain('2/2');
    key('ArrowLeft');
    tap(111, 937);
    expect(game.stickerSlots).toEqual(saved);
    tap(450, 1505);
    expect(ui.page).toBe('base');
    expect(actions).toEqual([['stickers', JSON.stringify([1, 47, 36, 6, 0])]]);
    tap(612, 1054);
    expect(text).toContain('2/2');
    tap(150, 146); // blank corner outside the circular wheel
    tap(111, 937);
    key('Enter');
    expect(game.stickerSlots).toEqual([1, 24, 36, 6, 0]);
    expect(ui.page).toBe('base');
  });

  it('uses real seasonal standings and lifetime records, including the first row popup', () => {
    const { game, ui, text, tap, key, frame } = harness();
    game.tour.elo = [1243, 1735, 1279, 1000, 1501, 1046];
    game.tour.mp[1] = 884;
    game.tour.games[1] = 2;
    game.tour.appearances[1] = 40;
    game.tour.wins[1] = 23;
    game.tour.perfect[1] = 289;
    game.tour.best = 39;
    game.records = [50, 32, 345];
    frame();
    tap(73, 372);
    expect(text).toContain('本机角色榜');
    expect(text).toContain(String(game.rank10()));
    tap(724,205);
    for (const title of game.levels10) expect(text).toContain(title);
    tap(440,1360);
    expect(text.indexOf('雷影')).toBeLessThan(text.indexOf('赤焰'));
    tap(422, 667);
    expect(text).toEqual(expect.arrayContaining(['返回榜单', '289', '57.5%', '40', '884']));
    tap(733, 797);
    expect(text).toContain('返回榜单');
    key('Escape');
    expect(text).not.toContain('返回榜单');
    tap(607, 1470);
    expect(text).toEqual(expect.arrayContaining(['生涯数据', '熟练度', '2 / 10']));
    tap(295, 903); // third row, ID 2
    expect(text).toContain('防守 · 0 / 10');
    tap(475, 1070);
    expect(text).not.toContain('返回榜单');
    tap(295, 1032); // fourth row, ID 0 must not be treated as no popup
    expect(text).toContain('强攻 · 0 / 10');
    key('Escape');
    tap(185, 1470);
    expect(ui.page).toBe('stats');
    expect(text).toEqual(expect.arrayContaining(['64.0%', '345 次', '39 拍']));
    tap(185, 1470);
    expect(ui.page).toBe('rank');
    tap(185, 1470);
    expect(ui.page).toBe('stats');
    expect(text).toContain('详细数据');
    tap(616, 1470);
    expect(ui.page).toBe('recordsDetail');
    key('Escape');
    key('Escape');
    expect(ui.page).toBe('rank');
    key('Escape');
    expect(ui.page).toBe('base');
  });

  it.each([0, 74, 130, 135])('keeps shifted choices and wheel taps in sync at inset %i', (edge) => {
    const {game, ui, text, tap, key} = harness(edge);
    tap(818, 80 - edge);
    tap(272, 930);
    expect([game.music, game.sound]).toEqual([false, true]);
    tap(689, 930);
    expect([game.music, game.sound]).toEqual([false, false]);
    tap(761, 278 - edge * 0.64);
    expect(game.hideRivalStickers).toBe(true);
    tap(702, 1320 + edge * 0.66);
    expect(game.motionOK).toBe(false);
    tap(470, 714 - edge * 0.22);
    expect(ui.page).toBe('stats');
    for (let n = 0; n < 4; n++) {
      tap(164, 1470 + edge);
      expect(ui.page).toBe('rank');
      tap(164, 1470 + edge);
      expect(ui.page).toBe('stats');
    }
    tap(605, 1470 + edge);
    expect(ui.page).toBe('recordsDetail');
    tap(742, 218 - edge * 0.69);
    tap(537, 881 + edge * 0.12);
    expect(text).toContain('星璃 · 技术统计');
    key('Escape');
    key('Escape');
    expect(ui.page).toBe('settings');
    key('Escape');
    tap(630, 1050 + edge);
    expect(ui.page).toBe('stickers');
    tap(250, 474 - edge * 0.55);
    tap(247, 937 + edge * 0.36);
    tap(445, 1492 + edge * 0.68);
    expect(game.stickerSlots[2] % 24).toBe(1);
    expect(ui.page).toBe('base');
  });

  it('selects a specific camera or quality option without cycling through other choices', () => {
    const { game, ui, text, tap, key, actions } = harness();
    tap(820, 80);
    expect(text).toContain('游戏设置');
    expect(text).toEqual(expect.arrayContaining(['动效', '精简', '完整']));
    tap(693, 1320);
    expect(game.motionOK).toBe(false);
    tap(693, 1320);
    expect(game.motionOK).toBe(false);
    tap(483, 1320);
    expect(game.motionOK).toBe(true);
    tap(707, 942);
    expect(game.sound).toBe(false);
    tap(478, 1090);
    expect(game.follow).toBe(true);
    tap(696, 1090);
    expect(game.follow).toBe(false);
    tap(731, 1238);
    expect(game.qualityMode).toBe('高清');
    const count = actions.length;
    tap(731, 1238);
    expect(actions).toHaveLength(count);
    tap(587, 1238);
    expect(game.qualityMode).toBe('流畅');
    tap(441, 1238);
    expect(game.qualityMode).toBe('自动');
    tap(425, 714);
    expect(text).toContain('我的战绩');
    key('Escape');
    expect(ui.page).toBe('settings');
    tap(450, 418);
    expect(text).toContain('玩法说明');
    tap(450, 1475);
    expect(ui.page).toBe('practice');
    tap(665, 219);
    tap(670, 83);
    expect(ui.page).toBe('practice');
    tap(223, 1463);
    tap(79, 76);
    expect(ui.page).toBe('practice');
    key('Escape');
    expect(ui.page).toBe('help');
    key('Escape');
    tap(450, 1485);
    expect(ui.page).toBe('base');
  });

  it('previews all twelve events before explicitly starting one, excluding automatic deuce', () => {
    const { game, ui, tap, text, key, court } = harness();
    const ids = game.events.map((_, i) => i).filter((i) => i !== 4);
    expect(ids).toHaveLength(12);
    ids.forEach((id, k) => {
      tap(820, 80);
      expect(text).toContain('球场事件');
      expect(text).not.toContain('角色技能');
      tap(411, 566);
      expect(text).toContain('开始试玩');
      expect(text).not.toContain(game.events[4][0]);
      tap(171 + 279 * (k % 3), 361 + 217 * Math.floor(k / 3));
      expect(game.mode).toBe('home');
      expect(text.filter((name) => name === game.events[id][0])).toHaveLength(2);
      tap(450, 1470);
      expect(game.mode).toBe('play');
      expect(game.eventId).toBe(id);
      court();
      tap(825, 82);
      expect(text).toContain('退出比赛？');
      tap(640, 966);
      expect(game.mode).toBe('home');
      expect(ui.page).toBe('events');
      expect(text.filter((name) => name === game.events[id][0])).toHaveLength(2);
      if (k % 2) key('Escape');
      else tap(72, 81);
      expect(ui.page).toBe('settings');
      if (k % 2) tap(450, 1480);
      else key('Escape');
      expect(ui.page).toBe('base');
    });
    tap(820, 80);
    tap(411, 566);
    expect(ui.page).toBe('events');
    expect(text).toContain('开始试玩');
    expect(game.records).toEqual([0, 0, 0]);
  });

  it('receives every ordered fusion pair and returns to the same practice selection', () => {
    const { game, ui, tap, text, court } = harness();
    tap(800, 400);
    expect(text).toEqual(expect.arrayContaining(['单打与练习','单打比赛','五球教学','融合大招接球','慢速接球','原速接球']));
    for (let hero = 0; hero < 6; hero++) {
      tap(105 + 138 * hero, 850);
      for (let partner = 0; partner < 6; partner++) {
        if (partner === hero) continue;
        const index = partner < hero ? partner : partner - 1;
        const combo = game.pairs['' + hero + partner];
        tap(119 + 165.6 * index, 1070);
        expect(text).toContain(combo[1]);
        expect(text).toContain(combo[3]);
        const slow = (hero + partner) % 2 === 0;
        tap(slow ? 236 : 663, 1450);
        expect(game.fusionPractice).toBe(true);
        expect(game.slowPractice).toBe(slow);
        expect(game.opponent()).toBe(hero);
        expect(game.hero).toBe(0);
        expect(game.growth[1].perks).toEqual([partner]);
        court();
        expect(text).toContain((slow?'慢速':'原速')+' · '+combo[1]);
        expect(text).toContain('接回 0 球 · 漏接 0 球');
        tap(73, 82);
        expect(game.mode).toBe('home');
        expect(game.hero).toBe(0);
        expect(game.training).toBe(-1);
        expect(ui.page).toBe('practice');
        expect(text).toContain(combo[1]);
      }
    }
    tap(660, 211);
    expect(game.lesson).toBe(0);
    tap(670, 83);
    expect(game.mode).toBe('home');
    expect(game.guided).toBe(true);
    expect(ui.page).toBe('practice');
    expect(text).toContain(game.pairs['54'][1]);
  });

  it('continues straight into singles after skipping the initial five feeds from rules', () => {
    const { game, ui, tap } = harness();
    tap(800, 400);
    tap(230, 218);
    tap(350, 555);
    tap(192, 1010);
    tap(450, 1437);
    expect(game.lesson).toBe(0);
    expect(game.lessonPractice).toBe(false);
    tap(670, 83);
    expect(game.mode).toBe('play');
    expect(ui.page).toBe('base');
    expect([game.target, game.difficulty, game.lesson]).toEqual([7, 0, -1]);
  });

  it('keeps singles settings inside practice and preserves the selected opponent on back', () => {
    const { game, ui, tap, text } = harness();
    game.guided = true;
    tap(800, 400);
    tap(657, 846);
    tap(284, 1080);
    expect(text).toContain(game.pairs['41'][1]);
    tap(230, 218);
    expect(ui.page).toBe('rules');
    expect(text).toContain('单打赛制');
    expect(text).not.toContain('五球教学');
    tap(342, 350);
    tap(701, 1004);
    expect(text).toContain('闪电单打 · 高手');
    tap(72, 81);
    expect(ui.page).toBe('practice');
    expect(text).toContain(game.pairs['41'][1]);
    tap(230, 218);
    tap(421, 1475);
    expect(game.mode).toBe('play');
    expect(game.fusionPractice).toBe(false);
    expect(game.target).toBe(5);
    expect(game.difficulty).toBe(2);
    expect(game.training).toBe(-1);
    expect(game.lesson).toBe(-1);
  });

  it('animates selected artwork but holds it still with reduced motion', () => {
    const { game, tap, frame, images } = harness();
    tap(280, 1054);
    tap(165, 1475);
    const initial = images.slice();
    frame();
    expect(images).not.toEqual(initial);
    game.motionOK = false;
    frame();
    const still = images.slice();
    frame();
    expect(images).toEqual(still);
  });

  it('keeps movement free, previews mentors and tips, resumes without resetting and offers rematch', () => {
    const { game, tap, text, key, frame, actions, court } = harness();
    game.guided = true;
    tap(800, 400);
    tap(230, 218);
    tap(630, 1500);
    court();
    expect(tap(450, 780)).toBe(false);
    game.score = [3, 4];
    tap(450, 1514);
    expect(game.mode).toBe('pause');
    expect(text).toContain('导师席');
    tap(750, 474);
    expect(text).toContain(game.mentorEffects[5]);
    expect(game.growth[0].perks).toEqual([]);
    tap(184, 1470);
    expect(text).toContain('返回导师席');
    tap(137, 435);
    expect(text).toContain(game.mentorEffects[5]);
    key('Escape');
    expect(text).not.toContain('返回导师席');
    tap(610, 1485);
    expect(game.mode).toBe('play');
    expect(game.score).toEqual([3, 4]);
    tap(73, 82);
    expect(text).not.toContain('角色技能');
    tap(411, 566);
    expect(text).toContain('球场事件');
    expect(text).toContain('返回设置');
    expect(text).not.toContain('开始试玩');
    const eventId = game.eventId;
    tap(450, 361);
    expect(text.filter((name) => name === game.events[1][0])).toHaveLength(2);
    tap(450, 1470);
    expect(game.mode).toBe('pause');
    expect(game.eventId).toBe(eventId);
    expect(game.score).toEqual([3, 4]);
    tap(411, 566);
    key('Escape');
    expect(text).toContain('比赛暂停');
    tap(411, 714);
    tap(610, 1485);
    expect(game.mode).toBe('play');
    tap(73, 82);
    tap(176, 1465);
    expect(text).toContain('退出比赛？');
    key('Enter');
    expect(game.mode).toBe('pause');
    tap(215, 978);
    expect(text).toContain('比赛暂停');
    key('Escape');
    expect(game.mode).toBe('play');
    game.score = [10, 4];
    game.won(0);
    expect(game.phase).toBe('point');
    for (let i = 0; i < 100 && game.mode === 'play'; i++) game.frame(1 / 60, 0, 0);
    frame();
    // The two sides of the score are drawn separately to highlight the winner.
    const scoreIndex = text.indexOf('11');
    expect(scoreIndex).toBeGreaterThanOrEqual(0);
    expect(text.slice(scoreIndex, scoreIndex + 2)).toEqual(['11', '4']);
    expect(game.reward).toContain('综合');
    expect(game.reward).not.toContain('<');
    tap(570, 1485);
    expect(actions[actions.length - 1]?.[0]).toBe('rematch');
  });

  it.each([false, true])('places cancel on the left and leave on the right from pause=%s', (viaPause) => {
    const { game, tap, court, text, ui } = harness(130);
    game.guided = true;
    game.startSolo();
    court();
    const leave = () => {
      if (viaPause) {
        if (game.mode === 'play') tap(73, 82 - 130);
        tap(164, 1470 + 130);
      } else tap(816, 81 - 130);
      expect(text).toContain('退出比赛？');
      expect(text).toContain('取消');
    };
    leave();
    tap(216, 975);
    expect(game.mode).toBe(viaPause ? 'pause' : 'play');
    leave();
    tap(625, 975);
    expect(game.mode).toBe('home');
    expect(ui.page).toBe('base');
  });

  it('validates six digits with leading zeros, copies room links, and keeps online mentor previews live', () => {
    const { game, tap, text, key, actions, frame, court } = harness();
    tap(185, 1500);
    tap(451, 1280);
    tap(610, 1466);
    expect(text).toContain('请输入六位房间号');
    tap(190, 927);
    tap(704, 927);
    tap(704, 1280);
    for (const k of ['2', '3', '4', '5', '6', 'Enter']) key(k);
    expect(actions[actions.length - 1]).toEqual(['join', '012345']);
    tap(201, 1450);
    expect(actions[actions.length - 1]?.[0]).toBe('create');
    const url = 'https://save.sanplay.asia/fangetennis/?join=012345';
    game.lan = { status: 'waiting', code: '012345', url };
    frame();
    expect(text).toContain('复制邀请链接');
    tap(630, 1466);
    expect(actions[actions.length - 1]?.[0]).toBe('copy');
    expect(text).toContain(url);
    game.versus = true;
    game.net = true;
    game.play();
    court();
    tap(450, 1514);
    expect(game.mode).toBe('play');
    expect(text).toContain('联机对战仍在继续');
    key('Escape');
    expect(tap(450, 780)).toBe(false);
    tap(73, 82);
    expect(game.mode).toBe('play');
    expect(text).toContain('退出比赛？');
    tap(640, 966);
    expect(game.mode).toBe('home');
  });

  it('separates ranked matchmaking and cloud saves from private room invitations', () => {
    const { game, tap, text, actions, frame } = harness();
    game.reset('lan');
    game.lan = { status: 'menu' };
    frame();
    for (const [x, action] of [
      [154, 'leaderboard'],
      [744, 'cloud'],
      [450, 'match'],
    ] as const) {
      tap(x, 548);
      expect(actions[actions.length - 1][0]).toBe(action);
    }
    game.lan = { status: 'waiting', ranked: true };
    frame();
    expect(text).toContain('正在匹配');
    expect(text).not.toContain('复制邀请链接');
    expect(text).not.toContain('已加入房间');
    tap(450, 1470);
    expect(actions[actions.length - 1][0]).toBe('lan');
    expect(text).toContain('＋ 创建房间');
  });

  it('paginates all twenty league entries without changing the server board or losing the player rank', () => {
    const { game, tap, text, actions, frame } = harness();
    const rows = Array.from({ length: 20 }, (_, i) => ({
      rank: i + 1,
      uid: String(910001 + i),
      id: i % 6,
      score: 1130 - i,
      wins: 20 - i,
      losses: i,
    }));
    const board = { season: 8, endsAt: Date.now() + 290000, me: rows[17], rows };
    game.reset('lan');
    game.lan = { status: 'leaderboard', board };
    frame();
    expect(text).toContain('第 18 名');
    expect(text).toContain('#910001');
    expect(text).not.toContain('#910006');
    // The modal consumes empty taps but disabled controls must not fire.
    const initial = actions.length;
    tap(185, 1470);
    expect(actions).toHaveLength(initial);
    expect(text).toContain('1 / 4');
    for (let i = 2; i <= 4; i++) {
      tap(716, 1470);
      expect(text).toContain(i + ' / 4');
      expect(text).toContain('#' + (910000 + i * 5));
    }
    const last = actions.length;
    tap(716, 1470);
    expect(actions).toHaveLength(last);
    expect(text).toContain('4 / 4');
    tap(185, 1470);
    expect(text).toContain('3 / 4');
    tap(797, 80);
    expect(actions[actions.length - 1][0]).toBe('leaderboard');
    expect(board.rows).toHaveLength(20);
    game.lan.board = { ...board, rows: [], me: { ...board.me, rank: 0 } };
    frame();
    expect(text).toContain('未上榜');
    expect(text).toContain('本赛季还没有排名');
    tap(450, 1305);
    expect(actions[actions.length - 1][0]).toBe('match');
    tap(81, 80);
    expect(actions[actions.length - 1][0]).toBe('lan');
  });

  it('prefills a public room invitation, reports a closed room and allows retry', () => {
    const { game, tap, text, key, actions, frame } = harness();
    game.reset('lan');
    game.lan = { status: 'menu', prefill: '134598' };
    frame();
    expect(text).toContain('联机对战');
    key('Enter');
    expect(actions[actions.length - 1]).toEqual(['join', '134598']);
    game.lan = { status: 'error', message: '找不到房间' };
    frame();
    expect(text).toContain('联机提示');
    expect(text).toContain('找不到房间');
    tap(603, 968);
    expect(text).toContain('＋ 创建房间');
  });
});

it('uses system motion until a personal choice is saved, independently of other settings', () => {
  const data = new Map([['heat95', JSON.stringify({ follow: true, quality: '高清', sound: false })]]);
  const store = {
    readStore: (key: string) => data.get(key),
    writeStore: (key: string, value: string) => data.set(key, value),
  };
  const boot = (reduced: boolean) => {
    const game = new Match(store);
    game.applySystemMotion(reduced);
    return game;
  };
  const initial = boot(true);
  expect(initial).toMatchObject({ motionOK: false, sound: false, follow: true, qualityMode: '高清' });
  initial.changePref('sound');
  expect(JSON.parse(data.get('heat95'))).not.toHaveProperty('motion');
  const first = boot(false);
  expect(first.motionOK).toBe(true);
  first.changePref('motion');
  first.changePref('follow');
  const next = boot(false);
  expect(next).toMatchObject({ motionOK: false, sound: true, follow: false, qualityMode: '高清' });
  next.changePref('motion');
  expect(boot(true).motionOK).toBe(true);
});

it('changes effects during a pause without advancing play or changing the scoreboard', () => {
  const { game, tap, court, text } = harness();
  game.guided = true;
  tap(800, 400);
  tap(230, 218);
  tap(630, 1500);
  court();
  tap(73, 82);
  expect(text).toContain('比赛暂停');
  const remaining = game.delay;
  tap(693, 1320);
  expect(game.motionOK).toBe(false);
  tap(610, 1485);
  expect(game.mode).toBe('play');
  expect(game.delay).toBe(remaining);
  expect(game.score).toEqual([0, 0]);
  game.frame(1 / 60, 0, 0);
  expect(game.delay).toBeCloseTo(remaining - 1 / 60, 8);
});

it('shows both room seats the longest completed rally even when they miss intermediate frames', () => {
  const host = new Match();
  const room = host.roomEngine([1, 3], 0);
  host.stat.longest = 17;
  host.turns = 2;
  for (const seat of [0, 1]) {
    const viewer = new Match();
    viewer.net = true;
    viewer.receiveLan(room.state(seat), { started: false, done: false });
    expect(viewer.stat.longest).toBe(17);
  }
});

it('returns a legacy early elite replay to a legal next island',()=>{
 const {game,ui,frame,tap,key,text}=harness();
 game.islands=tourFrom({cleared:[10,0,0,0,0,0,10],legacy:[true]});
 game.beginActivity('island',69);frame();
 game.score=[game.target-1,1]; game.won(0);game.showResult(0);frame();frame(1800);
 expect(text).toContain('返回海图');
 tap(614,1498);frame(1600);
 expect(ui.page).toBe('islands');
 key('Enter');frame(600);key('Enter');
 expect(game.mode).toBe('play');expect(game.activitySlot).toBe(10);
});
it('opens the island collection when all rewards have been claimed',()=>{
 const {game,ui,frame,tap,text}=harness();
 game.islands=tourFrom({cleared:Array(10).fill(10),m1:{stars:Array(100).fill(7),claimed:Array(10).fill(63),firstPick:[true]}});
 frame();
 expect(text).toContain('查看收藏');
 tap(514,1268);frame(650);
 expect(ui.page).toBe('shop');
 expect(text).toContain('已收藏');
});
it('offers the master reward on earning the final skill star even after a loss',()=>{
 const {game,ui,frame,tap,text}=harness();
 game.islands=tourFrom({cleared:[10],m1:{stars:[3,...Array(9).fill(7)]}});
 game.beginActivity('island',0);frame();game.score=[1,2];game.stat.perfect=2;
 game.won(1);game.showResult(1);frame();frame(1800);
 expect(game.m1Result?.master).toBe(true);
 expect(text).toContain('满星奖励');
 tap(614,1498);frame(1700);expect(ui.page).toBe('islands');
 expect(text).not.toContain('进入道馆');
});
