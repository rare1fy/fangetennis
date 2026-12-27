// Rendering, touch input and the court camera share a single isotropic design scale.
export function layoutMetrics(
  width: number,
  height: number,
  top: number,
  bottom: number,
  left = 0,
  right = 0,
) {
  const usableW = Math.max(1, width - left - right);
  const usableH = Math.max(1, height - top - bottom);
  const scale = Math.min(usableW / 900, usableH / 1600);
  const slack = Math.max(0, usableH / scale - 1600);
  return {
    scale,
    x: left + (usableW - 900 * scale) / 2,
    y: top + (usableH - 1600 * scale) / 2,
    // Leave a quarter of the extra height as breathing room beyond the controls.
    edge: Math.min(135, slack / 2, Math.round(slack * 0.375)),
  };
}
