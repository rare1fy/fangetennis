import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { once } from 'node:events';
import ws from 'ws';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
const mod = await build({
  stdin: {
    contents: "export {attachRooms} from './server/rooms';export {unpackGrowth} from './src/net/roomGrowth';",
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  platform: 'node',
  format: 'cjs',
  write: false,
  bundle: true,
  external: ['ws'],
});
const m = {};
Function('module', 'exports', 'require', mod.outputFiles[0].text)(m, {}, createRequire(import.meta.url));
const { attachRooms, unpackGrowth } = m.exports;
const server = createServer();
const dispose = attachRooms(server, '');
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const sockets = [],
  data = [],
  timers = [];
async function connect(id, code, compact = false) {
  const socket = new ws('ws://127.0.0.1:' + server.address().port + '/room', { perMessageDeflate: false });
  sockets.push(socket);
  await once(socket, 'open');
  const packet = once(socket, 'message');
  const items = new Map();
  data.push({ compact, items });
  socket.on('message', (buf) => {
    const q = JSON.parse(buf.toString());
    if (q.frame !== undefined) {
      if (q.g1) q.growth = unpackGrowth(q.g1);
      items.set(q.frame, { time: performance.now(), len: buf.length, q });
    }
    if (q.msg) throw Error(q.msg);
  });
  socket.send(JSON.stringify({ op: code ? 'join' : 'create', id, code, compact: compact ? 1 : 0 }));
  const ticket = JSON.parse((await packet)[0].toString());
  let seq = 0;
  timers.push(
    setInterval(
      () => socket.send(JSON.stringify({ op: 'input', move: [Math.sin(++seq), Math.cos(seq)], seq })),
      40,
    ),
  );
  return ticket.code;
}
try {
  for (let i = 0; i < 24; i++) {
    const code = await connect(i % 6);
    await connect((i + 1) % 6, code, true);
  }
  await wait(8200);
  let n = 0,
    compactN = 0,
    before = 0,
    after = 0;
  const gaps = [];
  for (let i = 0; i < data.length; i += 2) {
    const host = data[i].items;
    let prev = 0;
    for (const [k, b] of data[i + 1].items) {
      const a = host.get(k);
      if (!a) continue;
      n++;
      if (b.q.g1) compactN++;
      if (prev) gaps.push(b.time - prev);
      prev = b.time;
      assert.deepEqual(a.q.growth, b.q.growth.slice().reverse());
      assert.ok(a.q.ball.x === -b.q.ball.x);
      assert.ok(a.q.ball.z === -b.q.ball.z);
      assert.deepEqual(a.q.score, b.q.score.slice().reverse());
      before += a.len;
      after += b.len;
    }
  }
  gaps.sort((a, b) => a - b);
  assert.ok(compactN > n * 0.97);
  console.log({
    sockets: sockets.length,
    n,
    compactN,
    before,
    after,
    percent: (1 - after / before) * 100,
    gap50: gaps[Math.floor(gaps.length * 0.5)],
    gap95: gaps[Math.floor(gaps.length * 0.95)],
    gap99: gaps[Math.floor(gaps.length * 0.99)],
    max: gaps.at(-1),
  });
} finally {
  timers.forEach(clearInterval);
  dispose();
  server.close();
}
