import { expect, it, vi } from 'vitest';
import type * as T from 'three';
import { Match } from '../src/core/match';
import { createCourt } from '../src/present/court';

function harness(software = false, parallel = true) {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 30 }) });
  const canvas = () => ({ getContext: () => ctx }) as unknown as HTMLCanvasElement;
  vi.stubGlobal('Path2D', class {});
  vi.stubGlobal('document', { createElement: canvas });
  const s = new Match();
  expect(s.startFusionPractice(43)).toBe(true);
  const makeProgram = () => ({program: {}, isReady: vi.fn(() => true), getUniforms: vi.fn()});
  const [scene, first, second, third] = [makeProgram(), makeProgram(), makeProgram(), makeProgram()];
  const programs: ReturnType<typeof makeProgram>[] = [];
  const renderer = {
    shadowMap: { autoUpdate: true },
    extensions: { has: (key:string) => parallel && key === 'KHR_parallel_shader_compile' },
    capabilities: { isWebGL2: true },
    info: { programs },
    compile: (_root: unknown, _camera: unknown, sceneTarget?: unknown) => {
      if (sceneTarget) programs.push(first, second, third);
      else programs.push(scene);
    },
  } as unknown as T.WebGLRenderer;
  const court = createCourt(renderer, () => {}, s, canvas, software);
  const draw = () => court.render(s, 16, () => {});
  draw();
  draw();
  return {s, court, draw, scene, first, second, third, programs};
}

it('polls only confirmed partner links, at most one uniform table per countdown frame', ({onTestFinished}) => {
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const {s,court,draw,scene,first,second,third} = harness();
  try {
    expect(first.isReady).not.toHaveBeenCalled();
    first.isReady.mockReturnValueOnce(false);
    draw();
    expect(first.getUniforms).not.toHaveBeenCalled();
    expect(second.isReady).not.toHaveBeenCalled();
    draw();
    expect(first.getUniforms).toHaveBeenCalledTimes(1);
    expect(second.getUniforms).not.toHaveBeenCalled();
    draw();
    expect(second.getUniforms).toHaveBeenCalledTimes(1);
    expect(third.isReady).not.toHaveBeenCalled();
    for (let i=0; i<120 && !s.ball.combo; i++) s.frame(.02,0,0);
    expect(s.phase).toBe('live');
    draw();
    expect(third.isReady).not.toHaveBeenCalled();
    expect(scene.isReady).not.toHaveBeenCalled();
  } finally { court.dispose(); }
});

it('skips stale links and clears pending discovery on a wardrobe reset', ({onTestFinished}) => {
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const {court,draw,programs,first,second} = harness();
  try {
    programs.splice(programs.indexOf(first),1);
    draw();
    expect(first.isReady).not.toHaveBeenCalled();
    court.resetPlayers();
    draw();
    expect(second.isReady).not.toHaveBeenCalled();
  } finally { court.dispose(); }
});

it('never polls on software or without parallel compile support', ({onTestFinished}) => {
  onTestFinished(() => { vi.unstubAllGlobals(); });
  for (const [software,parallel] of [[true,true],[false,false]]) {
    const {court,draw,first} = harness(software,parallel);
    try {
      draw();
      expect(first.isReady).not.toHaveBeenCalled();
    } finally {court.dispose();}
  }
});
