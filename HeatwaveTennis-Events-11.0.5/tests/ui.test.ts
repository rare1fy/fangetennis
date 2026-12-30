import { readFileSync } from 'node:fs';
import { installCast, hasLook } from '../src/present/cast';
import { looks as roster } from '../tools/roster.mjs';
import { describe, expect, it } from 'vitest';
import { Match } from '../src/core/match';
import { chestBadge, nextChestSlot, tourFrom } from '../src/core/islandTour';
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
        case 'special':
        case 'encounter':
        case 'revenge':
          game.beginActivity(cmd, Number(value));
          break;
        case 'skipDrop':
          game.beginActivity('island', Number(value),false,true);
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
    game.score = [game.target-1, 1];
    game.won(0);
    game.showResult(0);
    frame();
    tap(440, 660);
    expect(text).toEqual(expect.arrayContaining(['木质宝箱已入库', '3/5', '浪花拖尾已解锁', '下一关', '详情']));
    expect(text).not.toContain('最长回合');
    const original = JSON.stringify(game.islands);
    tap(771, 1018);
    expect(text.join('')).toContain('赤焰熟练度 +27');
    expect(text).toEqual(expect.arrayContaining(['比赛详情', '2 : 1', '最长回合', '9 拍', '2 次', '导师解锁进度']));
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
  it('claims a draw ticket once and equips only a drawn sticker', () => {
    const { game, ui, tap, key, frame, text } = harness();
    game.islands = tourFrom({ cleared: [2], m1: { stars: [7, 3] } });
    frame();
    expect(text).toContain('可以领取');
    tap(445, 1310);
    expect(ui.page).toBe('islands');
    expect(text).toContain('星级奖励');
    tap(763, 440);
    expect(game.islands.m1.tickets).toBe(1);
    expect(game.islands.m1.claimed[0]).toBe(1);
    key('Escape');
    tap(763, 440);
    expect(text).toContain('星级奖励');
    expect(game.islands.m1.tickets).toBe(1);
    key('Escape');
    key('Escape');
    expect(ui.page).toBe('base');
    tap(612, 1190);
    expect(game.stickerSlots).toEqual([-1,-1,-1,-1,-1]);
    tap(111, 937);
    expect(text).toContain('去抽取');
    tap(220, 1505);
    frame(500);
    expect(text).toContain('用券抽取');
    tap(612, 1490);
    frame(500);
    expect(game.islands.m1.tickets).toBe(0);
    const [id] = game.islands.m1.stickers;
    expect(id).toBeGreaterThanOrEqual(0);
    tap(610, 1490);
    expect(ui.page).toBe('stickers');
    const cell = id >= 66 ? id - 66 : id % 24;
    tap(111 + cell % 6 * 135.6, 937 + Math.floor(cell / 6) * 130);
    tap(220, 1505);
    frame(500);
    expect(text).toContain('返回贴纸');
    tap(204, 1490);
    expect(ui.page).toBe('stickers');
    tap(650, 1505);
    expect(game.stickerSlots).toEqual([-1,id,-1,-1,-1]);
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
    game.islands.m1.introSeen = true;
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
    game.islands.cleared[0] = 3;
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
    tap(611, 1190 + edge);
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
    tap(810, 90 - edge);
    expect(ui.page).toBe('islands');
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
    game.islands.cleared.fill(10,0,4);
    tap(280, 1190);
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

  it('reports only unearned avatar goals and preserves the next step of an old career',()=>{
    const {game,tap,text,ui}=harness();
    game.circuit.xp[0]=48;
    game.circuit.xp[1]=43;
    tap(809,686);
    expect(ui.page).toBe('album');
    expect(text).toContain('熟练度 48/100');
    expect(text).not.toContain('精英勋章');
    tap(789,390);
    expect(text).toEqual(expect.arrayContaining(['精英勋章','还差 52 熟练度']));
    tap(450,1495);
    tap(257,1268);
    expect(text).toContain('熟练度 43/100');
    tap(451,1163);
    expect(text).toEqual(expect.arrayContaining(['球员头像','还差 57 熟练度']));
    tap(450,1495);
    tap(650,225);
    expect(text.join('')).toContain('雷影已入队 · 先通关此球场');
  });

  it('keeps a locked preview off court, then lets the same player join at stage three', () => {
    const { game,tap,key,text,ui }=harness();
    tap(280,1190);
    tap(275,1226);
    expect(ui.page).toBe('album');
    expect(text.join('')).toContain('第 3 关');
    expect(game.hero).toBe(0);
    key('Escape');
    game.islands.cleared[0]=3;
    tap(275,1226);
    expect(game.hero).toBe(1);
    expect(ui.page).toBe('pick');
    key('ArrowRight');
    expect(game.hero).toBe(1);
    expect(ui.page).toBe('album');
  });

  it('switches six players, opens every skill, and returns to the page that opened it', () => {
    const { game, tap, key, text, ui } = harness();
    expect(typeof document).toBe('undefined');
    game.islands.cleared.fill(10,0,4);
    tap(280, 1190);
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
    tap(612, 1190);
    expect(ui.page).toBe('stickers');
    tap(83, 80);
    expect(ui.page).toBe('base');
  });

  it('edits five sticker triggers, discards drafts, and saves only on confirmation', () => {
    const { game, ui, text, tap, key, actions, images } = harness();
    game.islands.m1.stickers = Array.from({ length: 48 }, (_, i) => i);
    game.stickerSlots = [3, 0, 38, 5, 40];
    const saved = game.stickerSlots.slice();
    tap(612, 1190);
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
    tap(612, 1190);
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
    tap(650, 1505);
    expect(ui.page).toBe('base');
    expect(actions).toEqual([['stickers', JSON.stringify([1, 47, 36, 6, 0])]]);
    tap(612, 1190);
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
    game.islands.m1.stickers = [1];
    tap(630, 1190 + edge);
    expect(ui.page).toBe('stickers');
    tap(250, 474 - edge * 0.55);
    tap(247, 937 + edge * 0.36);
    tap(645, 1492 + edge * 0.68);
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
    tap(280, 1190);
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
    expect(tap(450, 1514)).toBe(false);
    expect(tap(450, 1514, 150, 923)).toBe(false);
    expect(game.mode).toBe('play');
    tap(73, 82);
    tap(411, 714);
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

  it('validates six digits with leading zeros, copies room links, and leaves the online mentor meter transparent to steering', () => {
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
    expect(tap(450, 1514)).toBe(false);
    expect(game.mode).toBe('play');
    expect(text).not.toContain('导师席');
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
 tap(717,1310);frame(650);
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

it.each([0,135])('offers a skippable story before the first challenge at inset %i', edge => {
  const { game, ui, tap, key, text } = harness(edge);
  tap(631,1478+edge);
  expect(text).toContain('免费的午餐？');
  expect(game.islands.m1.introSeen).toBe(false);
  if (!edge) {
    tap(438,1490);
    expect(text).toContain('你把大拇指挪开。');
    key('Enter'); key(' ');
    expect(text.join('')).toContain('自动回击');
    tap(440,1488);
  } else tap(765,88-edge);
  expect(ui.page).toBe('stages');
  expect(tourFrom(game.islands).m1.introSeen).toBe(true);
  expect(game.islands.m1.stickers).toEqual([]);
  key('Escape'); key('Escape');
  tap(631,1478+edge);
  expect(text).toContain('进入道馆');
  expect(text).not.toContain('免费的午餐？');
});

it('closes the opened box before leaving the chest tray, including pending and last box', () => {
  const { game, ui, tap, key, text, frame } = harness();
  game.motionOK = false;
  game.islands.pending = { items: [1] };
  game.islands.boxes = [{ items: [0], seq: 1, readyAt: Date.now()+120000 }, {items:[3,4]}];
  tap(790,504);
  expect(ui.page).toBe('boxes');
  tap(442,1492); frame(3000);
  expect(game.islands.pending).toBeNull();
  tap(224,1490);
  expect(ui.page).toBe('boxes');
  expect(text).toContain('立即开启');
  tap(617,1490); frame(3000);
  expect(game.islands.boxes).toHaveLength(1);
  key('Escape');
  expect(ui.page).toBe('boxes');
  expect(text).not.toContain('立即开启');
  game.islands.boxes[0].readyAt=0;
  frame();
  tap(617,1490); frame(3000); key('Escape');
  expect(text).toContain('暂无宝箱');
  key('Escape');
  expect(ui.page).toBe('base');
});

it.each([0,135])('runs a sea encounter while the main tour is full at inset %i', edge => {
  const { game, ui, tap, frame, text, key } = harness(edge);
  game.islands = tourFrom({ cleared:[10,10,10,10,10], boxes: Array.from({length:4},()=>({items:[1]})),
    voyage:{day:Math.floor((Date.now()+28800000)/86400000),count:1,open:true,paid:0,remaining:3} });
  tap(640,1478+edge);
  expect(text).toContain('奇遇');
  tap(380,1490+edge);
  expect(text).toContain('海上挑战');
  tap(723,229-edge);
  expect(text.join('')).toContain('的战书');
  tap(172,225-edge);
  expect(text.join('')).toContain('今日首胜');
  tap(430,228-edge);
  tap(550,1480+edge*.82);
  expect(game.activity).toBe('encounter');
  expect(game.mode).toBe('play');
  game.score = [game.target-1,0];
  game.won(0); game.showResult(0);frame(); frame(3000);
  expect(game.islands.m1.balls).toBe(8);
  expect(text).toContain('返回海图');
  key('Escape');
  expect(ui.page).toBe('islands');
  expect(text).toContain('进入道馆');
  tap(380,1490+edge);
  expect(text).toContain('海上挑战');
  key('Escape');
  expect(text).toContain('进入道馆');
  expect(game.islands.boxes).toHaveLength(4);
});

it.each([0,135])('keeps a full tray intact through a two-tap advance, still requiring opt-out at %i',edge=>{
 const {game,ui,frame,tap,text}=harness(edge);
 game.islands=tourFrom({cleared:[3],boxes:[{items:[1]},{items:[2]},{items:[0]}]});
 game.beginActivity('island',3); frame();
 game.score=[game.target-1,1]; game.won(0);game.showResult(0);frame();frame(1800);
 expect(text).toContain('下一关');
 const tray=JSON.stringify(game.islands.boxes);
 tap(609,1491+edge*.76);frame();
 expect(ui.page).toBe('stages');
 expect(text).toContain('不掉箱继续');
 expect(text.join('')).toContain('白银宝箱');
 tap(608,1114);
 expect(game.mode).toBe('home');
 frame(300);tap(608,1114);
 expect([game.mode,game.activitySlot,game.islandSkipDrop]).toEqual(['play',4,true]);
 expect(JSON.stringify(game.islands.boxes)).toBe(tray);
});

it.each([0,135])('distinguishes a missed return mission from stars and leads back to the main tour at %i',edge=>{
 const {game,ui,frame,tap,text}=harness(edge);
 game.islands=tourFrom({cleared:[10,2]});
 game.hero=2;
 game.beginActivity('island',6); frame();
 const win=(perfect:number)=>{
   game.stat.perfect=perfect;
   game.score=[game.target-1,1];game.won(0);game.showResult(0);frame();frame(1890);
 };
 win(0);
 expect(text.join('')).toContain('本场还差 1 次精准回击');
 expect(text).toContain('再试回访');
 tap(615,1491+edge*.76);
 expect([game.mode,game.activitySlot,game.islands.m1.stamps]).toEqual(['play',6,0]);
 win(2);
 expect(text).toContain('回到主线');
 expect(game.islands.m1.stamps).toBe(2);
 tap(616,1491+edge*.76);frame(800);
 expect(ui.page).toBe('stages');
 expect(text.join('')).toContain('第3关');
 tap(529,1470+edge*.78);
 expect([game.mode,game.activitySlot]).toEqual(['play',12]);
});

it.each([0,135])('takes the full-tray shortcut to the chest screen and preserves the intended stage at %i',edge=>{
 const {game,ui,frame,tap,text,key}=harness(edge);
 game.islands=tourFrom({cleared:[3],boxes:[{items:[0]},{items:[1]},{items:[2]}]});
 game.beginActivity('island',3);frame();
 game.score=[game.target-1,0];game.won(0);game.showResult(0);frame();frame(1700);
 const before=JSON.stringify(game.islands.boxes);
 tap(634,1490+edge*.76);frame(600);
 expect(text).toContain('3 箱可开 · 去开箱');
 tap(461,844);frame(630);
 expect(ui.page).toBe('boxes');
 key('Escape');frame(770);
 expect(ui.page).toBe('stages');
 expect(text.join('')).toContain('第5关');
 expect(text).not.toContain('不掉箱继续');
 expect(JSON.stringify(game.islands.boxes)).toBe(before);
});

it('previews an unearned stamp even when all three ordinary stars are already lit',()=>{
 const {game,frame,text}=harness();
 game.islands=tourFrom({cleared:[10,10,10,10],m1:{stars:Array(40).fill(7)}});
 game.hero=5;
 game.beginActivity('island',38);game.delay=3.4;frame();
 expect(text).toContain('星夜逆风 · 星璃回访');
 expect(text.join('')).toContain('接风球 1 次');
 expect(text).not.toContain('已达成三星');
 game.islands.m1.stamps=16;frame();
 expect(text).toContain('已达成三星');
 expect(text.join('')).toContain('挡住第一拍');
});

it.each([0,135])('keeps the selected gym when returning from collectible prizes at inset %i',edge=>{
 const {game,ui,frame,tap,key,text}=harness(edge);
 const stars=Array(100).fill(7);stars[82]=5;stars[87]=5;
 const claimed=Array(10).fill(63);claimed[8]=27;
 game.islands=tourFrom({cleared:Array(10).fill(10),m1:{stars,claimed,firstPick:[true]}});
 frame(900);
 expect(text).toContain('再集 2 星 · 黄金椰子');
 tap(445,340-edge*.55);frame(600);
 expect(ui.page).toBe('islands');
 expect(text).toContain('精英');
 tap(235,1020);frame(500);
 expect(text).toContain('返回奖杯');
 expect(text).toContain('去第3关补星');
 tap(754,775-edge*.14);frame(1000);
 expect(game.islands.m1.balls).toBe(30);
 tap(450,1465+edge*.77);frame(600);
 tap(210,1475+edge);frame(600);
 expect(text).toContain('精英');
 key('Escape');frame(800);
 key('Escape');frame(800);
 expect(ui.page).toBe('base');
 tap(619,1480+edge);frame(750);
 expect(text).toContain('第3关补星');
 tap(646,1480+edge);frame(600);
 tap(450,1476+edge);
 expect([game.mode,game.activitySlot]).toEqual(['play',82]);
});

it.each([false,true])('rechecks the unearned technique before a postgame replay, perfect = %s',perfect=>{
 const {game,ui,frame,tap,text}=harness();
 const stars=Array(100).fill(7);
 for(const i of [0,82,87])stars[i]=5;
 game.islands=tourFrom({cleared:Array(10).fill(10),m1:{stars}});
 game.beginActivity('island',82);frame();
 game.score=[game.target-1,1];game.stat.perfect=perfect?2:1;
 game.won(0);game.showResult(0);frame();frame(1850);
 expect(text).toContain(perfect?'去第8关补星':'再试补星');
 if(!perfect)expect(text).toContain('精准回击 1 / 2 次');
 tap(619,1494);frame(740);
 expect(ui.page).toBe('stages');
 expect(text).toContain('补星挑战');
 tap(450,1475);
 expect([game.mode,game.activitySlot]).toEqual(['play',perfect?87:82]);
});
it('links a rematch at 300 stars back to the grand cup and never grants it twice',()=>{
 const {game,ui,frame,tap,text}=harness();
 game.islands=tourFrom({cleared:Array(10).fill(10),m1:{stars:Array(100).fill(7),claimed:Array(10).fill(63),firstPick:[true]}});
 game.beginActivity('island',99);frame();
 game.score=[game.target-1,2];game.won(0);game.showResult(0);frame();frame(1820);
 expect(text).toContain('查看金杯');
 const balls=game.islands.m1.balls;
 tap(619,1494);frame(770);
 expect(ui.page).toBe('islands');
 expect(text).toContain('巡回赛金杯 · 300 星');
 expect(game.islands.m1.balls).toBe(balls);
});

it.each([0, 135])('keeps onward progress separate from banked prizes at inset %i', edge => {
  const { game, ui, tap, key, text, frame } = harness(edge);
  game.islands = tourFrom({ cleared: [10, 3], m1: { stars: Array(13).fill(7), firstPick: [true] } });
  frame();
  expect(text).toEqual(expect.arrayContaining(['雷霆岛', '3/10', '9/30', '熔岩岛可领']));
  tap(454, 1305 + edge);
  expect(text).toEqual(expect.arrayContaining(['雷霆岛', '星级奖励', '返回大厅']));
  key('Escape');
  expect(ui.page).toBe('base');
  tap(721, 1305 + edge);
  expect(text).toEqual(expect.arrayContaining(['熔岩岛', '星级奖励', '返回大厅']));
  tap(744, 439 - edge * 0.7);
  key('Escape');
  tap(462, 1470 + edge);
  expect(ui.page).toBe('base');
  expect(game.islands.m1.tickets).toBe(1);
  expect(game.islands.m1.claimed.slice(0, 2)).toEqual([1,0]);
  expect(game.islands.m1.stickers).toEqual([]);
  expect(text).toEqual(expect.arrayContaining(['雷霆岛', '熔岩岛可领']));
});
it.each([0, 135])('opens the current gym and chest tray independently at inset %i', edge => {
  const { game, ui, tap, key, frame, text } = harness(edge);
  game.islands = tourFrom({ cleared: [10, 1], m1: { stars: Array(11).fill(7), firstPick: [true], claimed: [63] } });
  game.islands.boxes = [1,2,3,4].map(seq=>({seq,items:[0],readyAt:Date.now()+120000}));
  frame();
  expect(text).toContain('宝箱栏已满');
  tap(469, 1305 + edge);
  expect(text).toContain('雷霆岛');
  key('Escape');
  tap(710, 1300 + edge);
  expect(ui.page).toBe('boxes');
  expect(game.islands.boxes).toHaveLength(4);
});
it('counts only chests ready now in both lobby and map alerts', () => {
  const save=tourFrom({});
  save.boxes=[10,20,30,40].map(readyAt=>({readyAt,items:[0]}));
  expect(chestBadge(save,9)).toEqual({count:4,ready:false});
  expect(chestBadge(save,10)).toEqual({count:1,ready:true});
  expect(chestBadge(save,30)).toEqual({count:3,ready:true});
  save.pending={items:[0]};
  expect(chestBadge(save,30)).toEqual({count:1,ready:true});
});

it('preselects the countdown shown in the lobby without reordering the tray', () => {
  const save = tourFrom({});
  expect(nextChestSlot(save, 0)).toBe(0);
  save.boxes = [200,40,20,100].map(readyAt=>({readyAt,items:[0]}));
  expect(nextChestSlot(save, 0)).toBe(2);
  expect(nextChestSlot(save, 20)).toBe(2);
  expect(nextChestSlot(save, 40)).toBe(1);
  expect(nextChestSlot(save, 200)).toBe(0);
  expect(save.boxes.map(b=>b.readyAt)).toEqual([200,40,20,100]);
  save.pending={items:[0]};
  expect(nextChestSlot(save, 300)).toBe(-1);
});

it.each([0,135])('previews the actual next challenge through a full tray and credits its fallback at inset %i', edge => {
  for (const opportunities of [0, 2]) {
    const { game, frame, tap, text, key } = harness(edge);
    game.islands = tourFrom({ cleared: [10,2], boxes:[0,1,2,3].map(id=>({items:[id]})) });
    key('Enter'); key('Enter'); key('Enter'); frame(600);
    expect(text).toEqual(expect.arrayContaining(['第3关 · 弹起就冲','摘星 · 穿过黄带 ×1','不掉箱继续']));
    const tray = JSON.stringify(game.islands.boxes);
    tap(606,1115);
    expect(game.activitySlot).toBe(12);
    game.court!.opportunities = opportunities;
    game.court!.successes = 0;
    game.stat.perfect = 5;
    game.score = [game.target - 1,0];
    game.won(0);game.showResult(0);frame();frame(1840);
    expect(text.includes('补星 · 穿过黄带 0/1')).toBe(opportunities > 0);
    expect(game.islands.m1.stars[12]).toBe(opportunities > 0 ? 3 : 7);
    expect(JSON.stringify(game.islands.boxes)).toBe(tray);
    tap(635,1490+edge*.76);frame(540);
    expect(text).toContain('第4关 · 全场起立');
    expect(text).toContain('第四拍起普通球提速');
  }
});
it.each([0,135])('shows an upcoming teammate only if the boss can actually unlock them at inset %i', edge => {
  const { game, frame, key, text } = harness(edge);
  game.islands = tourFrom({ cleared: [10,9], boxes:[0,1,2,3].map(id=>({items:[id]})) });
  key('Enter'); key('Enter'); key('Enter'); frame(600);
  expect(text).toContain('赢球后风铃入队 · 3 分制');
  expect(text.join('')).toContain('史诗保底顺延');
  game.circuit.xp[3] = 5;
  frame();
  expect(text.join('')).not.toContain('风铃入队');
  expect(text.join('')).toContain('对手 雷影');
  expect(game.islands.boxes).toHaveLength(4);
});

it.each([0,135])('previews the exact missing court from prizes without spending or skipping at inset %i',edge=>{
 const {game,ui,frame,tap,text}=harness(edge);
 const stars=Array(20).fill(7);stars[12]=3;
 game.islands=tourFrom({cleared:[10,10],deferredGold:2,m1:{stars,firstPick:[true],introSeen:true}});
 frame(900);
 tap(620,1480+edge);frame(700);
 tap(120,205-edge);frame(700);
 tap(620,515);frame(600);
 expect(text).toContain('返回奖杯');
 expect(text).toContain('去第3关补星');
 tap(656,1470+edge);frame(600);
 expect(ui.page).toBe('stages');
 expect(game.mode).toBe('home');
 expect(text).toContain('补星挑战');
 expect(text.join('')).toContain('穿过黄带');
 expect(game.islands.m1.claimed[1]).toBe(0);
 expect(game.islands.deferredGold).toBe(2);
 tap(451,1482+edge);
 expect([game.mode,game.activitySlot]).toEqual(['play',12]);
});

it.each([false,true])('equips the master appearance only if selected, equip = %s',equip=>{
 const {game,frame,tap,text}=harness();
 game.islands=tourFrom({cleared:[10],m1:{stars:[3,...Array(9).fill(7)]}});
 game.beginActivity('island',0);frame();game.score=[1,2];game.stat.perfect=2;
 game.won(1);game.showResult(1);frame();frame(1800);
 game.islands.offers.loan = {hero:game.hero,id:87,left:2};
 tap(614,1498);frame(1700);
 expect(text).toContain('开箱加成翻倍 · 换外观保留试用属性');
 expect(text).toContain('仅领取');
 expect(text).toContain('领取并使用');
 tap(equip?634:182,1491);frame(600);
 expect(game.islands.m1.owned).toContain('skin-0');
 expect(game.islands.offers.loan).toEqual({hero:game.hero,id:87,left:2});
 expect(game.islands.m1.wear.racket).toBe(equip?'skin-0':undefined);
 expect(game.islands.m1.claimed[0]).toBe(32);
 expect(text.join('')).not.toContain('关补星');
});

it('rolls ownership, wear and the prize flag back together when saving an equip fails',()=>{
 const {game}=harness();
 game.islands=tourFrom({cleared:[10,10],m1:{stars:Array(20).fill(7)}});
 const old=game.islands.m1;
 game.saveIsland=()=>false;
 expect(game.claimPrize(1,30,undefined,true)).toBe(false);
 expect(game.islands.m1).toBe(old);
 expect(old.owned).not.toContain('skin-4');
 expect(old.wear.boat).toBeUndefined();
 expect(old.claimed[1]).toBe(0);
});

it.each([0,135])('offers the next stamp after a visit and previews its rules before selecting a new player at inset %i',edge=>{
 const {game,ui,frame,tap,text}=harness(edge);
 game.islands=tourFrom({cleared:[10,10],m1:{introSeen:true,stamps:4}});
 game.hero=3;
 frame(900);
 tap(813,688-edge*.52);frame(600);
 tap(450,502-edge*.39);frame(600);
 expect(text).toContain('再战本关');
 expect(text).toContain('下一枚 · 雷影');
 tap(640,1492+edge*.78);
 tap(640,1492+edge*.78);
 expect(game.hero).toBe(3);
 expect(ui.page).toBe('album');
 expect(text).toContain('拿下比赛');
 frame(380);
 tap(640,1492+edge*.78);frame(600);
 expect(game.hero).toBe(1);
 expect(ui.page).toBe('stages');
 expect(game.mode).toBe('home');
 expect(game.islands.m1.stamps).toBe(4);
});

it('shows recruitment for the next locked stamp and ends the chain at five',()=>{
 const {game,ui,frame,tap,text}=harness();
 game.islands=tourFrom({cleared:[10,10],m1:{introSeen:true,stamps:7}});
 game.hero=3;frame(900);
 tap(813,688);frame(600);
 tap(650,225);frame(600);
 tap(450,502);frame(600);
 expect(text).toContain('下一枚 · 夜瞳');
 tap(640,1492);frame(600);
 expect(text).toContain('查看入队条件');
 expect(game.hero).toBe(3);
 expect(ui.page).toBe('album');
 game.islands=tourFrom({cleared:[10,10,10,10],m1:{introSeen:true,stamps:31}});
 frame(600);
 expect(text).toContain('印章已集齐 · 可自由重赛');
 expect(text.join('')).not.toContain('下一枚');
 expect(text).toContain('回到主线');
 tap(181,1492);frame(600);
 expect(ui.page).toBe('stages');
 expect(game.hero).toBe(4);
});

for (const full of [false,true]) it.each([false,true])(
 'previews missing stars within a conquered gym before tour completion, full='+full+', success=%s',hit=>{
   const {game,frame,tap,text,ui}=harness();
   const stars=Array(30).fill(7);stars[24]=stars[28]=3;
   game.islands=tourFrom({cleared:[10,10,10],deferredGold:4,m1:{stars,firstPick:[true]},boxes:full?[1,2,3,4].map(seq=>({seq,items:[seq]})):[]});
   game.beginActivity('island',24,false,full);frame();
   game.court.opportunities=4;game.court.successes=hit?1:0;
   game.score=[game.target-1,0];game.won(0);game.showResult(0);frame();frame(1900);
   expect(text).toContain(hit?'去第9关补星':'再试补星');
   if(!hit)expect(text.filter(v=>v.includes('避冰回击 0/1'))).toHaveLength(1);
   tap(635,1490);frame(760);
   expect(ui.page).toBe('stages');
   expect(game.mode).toBe('home');
   expect(text).toContain('补星挑战');
   expect(game.islands.deferredGold).toBe(4);
   tap(451,1480);frame(660);
   if(full){
     expect(text).toContain('宝箱已满');
     tap(610,1110);
   }
   expect([game.mode,game.activitySlot]).toEqual(['play',hit?28:24]);
 });

it.each([0,135])('explains the unlock and reunion courts separately and resumes the real story at inset %i',edge=>{
 const {game,ui,frame,tap,text}=harness(edge);
 game.islands=tourFrom({cleared:[10,10,10,4],m1:{introSeen:true,stamps:15}});
 game.hero=4;frame(900);
 tap(814,688-edge*.52);frame(600);
 tap(650,225-edge);frame(600);
 expect(text).toContain('入队后回访 · 风铃岛第 9 关');
 expect(text).toContain('先赢风铃岛第 10 关，让星璃入队');
 expect(text).toContain('印章 4/5 · 再集 1 枚得海王球拍');
 tap(646,1493+edge*.78);frame(550);
 expect(ui.page).toBe('stages');
 expect(game.hero).toBe(4);
 tap(450,1480+edge);
 expect([game.mode,game.activitySlot]).toEqual(['play',34]);
});

it('offers a return to story after the fifth stamp and free replay after the tour ends',()=>{
 const {game,ui,frame,tap,text}=harness();
 game.islands=tourFrom({cleared:[10,10,10,10],m1:{introSeen:true,stamps:31}});
 game.hero=5;frame(900);
 tap(814,688);frame(600);tap(650,225);frame(600);tap(760,500);frame(500);
 expect(text).toContain('回到主线');
 expect(text).toContain('再战本关');
 game.islands=tourFrom({cleared:Array(10).fill(10),m1:{introSeen:true,stamps:31}});
 frame(500);
 expect(text).not.toContain('回到主线');
 tap(640,1490);frame(600);
 expect(ui.page).toBe('stages');
 tap(450,1480);
 expect(game.activitySlot).toBe(38);
});
