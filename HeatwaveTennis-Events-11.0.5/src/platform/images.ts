import albumNav from '../assets/albumNav.png';
import m3Coconut from '../assets/m3Coconut.png';
import m3Honors from '../assets/m3Honors.png';
import m3Tide from '../assets/m3Tide.png';
import m1goods04 from '../assets/m1goods04.png';
import m1nav05 from '../assets/m1nav05.png';
import m1faces05 from '../assets/m1faces05.png';
import m1sk04 from '../assets/m1sk04.png';
import m1CelebrationSea from '../assets/m1CelebrationSea.png';
import m1CelebrationSun from '../assets/m1CelebrationSun.png';
import m1RestSea from '../assets/m1RestSea.png';
import m1RestSun from '../assets/m1RestSun.png';
import m1Choose from '../assets/m1Choose.png';
import m1Receive from '../assets/m1Receive.png';
import m1Road from '../assets/m1Road.png';
import m1Sail from '../assets/m1Sail.png';
import m1Master from '../assets/m1Master.png';
import m1Elite from '../assets/m1Elite.png';
import m1Grand from '../assets/m1Grand.png';
import m1Gallery from '../assets/m1Gallery.png';
import m1Cup0 from '../assets/m1Cup0.png';
import m1Horizon0 from '../assets/m1Horizon0.png';
import m1Cup1 from '../assets/m1Cup1.png';
import stickerCase from '../assets/stickerCase.png';
import voyageScenes from '../assets/voyageScenes.png';
import m1Horizon1 from '../assets/m1Horizon1.png';
import m1Cup2 from '../assets/m1Cup2.png';
import m1Horizon2 from '../assets/m1Horizon2.png';
import m1Cup3 from '../assets/m1Cup3.png';
import m1Horizon3 from '../assets/m1Horizon3.png';
import m1Cup4 from '../assets/m1Cup4.png';
import m1Horizon4 from '../assets/m1Horizon4.png';
import m1Cup5 from '../assets/m1Cup5.png';
import m1Horizon5 from '../assets/m1Horizon5.png';
import shopStand from '../assets/shopStand.png';
import m1Art from '../assets/m1Art.png';
import surfWin from '../assets/surfWin.png';
import surfLoss from '../assets/surfLoss.png';
import vinylHeads from '../assets/vinylHeads.png';
import gear from '../assets/gear.png';
import ranks from '../assets/ranks.png';
import chestEntry from '../assets/chestEntry.png';
import stickers from '../assets/stickers.png';
import strike from '../assets/strike.png';
import teamSea from '../assets/teamSea.png';
import teamSun from '../assets/teamSun.png';
import islandUI from '../assets/islandUI.png';
import island from '../assets/island.png';
import kits from '../assets/kits.png';
import looks from '../assets/looks.png';
import sunsetWide from '../assets/splashWide.png';
import splash from '../assets/splash.png';
import club from '../assets/club.png';
import blue from '../assets/blue.png';
import book from '../assets/book.png';
import prize from '../assets/prize.png';
import defeat from '../assets/defeat.png';
import { mini } from './mini';
import { loadPack, readImage } from './stream';
const webArt = {
  albumNav, m3Tide, m3Honors, m3Coconut,
  m1goods04,
  m1nav05,
  m1faces05,
  m1sk04,
  m1CelebrationSea,
  m1CelebrationSun,
  m1RestSea,
  m1RestSun,
  m1Art,
  shopStand,
  m1Choose,
  m1Receive,
  m1Road,
  m1Sail,
  m1Master,
  m1Elite,
  m1Grand,
  m1Gallery,
  m1Cup0,
  m1Horizon0,
  m1Cup1,
  stickerCase, voyageScenes,
  m1Horizon1,
  m1Cup2,
  m1Horizon2,
  m1Cup3,
  m1Horizon3,
  m1Cup4,
  m1Horizon4,
  m1Cup5,
  m1Horizon5,
  surfWin,
  surfLoss,
  gear,
  ranks,
  chestEntry,
  stickers,
  splash,
  vinylHeads,
  teamSea,
  strike,
  teamSun,
  islandUI,
  island,
  kits,
  looks,
  club,
  blue,
  book,
  prize,
  defeat,
};
type Atlas = keyof typeof webArt;

async function readAtlas(name: Atlas, wide = false): Promise<CanvasImageSource> {
  const file = wide && name === 'splash' ? sunsetWide : webArt[name];
  if (!mini) return readImage(file);
  await loadPack('club');
  const paths = (globalThis as typeof globalThis & { __tennisImages?: Record<string, string[]> })
    .__tennisImages?.[file];
  if (!paths?.length) throw Error('缺少图集路径 ' + file);
  const parts = await Promise.all(
    paths.map(async (path) => {
      await loadPack(path.split('/')[0]);
      return readImage(path);
    }),
  );
  if (parts.length === 1) return parts[0];
  const canvas = mini.createCanvas();
  canvas.width = parts[0].width;
  canvas.height = parts.reduce((sum, image) => sum + image.height, 0);
  const g = canvas.getContext('2d');
  if (!g) throw Error('无法拼合图集 ' + file);
  let y = 0;
  for (const image of parts) {
    g.drawImage(image, 0, y);
    y += image.height;
  }
  return canvas;
}

export async function loadImages(
  progress?: (loaded: number, total: number, splash?: CanvasImageSource, logo?: CanvasImageSource) => void,
  wide = false,
): Promise<Record<Atlas, CanvasImageSource>> {
  const deferred: Atlas[] = ['prize', 'defeat'];
  // Only the online build has separate atlas URLs. Keep the first island,
  // all six result animations and the album button ready. Medals and reunion rewards stream when seen.
  if (!mini && webArt.islandUI.startsWith('./assets/')) {
    deferred.push(
      'm1Cup1', 'm1Cup2', 'm1Cup3', 'm1Cup4', 'm1Cup5',
      'stickerCase', 'voyageScenes', 'm1Horizon1', 'm1Horizon2', 'm1Horizon3', 'm1Horizon4', 'm1Horizon5',
      'm1Grand', 'm3Honors', 'm3Coconut', 'm3Tide',
    );
  }
  const names = (Object.keys(webArt) as Atlas[]).filter((name) => !deferred.includes(name));
  const result = {} as Record<Atlas, CanvasImageSource>;
  for (const name of deferred) {
    let image: CanvasImageSource,
      pending = false,
      retryDelay = 1500,
      retryAt = 0;
    Object.defineProperty(result, name, {
      get() {
        if (!image && !pending && Date.now() >= retryAt) {
          pending = true;
          readAtlas(name).then(
            (sheet) => (image = sheet),
            () => {
              pending = false;
              // Retry only on a later read. A long outage must not leave
              // the trophy missing for the rest of the session.
              retryAt = Date.now() + retryDelay;
              retryDelay = Math.min(60000, retryDelay * 2);
            },
          );
        }
        return image;
      },
    });
  }
  let loaded = 0;
  const load = async (name: Atlas) => {
    try {
      result[name] = await readAtlas(name, wide);
    } catch {
      result[name] = await readAtlas(name, wide);
    }
    progress?.(++loaded, names.length, result.splash, result.islandUI);
  };
  if (mini || webArt.islandUI.startsWith('./assets/')) {
    // Start each download's timeout only after a slot opens on the shared link.
    const queue: Atlas[] = ['splash', 'islandUI', ...names.filter((n) => n !== 'splash' && n !== 'islandUI')];
    await Promise.all(
      Array.from({ length: mini ? 5 : 4 }, async () => {
        while (queue.length) await load(queue.shift()!);
      }),
    );
  } else await Promise.all(names.map(load));
  return result;
}
