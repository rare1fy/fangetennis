import { challenges } from '../core/circuit';
import { CourtLooks } from './courtLooks';
import { Paint, white, yellow } from './paint';
import type { Command, ScreenState } from './types';
import { ShardWorkshop } from '../equipment/workshop';

export function drillHUD(p: Paint, s: ScreenState, act: Command, leave: () => void) {
  p.shiftY(-p.edge, () => {
    p.button(23, 33, 109, 105, 'Ⅱ', () => act('pause'), 'blue', 48);
    p.button(766, 33, 109, 105, '×', leave, 'blue', 82);
    p.box(158, 28, 584, 137, '#103979', '#061530', 24);
    p.ink(challenges[s.activitySlot][0], 309, 76, 40, white, 265);
    p.ink('命中 ' + s.score[0] + ' / 10', 595, 76, 39, yellow, 252);
    for (let i = 0; i < 10; i++)
      p.panel(
        191 + i * 52,
        115,
        47,
        23,
        6,
        s.feedHistory[i] ? '#b8ff13' : i < s.feedHistory.length ? '#ff7641' : '#061b40',
        '#031431',
        2,
      );
  });
  const cue = ['接住这球', '冲到网前，落地前回击', '提前站稳，打出完美'][s.activitySlot];
  p.panel(116, 1153, 668, 102, 24, '#061635e9', '#8ad9ff', 4);
  p.ink(
    '第 ' + (s.round + 1) + ' 球   ' + (s.phase === 'point' ? s.lessonReason : cue),
    450,
    1201,
    44,
    yellow,
    632,
  );
}
export class CourtCollection {
  private looks = new CourtLooks();
  private workshop = new ShardWorkshop();
  reset() {
    this.looks.reset();
    this.workshop.reset();
  }
  back() {
    return this.workshop.back();
  }
  draw(
    p: Paint,
    s: ScreenState,
    act: Command,
    back: () => void,
    shop?: (id: string) => void,
    challenge?: () => void,
  ) {
    this.looks.draw(p, s, act, back, () => this.workshop.open(), shop, challenge);
    this.workshop.draw(p, s, act, back, '返回球场');
  }
}
