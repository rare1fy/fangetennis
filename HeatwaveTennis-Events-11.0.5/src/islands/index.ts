import * as T from "three";
import { islandPoint, stagePoint, type IslandView } from "./layout";
import { toyMaterial, Parts, copyShape, type Animation } from "./model";
import { makeIsland } from "./landmarks";
import { boat, cay, ocean, surf, coastWave, ripple, spray } from "./sea";
import { localWeather, atmosphere, cloudInstance } from "./weather";
import { disposeScenes } from "../present/dispose";
export * from "./layout";

// Oblique orthographic camera. One horizontal world unit is one UI design unit.
const S = 0.585,
  C = Math.sqrt(1 - S * S);
function route(stage: boolean, mat: T.Material) {
  const b = new Parts(),
    point = stage ? stagePoint : islandPoint;
  const dome = new T.SphereGeometry(
    1,
    9,
    3,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.67,
  ).scale(9, 8, 9);
  for (let k = 0; k < (stage ? 9 : 5); k++) {
    const a = point(k, 0),
      end = point(k + 1, 0),
      span = stage ? 0 : -55;
    const path = new T.CubicBezierCurve(
      new T.Vector2(a.x, a.y + span),
      new T.Vector2(a.x, a.y + span - (stage ? 124 : 236)),
      new T.Vector2(end.x, end.y + span + (stage ? 124 : 236)),
      new T.Vector2(end.x, end.y + span),
    );
    const n = Math.round(path.getLength() / (stage ? 29 : 26));
    for (let j = 0; j < n; j++) {
      const p = path.getPointAt(j / n);
      // A shallow dome on the water keeps the trail under 5k triangles even on long routes.
      b.piece(copyShape(dome), 0xffffff, p.x, 5, p.y / S, undefined, 0.41);
    }
  }
  return b.mesh(mat);
}
export function level(mat: T.Material, type: number) {
  const b = new Parts(),
    tint = [0x2487db, 0x40df15, 0xffbc02][type];
  b.lathe(
    tint,
    [
      [0, 0],
      [75, 0],
      [82, 5],
      [83, 12],
      [83, 24],
      [82, 30],
      [78, 34],
      [71, 36],
      [0, 36],
    ],
    0,
    0,
    0,
    36,
  );
  b.lathe(
    [0x86caff, 0xa7ff4c, 0xffeb38][type],
    [
      [83, 19],
      [84, 21],
      [84, 24],
      [82, 27],
    ],
    0,
    0,
    0,
    36,
  );
  b.lathe(
    0xffffff,
    [
      [82, 28],
      [81, 32],
      [78, 35],
      [74, 36],
      [70, 36],
    ],
    0,
    0,
    0,
    36,
    0.74,
  );
  b.piece(
    new T.CylinderGeometry(71, 74, 3, 44),
    [0x65aff9, 0x46ec20, 0xffda17][type],
    0,
    36,
    0,
    undefined,
    -2,
  );
  return b.mesh(mat);
}
export function laurel(mat: T.Material) {
  const leaves = new Parts();
  for (const sign of [-1, 1]) {
    const side = sign * 78;
    leaves.line(
      0xffb90b,
      [
        [side, 26, 40],
        [side * 1.3, 44, 13],
        [side * 1.24, 69, -11],
      ],
      3.4,
      8,
    );
    for (let n = 0; n < 3; n++) {
      const x = side + sign * (n === 0 ? 13 : 23),
        y = 30 + n * 14,
        z = 28 - n * 14;
      leaves.sphere(0xffb20a, x + sign * 8, y, z, 18, 6, 7, [
        0,
        0,
        sign * (n * 0.24 + 0.2),
      ]);
      if (n !== 2)
        leaves.sphere(0xffd335, x - sign * 6, y + 7, z, 6, 14, 6, [
          0,
          0,
          sign * 0.39,
        ]);
    }
  }
  return leaves.mesh(mat);
}
export function createIslandScene(renderer: T.WebGLRenderer) {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-450, 450, 0, -1600, 1, 36000);
  camera.position.set(450, S * 16000, C * 16000);
  camera.lookAt(450, 0, 0);
  camera.updateMatrixWorld();
  const frustum = new T.Frustum(),
    projection = new T.Matrix4();
  const mat = toyMaterial(),
    sea = ocean(),
    foam = surf();
  const chart = new T.Group(),
    levels = new T.Group(),
    decor = new T.Group();
  scene.add(sea.plane, chart, levels, decor);
  const boatMotions: Animation[] = [];
  const regularRoute = route(false, mat);
  chart.add(regularRoute);
  // Fixed two-island route, with the boat running along the same S-bend as the waypoints.
  const cruisePath = new T.CatmullRomCurve3(
    [
      [338, 1092],
      [483, 1035],
      [576, 930],
      [459, 833],
      [301, 752],
      [321, 670],
      [456, 610],
    ].map(([x, y]) => new T.Vector3(x, 4, y / S)),
  );
  const dots = new Parts();
  for (const p of cruisePath.getSpacedPoints(27))
    dots.sphere(0xffffff, p.x, p.y, p.z, 10, 7, 11, undefined, 0.7);
  const cruiseRoute = dots.mesh(mat);
  chart.add(cruiseRoute);
  const posters = new Map<CanvasImageSource, T.Texture>();
  let wasSailing = false,
    embarkedAt = 0;
  function backdrop(source?: CanvasImageSource) {
    if (!source) {
      scene.background = null;
      return;
    }
    let texture = posters.get(source);
    if (!texture) {
      texture = new T.Texture(source as HTMLImageElement);
      texture.colorSpace = T.SRGBColorSpace;
      texture.generateMipmaps = false;
      texture.minFilter = T.LinearFilter;
      texture.needsUpdate = true;
      posters.set(source, texture);
    }
    scene.background = texture;
  }
  const stageRoute = route(true, mat);
  levels.add(stageRoute);
  function waterline(g: T.Object3D, x: number, y: number, r: number) {
    const f = foam.clone();
    f.position.set(x, 0.3, y / S);
    f.scale.setScalar(r);
    g.add(f);
    return f;
  }
  const islands = Array.from({ length: 7 }, (_, i) => {
    const group = new T.Group();
    const wave = coastWave(i, foam);
    const mist = cloudInstance(0, 1, 1);
    scene.add(group, wave);
    return {
      wave,
      group,
      mist,
      updates: undefined as Animation[] | undefined,
      lastTime: NaN,
    };
  });
  const pads = [0, 1, 2].map((i) => level(mat, i));
  const nodes = Array.from({ length: 10 }, (_, i) => {
    const { x, y } = stagePoint(i, 0),
      pad = pads[0].clone();
    levels.add(pad);
    const wave = waterline(levels, x, y + 30, 116);
    pad.position.set(x, 0, (y + 30) / S);
    return { wave, pad };
  });
  nodes[9].pad.add(laurel(mat));
  const summit = stagePoint(9, 0);
  nodes[9].pad.position.set(summit.x, 52, (summit.y + 73) / S);
  const sand = cay(mat),
    boatA = boat(mat, true),
    speed = boat(mat),
    stageSpeed = speed.clone();
  let boatLook: string | undefined;
  const wake = spray(),
    wakeB = wake.clone(),
    ring = ripple();
  speed.add(wake);
  stageSpeed.add(wakeB);
  chart.add(speed);
  levels.add(stageSpeed);
  scene.add(ring);
  const atmosphereStart = scene.children.length;
  const sky = atmosphere(
    scene,
    mat,
    islands.map(({ mist }) => mist),
  );
  const air = scene.children.slice(atmosphereStart);
  for (const [x, y, factor] of [
    [79, 722, 0.82],
    [796, 1152, 0.79],
    [800, 256, 0.8],
    [91, 31, 0.7],
    [67, -665, 0.85],
    [796, -540, 0.69],
    [-286, 464, 1.18],
    [1290, 947, 1.17],
    [1340, -174, 0.95],
    [-463, -416, 0.93],
  ]) {
    const mini = sand.clone();
    mini.scale.setScalar(factor);
    mini.position.set(x, 0, y / S);
    decor.add(mini);
    waterline(decor, x, y, 88 * factor);
  }
  for (const [x, y, r] of [
    [821, 440, -0.95],
    [110, 957, 0.83],
    [94, -157, -0.54],
    [277, -934, 0.87],
  ]) {
    const boat = boatA.clone();
    boat.position.set(x, 0, y / S);
    boat.scale.setScalar(0.78);
    boat.rotation.y = r;
    decor.add(boat);
    boatMotions.push((t) => {
      boat.position.x = x - 14 * Math.sin(t * 0.32 + x) * r;
      boat.position.z = y / S - 19 * Math.sin(t * 0.32 + x);
      boat.rotation.z = 0.06 * Math.sin(t * 2 + y);
    });
  }
  const streaks = new Parts();
  for (const [x, y] of [
    [54, 194],
    [812, 606],
    [548, 1255],
    [42, 538],
    [680, 108],
    [419, -78],
    [52, -526],
    [786, -291],
    [412, -781],
    [191, -820],
    [62, 1347],
    [938, 382],
    [1097, 677],
    [-184, 894],
  ]) {
    streaks.line(
      0xcffffe,
      [
        [x, 2, y / S],
        [x + 17, 2, y / S - 5],
        [x + 40, 2, y / S + 1],
        [x + 58, 2, y / S - 4],
      ],
      2.7,
      14,
      0.7,
    );
  }
  const waves = streaks.mesh(mat);
  decor.add(waves);
  const size = new T.Vector2(),
    v = new T.Vector4();
  const sail = {
    from: new T.Vector2(),
    to: new T.Vector2(),
    pos: new T.Vector2(),
    direction: 0,
    since: -1e4,
  };
  let wasStage = false,
    lastNow = -1e5,
    wasAdvanced = false,
    lastProgress = -1,
    entry = -1e4,
    unlock = -1e4,
    unlockedIsland = -1;
  let lastSelection = -1,
    lastIsland = -1;
  let skyTime = NaN,
    skyScroll = NaN,
    boatTime = NaN;
  const skyProjection = new T.Matrix4();
  const smooth = (n: number) => {
    const u = Math.min(1, Math.max(0, n));
    return u * u * (3 - 2 * u);
  };
  function dock(stage: boolean, selected: number) {
    const { x, y } = stage ? stagePoint(selected, 0) : islandPoint(selected, 0);
    const sign = x < (stage ? 284 : 450) ? -1 : 1;
    return new T.Vector2(
      x - sign * (stage ? (selected === 9 ? 236 : 166) : 200),
      y + (stage ? 22 : 84),
    );
  }
  function draw(state: IslandView) {
    if (boatLook !== state.boat) {
      boatLook = state.boat;
      const updated = boat(mat, false, boatLook);
      speed.geometry.dispose();
      speed.geometry = stageSpeed.geometry = updated.geometry;
    }
    const { island, stage, scroll, cleared, sailing = false, poster } = state;
    backdrop(poster);
    sea.plane.visible = !poster;
    for (const prop of air) prop.visible = !poster;
    regularRoute.visible = !sailing;
    cruiseRoute.visible = sailing;
    const t = state.motion ? state.now * 0.001 : 0;
    const now = state.now * 0.001,
      progress = state.progress ?? 6;
    const selected = stage ? (state.selected ?? Math.min(9, cleared)) : island;
    const reset = now < lastNow || now - lastNow > 1.35;
    const entering =
      wasStage !== stage || reset || (stage && lastIsland !== island);
    const promoted =
      state.advanced && (!wasAdvanced || entering || lastProgress !== progress);
    const mistChanged =
      entering ||
      promoted ||
      lastProgress !== progress ||
      wasSailing !== sailing;
    if (entering) entry = now;
    if (promoted || (!stage && lastProgress >= 0 && progress > lastProgress)) {
      unlock = now;
      unlockedIsland = stage ? island : Math.min(progress, 5);
    }
    if (entering || promoted || lastSelection !== selected) {
      const target = dock(stage, selected);
      if (promoted && selected > 0) {
        sail.from.copy(dock(stage, selected - 1));
      } else if (entering) {
        sail.from.copy(target);
        sail.from.y += stage ? 205 : 139;
        sail.from.x += (450 - target.x) * 0.14;
      } else sail.from.copy(sail.pos);
      sail.to.copy(target);
      sail.since = now;
    }
    wasStage = stage;
    lastNow = now;
    wasAdvanced = !!state.advanced;
    lastIsland = island;
    lastSelection = selected;
    lastProgress = progress;
    const advance = state.motion ? smooth((now - sail.since) / 0.82) : 1;
    const fade = state.motion ? smooth((now - entry) / 0.59) : 1;
    const win = state.motion ? 1 - smooth((now - unlock) / 1.55) : 0;
    const destination = stage && state.champion ? 6 : island;
    const travel = sail.to.distanceTo(sail.from);
    sail.pos.lerpVectors(sail.from, sail.to, advance);
    const arch =
      Math.min(78, travel * 0.16) *
      Math.sin(advance * Math.PI) *
      (sail.to.x < 450 ? -1 : 1);
    sail.pos.x += arch;
    const sailboat = stage ? stageSpeed : speed;

    const point = stage ? stagePoint(selected, 0) : islandPoint(selected, 0);
    const heading = Math.atan2(
      sail.from.x - sail.to.x,
      (sail.from.y - sail.to.y) / S,
    );
    const headingEnd = Math.atan2(
      sail.to.x - point.x,
      (sail.to.y - point.y) / S,
    );
    const delta = headingEnd - heading;
    sail.direction =
      heading +
      Math.atan2(Math.sin(delta), Math.cos(delta)) *
        smooth(advance * 1.7 - 0.7);
    sailboat.position.set(
      sail.pos.x + 4 * Math.cos(t * 1.52),
      1.5 * Math.sin(t * 2.6),
      (sail.pos.y + 4 * Math.sin(t * 1.3)) / S,
    );
    sailboat.rotation.y = sail.direction + 0.047 * Math.sin(t * 1.5);
    sailboat.rotation.z = 0.05 * Math.sin(t * 2.8) + arch * 0.0018;
    if (sailing && !wasSailing) embarkedAt = now;
    wasSailing = sailing;
    speed.scale.setScalar(sailing ? 1.52 : 1);
    if (sailing) {
      const u = state.motion ? smooth((now - embarkedAt) / 1.6) : 1;
      const ratio = 0.12 + u * 0.43;
      const pos = cruisePath.getPointAt(ratio);
      speed.position.set(pos.x, pos.y + 9 + 2 * Math.sin(t * 3), pos.z);
      const dir = cruisePath.getTangentAt(ratio);
      const heading = Math.atan2(-dir.x, -dir.z);
      speed.rotation.y =
        heading +
        Math.atan2(Math.sin(-0.96 - heading), Math.cos(-0.96 - heading)) *
          smooth((u - 0.66) / 0.34);
    }
    const power = sailing ? 0.88 : Math.sin(Math.PI * advance);
    wake.material.uniforms.t.value = t;
    wake.material.uniforms.power.value = power;
    wake.scale.z = wakeB.scale.z = 0.63 + power * 0.69;
    ring.position.set(point.x, 2.1, (point.y + (stage ? 30 : -55)) / S);
    ring.scale.setScalar((stage ? 164 : 349) * (1 + win * 0.17));
    if (sailing) ring.position.set(612, 2.1, 610 / S);
    ring.material.uniforms.t.value = t;
    ring.material.uniforms.burst.value = win;
    // Gently push through the sea when opening a gym. Keep the active tile fixed under UI text.
    const approach = stage ? 0.16 * (1 - fade) : 0;
    renderer.getViewport(v);
    renderer.getSize(size);
    camera.left = -450 - (v.x * 900) / v.z;
    camera.right = camera.left + (size.x * 900) / v.z;
    camera.top = scroll + ((size.y - v.y - v.w) * 1600) / v.w;
    camera.bottom = camera.top - (size.y * 1600) / v.w;
    if (approach > 0) {
      const cx = point.x - 450,
        cy = -point.y;
      camera.left += (camera.left - cx) * approach;
      camera.right += (camera.right - cx) * approach;
      camera.top += (camera.top - cy) * approach;
      camera.bottom += (camera.bottom - cy) * approach;
    }
    stageRoute.scale.setScalar(1 + approach);
    stageRoute.position.set(-point.x * approach, 0, (-point.y * approach) / S);
    camera.updateProjectionMatrix();
    chart.visible = !stage;
    decor.visible = !sailing;
    levels.visible = stage;
    sea.uniforms.stage.value = +stage;
    sea.uniforms.t.value = t;
    sea.uniforms.scroll.value = scroll;
    foam.material.uniforms.t.value = t;

    waves.position.x = Math.sin(t * 0.83) * 7;
    // Reuse the animated destination model behind the last node of each route.
    for (let i = 0; i < islands.length; i++) {
      const node = islands[i];
      const { group, wave, mist } = node;
      group.visible = wave.visible = sailing
        ? i === island || i === state.sailingFrom
        : stage
          ? i === destination
          : i < 6;
      const reveal = !stage && unlockedIsland === i ? win : 0;
      mist.visible =
        !sailing && !stage && i < 6 && (i > progress || reveal > 0);
      if (!group.visible) continue;
      const { x, y } = sailing
        ? i === island
          ? { x: 612, y: 661 }
          : { x: 219, y: 1117 }
        : stage
          ? summit
          : islandPoint(i, 0);
      const factor =
        (sailing
          ? i === island
            ? 1.06
            : 0.91
          : stage
            ? 1.24
            : i === island
              ? 1.06
              : 0.95) *
        (1 + 0.042 * Math.sin(Math.PI * reveal));
      // Camera-space height above the waterline is C * worldY - S * worldZ.
      // Keep a margin around the tallest tower, drifting particles and foam,
      // including the zoomed-out gym entrance and extra-wide viewports.
      const waterY = y + (y - point.y) * approach - (stage ? 126 : 55);
      if (
        -waterY - 250 * factor > camera.top ||
        -waterY + 500 * factor < camera.bottom
      ) {
        group.visible = wave.visible = mist.visible = false;
        continue;
      }
      if (!node.updates) {
        // Bake once in model space, before the first placement on either map.
        node.updates = makeIsland(i, mat, group).updates;
        localWeather(group, i, node.updates);
      }
      if (node.lastTime !== t) {
        for (const animate of node.updates) animate(t);
        node.lastTime = t;
      }
      group.position.set(x + (x - point.x) * approach, 0, waterY / S);
      wave.position.set(group.position.x, 0.3, group.position.z);
      group.scale.setScalar(factor);
      if (sailing) group.scale.y *= 0.83;
      wave.scale.setScalar(factor * (232 + 4 * Math.sin(2.6 * t + i)));
      if (mist.visible) {
        const r = i > progress ? 1 : reveal;
        mist.position.set(
          x +
            (i % 2 === 1 ? 1 : -1) * (101 + 163 * (1 - r)) +
            Math.sin(0.48 * t + i) * 14,
          316,
          (y - 125 + 316 * C + Math.cos(t * 0.78 + i) * 6) / S,
        );
        mist.scale.set(1.16, 0.82, 1.08);
        mist.alpha = 0.79 * r;
      }
    }
    if (poster) {
      skyTime = NaN;
    } else {
      const cameraChanged = !skyProjection.equals(camera.projectionMatrix);
      if (cameraChanged) {
        frustum.setFromProjectionMatrix(
          projection.multiplyMatrices(
            camera.projectionMatrix,
            camera.matrixWorldInverse,
          ),
        );
        skyProjection.copy(camera.projectionMatrix);
      }
      if (
        cameraChanged ||
        mistChanged ||
        skyTime !== t ||
        skyScroll !== scroll
      ) {
        sky(t, scroll, frustum);
        skyTime = t;
        skyScroll = scroll;
      }
    }
    if (!sailing && boatTime !== t) {
      for (const animate of boatMotions) animate(t);
      boatTime = t;
    }
    if (stage) {
      nodes.forEach(({ wave, pad }, i) => {
        const active =
          i === selected && (cleared < 10 || state.selected !== undefined);
        pad.geometry = pads[active ? 2 : i < cleared ? 1 : 0].geometry;
        const scale = active
          ? 1.21 + win * 0.09 * Math.sin((now - unlock) * 10)
          : 1;
        if (approach > 0) {
          const q = stagePoint(i, 0);
          pad.position.x = q.x + (q.x - point.x) * approach;
          pad.position.z =
            (q.y + (i === 9 ? 73 : 30) + (q.y - point.y) * approach) / S;
          wave.position.set(
            pad.position.x,
            0.3,
            (q.y + 30 + (q.y - point.y) * approach) / S,
          );
        } else {
          const q = stagePoint(i, 0);
          pad.position.x = wave.position.x = q.x;
          pad.position.z = (q.y + (i === 9 ? 73 : 30)) / S;
          wave.position.z = (q.y + 30) / S;
        }
        pad.scale.set(scale, 1, scale);
        wave.scale.setScalar((116 + 2 * Math.sin(3 * t + i)) * scale);
      });
    }
    renderer.setViewport(0, 0, size.x, size.y);
    renderer.setScissor(0, 0, size.x, size.y);
    renderer.render(scene, camera);
  }
  return {
    draw,
    dispose() {
      for (const texture of posters.values()) texture.dispose();
      posters.clear();
      disposeScenes(scene, ...pads);
    },
  };
}
