import { afterEach, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { Paint } from '../src/ui/paint';
import { M1Isles, stageCard } from '../src/ui/m1Isles';
import { sprites } from '../src/ui/m1Sprites';

const read = vi.hoisted(() => vi.fn(async (src: string) => ({ src, width: 1254, height: 1254 })));
vi.mock('../src/platform/stream', () => ({ readImage: read }));

async function load(online = true) {
  vi.resetModules();
  vi.doMock('../src/assets/islandUI.png', () => ({
    default: online ? './assets/islandUI.png' : 'data:image/png;base64,embedded',
  }));
  const { loadImages } = await import('../src/platform/images');
  const progress = vi.fn();
  const images = await loadImages(progress);
  expect(progress).toHaveBeenLastCalledWith(read.mock.calls.length, read.mock.calls.length, images.splash, images.islandUI);
  return images;
}

afterEach(() => {
  vi.useRealTimers();
  vi.doUnmock('../src/assets/islandUI.png');
  read.mockClear();
});

function screen(images: Awaited<ReturnType<typeof load>>) {
  const drawImage = vi.fn();
  const g = new Proxy({
    globalAlpha: 1,
    drawImage,
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
  }, { get: (o, k) => Reflect.get(o, k) ?? (() => {}) }) as unknown as CanvasRenderingContext2D;
  return { brush: new Paint(g, images, null, 0, false), drawImage };
}

it('keeps the first island, menus and every playable result sheet ready without decoding later trophies', async () => {
  const images = await load();
  expect(read).toHaveBeenCalledTimes(38);
  for (const key of [
    'albumNav', 'm1Cup0', 'm1Horizon0', 'm1Master', 'm1Sail', 'm1Gallery', 'm1Elite',
    'm1CelebrationSun', 'm1CelebrationSea', 'm1RestSun', 'm1RestSea',
  ]) expect(images[key]).toBeDefined();
  const { brush } = screen(images);
  stageCard(brush, new Match(), 0, 0, vi.fn(), vi.fn(), 0);
  expect(read).toHaveBeenCalledTimes(38);
  expect(read.mock.calls.some(([url]) => /m1(?:Cup[1-5]|Horizon[1-5]|Grand)/.test(url))).toBe(false);
});

it('defers the medal sheet until the album or a legendary player is shown',async()=>{
  const images=await load();
  read.mockClear();
  expect(images.m3Honors).toBeUndefined();
  expect(images.m3Honors).toBeUndefined();
  await vi.waitFor(()=>expect(images.m3Honors).toBeDefined());
  expect(read).toHaveBeenCalledTimes(1);
  expect(read).toHaveBeenCalledWith(expect.stringContaining('m3Honors'));
});

it('loads the reunion rewards on demand without reloading the lobby icon',async()=>{
  const images=await load();
  read.mockClear();
  expect(images.albumNav).toBeDefined();
  expect(images.m3Tide).toBeUndefined();
  await vi.waitFor(()=>expect(images.m3Tide).toBeDefined());
  expect(read).toHaveBeenCalledTimes(1);
  expect(read).toHaveBeenCalledWith(expect.stringContaining('m3Tide'));
});

it('leaves the embedded build eager', async () => {
  const images = await load(false);
  expect(read).toHaveBeenCalledTimes(54);
  expect(images.stickerCase).toBeDefined();
  expect(images.voyageScenes).toBeDefined();
  expect(images.m1Horizon3).toBeDefined();
  expect(images.m1Grand).toBeDefined();
  expect(images.m3Coconut).toBeDefined();
});

it('warms only the selected gym and deduplicates redraws, including the final elite gym', async () => {
  const images = await load();
  const { brush } = screen(images);
  const s = new Match();
  const card = (gym: number) => stageCard(brush, s, gym, 9, vi.fn(), vi.fn(), 0);
  read.mockClear();
  s.islands.cleared[0] = 10;
  card(1);
  card(1);
  expect(read).toHaveBeenCalledTimes(2);
  expect(read).toHaveBeenCalledWith(expect.stringContaining('m1Cup1'));
  expect(read).toHaveBeenCalledWith(expect.stringContaining('m1Horizon1'));
  s.islands.cleared.fill(10);
  s.islands.cleared[9] = 9;
  card(9);
  expect(read).toHaveBeenCalledTimes(5);
  expect(read).toHaveBeenCalledWith(expect.stringContaining('m3Coconut'));
  expect(read).toHaveBeenCalledWith(expect.stringContaining('m1Horizon3'));
  expect(read).toHaveBeenCalledWith(expect.stringContaining('m1Grand'));
});

it('shows the correct atlas trophy on failure, then retries only on demand and keeps the loaded painting', async () => {
  const images = await load();
  const { brush, drawImage } = screen(images);
  const sheets = new M1Isles();
  const s = new Match();
  sheets.celebrate(4, false);
  const draw = () => sheets.draw(brush, s, vi.fn(), vi.fn(), vi.fn());
  read.mockClear();
  vi.useFakeTimers();
  read.mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(new Error('offline'));
  draw();
  expect(drawImage).toHaveBeenCalledWith(images.m1Art, ...sprites.trophy[4], expect.any(Number),
    expect.any(Number), expect.any(Number), expect.any(Number));
  await vi.advanceTimersByTimeAsync(1499);
  draw();
  expect(read).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(1);
  expect(read).toHaveBeenCalledTimes(2);
  draw();
  await vi.advanceTimersByTimeAsync(0);
  expect(images.m1Cup4).toBeDefined();
  expect(images.m1Horizon4).toBeDefined();
  drawImage.mockClear();
  draw();
  expect(read).toHaveBeenCalledTimes(4);
  expect(drawImage.mock.calls.some(([img]) => img === images.m1Cup4)).toBe(true);
  expect(drawImage.mock.calls.some(([img]) => img === images.m1Horizon4)).toBe(true);
});
