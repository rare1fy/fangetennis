import sharp from 'sharp';

// Only these six paintings are scaled as a whole in m1Isles. Atlas source
// coordinates everywhere else stay in the original pixel grid.
const cup = /^m1Cup[0-5]\.png$/;
const keep = /^(m1nav05|m1faces05|wood|gold|silver)\.png$/;
const trio = /^team(Sea|Sun)\.png$/;

async function reduceColors(pixels, width, height, columns) {
  const raw = { width, height, channels: 4 };
  const output = Buffer.allocUnsafe(pixels.length);
  // Paint each athlete with a separate palette so their skin, hair and
  // highlights don't compete with the other two characters for colours.
  for (let i = 0; i < columns; i++) {
    const left = Math.round(i * width / columns);
    const span = Math.round((i + 1) * width / columns) - left;
    const indexed = await sharp(pixels, { raw })
      .extract({ left, top: 0, width: span, height })
      .png({ palette: true, colours: 256, effort: 4, dither: 0 })
      .toBuffer();
    const result = await sharp(indexed).ensureAlpha().raw().toBuffer();
    for (let y = 0; y < height; y++) {
      result.copy(output, (y * width + left) * 4, y * span * 4, (y + 1) * span * 4);
    }
  }
  // Indexed PNG alone loses alpha precision. Restore the complete plane
  // before writing a true RGBA PNG and discard invisible colour noise.
  for (let i = 3; i < pixels.length; i += 4) {
    output[i] = pixels[i];
    if (pixels[i] === 0) output[i - 1] = output[i - 2] = output[i - 3] = 0;
  }
  return sharp(output, { raw }).png({ compressionLevel: 9, adaptiveFiltering: false }).toBuffer();
}

export async function liteArt(name, source) {
  const original = { file: name, data: source };
  if (keep.test(name)) return original;
  const meta = await sharp(source).metadata();
  if (meta.isPalette) return original;
  if (!meta.hasAlpha) {
    const data = await sharp(source).jpeg({ quality: 76, mozjpeg: true, chromaSubsampling: '4:2:0' }).toBuffer();
    return data.length < source.length ? { file: name.replace(/\.png$/, '.jpg'), data } : original;
  }
  const image = sharp(source);
  if (name === 'stickerCase.png') image.resize({ width: 384, withoutEnlargement: true });
  if (cup.test(name)) image.resize({ width: 720, withoutEnlargement: true });
  const { data: pixels, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const data = await reduceColors(pixels, info.width, info.height, trio.test(name) ? 3 : 1);
  return data.length < source.length ? { file: name, data } : original;
}
