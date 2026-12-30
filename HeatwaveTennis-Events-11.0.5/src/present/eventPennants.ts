import * as T from "three";
import type { CourtFrame } from "./state";
import { vortexWind } from "../core/courtRules";

// Two striped, swallow-tail windsocks on the back rail, in a single draw.
export function eventPennants(scene: T.Scene) {
  const geo = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(2 * 9 * 3 * 3), 3);
  pos.setUsage(T.DynamicDrawUsage);
  geo.setAttribute("position", pos);
  const faces: number[] = [],
    colors: number[] = [];
  for (let i = 0; i < 54; i++) {
    const segment = Math.floor(i / 3) % 9;
    const color = new T.Color(
      segment === 2 || segment === 5
        ? 0xfff58b
        : i % 3 === 0
          ? 0x8bffff
          : i % 3 === 1
            ? 0x008ed1
            : 0x064193,
    );
    colors.push(color.r, color.g, color.b);
    if (segment < 8 && i % 3 < 2) faces.push(i, i + 3, i + 1, i + 1, i + 3, i + 4);
  }
  geo.setIndex(faces);
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const cloth = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
  cloth.frustumCulled = false;
  scene.add(cloth);
  return (s: CourtFrame) => {
    const zone = s.court?.zone;
    const crosswind = zone?.kind === "wind" && s.phase === "live" && s.time >= zone.at && s.time < zone.until
      ? zone.dir : 0;
    cloth.visible =
      (s.eventId === 3 || s.eventId === 6 || !!crosswind) &&
      s.training < 0 &&
      (s.phase === "live" || s.phase === "ready");
    if (!cloth.visible) return;
    const clock = s.motionOK ? s.time : 0;
    const wind = s.eventId === 6
      ? (s.ball.wind10 ?? vortexWind(s.time)) / 2
      : crosswind || (s.round % 2 ? 1 : -1);
    const direction = wind * (s.ball.viewer106 || 1);
    for (let n = 0; n < 2; n++) {
      for (let i = 0; i <= 8; i++) {
        for (let row = 0; row < 3; row++) {
          const u = (i - (row === 1 ? 1.85 * (i / 8) ** 5 : 0)) / 8;
          const wave = Math.sin(8 * u - clock * 8 + n);
          pos.setXYZ(
            n * 27 + 3 * i + row,
            (n ? 7.87 : -7.87) + direction * u * 1.58,
            2.28 - row * (0.39 - u * 0.08) - u * (0.49 - Math.abs(wind) * 0.37) + wave * u * 0.11,
            -10.98 + u * (0.88 - Math.abs(wind) * 0.58 + wave * 0.29),
          );
        }
      }
    }
    pos.needsUpdate = true;
  };
}
