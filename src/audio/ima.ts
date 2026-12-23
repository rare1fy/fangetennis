// The lobby uses a mono 24 kHz IMA WAV. Decode the same complete blocks
// on both hosts, including WeChat engines without native ADPCM support.
const steps = [
  7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97,
  107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724,
  796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026,
  4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500,
  20350, 22385, 24623, 27086, 29794, 32767,
];
const adjust = [-1, -1, -1, -1, 2, 4, 6, 8];

export function decodeLoop(file: ArrayBuffer) {
  const h = new DataView(file);
  const block = h.getUint16(32, true),
    frames = h.getUint16(38, true);
  const count = h.getUint32(48, true),
    size = h.getUint32(56, true);
  if (
    h.getUint16(20, true) !== 17 ||
    h.getUint16(22, true) !== 1 ||
    h.getUint32(24, true) !== 24000 ||
    h.getUint16(34, true) !== 4 ||
    h.getUint32(40) !== 0x66616374 ||
    h.getUint32(52) !== 0x64617461 ||
    size + 60 !== file.byteLength ||
    block < 5 ||
    size % block !== 0 ||
    frames !== 1 + 2 * (block - 4) ||
    count !== frames * (size / block)
  )
    throw new Error('Expected complete mono 24 kHz IMA WAV blocks');

  const pcm = new Int16Array(count);
  let pos = 0;
  for (let start = 60; start < file.byteLength; start += block) {
    let value = h.getInt16(start, true),
      index = h.getUint8(start + 2);
    if (index > 88) throw new Error('Bad IMA block');
    pcm[pos++] = value;
    for (let at = start + 4; at < start + block; at++) {
      const byte = h.getUint8(at);
      for (let shift = 0; shift <= 4; shift += 4) {
        const code = (byte >> shift) & 15;
        const step = steps[index];
        let diff = step >> 3;
        if (code & 4) diff += step;
        if (code & 2) diff += step >> 1;
        if (code & 1) diff += step >> 2;
        value = Math.max(-32768, Math.min(32767, value + (code & 8 ? -diff : diff)));
        index = Math.max(0, Math.min(88, index + adjust[code & 7]));
        pcm[pos++] = value;
      }
    }
  }
  return pcm;
}
