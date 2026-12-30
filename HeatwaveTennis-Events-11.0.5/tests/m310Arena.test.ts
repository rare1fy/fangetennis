import { it, expect, vi, afterEach } from 'vitest';
import { Match } from '../src/core/match';
import { arenaWeek, choices } from '../src/core/m3Arena';
import { ArenaScreen } from '../src/ui/m3Arena';
import { Paint, inside } from '../src/ui/paint';
import { sponsor } from '../src/platform/rewarded';
afterEach(() => vi.restoreAllMocks());
function fixture(phase: 'pick' | 'ready' | 'loss' = 'ready', length = 6, stage = 1) {
  const s = new Match(),
    screen = new ArenaScreen();
  screen.open();
  s.islands.cleared.fill(10, 0, length);
  const a = s.islands.arena;
  s.islands.offers.date = 99991231;
  s.islands.offers.used = 5;
  Object.assign(a, { week: arenaWeek(), serial: 1, stage: 1, length, hero: 1, phase: 'pick', skills: [] });
  for (let i = 0; i < stage - Number(phase === 'pick'); i++) {
    a.skills.push(choices(a)[0]);
    a.stage++;
  }
  a.phase = phase;
  a.stage = stage;
  s.gear.slots[1] = [3, 4, 5];
  const calls: string[] = [];
  function draw(ms: number, x = 450, y = 1480) {
    const words: string[] = [];
    const ctx = new Proxy(
      {
        globalAlpha: 1,
        fillText: (v: string) => words.push(String(v)),
        measureText: () => ({ width: 100 }),
        createLinearGradient: () => ({ addColorStop() {} }),
      },
      { get: (o, k) => Reflect.get(o, k) ?? (() => {}) },
    ) as unknown as CanvasRenderingContext2D;
    const p = new Paint(ctx, {}, null, ms, false);
    screen.draw(
      p,
      s,
      (cmd, arg) => {
        calls.push(cmd);
        if (cmd === 'hero') s.selectHero(Number(arg));
      },
      () => calls.push('back'),
    );
    return {
      words: words.join('|'),
      tap: () =>
        p.targets
          .slice()
          .reverse()
          .find((t) => inside(t, x, y))
          ?.tap(),
    };
  }
  return { s, a, screen, calls, draw };
}

it.each([false,true])('cancel restart blocks a second revival or switch tap, including a held press, mismatch %s', (mismatch) => {
  vi.spyOn(sponsor,'label').mockReturnValue('看视频复活');
  const ad=vi.spyOn(sponsor,'run').mockResolvedValue(false);
  const {s,a,draw,calls}=fixture('loss',6,5);
  if (!mismatch) s.selectHero(1);
  draw(900,200).tap();
  const held=draw(1410,650);
  expect(held.words).toContain('取消重开');
  draw(2050);
  held.tap();
  draw(2160,650).tap();
  expect(ad).not.toHaveBeenCalled();
  expect(s.islands.offers.used).toBe(5);
  expect(s.islands.arena).toBe(a);
  expect(calls).toEqual([]);
  draw(2700,650).tap();
  if(mismatch) expect(calls).toEqual(['hero']);
  else expect(ad).toHaveBeenCalledTimes(1);
});
it('does not delay the separate free restart button after cancelling an end prompt',()=>{
  vi.spyOn(sponsor,'label').mockReturnValue('免费复活');
  const {s,draw,calls}=fixture('loss');
  s.selectHero(1);
  draw(900,780,80).tap();
  draw(1550,650).tap();
  draw(1660,180).tap();
  expect(draw(1900).words).toContain('取消重开');
  expect(calls).toEqual([]);
});
it('a double cancel cannot launch the next opponent, but system back does not block a separate start',()=>{
  const {s,screen,draw,calls}=fixture('ready');
  s.selectHero(1);
  draw(900,780,80).tap();
  const cancel=draw(1530,650);
  expect(cancel.words).toContain('保留本轮');
  cancel.tap();
  draw(1640,650).tap();
  expect(calls).toEqual([]);
  draw(2200,780,80).tap();
  expect(screen.dismissConfirm()).toBe(true);
  draw(2310,650).tap();
  expect(calls).toEqual(['arena']);
});
it('distinguishes a missing provider, free and video offers, and actual quota depletion',()=>{
  const label=vi.spyOn(sponsor,'label').mockReturnValue('');
  const {s,draw}=fixture('loss',6,5);
  s.selectHero(1);
  expect(draw(900).words).toContain('复活暂不可用');
  for(const offer of ['免费复活','看视频复活']){
    label.mockReturnValue(offer);
    const words=draw(1600).words;
    expect(words).toContain(offer);
    expect(words).toContain('今日共享剩余 1 次');
  }
  s.islands.offers.used=6;
  const done=draw(2000).words;
  expect(done).toContain('今日激励已用完');
  expect(done).toContain('免费重开');
  expect(done).not.toContain('看视频复活');
});
it.each([1,2,3])('uses actual cumulative weekly wins at pick time, including restarts with %i win(s)',wins=>{
  const {a,draw}=fixture('pick',6,1);
  a.wins=wins;
  const words=draw(1500).words;
  if(wins<3){
    expect(words).toContain('本周再赢 '+(3-wins)+' 场领');
    expect(words).toContain('×12');
  }else{
    expect(words).not.toContain('本周再赢');
    expect(words).toContain('再赢 5 场夺冠');
  }
});
it('keeps the last trial goal distinct from the six-match championship',()=>{
  const {a,draw}=fixture('pick',3,2);
  a.wins=2;
  const text=draw(1200).words;
  expect(text).toContain('再赢 1 场通关');
  expect(text).not.toContain('夺冠');
});
