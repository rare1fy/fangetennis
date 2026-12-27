import { test, expect, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { resources } from '../server/resources';

const key = (body: string) => createHash('sha256').update(body).digest('hex') + '.mesh';
const pack = (...parts: string[]) =>
  JSON.stringify(parts.map((s) => [key(s), Buffer.byteLength(s)])) + '\n' + parts.join('');

test('the server slices the current pack and keeps the last release available to open tabs', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'tennis-pack-'));
  const current = join(directory, 'assets.pack'),
    previous = join(directory, 'assets.previous');
  const server = createServer();
  try {
    writeFileSync(current, pack('one', 'two', 'three') + 'truncated');
    expect(() => resources(directory)).toThrow('Incomplete asset pack');
    writeFileSync(current, pack('one', 'two', 'three'));
    writeFileSync(previous, pack('old').slice(0, -1));
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      expect(() => resources(directory)).not.toThrow();
      expect(warning).toHaveBeenCalledOnce();
    } finally {
      warning.mockRestore();
    }
    writeFileSync(previous, pack('old', 'one'));
    const serve = resources(directory);
    server.on('request', (req, res) => {
      if (!serve(req.url, req, res)) res.writeHead(404).end();
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/assets/';
    for (const body of ['old', 'one', 'two', 'three']) {
      const address = url + key(body);
      const file = await fetch(address);
      expect(await file.text()).toEqual(body);
      expect(file.headers.get('Cache-Control')).toContain('immutable');
      const etag = file.headers.get('ETag');
      expect(etag).toBe('"' + key(body).slice(0, 64) + '"');
      const head = await fetch(address, { method: 'HEAD' });
      expect(Number(head.headers.get('Content-Length'))).toBe(body.length);
      expect(await head.text()).toBe('');
      expect((await fetch(address, { headers: { 'If-None-Match': etag } })).status).toBe(304);
    }
    expect((await fetch(url + key('absent'))).status).toBe(404);
    expect((await fetch(url + 'assets.pack')).status).toBe(404);
    expect((await fetch(url + key('one'), { method: 'POST' })).status).toBe(404);
  } finally {
    server.close();
    unlinkSync(current);
    unlinkSync(previous);
    rmdirSync(directory);
  }
});
