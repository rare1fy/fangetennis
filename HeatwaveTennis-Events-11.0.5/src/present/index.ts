import { createIslandScene, type IslandView } from '../islands';
import { createLobbyRig } from './lobbyRig';
import { createShowcase, type PresentPlayer } from './showcase';
import { canBatchCourtSkin } from './courtSkin';
import { createCourt } from './court';
import { courtBudget, createSurface, resolution } from './surface';
import { frameImpact } from './motion';
import type { CourtFrame } from './state';

// Unknown and privacy-restricted contexts keep the original court meshes.
// The renderer string stays local.
function softwareRasterizer(gl: WebGLRenderingContext) {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  if (!ext) return;
  const name = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
  if (typeof name !== 'string' || !name.trim() || /unknown|redacted|privacy/i.test(name)) return;
  return /SwiftShader|llvmpipe|softpipe|Microsoft Basic Render Driver/i.test(name);
}

export function createRenderer(
  canvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  makeCanvas: (width: number, height: number) => HTMLCanvasElement,
  layered = false,
) {
  const surface = createSurface(canvas, overlay);
  const { begin, renderer } = surface;
  const rasterizer = layered ? softwareRasterizer(renderer.getContext()) : undefined;
  const software = rasterizer === true;
  const groupSkin = canBatchCourtSkin(rasterizer, renderer.capabilities);
  // Web uses the existing 2D canvas as a transparent sibling of the scene.
  // Mini games and the editor keep their original single-surface path.
  const compose = layered ? surface.finish : surface.compose;
  let cached: { x: number; y: number; height: number } | undefined;
  function resize(...args: Parameters<typeof surface.resize>) {
    cached = undefined;
    surface.resize(...args);
  }
  let display: ReturnType<typeof createShowcase> | undefined;
  let idle: ReturnType<typeof createLobbyRig> | undefined;
  const present: PresentPlayer = (...args) => {
    const lobby = args[1] === 'Portrait' && args[7] === undefined;
    begin(software ? resolution.compact : lobby && layered ? resolution.auto : resolution.showcase);
    // Only the island and foot shadow precede the lobby portrait. Their
    // pixels are stable until the anchor or scale moves. Results have
    // animated scenery, so they must always update the background texture.
    const [, , , x, y, , height] = args;
    const reuse = lobby && cached && cached.x === x && cached.y === y && cached.height === height;
    surface.compose(!reuse, true);
    if (!reuse) cached = layered && lobby ? { x, y, height } : undefined;
    if (args[1] === 'Portrait' && args[5]) {
      idle ??= createLobbyRig(renderer);
      idle.draw(args[0], args[2], args[3], args[4], args[5], args[6], args[7], args[8]);
    } else {
      display ??= createShowcase(renderer);
      display.draw(...args);
    }
  };
  let archipelago: ReturnType<typeof createIslandScene> | undefined;
  function islands(state: IslandView) {
    begin(software ? resolution.software : resolution.auto);
    archipelago ??= createIslandScene(renderer);
    archipelago.draw(state);
  }
  let court: ReturnType<typeof createCourt> | undefined;
  function prepare(frame: CourtFrame) {
    // One job per idle slot. Both jobs are reused by render() if a match
    // starts before warmup has finished.
    if (!court) {
      court = createCourt(renderer, surface.drawCourt, frame, makeCanvas, software, groupSkin);
      return false;
    }
    return court.prepare(frame.hero, true);
  }
  function render(frame: CourtFrame, _dx: number, _dz: number, ms: number) {
    court ??= createCourt(renderer, surface.drawCourt, frame, makeCanvas, software, groupSkin);
    court.render(frame, ms, (compact) => {
      const v = begin(software && frame.qualityMode !== '高清'
        ? resolution.software
        : courtBudget(frame.qualityMode, compact));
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
    court ??= createCourt(renderer, surface.drawCourt, frame, makeCanvas, software, groupSkin);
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
  return { software, present, islands, render, celebrate, project, compose, resize, prepare, resetPlayers, dispose };
}

