import { expect, it, vi } from 'vitest';
import { Mesh, Scene } from 'three';
import { Match } from '../src/core/match';
import { createCourt, courtShot, touchCourt, stepCourt, type CourtKind } from '../src/core/m2Court';
import { courtCue, drawCourtZone, phantomGlint, visibleZone } from '../src/effects/m2Court';
import { eventPennants } from '../src/present/eventPennants';

function live(kind: CourtKind) {
  const s = new Match();
  s.play();
  s.eventId = -1;
  s.phase = 'live';
  s.time = 3;
  s.x = 0;
  s.z = 8;
  s.court = createCourt([kind]);
  s.court.zone = { kind, x: 2, z: 8, rx: 0.75, rz: 1.35, born: 3, at: 3.5, until: 5, dir: 1 };
  return s;
}

it.each(['lava', 'ice'] as const)('switches %s warning on the trigger tick, never after expiry', kind => {
  const s = live(kind);
  s.time = 2.99;
  expect(courtCue(s)).toBeNull();
  s.time = 3.49;
  expect(courtCue(s)?.label).toMatch(/^即将/);
  s.time = 3.5;
  expect(courtCue(s)?.label).toMatch(/^(避开|绕开)/);
  s.time = 5;
  expect(visibleZone(s)).toBeNull();
});

it('projects the entire ellipse from the physical radii before and after activation', () => {
  const s = live('lava');
  const boundary: number[][] = [];
  const project = (x: number, z: number, h = 0) => {
    const projected = [450 + 3000 * x / (48 - z), 800 + z * 31 - h * 44, 65];
    if (!h && Math.abs(((x - 2) / 0.75) ** 2 + ((z - 8) / 1.35) ** 2 - 1) < 1e-6)
      boundary.push(projected.slice(0, 2));
    return projected;
  };
  const vertices: number[][] = [];
  const record = (...xy: number[]) => vertices.push(xy);
  const brush = new Proxy({
    globalAlpha: 1, moveTo: record, lineTo: record, createRadialGradient: () => ({ addColorStop() {} }),
  }, { get: (target, key) => Reflect.get(target, key) ?? (() => {}) }) as unknown as CanvasRenderingContext2D;
  for (s.time of [3.1, 3.7]) {
    vertices.length = boundary.length = 0;
    drawCourtZone(s, brush, {}, project);
    const edge = boundary.slice(4);
    expect(edge.length).toBeGreaterThanOrEqual(24);
    expect(vertices.slice(0, edge.length)).toEqual(edge);
  }
});

it('uses only the actual slide direction and stops prompting for a brake as soon as it works', () => {
  const s = live('ice');
  s.time = 3.5;
  s.x = 2;
  s.growth[0].vx = -4;
  touchCourt(s);
  expect(courtCue(s)?.label).toContain('右拖');
  stepCourt(s, 1 / 60, 1);
  expect(courtCue(s)?.label).toBe('刹车成功');
});

it('counts remaining stars across points and shows a timed boost only after collection', () => {
  const s = live('star');
  s.court.stars = 1;
  expect(courtCue(s)?.label).toContain('1 颗');
  s.time = 3.5;
  s.x = 2;
  touchCourt(s);
  expect(courtCue(s)?.label).toContain('3.0秒');
  expect(visibleZone(s)).toBeNull();
  s.time = 6.5;
  expect(courtCue(s)).toBeNull();
});

it('points both flag and leaf cue into the actual wind, then hides both', () => {
  const s = live('wind'), scene = new Scene(), update = eventPennants(scene);
  const mesh = scene.children[0] as Mesh;
  s.time = 4;
  for (const dir of [-1, 1]) {
    s.court.zone.dir = dir;
    update(s);
    const position = mesh.geometry.getAttribute('position');
    expect(Math.sign(position.getX(24) - position.getX(0))).toBe(dir);
    expect(courtCue(s)?.label).toContain(dir > 0 ? '右' : '左');
  }
  s.time = 5;
  update(s);
  expect(mesh.visible).toBe(false);
  expect(courtCue(s)).toBeNull();
});

it('distinguishes the true ball immediately, including reduced motion, and leaves ordinary splits unchanged', () => {
  const s = live('phantom');
  s.time = 3.6;
  s.ball.split = true;
  s.ball.age = 0.04;
  for (s.motionOK of [false, true]) {
    expect(phantomGlint(s, 0)).toBeGreaterThan(0);
    expect(phantomGlint(s, 1)).toBe(0);
  }
  s.court = null;
  expect(phantomGlint(s, 0)).toBe(0);
  s.ball.age = 0.235;
  expect(phantomGlint(s, 0)).toBeCloseTo(1);
});

it.each([[0,0,'避冰 1/2'],[1,0,'避冰达标'],[1,4,'避冰成功'],[2,0,'避冰成功']] as const)(
 'counts ice avoidance only towards the current unearned goal, prior hits %i, stars %i',
 (hits,bits,expected)=>{
   const s=live('ice');
   s.activity='island';s.activitySlot=28;s.target=7;s.time=4;
   s.islands.m1.stars[28]=bits;
   s.court.used=true;s.court.successes=hits;
   courtShot(s,0,false);
   expect(courtCue(s)?.label).toBe(expected);
   expect(s.court.successes).toBe(hits+1);
   expect(s.islands.m1.stars[28]).toBe(bits);
   s.time=5;
   expect(courtCue(s)).toBeNull();
 });

it.each(['ice','lava'] as const)('draws %s on the court without floating handbook art or a lingering zone',kind=>{
  const s=live(kind), drawImage=vi.fn(), stroke=vi.fn();
  const ctx=new Proxy({
    globalAlpha:1,drawImage,stroke,createRadialGradient:()=>({addColorStop(){}}),
  },{get:(o,k)=>Reflect.get(o,k)??(()=>{})}) as unknown as CanvasRenderingContext2D;
  const draw=()=>drawCourtZone(s,ctx,{book:{} as CanvasImageSource},(x,z,h=0)=>[x*50,z*33-h*50,50]);
  for(const time of [3.2,3.6]){
    s.time=time;stroke.mockClear();draw();expect(stroke).toHaveBeenCalled();
  }
  s.x=2;s.growth[0].vx=4;
  touchCourt(s);stroke.mockClear();draw();
  expect(stroke).toHaveBeenCalled();
  expect(drawImage).not.toHaveBeenCalled();
  s.time=5;stroke.mockClear();draw();expect(stroke).not.toHaveBeenCalled();
});

it('shows only painted boost treads, then a velocity-aligned wake until the speed bonus expires', () => {
  const s = live('boost'), drawImage = vi.fn(), rotate = vi.fn(), fill = vi.fn();
  const ctx = new Proxy({
    globalAlpha: 1, drawImage, fill, rotate, createLinearGradient: () => ({ addColorStop() {} }),
  }, { get: (o,k) => Reflect.get(o,k) ?? (() => {}) }) as unknown as CanvasRenderingContext2D;
  const draw = () => drawCourtZone(s, ctx, { book: {} as CanvasImageSource }, (x,z,h=0) => [x*50,z*33-h*50,50]);
  s.time = 3.5;
  draw();
  expect(fill).toHaveBeenCalled();
  expect(drawImage).not.toHaveBeenCalled();
  s.x = 2;
  touchCourt(s);
  for (const vx of [5, -5]) {
    s.growth[0].vx = vx;
    draw();
    expect(Math.sin(rotate.mock.lastCall![0])).toBeCloseTo(-Math.sign(vx));
  }
  fill.mockClear();
  s.time += 2;
  draw();
  expect(fill).not.toHaveBeenCalled();
});
