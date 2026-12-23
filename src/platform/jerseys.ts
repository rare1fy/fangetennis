import { mini } from './mini';

// Vite expands only files actually on disk. In the native build the package
// loaders install their own paths before the first athlete is requested.
const files = mini
  ? {}
  : import.meta.glob<string>('../assets/jerseys/*.png', {
      eager: true,
      query: '?url',
      import: 'default',
    });

export function readJersey(look: number): Promise<HTMLImageElement> {
  const host = mini;
  return new Promise((resolve, reject) => {
    const image = host ? host.createImage() : new Image();
    image.onload = () => resolve(image);
    const error = new Error('球员纹理不可用 ' + look);
    image.onerror = () => reject(error);
    const path = host
      ? (globalThis as typeof globalThis & { __tennisJerseys?: string[] }).__tennisJerseys?.[look]
      : files['../assets/jerseys/' + look + '.png'];
    if (!path) return reject(error);
    image.src = path;
  });
}
