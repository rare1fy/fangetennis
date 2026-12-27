import { polishNormals } from './kit-normals.mjs';
import { fitNeutralStance } from './bind-stance.mjs';
import { fitLegs } from './fit-legs.mjs';
import { fitHinges } from './fit-hinges.mjs';
import { readMesh, embedTexture } from './mesh-io.mjs';
import { bindAnimal, paintAnimal } from './bind-animal.mjs';
import { packCast, looks } from './pack-cast.mjs';
import { registerHooks } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { transformSync } from 'esbuild';
import { AnimationClip, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const { values } = parseArgs({
  options: {
    out: { type: 'string' },
    source: { type: 'string' },
    plates: { type: 'string' },
    humans: { type: 'string' },
    albedos: { type: 'string' },
  },
});
const outDir = values.out
  ? resolve(values.out)
  : fileURLToPath(new URL('../TennisV8/models/', import.meta.url));

// Only transpile this project's source. Keep the exporter and procedural rigs
// on the same npm instance of Three.js so runtime type checks still work.
const root = new URL('../src/', import.meta.url).href;
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.startsWith(root) && specifier.startsWith('.') && !specifier.endsWith('.ts')) {
      return nextResolve(specifier + '.ts', context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (!url.startsWith(root) || !url.endsWith('.ts')) return nextLoad(url, context);
    const code = transformSync(readFileSync(new URL(url), 'utf8'), {
      loader: 'ts',
      format: 'esm',
      target: 'es2020',
      sourcefile: fileURLToPath(url),
    }).code;
    return { format: 'module', shortCircuit: true, source: code };
  },
});
const { athlete, sampleAthlete, clipspec } = await import('../src/present/athletes.ts');
const { supportShoulders } = await import('../src/present/limbIK.ts');
const { bindPlayer, installCast } = await import('../src/present/cast.ts');
installCast(readFileSync(new URL('../src/assets/cast.txt', import.meta.url), 'utf8'));
hooks.deregister();

// GLTFExporter reads blobs through FileReader. Node has Blob.arrayBuffer but
// not the browser reader, and no DOM or document is needed by these solid rigs.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend?.();
  }
};

function bakeClip(model, name, frames) {
  const times = Array.from({ length: frames + 1 }, (_, i) => i / 30);
  const bones = [model, ...Object.values(model.parts).filter((node) => node.isBone)];
  const keys = bones.map(() => ({ rot: [], pos: [], scale: [] }));
  for (let n = 0; n <= frames; n++) {
    sampleAthlete(model, name, n / frames, times[n]);
    bones.forEach((bone, k) => {
      const { rot, pos, scale } = keys[k],
        q = bone.quaternion.toArray();
      // q and -q represent the same orientation. Match signs between frames.
      if (n && q.reduce((a, x, j) => a + x * rot[4 * n - 4 + j], 0) < 0)
        for (let j = 0; j < 4; j++) q[j] *= -1;
      rot.push(...q);
      pos.push(...bone.position.toArray());
      scale.push(...bone.scale.toArray());
    });
  }
  const tracks = [];
  bones.forEach((bone, k) => {
    const { rot, pos, scale } = keys[k];
    for (const [values, d] of [
      [rot, 4],
      [pos, 3],
      [scale, 3],
    ]) {
      if (!values.every(Number.isFinite)) throw Error('Invalid pose ' + name);
      if (
        ['Sprint', 'Shuffle', 'Retreat', 'Ready', 'Portrait', 'Victory', 'Defeat'].includes(name) &&
        values.slice(-d).some((v, j) => Math.abs(v - values[j]) > 1e-6)
      )
        throw Error('Open loop ' + name + ' ' + bone.name);
    }
    tracks.push(new QuaternionKeyframeTrack(bone.name + '.quaternion', times, rot));
    for (const [key, data] of [
      ['position', pos],
      ['scale', scale],
    ]) {
      if (
        data.some((v, i) => v !== data[i % 3]) ||
        (key === 'scale' && data.some((v) => v !== 1)) ||
        (key === 'position' && (bone === model || ['Base', 'Pelvis', 'Spine'].includes(bone.name)))
      )
        tracks.push(new VectorKeyframeTrack(bone.name + '.' + key, times, data));
    }
  });
  return new AnimationClip(name, frames / 30, tracks);
}

await mkdir(outDir, { recursive: true });

const modelDir = fileURLToPath(new URL('../TennisV8/models/', import.meta.url));

for (const [look, name] of looks.entries()) {
  const id = look % 6;
  const source =
    values.source && look < 6
      ? await bindAnimal(resolve(values.source), id, athlete(id))
      : readMesh(join(look >= 12 && values.humans ? resolve(values.humans) : modelDir, name + '.glb'));
  if (look >= 12) {
    if (values.albedos) {
      const map = readFileSync(join(resolve(values.albedos), name + '.png'));
      if (
        map.toString('ascii', 12, 16) !== 'IHDR' ||
        map.readUInt32BE(16) !== 2048 ||
        map.readUInt32BE(20) !== 2048 ||
        map[25] !== 2
      )
        throw Error('Expected a 2048 square RGB albedo for ' + name);
      source.texture = map;
      source.mimeType = 'image/png';
    }
    fitNeutralStance(source);
  }
  // Repaint an already rigged Hunyuan skin without changing its UVs or weights.
  if (values.plates && look < 6) {
    source.texture = await paintAnimal(resolve(values.plates), id);
    source.mimeType = 'image/png';
  }
  const { g, bones, body } = source;
  polishNormals(g, body);
  if (look >= 12 && !body.hingeVersion) {
    await fitLegs(source, name.slice(0, -5));
    await fitHinges(source, name.slice(0, -5));
    polishNormals(g, body);
  }
  const provenance = source.provenance;
  if (look < 6 && !provenance)
    throw Error('Use --source with the generated Hunyuan meshes and the matching orthographic views');
  function rig() {
    const m = athlete(id, look);
    if (!bones.every((b, i) => b.name === m.skin.skeleton.bones[i].name))
      throw Error('Incompatible skeleton ' + name);
    m.userData.look = look;
    bindPlayer(
      m,
      g,
      bones.map((b) => b.translation ?? [0, 0, 0]),
      body,
    );
    return m;
  }
  const player = rig();
  const clips = clipspec.map(([key, frames]) => bakeClip(player, key, frames));
  // Show the chibi's hands and shirt clearly in static GLB viewers. The
  // bind matrices are already fixed; each motion keys both arms explicitly.
  const display = rig();
  if (look >= 12) {
    display.parts.ArmL.rotation.z = 0.62;
    display.parts.ArmR.rotation.z = -0.62;
    supportShoulders(display);
  }
  const bytes = embedTexture(
    Buffer.from(
      await new GLTFExporter().parseAsync(display, {
        binary: true,
        animations: clips,
      }),
    ),
    source,
    { body, provenance },
  );
  const data = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
  if (
    data.skins?.[0]?.joints.length !== (look >= 12 ? 29 : 27) ||
    data.animations.length !== clips.length ||
    clips.some((c, i) => c.name !== data.animations[i].name)
  )
    throw Error('Missing clips');
  await writeFile(join(outDir, name + '.glb'), bytes);
  console.log(name, bytes.length, g.index.count / 3, data.animations.length);
}
await packCast(
  outDir,
  values.out ? outDir : fileURLToPath(new URL('../src/assets/', import.meta.url)),
  looks,
);
