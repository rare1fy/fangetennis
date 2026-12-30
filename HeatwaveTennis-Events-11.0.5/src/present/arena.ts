import * as T from "three";
import { clamp } from "./motion";
const V = T.Vector3;

// The normal rally camera stays inside this box. Opening, point and other
// cameras outside it automatically use the original, unfiltered triangles.
const rallyView = new T.Box3(new V(-4, 18.5, 29), new V(4, 24.5, 39));

function hiddenDeckFaces(positions: Float32Array, indices: Uint16Array) {
  const skipped = new Uint8Array(indices.length / 3);
  const a = new V(), b = new V(), c = new V(), n = new V();
  const center = rallyView.getCenter(new V()), half = rallyView.getSize(new V()).multiplyScalar(.5);
  for (let i = 0; i < indices.length; i += 3) {
    a.fromArray(positions, 3 * indices[i]);
    b.fromArray(positions, 3 * indices[i + 1]);
    c.fromArray(positions, 3 * indices[i + 2]);
    // If even the extreme camera along the face normal is behind this
    // triangle, WebGL would cull it from every camera in the box.
    n.crossVectors(b.sub(a), c.sub(a));
    const farthest = n.dot(center) - n.dot(a) +
      Math.abs(n.x) * half.x + Math.abs(n.y) * half.y + Math.abs(n.z) * half.z;
    if (farthest < -.5 * n.length()) skipped[i / 3] = 1;
  }
  return skipped;
}

// One batched set of camera-facing quads. The lighthouse and rail lamps are
// behind the players, depth-tested and never drawn over the playable surface.
export function harborLights(scene: T.Scene) {
  const material = new T.ShaderMaterial({
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    uniforms: { strength: { value: 0 }, clock: { value: 0 } },
    vertexShader: `
      varying vec2 offset;
      varying float beam;
      void main(){
        vec4 at = modelViewMatrix * instanceMatrix * vec4(0.,0.,0.,1.);
        offset = position.xy * 2.;
        beam = step(2., instanceMatrix[0][0]);
        at.xy += position.xy * vec2(instanceMatrix[0][0],instanceMatrix[1][1]);
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: `
      varying vec2 offset;
      varying float beam;
      uniform float strength, clock;
      void main(){
        float r = dot(offset, offset);
        float lens = pow(max(0.,cos(clock*1.61)),8.);
        float pulse = mix(1.,.57+.67*lens,beam);
        float alpha = .28*exp(-r*4.1)+.91*exp(-r*77.);
        alpha += beam*.23*lens*exp(-abs(offset.y)*22.)*(1.-smoothstep(.24,.96,abs(offset.x)));
        vec3 tone = mix(vec3(.49,.86,1.),vec3(1.,.77,.33),beam);
        gl_FragColor = vec4(tone,alpha*strength*pulse);
      }`,
  });
  const lights = new T.InstancedMesh(new T.PlaneGeometry(), material, 25);
  lights.frustumCulled = false;
  scene.add(lights);
  const m = new T.Matrix4();
  lights.setMatrixAt(0, m.makeScale(5.8, 3.6, 1).setPosition(-1.34, 3.91, -20.45));
  let i = 1;
  for (const side of [-1, 1]) {
    for (let j = 0; j < 4; j++)
      lights.setMatrixAt(i++, m.makeScale(1.5, .64, 1).setPosition(side * (j + .5) * 2.22, .94, -13.5));
    for (let j = 0; j < 8; j++)
      lights.setMatrixAt(i++, m.makeScale(1, .83, 1).setPosition(side * 8, .86, -12 + j * 3.24));
  }
  return (clock: number, night: number, sunset: number, compact: boolean) => {
    const strength = night + sunset * .56;
    lights.visible = !compact && strength > .015;
    material.uniforms.clock.value = clock;
    material.uniforms.strength.value = strength;
  };
}

/** Static court, water, weather, ambient lights and a batched court deck. */
export function createArena(scene: T.Scene) {
  const dummy = new T.Object3D();
  const deck = new T.Group(),
    cache: Record<string, T.BufferGeometry> = {},
    mats: Record<string, T.MeshStandardMaterial | T.MeshBasicMaterial> = {};
  const sky = new T.HemisphereLight(0xfff9ef, 0xe3b9bf, 1.8);
  scene.add(deck, sky);
  let sun = new T.DirectionalLight(0xfff0cd, 1.78);
  sun.position.set(-8, 15, 4);
  scene.add(sun);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {
    left: -12,
    right: 12,
    top: 16,
    bottom: -16,
    near: 0.1,
    far: 46,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00038;
  sun.shadow.normalBias = 0.018;
  let rim = new T.DirectionalLight(0xa4e9ff, 1.1);
  rim.position.set(4, 6, -9);
  scene.add(rim);
  function obj(
    geometry: T.BufferGeometry,
    c: number,
    x: number,
    y: number,
    z: number,
  ): T.Mesh<T.BufferGeometry, T.MeshStandardMaterial | T.MeshBasicMaterial> {
    const m = new T.Mesh(
      geometry,
      (mats[c] ??= new T.MeshStandardMaterial({ color: c, roughness: 0.8 })),
    );
    m.position.set(x, y, z);
    deck.add(m);
    return m;
  }
  function tile(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r: number,
    c: number,
  ) {
    let key = [w, h, d, r].join("/");
    if (!cache[key]) {
      let shape = new T.Shape(),
        a = w / 2 - r,
        b = d / 2 - r;
      shape.moveTo(-a, -b);
      shape.lineTo(a, -b);
      shape.lineTo(a, b);
      shape.lineTo(-a, b);
      shape.closePath();
      let geo = new T.ExtrudeGeometry(shape, {
        depth: h - r * 2,
        bevelThickness: r,
        bevelSize: r,
        bevelSegments: 4,
        steps: 1,
      });
      geo.center();
      geo.rotateX(-Math.PI / 2);
      cache[key] = geo;
    }
    return obj(cache[key], c, x, y, z);
  }
  const unit = new T.BoxGeometry(),
    sphere = new T.SphereGeometry(1, 14, 10),
    scenery = new T.SphereGeometry(1, 10, 7),
    foam = new T.CircleGeometry(1, 9).rotateX(-Math.PI / 2);
  function box(
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    c: number,
    col: number,
  ) {
    let part = obj(unit, col, x, y, z);
    part.scale.set(a, b, c);
    return part;
  }
  function oval3(
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    c: number,
    col: number,
  ) {
    let part = obj(scenery, col, x, y, z);
    part.scale.set(a, b, c);
    return part;
  }
  // Court, lights and water share a time of day. Only match point
  // overrides it, and recovery blends back to the player's chosen setting.
  const night = { value: 0 }, sunset = { value: 0 }, clock = { value: 0 }, detail = { value: 1 };
  const aurora = { value: 0 };
  // The remaining win count selects the same light on both water and court.
  const auroraTint = `
    vec3 auroraTint(float remaining, float blend) {
      if (remaining > 2.5) return mix(vec3(.54,.11,.94), vec3(.01,.92,.74), blend);
      if (remaining > 1.5) return mix(vec3(.27,.16,1.), vec3(1.,.14,.47), blend);
      return mix(vec3(1.,.19,.10), vec3(1.,.81,.16), blend);
    }`;
  const sea = new T.Mesh(
    new T.PlaneGeometry(360, 360),
    new T.ShaderMaterial({
      uniforms: { night, sunset, clock, detail, aurora },
      vertexShader: `varying vec2 pos;void main(){vec4 w=modelMatrix*vec4(position,1.);pos=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `uniform float night,sunset,clock,detail,aurora;varying vec2 pos;
 ${auroraTint}
 void main(){
 vec2 p=pos*.42;float t=clock*.58;
 vec2 wave=p+vec2(.28*sin(p.y+t)+.15*sin(p.x*2.-t),.26*cos(p.x*.87-t));
 float a=sin(wave.x*3.+t)+cos(wave.y*4.-t*.82)+.53*cos(3.3*(wave.x-wave.y)+.7*t);
 float fade=1.-smoothstep(17.,68.,abs(pos.y));
 float b=smoothstep(1.94,2.23,a)*fade;
 vec3 col=mix(vec3(.059,.53,.55),vec3(.27,.77,.67),.51+.12*a*fade);
 float glint=pow(max(0.,.5+.5*cos(wave.y*7.1+wave.x*1.8+.5*sin(wave.x*4.)-t*2.)),4.);
 col+=vec3(.4,.34,.24)*b*(.46+.92*glint);
 float shore=abs(max(abs(pos.x)-9.72,abs(pos.y)-16.2)+.12*sin(wave.x*6.+wave.y*7.+t*3.));
 col=mix(col,vec3(.81,1.,.89),.66*(1.-smoothstep(.03,.32,shore)));
 float depth=smoothstep(19.,52.,-pos.y);
 float streak=exp(-abs(pos.x+4.3+.33*wave.y)*.36);
 vec3 evening=col*vec3(.48,.41,.72)+vec3(.29,.095,.24);
 evening+=vec3(.69,.32,.039)*(.62*depth+.46*streak);
 col=mix(col,evening,sunset);
 col=mix(col,vec3(.041,.063,.169)+col*vec3(.15,.23,.42),night);
 if (detail>.5) {
   float ripple=smoothstep(.48,.95,glint)*smoothstep(.65,2.24,a)*fade;
   col+=ripple*mix(vec3(.34,.53,.46),vec3(.95,.66,.21),sunset)*(.23+.92*streak);
   float beam=exp(-abs(pos.x+1.34+.18*wave.x)*.83);
   col+=night*beam*vec3(.99,.51,.22)*(.17+.9*ripple);
 }
 if (aurora>.5) {
   float curtain=sin(wave.x*.84+.45*cos(wave.y*.32)+t*.63);
   vec3 glow=auroraTint(aurora,.5+.5*cos(wave.x*.49-t*.45));
   col+=glow*(.14+.42*exp(-abs(curtain)*3.1)+.16*glint);
 }
 gl_FragColor=vec4(col,1.);}`,
    }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -2.32;
  // Opaque court and stands fill depth first, so hidden water fragments
  // can be rejected before the wave and reflection calculations.
  sea.renderOrder = 1;
  scene.add(sea);
  let seed = 137;
  function rng() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  for (let i = 0; i < 320; i++) {
    let a = rng() * 48 - 24,
      b = rng() * 51 - 34;
    if (Math.abs(a) < 9 && Math.abs(b) < 15) continue;
    // Distant flecks in the sea are only a few pixels across. Their original
    // flattened spheres burned more triangles than both foreground players.
    const fleck = obj(foam, i % 3 ? 0x69c1af : 0x339e96, a, -2.302, b);
    fleck.scale.set(0.18 + rng() * 0.52, 1, 0.04 + rng() * 0.09);
  }
  for (let n = 0; n < 12; n++) {
    let x = (n % 2 ? 1 : -1) * (n < 6 ? 5.7 + rng() * 5 : 12 + rng() * 3),
      z = n < 6 ? -21 - rng() * 6 : -15 + (n - 6) * 4.8;
    oval3(x, -2.28, z, 3.35, 0.12, 3, 0x92e1ce);
    for (let k = 0; k < 3; k++) {
      let a = tile(
        x + 0.3 * k,
        -1.95 + k * 0.93,
        z,
        5.4 - k * 0.94,
        1.85,
        4.6 - 0.84 * k,
        0.68,
        [0x36335b, 0x494575, 0x655b91][k],
      );
      a.rotation.y = 0.26 * k + 0.4;
    }
    for (let j = 0; j < 5; j++) {
      let leaf = oval3(
        x + 1.9,
        -0.6,
        z + 1.45,
        0.23,
        1.13,
        0.22,
        j % 2 ? 0xd55c83 : 0xef8979,
      );
      leaf.rotation.z = (j - 2) * 0.42;
    }
  }
  for (let x of [-1, 1]) {
    for (let z of [-10, 6, 14]) {
      let X = x * 11.25;
      oval3(X, -2.3, z, 2.45, 0.22, 2.2, 0xfbc779);
      let trunk = obj(
        new T.CylinderGeometry(0.24, 0.42, 4, 9),
        0xac623d,
        X,
        -0.25,
        z,
      );
      for (let i = 0; i < 9; i++) {
        let a = i * 0.698,
          leaf = oval3(
            X + 1.16 * Math.sin(a),
            1.9,
            z + 1.16 * Math.cos(a),
            0.63,
            0.18,
            1.86,
            i % 2 ? 0x79bc1c : 0x3e9528,
          );
        leaf.rotation.order = "YXZ";
        leaf.rotation.y = a;
        leaf.rotation.x = 0.24;
      }
    }
  }
  for (let i = -4; i <= 4; i++)
    for (let j = -7; j <= 7; j++) {
      if (Math.abs(i) < 4 && Math.abs(j) < 7) continue;
      if (j === 7) continue;
      tile(
        i * 2.12,
        -1.34,
        j * 2.16,
        2.14,
        1.53,
        2.18,
        0.23,
        choiceSeed([0x96654b, 0xad775b, 0xaa7657, 0x95684e]),
      );
    }
  function choiceSeed(arr: number[]) {
    return arr[Math.floor(rng() * arr.length)];
  }
  tile(0, -0.59, 0, 18.9, 1, 31.2, 0.28, 0x116879);
  const stage = {
    rain: { value: 0 },
    night, sunset, clock, detail, aurora,
    spot: { value: new T.Vector2() },
    pulse: { value: 0 },
    color: { value: new T.Color() },
  };
  const floor = new T.Mesh(
    new T.PlaneGeometry(18.68, 30.8),
    new T.ShaderMaterial({
      uniforms: stage,
      vertexShader: `varying vec2 p;void main(){p=vec2(position.x,-position.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;uniform float rain,night,sunset,detail,clock,pulse,aurora;uniform vec2 spot;uniform vec3 color;
 ${auroraTint}
 float hash21(vec2 x){
 vec3 h=fract(vec3(x.xyx)*vec3(.1031,.1030,.0973));
 h+=dot(h,h.yzx+33.33);
 return fract((h.x+h.y)*h.z);
 }
 float noise2(vec2 q){
 vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
 vec4 h=vec4(hash21(i),hash21(i+vec2(1.,0.)),hash21(i+vec2(0.,1.)),hash21(i+vec2(1.)));
 return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
 }
 void main(){
 vec2 a=abs(p);
 float inside=step(a.x,6.8)*step(a.y,11.);
 float shade=1.-.12*length(p/vec2(10.,17.));
 vec3 clay=mix(vec3(.91,.35,.21),vec3(1.,.56,.32),.55+.36*cos(p.y*.32)+.09*sin(p.x*.86));
 vec3 day=mix(vec3(.035,.68,.67),clay,inside);
 float sunbeam=1.-smoothstep(.8,11.,abs(p.x+.53*p.y+1.));
 vec3 gold=mix(vec3(.18,.31,.54),vec3(.865,.31,.24),inside);
 gold+=vec3(.24,.214,.072)*sunbeam*mix(.25,.98,inside)+.025*cos(p.y*.67);
 day=mix(day,gold,sunset);
 float pools=1.-smoothstep(1.,9.,length(vec2(p.x*.56,a.y-6.)));
 vec3 dark=mix(vec3(.096,.135,.31),vec3(.093,.217,.46)+vec3(.035,.11,.14)*pools,inside);
 vec3 c=mix(day,dark,night)*shade;
 c*=1.-.14*smoothstep(7.5,9.25,a.x);
 c*=1.-.21*(1.-smoothstep(.0,.16,abs(p.y+.53)))*step(a.x,7.2);
 float grit=fract(sin(dot(floor(p*69.),vec2(41.2,83.7)))*3214.67);
 c+=(grit-.5)*.031;
 if(detail>.5){
   float brushed=noise2(p*vec2(.72,14.)+.17*cos(p.x*.9));
   float sweep=smoothstep(0.,.08,abs(fract((p.y+.06*sin(p.x*.4))*.51)-.5));
   c+=inside*(1.-night*.75)*vec3(1.,.68,.37)*((brushed-.5)*.04+.018*(sweep-.8));
   // Contact along the rails and under the two umpire seats.
   vec2 seat=p-sign(p.y)*vec2(3.30,12.65);
   c*=1.-.29*(1.-smoothstep(.18,1.48,length(seat*vec2(.98,1.54))));
   float rail=min(abs(8.03-a.x),abs(-13.62-p.y));
   c*=.73+.27*smoothstep(.0,.79,rail);
 }
 float net=1.-smoothstep(.04,.64,abs(p.y+.27));
 c*=1.-net*.1*(1.-smoothstep(7.,7.32,a.x));
 float strip=step(abs(a.x-7.45),.045)*step(a.y,10.9)*step(.38,fract(p.y*1.43));
 c+=strip*mix(vec3(.15),vec3(.85,.07,.33),night);
 c+=night*vec3(.04,.21,.34)*exp(-abs(a.x-6.8)*3.);
 vec2 wind=mat2(.82,.57,-.57,.82)*p*.134+clock*vec2(.103,-.059)+vec2(5.,3.);
 float cover=noise2(wind);
 if(detail>.5)cover=cover*.62+noise2(wind*2.1)*.27+noise2(wind*4.1)*.11;
 float shadow=smoothstep(.41,.62,cover);
 vec3 lilac=c*vec3(.68,.76,.94)+vec3(.045,.066,.17);
 c=mix(c,lilac,(.36*shadow+.39*smoothstep(.49,.59,cover))*(1.-night*.84));
 if(rain>.001)c=mix(c,c*vec3(.76,.9,1.03)+.06*noise2(p*.42),rain*.83);
 float d=length(p-spot);
 if (aurora>.5) {
   // The moving bright band stays outside the tramlines. Keep ball tracking clear.
   float hue=.5+.5*sin(p.y*.47+clock*.43+p.x*.33);
   vec3 tint=auroraTint(aurora,hue);
   float edge=max(a.x-6.83,a.y-11.);
   float phase=edge-.94-.37*cos(p.y*.79+clock*.91+p.x*.75);
   c+=tint*(.13+.37*exp(-abs(phase)*2.7)+.16*exp(-abs(phase-.86)*3.))*smoothstep(-.42,.16,edge);
   c+=.14*tint*(.23+.77*smoothstep(3.,7.,a.x));
   c+=.32*tint*pulse*exp(-abs(d-4.3*(1.-pulse))*7.);
 }
 c+=color*pulse*(.6*exp(-d*1.4)+.36*exp(-abs(d-2.8*(1.-pulse))*13.));
 gl_FragColor=vec4(c,1.);
 }`,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const shadowGround = new T.Mesh(
    floor.geometry,
    new T.ShadowMaterial({ color: 0x53378b, opacity: 0.27, depthWrite: false }),
  );
  shadowGround.receiveShadow = true;
  shadowGround.rotation.x = -Math.PI / 2;
  shadowGround.position.y = 0.006;
  scene.add(shadowGround);
  const drops = new T.InstancedMesh(
    new T.BoxGeometry(0.014, 0.25, 0.014),
    new T.MeshBasicMaterial({
      color: 0xc0efff,
      transparent: true,
      depthWrite: false,
    }),
    200,
  );
  drops.frustumCulled = false;
  scene.add(drops);
  const twilight = new T.Color(0xff8762), flood = new T.Color(0xbde7ff);
  const peach = new T.Color(0xffbd93), blue = new T.Color(0x909eff);
  const gold = new T.Color(0xff9a38), ice = new T.Color(0x83d9ff);
  function weather(time: number, ace: boolean, compact: boolean, motion: boolean) {
    detail.value = compact ? 0 : 1;
    shadowGround.visible = !compact;
    clock.value = time;
    const dusk = sunset.value, dark = night.value;
    const haze = (Math.sin(time * 0.32) + 1) * 0.5,
      rain = clamp((Math.sin(time * 0.152 - 1.7) - 0.58) / 0.42, 0, 1) * (1 - dusk);
    stage.rain.value = rain;
    drops.visible = rain > 0.01 && !compact && motion;
    if (drops.visible) {
      drops.material.opacity = 0.34 * rain;
      for (let i = 0; i < drops.count; i++) {
        let y = 10 * (1 - ((i * 0.618 + time * 1.55) % 1));
        dummy.position.set(
          ((i * 7.13) % 24) - 12 + y * 0.19,
          y,
          ((i * 11.29) % 36) - 18,
        );
        dummy.rotation.set(0.09, 0, -0.19);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        drops.setMatrixAt(i, dummy.matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
    }
    sun.position.set(
      -8 + 2.6 * Math.sin(time * 0.087) - dusk * 2 + dark * 3,
      15 - dusk * 5,
      4 + 2 * Math.cos(time * 0.087) - dusk * 9,
    );
    sun.intensity *= 1 - 0.17 * haze - 0.42 * rain + .18 * dark;
    sun.color.lerp(twilight, dusk * .72).lerp(flood, dark * .67);
    rim.color.lerp(gold, dusk * .79).lerp(ice, dark);
    rim.intensity += dusk * .94;
    sky.intensity = 1.8 - dusk * .11 - dark * .26;
    sky.color.setRGB(1 - 0.26 * rain, 0.946 - 0.11 * rain, 0.92 + 0.08 * rain)
      .lerp(peach, dusk * .6).lerp(blue, dark * .84);
    sky.groundColor.setHex(0xe3b9bf).lerp(twilight, dusk * .34).lerp(blue, dark * .73);
    shadowGround.material.color.setHex(0x53378b).lerp(blue, .33 * dusk);
    shadowGround.material.opacity =
      (ace ? 0.14 : 0.3 + .075 * dusk) * (1 - 0.67 * rain - 0.19 * haze);
  }
  for (let x of [-6.8, -6.15, 6.15, 6.8])
    box(x, 0.009, 0, 0.094, 0.016, 22.08, 0xfffaf0);
  for (let z of [-11, -6, 6, 11])
    box(0, 0.01, z, Math.abs(z) > 9 ? 13.68 : 12.31, 0.018, 0.098, 0xfffaf0);
  box(0, 0.009, 0, 0.086, 0.016, 12, 0xfffaf0);
  for (let j of [-1, 1]) {
    tile(j * 7.11, 0.61, 0, 0.28, 1.42, 0.32, 0.07, 0x273250);
    tile(j * 7.11, 1.32, 0, 0.34, 0.17, 0.38, 0.074, 0xf7f0df);
    box(j * 7.11, 1.15, 0, 0.31, 0.13, 0.35, 0x55c9cc);
  }
  for (let i = -47; i <= 47; i++)
    box(i * 0.149, 0.64, 0, 0.018, 1.11, 0.017, 0x293354);
  for (let i = 1; i < 9; i++)
    box(0, i * 0.142, 0, 14.12, 0.021, 0.017, 0x262442);
  box(0, 1.21, 0, 14.16, 0.106, 0.082, 0xfffaf1);
  box(0, 0.605, 0, 0.071, 1.18, 0.04, 0xfffaf1);
  for (let i = 0; i < 19; i++) {
    let a = rng() * 22 - 11,
      z = (rng() - 0.5) * 29;
    if (Math.abs(a) < 8) z = (z > 0 ? 1 : -1) * (16.8 + rng() * 3);
    const shape = new T.Shape();
    for (let j = 0; j < 10; j++) {
      let angle = j * 0.628,
        r = j % 2 ? 0.242 : 0.52;
      shape[j ? "lineTo" : "moveTo"](r * Math.cos(angle), r * Math.sin(angle));
    }
    let star = obj(
      new T.ExtrudeGeometry(shape, {
        depth: 0.07,
        bevelSize: 0.057,
        bevelThickness: 0.05,
      }),
      i % 2 ? 0xff8978 : 0xffcf37,
      a,
      -2.18,
      z,
    );
    star.rotation.x = -Math.PI / 2;
  }
  // Beach grandstand and harbour
  for (let sign of [-1, 1]) {
    for (let j = 0; j < 11; j++) {
      let z = -13.3 + j * 2.52;
      box(sign * 8.12, 0.37, z, 0.16, 0.78, 2.53, j % 3 ? 0x123452 : 0xe34c48);
      box(sign * 8.12, 0.79, z, 0.21, 0.09, 2.52, 0xfffbdd);
    }
    for (let j = 0; j < 4; j++) {
      let x = sign * (1.11 + j * 2.22);
      box(x, 0.43, -13.65, 2.23, 0.88, 0.18, j % 2 ? 0x113955 : 0xe64a45);
      box(x, 0.91, -13.65, 2.23, 0.09, 0.2, 0xfff9dc);
      for (let d of [-1, 0, 1])
        box(
          x + 0.31 * d,
          0.44,
          -13.53,
          0.119,
          0.38,
          0.045,
          0xfef5d9,
        ).rotation.z = -0.46;
    }
    let x = sign * 6.3;
    obj(new T.CylinderGeometry(0.078, 0.087, 4, 9), 0xfffaf3, x, 1, -16.7);
    for (let j = 0; j < 10; j++)
      obj(
        new T.CylinderGeometry(
          0.08,
          1.79,
          0.88,
          3,
          1,
          true,
          j * 0.62832,
          0.62832,
        ),
        j % 2 ? 0xfff3d9 : sign < 0 ? 0xf84632 : 0x0b9bbe,
        x,
        3.32,
        -16.7,
      );
    oval3(x, 3.85, -16.7, 0.14, 0.17, 0.14, 0xffbd25);
  }
  for (let sign of [-1, 1]) {
    let x = sign * 9.1,
      z = -16.1;
    for (let k = 0; k < 10; k++)
      obj(
        new T.CylinderGeometry(0.26, 0.34, 0.65, 9),
        k % 2 ? 0xb56a35 : 0xda894a,
        x - sign * k * 0.12,
        k * 0.56 - 0.36,
        z,
      );
    for (let k = 0; k < 11; k++) {
      const angle = k * 2.4;
      for (let i = 0; i < 4; i++) {
        let r = 0.5 + i * 0.72,
          leaf = oval3(
            x - sign * 1.1 + r * Math.sin(angle),
            5.03 + 0.58 * Math.sin(i * 0.96) - i * 0.22,
            z + r * Math.cos(angle),
            0.51 - i * 0.058,
            0.15,
            0.78,
            k % 2 ? 0x25a456 : 0x83cd38,
          );
        leaf.rotation.order = "YXZ";
        leaf.rotation.y = angle;
        leaf.rotation.x = (i - 1) * 0.42;
      }
    }
  }
  const tower = (y: number, r: number, R: number, h: number, c: number) =>
    obj(new T.CylinderGeometry(r, R, h, 12), c, -1.34, y - 1.23, -21);
  oval3(-1.34, -2, -21, 3.2, 0.49, 2.85, 0xffce71);
  for (let j = 0; j < 6; j++)
    tower(
      -1 + j * 1.02,
      1 - j * 0.09,
      1.09 - j * 0.09,
      1.04,
      j % 2 ? 0xf44837 : 0xfff2d4,
    );
  tower(4.66, 0.98, 0.96, 0.19, 0x133650);
  tower(5.14, 0.5, 0.51, 0.87, 0xffce4c);
  tower(5.77, 0.04, 0.86, 0.59, 0xe94732);
  for (let x of [2, 5]) {
    let z = x === 2 ? -21 : -28;
    oval3(x, -1.75, z, 1.42, 0.44, 0.7, 0xff9136);
    box(x, 0.17, z, 0.08, 4, 0.08, 0x39365b);
    for (let d of [-1, 1]) {
      let shape = new T.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(d * 1.35, 0);
      shape.lineTo(0, d > 0 ? 3.65 : 2.9);
      shape.closePath();
      let sail = obj(
        new T.ShapeGeometry(shape),
        d > 0 ? 0xff7146 : 0xfff1ce,
        x,
        -1.1,
        z,
      );
      sail.material.side = T.DoubleSide;
    }
  }
  // Preserve the original mesh, colours and roughness. Sails are double-sided
  // and the colour of the court strips still changes as a point heats up.
  function batchScenery(cull = false) {
    const updates: ((camera: T.Camera) => void)[] = [];
    type Surface = T.MeshStandardMaterial | T.MeshBasicMaterial;
    type Piece = T.Mesh<T.BufferGeometry, Surface>;
    const chunks: {
      material: Surface;
      meshes: Piece[];
      vertices: number;
      indices: number;
    }[] = [];
    const solid = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.8,
    });
    const sails = solid.clone();
    sails.side = T.DoubleSide;
    for (const piece of deck.children as Piece[]) {
      const { geometry: g, material: m } = piece;
      const material =
        m instanceof T.MeshBasicMaterial
          ? m
          : m.side === T.DoubleSide
            ? sails
            : solid;
      const count = g.attributes.position.count;
      // Stay inside WebGL 1's 16-bit index range, even on the full stands.
      let group = chunks.find(
        (b) => b.material === material && b.vertices + count <= 65535,
      );
      if (!group) {
        group = { material, meshes: [], vertices: 0, indices: 0 };
        chunks.push(group);
      }
      group.meshes.push(piece);
      group.vertices += count;
      group.indices += g.index?.count ?? count;
    }
    deck.clear();
    const point = new V(),
      normal = new T.Matrix3();
    for (const { material, meshes, vertices, indices } of chunks) {
      const positions = new Float32Array(3 * vertices),
        normals = new Float32Array(3 * vertices);
      const colors = material.vertexColors
        ? new Float32Array(3 * vertices)
        : null;
      const index = new Uint16Array(indices);
      const spans: { start: number; end: number; sphere: T.Sphere; visible: boolean }[] = [];
      let base = 0,
        at = 0;
      for (const m of meshes) {
        const start = at;
        m.updateMatrix();
        normal.getNormalMatrix(m.matrix);
        const g = m.geometry,
          attr = g.attributes;
        for (let i = 0; i < attr.position.count; i++) {
          const offset = 3 * (base + i);
          point
            .fromBufferAttribute(attr.position, i)
            .applyMatrix4(m.matrix)
            .toArray(positions, offset);
          point
            .fromBufferAttribute(attr.normal, i)
            .applyMatrix3(normal)
            .toArray(normals, offset);
          if (colors) m.material.color.toArray(colors, offset);
        }
        if (g.index) for (const id of g.index.array) index[at++] = base + id;
        else
          for (let i = 0; i < attr.position.count; i++) index[at++] = base + i;
        if (cull && material === solid) {
          if (!g.boundingSphere) g.computeBoundingSphere();
          const sphere = g.boundingSphere.clone().applyMatrix4(m.matrix);
          sphere.radius += .01;
          spans.push({ start, end: at, sphere, visible: true });
        }
        base += attr.position.count;
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute("position", new T.BufferAttribute(positions, 3));
      geometry.setAttribute("normal", new T.BufferAttribute(normals, 3));
      if (colors)
        geometry.setAttribute("color", new T.BufferAttribute(colors, 3));
      geometry.setIndex(new T.BufferAttribute(index, 1));
      const chunk = new T.Mesh(geometry, material);
      deck.add(chunk);
      if (!spans.length) continue;
      // Static props are baked into world coordinates. Keep their exact
      // vertex data and draw order, updating only the visible index prefix.
      const full = index.slice(), frustum = new T.Frustum(), view = new T.Matrix4();
      const attribute = geometry.index.setUsage(T.DynamicDrawUsage);
      const skipped = hiddenDeckFaces(positions, full);
      const eye = new V();
      let filtered = false;
      updates.push(camera => {
        frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
        const rally = !chunk.castShadow && material.side === T.FrontSide &&
          camera instanceof T.PerspectiveCamera &&
          rallyView.containsPoint(eye.setFromMatrixPosition(camera.matrixWorld));
        let changed = rally !== filtered;
        filtered = rally;
        for (const span of spans) {
          const visible = chunk.castShadow || frustum.intersectsSphere(span.sphere);
          changed ||= visible !== span.visible;
          span.visible = visible;
        }
        if (!changed) return;
        let size = 0;
        for (const span of spans) {
          if (!span.visible) continue;
          for (let i = span.start; i < span.end; i += 3) {
            if (rally && skipped[i / 3]) continue;
            index[size++] = full[i];
            index[size++] = full[i + 1];
            index[size++] = full[i + 2];
          }
        }
        geometry.setDrawRange(0, size);
        if (size) {
          attribute.clearUpdateRanges();
          attribute.addUpdateRange(0, size);
          attribute.needsUpdate = true;
        }
      });
    }
    if (updates.length) return (camera: T.Camera) => {
      for (const update of updates) update(camera);
    };
  }
  return {
    box,
    oval3,
    batchScenery,
    choiceSeed,
    rim,
    sea,
    sphere,
    stage,
    sun,
    unit,
    weather,
    mats,
    dummy,
  };
}
