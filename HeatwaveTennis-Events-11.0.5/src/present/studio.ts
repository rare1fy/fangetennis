import { dressPlayer } from './detail';
import * as T from 'three';
import { names, role, palette } from '../core/data';
import { createPlatform } from '../platform';
import { loadCast } from '../platform/loadCast';
import { downloadModel, enterGame, openReference } from '../platform/studio';
import { Paint, inside, white, lime, ice } from '../ui/paint';
import type { Button, Vec } from '../ui/types';
import { athlete, pose, groundFeet, clipLabels, clipspec, sampleAthlete, type Athlete } from './athletes';
import { createSurface, resolution } from './surface';
import { disposeScenes } from './dispose';
import { choices, loadLooks, lookName, selectedLook, setLook } from './looks';

const platform = createPlatform();
const overlay = platform.makeCanvas(900, 1600);
const g = overlay.getContext('2d');
const surface = createSurface(platform.canvas, overlay, 'viewport');
const scene = new T.Scene();
const camera = new T.OrthographicCamera(-3.05, 3.05, (3.05 * 16) / 9, (-3.05 * 16) / 9, 0.1, 50);
camera.position.set(0, 0.1, 10);
scene.add(new T.HemisphereLight(0xfffaff, 0xffdcf2, 1.54));
for (const [x, y, z, power, color] of [
  [4, 7, 6, 2.06, 0xfff6ee],
  [-3, 4, -5, 2.95, 0x9eefff],
  [-4, 1, 3, 0.58, 0xffeeff],
]) {
  const light = new T.DirectionalLight(color, power);
  light.position.set(x, y, z);
  scene.add(light);
}

const animations = ['', ...clipspec.map((c) => c[0])];
const studioNames = animations.map((n) => clipLabels[n] ?? '标准');
let group = 0;
const models: Athlete[] = [];
const shadow = new T.Mesh(
  new T.PlaneGeometry(3, 0.43),
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 st;void main(){gl_FragColor=vec4(.012,.038,.099,.58*(1.-smoothstep(.02,.5,length(st-.5))));}`,
  }),
);
shadow.position.z = -3;
scene.add(shadow);

let actor: Athlete,
  id = 0,
  animation = 0,
  yaw = 0,
  rotation = false,
  slow = false;
let dirty = true,
  elapsed = 0,
  prev = 0,
  visible = true;
let pressed: Vec | null = null,
  pointer: number | null = null,
  drag: number | null = null;
let targets: Button[] = [];
let held = false,
  scrub = false,
  lastFrame = -1;
function scrubFrame(x: number) {
  const total = clipspec[animation - 1]?.[1];
  if (!total) return;
  held = true;
  const frame = Math.round(T.MathUtils.clamp((x - 166) / 172, 0, 1) * total);
  elapsed = frame / 30;
  dirty = true;
}
function stepFrame(n: number) {
  if (!animation) return;
  held = true;
  const total = clipspec[animation - 1][1];
  elapsed = T.MathUtils.clamp(lastFrame + n, 0, total) / 30;
  dirty = true;
}
function choose(index: number) {
  if (actor) actor.visible = false;
  id = (index + names.length) % names.length;
  actor = models[selectedLook(id)] ??= athlete(id);
  if (!actor.parent) scene.add(actor);
  actor.visible = true;
  elapsed = 0;
  lastFrame = -1;
  dirty = true;
}
function play(index: number) {
  animation = (index + animations.length) % animations.length;
  group = Math.floor(animation / 8);
  held = false;
  lastFrame = -1;
  elapsed = 0;
  dirty = true;
}
function drawUI() {
  const p = new Paint(g, {}, pressed);
  g.clearRect(0, 0, 900, 1600);
  p.rect(0, 0, 900, 139, '#081634');
  p.text('热浪网球', 41, 71, 59, white, 245, 'left', 950, undefined, true);
  p.text('球员模型室', 312, 77, 35, ice, 242, 'left');
  p.button(641, 25, 227, 85, '进入比赛 ›', enterGame, 'lime', 36);
  p.shape(
    [
      [0, 168],
      [359, 168],
      [319, 239],
      [0, 239],
    ],
    '#081634b4',
  );
  p.text(
    '0' + (id + 1) + '   /   ' + actor.name.toUpperCase(),
    39,
    204,
    33,
    ice,
    330,
    'left',
    850,
    undefined,
    true,
  );
  p.text(names[id], 37, 273, 64, white, 170, 'left', 950, '#0c1a38', true);
  p.text(role[id], 205, 282, 32, lime, 102, 'left', 800, '#0c1a38');
  ['正面', '侧面', '背面'].forEach((label, index) => {
    p.button(
      707,
      204 + index * 102,
      154,
      78,
      label,
      () => {
        yaw = (-index * Math.PI) / 2;
        rotation = false;
      },
      !rotation && yaw === (-index * Math.PI) / 2 ? 'lime' : 'blue',
      33,
    );
  });
  const variants = choices(id);
  p.text('拖动旋转', variants.length === 1 ? 450 : 114, 867, 29, white, 165, 'center', 800, '#0c1a38');
  if (variants.length > 1) {
    const step = 680 / variants.length;
    variants.forEach((look, index) =>
      p.button(
        202 + index * step,
        830,
        step - 14,
        65,
        lookName(look),
        () => {
          if (setLook(platform, id, look)) choose(id);
        },
        selectedLook(id) === look ? 'lime' : 'blue',
        32,
      ),
    );
  }
  p.rect(0, 910, 900, 690, '#081634');
  names.forEach((name, index) =>
    p.button(32 + 141 * index, 945, 129, 86, name, () => choose(index), id === index ? 'lime' : 'blue', 34),
  );
  if (animation) {
    p.button(
      32,
      1064,
      106,
      62,
      held ? '播放' : '暂停',
      () => {
        held = !held;
        if (held) elapsed = Math.max(0, lastFrame) / 30;
      },
      held ? 'lime' : 'blue',
      30,
    );
    const total = clipspec[animation - 1][1],
      current = Math.max(0, lastFrame);
    p.text(current + ' / ' + total + ' 帧', 248, 1072, 26, ice, 170);
    p.panel(166, 1103, 172, 12, 6, '#34558a');
    const length = (172 * current) / total;
    if (length > 0) p.panel(166, 1103, length, 12, 6, lime);
    p.circle(166 + length, 1109, 12, white, '#09326a', 3);
  } else {
    p.text('动作预览', 35, 1098, 33, white, 350, 'left', 900);
    p.text('30 FPS', 220, 1098, 25, ice, 133, 'left');
  }
  const pages = Math.ceil(animations.length / 8);
  p.text(group + 1 + ' / ' + pages, 622, 1098, 31, ice, 140);
  for (const step of [-1, 1])
    p.button(
      556 + step * 178,
      1065,
      132,
      64,
      step < 0 ? '上一页' : '下一页',
      () => {
        group = (group + step + pages) % pages;
        dirty = true;
      },
      'blue',
      29,
    );
  studioNames
    .slice(group * 8, group * 8 + 8)
    .forEach((label, index) =>
      p.button(
        32 + (index % 4) * 212,
        1140 + 105 * Math.floor(index / 4),
        199,
        81,
        label,
        () => play(group * 8 + index),
        animation === group * 8 + index ? 'lime' : 'blue',
        34,
      ),
    );
  p.button(
    32,
    1363,
    410,
    81,
    slow ? '恢复正常速度' : '慢放  ×0.35',
    () => {
      slow = !slow;
    },
    slow ? 'lime' : 'purple',
    36,
  );
  p.button(
    458,
    1363,
    410,
    81,
    rotation ? '停止旋转' : '自动旋转',
    () => {
      rotation = !rotation;
    },
    rotation ? 'lime' : 'purple',
    36,
  );
  p.button(32, 1471, 200, 81, '设定三视图', () => openReference(id, true), 'blue', 28);
  p.button(242, 1471, 200, 81, '模型三视图', () => openReference(id), 'blue', 28);
  p.button(458, 1471, 410, 81, '下载 GLB ↓', () => downloadModel(id, actor.name), 'gold', 38);
  targets = p.targets;
}
function animate(now: number) {
  const dt = prev === 0 ? 0 : Math.min(0.08, (now - prev) / 1000);
  prev = now;
  if (visible) {
    if (!held) elapsed += dt * (slow ? 0.35 : 1);
    if (rotation) yaw += dt * 0.74;
    actor.position.set(0, 0, 0);
    actor.rotation.set(0, 0, 0);
    const clip = animations[animation];
    if (clip) {
      const total = clipspec[animation - 1][1],
        length = total / 30;
      const loop = ['Sprint', 'Shuffle', 'Retreat', 'Ready', 'Portrait', 'Victory', 'Defeat'].includes(clip);
      const u = held
        ? Math.min(1, elapsed / length)
        : Math.min(1, (elapsed % (length + (loop ? 0 : 0.52))) / length);
      const current = Math.round(u * total);
      if (lastFrame !== current) dirty = true;
      lastFrame = current;
      sampleAthlete(actor, clip, u, u * length);
    } else {
      pose(actor, elapsed);
      groundFeet(actor);
    }
    actor.rotation.y += yaw;
    // Leave space above the racket for the serve, without changing the pose itself.
    camera.zoom = ['Serve', 'Smash'].includes(clip) ? 0.77 : animation === 0 ? 1.09 : 0.95;
    camera.updateProjectionMatrix();
    surface.begin(resolution.showcase);
    surface.background(palette[id], 0, false);
    dressPlayer(actor);
    surface.renderer.render(scene, camera);
    if (dirty) drawUI();
    surface.compose(dirty);
    dirty = false;
  }
  platform.raf(animate);
}
platform.onResize((...args) => {
  surface.resize(...args);
  dirty = true;
});
platform.onActive((active) => {
  visible = active;
  dirty = true;
  prev = 0;
});
platform.onKey((event, key) => {
  if (!actor || event !== 'down') return;
  if (key === ',' || key === '.') stepFrame(key === ',' ? -1 : 1);
  if (key === 'p' || key === 'P') {
    if (animation) {
      held = !held;
      if (held) elapsed = Math.max(0, lastFrame) / 30;
      dirty = true;
    }
  }
  if (key === 'ArrowLeft') choose(id - 1);
  if (key === 'ArrowRight') choose(id + 1);
  if (key === 'ArrowUp') play(animation - 1);
  if (key === 'ArrowDown') play(animation + 1);
  if (key === ' ') {
    rotation = !rotation;
    dirty = true;
  }
});
platform.onPointer((event, x, y, key) => {
  if (event === 'down' && pointer === null) {
    pointer = key;
    pressed = [x, y];
    if (animation && x >= 149 && x <= 365 && y >= 1046 && y < 1136) {
      scrub = true;
      scrubFrame(x);
    } else if (y > 140 && y < 910 && !targets.some((t) => inside(t, x, y))) {
      drag = x;
      rotation = false;
    }
    dirty = true;
  }
  if (pointer !== key) return;
  if (event === 'move' && scrub) scrubFrame(x);
  if (event === 'move' && drag !== null) {
    yaw += (x - drag) * 0.014;
    drag = x;
    dirty = true;
  }
  if (event === 'up' || event === 'cancel') {
    if (event === 'up' && scrub) scrubFrame(x);
    if (event === 'up' && pressed !== null && drag === null && !scrub) {
      const start = pressed;
      targets.find((t) => inside(t, ...start) && inside(t, x, y))?.tap();
    }
    scrub = false;
    drag = null;
    pointer = null;
    pressed = null;
    dirty = true;
  }
});
async function startStudio() {
  loadLooks(platform);
  await loadCast();
  choose(0);
  platform.raf(animate);
}
void startStudio();
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    platform.dispose();
    disposeScenes(scene);
    surface.dispose();
  });
