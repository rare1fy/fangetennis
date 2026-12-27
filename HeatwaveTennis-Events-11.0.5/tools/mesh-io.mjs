// Minimal tightly packed, single-skin GLB reader for our character pipeline.
import { readFileSync } from 'node:fs';
import * as T from 'three';

export function readMesh(path) {
  const file = readFileSync(path),
    end = 20 + file.readUInt32LE(12);
  const json = JSON.parse(file.toString('utf8', 20, end));
  const view = (k) => {
    const { byteOffset = 0, byteLength, byteStride } = json.bufferViews[k];

    return file.subarray(end + 8 + byteOffset, end + 8 + byteOffset + byteLength);
  };
  const attribute = (i) => {
    const { componentType, type, bufferView, count, normalized = false, byteOffset = 0 } = json.accessors[i];
    const array = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[
      componentType
    ];
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[type],
      data = view(bufferView);
    if (
      (json.bufferViews[bufferView].byteStride ?? n * array.BYTES_PER_ELEMENT) !==
      n * array.BYTES_PER_ELEMENT
    )
      throw Error('Interleaved stream ' + path);
    return new T.BufferAttribute(
      new array(data.buffer, data.byteOffset + byteOffset, n * count),
      n,
      normalized,
    );
  };
  const p =
    json.meshes.flatMap((m) => m.primitives).find((p) => p.attributes.JOINTS_0 != null) ??
    json.meshes[0].primitives[0];
  const g = new T.BufferGeometry().setIndex(attribute(p.indices));
  const tags = {
    POSITION: 'position',
    NORMAL: 'normal',
    TEXCOORD_0: 'uv',
    COLOR_0: 'color',
    WEIGHTS_0: 'skinWeight',
    JOINTS_0: 'skinIndex',
  };
  for (const [key, v] of Object.entries(p.attributes)) if (tags[key]) g.setAttribute(tags[key], attribute(v));
  const image = json.images?.[0];
  const bones = json.skins?.[0].joints.map((i) => json.nodes[i]);
  const body = json.extras?.body ?? json.nodes.find((n) => n.extras?.body)?.extras.body;
  return {
    g,
    bones,
    body,
    provenance: json.extras?.provenance,
    texture: image && view(image.bufferView),
    mimeType: image?.mimeType,
  };
}

// Write a single embedded albedo without a DOM or a separate texture directory.
export function embedTexture(bytes, { texture, mimeType }, extras) {
  const end = 20 + bytes.readUInt32LE(12),
    data = JSON.parse(bytes.toString('utf8', 20, end));
  data.extras = extras;
  const pad = (n) => Buffer.alloc((4 - (n % 4)) % 4);
  let bin = bytes.subarray(end + 8);
  if (texture) {
    const i = data.bufferViews.push({ buffer: 0, byteOffset: bin.length, byteLength: texture.length }) - 1;
    data.images = [{ mimeType, bufferView: i }];
    data.textures = [{ source: 0, sampler: 0 }];
    data.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }];
    const p = data.meshes.flatMap((m) => m.primitives).find((p) => p.attributes.JOINTS_0 != null);
    data.materials[p.material].pbrMetallicRoughness.baseColorTexture = { index: 0 };
    bin = Buffer.concat([bin, texture, pad(texture.length)]);
  }
  data.buffers[0].byteLength = bin.length;
  const encoded = Buffer.from(JSON.stringify(data)),
    json = Buffer.concat([encoded, pad(encoded.length).fill(32)]);
  const buffer = Buffer.concat([bytes.subarray(0, 20), json, bytes.subarray(end, end + 8), bin]);
  buffer.writeUInt32LE(buffer.length, 8);
  buffer.writeUInt32LE(json.length, 12);
  buffer.writeUInt32LE(bin.length, 20 + json.length);
  return buffer;
}
