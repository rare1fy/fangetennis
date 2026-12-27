/** Shared by 3D navigation, overlays and touch input. Positive scroll brings higher levels into view. */
export type IslandView = {
  island: number;
  stage: boolean;
  selected?: number;
  progress?: number;
  advanced?: boolean;
  champion?: boolean;
  boat?: string;
  /** Cinematic two-island route over the hand-painted sea. */
  sailing?: boolean;
  sailingFrom?: number;
  poster?: CanvasImageSource;
  scroll: number;
  cleared: number;
  now: number;
  motion: boolean;
};

const lane = [320, 630, 555, 244, 416, 630, 350, 225, 558, 460];
export function islandPoint(i: number, scroll: number) {
  return { x: i % 2 ? 653 : 247, y: 1260 - 410 * i + scroll };
}
export function stagePoint(i: number, scroll: number) {
  return { x: lane[i], y: 1220 - 220 * i + scroll };
}
export function scrollMax(stage: boolean) {
  return stage ? 1460 : 1230;
}
export function scrollFor(stage: boolean, i: number) {
  const { y } = stage ? stagePoint(i, 0) : islandPoint(i, 0);
  return Math.min(scrollMax(stage), Math.max(0, (stage ? 790 : 850) - y));
}
