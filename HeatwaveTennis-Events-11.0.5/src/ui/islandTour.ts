import { waitingPrize } from '../core/passport';
import { islandNames, islandColors, gymTitle, gymIsland, unlocked } from '../core/islandTour';
import { islandPoint, stagePoint, scrollFor, scrollMax, type IslandView } from '../islands/layout';
import { revisitSlot } from '../core/m3Career';
import { starCount, unlockedPrize } from '../core/m1';
import { SeaChallenges } from './m2Voyage';
import { introLength, islandIntro } from './islandIntro';
import { type PrizeOrigin, M1Isles, rewardRail, stageCard } from './m1Isles';
import { icon, ui } from './m1Style';
import type { Command, Page, ScreenState } from './types';
import { Paint, white, yellow } from './paint';

const edge = '#06183b';
function check(p: Paint, x: number, y: number, size: number) {
  const g = p.g;
  g.save();
  g.translate(x, y);
  g.scale(size / 100, size / 100);
  p.shape(
    [
      [-50, 0],
      [-35, -15],
      [-13, 6],
      [34, -42],
      [50, -26],
      [-13, 39],
    ],
    '#fff',
    '#032b24',
    7,
  );
  g.restore();
}
function portrait(p: Paint, i: number, x: number, y: number, size: number, active: boolean) {
  const c = islandColors[i];
  p.circle(x, y + 4, size / 2 + 10, '#08183e');
  p.circle(x, y, size / 2 + 6, active ? '#ffdd18' : c, '#08183e', 5);
  p.face(i, x, y, size - 8, p.grad(0, y - size / 2, 0, y + size / 2, '#132453', c));
}
function pointer(p: Paint, x: number, y: number) {
  const bounce = p.motion ? Math.sin(p.now / 180) * 5 : 0;
  p.shape(
    [
      [x - 32, y + bounce],
      [x + 32, y + bounce],
      [x, y + 37 + bounce],
    ],
    yellow,
    '#08182c',
    8,
  );
}
// Keep the selected stage in the open sea above the mission sheet, including both end stops.
const focus = (stage: boolean, index: number) =>
  stage ? 620 - stagePoint(index, 0).y : scrollFor(false, index);
const bound = (stage: boolean, y: number) => Math.max(stage ? -600 : 0, Math.min(scrollMax(stage), y));
export class Voyage {
  readonly sea = new SeaChallenges();
  // Returning from a newly unlocked challenge preview resumes the ceremony.
  private sheets = new M1Isles(
    source => this.sea.showArena(source),
    (kind, source) => this.sea.show(kind, source),
  );
  private beat = -1;
  private spokenAt = -1;
  get introducing() { return this.beat >= 0; }
  welcome(s: ScreenState) {
    if (!s.islands.m1.introSeen && !s.islands.cleared[0] && !s.islands.losses[0]) {
      this.beat = 0;
      this.spokenAt = -1;
    }
  }
  nextLine(s: ScreenState, open: (page: Page) => void, skip = false) {
    if (!this.introducing) return;
    this.spokenAt = -1;
    if (!skip && ++this.beat < introLength) return;
    this.beat = -1;
    s.islands.m1.introSeen = true;
    s.saveIsland();
    open('stages');
  }
  get overlay() {
    return this.introducing || !!this.sea.active || !!this.sheets.mode;
  }
  backOverlay() {
    if (this.sea.active) { this.sea.back(); return true; }
    if (this.introducing) {
      this.beat = -1;
      return true;
    }
    return this.sheets.back();
  }
  celebrate(gym: number, master: boolean) {
    this.stop();
    this.gym = gym;
    this.node = 9;
    this.offsets = [focus(false, gymIsland(gym)), focus(true, this.node)];
    this.advanced = false;
    this.sheets.celebrate(gym, master);
  }
  rewards(gym: number, origin?: PrizeOrigin) {
    this.stop();
    this.sheets.rewards(gym, origin);
  }
  album(gym: number) {
    this.stop();
    this.sheets.album(gym);
  }

  gym = 0;
  node = 0;
  offsets = [0, 0];
  private speed = 0;
  private last = 0;
  private aim: number | null = null;
  private hint = '';
  private until = 0;
  private taken = false;
  constructor(private render?: (s: IslandView) => void) {}
  advanced = false;
  private advanceAt = -1;
  private activeSlot = -1;
  private cardAt = 0;
  init(s: ScreenState, slot = -1, advanced = false) {
    this.sheets.close();
    this.sea.close();
    this.beat = -1;
    this.activeSlot = -1;
    this.advanced = advanced;
    this.advanceAt = -1;
    const next = s.islands.cleared.findIndex((n) => n < 10);
    const replay = slot < 0 && next < 0 ? revisitSlot(s.islands.m1.stars) : -1;
    this.gym = replay >= 0 ? Math.floor(replay / 10) :
      slot < 0 || !unlocked(s.islands, Math.floor(slot/10)) ? (next < 0 ? 9 : next) : Math.floor(slot / 10);
    this.node = replay >= 0 ? replay % 10 : Math.min(9, s.islands.cleared[this.gym]);
    this.offsets = [scrollFor(false, gymIsland(this.gym)), focus(true, this.node)];
    this.stop();
    this.until = 0;
    this.taken = false;
  }
  stop() {
    this.aim = null;
    this.speed = 0;
  }
  visit(s: ScreenState, slot: number) {
    this.init(s, slot);
    this.node = Math.min(slot % 10, s.islands.cleared[this.gym], 9);
    this.offsets[1] = focus(true, this.node);
  }
  private jump(stage: boolean, i: number) {
    this.speed = 0;
    this.aim = focus(stage, i);
  }
  drag(stage: boolean, delta: number) {
    if (this.overlay) return;
    const k = Number(stage);
    this.aim = null;
    this.offsets[k] = bound(stage, this.offsets[k] + delta);
    this.speed = Math.max(-25, Math.min(25, delta * 0.64));
  }
  wheel(stage: boolean, delta: number) {
    this.stop();
    this.drag(stage, delta);
    this.speed = 0;
  }
  private alert(text: string, now: number) {
    this.hint = text;
    this.until = now + 1650;
  }
  proceed(s: ScreenState, stage: boolean, act: Command, open: (page: Page) => void) {
    if (this.overlay) return;
    if (!stage) {
      this.stop();
      this.offsets[1] = focus(true, this.node);
      this.activeSlot = -1;
      open('stages');
      return;
    }
    if (s.islands.pending || s.islands.boxes.length >= 4) {
      this.stop();
      this.sheets.full(this.gym * 10 + this.node);
      return;
    }
    if (this.taken) return;
    act('island', this.gym * 10 + this.node);
    this.taken = s.mode === 'play';
  }
  draw(
    p: Paint,
    s: ScreenState,
    stage: boolean,
    held: boolean,
    act: Command,
    open: (page: Page, visitHero?: number) => void,
    back: () => void,
  ) {
    if (this.sea.active) return this.sea.draw(p, s, act, back);
    if (this.introducing) {
      if (this.spokenAt < 0) this.spokenAt = p.now;
      islandIntro(p, s, this.beat, p.now - this.spokenAt,
        () => this.nextLine(s, open), () => this.nextLine(s, open, true));
      return;
    }
    const fi = Number(stage),
      dt = Math.min(50, p.now - this.last);
    this.last = p.now;
    if (this.aim !== null) {
      const d = this.aim - this.offsets[fi];
      if (!p.motion || Math.abs(d) < 1) {
        this.offsets[fi] = this.aim;
        this.aim = null;
      } else this.offsets[fi] += d * (1 - Math.exp(-dt / 100));
    } else if (!held && p.motion && Math.abs(this.speed) > 0.4) {
      this.offsets[fi] = bound(stage, this.offsets[fi] + (this.speed * dt) / 16);
      this.speed *= Math.exp(-dt / 125);
    }
    const sailing = this.sheets.mode === 'sail';
    const scroll = sailing ? 0 : this.offsets[fi],
      island = gymIsland(this.gym),
      cleared = s.islands.cleared[this.gym];
    const g = p.g;
    if (this.render && (!this.overlay || sailing || this.sheets.mode === 'full'))
      this.render({
        island,
        stage,
        sailing,
        sailingFrom: gymIsland(this.sheets.gym),
        poster: sailing ? p.art.m1Sail : undefined,
        cleared,
        scroll,
        now: p.now,
        motion: p.motion,
        boat: s.islands.m1.wear.boat,
        selected: this.node,
        advanced: this.advanced,
        progress: s.islands.cleared.slice(0, 6).filter((n) => n >= 10).length,
        champion: this.gym === 9,
      });
    else p.fillScreen('#0ac7ed');
    if (sailing) {
      for (const i of [gymIsland(this.sheets.gym), island]) {
        const current = i === island;
        const x = current ? 638 : 224,
          y = current ? 697 : 1140;
        p.panel(
          x - 93,
          y - 44,
          302,
          86,
          40,
          p.grad(0, y - 44, 0, y + 42, '#183e73', '#071531'),
          '#a7dfff',
          5,
        );
        portrait(p, i, x - 104, y - 37, 132, current);
        p.ink(islandNames[i], x + 75, y - 3, ui.section, current ? '#fff4ab' : white, 219);
        if (!current) icon(p, 'sys', 7, x - 46, y + 6, 73);
      }
    }
    if (this.overlay && this.sheets.mode !== 'full') {
      this.sheets.draw(p, s, open, back, (gym, enter) => {
        this.gym = gym;
        this.advanced = !enter;
        this.node = Math.min(9, s.islands.cleared[gym]);
        if (enter) {
          this.offsets[0] = focus(false, gymIsland(gym));
          if (s.islands.cleared[gym] === 10) this.node = revisitSlot(s.islands.m1.stars, gym) % 10;
          this.proceed(s, false, act, open);
        } else if (this.sheets.mode === 'sail') {
          this.stop();
          this.offsets[0] = focus(false, gymIsland(gym));
        } else this.jump(false, gymIsland(gym));
      });
      return;
    }
    if (this.advanceAt < 0) this.advanceAt = p.now;
    if (stage && this.activeSlot !== this.gym * 10 + this.node) {
      this.activeSlot = this.gym * 10 + this.node;
      this.cardAt = p.now;
    }
    if (!stage) {
      for (let i = 0; i < 6; i++) {
        const { x, y } = islandPoint(i, scroll);
        if (y < 145 - p.edge || y > p.view.height + 240) continue;
        const current = i === island,
          available = unlocked(s.islands, i),
          done = s.islands.cleared[i] === 10;
        const hitTop = Math.max(260 - p.edge, y - 252);
        if (y > 215 - p.edge && y < 1500 + p.edge)
          p.hit(x - 194, hitTop, 388, Math.min(y + 68, 1405 + p.edge) - hitTop, () => {
            if (!available) {
              this.alert('先通过' + islandNames[i - 1] + '第10关', p.now);
              return;
            }
            if (current) {
              this.proceed(s, false, act, open);
              return;
            }
            this.advanced = false;
            this.gym = unlocked(s.islands, i + 6) && done && s.islands.cleared[i + 6] < 10 ? i + 6 : i;
            this.node = Math.min(9, s.islands.cleared[this.gym]);
            this.jump(false, i);
          });
        g.save();
        p.panel(
          x - 74,
          y - 21,
          222,
          68,
          32,
          p.grad(0, y - 21, 0, y + 45, '#183b72', '#051534'),
          current ? '#ffe044' : '#91d5fc',
          5,
        );
        p.ink(islandNames[i], x + 48, y + 11, ui.body, current ? '#ffec78' : white, 161);
        portrait(p, i, x - 93, y - 24, 121, current);
        if (done) {
          p.circle(x - 53, y + 18, 26, '#58d622', '#092541', 5);
          check(p, x - 53, y + 18, 35);
        } else if (!available) {
          const lx = x - 50,
            ly = y + 21;
          p.circle(lx, ly - 12, 12, '#163058', white, 6);
          p.panel(lx - 21, ly - 9, 42, 33, 8, '#eef7fc', '#112543', 4);
          p.circle(lx, ly + 6, 5, '#162545');
        }
        if (current) {
          p.hit(x - 35, y + 40, 176, 60, () => this.rewards(this.gym));
          p.panel(x - 26, y + 41, 150, 48, 21, '#0b214f', yellow, 3);
          icon(p, 'sys', 1, x + 2, y + 64, 43);
          p.ink(starCount(s.islands.m1, this.gym) + '/30', x + 69, y + 64, ui.note, white, 83);
          if (y > 594 - p.edge) pointer(p, x, y - 322);
        } else if (
          available &&
          [i, i + 6].some((gym) => gym < 10 && unlockedPrize(s.islands.m1, gym).length)
        ) {
          icon(p, 'sys', 6, x + 139, y - 24, 62);
          p.hit(x + 95, y - 68, 88, 88, () =>
            this.rewards(unlockedPrize(s.islands.m1, i).length ? i : i + 6),
          );
        }
        g.restore();
      }
    } else {
      for (let i = 0; i < 10; i++) {
        const { x, y } = stagePoint(i, scroll);
        if (y < 150 - p.edge || y > 1006 + p.edge) continue;
        const current = i === this.node;
        if (i < cleared && !current) {
          g.save();
          g.translate(x, y);
          if (this.advanced && p.motion && i === cleared - 1)
            g.scale(Math.min(1, Math.max(0.05, (p.now - this.advanceAt) / 320)), 1);
          check(p, 0, 0, 90);
          g.restore();
        } else p.ink(i + 1, x, y - 3, current ? ui.score : ui.title, current ? '#fff3b5' : white, 135);
        if (current) pointer(p, x, y - 117);
        const bits = s.islands.m1.stars[this.gym * 10 + i];
        if (bits || current) {
          for (let star = 0; star < 3; star++) {
            const time = this.advanced && i === cleared - 1 ? this.advanceAt : current ? this.cardAt : -1;
            const u = p.motion && time >= 0 ? Math.min(1, Math.max(0, (p.now - time - star * 62) / 250)) : 1;
            const lit = !!(bits & (1 << star));
            const pop = Math.sin(Math.PI * u);
            const cx = x + 46 * (star - 1),
              cy = y + 69 + (star === 1 ? 5 : 0);
            if (lit && u < 1) p.circle(cx, cy, 32 * pop, '#fff68e52');
            icon(p, 'sys', lit ? 1 : 2, cx, cy, 51 * (1 - (1 - u) ** 3) + (lit ? 11 : 4) * pop);
          }
        }
        if (y > 287 - p.edge && y < 900 + p.edge)
          p.hit(x - 105, y - 81, 210, 166, () => {
            if (i > cleared) {
              this.alert('先完成第 ' + (cleared + 1) + ' 关', p.now);
              return;
            }
            this.advanced = false;
            this.node = i;
            this.jump(true, i);
          });
      }
    }

    p.rect(
      p.view.left,
      p.view.top,
      p.view.width,
      336 - p.view.top - p.edge,
      p.grad(0, -p.edge, 0, 336 - p.edge, '#0094fc', '#01a9fc', '#03b9fadb', '#02baff00'),
    );
    p.shiftY(-p.edge - 30 * p.entry(), () => {
      p.backButton(back);
      if (p.art.islandUI) {
        g.save();
        g.translate(stage ? (this.gym >= 6 ? 577 : 477) : 529, 32);
        g.rotate(0.03);
        g.drawImage(p.art.islandUI, 400, 1050, 90, 90, 78, -12, 74, 74);
        g.restore();
      }
      p.actionText(stage ? gymTitle(this.gym) : '海岛巡回赛', 450, 80, ui.title, stage ? 410 : 523);
      if(!stage && waitingPrize(s.islands,'week')){
        const down=p.hit(731,8,147,146,()=>open('week'));
        icon(p,'sys',6,806,down?66:60,92);
        p.ink('七日礼',806,121,32,white,142);
        p.circle(852,31,16,'#ef294e',white,4);
      }
    });
    const rewards = () => this.rewards(this.gym);
    if (stage) {
      p.shift(26 * p.entry(55), -p.edge - 8 * p.entry(55), () => {
        if (this.sea.available(s, true))
          this.sea.entry(p, s, 804, 85, () => portrait(p, island, 804, 75, 111, true));
        else portrait(p, island, 799, 90, 111, true);
        const elite = island < 4 && unlocked(s.islands, island + 6);
        if (elite)
          p.button(
            ui.margin,
            170,
            175,
            86,
            this.gym >= 6 ? '切回主岛' : '精英馆',
            () => {
              this.gym = this.gym >= 6 ? island : island + 6;
              this.node = Math.min(9, s.islands.cleared[this.gym]);
              this.advanced = false;
              this.jump(true, this.node);
            },
            this.gym >= 6 ? 'blue' : 'purple',
            ui.note,
          );
        rewardRail(p, s, this.gym, elite ? 238 : 151, 175, elite ? 614 : 598, rewards);
      });
      p.shiftY(p.edge + 34 * p.entry(30), () => {
        p.hit(32, 945, 836, 648, () => {});
        stageCard(p, s, this.gym, this.node, () => this.proceed(s, true, act, open), rewards, this.cardAt);
      });
    } else {
      p.shift(26 * p.entry(55), -p.edge - 8 * p.entry(55), () => {
        const pressed = p.hit(30, 160, 204, 104, () => this.album(this.gym));
        p.panel(35, 168, 188, 78, 36, '#102659', edge, 6);
        p.panel(
          35,
          pressed ? 174 : 163,
          188,
          74,
          36,
          p.grad(0, 161, 0, 237, '#38aefd', '#1158bb'),
          '#a2f1ff',
          4,
        );
        icon(p, 'trophy', 16, 78, 199, 95);
        p.ink('奖杯', 166, 200, ui.body);
        if(waitingPrize(s.islands,'cups')||waitingPrize(s.islands,'eliteCups'))p.circle(213,167,16,'#ef294e','#ffffff',4);
        rewardRail(p, s, this.gym, 255, 164, 597, rewards);
      });
      p.shiftY(p.edge + 34 * p.entry(60), () => {
        p.panel(18, 1410, 864, 167, 49, '#08173c', edge, 7);
        p.panel(24, 1414, 852, 150, 43, p.grad(0, 1414, 0, 1560, '#2452a0', '#071839'), '#83c8fa', 5);
        const events = this.sea.available(s, false);
        if (events) this.sea.entry(p, s, 380, 1490);
        const center = events ? 159 : 213;
        p.ink(gymTitle(this.gym), center, 1460, ui.section, white, events ? 255 : 337);
        p.ink(
          s.islands.cleared.every((n) => n === 10)
            ? '巡回赛通关'
            : cleared === 10
              ? '已通关'
              : cleared + ' / 10',
          center,
          1523,
          ui.body,
          yellow,
        );
        p.button(
          events ? 478 : 413,
          1429,
          events ? 374 : 439,
          ui.buttonH,
          cleared===10 && s.islands.cleared.every(n=>n===10) && s.islands.m1.stars[this.gym*10+this.node]!==7
            ? '第'+(this.node+1)+'关补星' : '进入道馆',
          () => this.proceed(s, false, act, open),
          'gold',
          ui.button,
        );
      });
      if (s.islands.boxes.length >= 4 || s.islands.pending) {
        p.shiftY(-p.edge, () => {
          p.veil(255, 262, 645, 75);
          p.ink(s.islands.pending ? '请回大厅领取旧宝箱' : '箱满可选择本场不掉箱', 565, 299, ui.body, '#ffef81', 485);
        });
      }
    }
    if (this.until > p.now) {
      const y = (stage ? 828 : 1316) + p.edge;
      p.panel(143, y, 614, 76, 37, '#08172eef', '#55ccff', 4);
      p.ink(this.hint, 450, y + 39, ui.body, '#fff79c', 579);
    }
    if (this.sheets.mode === 'full') this.sheets.draw(p, s, open, back, () => {}, trial => {
      if (this.taken || s.islands.pending || s.islands.boxes.length !== 4) return;
      act(trial ? 'skipDropTrial' : 'skipDrop', this.gym * 10 + this.node);
      this.taken = s.mode === 'play';
    });
  }
}
