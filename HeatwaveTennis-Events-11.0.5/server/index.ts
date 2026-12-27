import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { networkInterfaces } from 'node:os';
import { resolve } from 'node:path';
import { attachRooms } from './rooms';
import { resources } from './resources';
const port = Number(process.env.PORT || 8787);
const origin = process.env.PUBLIC_URL || '';
const host = origin || process.env.TENNIS_LOOPBACK === '1' ? '127.0.0.1' : '0.0.0.0';
const directory = resolve(process.env.WEB_DIR || __dirname);
const serveAsset = resources(directory);
const gzip = readFileSync(resolve(directory, 'index.html.gz'));
const html = gunzipSync(gzip);
// Only revalidate the boot page. Its immutable asset URLs change with their bytes.
const tag = 'W/"' + createHash('sha256').update(html).digest('hex') + '"';
const http = createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const path = req.url.split('?')[0];
  if (serveAsset(path, req, res)) return;
  if (path === '/health') {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ game: 'fangetennis', ok: true }));
    return;
  }
  if (!['GET', 'HEAD'].includes(req.method) || !['/', '/index.html'].includes(path)) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Vary', 'Accept-Encoding');
  res.setHeader('ETag', tag);
  if (req.headers['if-none-match']?.split(',').some((x) => x.trim() === tag)) {
    res.writeHead(304);
    res.end();
    return;
  }
  if (gzip && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Content-Length', gzip.byteLength);
    res.end(gzip);
  } else {
    res.setHeader('Content-Length', html.byteLength);
    res.end(html);
  }
});
const lan = Object.values(networkInterfaces())
  .flat()
  .find(
    (x) =>
      !x.internal && x.family === 'IPv4' && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address),
  );
const dispose = attachRooms(
  http,
  origin,
  host === '0.0.0.0' && lan ? 'http://' + lan.address + ':' + port + '/' : '',
);
http.listen(port, host, () => {
  console.log('Heatwave Tennis http://127.0.0.1:' + port + '/');
  if (host === '0.0.0.0' && lan) console.log('LAN http://' + lan.address + ':' + port + '/');
});
const stop = () => {
  dispose();
  http.close();
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
