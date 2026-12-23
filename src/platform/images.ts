import kits from '../assets/kits.png';
import looks from '../assets/looks.png';
import splash from '../assets/splash.png';
import players from '../assets/players.png';
import club from '../assets/club.png';
import blue from '../assets/blue.png';
import book from '../assets/book.png';
import prize from '../assets/prize.png';
import defeat from '../assets/defeat.png';
import { mini } from './mini';
import { loadPack, readImage } from './stream';
const webArt = {
  splash,
  players,
  kits,
  looks,
  club,
  blue,
  book,
  prize,
  defeat,
};
type Atlas = keyof typeof webArt;

async function readAtlas(name: Atlas): Promise<HTMLImageElement> {
  if (!mini) return readImage(webArt[name]);
  if (name === 'splash') return readImage('splash.png');
  const group = name === 'prize' || name === 'defeat' ? name : 'club';
  await loadPack(group);
  return readImage(group + '/' + name + '.png');
}

export async function loadImages(
  progress?: (loaded: number, total: number, splash?: CanvasImageSource) => void,
): Promise<Record<Atlas, CanvasImageSource>> {
  const names = (Object.keys(webArt) as Atlas[]).filter((name) => name !== 'prize' && name !== 'defeat');
  const result = {} as Record<Atlas, CanvasImageSource>;
  // The 3D podium does not depend on its optional 2D fallback sheets.
  for (const name of ['prize', 'defeat'] as const) {
    let image: CanvasImageSource,
      pending = false,
      attempts = 0,
      retryAt = 0;
    Object.defineProperty(result, name, {
      get() {
        if (!image && !pending && attempts < 3 && Date.now() >= retryAt) {
          pending = true;
          attempts++;
          readAtlas(name).then(
            (sheet) => (image = sheet),
            () => {
              pending = false;
              retryAt = Date.now() + 1500;
            },
          );
        }
        return image;
      },
    });
  }
  let loaded = 0;
  await Promise.all(
    names.map(async (name) => {
      try {
        result[name] = await readAtlas(name);
      } catch {
        result[name] = await readAtlas(name);
      }
      progress?.(++loaded, names.length, result.splash);
    }),
  );
  return result;
}
