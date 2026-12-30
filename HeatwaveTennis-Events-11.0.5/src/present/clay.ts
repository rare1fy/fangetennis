import * as T from 'three';
import type { Athlete } from './athletes';
import type { CourtFrame } from './state';
import type { ShoeImpulse } from './motion';

// One instanced quad per shoe plus a broader contact patch beneath each
// actor's centre of mass. The height column carries opacity because
// all vertices lie at y=0. Light contact remains visible on low quality.
export function createClay(scene: T.Scene) {
  const contact = new T.InstancedMesh(
    new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      depthWrite: false,
      transparent: true,
      vertexShader: `varying vec2 v;varying float strength;
      void main(){v=uv*2.-1.; strength=instanceMatrix[1][1];
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;varying float strength;
      void main(){float a=max(0.,1.-dot(v,v));gl_FragColor=vec4(.105,.051,.164,a*a*strength);}`,
    }),
    6,
  );
  const grains = new T.InstancedMesh(
    new T.IcosahedronGeometry(1),
    new T.MeshBasicMaterial({ color: 0xffd18c }),
    48,
  );
  contact.frustumCulled = grains.frustumCulled = false;
  contact.instanceMatrix.setUsage(T.DynamicDrawUsage);
  grains.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(contact, grains);
  // One batch of short, tapered scuffs. Their origin stays on the court as
  // the shoe pushes off. The fragments are depth-tested behind the player.
  const blade = new T.BufferGeometry();
  blade.setAttribute('position', new T.Float32BufferAttribute([
    0, 0, 0, -1, 0, 0.18, 0, 0, 1,
    0, 0, 1, 1, 0, 0.18, 0, 0, 0,
  ], 3));
  const scuffs = new T.InstancedMesh(
    blade,
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.92 }),
    6,
  );
  scuffs.instanceMatrix.setUsage(T.DynamicDrawUsage);
  // Declare the actual instance-colour shader variant before court warmup.
  scuffs.instanceColor = new T.InstancedBufferAttribute(new Float32Array(scuffs.count * 3), 3)
    .setUsage(T.DynamicDrawUsage);
  scuffs.frustumCulled = false;
  scuffs.visible = false;
  scene.add(scuffs);
  const strokes = [0, 1].map(() => ({ born: -1, x: 0, z: 0, yaw: 0, force: 0, stop: false }));
  const cut = new T.Color(0xffe078), drive = new T.Color(0x72f4ff), highlight = new T.Color(0xfffcef);
  const shoe = new T.Vector3(),
    instance = new T.Object3D();
  const pool = Array.from({ length: 48 }, () => ({ born: -1, x: 0, z: 0, vx: 0, vz: 0, vy: 0, size: 0 }));
  let next = 0,
    now = -1,
    drop = -100,
    enabled = false,
    motion = false;
  function spray(x: number, z: number, count: number, force: number, push?: ShoeImpulse) {
    if (!enabled) return;
    for (let i = 0; i < count; i++) {
      const slot = next++ % pool.length,
        p = pool[slot];
      const a = slot * 2.4,
        speed = force * (0.6 + ((slot * 17) % 11) * 0.23);
      p.born = now;
      p.x = x;
      p.z = z;
      p.vx = Math.sin(a) * speed + (push ? 3.4 * push.x * force : 0);
      p.vz = Math.cos(a) * speed + (push ? 3.4 * push.z * force : 0);
      p.vy = force * (1.28 + ((slot * 19) % 13) * 0.106);
      p.size = 0.036 + force * (slot % 6) * 0.009;
    }
  }
  function begin(state: CourtFrame, compact: boolean, rain: number) {
    motion = state.motionOK && state.phase === 'live';
    enabled = !compact && motion;
    if (!motion || state.time < now) for (const s of strokes) s.born = -1;
    if (!enabled || state.time < now) for (const p of pool) p.born = -1;
    now = state.time;
    if (state.lastMark && state.lastDrop !== drop && now - state.lastDrop < 0.16)
      spray(state.lastMark.x, state.lastMark.z, 10, 1.1);
    drop = state.lastDrop;
    grains.material.color.setHex(rain > 0.35 || state.ace || state.courtId === 2 ? 0xa3eeff : 0xffcd8c);
  }
  function plant(m: Athlete, side: number, push?: ShoeImpulse) {
    const stroke = strokes[side];
    let best = -Infinity;
    let height = 0;
    for (let j = 0; j < 2; j++) {
      (j ? m.parts.ShoeL : m.parts.ShoeR).getWorldPosition(shoe);
      // The vinyl ankle is 75 mm above the sole before the rig's 3.5x scale.
      const lift = Math.min(1, Math.max(0, shoe.y - 0.025 - 0.075 * 3.5 * m.scale.x));
      if (motion && push && lift < 0.21) {
        const load = shoe.x * push.x + shoe.z * push.z - lift * 3;
        if (load > best) {
          best = load;
          stroke.x = shoe.x;
          stroke.z = shoe.z;
        }
      }
      height += lift * .5;
      const r = (.38 + lift * .21) * m.scale.x;
      instance.position.set(shoe.x, 0.039, shoe.z);
      instance.rotation.set(0, m.rotation.y, 0);
      instance.scale.set(r, .54 / (1 + lift * 9), r * 1.56);
      instance.updateMatrix();
      contact.setMatrixAt(side * 2 + j, instance.matrix);
    }
    const spread = (.91 + .28 * height) * m.scale.x;
    instance.position.set(m.position.x, .035, m.position.z);
    instance.scale.set(spread, .23 / (1 + height * 4), spread * .72);
    instance.updateMatrix();
    contact.setMatrixAt(4 + side, instance.matrix);
    if (push && best > -Infinity) {
      stroke.yaw = Math.atan2(push.x, push.z);
      stroke.born = now;
      stroke.force = push.strength;
      stroke.stop = push.braking;
      spray(stroke.x, stroke.z, push.braking ? 10 : 6, stroke.force, push);
    }
  }
  function finish() {
    contact.instanceMatrix.needsUpdate = true;
    let marks = 0;
    for (const s of strokes) {
      const age = (now - s.born) / (s.stop ? 0.21 : 0.145);
      if (s.born < 0 || age < 0 || age >= 1) continue;
      const burst = 1 - (1 - age) ** 3;
      for (let lane = -1; lane <= 1; lane++) {
        const angle = s.yaw + lane * 0.44;
        const travel = 0.08 + burst * (lane ? 0.52 : 0.74) * s.force;
        instance.position.set(s.x + Math.sin(angle) * travel, 0.05, s.z + Math.cos(angle) * travel);
        instance.rotation.set(0, angle, 0);
        const tail = (1 - age * age) * s.force;
        instance.scale.set(0.072 * tail, 1, (lane ? 0.67 : 0.98) * tail * (0.52 + 0.48 * burst));
        instance.updateMatrix();
        scuffs.setMatrixAt(marks, instance.matrix);
        scuffs.setColorAt(marks++, lane ? (s.stop ? cut : drive) : highlight);
      }
    }
    scuffs.count = marks;
    scuffs.visible = marks > 0;
    if (marks) {
      scuffs.instanceMatrix.needsUpdate = true;
      scuffs.instanceColor!.needsUpdate = true;
    }
    let count = 0;
    if (enabled)
      for (const p of pool) {
        if (p.born < 0) continue;
        const t = now - p.born,
          life = p.vy / 7.5;
        if (t < 0 || t >= life) {
          p.born = -1;
          continue;
        }
        instance.position.set(p.x + p.vx * t, 0.047 + t * (p.vy - 7.5 * t), p.z + p.vz * t);
        instance.rotation.set(8 * t + p.x, 0, 11 * t + p.z);
        const s = p.size * (1 - (t / life) ** 2);
        instance.scale.set(s * 1.5, s * 0.67, s);
        instance.updateMatrix();
        grains.setMatrixAt(count++, instance.matrix);
      }
    grains.count = count;
    grains.visible = count > 0;
    if (count) grains.instanceMatrix.needsUpdate = true;
  }
  return { begin, plant, spray, finish };
}
