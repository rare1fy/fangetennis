import * as T from 'three';
import { Parts, tau } from './model';
import { shore } from './coast';

// One static tile, shared by every spatial scale. Sampling independent channels
// in different directions keeps nearby crests from repeating in straight rows.
function seaNoise() {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  let seed = 167837;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed >>> 24;
  }
  const tile = new T.DataTexture(data, size, size);
  tile.minFilter = tile.magFilter = T.LinearFilter;
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  tile.needsUpdate = true;
  return tile;
}

export function ocean() {
  const noise = seaNoise();
  const mat = new T.ShaderMaterial({
    uniforms: { t: { value: 0 }, stage: { value: 0 }, scroll: { value: 0 }, noiseTile: { value: noise } },
    vertexShader: `varying vec3 pos;void main(){
      pos=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
    }`,
    fragmentShader: `
      uniform float t, stage, scroll;
      uniform sampler2D noiseTile;
      varying vec3 pos;
      vec4 field(vec2 uv) {
        return texture2D(noiseTile, uv / 64.);
      }
      void main() {
        // Water follows the map as the camera scrolls. Depth changes gradually.
        vec2 p=pos.xz * vec2(1.,.585);
        float y=clamp((p.y+scroll)/1600.,0.,1.);
        vec4 swell=field(p * vec2(.004,.007) + vec2(.024,-.023)*t);
        vec2 drift=p + (swell.rg-.5)*vec2(62.,29.);
        vec4 chop=field(drift * vec2(.012,.042) + vec2(-.13,.27)*t);
        float depth=smoothstep(.04,.89,.18+.56*y+.31*(swell.b-.5)+.15*(swell.a-.5));
        vec3 sea=mix(vec3(.035,.49-.035*stage,.885),vec3(.03,.87,.829),depth);
        sea+=vec3(.041,.057,.043)*(chop.a-.46);
        vec2 wind=drift+vec2(32.,6.)*(chop.rg-.5);
        vec4 waves=field(wind*vec2(.021,.090)+vec2(.28,-.46)*t);
        vec4 ripple=field(wind*vec2(.057,.189)+vec2(-.53,.69)*t);
        float slope=.69*waves.r+.31*ripple.b;
        sea+=vec3(.026,.044,.034)*(smoothstep(.18,.8,slope)-.49);
        float breakLight=smoothstep(.66,.78,slope)*smoothstep(.37,.85,chop.g);
        float glitter=smoothstep(.775,.899,slope)*smoothstep(.45,.84,waves.g+.19*chop.b);
        sea+=vec3(.10,.148,.125)*breakLight;
        sea=mix(sea,vec3(.92,1.,1.),glitter*.89);
        gl_FragColor=vec4(sea,1.);
      }`,
  });
  const plane = new T.Mesh(new T.PlaneGeometry(100000, 90000), mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = -1;
  return { plane, uniforms: mat.uniforms, dispose: () => noise.dispose() };
}

// Expand the geometry with the UVs so the foam line stays put and the new
// shallows count toward the frustum bounds at the edge of a scrolling map.
const shelfScale = 1.32;
export function surf() {
  const mat = new T.ShaderMaterial({
    uniforms: { t: { value: 0 } },
    vertexShader: `varying vec2 v;void main(){
      v=(uv*2.-1.)*${shelfScale};
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `varying vec2 v;uniform float t;
    void main(){
      float l=length(v);
      float wave=sin(v.x*16.+1.6*t)*sin(v.y*19.+t);
      float r=l+.013*wave+.007*cos(49.*v.x+18.*v.y+t);
      float line=smoothstep(.815,.829,r)*(1.-smoothstep(.829,.859,r));
      float wash=smoothstep(.70,.78,r)*(1.-smoothstep(.78,.835,r));
      float glow=1.-smoothstep(.79,1.,r);
      float shelf=1.-smoothstep(.82,1.25,r+.037*wave);
      float ao=(1.-smoothstep(.60,.86,length(v-vec2(.045,.07))));
      vec3 c=mix(vec3(.11,.98,.82),vec3(.44,1.,.98),glow);
      c=mix(c,vec3(.0,.19,.60),ao);
      float outer=1.-smoothstep(.003,.014,abs(r-.917-.02*wave));
      float white=line*.94+wash*.6+.7*outer*smoothstep(.15,.8,wave);
      gl_FragColor=vec4(mix(c,vec3(.99,1.,1.),white),.30*glow+.35*shelf+white*.55);
    }`,
    transparent: true,
    depthWrite: false,
  });
  return new T.Mesh(new T.PlaneGeometry(2 * shelfScale, 2 * shelfScale).rotateX(-Math.PI / 2), mat);
}

export function boat(mat: T.Material, fishing = false, look?: string) {
  // Hull tapers toward -Z, with cabin windows, deck and bow.
  const b = new Parts();
  const outline = [
    [-22, -44],
    [22, -44],
    [22, 7],
    [13, 31],
    [0, 49],
    [-13, 31],
    [-22, 7],
  ];
  const tide = look === 'boat-tide', jet = look === 'skin-4',
    ghost = look === 'skin-5',
    royal = look === 'skin-6',
    orange = look === 'boat-orange';
  const skin = fishing ? 0xed4727 : jet ? 0x211e30 : tide ? 0x00d5c9 : orange ? 0xff5d11 : ghost ? 0x441588 : royal ? 0x1640cd : 0xffbb17;
  b.relief(ghost ? 0x240d48 : jet ? 0x10132b : orange ? 0xff5d11 : 0x1b528c, outline, 6, 3, 2, 0, 3, 0, [-Math.PI / 2, 0, 0]);
  b.relief(ghost ? 0xcb6bff : jet || royal || tide ? 0xffc20c : 0xffffff, outline, 7, 6, 2, 0, 10, 0, [
    -Math.PI / 2,
    0,
    0,
  ]);
  b.relief(
    skin,
    outline.map(([x, y]) => [x * 0.85, y * 0.89]),
    6,
    5,
    2,
    0,
    16,
    0,
    [-Math.PI / 2, 0, 0],
  );
  if (ghost) {
    b.disk(0x220b4c, 0, 49, -3, 2.3, 62);
    b.relief(
      0x8121db,
      [
        [-28, -18],
        [-15, 21],
        [15, 21],
        [28, -18],
        [0, -13],
      ],
      4,
      2,
      2,
      0,
      47,
      -8,
      [-0.5, 0, 0],
    );
    b.sphere(0xfaf4ff, 0, 50, -13, 12, 12, 6);
    for (const s of [-1, 1]) {
      b.sphere(0x290855, 5 * s, 55, -18, 2.3, 3.2, 2.8);
      b.sphere(0xfe63ff, 25 * s, 22, 21, 6, 11, 6);
    }
    b.box(0xca26fb, 11, 78, -2, 20, 10, 4, 1);
  } else if (jet) {
    // Keep the prize's black saddle, gold flank bolts and swept tail readable at map scale.
    b.box(0x101026, 0, 26, 18, 24, 14, 41, 5, [-0.14, 0, 0]);
    b.box(0xffb408, 0, 24, -17, 31, 13, 25, 5, [-0.38, 0, 0]);
    b.box(0x191933, 0, 32, -12, 27, 10, 17, 4, [-0.55, 0, 0]);
    b.box(0x83e5ff, 0, 36, -14, 19, 2, 5, 0, [-0.55, 0, 0]);
    for (const side of [-1, 1]) {
      // Sharp, flat inlays use a single bevel instead of the rounded cabin profile.
      const bolt = new T.Shape();
      bolt.moveTo(-7 * side, 38);
      for (const [x,y] of [[8, 1], [2, 3], [11, -35], [-8, 0], [-2, -1]]) bolt.lineTo(x * side, y);
      bolt.closePath();
      const panel = new T.ExtrudeGeometry(bolt, { depth: 5, bevelSegments: 1, bevelThickness: 1, bevelSize: 1 });
      b.piece(panel, 0xffdc12, side * 20, 20, 6, [-Math.PI / 2, side * 0.38, -side * 0.1]);
      b.box(0xffa905, side * 15, 31, 32, 7, 23, 17, 3, [0.63, 0, -side * 0.18]);
    }
  } else {
    b.box(0x192e51, 0, 21, 16, 30, 6, 20, 2);
    b.box(0x183869, 0, 24, -7, 32, 10, 27, 4, [-0.32, 0, 0]);
    b.box(0x5bcdf7, -11, 29, -7, 4, 1, 20, 0, [-0.32, 0, 0]);
    if (tide) {
      b.box(0xe9ffff, 0, 27, 20, 30, 14, 20, 4);
      b.relief(0x0283b4, [[-11,-6],[-3,19],[3,24],[6,5],[16,-6]], 3, 2, 1, 0, 36, 23, [0, Math.PI/2, 0]);
      for (const side of [-1, 1]) {
        b.line(0xffdf55, [[0,24,-44],[side*15,24,-20],[side*18,24,25]], 2);
        b.sphere(0xf4ffff, side*23, 19, 14, 6, 4, 21, [0, side*0.48, 0]);
        b.sphere(0x0dced8, side*26, 20, 19, 4, 4, 12, [0, side*0.48, 0]);
      }
    } else if (orange || royal) {
      for (const s of [-1, 1]) {
        b.box(0xfffcde, s * 8, 26, 19, 13, 9, 18, 3);
        b.box(royal ? 0x3172ff : 0xffc114, s * 8, 29, 26, 14, 14, 9, 3, [-0.2, 0, 0]);
        b.line(
          0xffffff,
          [
            [0, 22, -44],
            [s * 14, 22, -20],
            [s * 18, 22, 21],
          ],
          2.5,
        );
        for (let i = 0; i < (royal ? 3 : 1); i++)
          b.sphere(royal ? 0xfffcee : 0xff6a00, s * (26 + i * 3), 18, 27 - i * 9, 6, 6, 18, [0, s * 0.52, 0]);
      }
      if (royal)
        b.relief(
          0xffcb0c,
          [
            [-13, -7],
            [-18, 9],
            [-7, 2],
            [0, 16],
            [7, 2],
            [18, 9],
            [13, -7],
          ],
          1,
          6,
          1.7,
          0,
          40,
          -7,
          [-0.56, 0, 0],
        );
      else b.box(0xfe630d, 0, 31, 35, 51, 6, 11, 3);
    }
  }
  if (fishing) {
    b.box(0xfffcf1, 0, 26, -2, 33, 18, 26, 3);
    b.box(0x245788, 0, 32, -2, 34, 13, 27, 1);
    b.box(0xfb571c, 0, 42, -2, 37, 8, 31, 3);
    b.disk(0xffffff, 0, 60, -1, 1.75, 41, 2, 9);
    b.box(0xffc805, 10, 72, -1, 21, 11, 3);
    for (const z of [-15, 14])
      for (const x of [-24, 24]) {
        b.piece(new T.TorusGeometry(5, 2.6, 6, 12), 0x14365d, x, 11, z, [0, Math.PI / 2, 0]);
      }
  }
  for (const d of [-1, 1])
    b.line(
      ghost ? 0xddaaff : 0xf3ffff,
      [
        [d * 20, 1, 6],
        [d * 29, 1, 38],
        [d * 48, 1, 87],
      ],
      2.3,
      8,
      0.84,
    );
  b.line(
    ghost ? 0xc57fff : 0xaaefff,
    [
      [0, 1, 46],
      [2, 1, 62],
      [-1, 1, 103],
    ],
    3.4,
    7,
    0.9,
  );
  return b.mesh(mat);
}

export function cay(mat: T.Material) {
  const b = new Parts();
  b.lathe(
    0xffdc86,
    [
      [65, 0],
      [62, 5],
      [45, 15],
      [23, 18],
      [0, 18],
    ],
    0,
    0,
    0,
    30,
  );
  b.line(
    0x9d5c2d,
    [
      [4, 16, 0],
      [3, 53, 0],
      [-13, 81, 0],
    ],
    6,
    6,
  );
  for (let i = 0; i < 7; i++) {
    const a = (tau * i) / 7;
    b.local(-13, 83, 0, [0, a, 0], () => {
      b.sphere(i % 2 ? 0x47bd28 : 0x84db23, 17, 6, 0, 25, 6, 12, [0, 0, -0.17]);
      b.sphere(i % 2 ? 0x47bd28 : 0x84db23, 37, -5, 0, 19, 5, 9, [0, 0, -0.88]);
    });
  }
  for (let i = 0; i < 3; i++) b.sphere(0xa56530, -19 + i * 8, 76 - (i % 2) * 6, 8, 6);
  b.sphere(0x189f67, 28, 18, -8, 18, 12, 16);
  b.sphere(0x69d634, 14, 17, -2, 10, 8, 12);
  b.sphere(0xb8bcd0, -44, 7, 32, 10, 10, 9);
  return b.mesh(mat);
}

export function coastWave(index: number, base: ReturnType<typeof surf>) {
  const n = 64,
    pos = [0, 0, 0],
    uv = [0.5, 0.5],
    tri = [];
  for (let k = 0; k < n; k++) {
    const a = (tau * k) / n,
      r = shelfScale * shore(index, a);
    const x = Math.sin(a),
      z = Math.cos(a);
    pos.push(x * r, 0, z * r * 0.97);
    uv.push(0.5 + 0.5 * x, 0.5 + 0.5 * z);
    tri.push(0, k + 1, 1 + ((k + 1) % n));
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(tri);
  return new T.Mesh(g, base.material);
}
export function ripple() {
  const mat = new T.ShaderMaterial({
    uniforms: { t: { value: 0 }, burst: { value: 0 } },
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 q;uniform float t,burst;
   void main(){
     float r=length(q),w=fract(t*.69);
     float band=1.-smoothstep(.0,.018,abs(r-.66-.32*w));
     float edge=1.-smoothstep(.005,.099,abs(r-.63));
     float gleam=.5+.5*sin(7.*t+q.x*8.+q.y*5.);
     vec3 tint=mix(vec3(1.,.69,.03),vec3(1.,1.,.54),.7*gleam+.3*burst);
     gl_FragColor=vec4(tint,band*(1.-w)+edge*(.72+.25*gleam));
   }`,
  });
  return new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mat);
}

export function spray() {
  const mat = new T.ShaderMaterial({
    uniforms: { t: { value: 0 }, power: { value: 0 } },
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 q;void main(){q=vec2(uv.x*2.-1.,1.-uv.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 q;uniform float t,power;void main(){
   float x=abs(q.x),y=q.y;
   float f=sin(t*7.-y*41.+q.x*3.)*sin(t*5.+y*13.-q.x*7.);
   float edge=1.-smoothstep(.01,.12,abs(x-.22-.65*y+.06*f));
   float wash=1.-smoothstep(.12,.23+y*.42,x);
   gl_FragColor=vec4(.86,1.,1.,(edge*.96+wash*(.4+f*.34))*(1.-y)*(.46+.54*power));
 }`,
  });
  return new T.Mesh(new T.PlaneGeometry(156, 180).rotateX(-Math.PI / 2).translate(0, 2, 94), mat);
}
