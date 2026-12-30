import { mini } from './mini';

const packs = new Map<string, Promise<void>>();

function bounded<T>(work: (resolve: (value: T) => void, reject: (e: Error) => void) => void) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('资源加载超时')), 15000);
    work(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

// The atlas, jersey and mesh may request the same native package in one frame.
// Forget a failed attempt so that either a retry or the next scene can recover.
export function loadPack(name: string) {
  const current = packs.get(name);
  if (current) return current;
  const pending = bounded<void>((resolve, reject) =>
    mini.loadSubpackage({
      name,
      success: resolve,
      fail: (e) => reject(new Error(e.errMsg || '无法加载分包 ' + name)),
    }),
  );
  packs.set(name, pending);
  pending.catch(() => packs.delete(name));
  return pending;
}

// Lite game files are available after their subpackage has loaded.
// Omit encoding so the native host returns the original ArrayBuffer.
export async function readPackBytes(filePath: string) {
  await loadPack(filePath.split('/')[0]);
  const fs = mini.getFileSystemManager?.();
  if (!fs) throw Error('无法访问分包文件 ' + filePath);
  return bounded<ArrayBuffer>((resolve, reject) =>
    fs.readFile({
      filePath,
      success: ({ data }) => resolve(data),
      fail: (e) => reject(new Error(e.errMsg || '读取分包失败 ' + filePath)),
    }),
  );
}

export async function fetchAsset(url: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw Error('资源下载失败 ' + response.status);
    return await response.blob();
  } finally {
    clearTimeout(timeout);
  }
}

export async function readImage(path: string): Promise<HTMLImageElement> {
  // Production CSP allows same-origin fetch and blob images. Embedded pages
  // and native file paths skip fetch entirely, including on file://.
  const url = !mini && path.startsWith('./assets/') ? URL.createObjectURL(await fetchAsset(path)) : path;
  try {
    return await bounded<HTMLImageElement>((resolve, reject) => {
      const image = mini ? mini.createImage() : new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('无法读取图集'));
      image.src = url;
    });
  } finally {
    if (url !== path) URL.revokeObjectURL(url);
  }
}
