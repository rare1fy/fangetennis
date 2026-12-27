import { mini } from './mini';
import { loadPack, readImage } from './stream';

// Vite expands only files actually on disk. In the native build the package
// loaders install their own paths before the first athlete is requested.
const files = mini
  ? {}
  : import.meta.glob<string>('../assets/jerseys/*.png', {
      eager: true,
      query: '?url',
      import: 'default',
    });

export async function readJersey(look: number): Promise<HTMLImageElement> {
  const path = mini
    ? (globalThis as typeof globalThis & { __tennisJerseys?: string[] }).__tennisJerseys?.[look]
    : files['../assets/jerseys/' + look + '.png'];
  if (!path) throw Error('球员纹理不可用 ' + look);
  if (mini) await loadPack(path.split('/')[0]);
  return readImage(path);
}
