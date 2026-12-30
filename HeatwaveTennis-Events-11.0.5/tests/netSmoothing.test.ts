import { expect, it } from 'vitest';
import { Match } from '../src/core/match';
import { createPrediction } from '../src/net/prediction';

const tick = 1000 / 60;
function fixture() {
  const g = new Match();
  g.net = true;
  g.play();
  g.phase = 'live';
  g.time = 9;
  g.x = g.ai = 0;
  g.z = g.aiZ = 8;
  g.lan.ping = 90;
  g.ball = { ...g.ball, x: 0, z: -8, h: 1, age: 0.1, tx: 3, tz: 7, to: 0 };
  const p = createPrediction();
  p.receive(g, 0, 0);
  p.sample(g, 0, 0, 0);
  const send = (frame: number, ms = frame * tick) => {
    g.time = 9 + frame / 60;
    g.ball = { ...g.ball, age: frame / 60, x: frame * .03 };
    p.receive(g, frame, ms);
  };
  return { g, p, send };
}

it.each(['bounce','contact','reveal','trim'] as const)('cuts the ball immediately, keeping the runner continuous on %s', kind => {
  const {g,p,send} = fixture();
  let previous = 0;
  for(let f=1; f<=48; f++) {
    if(!(f%2)) {
      g.ai=Math.min(f,40)*.13;
      if(kind==='reveal')g.ball={...g.ball,hidden:f<40};
      if(f===40) {
        if(kind==='bounce')g.ball={...g.ball,bounced:true};
        if(kind==='contact'){g.ball={...g.ball,to:1};g.turns++;}
        if(kind==='trim')g.ball={...g.ball,trimmed:true};
      }
      send(f);
    }
    const v=p.sample(g,0,0,f*tick);
    if(f===40) {
      expect(v.ball).toBe(g.ball);
      expect(v.time).toBe(g.time);
      expect(v.ai).toBeLessThan(g.ai);
    }
    expect(v.ai).toBeGreaterThanOrEqual(previous-1e-8);
    expect(v.ai).toBeLessThanOrEqual(g.ai+1e-8);
    expect(v.ai-previous).toBeLessThan(.267);
    previous=v.ai;
  }
  expect(previous).toBeCloseTo(g.ai,6);
});

it('does not teleport the near player when a stroke stops local prediction',()=>{
  const {g,p,send}=fixture();
  let prev=0;
  for(let i=1;i<8;i++) {
    if(!(i%2))send(i);
    prev=p.sample(g,1,0,i*tick).x;
  }
  expect(prev).toBeGreaterThan(.4);
  g.turns++;
  send(8);
  g.strokes[0]=g.time;
  const v=p.sample(g,1,0,8*tick);
  expect(v.x).toBeLessThan(prev);
  expect(prev-v.x).toBeLessThan(.267);
  expect(g.x).toBe(0);
  expect(v.ball).toBe(g.ball);
  expect(v.contactZone()).toEqual(g.contactZone());
});

it.each([0,-1])('starts a stop or reverse from the shown position after a correction, axis %i',axis=>{
  const {g,p,send}=fixture();
  g.x=.8;
  send(2,tick);
  const before=p.sample(g,1,0,tick);
  expect(before.x).toBeLessThan(.267);
  const after=p.sample(g,axis,0,2*tick);
  if(axis)expect(after.x).toBeLessThan(before.x);
  else expect(after.x).toBeCloseTo(before.x,7);
  expect(g.x).toBe(.8);
  expect(Math.abs(after.x-g.x)).toBeLessThanOrEqual(.881);
});

it('does not hide a large server correction behind queued old poses',()=>{
  const {g,p,send}=fixture();
  for(let f=1;f<=7;f++)p.sample(g,0,0,f*tick);
  g.ai=-4;g.aiZ=10;
  g.x=3;g.z=5;
  send(8);
  const v=p.sample(g,0,0,8*tick);
  expect(Math.hypot(g.x-v.x,g.z-v.z)).toBeLessThanOrEqual(.881);
  expect(Math.hypot(g.ai-v.ai,g.aiZ-v.aiZ)).toBeLessThanOrEqual(1.501);
  expect(v.time).toBeLessThanOrEqual(g.time);
  expect(v.score).toBe(g.score);
  expect(v.ball.x).toBeLessThanOrEqual(g.ball.x);
  expect(p.sample(g,0,0,400)).toBe(g);
});

it('bridges only the visible feet when a stalled socket resumes in the same rally',()=>{
  const {g,p,send}=fixture();
  for(let f=1;f<=17;f++)p.sample(g,-1,0,f*tick);
  g.x=1.3;
  g.ai=-1.5;
  send(18);
  const v=p.sample(g,0,0,18*tick);
  expect(v.x).toBeGreaterThan(0);
  expect(v.x).toBeLessThan(g.x);
  expect(v.ai).toBeLessThan(0);
  expect(v.ai).toBeGreaterThan(g.ai);
  expect(v.ball).toBe(g.ball);
  expect(v.time).toBe(g.time);
  for(let f=19;f<=22;f++)p.sample(g,0,0,f*tick);
  const caught=p.sample(g,0,0,23*tick);
  expect(caught.x).toBeCloseTo(g.x);
  expect(caught.ai).toBeCloseTo(g.ai);
});

it.each(['point','round','timeout','reset','hitstop'] as const)('cannot carry a pending stride across %s',boundary=>{
  const {g,p,send}=fixture();
  g.x=.8;
  send(2,tick);
  p.sample(g,1,0,tick);
  if(boundary==='point')g.phase='point';
  if(boundary==='round')g.round++;
  if(boundary==='reset')p.reset();
  if(boundary==='hitstop')g.hitstop=.04;
  const now=boundary==='timeout'?400:2*tick;
  g.x=-3;g.z=6;g.ai=4;g.aiZ=9;
  send(4,now);
  const v=p.sample(g,0,0,now);
  expect([v.x,v.z,v.ai,v.aiZ]).toEqual([-3,6,4,9]);
  expect(v.ball).toBe(g.ball);
});
