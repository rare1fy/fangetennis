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
  const host = mini;
  let url = webArt[name];
  if (host) {
    // splash.png ships with the executable. Other atlases have independent
    // packages to keep their original pixels without inflating the main pack.
    if (name !== 'splash') {
      await new Promise<void>((resolve, reject) => {
        host.loadSubpackage({
          name,
          success: resolve,
          fail: (e) => reject(new Error(e.errMsg || '无法加载分包 ' + name)),
        });
      });
    }
    url = name === 'splash' ? 'splash.png' : `${name}/${name}.png`;
  }

  return new Promise((resolve, reject) => {
    const image = host ? host.createImage() : new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('无法读取图集 ' + name));
    image.src = url;
  });
}

export async function loadImages(
  progress?: (loaded: number, total: number, splash?: CanvasImageSource) => void,
): Promise<Record<Atlas, CanvasImageSource>> {
  const names = Object.keys(webArt) as Atlas[];
  const result = {} as Record<Atlas, CanvasImageSource>;
  let loaded = 0;
  await Promise.all(
    names.map(async (name) => {
      result[name] = await readAtlas(name);
      progress?.(++loaded, names.length, result.splash);
    }),
  );
  return result;
}
