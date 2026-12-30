import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// Optional local Edge diagnosis. Start browser-side tracing after loading,
// retain only long tasks and timings near the stutter (no network content).
export async function recordStalls(pages, out) {
  const captures = await Promise.all(
    pages.map(async (p, i) => {
      const cdp = await p.context().browser().newBrowserCDPSession();
      if (i === 0 || process.argv.includes('--both')) {
        await cdp.send('Tracing.start', {
          categories:
            'blink.user_timing,toplevel,devtools.timeline,gpu,skia,viz,cc,v8,renderer.scheduler,disabled-by-default-gpu.service',
          transferMode: 'ReturnAsStream',
          options: 'record-continuously',
        });
      }
      await p.evaluate(() => {
        window.stalls = { long: [], loaf: [], raf: [], anchors: [] };
        const anchor = () =>
          window.stalls.anchors.push(
            performance.mark('tennis-live-' + window.stalls.anchors.length).startTime,
          );
        anchor();
        window.stalls.timer = setInterval(anchor, 600);
        for (const type of ['longtask', 'long-animation-frame']) {
          if (!PerformanceObserver.supportedEntryTypes.includes(type)) continue;
          const obs = new PerformanceObserver((list) => {
            for (const e of list.getEntries()) {
              window.stalls[type === 'longtask' ? 'long' : 'loaf'].push(e.toJSON());
            }
          });
          obs.observe({ type });
        }
        let last = performance.now(),
          lastRaf = 0;
        const track = (t) => {
          const now = performance.now();
          if (now - last > 27) window.stalls.raf.push({ t, now, last, lastRaf });
          last = now;
          lastRaf = t;
          if (window.stalls.timer) requestAnimationFrame(track);
        };
        requestAnimationFrame(track);
      });
      return { cdp, p, i };
    }),
  );
  return async () => {
    await Promise.all(
      captures.map(async ({ cdp, p, i }) => {
        const id = 'dual' + (i + 1);
        const data = await p.evaluate(() => {
          clearInterval(window.stalls.timer);
          delete window.stalls.timer;
          return window.stalls;
        });
        await writeFile(resolve(out, id + '-tasks.json'), JSON.stringify(data, null, 2));
        if (i !== 0 && !process.argv.includes('--both')) return;
        const done = new Promise((res) => cdp.once('Tracing.tracingComplete', res));
        await cdp.send('Tracing.end');
        const { stream } = await done;
        let json = '';
        while (true) {
          const r = await cdp.send('IO.read', { handle: stream, size: 2 ** 20 });
          json += r.base64Encoded ? Buffer.from(r.data, 'base64').toString('utf8') : r.data;
          if (r.eof) break;
        }
        await cdp.send('IO.close', { handle: stream });
        const { traceEvents: events } = JSON.parse(json);
        const anchors = events.filter((e) => e.name.startsWith('tennis-live-'));
        if (!anchors.length) throw Error('Trace lacks marker');
        const t0 = anchors[0].ts / 1000 - data.anchors[Number(anchors[0].name.split('-')[2])];
        const threads = new Map(
          events.filter((e) => e.name === 'thread_name').map((e) => [e.tid, e.args.name]),
        );
        const filtered = events
          .filter(
            (e) =>
              e.dur > 3000 ||
              e.name.startsWith('tennis-live-') ||
              (/compile|shader|decode|imageupload/i.test(e.name) && e.dur > 1000),
          )
          .map((e) => ({
            thread: threads.get(e.tid) || e.tid,
            ts: +(e.ts / 1000 - t0).toFixed(3),
            dur: (e.dur || 0) / 1000,
            name: e.name,
            cat: e.cat,
          }))
          .sort((a, b) => a.ts - b.ts);
        await writeFile(resolve(out, id + '-trace.json'), JSON.stringify(filtered, null, 2));
      }),
    );
  };
}
