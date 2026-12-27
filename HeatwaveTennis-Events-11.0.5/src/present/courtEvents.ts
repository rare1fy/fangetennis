import * as T from "three";
import { bananaPeel } from "./peel";
import {
  crowdTurns,
  gullSpan,
  inWave,
  peelFall,
  slipTime,
  tideCenter,
  tideEdge,
  tideMiddle,
  tideOpen,
  vortexWind,
} from "../core/courtRules";
import type { CourtFrame } from "./state";
import { clamp } from "./motion";

const { sin, cos, PI } = Math,
  tau = PI * 2;
const sat = (t: number) => clamp(t, 0, 1);

// One dynamic, depth-tested mesh for the current event. No canvas icons or per-particle meshes.
export function courtEvents(scene: T.Scene) {
  const skin = bananaPeel(),
    peels = [skin, skin.clone()];
  scene.add(...peels);
  const geom = new T.BufferGeometry();
  const pos = new T.Float32BufferAttribute(new Float32Array(1800 * 3), 3).setUsage(
    T.DynamicDrawUsage,
  );
  const rgba = new T.Float32BufferAttribute(new Float32Array(1800 * 4), 4).setUsage(
    T.DynamicDrawUsage,
  );
  geom.setAttribute("position", pos);
  geom.setAttribute("color", rgba);
  const material = new T.MeshBasicMaterial({
    transparent: true,
    vertexColors: true,
    depthWrite: false,
    depthTest: true,
    side: T.DoubleSide,
    toneMapped: false,
  });
  material.forceSinglePass = true;
  const fx = new T.Mesh(geom, material);
  fx.name = "Court event";
  fx.frustumCulled = false;
  fx.renderOrder = -2;
  scene.add(fx);
  const colors = new Map<number, T.Color>();
  let count = 0;
  function vertex(x: number, y: number, z: number, hex: number, alpha: number) {
    let c = colors.get(hex);
    if (!c) {
      c = new T.Color(hex);
      colors.set(hex, c);
    }
    pos.setXYZ(count, x, y, z);
    rgba.setXYZW(count++, c.r, c.g, c.b, alpha);
  }
  function strip(
    x: number,
    y: number,
    z: number,
    X: number,
    Y: number,
    Z: number,
    dx: number,
    dy: number,
    dz: number,
    c: number,
    a: number,
    end = a,
  ) {
    vertex(x - dx, y - dy, z - dz, c, a);
    vertex(x + dx, y + dy, z + dz, c, a);
    vertex(X - dx, Y - dy, Z - dz, c, end);
    vertex(X - dx, Y - dy, Z - dz, c, end);
    vertex(x + dx, y + dy, z + dz, c, a);
    vertex(X + dx, Y + dy, Z + dz, c, end);
  }
  function ring(
    x: number,
    y: number,
    z: number,
    r: number,
    w: number,
    c: number,
    a: number,
    n = 28,
  ) {
    for (let j = 0; j < n; j++) {
      const u = (tau * j) / n,
        v = (tau * (j + 1)) / n;
      const ax = cos(u),
        az = sin(u),
        bx = cos(v),
        bz = sin(v);
      vertex(x + ax * r, y, z + az * r, c, a);
      vertex(x + bx * r, y, z + bz * r, c, a);
      vertex(x + ax * (r - w), y, z + az * (r - w), c, a);
      if (w === r) continue;
      vertex(x + ax * (r - w), y, z + az * (r - w), c, a);
      vertex(x + bx * r, y, z + bz * r, c, a);
      vertex(x + bx * (r - w), y, z + bz * (r - w), c, a);
    }
  }

  return (s: CourtFrame) => {
    const id = s.eventId,
      p = s.ball,
      live = s.phase === "live";
    fx.visible = peels[0].visible = peels[1].visible = false;
    if (s.training >= 0 || id < 0 || (!live && s.phase !== "ready")) return;
    const t = s.motionOK ? s.time : 0;
    count = 0;
    if (id === 8) {
      // The two ceramic ends delimit the active seven metres of tape.
      const age = s.time - (p.netAt ?? -10),
        pulse = 1 - sat(age / 0.29);
      for (const side of [-1, 1]) {
        const x = side * 3.5;
        strip(x, 0.1, 0.1, x, 1.39, 0.1, 0.085, 0, 0, 0x143765, 1);
        strip(x, 0.22, 0.12, x, 1.42, 0.12, 0.044, 0, 0, 0x62fcff, 1);
        strip(x, 1.14, 0.13, x, 1.45, 0.13, 0.125, 0, 0, 0xffdb42, 0.98);
      }
      strip(-3.5, 1.21, 0.09, 3.5, 1.21, 0.09, 0, 0.1, 0, 0x385aff, 0.8);
      const tick = Math.floor(t * 13);
      for (let row = 0; row < 2; row++) {
        const level = row ? 0.63 : 1.31;
        let y = level;
        for (let j = 0; j < 32; j++) {
          const x = -3.5 + (7 * j) / 32,
            X = x + 7 / 32;
          const Y =
            j === 31
              ? level
              : level +
                (0.14 + 0.14 * pulse) * sin((j + 1) * 16.3 + tick * 5.7 + row * 3.1) +
                0.12 * sin(j * j * 2.9 + tick * 0.66 + row) +
                0.055 * sin(t * 10 - x * 4);
          strip(x, y, 0.13, X, Y, 0.13, 0, 0.105, 0, 0x1978ff, 0.49);
          strip(x, y, 0.14, X, Y, 0.14, 0, 0.053, 0, 0x39eaff, 0.96);
          strip(x, y, 0.15, X, Y, 0.15, 0, 0.022, 0, row ? 0xe8ffff : 0xfffbae, 1);
          if (j % 6 === 2)
            strip(x, y, 0.13, X + 0.14, Y + 0.34, 0.13, 0.035, 0, 0, 0xbdffff, 0.94, 0);
          if (row === 0 && (j + tick) % 8 === 0) {
            strip(x - 0.12, y, 0.16, X, Y, 0.16, 0, 0.088, 0, 0xfff530, 0.38, 0.88);
            strip(x, y, 0.17, X, Y, 0.17, 0, 0.031, 0, 0xffffdc, 1);
          }
          y = Y;
        }
      }
      if (pulse > 0 && !p.split) {
        const x = p.netX;
        for (let i = 0; i < 10; i++) {
          const a = i * 2.4,
            r = (1 - pulse) * 1.9 + 0.14;
          strip(
            x + r * cos(a),
            1.32 + r * sin(a),
            0.18,
            x + r * 1.6 * cos(a),
            1.32 + r * 1.6 * sin(a),
            0.18,
            -sin(a) * 0.042,
            cos(a) * 0.042,
            0,
            i % 2 ? 0xffed6f : 0x8effff,
            pulse,
            0,
          );
        }
        if (!p.bounced && !p.hidden)
          for (let i = -1; i <= 1; i += 2) {
            for (let j = 0; j < 6; j++) {
              const f = j / 6,
                h = (j + 1) / 6;
              const ax = x + (p.x - x) * f + i * (0.21 + 0.14 * sin(j * 13 + tick));
              const bx = x + (p.x - x) * h + i * (0.21 + 0.14 * sin((j + 1) * 13 + tick));
              strip(
                ax,
                1.28 + (p.h - 1.28) * f,
                p.z * f,
                bx,
                1.28 + (p.h - 1.28) * h,
                p.z * h,
                0.045,
                0,
                0,
                i > 0 ? 0x90ffff : 0xffed54,
                pulse,
              );
            }
          }
      }
    }
    if (id === 5)
      for (let k = 0; k < 2; k++) {
        const b = s.growth[k].peel;
        const skid = sat(((s.growth[k].slide10 || 0) - s.time) / slipTime);
        if (skid > 0) {
          const x = k ? s.ai : s.x;
          const z = k ? -s.aiZ : s.z;
          const dir = s.growth[k].dir10 || 1;
          const tail = x - dir * 2.1 * (1 - skid * skid);
          for (const side of [-1, 1]) {
            strip(
              tail,
              0.04,
              z + side * 0.31,
              x,
              0.04,
              z + side * 0.17,
              0,
              0,
              0.083,
              0xffdb25,
              0,
              Math.sqrt(skid),
            );
            strip(
              tail,
              0.042,
              z + side * 0.31,
              x,
              0.042,
              z + side * 0.17,
              0,
              0,
              0.035,
              0xfffee1,
              0,
              Math.sqrt(skid),
            );
          }
          ring(x, 0.038, z, 0.49 + skid * 0.22, 0.083, 0xffed68, skid, 18);
        }
        if (!b) continue;
        const model = peels[k],
          side = k ? -1 : 1;
        const u = sat((b.at - s.time) / peelFall),
          landed = sat((s.time - b.at) / 0.24);
        const spin = s.motionOK ? u : 0;
        const from = s.ball.viewer106 === -1 ? -1 : 1;
        const x = b.x + (side * 8.67 - b.x) * u,
          z = side * (b.z + 1.6 * u);
        model.visible = true;
        model.position.set(x, 0.025 + 4.3 * sin(PI * u) + u * 1.62, z);
        model.rotation.set(
          spin * 5.8,
          side * 0.41 + spin * 9 + (from < 0 ? PI : 0),
          spin * 4.7,
        );
        const squash = sin(PI * landed);
        model.scale.set(1.12 + 0.18 * squash, 1.12 - 0.42 * squash, 1.12 + 0.18 * squash);
        ring(b.x, 0.026, side * b.z, 0.71, 0.71, 0x501912, 0.31 * (1 - u), 18);
        ring(b.x, 0.038, side * b.z, 1, 0.089, 0xffe257, 0.76 + 0.18 * sin(t * 8));
        if (u > 0) ring(b.x, 0.04, side * b.z, 1 + u, 0.052, 0xfffedc, 0.82 * (1 - u));
      }
    if (id === 7) {
      // The boosted lane is ground geometry, never a translucent layer over the athletes.
      const active = tideOpen(s.time),
        middle = tideMiddle(s.time),
        boundary = middle ? tideCenter : tideEdge;
      for (const side of [-1, 1]) {
        const inside = middle ? -side : side;
        const edge = (z: number) =>
          side *
          (boundary +
            (active ? 0.057 * sin(z * 2.5 + t * 4) + 0.036 * cos(z * 4 - t * 3) : 0));
        for (let j = 0; j < 44; j++) {
          const z = -11 + j * 0.5,
            a = edge(z),
            b = edge(z + 0.5),
            out = middle ? 0 : side * 7.55;
          if (!active) {
            // Dashed amber guides only. Never show the water until it actually boosts.
            if (j % 2 === 0)
              strip(a, 0.027, z, b, 0.027, z + 0.63, 0.082, 0, 0, 0xffe15a, 0.91);
            if (j % 6 === 1)
              for (const sign of [-1, 1])
                strip(
                  a + inside * 0.19,
                  0.029,
                  z + sign * 0.48,
                  b + inside * 0.65,
                  0.029,
                  z,
                  0.1,
                  0,
                  0,
                  0xfff2a2,
                  0.7 + 0.24 * sin(t * 8),
                );
            continue;
          }
          vertex(a, 0.021, z, 0x15cbfc, 0.24);
          vertex(out, 0.021, z, 0x008be9, 0.77);
          vertex(b, 0.021, z + 0.5, 0x15cbfc, 0.24);
          vertex(b, 0.021, z + 0.5, 0x15cbfc, 0.24);
          vertex(out, 0.021, z, 0x008be9, 0.77);
          vertex(out, 0.021, z + 0.5, 0x008be9, 0.77);
          strip(a, 0.024, z, b, 0.024, z + 0.5, 0.047, 0, 0, 0xa7fcff, 0.82);
          if (j % 3 === 0)
            strip(
              a + inside * 0.18,
              0.025,
              z,
              b + inside * 0.22,
              0.025,
              z + 0.39,
              0.055,
              0,
              0,
              0xffffff,
              0.85,
              0,
            );
        }
        if (active)
          for (let j = 0; j < 21; j++) {
            const z = -10.6 + j,
              x =
                side * boundary +
                inside * (0.32 + ((t * 0.91 + j * 0.37) % (middle ? 0.8 : 2.72)));
            strip(
              x,
              0.026,
              z,
              x + inside * 0.41,
              0.026,
              z + 0.08,
              0,
              0,
              0.062,
              0x99faff,
              0.64,
              0,
            );
          }
      }
      if (active)
        for (let k = 0; k < 2; k++) {
          const x = k ? s.ai : s.x,
            z = k ? -s.aiZ : s.z;
          if (inWave(s.time, x))
            ring(
              x,
              0.029,
              z,
              0.43 + ((t * 2) % 1) * 0.59,
              0.075,
              0xafffff,
              0.78 * (1 - ((t * 2) % 1)),
              18,
            );
        }
    }
    if (id === 10)
      for (let k = 0; k < 2; k++) {
        const x = s.growth[k].target10,
          z = k ? -8 : 8;
        const hit =
          s.lastMark &&
          s.time - s.lastDrop < 0.42 &&
          Math.hypot(x - s.lastMark.x, z - s.lastMark.z) < 1.9;
        const f = hit ? (s.time - s.lastDrop) / 0.42 : 1;
        ring(x, 0.022, z, 1.9, 1.9, 0x233679, 0.2);
        ring(x, 0.023, z, 1.9, 0.083, 0xffffdc, 0.9);
        ring(x, 0.024, z, 1.15, 0.14, 0xffc222, 0.93);
        ring(x, 0.025, z, 0.55, 0.55, 0xffdb33, 0.85);
        ring(x, 0.026, z, 0.23, 0.23, 0xff5747, 1);
        if (hit) ring(x, 0.034, z, 0.5 + 2 * f, 0.09, 0xfffbae, 1 - f);
      }
    if (id === 3 || id === 6) {
      const mirror = p.viewer106 || 1;
      const dir = (s.round % 2 ? 1 : -1) * mirror;
      if (id === 3)
        for (let j = 0; j < 14; j++) {
          const x = dir * (((t * 9 + j * 2.64) % 18) - 9),
            z = -9.75 + 1.5 * j,
            y = 0.26 + 0.16 * sin(j + t * 3);
          strip(x - dir * 3.1, y + 0.035, z, x, y, z, 0.0, 0.055, 0, 0xd4fffb, 0, 0.8);
          strip(x, y, z, x + dir * 0.4, y + 0.1, z, 0.0, 0.034, 0, 0xffffff, 0.87, 0);
        }
      if (id === 3) {
        // A pair of low, wind-facing vanes at each end is readable with reduced motion too.
        for (const z of [-3.3, 3.3])
          for (const side of [-1, 1])
            for (let i = 0; i < 3; i++) {
              const a = 0.37 + 0.47 * (0.5 + 0.5 * cos(t * 5 - i * 1.4));
              const x = 5.33 * side + dir * (i - 0.7) * 0.46;
              for (const dz of [-1, 1])
                strip(
                  x - 0.32 * dir,
                  0.032,
                  z + dz * 0.48,
                  x,
                  0.032,
                  z,
                  0.073,
                  0,
                  0,
                  0xbbffff,
                  a * 0.5,
                  a,
                );
            }
      }
      if (id === 6) {
        const wind = (p.wind10 ?? vortexWind(s.time)) * mirror;
        const base = live ? ((p.sx ?? p.x) + p.tx) * 0.5 : 0;
        const center = clamp(base + wind * 0.82, -5.7, 5.7);
        const pull =
          live && !p.bounced && p.finisher !== 1 ? sat(1 - Math.abs(p.z) / 5) : 0;
        for (let i = 0; i < 3; i++)
          for (let j = 0; j < 32; j++) {
            const f = j / 32,
              h = (j + 1) / 32;
            const a = Math.sign(wind) * t * 9 + i * 2.094 + f * tau * 1.45,
              b = a + (tau * 1.45) / 32;
            const r = 0.21 + f * f * (1.45 + pull * 0.46),
              R = 0.21 + h * h * (1.45 + pull * 0.46);
            strip(
              center + r * cos(a),
              0.035 + f * (3.2 + pull * 0.9),
              r * sin(a),
              center + R * cos(b),
              0.035 + h * (3.2 + pull * 0.9),
              R * sin(b),
              0,
              0.09,
              0,
              i === 0 ? 0xffffff : 0x83faff,
              0.83 * sin(f * PI),
              0.83 * sin(h * PI),
            );
          }
        ring(center, 0.023, 0, 0.43, 0.06, 0x81fbff, 0.73);
        for (let i = 0; i < 14; i++) {
          const f = (i * 0.587 + t * 0.54) % 1,
            a = t * 6 + i * 1.25 + f * 3;
          const r = 0.38 + f * 1.13;
          strip(
            center + r * cos(a),
            0.27 + f * 1.97,
            r * sin(a),
            center + r * cos(a + 0.23),
            0.31 + f * 1.97,
            r * sin(a + 0.23),
            0,
            0.055,
            0,
            i % 2 ? 0xa4fc7d : 0xffef8a,
            sin(PI * f),
            0,
          );
        }
      }
    }
    if (id === 1 || id === 2) {
      const jump = id === 2,
        c = jump ? 0x62ffff : 0xff9b24;
      if (
        live &&
        !p.hidden &&
        !p.split &&
        !p.bounced &&
        p.age > 0.16 &&
        Math.abs(p.z - p.tz) < 5
      ) {
        const spread = sat(Math.abs(p.z - p.tz) / 5);
        ring(p.tx, 0.028, p.tz, 0.66 + 0.48 * spread, 0.075, c, 0.78);
        if (jump) ring(p.tx, 0.03, p.tz, 0.52 + 0.26 * spread, 0.044, c, 0.89);
      }
      if (s.lastMark && s.time - s.lastDrop < 0.43) {
        const x = s.lastMark.x,
          z = s.lastMark.z,
          f = sat((s.time - s.lastDrop) / 0.43);
        ring(x, 0.032, z, 0.48 + 1.58 * f, 0.145, c, 1 - f);
        // Show the direction of the rebound at the impact mark, never draw on top of the ball.
        if (!jump && p.bounced) {
          const dz = Math.sign(p.z - z);
          for (const dx of [-1, 1])
            for (let i = 0; i < 3; i++) {
              const startZ = z + dz * (0.25 + i * 0.46 + 1.85 * f);
              strip(
                x + dx * 0.38,
                0.042,
                startZ,
                x,
                0.042,
                startZ + dz * 0.37,
                0.105,
                0,
                0,
                i === 1 ? 0xffea75 : 0xff8526,
                1 - f,
              );
            }
        }
        for (let i = 0; i < 12; i++) {
          const a = (i * tau) / 12,
            r = 0.62 + f * (jump ? 0.57 : 1.58);
          const dx = cos(a),
            dz = sin(a),
            h = jump ? 1.44 * f : 0.49 * sin(PI * f);
          strip(
            x + dx * r,
            0.05 + h,
            z + dz * r,
            x + dx * (r + (jump ? 0.06 : 0.43)),
            h + (jump ? 0.78 : 0.2),
            z + dz * (r + (jump ? 0.06 : 0.43)),
            0.05,
            0,
            0.026,
            i % 2 ? c : 0xfffcac,
            1 - f,
            0.1,
          );
        }
      }
    }
    if (id === 0 || id === 4 || id === 1 || id === 2 || id === 11 || id === 12) {
      const c =
        id === 0
          ? 0x68fff3
          : id === 1
            ? 0xff863b
            : id === 2
              ? 0x67f5ff
              : id === 11
                ? 0xff4787
                : id === 12
                  ? 0xff5c27
                  : 0xffda4c;
      for (const side of [-1, 1]) {
        // Stadium fixtures light up in pairs with each charge or in sequence as the rally builds.
        for (let j = 0; j < 8; j++) {
          const z = -10 + j * 2.75,
            x = side * 7.69;
          const lit = j < (8 * s.turns) / crowdTurns;
          const strength = id === 11 ? (lit ? 1 : 0.18) : 0.66 + 0.31 * sin(t * 5 - j);
          strip(x, 0.81, z, x, 0.81, z + 1.9, 0, 0.09, 0, c, strength);
          if ((id === 11 && lit) || id === 4 || id === 0) {
            strip(
              side * 7.25,
              0.036,
              z,
              side * 7.25,
              0.036,
              z + 1.82,
              0.087,
              0,
              0,
              c,
              strength,
            );
            if (id === 4 || id === 0)
              strip(
                side * 7.5,
                0.036,
                z,
                side * 7.5,
                0.036,
                z + 1.82,
                0.05,
                0,
                0,
                0xffe274,
                strength,
              );
          }
          if (id === 0 || id === 4)
            strip(x, 0.54, z, x, 0.54, z + 1.9, 0, 0.074, 0, 0xffec60, strength);
        }
      }
    }
    if (id === 0 && p.charge106 && p.age < 0.42) {
      const f = p.age / 0.42;
      for (let i = 0; i < 2; i++) {
        ring(
          p.sx,
          0.04 + f * 0.83 + i * 0.38,
          p.sz,
          0.55 + 0.38 * f,
          0.087,
          i ? 0xffe853 : 0x65fff7,
          1 - f,
        );
      }
    }
    if (id === 4) {
      for (const side of [-1, 1])
        for (let i = 0; i < 16; i++) {
          const v = (t * 1.4 + i * 0.13) % 1;
          const x = side * (7.17 + 0.32 * sin(i * 4)),
            z = i * 1.35 - 10;
          strip(x, 0.02, z, x + 0.08, v * 1.12, z, 0.063, 0, 0, 0xffb630, 0.7, 0);
        }
    }
    const gull = id === 9 && live ? gullSpan(p) : 0;
    if (gull > 0 && p.age < gull) {
      // A passing gull carries the false ball, separated from the playable trajectory.
      const f = p.age / gull,
        a = sin(t * 24) * 0.37;
      const side = -Math.sign(
        Math.abs(p.sx) > 4 ? p.sx : p.tx || p.sx || p.viewer106 || 1,
      );
      const fade = sat((1 - f) * 5);
      const x = clamp(p.x + side * (1.34 + 3.25 * f * (2 - f)), -6.93, 6.93),
        z = p.z + Math.sign(p.tz) * 0.5 * sin(f * PI),
        y = p.h + 0.84 + (1 - fade) * 0.56;
      const start = count;
      // Keep the decoy legible against the net even when the wings are at maximum extension.
      function disk(
        cx: number,
        cy: number,
        cz: number,
        rx: number,
        ry: number,
        fill: number,
        edge = fill,
      ) {
        for (let i = 0; i < 14; i++) {
          const b = (tau * i) / 14,
            d = (tau * (i + 1)) / 14;
          vertex(cx, cy, cz, fill, 1);
          vertex(cx + rx * cos(b), cy + ry * sin(b), cz, edge, 1);
          vertex(cx + rx * cos(d), cy + ry * sin(d), cz, edge, 1);
        }
      }
      const v = y - 0.48 - 0.23 * f;
      strip(
        x - side * 1.13,
        v + 0.14,
        z - Math.sign(p.tz) * 0.76,
        x,
        v,
        z,
        0,
        0.105,
        0,
        0xdfff46,
        0,
        0.8,
      );
      disk(x, v, z, 0.307, 0.366, 0x152a41);
      disk(x, v, z, 0.267, 0.315, 0xf7ff7a, 0xaed42a);
      disk(x - 0.103, v + 0.125, z, 0.074, 0.072, 0xffffff);
      for (const side of [-1, 1]) {
        const root = x + side * 0.13,
          mid = x + side * 0.64,
          tip = x + side * 1.15;
        strip(root, y, z, mid, y + 0.29, z - 0.035, 0, 0.143, -0.052, 0xe1f5ff, 1);
        strip(mid, y + 0.29, z - 0.035, tip, y + a, z, 0, 0.086, -0.058, 0xfaffff, 1);
        vertex(tip, y + a + 0.09, z - 0.06, 0x123463, 1);
        vertex(tip, y + a - 0.086, z + 0.06, 0x123463, 1);
        vertex(x + side * 1.39, y + a - 0.16, z + 0.03, 0x24335b, 1);
      }
      disk(x, y + 0.02, z, 0.3, 0.355, 0xfafaff, 0xc1deef);
      disk(x, y + 0.13, z, 0.25, 0.26, 0xffffff);
      for (const side of [-1, 1])
        disk(x + 0.106 * side, y + 0.159, z, 0.033, 0.064, 0x071d38);
      vertex(x - 0.16, y + 0.055, z, 0xffcb22, 1);
      vertex(x + 0.16, y + 0.055, z, 0xffcb22, 1);
      vertex(x, y - 0.148, z, 0xff7108, 1);
      if (fade < 1)
        for (let index = start; index < count; index++)
          rgba.setW(index, rgba.getW(index) * fade);
    }
    if (id === 11 && s.turns >= crowdTurns)
      for (let j = 0; j < 44; j++) {
        const f = (j * 0.386 + t * 0.72) % 1,
          x = (j % 2 ? -1 : 1) * (7.74 + 0.44 * sin(t * 4 + j)),
          z = -11 + ((j * 0.618) % 1) * 21;
        strip(
          x,
          3.4 - f * 3,
          z,
          x + 0.18 * cos(j + t * 7),
          3.58 - f * 3,
          z + 0.04,
          0.047,
          0,
          0,
          j % 3 === 0 ? 0x84ffff : j % 3 === 1 ? 0xffdb42 : 0xff5382,
          0.93,
        );
      }
    if (id === 12) {
      for (const side of [-1, 1]) {
        for (let j = 0; j < 24; j++) {
          const x = j * 0.56 - 6.72,
            h = side * (0.62 + 0.1 * sin(j * 7.35)),
            end = side * (0.62 + 0.1 * sin((j + 1) * 7.35));
          strip(x, 0.032, h, x + 0.56, 0.032, end, 0, 0, 0.16, 0xe4280b, 0.56);
          strip(
            x,
            0.033,
            h,
            x + 0.56,
            0.033,
            end,
            0,
            0,
            0.049,
            0xffde4e,
            0.67 + 0.31 * sin(t * 6 + j),
          );
          if (j % 4 === 1)
            strip(
              x,
              0.034,
              h,
              x + 0.34,
              0.034,
              h + side * 0.56,
              0,
              0,
              0.05,
              0xff8920,
              0.85,
              0,
            );
        }
      }
      strip(-7, 1.23, 0.093, 7, 1.23, 0.093, 0, 0.058, 0, 0xff792c, 0.88);
      // Short, tapered updrafts bracket the crossing, leaving the central ball lane unobstructed.
      const heat =
        live && !p.bounced && !p.drop && p.finisher !== 1
          ? sat(1 - Math.abs(p.z) / 5)
          : 0;
      if (heat > 0) {
        for (const side of [-1, 1]) {
          const x = p.x + side * 0.85;
          ring(x, 0.044, 0, 0.34 + heat * 0.48, 0.1, 0xffc43f, heat, 14);
          for (let i = 0; i < 8; i++) {
            const phase = (i * 0.38 + t * 2.5) % 1;
            const dx = side * (0.14 + phase * 0.57 + sin(i * 3.17) * 0.3);
            const y = 1.06 + phase * 2.85 * heat;
            strip(
              x + dx,
              y,
              0,
              x + dx * 1.1,
              y + 0.43 * heat,
              0,
              0.065,
              0,
              0,
              i % 2 ? 0xffe865 : 0xff6821,
              heat * sin(phase * PI),
              0,
            );
          }
        }
      }
      for (let j = 0; j < 12; j++) {
        const x = -6.38 + j * 1.16;
        if (heat > 0 && Math.abs(p.x - x) < 0.85) continue;
        const k = 0.48 + 0.47 * sin(t * 6 + j * 2);
        const h = 1.32 + (0.48 + heat) * (0.44 + k);
        strip(x, 0.06, 0.14, x, 1.25, 0.14, 0.126, 0, 0, 0xff4a06, 0.26, 0.53);
        for (let m = 0; m < 4; m++) {
          const a = m / 4,
            b = (m + 1) / 4;
          const dx = (u: number) => x + 0.15 * sin(u * 6.5 + j - t * 6);
          strip(
            dx(a),
            1.24 + (h - 1.24) * a,
            0.12,
            dx(b),
            1.24 + (h - 1.24) * b,
            0.12,
            0.117 * (1 - a),
            0,
            0,
            m < 2 ? 0xff6e18 : 0xffe958,
            0.74 * (1 - a),
            0.74 * (1 - b),
          );
        }
      }
      for (let i = 0; i < 36; i++) {
        const v = (t * 1.46 + i * 0.387) % 1,
          x = 6.85 * sin(i * 12.15) + 0.09 * cos(t * 7 + i);
        strip(
          x,
          1.24 + v * 1.65,
          0,
          x + 0.15 * sin(t * 5 + i),
          1.41 + v * 1.84,
          0.04,
          0.035,
          0,
          0,
          i % 2 ? 0xffc223 : 0xff6935,
          sin(v * PI),
          0,
        );
      }
    }
    if (count) {
      geom.setDrawRange(0, count);
      pos.needsUpdate = rgba.needsUpdate = true;
      fx.visible = true;
    }
  };
}
