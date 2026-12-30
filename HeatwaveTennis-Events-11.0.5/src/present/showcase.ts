import { supportShoulders } from './limbIK';
import { dressPlayer } from './detail';
import * as T from 'three';
import { athlete, sampleAthlete, type Athlete } from './athletes';
import { disposeScenes } from './dispose';

export function playerLights(scene: T.Scene) {
  scene.add(new T.HemisphereLight(0xfffaff, 0xffdbf4, 1.52));
  for (const [x, y, z, p, c] of [
    [-4, 7, 5, 2.1, 0xfff3e2],
    [4, 4, -4, 3.5, 0xafeaff],
    [3, 1, 4, 0.57, 0xffeeff],
  ]) {
    const l = new T.DirectionalLight(c, p);
    l.position.set(x, y, z);
    scene.add(l);
  }
}

export type PresentPlayer = (
  id: number,
  pose: 'Portrait' | 'Victory' | 'Defeat' | 'Pick',
  ms: number,
  offsetX: number,
  offsetY: number,
  sheet?: CanvasImageSource,
  portraitHeight?: number,
  defeated?: boolean,
  honor?: number,
) => void;

export function createShowcase(renderer: T.WebGLRenderer) {
  const scene = new T.Scene(),
    models: Athlete[] = [];
  const camera = new T.OrthographicCamera(0, 900, 1600, 0, 1, 10000);
  camera.position.z = 5000;
  playerLights(scene);
  let current: Athlete;
  const draw: PresentPlayer = (id, pose, ms, offsetX, offsetY) => {
    if (current) current.visible = false;
    current = models[id] ??= athlete(id);
    if (!current.parent) scene.add(current);
    current.visible = true;
    const pick = pose === 'Pick',
      home = pick || pose === 'Portrait',
      win = pose === 'Victory',
      sec = ms * 0.001;
    const u = (sec / (home ? 2.45 : win ? 1.23 : 2.57)) % 1;
    current.scale.setScalar(1);
    sampleAthlete(current, pick ? 'Portrait' : pose, u, sec);
    const scale = (pick ? 136 : home ? 248 : win ? 215 : 221) * (id === 2 ? 0.92 : 1);
    current.scale.setScalar(scale);
    current.position.multiplyScalar(scale);
    current.position.x += (pick ? 271 : home ? 503 : win ? 507 : 514) + offsetX;
    current.position.y += 1600 - (pick ? 846 : home ? 1234 : 1124) - offsetY;
    if (home) {
      const blink = T.MathUtils.smoothstep(Math.abs(((sec + id * 0.26) % 3.61) - 3.35), 0.013, 0.112);
      current.parts.EyeL.scale.y = current.parts.EyeR.scale.y = 0.064 + 0.936 * blink;
      current.rotation.y += (pick ? 0.225 : 0.105) * Math.sin(sec * 1.72) + (pick ? 0.16 : 0);
      current.parts.ArmL.rotation.z +=
        (pick ? 0.17 : 0.43) *
        Math.pow(Math.max(0, Math.cos(sec * 1.41)), 4) *
        (1 + 0.4 * Math.sin(sec * 12));
    }
    supportShoulders(current);
    dressPlayer(current);
    renderer.render(scene, camera);
  };
  return { draw, dispose: () => disposeScenes(scene) };
}
