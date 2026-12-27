import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import sharp from 'sharp';

// Both packers read the source tree relative to this file. Only an explicit
// --out path is relative to the calling terminal.
export async function atlasFiles(name) {
  const { values } = parseArgs({
    options: {
      out: { type: 'string' },
      check: { type: 'boolean' },
      preview: { type: 'boolean' }, // Existing gear preview command.
    },
  });
  const { check, out, preview } = values;
  assert(!(check && (out || preview)), 'Use --check alone to compare without writing files.');
  const root = fileURLToPath(new URL('../', import.meta.url));
  const target = resolve(out || join(root, 'review-art'));
  const original = join(root, 'src', 'assets', name + '.png');
  const dest = join(target, name + '.png');
  const dir = join(target, name);
  const review = join(target, 'review');
  if (!check) {
    assert(relative(original, dest), 'Export to a staging folder outside src/assets.');
    await mkdir(dir, { recursive: true });
    await mkdir(review, { recursive: true });
  }
  return {
    dir,
    review,
    check,
    source: (index) => join(root, 'art-source', name, index + '.png'),
    async finish(png) {
      if (!check) {
        await writeFile(dest, png);
        console.log('Exported', dest);
        return;
      }
      // Compare decoded pixels so different PNG encoders can reproduce the artwork.
      const decode = (buffer) => sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const expected = await decode(await readFile(original));
      const actual = await decode(png);
      assert.equal(actual.info.width, expected.info.width);
      assert.equal(actual.info.height, expected.info.height);
      assert(actual.data.equals(expected.data), name + '.png differs from the game atlas.');
      console.log(name + '.png', actual.info.width + '×' + actual.info.height, 'RGBA match');
    },
  };
}
