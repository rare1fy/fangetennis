import { closeSync, createReadStream, existsSync, fstatSync, openSync, readSync } from 'node:fs';
import { resolve } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { pipeline } from 'node:stream';

const mime = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  wav: 'audio/wav',
  mesh: 'application/octet-stream',
};
type Asset = { file: string; start: number; size: number; type: string; tag: string };

function readIndex(file: string) {
  const files = new Map<string, Asset>();
  const fd = openSync(file, 'r');
  try {
    const index = Buffer.alloc(16384);
    const end = index.subarray(0, readSync(fd, index)).indexOf(10);
    if (end < 1) throw Error('Missing asset index');
    let start = end + 1;
    for (const [key, size] of JSON.parse(index.toString('utf8', 0, end))) {
      const match = /^([a-f0-9]{64})\.(png|jpg|webp|wav|mesh)$/.exec(key);
      if (!match || !Number.isSafeInteger(size) || size < 1) throw Error('Invalid asset index');
      files.set('/assets/' + key, { file, start, size, type: mime[match[2]], tag: '"' + match[1] + '"' });
      start += size;
    }
    if (start !== fstatSync(fd).size || start === end + 1) throw Error('Incomplete asset pack');
    return files;
  } finally {
    closeSync(fd);
  }
}

export function resources(directory: string) {
  // Validate the active pack before serving traffic. A damaged optional
  // archive must neither prevent startup nor shadow current assets.
  const files = readIndex(resolve(directory, 'assets.pack'));
  const previous = resolve(directory, 'assets.previous');
  if (existsSync(previous)) {
    try {
      for (const [key, asset] of readIndex(previous)) if (!files.has(key)) files.set(key, asset);
    } catch (error) {
      console.warn('Skipping invalid assets.previous', error);
    }
  }
  return (path: string, req: IncomingMessage, res: ServerResponse) => {
    const asset = files.get(path);
    if (!asset || (req.method !== 'GET' && req.method !== 'HEAD')) return false;
    const { file, start, size, type, tag } = asset;
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Content-Type', type);
    res.setHeader('ETag', tag);
    if (req.headers['if-none-match'] === tag) {
      res.writeHead(304);
      res.end();
    } else {
      res.setHeader('Content-Length', size);
      if (req.method === 'HEAD') res.end();
      else pipeline(createReadStream(file, { start, end: start + size - 1 }), res, () => {});
    }
    return true;
  };
}
