import { readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';
import { previewCast } from '../tools/preview.mjs';
import { athlete, sampleAthlete } from '../src/present/athletes';
import { installCast } from '../src/present/cast';
import { dressPlayer } from '../src/present/detail';
import { disposeScenes } from '../src/present/dispose';

const records = JSON.parse(readFileSync('src/assets/cast.txt', 'utf8'));
const pack = () => previewCast(records, (_, id) => 'mesh-' + id);

test('all court streams restore the exact authored mesh without rebinding animated bones', async () => {
  const previews = await pack();
  const load = vi.fn(async (path: string, id: number) => {
    expect(path).toBe('mesh-' + id);
    return Buffer.from(records[id].data, 'base64');
  });
  installCast(records);
  const cast = records.map((record, id) => (record ? athlete(id % 6, id) : null));
  installCast(previews, undefined, load);
  let requests = 0;
  for (const [id, record] of records.entries()) {
    if (!record) continue;
    const actor = athlete(id % 6, id);
    const preview = actor.skin.geometry;
    const released = vi.fn();
    preview.addEventListener('dispose', released);
    expect(load).toHaveBeenCalledTimes(requests);
    expect(preview.index.array.every((i) => i < preview.attributes.position.count)).toBe(true);
    if (id !== 12) {
      expect(preview.index.count).toBeLessThan(record.faces * 3);
      requests++;
    }
    sampleAthlete(actor, 'Portrait', 0.3, 0.5);
    const pose = actor.skin.skeleton.bones.map((b) => b.quaternion.toArray());
    const bind = actor.skin.skeleton.boneInverses.map((m) => m.toArray());
    dressPlayer(actor);
    dressPlayer(actor);
    await Promise.resolve();
    expect(load).toHaveBeenCalledTimes(requests);
    expect(released).toHaveBeenCalledTimes(id === 12 ? 0 : 1);
    expect(actor.skin.skeleton.bones.map((b) => b.quaternion.toArray())).toEqual(pose);
    expect(actor.skin.skeleton.boneInverses.map((m) => m.toArray())).toEqual(bind);
    const final = actor.skin.geometry;
    const original = cast[id].skin.geometry;
    expect(Buffer.from(final.index.array.buffer).equals(Buffer.from(original.index.array.buffer))).toBe(true);
    for (const key of Object.keys(original.attributes)) {
      const expected = original.attributes[key].array;
      const actual = final.attributes[key].array;
      expect(actual.length).toBe(expected.length);
      expect(
        actual.every((v, i) => v === expected[i]),
        id + ' ' + key,
      ).toBe(true);
    }
    disposeScenes(actor, cast[id]);
  }
});

test('a late stream cannot resurrect a released player and retries leave previews playable', async () => {
  const previews = await pack();
  let finish: (data: string) => void;
  const load = vi
    .fn(() => new Promise<string>((resolve) => (finish = resolve)))
    .mockRejectedValueOnce(Error('offline'));
  installCast(previews, undefined, load);
  const live = athlete(1, 1),
    gone = athlete(1, 1);
  const preview = live.skin.geometry,
    released = gone.skin.geometry;
  vi.useFakeTimers();
  try {
    dressPlayer(live);
    await Promise.resolve();
    dressPlayer(live);
    expect(load).toHaveBeenCalledTimes(1);
    expect(live.skin.geometry).toBe(preview);
    vi.advanceTimersByTime(501);
    dressPlayer(live);
    dressPlayer(gone);
    expect(load).toHaveBeenCalledTimes(2);
    disposeScenes(gone);
    finish(records[13].data);
    await Promise.resolve();
    expect(live.skin.geometry.index.count).toBe(records[13].faces * 3);
    expect(gone.skin.geometry).toBe(released);
  } finally {
    vi.useRealTimers();
    disposeScenes(live);
  }
});
