import * as T from "three";
import type { CourtFrame } from "./state";

const V = T.Vector3;
export function createRibbons(
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  dummy: T.Object3D,
  sphere: T.SphereGeometry,
  getFrame: () => CourtFrame,
) {
  const flightGlow = { value: 1 };
  // Camera-facing tapered ribbons. The same depth buffer hides effects behind the net and players.
  // Keep distance along the path independent of the display refresh rate.
  function samplePath(fake: boolean | 2, points: T.Vector3[], limit: number) {
    const state = getFrame();
    let x = fake === 2 ? 5 : fake ? 3 : 0,
      length = 0;
    const end = new V(),
      start = new V();
    let j = 0;
    const read = (i: number, p: T.Vector3) =>
      p.set(
        state.trail[i][x],
        Math.max(0.14, state.trail[i][2]),
        fake === true
          ? (state.trail[i][6] ?? state.trail[i][1])
          : state.trail[i][1],
      );
    for (let i = 1; i < state.trail.length; i++) {
      read(i - 1, start);
      read(i, end);
      length += start.distanceTo(end);
    }
    length = Math.min(limit, length);
    if (length < 0.045) return 0;
    let dist = 0;
    for (let i = 1; i < state.trail.length && j < 32; i++) {
      read(i - 1, start);
      read(i, end);
      const delta = start.distanceTo(end);
      if (delta < 0.00001) continue;
      while (j < 32 && (j * length) / 31 <= dist + delta + 0.000001) {
        points[j].lerpVectors(start, end, ((j * length) / 31 - dist) / delta);
        j++;
      }
      dist += delta;
    }
    return j;
  }
  const dragon = new T.Group();
  scene.add(dragon);
  function scalePart(
    root: T.Object3D,
    geo: T.BufferGeometry,
    col: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
  ) {
    const part = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.28,
        roughness: 0.42,
      }),
    );
    part.position.set(x, y, z);
    part.scale.set(sx, sy, sz);
    root.add(part);
    return part;
  }
  const salt = 0xffe071,
    jade = 0x00b78e,
    crestGeo = new T.ConeGeometry(1, 1, 7);
  scalePart(dragon, sphere, jade, 0, 0, 0, 0.56, 0.43, 0.65);
  scalePart(dragon, sphere, 0x93fff0, 0, -0.07, 0.49, 0.41, 0.24, 0.4);
  for (let side of [-1, 1]) {
    const part = (
      g: T.BufferGeometry,
      c: number,
      x: number,
      y: number,
      z: number,
      a: number,
      b: number,
      d: number,
    ) => scalePart(dragon, g, c, x * side, y, z, a, b, d);
    part(sphere, 0x11224a, 0.34, 0.19, 0.377, 0.176, 0.118, 0.133);
    part(sphere, 0xfff59c, 0.362, 0.23, 0.456, 0.121, 0.079, 0.099);
    part(sphere, 0x18e1bd, 0.31, 0.336, 0.275, 0.31, 0.081, 0.17).rotation.z =
      side * 0.45;
    part(crestGeo, salt, 0.44, 0.48, -0.39, 0.14, 1.09, 0.145).rotation.set(
      -0.97,
      0,
      -side * 0.49,
    );
    for (let j = 0; j < 3; j++)
      part(
        crestGeo,
        j % 2 ? salt : 0x33ffc3,
        0.48,
        0.18 - j * 0.17,
        -0.37,
        0.19,
        1.26,
        0.16,
      ).rotation.set(-1.93, 0, -side * (0.81 - j * 0.15));
    const path = new T.CatmullRomCurve3([
      new V(0.18 * side, 0.02, 0.75),
      new V(0.82 * side, 0.06, 0.26),
      new V(0.93 * side, 0.19, -0.6),
      new V(1.22 * side, 0.25, -1.3),
    ]);
    dragon.add(
      new T.Mesh(
        new T.TubeGeometry(path, 20, 0.026, 6, false),
        new T.MeshBasicMaterial({ color: salt }),
      ),
    );
  }
  // Scale opacity falls off along the spine, independent of frame rate.
  const spineGeo = sphere.clone(),
    spineFade = new T.InstancedBufferAttribute(new Float32Array(31), 1);
  spineGeo.setAttribute("veil", spineFade);
  const scales = new T.InstancedMesh(
    spineGeo,
    new T.MeshStandardMaterial({
      roughness: 0.24,
      emissive: 0x008064,
      emissiveIntensity: 0.45,
      transparent: true,
      depthWrite: false,
    }),
    31,
  );
  scales.material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "attribute float veil; varying float vVeil;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n vVeil=veil;",
      );
    shader.fragmentShader =
      "varying float vVeil;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        "#include <color_fragment>\n diffuseColor.a*=vVeil;",
      );
  };
  scales.frustumCulled = false;
  scene.add(scales);
  dragon.visible = scales.visible = false;
  for (let i = 0; i < 31; i++)
    scales.setColorAt(i, new T.Color(i % 2 ? 0x06ab88 : 0x1ad4ac));
  const axis = new V(0, 0, 1);
  const ribbon = (fake: boolean | 2) => {
    const echo = fake === true ? scales.clone() : null;
    if (echo) {
      echo.visible = false;
      echo.frustumCulled = false;
      scene.add(echo);
    }
    // 31 flame samples x 2 chips + 8 mentor pairs. Bound writes even for future effects.
    const sparks = new T.InstancedMesh(
      new T.OctahedronGeometry(1),
      new T.MeshBasicMaterial({ transparent: true, depthWrite: false }),
      80,
    );
    sparks.frustumCulled = false;
    scene.add(sparks);
    const ember = new T.Color(),
      point = new V(),
      axisDir = new V();
    const geom = new T.BufferGeometry(),
      pos = new T.BufferAttribute(new Float32Array(32 * 6), 3),
      uv = new T.BufferAttribute(new Float32Array(32 * 4), 2),
      indices = [];
    geom.setAttribute("position", pos);
    geom.setAttribute("uv", uv);
    for (let k = 0; k < 31; k++) {
      let j = 2 * k;
      indices.push(j, j + 1, j + 2, j + 1, j + 3, j + 2);
    }
    geom.setIndex(indices);
    const mat = new T.ShaderMaterial({
      depthWrite: false,
      side: T.DoubleSide,
      transparent: true,
      uniforms: {
        pair: { value: -1 },
        clock: { value: 0 },
        dye: { value: new T.Color() },
        style: { value: 0 },
        hot: { value: 0 },
      },
      vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;uniform float clock,style,hot,pair;uniform vec3 dye;
float band(float d,float w){return 1.-smoothstep(w,w+.045,abs(d));}
float randomCell(vec2 p){
 vec3 h=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));h+=dot(h,h.yzx+33.33);return fract((h.x+h.y)*h.z);
}
float flowing(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(randomCell(i),randomCell(i+vec2(1.,0.)),f.x),mix(randomCell(i+vec2(0.,1.)),randomCell(i+vec2(1.,1.)),f.x),f.y);
}
float zig(float n){return asin(sin(n))*.63662;}
void main(){
 float u=v.x,y=v.y*2.-1.,t=clock*9.;
 if(style < -1.5){
   float core=1.-smoothstep(.18,.27,abs(y));
   float edge=1.-smoothstep(.9,1.,abs(y));
   vec3 colour=mix(vec3(1.,.915,.096),vec3(1.,1.,.64),core*.69);
   gl_FragColor=vec4(colour,(.83+.12*core)*edge*(1.-u*.82));
   return;
 }
 vec2 uvFlow=vec2(u*12.-t*.76,y*2.4);
 float turbulence=flowing(uvFlow)*.68+flowing(uvFlow*2.48)*.32;
 float wave=sin(u*15.-t)*.055+.125*(turbulence-.5);
 float white=0.;
 float l=band(y-wave,.074),glow=exp(-4.*abs(y)),edge=0.;
 vec3 c=dye;
 if(style<0.){
  l=band(y,.085);edge=band(abs(y)-.29,.025)*.55;
 }else if(style==0.){
  float f=.19+.38*turbulence+.13*sin(u*18.-t+4.*y);
  float flame=smoothstep(.12,.65,f+.18-abs(y));
  white=flame*flame*.65;
  y+=.14*(turbulence-.5);
  l+=band(abs(y)-f*turbulence,.025)*.43;
  edge=band(abs(y)-f,.049)+.62*band(abs(y)-.68-.13*sin(u*25.-t),.02);
  c=mix(vec3(1.,.12,.018),vec3(1.,.82,.08),1.-smoothstep(.05,.49,abs(y)));
  glow+=.68*(1.-smoothstep(.05,f+.24,abs(y)));
 }else if(style==1.){
  float bolt=.15*zig(47.*u+t)+.056*zig(99.*u-t);
  l=band(y-bolt,.037);
  float k=fract(4.*u-.12*t),dir=sign(sin(3.14159*(4.*u-.12*t)));
  edge=band(y-bolt-dir*(.74*k+.15*zig(k*17.)),.015)*(1.-.48*k);
  edge+=.65*band(y+.23*zig(u*29.-t)+.07*zig(118.*u+t),.009);white=.32*edge;
  glow=exp(-3.6*abs(y-bolt));c=vec3(.035,.49,1.);
 }else if(style==2.){
  white=.45*step(.68,turbulence);
  float shard=abs(fract(u*9.-t*.11)-.5);
  l=band(y,.05)+band(shard+abs(y)*.53-.38,.024);
  edge=band(abs(y)-.18-.64*shard,.035);c=vec3(.11,.76,1.);
 }else if(style==3.){
  l=band(y-.43*sin(18.*u-t),.036);edge=band(y+.48*sin(18.*u-t),.023)+band(abs(y)-.74,.02);
 }else if(style==4.){
  y+=.15*(turbulence-.5);
  float s=.51*sin(u*12.-t);
  l=band(abs(y)-abs(s),.061);edge=band(y+.26*cos(24.*u+t),.019);
  float lens=length(vec2((u-.27)*5.,y*.81));
  edge+=band(lens-.49,.03)+.65*band(lens-.58,.013);
  l+=band(lens-.24,.025)*smoothstep(.2,.6,turbulence);
  c=mix(vec3(.47,.09,1.),vec3(1.,.27,.86),smoothstep(-.32,.32,y));
 }else{
  vec2 star=vec2(fract(5.*u-.09*t)-.5,y-.43*sin(u*19.-t));
  edge=band(abs(y)-.43,.018)+1.-smoothstep(.07,.15,sqrt(abs(star.x*star.y))+.16*length(star));
  edge+=band(y+.55*sin(15.*u-t),.012);c=vec3(1.,.63,.06);
 }
 if(pair>=0.){
   float braid=sin(21.*u-8.*clock+pair)*.58;
   float band2=band(y-braid,.14+.055*sin(pair+u*42.));
   c=mix(c,dye,.85*band2);edge+=band2*.66;
   if(pair==0.)edge+=band(abs(y)-.53-.18*sin(36.*u-17.*clock),.034)*step(.23,fract(8.*u-3.*clock));
   if(pair==5.){
    vec2 ray=vec2(fract(u*7.-clock*1.8)-.5,y-braid);
    edge+=1.-smoothstep(.03,.095,abs(ray.x*ray.y)+.16*length(ray));
   }
   if(pair==1.)edge+=band(y-.45*zig(44.*u-13.*clock),.04);
   if(pair==2.)edge+=step(.66,fract(u*12.))*band(abs(y)-.6,.1);
   if(pair==3.)edge+=band(y+braid,.08);
   if(pair==4.)edge+=band(length(vec2(fract(6.*u)-.5,y))-.32,.04);
   if(pair==5.)edge+=band(abs(y)-.4*abs(zig(32.*u)),.05);
 }
 float a=(glow*.46+l+edge*.83)*(1.-smoothstep(.13,1.,u))*(1.-smoothstep(.84,1.,abs(y)));
 float taper=1.-smoothstep(.52,1.,u);
 float fibers=band(abs(y-wave)-.52-.16*turbulence,.009)*hot*taper;
 vec3 lit=mix(c,vec3(1.),clamp(.93*l+.48*edge+white+.2*fibers,0.,1.));
 gl_FragColor=vec4(lit,clamp(a*(.77+.18*hot)+.34*fibers,0.,.88));
}`,
    });
    mat.forceSinglePass = true;
    const mesh = new T.Mesh(geom, mat);
    mesh.frustumCulled = false;
    scene.add(mesh);
    // Second, wider pass provides a soft light falloff without a full-screen blur.
    const spill = new T.Mesh(
      geom,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        uniforms: mat.uniforms,
        vertexShader: `varying vec2 st;attribute vec3 spread;void main(){st=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position+spread,1.);}`,
        fragmentShader: `varying vec2 st;uniform vec3 dye;uniform float hot;void main(){
 float a=1.-st.x,b=abs(st.y*2.-1.);
 gl_FragColor=vec4(dye,(.065+.105*hot)*a*a*exp(-4.7*b*b));
 }`,
      }),
    );
    const spread = new T.BufferAttribute(new Float32Array(192), 3);
    geom.setAttribute("spread", spread);
    spill.frustumCulled = false;
    scene.add(spill);
    const dir = new V(),
      eye = new V(),
      edge = new V(),
      path = Array.from({ length: 32 }, () => new V());
    // A normal stroke leaves one narrow cone. Build its axis from recent
    // physical positions, clipping length in screen units, independent of FPS.
    // Unproject both edges back into the court, preserving the net depth test.
    function plainTrail(state: CourtFrame) {
      const ball = state.ball;
      const origin = path[0]
        .set(ball.x, Math.max(0.18, ball.h), ball.z)
        .project(camera);
      const end = path[1],
        world = path[2];
      let dx = 0,
        dy = 0,
        length = 0;
      const limit = ball.bounced ? 90 : 148;
      for (let i = 1; i < state.trail.length; i++) {
        const sample = state.trail[i];
        if (ball.bounced && sample[4] < state.lastDrop) break;
        end
          .set(sample[0], Math.max(0.18, sample[2]), sample[1])
          .project(camera);
        dx = (end.x - origin.x) * 450;
        dy = (end.y - origin.y) * 800;
        length = Math.hypot(dx, dy);
        if (length >= limit) break;
      }
      if (length < 6) return;
      if (length > limit) end.lerpVectors(origin, end, limit / length);
      const half = Math.min(25, Math.max(18, 23 + ball.z * 0.42));
      edge.set(((-dy / length) * half) / 450, ((dx / length) * half) / 800, 0);
      for (let j = 0; j < 4; j++) {
        const tip = j >= 2,
          side = j % 2;
        world
          .copy(tip ? end : origin)
          .addScaledVector(edge, (side ? 1 : -1) * (tip ? 0.014 : 1))
          .unproject(camera);
        pos.setXYZ(j, world.x, world.y, world.z);
        uv.setXY(j, tip ? 1 : 0, side);
      }
      mat.uniforms.style.value = -2;
      geom.setDrawRange(0, 6);
      pos.needsUpdate = uv.needsUpdate = true;
      mesh.visible = true;
    }
    return () => {
      const state = getFrame();
      if (!fake) dragon.visible = scales.visible = false;
      if (echo) echo.visible = false;
      spill.visible = sparks.visible = mesh.visible = false;
      if (
        state.ball.hidden ||
        (fake === 2 && (!state.ball.dest || state.ball.trimmed)) ||
        state.phase !== "live" ||
        (fake && !state.ball.split) ||
        state.trail.length < 2
      )
        return;
      const hot = state.ball.finisher >= 0 || state.ball.mix >= 0,
        kind = state.ball.element ?? -1;
      if (!fake && !state.ball.split && !hot && kind < 0) {
        plainTrail(state);
        return;
      }
      const n = samplePath(
        fake,
        path,
        state.time - state.ball.flashAt < 0.15
          ? 6.8
          : hot
            ? 5.6
            : state.ball.special
              ? 3.5
              : state.turns >= 4
                ? 3.3
                : 2.9,
      );
      if (n < 2) return;
      spill.visible = mesh.visible = true;
      mat.uniforms.style.value = kind;
      mat.uniforms.clock.value = state.time;
      mat.uniforms.hot.value = hot ? 1 : 0;
      mat.uniforms.pair.value = state.ball.mix ?? -1;
      mat.uniforms.dye.value
        .set(
          state.ball.mix >= 0
            ? state.fxColors[state.ball.mix]
            : state.ball.tint || "#ffd534",
        )
        .convertLinearToSRGB();
      const drake = state.ball.finisher === 3 && !fake;
      if (drake && scales.userData.partner !== state.ball.guest) {
        scales.userData.partner = state.ball.guest;
        const edge =
          state.ball.guest < 0 ? 0x06ab88 : state.palette[state.ball.guest];
        for (let j = 0; j < 31; j++)
          scales.setColorAt(j, new T.Color(j % 3 ? edge : 0x12ce9b));
        scales.instanceColor.needsUpdate = true;
        scales.material.emissive.set(edge);
        scales.material.emissiveIntensity = 0.21;
        dragon.traverse((o) => {
          if (!(o instanceof T.Mesh)) return;
          const mat = o.material;
          mat.userData.base ??= mat.color.clone();
          mat.color.copy(mat.userData.base);
          if (state.ball.guest >= 0 && mat.userData.base.g > 0.45)
            mat.color.lerp(new T.Color(edge), 0.62);
        });
      }
      const fade = Math.min(1, Math.max(0, state.ball.age * 6));
      let num = 0;
      function chip(
        at: T.Vector3,
        r: number,
        h: number,
        angle: number,
        color: T.ColorRepresentation,
      ) {
        if (num >= sparks.instanceMatrix.count) return;
        dummy.position.copy(at);
        dummy.rotation.set(0.35, angle * 0.24, angle);
        dummy.scale.set(r, h, r * 0.9);
        dummy.updateMatrix();
        sparks.setMatrixAt(num, dummy.matrix);
        sparks.setColorAt(num++, ember.set(color));
      }
      for (let j = 0; j < n; j++) {
        const p = path[j],
          u = j / (n - 1);
        dir.subVectors(path[Math.max(0, j - 1)], path[Math.min(n - 1, j + 1)]);
        eye.subVectors(camera.position, p);
        edge.crossVectors(dir, eye).normalize();

        if (echo && state.ball.finisher === 3) {
          echo.visible = true;
          echo.count = n - 1;
          echo.instanceMatrix.needsUpdate = true;
          const radius = (0.375 - 0.25 * u) * fade;
          dummy.position
            .copy(p)
            .addScaledVector(
              edge,
              0.26 * Math.sin(12 * u - state.time * 10) * u,
            );
          dummy.quaternion.setFromUnitVectors(
            axis,
            axisDir.copy(dir).normalize(),
          );
          dummy.scale.set(radius, radius, radius * 1.74);
          dummy.updateMatrix();
          if (j > 0) echo.setMatrixAt(j - 1, dummy.matrix);
        }
        if (drake) {
          dragon.visible = scales.visible = true;
          const r = (0.375 - 0.29 * u) * fade;
          dummy.position
            .copy(p)
            .addScaledVector(
              edge,
              0.26 * Math.sin(12 * u - state.time * 10) * u,
            );
          dummy.quaternion.setFromUnitVectors(
            axis,
            axisDir.copy(dir).normalize(),
          );
          dummy.scale.set(r, r, Math.max(0.27, r * 1.7) * fade);
          dummy.updateMatrix();
          if (j === 4) {
            dragon.position.copy(dummy.position);
            dragon.lookAt(path[0]);
            dragon.scale.setScalar(1.07 * fade);
          }
          if (j > 0) {
            scales.setMatrixAt(j - 1, dummy.matrix);
            spineFade.setX(
              j - 1,
              (0.55 + 0.1 * Math.sin(16 * u - state.time * 9)) *
                (1 - u * 0.95) *
                fade *
                flightGlow.value,
            );
          }
          if (j % 2 === 0 && j > 3) {
            point.copy(dummy.position);
            point.y += r * 0.93;
            chip(point, r * 0.34, r * 0.83, -0.4, 0xffda61);
          }
        }
        if (hot && !drake && j > 0) {
          let theta = state.time * 9 + u * 20,
            sign = j % 2 ? 1 : -1,
            len = fade * (1 - u * 0.86),
            wave = Math.sin(theta);
          point.copy(p);
          if (kind === 0) {
            point.addScaledVector(
              edge,
              sign * (0.32 + 0.39 * Math.sin(u * 8 + state.time * 4) ** 2),
            );
            point.y += 0.44 * u + 0.22 * Math.cos(theta);
            chip(
              point,
              0.124 * len,
              0.38 * len,
              sign * 0.46,
              j % 3 ? 0xff7618 : 0xffdf64,
            );
            point.addScaledVector(edge, sign * 0.28);
            point.y += 0.36 * Math.sin(j * 54 + state.time * 4);
            chip(point, 0.054 * len, 0.115 * len, sign * 0.72, 0xffcf45);
          } else if (kind === 1 && j % 4 === 0) {
            point.addScaledVector(edge, 0.42 * wave);
            chip(point, 0.052 * len, 0.52 * len, theta, 0xe4fbff);
            chip(point, 0.052 * len, 0.32 * len, theta + 1.57, 0x52ccff);
          } else if (kind === 2 && j % 2 === 0) {
            point.addScaledVector(
              edge,
              (j % 4 ? 1 : -1) * (0.58 + 0.26 * wave),
            );
            point.y += 0.22 * Math.cos(theta);
            chip(
              point,
              0.14 * len,
              0.52 * len,
              theta * 0.4,
              j % 4 ? 0xb3ffff : 0x74d9ff,
            );
          } else if (kind === 4 && j % 3 === 0) {
            point.addScaledVector(edge, 0.74 * wave);
            point.y += 0.39 * Math.cos(theta);
            chip(point, 0.082 * len, 0.2 * len, theta, 0xf18bff);
          } else if (kind === 5 && j % 5 === 0) {
            point.addScaledVector(edge, 0.81 * wave);
            chip(point, 0.065 * len, 0.43 * len, 0.32, 0xfffacc);
            chip(point, 0.065 * len, 0.35 * len, 1.89, 0xffc250);
          }
        }
        if (
          state.ball.mix >= 0 &&
          j % 4 === 1 &&
          num < sparks.instanceMatrix.count - 1
        ) {
          const a = state.time * 10 + u * 19,
            r = (1 - u) * fade;
          point.copy(p).addScaledVector(edge, 0.66 * Math.cos(a));
          point.y += 0.52 * Math.sin(a);
          chip(
            point,
            0.09 * r,
            (state.ball.mix === 1 ? 0.64 : 0.3) * r,
            a,
            state.palette[state.ball.mix],
          );
          if (state.ball.mix === 5)
            chip(point, 0.07 * r, 0.35 * r, a + 1.57, 0xffe676);
        }
        edge.multiplyScalar(
          (state.time - state.ball.flashAt < 0.15
            ? 1.42
            : hot
              ? drake
                ? 1.14
                : 0.91
              : state.ball.special
                ? 0.55
                : 0.28) *
            (1 - 0.54 * u),
        );
        for (let side = 0; side <= 1; side++) {
          let s = side ? 1 : -1;
          pos.setXYZ(
            j * 2 + side,
            p.x + edge.x * s,
            p.y + edge.y * s,
            p.z + edge.z * s,
          );
          uv.setXY(j * 2 + side, u, side);
          spread.setXYZ(
            j * 2 + side,
            edge.x * s * 1.1,
            edge.y * s * 1.1,
            edge.z * s * 1.1,
          );
        }
      }
      if (num) {
        sparks.visible = true;
        sparks.count = num;
        sparks.instanceMatrix.needsUpdate = true;
        sparks.instanceColor.needsUpdate = true;
      }
      if (drake) {
        spineFade.needsUpdate = true;
        scales.count = n - 1;
        scales.instanceMatrix.needsUpdate = true;
      }
      geom.setDrawRange(0, (n - 1) * 6);
      spread.needsUpdate = pos.needsUpdate = uv.needsUpdate = true;
    };
  };
  const ribbons = [ribbon(false), ribbon(true), ribbon(2)];

  return { dragon, crestGeo, scalePart, ribbons, flightGlow };
}
