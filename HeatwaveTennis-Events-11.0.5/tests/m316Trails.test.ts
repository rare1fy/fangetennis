import { it, expect } from 'vitest';
import * as T from 'three';
import { Match } from '../src/core/match';
import { shotTrail } from '../src/effects/m1Skins';
import { createRibbons } from '../src/present/ribbons';

function flight(speed = 1200, hz = 60) {
  const game = new Match();
  game.play();
  game.time = 2;
  game.phase = 'live';
  game.islands.m1.wear.trail = 'trail-surf';
  Object.assign(game.ball, {
    x: 0, z: 0, h: 1, sx: 0, tx: -5, to: 1, split: false, hidden: false,
    mix: -1, element: -1, finisher: -1, bounced: false, flashAt: -1, age: .38,
  });
  game.trail = Array.from({ length: hz }, (_, i) => [0, i * speed / hz / 50, 1, 1, 2 - i / hz]);
  return game;
}

// Inspect the first symmetric band, not the particles that decorate it.
function band(game: Match, scale = 50) {
  let closed = false;
  const points: number[][] = [];
  const ctx = new Proxy({
    globalAlpha: 1,
    lineTo(x: number, y: number) { if (!closed) points.push([x,y]); },
    closePath() { closed = true; },
  },{get:(o,k)=>Reflect.get(o,k)??(()=>{})}) as unknown as CanvasRenderingContext2D;
  shotTrail(ctx, game, (x,z) => [x * 50,z * 50,scale]);
  return points;
}

it.each([30, 60, 120])('limits the trail in screen distance and sample age at %i Hz', hz => {
  const slow = band(flight(400, hz));
  const fast = band(flight(1800, hz));
  expect(Math.max(...slow.map(p=>p[1]))).toBeCloseTo(64);
  expect(Math.max(...fast.map(p=>p[1]))).toBeCloseTo(50 * .398 * 6.2);
  expect(Math.max(...band(flight(1800, hz), 85).map(p=>p[1]))).toBeCloseTo(144);
});

it('tracks the actual flight without curving toward an intended target or growing a hooked tip', () => {
  const s = flight();
  const copy = s.trail.map(p=>p.slice());
  const path = band(s);
  s.ball.tx = 5;
  expect(band(s)).toEqual(path);
  expect(s.trail).toEqual(copy);
  const tip = path[path.length/2];
  expect(tip[0]).toBeCloseTo(0);
  s.trail.forEach(p=>p[0]=.12*p[1]**2);
  expect(band(s)[path.length/2][0]).toBeGreaterThan(5);
});

it('trims both a screen-space reversal and old pre-bounce samples', () => {
  const s = flight();
  for(let i=4;i<s.trail.length;i++)s.trail[i][1]=.4;
  expect(Math.max(...band(s).map(p=>p[1]))).toBeCloseTo(60);
  s.ball.bounced = true;
  s.lastDrop = s.time;
  expect(band(s)).toEqual([]);
  s.lastDrop -= .034;
  expect(Math.max(...band(s).map(p=>p[1]))).toBeCloseTo(40);
});

it.each([0,1,2,3,4,5])('caps skill %i and its decoy identically without crossing a bounce', id=>{
  const s=flight(), scene=new T.Scene();
  const camera=new T.PerspectiveCamera(43,9/16,.1,100);
  camera.position.set(0,20,31);
  const {ribbons}=createRibbons(scene,camera,new T.Object3D(),new T.SphereGeometry(),()=>s);
  Object.assign(s.ball,{split:true,element:id,finisher:id});
  const spans=()=>{
    ribbons.forEach(draw=>draw());
    const meshes=scene.children.filter(o=>o.visible && (o as T.Mesh<T.BufferGeometry,T.ShaderMaterial>).material?.uniforms?.style) as T.Mesh[];
    return meshes.map(mesh=>{
      const pos=mesh.geometry.getAttribute('position');
      const k=mesh.geometry.drawRange.count / 3;
      return (pos.getZ(k)+pos.getZ(k+1))*.5;
    });
  };
  const flying=spans();
  expect(flying.length).toBeGreaterThanOrEqual(2);
  flying.forEach(z=>expect(z).toBeCloseTo(3.8));
  s.ball.bounced=true;
  s.lastDrop=s.time;
  expect(spans()).toEqual([]);
  s.lastDrop-=.051;
  spans().forEach(z=>expect(z).toBeCloseTo(1.2));
});
