import { activeRacket, equipRacket } from "./rackets";
import { courtEvents } from "./courtEvents";
import { crowdTurns, tideOpen } from "../core/courtRules";
import { eventPennants } from "./eventPennants";
import { athlete, play } from "./vinyl";
import { updateEchoes, type Echo } from "./courtEcho";
import { vinylPose, vinylUpper } from "./Vinyl42.mjs";
import * as T from "three";
import { athlete as podiumPlayer, pose, emotion, type Athlete } from "./athletes";
import { batchCourtSkin } from "./courtSkin";
import { createRallyPose } from "./eventsPose";
import { frameCourt } from "./direction";
import { createClay } from "./clay";
import { createArena, harborLights } from "./arena";
import { grandstand } from "./grandstand";
import {
  clamp,
  type Swing,
  type FootPlant,
} from "./motion";
import type { CourtFrame } from "./state";
import { createRibbons } from "./ribbons";
import { disposeScenes } from "./dispose";

type DrawCourt = (scene: T.Scene, camera: T.PerspectiveCamera) => void;
type Footprint = T.Mesh<T.CircleGeometry, T.MeshBasicMaterial> & {
  born: number;
};
type Footsteps = Footprint[] & {
  atTime?: number;
};

type BenchSeat = {
  x: number;
  z: number;
  s: number;
  id?: number;
  model?: Athlete;
  pool?: Athlete[];
  beam: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial | T.MeshBasicMaterial>;
};

export function createCourt(
  renderer: T.WebGLRenderer,
  drawCourt: DrawCourt,
  initial: CourtFrame,
  makeCanvas: (width: number, height: number) => HTMLCanvasElement,
  software = false,
  groupSkin = false,
) {
  let state = initial;
  const V = T.Vector3,
    scene = new T.Scene(),
    camera = new T.PerspectiveCamera(51, 9 / 16, 0.1, 260);
  // The court root never moves. Prevent an unnecessary forced traversal of
  // hidden bench, doubles and effects rigs retained for later rallies.
  scene.matrixAutoUpdate = false;
  const hidden: T.Object3D[] = [];
  const {
    box,
    oval3,
    batchScenery,
    choiceSeed,
    rim,
    sphere,
    stage,
    sun,
    unit,
    weather,
    mats,
    dummy,
  } = createArena(scene);
  // Match the selection screen's shader warmup to the first software draw.
  if (software) sun.castShadow = state.qualityMode === "高清";
  const rallyPose = createRallyPose(true);
  const clay = createClay(scene);
  const { dragon, crestGeo, scalePart, ribbons, flightGlow } = createRibbons(
    scene,
    camera,
    dummy,
    sphere,
    () => state,
  );
  // Mentors may join on the same point. Keep their per-material layer
  // values while reusing programs already drawn by the two starters.
  const shareLayers = !software && renderer.capabilities?.isWebGL2 === true &&
    renderer.extensions.has("KHR_parallel_shader_compile");
  const courtAthlete = (id: number, opaque = true) => {
    const model = athlete(id, opaque, software, shareLayers);
    if (opaque && groupSkin) batchCourtSkin(model);
    return model;
  };
  const models: Athlete[] = [];
  function player(i: number) {
    if (models[i]) return models[i];
    const a = courtAthlete(i);
    a.traverse((m) => {
      if (m instanceof T.Mesh && m.geometry.attributes.position.count > 60)
        m.castShadow = true;
    });
    scene.add(a);
    models[i] = a;
    return a;
  }
  // WebGLRenderer.compile only visits colour materials. Warm the court's
  // two depth variants in the shadow pass colour space while waiting in a
  // room. Keep their cache references until this renderer is disposed.
  const depthProbes: T.MeshDepthMaterial[] = [];
  function prepareShadows() {
    const target = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
    const previous = renderer.getRenderTarget();
    const probes = new T.Scene();
    const geometry = new T.BufferGeometry();
    const mapped = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.BackSide, map: penumbra });
    const skinned = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.BackSide });
    depthProbes.push(mapped, skinned);
    probes.add(new T.Mesh(geometry, mapped), new T.SkinnedMesh(geometry, skinned));
    try {
      renderer.setRenderTarget(target);
      renderer.compile(probes, camera, scene);
    } finally {
      renderer.setRenderTarget(previous);
      target.dispose();
      geometry.dispose();
    }
  }
  let queuedShaders = false;
  // r162 defers shader reflection until the first draw. Use one existing
  // menu idle slot per completed program. Never wait for linking or drain
  // this list on a countdown frame.
  const menuPrograms: (T.WebGLProgram & { isReady?(): boolean })[] = [];
  function prepare(hero: number, idle = false) {
    // Reuse the ordinary six-slot roster instead of keeping a separate
    // preview model. Mentors and opponents are still chosen by the match.
    if (!models[hero]) player(hero).visible = false;
    // r162 queues shader links in compile() and reads uniforms on first
    // draw. Submit while choosing a match, never block waiting for a program.
    if (!queuedShaders) {
      if (renderer.extensions.has("KHR_parallel_shader_compile")) {
        const programs = idle && groupSkin ? renderer.info?.programs : undefined;
        const count = programs?.length ?? 0;
        // The local racket is fitted lazily during matches. Queue its actual
        // colour shader while the player is still in the room.
        if (programs && hero === state.hero) {
          equipRacket(models[hero].parts.Racket, activeRacket(state, 0), 0, -1, false, false, state.islands?.m1?.wear.racket);
        }
        renderer.compile(scene, camera);
        if (programs && sun.castShadow && state.qualityMode !== "流畅") prepareShadows();
        if (programs) menuPrograms.push(...programs.slice(count));
      }
      queuedShaders = true;
    } else if (idle && menuPrograms.length) {
      const program = menuPrograms[0];
      if (program.program && program.isReady && renderer.info.programs?.includes(program)) {
        if (!program.isReady()) return false;
        program.getUniforms();
      }
      menuPrograms.shift();
    }
    return menuPrograms.length === 0;
  }
  const shade = (
    x: number,
    z: number,
    a: number,
    b: number,
    opacity: number,
  ) => {
    let shadow = new T.Mesh(
      new T.CircleGeometry(1, 40),
      new T.MeshBasicMaterial({
        color: 0x291c3b,
        transparent: true,
        opacity,
        depthWrite: false,
      }),
    );
    shadow.rotation.x = -Math.PI * 0.5;
    shadow.scale.set(a, b, 1);
    shadow.position.set(x, 0.035, z);
    scene.add(shadow);
    return shadow;
  };

  const blur = makeCanvas(64,64);
  const mask = blur.getContext("2d")!;
  const falloff = mask.createRadialGradient(32,32,0,32,32,32);
  falloff.addColorStop(0,"#fff");
  falloff.addColorStop(.49,"#ffffffca");
  falloff.addColorStop(1,"#ffffff00");
  mask.fillStyle = falloff;
  mask.fillRect(0,0,64,64);
  const penumbra = new T.CanvasTexture(blur);
  const strands = [0, 1, 2].map(() => {
    let a = shade(0, 0, 0.385, 0.18, 0.56);
    a.material.map = penumbra;
    return a;
  });
  const projected = new V();
  function project(x: number, z: number, h = 0) {
    const p = projected.set(x, h, z).applyMatrix4(camera.matrixWorldInverse);
    const s = (800 * camera.projectionMatrix.elements[5]) / Math.max(1, -p.z);
    p.applyMatrix4(camera.projectionMatrix);
    return [450 + p.x * 450, 800 - p.y * 800, s];
  }
  // Stencilled court lettering remains in perspective with the baseline.
  const mark = makeCanvas(1024, 176);
  const ink = mark.getContext("2d");
  ink.fillStyle = "#ffffff";
  ink.textAlign = "center";
  ink.font = "italic 1000 112px Arial Black,Arial";
  ink.fillText("HEATWAVE", 570, 134);
  ink.save();
  ink.translate(164, 91);
  ink.rotate(-0.65);
  ink.beginPath();
  ink.arc(0, 0, 54, 0, Math.PI * 2);
  ink.fill();
  ink.globalCompositeOperation = "destination-out";
  ink.lineWidth = 9;
  for (let j of [-1, 1]) {
    ink.beginPath();
    ink.arc(j * 88, 0, 66, 0, Math.PI * 2);
    ink.stroke();
  }
  ink.restore();
  const logo = new T.Mesh(
    new T.PlaneGeometry(6.92, 1.36),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(mark),
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    }),
  );
  logo.rotation.x = -Math.PI / 2;
  logo.position.set(0, 0.011, 13.37);
  scene.add(logo);
  const fans: number[][] = [];
  const neon = new T.MeshBasicMaterial({ color: 0xffebbe });
  for (let side of [-1, 1]) {
    for (let row = 0; row < 3; row++) {
      box(
        side * (8.78 + row * 0.88),
        row * 0.63,
        -1,
        0.96,
        0.79,
        26.2,
        0x233958,
      );
      box(0, row * 0.63, -14.35 - row * 0.9, 16, 0.82, 0.96, 0x233958);
      for (let j = 0; j < 27; j++)
        fans.push([
          side * (8.78 + row * 0.88),
          row * 0.63,
          -13.6 + j * 0.97,
          j,
        ]);
      for (let j = 0; j < 8; j++)
        fans.push([
          side * (0.47 + j * 0.96),
          row * 0.63,
          -14.35 - row * 0.9,
          j,
        ]);
    }
    for (let j = 0; j < 6; j++) {
      box(
        side * (4.24 + j * 0.45),
        0.023,
        13.38,
        0.25,
        0.024,
        0.082,
        0xffebbe,
      ).material = neon;
    }
    box(side * 7.87, 1.55, -10.98, 0.069, 1.66, 0.069, 0x153052);
    box(side * 7.87, 2.38, -10.98, 0.115, 0.14, 0.115, 0xffffff).material = neon;
    box(side * 8.01, 0.8, -1, 0.08, 0.09, 26, 0xffebbe).material = neon;
  }
  const crowd = grandstand(scene, fans, choiceSeed);
  // The surface expands the lens for the actual display immediately before
  // rendering. Cull here, after that adjustment and before instance uploads.
  scene.onBeforeRender = (_renderer, _scene, lens) => {
    crowd.update(state, compact, lens);
    cullDeck?.(lens);
  };
  const lights = harborLights(scene);
  // Ground decals participate in the court depth test. Opaque shoes occlude the ring.
  function decal(
    size: number,
    uniforms: Record<string, T.IUniform>,
    fragmentShader: string,
  ) {
    const m = new T.Mesh(
      new T.PlaneGeometry(size, size),
      new T.ShaderMaterial({
        uniforms,
        transparent: true,
        depthTest: true,
        depthWrite: false,
        vertexShader: `varying vec2 st;void main(){st=2.*uv-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: "varying vec2 st;uniform float clock;" + fragmentShader,
      }),
    );
    m.rotation.x = -Math.PI / 2;
    scene.add(m);
    return m;
  }

  const targets = [0, 1, 2].map(() =>
    decal(
      4.9,
      {
        clock: { value: 0 },
        eta: { value: 1 },
        charge: { value: 0 },
        ghost: { value: 0 },
        standing: { value: 0 },
        spin: { value: 0 },
      },
      `
      uniform float eta,charge,ghost,standing,spin;
      float band(float d,float w){return 1.-smoothstep(w,w+.012,abs(d));}
      void main(){
        float r=length(st);
        vec2 p=abs(st);
        float dotRadius=.094+.23*eta;
        float inner=band(r-dotRadius,.015);
        float rim=band(r-.598,.030);
        float bound=band(r-.666,.018);
        float edge=band(r-.648,.048);
        vec2 arrow=vec2(max(p.x,p.y),min(p.x,p.y));
        float tip=.691+.081*eta;
        float arrowDelta=max(arrow.y-.56*(arrow.x-tip),arrow.x-tip-.188);
        float triangle=1.-smoothstep(-.004,.007,arrowDelta);
        float outline=1.-smoothstep(.012,.024,arrowDelta);
        float bull=1.-smoothstep(.046,.062,r);
        float area=1.-smoothstep(.59,.61,r);
        float side=step(.5,abs(spin))*band(st.x*sign(spin)+abs(st.y)-.37,.014)*(1.-smoothstep(.091,.117,abs(st.y)));
        vec3 yellow=vec3(1.,.851,.086);
        vec3 green=vec3(.53,1.,.084);
        vec3 tone=mix(mix(yellow,green,standing),vec3(.85,.57,1.),ghost);
        float chargeRing=charge*band(r-.518,.008);
        float paint=max(max(bull,max(rim,inner)),max(triangle,max(chargeRing,side)));
        vec3 c=mix(tone,vec3(.019,.105,.297),max(edge,outline));
        c=mix(c,vec3(1.),bound);
        c=mix(c,tone,paint);
        gl_FragColor=vec4(c,max(max(.26*area,paint),max(edge,outline)));
      }`,
    ),
  );
  // Equal world-space axes let the camera project the complete foot ring.
  const stance = decal(
    2.62,
    { clock: { value: 0 }, standing: { value: 0 } },
    `
    uniform float standing;
    void main(){
      float radius=length(st);
      float d=abs(radius-.855);
      float aa=clamp(.55*fwidth(radius),.006,.05);
      float rim=1.-smoothstep(.076-aa,.076+aa,d);
      float core=1.-smoothstep(.048-aa,.048+aa,d);
      vec3 hue=mix(vec3(.18,.93,1.),vec3(.52,1.,.09),standing);
      vec3 edge=mix(vec3(.016,.15,.36),hue,core);
      float glow=.16*smoothstep(.57,.81,radius)*(1.-smoothstep(.84,.99,radius));
      gl_FragColor=vec4(mix(hue,edge,rim),max(glow,rim*.94));
    }`,
  );
  function showTargets() {
    const p = state.ball;
    const incoming = state.phase === "live" && !p.to;
    const zone = incoming ? state.contactZone() : null;
    // This is the same ready flag as the simulation and the "已到位" prompt.
    const standing = zone?.ready ? 1 : 0;
    stance.visible = state.phase === "ready" || incoming;
    if (stance.visible) {
      stance.position.set(state.x, 0.034, state.z);
      stance.material.uniforms.standing.value = standing;
    }
    targets.forEach((m, i) => {
      m.visible =
        incoming &&
        !(p.split && p.trimmed && i === p.cutLane) &&
        (!p.hidden || p.warn) &&
        (!p.bounced || state.time - state.lastDrop < 0.29) &&
        (!i ||
          (i === 1 && p.warn && (p.combo === "14" || p.combo === "54")) ||
          (!!p.split && (!!p.dest || i === 1)));
      if (!m.visible) return;
      const fakeZ = p.fakeDepth ?? p.tz;
      m.position.set(
        p.warn
          ? (i ? -1 : 1) * p.fakeX
          : p.dest && p.split
            ? p.dest[i]
            : i
              ? (p.fakeTarget ?? -p.tx)
              : zone.x,
        0.028,
        i ? fakeZ : zone.z,
      );
      const U = m.material.uniforms;
      U.eta.value = clamp(1 - p.age / Math.max(0.001, p.duration), 0, 1);
      U.charge.value = Math.min(1, (p.plant || 0) / 0.19);
      U.standing.value = standing;
      U.ghost.value = p.split || p.warn ? 1 : 0;
      U.spin.value = p.split ? 0 : p.spin || 0;
      const k = p.split ? 0.75 : 1;
      m.scale.set(k, 0.82 * k, 1);
    });

  }
  const sigil = decal(
    7.6,
    {
      clock: { value: 0 },
      age: { value: 0 },
      kind: { value: 0 },
      tone: { value: new T.Color() },
    },
    `
 uniform float age,kind;uniform vec3 tone;
 float ink(float d,float w){return 1.-smoothstep(w,w+.014,abs(d));}
 void main(){
 float r=length(st),a=atan(st.y,st.x),s=age;
 float wave=.14+.78*(1.-pow(1.-s,3.));
 float ring=ink(r-wave,.009)+.65*ink(r-wave+.057,.003)*step(.32,sin(a*26.-s*15.));
 float form=0.;
 if(kind==0.)form=pow(max(0.,sin(12.*a-6.*r+2.*s)),4.)*ink(r-.51*wave-.1*sin(a*12.-6.*r),.09);
 else if(kind==1.)form=ink(r-wave*.69-.095*asin(sin(a*9.+s*9.))-.03*sin(a*43.),.014);
 else if(kind==2.){
  // Fold into six sectors for a branching ice crystal.
  float angle=abs(mod(a+.523599,1.047198)-.523599);
  vec2 q=r*vec2(cos(angle),sin(angle))/wave;
  float branches=max(ink(q.x-q.y-.36,.018),ink(q.x-q.y-.58,.015));
  form=max(ink(q.y,.014)*step(q.x,.93),branches*step(q.y,.19));
  ring=ink(r-wave,.009)*step(.82,cos(6.*a));
 }
 else if(kind==3.)form=ink(sin(a*2.-r*10.+s*12.)*.22,.027)*step(r,wave);
 else if(kind==4.)form=ink(r-.55*wave-.18*sin(a*3.-s*8.),.026)+ink(r-.55*wave+.18*sin(a*3.-s*8.),.012);
 else form=ink(r-wave*.74,.011)+step(.85,cos(a*24.))*ink(r-.58*wave,.045)+ink(sin(a-s*11.)*r,.009)*step(r,wave*.55);
 float light=clamp(ring+form,0.,1.);
 gl_FragColor=vec4(mix(tone,vec3(1.),.62*light),(.92*light+.29*exp(-abs(r-wave)*18.))*(1.-smoothstep(.46,1.,s)));
 }`,
  );
  const flecks = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
    48,
  );
  flecks.frustumCulled = false;
  scene.add(flecks);
  function powerFX() {
    const t = state.focus
      ? clamp(
          (state.time - state.focus.time + 0.38 - state.hitstop) / 0.94,
          0,
          1,
        )
      : 1;
    sigil.visible = flecks.visible = t < 1;
    if (t === 1) return 0;
    const id = state.focus.id,
      col = state.fxColors[id],
      U = sigil.material.uniforms;
    sigil.position.set(state.focus.px, 0.032, state.focus.pz);
    U.tone.value.set(col).convertLinearToSRGB();
    U.age.value = t;
    U.kind.value = id;
    flecks.material.color.set(col);
    flecks.material.opacity = Math.sin(t * Math.PI) * 0.86;
    for (let j = 0; j < 48; j++) {
      const a = j * 2.4 + t * [1, 0, 0.4, 6, -3, 2][id],
        u = (j % 7) / 7,
        f = Math.sin(t * Math.PI);
      let r = (0.64 + u * 2.24) * (0.38 + 0.62 * f),
        h = 0.12 + f * (0.3 + (j % 5) * 0.53);
      if (id === 3 || id === 4) h = 3.4 * t + u - 0.45;
      dummy.position.set(
        state.focus.px + r * Math.cos(a),
        h,
        state.focus.pz + r * Math.sin(a),
      );
      dummy.rotation.set(
        t * 4,
        a,
        id === 1 ? -0.62 : id === 3 ? a : 0.15 * Math.sin(j),
      );
      dummy.scale.set(
        0.047 * f,
        (id === 2 ? 0.48 : id === 1 ? 0.31 : 0.16) * f,
        0.063 * f,
      );
      dummy.updateMatrix();
      flecks.setMatrixAt(j, dummy.matrix);
    }
    flecks.instanceMatrix.needsUpdate = true;
    return Math.sin(Math.PI * t);
  }
  // Sample the real racket head in world space, joining only adjacent samples of the same stroke.
  function sweepMesh() {
    const geo = new T.BufferGeometry(),
      coords = new T.BufferAttribute(new Float32Array(120), 3),
      uv = new T.BufferAttribute(new Float32Array(80), 2),
      idx = [];
    for (let i = 0; i < 19; i++) {
      let v = i * 2;
      idx.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
    }
    geo.setAttribute("position", coords);
    geo.setAttribute("uv", uv);
    geo.setIndex(idx);
    const mat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      uniforms: { dye: { value: new T.Color() } },
      vertexShader: `varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 st;uniform vec3 dye;void main(){
 float l=1.-smoothstep(.0,.18,abs(st.y-.8));
 gl_FragColor=vec4(dye+vec3(.74)*l,(.52*sin(3.14159*st.y)+l*.66)*pow(1.-st.x,1.6));}`,
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.frustumCulled = false;
    scene.add(mesh);
    let history: { t: number; a: T.Vector3; b: T.Vector3 }[] = [],
      previous: Swing | null;
    return (bat: T.Object3D, shot: Swing, t: number) => {
      mesh.visible = false;
      if (previous !== shot) {
        history = [];
        previous = shot;
      }
      if (
        !shot ||
        state.phase !== "live" ||
        t < 0 ||
        t > (shot.ult ? 0.65 : 0.37)
      )
        return;
      bat.updateWorldMatrix(true, false);
      if (t !== history[0]?.t)
        history.unshift({
          t,
          a: new V(0, .18, 0).applyMatrix4(bat.matrixWorld),
          b: new V(0, .44, 0).applyMatrix4(bat.matrixWorld),
        });
      const span = shot.ult ? 0.21 : 0.107;
      history = history.slice(0, 20).filter((sample) => t - sample.t < span);
      if (history.length < 2) return;
      mat.uniforms.dye.value
        .set(state.fxColors[shot.kind] || "#ffe799")
        .convertLinearToSRGB();
      history.forEach(({ a, b, t: start }, i) => {
        coords.setXYZ(2 * i, a.x, a.y, a.z);
        coords.setXYZ(2 * i + 1, b.x, b.y, b.z);
        uv.setXY(2 * i, (t - start) / span, 0);
        uv.setXY(2 * i + 1, (t - start) / span, 1);
      });
      coords.needsUpdate = uv.needsUpdate = true;
      geo.setDrawRange(0, 6 * (history.length - 1));
      mesh.visible = true;
    };
  }
  const sweeps = [sweepMesh(), sweepMesh()];
  const glow = new T.PointLight(0xff646b, 0, 32);
  scene.add(glow);
  let prize: T.Scene;
  let podium: Athlete;
  function celebrate(frame: CourtFrame, t: number, win: boolean) {
    state = frame;
    if (menuPrograms.length) menuPrograms.length = 0;
    if (!prize) {
      prize = new T.Scene();
      prize.add(
        new T.HemisphereLight(0xfffafa, 0xffceac, 2.2),
        sun.clone(),
        rim.clone(),
      );
    }
    if (!podium || podium.userData.number!==state.hero) {
      if(podium){podium.removeFromParent();disposeScenes(podium)}
      podium=podiumPlayer(state.hero);
    }
    let m=podium;
    prize.add(m);
    m.visible = true;
    m.position.set(0, 0, 0);
    m.scale.setScalar(1);
    m.rotation.set(0, 0.24 * Math.sin(t * 3), 0);
    m.skin.material.emissive.setHex(0);
    pose(m, t, 0, 0, true);
    emotion(m, win, t);
    sun.color.setHex(0xfff0cd);
    rim.color.setHex(0xa4e9ff);
    rim.intensity = 1.1;
    camera.position.set(0, 1.5, 12.95);
    camera.aspect = 9 / 16;
    camera.fov = 42;
    camera.lookAt(0, 1.66, 0);
    camera.updateProjectionMatrix();
    renderer.render(prize, camera);
  }
  // Motion echoes follow actual steps and decay during idle play.
  const flowWake = [0, 1].map(() => {
    const m = new T.InstancedMesh(
      new T.OctahedronGeometry(1),
      new T.MeshBasicMaterial({
        color: 0x5dffed,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
      24,
    );
    m.frustumCulled = false;
    scene.add(m);
    return { m, track: [] as { x: number; z: number; t: number }[] };
  });
  function flowTrail(side: number, x: number, z: number, moving: Athlete) {
    moving.skin.material.emissive.setHex(0);
    const { m, track } = flowWake[side],
      f = state.growth[side].flow;
    m.visible = f > 0 && state.phase === "live";
    if (!m.visible) {
      track.length = 0;
      return;
    }
    const color = side ? 0xff9949 : 0x60fff0;
    moving.skin.material.emissive.setHex(color).multiplyScalar(0.055);
    m.material.color.setHex(color);
    if (!track.length || state.time - track[0].t > 0.016)
      track.unshift({ x, z, t: state.time });
    track.length = Math.min(track.length, 24);
    let n = 0;
    for (let j = 0; j < track.length; j++) {
      const p = track[j],
        life = 1 - (state.time - p.t) / 0.44;
      if (life <= 0) break;
      const a = j * 2.4 + state.time * 8;
      dummy.position.set(
        p.x + Math.sin(a) * 0.59,
        0.12 + 0.88 * (1 - life),
        p.z + 0.44 * Math.cos(a),
      );
      dummy.rotation.set(0, a, 0.55 * Math.sin(a));
      dummy.scale.set(0.055 * life, 0.21 * life, 0.055 * life);
      dummy.updateMatrix();
      m.setMatrixAt(n++, dummy.matrix);
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
  }
  let twin: Athlete = null;
  // Court-side seats and reusable three-dimensional shot emblems.
  const afterImages: Echo[][] = [[], []];
  const bench: BenchSeat[] = Array.from({ length: 2 }, (_, i) => {
    const side = i === 1,
      s = side ? -1 : 1,
      x = s * 3.3,
      z = s * 12.65;
    box(x, 0.48, z, 1.32, 0.22, 1.1, 0x284263);
    box(x, 0.68, z + s * 0.49, 1.32, 0.52, 0.2, 0x365477);
    for (const j of [-1, 1])
      box(x + j * 0.52, 0.24, z, 0.13, 0.48, 0.85, 0x182438);
    const beam = oval3(x, 1, z, 0.1, 0.1, 0.1, 0xffffaa);
    scene.add(beam);
    return { x, z, s, beam };
  });
  const cullDeck = batchScenery(software);
  const windFlags = eventPennants(scene);
  const eventsOnCourt = courtEvents(scene);
  const eventTints = [
    0xffcb44, 0xff734b, 0x5cfad0, 0x44f6ef, 0xffaa55, 0xffdc35, 0x93a9ff,
    0x24d8ff, 0x9586ff, 0xffedc5, 0x53ffbc, 0xff558b, 0xff6343,
  ].map((color) => new T.Color(color));
  const fxGroup = () => {
    const a = new T.Group();
    scene.add(a);
    return a;
  };
  const fist = fxGroup(),
    fork = fxGroup(),
    ice = fxGroup(),
    sunstar = fxGroup();
  const gem = new T.OctahedronGeometry(1),
    hoop = new T.TorusGeometry(1, 0.065, 6, 44);
  // One faceted guard on each side of the athlete, depth-tested with the court.
  const iceGuards = [0, 1].map(() => {
    const group = fxGroup();
    for (const dir of [-1, 1]) {
      const shard = scalePart(
        group,
        gem,
        0x48dfff,
        dir * 0.94,
        0.84,
        0,
        0.155,
        0.44,
        0.18,
      );
      shard.rotation.z = -dir * 0.23;
      scalePart(
        group,
        gem,
        0xe5ffff,
        dir * 1.17,
        0.69,
        0,
        0.082,
        0.22,
        0.1,
      ).rotation.z = -dir * 0.48;
    }
    return group;
  });
  scalePart(fist, sphere, 0xc73112, 0, 0, -0.56, 0.82, 0.63, 0.85);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.39;
    scalePart(fist, sphere, 0xef2b08, x, 0.11, -0.12, 0.255, 0.54, 0.46);
    scalePart(fist, sphere, 0xffec81, x, 0.35, 0.04, 0.19, 0.28, 0.3);
  }
  scalePart(
    fist,
    sphere,
    0xff9230,
    -0.54,
    -0.26,
    0.04,
    0.48,
    0.29,
    0.38,
  ).rotation.z = 0.57;
  for (let i = 0; i < 10; i++) {
    const a = i * 0.628;
    scalePart(
      fist,
      crestGeo,
      i % 2 ? 0xffad0b : 0xff4926,
      0.58 * Math.cos(a),
      0.45 * Math.sin(a),
      -1.14,
      0.33,
      1.5 + (i % 3) * 0.5,
      0.32,
    ).rotation.x = -1.57;
  }
  for (let i = -1; i <= 1; i++) {
    scalePart(
      fork,
      gem,
      0x75adff,
      i * 0.61,
      0.75 + Math.abs(i) * 0.46,
      0,
      0.23,
      0.88,
      0.22,
    );
    scalePart(fork, unit, 0xc2f7ff, i * 0.61, 1.85, 0, 0.105, 1.18, 0.12);
    scalePart(
      fork,
      unit,
      0x9173ff,
      i * 0.31,
      2.36,
      0,
      0.19,
      0.88,
      0.2,
    ).rotation.z = i * 0.99;
  }
  scalePart(fork, gem, 0xeaffff, 0, 4.1, 0, 0.16, 2.22, 0.16);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    let m = scalePart(
      ice,
      gem,
      i % 2 ? 0x5ccfff : 0xc5fcff,
      Math.sin(a) * 0.86,
      0.7,
      Math.cos(a) * 0.86,
      0.31,
      1 + (i % 3) * 0.44,
      0.36,
    );
    m.rotation.z = -Math.sin(a) * 0.48;
    m.rotation.x = Math.cos(a) * 0.48;
  }
  scalePart(ice, gem, 0x86e7ff, 0, 1.3, 0, 0.64, 2.45, 0.6);
  for (let i = 0; i < 4; i++)
    scalePart(
      sunstar,
      gem,
      i % 2 ? 0xff953f : 0xffed87,
      0,
      0,
      0,
      0.18,
      i % 2 ? 0.69 : 1,
      0.17,
    ).rotation.z = i * 0.785;
  const voids = [0, 1, 2].map(() => {
    let m = fxGroup();
    scalePart(m, sphere, 0x280548, 0, 0, 0, 0.43, 0.43, 0.43);
    for (let i = 0; i < 2; i++)
      scalePart(
        m,
        hoop,
        i ? 0xa336ef : 0xeea4ff,
        0,
        0,
        0,
        0.74 - i * 0.13,
        0.74 - i * 0.13,
        0.69,
      ).rotation.x = i * 1.21;
    return m;
  });
  const accents = Array.from({ length: 18 }, (_, i) =>
    scalePart(scene, gem, 0xffffff, 0, 0, 0, 0.08, 0.15, 0.08),
  );
  const tracks9: Footsteps[] = [0, 1].map(() =>
    Array.from({ length: 12 }, () => {
      let sole = shade(0, 0, 0.12, 0.23, 0.14),
        heel = shade(0, 0, 1, 1, 0.14);
      sole.add(heel);
      heel.rotation.set(0, 0, 0);
      heel.position.set(0, -1.64, 0);
      heel.scale.set(0.76, 0.55, 1);
      return sole as Footprint;
    }),
  );
  // A thin luminous edge preserves the silhouette while the interior shimmers.
  const fxTime = { value: 0 };
  function veilParts(
    root: T.Group,
    strength: (j: number) => number,
    mode: number,
    fade = flightGlow,
  ) {
    (root.children as T.Mesh<T.BufferGeometry, T.Material>[]).forEach(
      (o, j) => {
        const base = o.material as T.MeshStandardMaterial;
        o.material = new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          uniforms: {
            clock: fxTime,
            life: fade,
            ink: { value: base.color },
            alpha: { value: strength(j) },
            typeId: { value: mode },
          },
          vertexShader: `
    varying vec3 localP,viewN,viewDir;
    void main(){
     vec4 pos=modelViewMatrix*vec4(position,1.);
     viewDir=-pos.xyz;localP=position;viewN=normalMatrix*normal;
     gl_Position=projectionMatrix*pos;
    }`,
          fragmentShader: `
    varying vec3 localP,viewN,viewDir;
    uniform vec3 ink;uniform float alpha,clock,typeId,life;
    void main(){
     vec3 n=normalize(viewN);
     float rim=pow(1.-abs(clamp(dot(n,normalize(viewDir)),-1.,1.)),2.);
     float flicker=sin(localP.z*10.+clock*14.+sin(localP.x*8.-clock*5.)*1.6);
     float light=.5+.5*dot(n,normalize(vec3(-.4,.8,.5)));
     float glint=smoothstep(.72,.98,flicker);
     vec3 hue=pow(ink,vec3(.455))*(.63+.42*light);
     vec3 shine=vec3(1.);
     if(typeId==0.){
      shine=vec3(1.,.98,.65);
      hue=mix(hue,vec3(1.,.23,.01),.19+.15*flicker);
      hue*=.74+.28*light;
      glint=max(glint,smoothstep(.85,.98,sin(21.*localP.x+flicker*2.)));
      rim=min(1.,rim*1.55);
     }else if(typeId==2.){
      glint=smoothstep(.94,1.,cos(13.*localP.y+5.*localP.x-clock*2.));
      shine=vec3(.8,1.,1.);
     }
     vec3 c=mix(hue,shine,clamp(.58*rim+.38*glint+.11*light,0.,1.));
     gl_FragColor=vec4(c,life*min(.96,alpha*(.83+.13*flicker+.32*rim+.16*glint)));
    }`,
        });
        base.dispose();
      },
    );
  }
  veilParts(
    fist,
    (j) => (j === 0 ? 0.61 : j > 9 ? 0.3 : j % 2 ? 0.85 : 0.94),
    0,
  );
  veilParts(fork, (j) => (j % 3 === 1 ? 0.91 : 0.52), 1);
  veilParts(ice, (j) => (j === 9 ? 0.6 : 0.49), 2, { value: 1 });
  veilParts(sunstar, (j) => (j % 2 ? 0.5 : 0.82), 5);
  voids.forEach((o) => veilParts(o, (j) => (j ? 0.55 : 0.78), 4));
  (dragon.children as T.Mesh<T.BufferGeometry, T.Material>[]).forEach(
    (o, j) => {
      o.material.transparent = true;
      o.material.depthWrite = false;
      o.material.opacity = j < 2 ? 0.77 : o.geometry === crestGeo ? 0.61 : 0.94;
    },
  );
  const starArc = scalePart(sunstar, hoop, 0xffeb93, 0, 0, 0, 1.16, 0.44, 0.25);
  starArc.material.transparent = true;
  starArc.material.depthWrite = false;
  starArc.material.opacity = 0.42;
  accents.forEach((o) => {
    o.material.transparent = true;
    o.material.depthWrite = false;
  });
  const partners: Array<{ active?: Athlete; [id: number]: Athlete }> = [{}, {}],
    twinFist = fist.clone(),
    otherDragon = dragon.clone();
  const twinIce = ice.clone(),
    leadIce = ice.clone();
  scene.add(twinFist, otherDragon, twinIce, leadIce);
  const seals = Array.from({ length: 3 }, () =>
    scalePart(scene, hoop, 0xffffff, 0, 0, 0, 1, 1, 1),
  );
  seals.forEach((o) => {
    o.material.transparent = true;
    o.material.depthWrite = false;
    o.material.opacity = 0.42;
  });
  // Element-specific geometry follows both the real ball and any surviving illusions.
  const emblems = seals.map(() => {
    const root = fxGroup();
    for (let j = 0; j < 12; j++) {
      const shard = scalePart(root, gem, 0xfff0b1, 0, 0, 0, 0.1, 0.3, 0.1);
      shard.material.flatShading = true;
    }
    return root;
  });
  function decorate(root: T.Group, seal: T.Mesh, p: CourtFrame["ball"]) {
    root.visible = seal.visible;
    if (!root.visible) return;
    const k = p.guest,
      s = p.united ? 1 : 0.65,
      t = state.time * 9 + p.age * 4;
    root.position.copy(seal.position);
    root.scale.setScalar(s);
    (
      root.children as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[]
    ).forEach((m, j) => {
      const a = t + (j * Math.PI) / 6,
        b = Math.sin(a),
        c = Math.cos(a),
        odd = j % 2;
      m.material.color.set(
        odd
          ? state.palette[k]
          : [0xffbc1c, 0xfffead, 0xc9ffff, 0x95ffd6, 0xf59aff, 0xffee7e][k],
      );
      m.material.emissive.copy(m.material.color);
      const r =
        k === 1
          ? 0.77 + 0.19 * odd
          : k === 4
            ? 0.68
            : 0.76 + 0.14 * Math.sin(t + j);
      m.position.set(c * r, b * r, 0.28 * Math.sin(a * 2));
      m.rotation.set(0, 0, a);
      if (k === 0) {
        m.rotation.x = 1.22;
        m.position.z += (p.to ? 1 : -1) * (0.32 + odd * 0.15);
        m.scale.set(0.125, 0.38 + 0.25 * odd, 0.11);
      }
      if (k === 1) {
        m.rotation.z += odd ? 0.58 : -0.58;
        m.scale.set(0.057, 0.39, 0.063);
      }
      if (k === 2) {
        m.rotation.z -= 1.57;
        m.scale.set(0.12, 0.23 + odd * 0.17, 0.11);
      }
      if (k === 3) {
        m.rotation.z += 0.18;
        m.scale.set(0.06, 0.36, 0.06);
        m.position.z += 0.43 * b;
      }
      if (k === 4) {
        m.position.y *= 0.46;
        m.scale.set(0.09, 0.18, 0.09);
      }
      if (k === 5) {
        m.rotation.z -= 1.57;
        m.scale.set(0.055, 0.13 + (j % 3 === 0 ? 0.33 : 0), 0.05);
      }
    });
  }
  function guestModel(side: number, id: number) {
    // Transparent partners need per-part sorting across the whole body.
    const projection = (partners[side][id] ??= courtAthlete(id, false));
    if (!projection.parent) {
      const colors = new Set<T.MeshStandardMaterial>();
      projection.traverse((o) => {
        if (o instanceof T.Mesh) {
          // Each athlete owns its skin shader and its matrix palette.
          o.material.transparent = true;
          o.material.depthWrite = false;
          o.material.color.lerp(new T.Color(state.palette[id]), 0.21);
          colors.add(o.material);
        }
      });
      projection.tones = colors;
      scene.add(projection);
    }
    return projection;
  }
  // Submit only the confirmed partner's transparent shaders after a countdown
  // frame has been drawn. No offscreen pass, duplicate model or gameplay tick.
  let readyDrawn = false;
  // Three r162 queues links in compile(), but defers uniform and attribute
  // discovery to first use. Its nonblocking isReady() is absent from @types.
  const partnerPrograms: (T.WebGLProgram & { isReady?(): boolean })[] = [];
  function readPartnerProgram() {
    if (state.phase !== "ready") {
      partnerPrograms.length = 0;
      return;
    }
    const program = partnerPrograms[0];
    if (program.program && program.isReady && renderer.info.programs?.includes(program)) {
      if (!program.isReady()) return;
      program.getUniforms();
    }
    partnerPrograms.shift();
  }
  function warmPartner() {
    const wasReady = readyDrawn;
    readyDrawn = state.phase === "ready";
    if (!wasReady || !readyDrawn || software) return;
    for (let side = 0; side < 2; side++) {
      const d = state.growth[side];
      const id = d?.opener ?? (d?.level ? d.perks[0] : undefined);
      if (id == null || !Number.isInteger(id) || id < 0 || id >= 6 || partners[side][id]) continue;
      if (!renderer.extensions.has("KHR_parallel_shader_compile")) return;
      const projection = guestModel(side, id);
      projection.visible = false;
      const programs = shareLayers ? renderer.info?.programs : null;
      const count = programs?.length ?? 0;
      renderer.compile(projection, camera, scene);
      if (programs) {
        for (let i = count; i < programs.length; i++) partnerPrograms.push(programs[i]);
      }
      return;
    }
  }
  function partnerSwing(
    side: number,
    m: Athlete,
    shot: Swing,
    swingTime: number,
  ) {
    const cache = partners[side];
    if (cache.active) cache.active.visible = false;
    if (!shot?.combo || state.phase !== "live" || state.ball.to === side)
      return;
    // The charge moves during hitstop on the same clock as the striker.
    const limit = shot.ult ? .52 : .4;
    const age = swingTime * .4 / limit;
    if (age < 0 || age >= .4) return;
    const id = shot.guest, projection = guestModel(side, id);
    cache.active = projection;
    projection.visible = true;
    const t = age / .4;
    const fade = (1 - T.MathUtils.smoothstep(t, .55, 1)) * (.5 + .5*T.MathUtils.smoothstep(t,0,.13));
    projection.tones.forEach(
      mat => mat.opacity = fade * (shot.debut ? .72 : shot.ult ? .62 : .54),
    );
    projection.position.copy(m.position);
    projection.rotation.copy(m.rotation);
    projection.position.x += shot.partnerSide * (1.96 + .27 * Math.sin(t * Math.PI));
    projection.position.z += (side ? -1 : 1) * 1.05;
    projection.position.y += .1 + .18 * Math.sin(t * Math.PI);
    projection.scale.copy(m.scale).multiplyScalar(shot.debut ? .9 : .8);
    const k = shot.ult ? 7 : 6, at = .05 + 1.2 * age;
    const options = {mentor:shot.ult ? 'cross' : 'windup',age};
    const p = vinylUpper(T,vinylPose(T,id,k,at),id,k,at,options);
    projection.userData.vinyl.root.children[0].userData.apply(p, -1, 0, 0, true);
    projection.userData.overlay = options;
  }
  function matchFX() {
    const px = state.x,
      pz = state.z,
      p = state.ball,
      on = state.phase === "live",
      kind = on && (!p.united || state.hitstop <= 0.07) ? p.finisher : -1,
      pos = new V(p.x, Math.max(0.24, p.h), p.z);
    fxTime.value = state.time;
    flightGlow.value = p.bounced
      ? clamp(1 - (state.time - state.lastDrop) / 0.24, 0, 1)
      : 0.48 + 0.52 * clamp((p.age || 0) * 7, 0, 1);
    if (kind === 0) fist.children.forEach((part, j) => {
      if (j >= 10)
        part.scale.y =
          1.5 + (j % 3) * 0.46 + 0.38 * Math.sin(state.time * 17 + j * 2);
    });
    if (kind === 5) starArc.rotation.y = state.time * 4;
    iceGuards.forEach((guard, i) => {
      guard.visible = on && !!state.wards[i];
      if (!guard.visible) return;
      guard.position.set(
        i ? state.ai : state.x,
        0.078 * Math.sin(state.time * 5),
        i ? -state.aiZ : state.z,
      );
      guard.children.forEach((shard, j) => {
        shard.rotation.y = state.time * 2 + j;
      });
    });
    bench.forEach((seat, i) => {
      const k = i,
        d = state.growth[k],
        index = 0,
        id = d.perks[index],
        { x, z, s, beam } = seat;
      beam.visible = false;
      if (seat.model) seat.model.visible = false;
      if (id == null) return;
      if (seat.id !== id) {
        if (seat.model) scene.remove(seat.model);
        seat.pool ??= [];
        seat.model = seat.pool[id] ??= courtAthlete(id);
        seat.id = id;
        scene.add(seat.model);
      }
      let m = seat.model,
        age = state.time - d.joined[index],
        pulse = state.time - (d.pulse ?? -9),
        stand =
          state.ace ||
          state.hot() ||
          pulse < 0.6 ||
          (state.phase === "point" && state.lastWin === k);
      m.visible = true;
      m.scale.setScalar(0.43);
      m.rotation.y = s > 0 ? Math.PI : 0;
      m.position.set(
        x,
        (stand ? 0.04 : 0.22) +
          Math.max(0, 0.55 - age) * 1.5 +
          (stand ? 0.12 * Math.abs(Math.sin(state.time * 7 + i)) : 0),
        z,
      );
      const prepare = d.level && d.meter >= 2 && p.to === k && !p.bounced;
      const assist=pulse>=0&&pulse<.51;
      const cheer=8+(id+i)%4;
      const clip=prepare?1:assist?15:stand?cheer:30;
      const clock=assist?pulse:state.time+i*.31;
      if(m.userData.clip!==clip || Math.abs(clock-(m.userData.clock??-1))>.065){
        play(m,clip,clock,!assist);
        m.userData.clock=clock;
      }
      m.parts.Racket.visible=!!prepare||assist;
      if (
        pulse >= 0 &&
        pulse < 0.45 &&
        ((p.guest === id && k !== p.to) || age < 0.45)
      ) {
        beam.visible = true;
        beam.material = mats[state.palette[id]] ??= new T.MeshBasicMaterial({
          color: state.palette[id],
        });
        beam.position
          .set(x, 1.4, z)
          .lerp(new V(k ? state.ai : px, 1, k ? -state.aiZ : pz), pulse / 0.45);
        beam.position.y += Math.sin(pulse * 7);
      }
    });
    fist.visible = kind === 0;
    twinFist.visible = kind === 0 && !!p.split;
    if (twinFist.visible) {
      twinFist.position.set(p.ghost, pos.y, p.z);
      twinFist.lookAt(-p.tx, 0.2, p.tz);
    }
    otherDragon.visible = kind === 3 && !!p.split;
    if (otherDragon.visible) {
      otherDragon.position.set(p.ghost, pos.y, p.z);
      otherDragon.lookAt(-p.tx, 0.2, p.tz);
    }
    seals.forEach((m, i) => {
      m.visible =
        on &&
        (!p.united || state.hitstop <= 0.07) &&
        !!p.combo &&
        !p.hidden &&
        !p.bounced &&
        (!i || (!!p.split && (i === 1 || (!!p.dest && !p.trimmed))));
      if (!m.visible) {
        emblems[i].visible = false;
        return;
      }
      m.position.set(
        i === 2 ? p.third : i ? p.ghost : p.x,
        pos.y,
        i === 1 ? (p.ghostZ ?? p.z) : p.z,
      );
      m.material.color.set(state.palette[p.guest]);
      m.material.emissive.copy(m.material.color);
      const s = (p.united ? 0.84 : 0.45) + 0.08 * Math.cos(p.age * 17);
      m.scale.set(s, s, s);
      m.rotation.set(0.4 + p.age * (p.guest + 3), p.age * 6, 0.6);
      decorate(emblems[i], m, p);
    });
    fork.visible = kind === 1 && !p.hidden && !p.bounced;
    ice.visible =
      state.lastMark?.kind === 2 && state.time - state.lastDrop < 0.52;
    sunstar.visible = kind === 5;
    if (fist.visible) {
      fist.position.copy(pos);
      fist.lookAt(p.tx, 0.2, p.tz + (p.to ? -2 : 2));
      fist.scale.setScalar(1.13 + 0.065 * Math.sin(p.age * 16 || 0));
      twinFist.scale.copy(fist.scale);
    }
    if (fork.visible) fork.position.copy(pos);
    for (const [j, pillar] of [leadIce, twinIce].entries()) {
      pillar.visible = p.combo === "24" && !!p.split;
      if (pillar.visible) {
        pillar.position.set(
          j ? p.fakeTarget : p.tx,
          -0.15,
          p.tz + (j ? Math.sign(p.tz) * Math.min(3.8, 11 - Math.abs(p.tz)) : 0),
        );
        pillar.scale.set(0.41, 0.48 * Math.min(1, p.age * 3), 0.41);
      }
    }
    if (ice.visible) {
      // Open the view of a close receiver before the second bounce.
      const gap = Math.hypot(
        state.lastMark.x - (state.lastMark.z > 0 ? state.x : state.ai),
        state.lastMark.z - (state.lastMark.z > 0 ? state.z : -state.aiZ),
      );
      let dt = state.time - state.lastDrop,
        rise = Math.min(1, dt / 0.083),
        melt = 1 - clamp((dt - 0.16) / 0.36, 0, 1);
      rise *= 0.58 + 0.42 * clamp((gap - 1.6) / 1.25, 0, 1);
      ice.position.set(state.lastMark.x, -0.16, state.lastMark.z);
      ice.scale.set(0.87 * melt, 0.84 * rise * melt, 0.87 * melt);
    }
    fork.scale.set(1.2, 1.8, 1.2);
    if (sunstar.visible) {
      sunstar.position.copy(pos);
      sunstar.rotation.z = state.time * 6;
      sunstar.scale.setScalar(1.19 + 0.17 * Math.cos(state.time * 10));
    }
    voids.forEach((m, i) => {
      m.visible = kind === 4 && (!i || (!!p.split && !(i === 2 && p.trimmed)));
      if (!m.visible) return;
      m.position.copy(pos);
      if (i) {
        m.position.x = i === 1 ? p.ghost : p.third;
        if (i === 1 && p.ghostZ != null) m.position.z = p.ghostZ;
      }
      m.rotation.set(0.28, state.time * 2 + i, state.time * 3);
    });
    const code = state.hitstop > 0.07 ? "" : p.combo || "",
      impact = state.time - state.lastDrop < 0.25 && p.bounced;
    accents.forEach((m, i) => {
      const a = i * 2.4 + (impact ? 0 : state.time * 9),
        u = i / 18;
      m.visible =
        on && !p.hidden && (!!code || impact || (kind >= 0 && !p.bounced));
      if (!m.visible) return;
      const e = code ? Number(code[i % 2]) : p.element;
      m.material.opacity = impact
        ? 0.85 * (1 - (state.time - state.lastDrop) / 0.25)
        : 0.8 - 0.58 * u;
      m.material.color.set(
        e === 1 ? (i % 2 ? 0x7cbaff : 0xc9ecff) : state.palette[e] || "#ffeaa2",
      );
      m.material.emissive.copy(m.material.color);
      m.scale.set(0.06, 0.21, 0.065);
      m.rotation.set(0, 0, a);
      if (impact) {
        let r = 0.45 + (state.time - state.lastDrop) * 6;
        m.position.set(
          p.tx + Math.sin(a) * r,
          0.1 + Math.sin(u * 3) * 0.5,
          p.tz + Math.cos(a) * r,
        );
        if (kind === 0) {
          m.material.color.set(0x60211a);
          m.position.y = 0.055;
          m.scale.y = 0.44;
          m.rotation.set(1.57, a, 0);
        }
      } else if (kind === 1) {
        m.position.set(p.x + Math.sin(i * 8) * 0.38, pos.y + u * 6, p.z);
        m.rotation.z = Math.cos(i * 8) * 0.84;
        m.scale.y = 0.49;
      } else {
        const path = state.trail[Math.min(state.trail.length - 1, i)];
        if (!path) {
          m.visible = false;
          return;
        }
        const r = [0.54, 0.32, 0.65, 0.9, 0.63, 0.38][e];
        m.position.set(
          path[0] + r * Math.cos(a),
          path[2] + r * Math.sin(a),
          path[1],
        );
        m.scale.y = [0.34, 0.51, 0.21, 0.29, 0.14, 0.38][e];
      }
    });
  }

  function stepFX(
    m: Athlete,
    side: number,
    a: number,
    b: number,
    leap: number,
    ground: FootPlant,
  ) {
    const swift = state.time < state.growth[side].phantomUntil;
    let marks = tracks9[side];
    const touchdown =
      ground.landed && leap < 0.04 && state.time - state.fall[side] > 0.65;
    if (touchdown || (leap > 0.1 && state.time - (marks.atTime ?? -3) > 0.07)) {
      const mark = marks.pop();
      marks.unshift(mark);
      marks.atTime = state.time;
      if (touchdown) {
        // Position the print under the ball of the shoe, with the heel
        // pointing back. Both the sound and the mark use the stance event.
        state.playCue(side ? "farStep" : "step", ground.x);
        clay.spray(ground.x, ground.z, 4, .62);
        mark.rotation.z = ground.yaw + Math.PI;
        const offset = m.scale.x * 0.16;
        mark.position.set(
          ground.x + Math.sin(ground.yaw) * offset,
          0.045,
          ground.z + Math.cos(ground.yaw) * offset,
        );
      } else {
        mark.rotation.z = m.rotation.y;
        mark.position.set(a, 0.045, b);
      }
      mark.born = state.time;
      mark.scale.set(
        swift ? 0.21 : leap > 0.1 ? 0.19 : 0.15 * m.scale.x,
        swift ? 0.36 : leap > 0.1 ? 0.23 : 0.145 * m.scale.x,
        1,
      );
      mark.material.color.set(
        swift ? 0xbd61ff : leap > 0.1 ? 0xa7faff : 0x5e386d,
      );
      (
        mark.children[0] as T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>
      ).material.color.copy(mark.material.color);
    }
    if (state.time < marks.atTime) {
      marks.atTime = -3;
      marks.forEach((mark) => (mark.born = -3));
    }
    marks.forEach((o) => {
      let dt = state.time - o.born;
      o.visible = state.motionOK && dt >= 0 && dt < 0.84;
      (
        o.children[0] as T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>
      ).material.opacity = o.material.opacity = o.visible
        ? 0.39 * (1 - dt / 0.84)
        : 0;
    });
  }
  let compact = false,
    shadowDeferred = false,
    previousCourt = -1,
    slowFrames = 0,
    fastFrames = 0;
  // The wind-up blends into a split step at rest. The racket face remains
  // readable while the player's body is turned away from the camera.
  function render(
    frame: CourtFrame,
    ms: number,
    begin: (compact: boolean) => void,
  ) {
    state = frame;
    if (menuPrograms.length) menuPrograms.length = 0;
    // Resolve at most one completed link before submitting the next scene.
    if (partnerPrograms.length) readPartnerProgram();
    // Use hysteresis and switch between points to avoid visible resizing during play.
    if (!software && ms > 0 && state.qualityMode === "自动") {
      // A slow device may only render a handful of countdown frames. Count
      // sustained stalls too, so the first rally can start in compact mode.
      slowFrames = clamp(slowFrames + (ms > 60 ? 4 : ms > 24 ? 1 : -1), 0, 32);
      fastFrames = ms < 18 ? fastFrames + 1 : 0;
    }
    // A known software rasterizer already uses the smaller framebuffer.
    // Match its first depth pass and scenery to that budget. Respect HD.
    const low = state.qualityMode === "自动"
      ? software || (state.phase === "live" ? compact : compact ? fastFrames < 150 : slowFrames >= 16)
      : state.qualityMode === "流畅";
    if (low !== compact) {
      compact = low;
      fastFrames = slowFrames = 0;
    }
    begin(compact);
    // Under sustained load skip at most one depth pass. The floor contact
    // shadows, target overlay and both players still update on every frame.
    shadowDeferred = !compact && state.qualityMode === '自动' && slowFrames >= 6 &&
      state.phase === 'live' && !shadowDeferred && ms > 0 && ms < 34 && state.hitstop <= 0;
    renderer.shadowMap.autoUpdate = !compact && !shadowDeferred;
    // Compact hides the only shadow receiver. Omitting this light's shadow
    // also skips the unused shader variant on software renderers. The clay
    // contact patches and ball penumbra are separate, animated geometry.
    if (software) sun.castShadow = !compact;
    // Compact mode keeps the batched contact shadows, skipping the extra
    // depth pass for both fully skinned athletes.
    if (compact) renderer.shadowMap.needsUpdate = false;
    if (twin) twin.visible = false;
    if (
      state.opponent() === state.hero &&
      (!twin || twin.userData.number !== state.hero)
    ) {
      if (twin) {
        scene.remove(twin);
        disposeScenes(twin);
      }
      twin = courtAthlete(state.hero);
      twin.traverse((o) => {
        if (o instanceof T.Mesh) o.castShadow = true;
      });
      scene.add(twin);
    }
    showTargets();
    const surge = powerFX();
    glow.position.set(state.ball.x, 3, state.ball.z);
    glow.color.set(state.ball.tint || "#ffbf57");
    glow.intensity = state.ball.finisher >= 0 ? 6 : state.ace ? 4 : 0;
    sun.intensity =
      (state.ace
        ? 1.12 + (state.motionOK ? 0.19 * Math.sin(state.time * 8) : 0)
        : state.ball.hidden
          ? 0.81
          : state.hot()
            ? 1.58
            : 1.78) *
      (1 - 0.37 * surge);

    const aurora = state.activity === 'island' ? state.islands?.m1?.aurora || 0 : 0;
    stage.aurora.value = aurora;
    const night = state.ace ? 1 : state.courtId === 2 || aurora ? .94 : 0;
    const dusk = state.courtId === 1 && !state.ace && !aurora ? 1 : 0;
    const blend = !state.motionOK || previousCourt !== state.courtId || state.time <= .1
      ? 1 : 1 - Math.exp(-Math.min(100, ms) / 165);
    previousCourt = state.courtId;
    stage.night.value += (night - stage.night.value) * blend;
    stage.sunset.value += (dusk - stage.sunset.value) * blend;
    stage.spot.value.set(state.lastMark?.x || 0, state.lastMark?.z || 0);
    stage.pulse.value = Math.max(0, 1 - (state.time - state.lastDrop) * 2.7);
    stage.color.value.set(state.lastMark?.color || "#ffe277");
    neon.color.set(
      state.ace
        ? 0x4afcff
        : state.hot()
          ? state.motionOK && Math.sin(state.time * 14) > 0
            ? 0xff763b
            : 0xffce61
          : state.courtId === 2 ? 0x4ccfff : state.courtId === 1 ? 0xffbc53 : 0xffebbe,
    );
    logo.material.opacity = state.ace ? 0.16 : 0.35;
    crowd.material.color.setHex(state.ace ? 0x9494ce : 0xede9e2);
    const ignitionLight = state.ignition();
    sun.color.setHex(ignitionLight ? (ignitionLight >= 2 ? 0xffbc88 : 0xffd4a4) : 0xfff0cd);
    rim.color.setHex(ignitionLight ? 0xff8548 : 0xa4e9ff);
    const key = state.hot() ? 1.8 : ignitionLight ? 1.65 : 1.1;
    rim.intensity = key + (2.7 - key) * stage.night.value;
    const clock = state.motionOK ? state.time : 0;
    windFlags(state);
    eventsOnCourt(state);
    const tint = eventTints[state.eventId];
    if (tint && state.training < 0 && (state.phase === "live" || state.phase === "ready")) {
      const active = (state.eventId === 7 && tideOpen(state.time)) ||
        (state.eventId === 11 && state.turns >= crowdTurns) || !!state.ball.jet10 || (state.eventId === 8 && state.time - state.ball.netAt < 0.22);
      const energy = active ? 0.72 + 0.12 * Math.sin(clock * 6) : 0.45;
      if (!state.ace && !state.hot()) neon.color.lerp(tint, energy);
      rim.color.lerp(tint, ignitionLight ? 0.19 : energy * 0.72);
      rim.intensity += energy * 0.32;
    }
    weather(clock, state.ace, compact, state.motionOK);
    lights(clock, stage.night.value, stage.sunset.value, compact);
    frameCourt(camera, state, surge);
    clay.begin(state, compact, stage.rain.value);
    models.forEach((m) => (m.visible = false));
    for (let side of [0, 1]) {
      const front = side === 1,
        a = front ? state.ai : state.x,
        b = front ? -state.aiZ : state.z,
        i = front ? state.opponent() : state.hero,
        m = front && state.hero === i ? twin : player(i);
      const { shot, swingTime, ground, leap, landing, diveDir, push } = rallyPose(m, state, side, i);
      equipRacket(m.parts.Racket, activeRacket(state, side), state.time, shot ? swingTime : -1, compact, state.motionOK, side === 0 ? state.islands?.m1?.wear.racket : undefined);
      stepFX(m, side, a, b, leap, ground);

      clay.plant(m, side, push);
      if (!side && push?.braking) state.playCue("plant", a);
      if (landing) clay.spray(m.position.x, m.position.z, landing === "jump" ? 12 : 16, 1.24);
      updateEchoes(scene, afterImages[side], m, state.time, state.motionOK && state.phase === 'live',
        diveDir, shot && swingTime >= 0 && swingTime < .28 ? shot.volleyId : -1);
      partnerSwing(side, m, shot, swingTime);
      flowTrail(side, a, b, m);
      sweeps[side](m.parts.Racket, shot, swingTime);
    }
    clay.finish();
    const zone = state.court?.zone;
    const readShadow = zone?.kind === "phantom" && state.phase === "live" &&
      state.time >= zone.at && state.time < zone.until;
    strands.forEach((shadow, i) => {
      shadow.visible =
        (!state.ball.hidden || state.ball.age < 0.29) &&
        state.phase !== "point" &&
        (!i ||
          (!!state.ball.split &&
            (i === 1 || (!!state.ball.dest && !state.ball.trimmed))));
      if (shadow.visible) {
        const height = Math.max(0, Math.min(1, state.ball.h / 4));
        shadow.material.opacity = (.74 - .41 * height) * (i && readShadow ? .15 : 1);
        shadow.scale.set(.37 + .25 * height, .27 + .16 * height, 1);
        shadow.position.set(
          i === 2 ? state.ball.third : i ? state.ball.ghost : state.ball.x,
          0.041,
          i === 1 ? (state.ball.ghostZ ?? state.ball.z) : state.ball.z,
        );
      }
    });
    matchFX();
    ribbons.forEach((fn) => fn());
    // Quick start and private rooms can bypass the selection-screen warmup.
    if (!queuedShaders && state.phase === 'ready') prepare(state.hero);
    for (const child of scene.children) {
      if (child.visible || !child.matrixWorldAutoUpdate) continue;
      child.matrixWorldAutoUpdate = false;
      hidden.push(child);
    }
    try {
      drawCourt(scene, camera);
      warmPartner();
    } finally {
      // Ancestor queries made by the next pose must see the normal hierarchy,
      // including on the first frame a cached athlete returns to the court.
      for (const child of hidden) child.matrixWorldAutoUpdate = true;
      hidden.length = 0;
    }
  }

  // Keep the arena alive when the player changes a costume. Benched players
  // may be detached, and a projection or a frozen echo may own the old mesh.
  function resetPlayers() {
    menuPrograms.length = 0;
    readyDrawn = false;
    partnerPrograms.length = 0;
    const stale = new Set<T.Object3D>(models.filter(Boolean));
    models.length = 0;
    if(podium){stale.add(podium);podium=undefined}
    if (twin) stale.add(twin);
    twin = null;
    for (const seat of bench) {
      seat.pool?.forEach((m) => stale.add(m));
      delete seat.pool;
      delete seat.id;
      delete seat.model;
    }
    partners.forEach((cache, side) => {
      Object.values(cache).forEach((m) => {
        if (m) stale.add(m);
      });
      partners[side] = {};
      afterImages[side].forEach((image) => stale.add(image));
      afterImages[side].length = 0;
    });
    stale.forEach((m) => m.removeFromParent());
    disposeScenes(...stale);
  }
  function dispose() {
    menuPrograms.length = 0;
    partnerPrograms.length = 0;
    const extras: T.Object3D[] = bench.flatMap(
      (seat) => seat.pool?.filter(Boolean) ?? [],
    );
    depthProbes.forEach(material => material.dispose());
    disposeScenes(scene, prize, ...extras);
  }
  return { render, project, celebrate, prepare, resetPlayers, dispose };
}
