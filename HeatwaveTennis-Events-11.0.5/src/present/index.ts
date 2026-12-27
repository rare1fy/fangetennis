import { createIslandScene, type IslandView } from '../islands';
import { createLobbyRig } from './lobbyRig';
import { createShowcase, type PresentPlayer } from './showcase';
import { createCourt } from './court';
import { courtBudget, createSurface, resolution } from './surface';
import { frameImpact } from './motion';
import type { CourtFrame } from './state';

export function createRenderer(
  canvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  makeCanvas: (width: number, height: number) => HTMLCanvasElement,
) {
  const surface = createSurface(canvas, overlay);
  const { begin, compose, resize, renderer } = surface;
  let display: ReturnType<typeof createShowcase> | undefined;
  let idle: ReturnType<typeof createLobbyRig> | undefined;
  const present: PresentPlayer = (...args) => {
    begin(resolution.showcase);
    compose(true, true);
    if (args[1] === 'Portrait' && args[5]) {
      idle ??= createLobbyRig(renderer);
      idle.draw(args[0], args[2], args[3], args[4], args[5], args[6], args[7]);
    } else {
      display ??= createShowcase(renderer);
      display.draw(...args);
    }
  };
  let archipelago: ReturnType<typeof createIslandScene> | undefined;
  function islands(state: IslandView) {
    begin(resolution.auto);
    archipelago ??= createIslandScene(renderer);
    archipelago.draw(state);
  }
  let court: ReturnType<typeof createCourt> | undefined;
  function prepare(frame: CourtFrame) {
    // One job per idle slot. Both jobs are reused by render() if a match
    // starts before warmup has finished.
    if (!court) {
      court = createCourt(renderer, surface.drawCourt, frame, makeCanvas);
      return false;
    }
    court.prepare(frame.hero);
    return true;
  }
  function render(frame: CourtFrame, _dx: number, _dz: number, ms: number) {
    court ??= createCourt(renderer, surface.drawCourt, frame, makeCanvas);
    court.render(frame, ms, (compact) => {
      const v = begin(courtBudget(frame.qualityMode, compact));
      const { x, y, zoom } = frameImpact(frame.ball, frame.hitstop, frame.phase, frame.motionOK);
      if (zoom !== 1)
        renderer.setViewport(
          v.x + v.w * (x / 900 + (1 - zoom) / 2),
          v.y + v.h * (-y / 1600 + (1 - zoom) / 2),
          v.w * zoom,
          v.h * zoom,
        );
    });
  }
  function celebrate(frame: CourtFrame, seconds: number, win: boolean) {
    court ??= createCourt(renderer, surface.drawCourt, frame, makeCanvas);
    begin(resolution.showcase);
    surface.background(frame.palette[frame.hero], frame.motionOK ? seconds : 0, win);
    court.celebrate(frame, seconds, win);
  }
  function project(x: number, z: number, h = 0) {
    return court?.project(x, z, h) ?? [450 + x * 51, 800 + z * 40 - h * 50, 51];
  }
  function resetPlayers() {
    display?.dispose();
    display = undefined;
    court?.resetPlayers();
  }
  function dispose() {
    archipelago?.dispose();
    idle?.dispose();
    display?.dispose();
    court?.dispose();
    surface.dispose();
  }
  return { present, islands, render, celebrate, project, compose, resize, prepare, resetPlayers, dispose };
}

