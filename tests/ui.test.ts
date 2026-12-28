import { readFileSync } from 'node:fs';
import { installCast, hasLook } from '../src/present/cast';
import { looks as roster } from '../tools/roster.mjs';
import { describe, expect, it } from 'vitest';
import { Match } from '../src/core/match';
import { isShot } from '../src/core/data';
import { choices, loadLooks, lookTile, selectedLook, setLook } from '../src/present/looks';
import { createUI } from '../src/ui';

/** A deliberately small mini-game canvas. Unsupported calls fail instead of falling back to a browser. */
function harness() {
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
    closePath: noop,
    fill: noop,
    stroke: noop,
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
        case 'look':
          setLook({ readStore: () => null, writeStore: () => {} }, game.hero, Number(value));
          break;
        case 'hero':
          game.hero = Number(value);
          break;
        case 'play':
          game.play();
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
        case 'practice':
          game.training = Number(value);
          game.play();
          break;
        case 'pref':
          if (value === 'sound' || value === 'quality' || value === 'follow' || value === 'motion')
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
  function frame() {
    text.length = 0;
    images.length = 0;
    ui.draw(ctx, game, (now += 16));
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
  it('maps each saved replica only to the matching available Q look and preserves pending preferences', () => {
    const packed = readFileSync('src/assets/cast.txt', 'utf8');
    const fixtures = JSON.parse(packed).slice(0, 6);
    // Only metadata is needed for the switcher. No model gets rendered here.
    for (const look of [6, 12, 14, 17]) fixtures[look] = { uv: [0, 0, 16, 16], data: 'fixture' };
    let value = '[6,7,8,3,10,11]';
    const storage = {
      readStore: () => value,
      writeStore: (_key: string, s: string) => {
        value = s;
      },
    };
    try {
      loadLooks(storage);
      installCast(JSON.stringify(fixtures));
      expect(hasLook(6)).toBe(false);
      expect([0, 1, 2, 3, 4, 5].map(selectedLook)).toEqual([12, 1, 14, 3, 4, 17]);
      expect(choices(1)).toEqual([1]);
      expect(setLook(storage, 1, 13)).toBe(false);
      expect(setLook(storage, 0, 6)).toBe(false);
      expect(setLook(storage, 0, 0)).toBe(true);
      expect(value).toBe('[0,13,14,3,16,17]');
      for (let id = 0; id < 6; id++) fixtures[id + 12] = { uv: [0, 0, 16, 16], data: 'fixture' };
      installCast(fixtures);
      loadLooks(storage);
      expect([0, 1, 2, 3, 4, 5].map(selectedLook)).toEqual([0, 13, 14, 3, 16, 17]);
      const players = { width: 2304, height: 1920 } as HTMLImageElement,
        looks = { width: 2304, height: 1920 } as HTMLImageElement;
      for (let id = 0; id < 6; id++) {
        expect(choices(id)).toEqual([id, 12 + id]);
        setLook(storage, id, 12 + id);
        expect(lookTile(id, { players, looks })).toEqual({
          image: looks,
          x: (id % 3) * 768,
          y: Math.floor(id / 3) * 768,
          size: 768,
        });
        expect(lookTile(id, { players, looks }, true)).toEqual({
          image: looks,
          x: id * 384,
          y: 1536,
          size: 384,
        });
        expect(lookTile(id, { players }, true).image).toBe(players);
      }
    } finally {
      installCast(packed);
      loadLooks({ readStore: () => null, writeStore: () => {} });
    }
  });

  it('offers only the installed looks with touch and keyboard input for each player', () => {
    installCast(readFileSync('src/assets/cast.txt', 'utf8'));
    const { tap, text, key, actions, game } = harness();
    tap(280, 1350);
    for (let id = 0; id < 6; id++) {
      expect(game.hero).toBe(id);
      if (roster.has(id + 12)) {
        expect(text).toEqual(expect.arrayContaining(['动物', 'Q版人形']));
        tap(660, 220);
        expect(actions[actions.length - 1]).toEqual(['look', id + 12]);
        tap(239, 220);
        expect(actions[actions.length - 1]).toEqual(['look', id]);
        key('e');
        expect(actions[actions.length - 1]).toEqual(['look', id + 12]);
      } else {
        expect(text).not.toContain('动物');
        expect(text).not.toContain('Q版人形');
        const count = actions.length;
        tap(660, 220);
        key('q');
        key('E');
        expect(actions).toHaveLength(count);
      }
      key('ArrowRight');
    }
  });

  it('switches six players, opens every skill, and returns to the page that opened it', () => {
    const { game, tap, key, text, ui } = harness();
    expect(typeof document).toBe('undefined');
    tap(280, 1350);
    expect(ui.page).toBe('pick');
    tap(828, 1007);
    expect(game.hero).toBe(1);
    for (const i of [1, 2, 3, 4, 5, 0]) {
      tap(86 + 145 * i, 1226);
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
    tap(612, 1350);
    expect(ui.page).toBe('skills');
    tap(83, 80);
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
    key('Escape');
    expect(ui.page).toBe('stats');
    tap(616, 1470);
    expect(game.mode).toBe('play');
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
    key('Escape');
    expect(ui.page).toBe('help');
    key('Escape');
    tap(450, 1485);
    expect(ui.page).toBe('base');
  });

  it('previews all twelve events before explicitly starting one, excluding automatic deuce', () => {
    const { game, tap, text, court } = harness();
    const ids = game.events.map((_, i) => i).filter((i) => i !== 4);
    expect(ids).toHaveLength(12);
    ids.forEach((id, k) => {
      tap(73, 535);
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
    });
    expect(game.records).toEqual([0, 0, 0]);
  });

  it('offers all trainable shots and returns to the selected drill after leaving the court', () => {
    const { game, ui, tap, text, court } = harness();
    const shots = game.upgrades.map((_, i) => i).filter(isShot);
    expect(shots).toHaveLength(23);
    tap(800, 400);
    shots.forEach((id, j) => {
      tap(138 + 208 * (j % 4) + (j >= 20 ? 104 : 0), 265 + 156 * Math.floor(j / 4));
      expect(text).toContain(game.upgrades[id][1]);
      expect(text.join('')).not.toContain('蓝圈');
      tap(450, 1450);
      expect(game.training).toBe(id);
      court();
      expect(text).toContain('救回');
      tap(73, 82);
      expect(game.mode).toBe('home');
      expect(game.training).toBe(-1);
      expect(ui.page).toBe('practice');
      expect(text).toContain(game.upgrades[id][1]);
    });
  });

  it('teaches one continuous thumb drag and keeps the old shot pad clear for movement', () => {
    const { game, frame, text, ui } = harness();
    game.startSolo();
    for (let lesson = 0; lesson < 5; lesson++) {
      game.lesson = lesson;
      game.ready();
      frame();
      expect(text).toContain('热身 ' + (lesson + 1) + '/5');
      expect(text.join('')).not.toMatch(/松手|选线|方向盘|短划/);
      expect(text).not.toContain('压');
      expect(text).not.toContain('挑');
      if (lesson === 3) expect(text.join('')).toContain('摇杆回中');
    }
    game.finishLesson();
    game.delay = 1;
    frame();
    expect(text).not.toContain('压');
    expect(text).not.toContain('挑');
    expect(ui.pointer('down', 757, 1440, 1)).toBe(false);
    game.phase = 'point';
    game.coachHint = '提前往左，瞄准金环';
    frame();
    expect(text).toContain(game.coachHint);
    game.phase = 'live';
    game.ball.to = 1;
    game.ball.realAge = 0.2;
    game.ball.tactic = '左线';
    frame();
    expect(text).toContain('左线');
  });

  it.each([
    { offset: 0, passed: true },
    { offset: 1.375, passed: true },
    { offset: 5, passed: false },
  ])('accepts any automatic fifth return, repeating only a miss (offset $offset)', ({ offset, passed }) => {
    const { game, frame, text } = harness();
    game.hero = 0;
    game.startSolo();
    game.lesson = 4;
    game.ready();
    for (let i = 0; i < 90 && game.phase === 'ready'; i++) game.frame(1 / 60, 0, 0);
    game.x = game.ball.tx + offset;
    game.z = game.ball.tz;
    frame();
    expect(text.join('')).toContain('自动回击');
    for (let i = 0; i < 240 && game.phase === 'live'; i++) game.frame(1 / 60, 0, 0);
    frame();
    expect(text).toContain(passed ? '成功！' : '再试一次');
    expect(game.score).toEqual([0, 0]);
    for (let i = 0; i < 100 && game.phase === 'point'; i++) game.frame(1 / 60, 0, 0);
    expect(game.lesson).toBe(passed ? -1 : 4);
    if (!passed) {
      frame();
      expect(text).toContain('热身 5/5');
      expect(game.lessonMisses).toBe(1);
    }
  });

  it('animates selected artwork but holds it still with reduced motion', () => {
    const { game, tap, frame, images } = harness();
    tap(612, 1350);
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
    tap(411, 566);
    expect(text).toContain('天赋');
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
    tap(615, 978);
    expect(text).toContain('比赛暂停');
    key('Escape');
    expect(game.mode).toBe('play');
    game.score = [10, 4];
    game.won(0);
    expect(game.phase).toBe('point');
    for (let i = 0; i < 100 && game.mode === 'play'; i++) game.frame(1 / 60, 0, 0);
    frame();
    expect(text).toContain('11 : 4');
    expect(game.reward).toContain('综合');
    expect(game.reward).not.toContain('<');
    tap(570, 1485);
    expect(actions[actions.length - 1]?.[0]).toBe('rematch');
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
    for (const [x, action] of [[154, 'leaderboard'], [744, 'cloud'], [450, 'match']] as const) {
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
      rank: i + 1, uid: String(910001 + i), id: i % 6, score: 1130 - i, wins: 20 - i, losses: i,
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
