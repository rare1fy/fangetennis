import * as T from 'three';
import { Parts, tau } from './model';
import { shore } from './coast';
export function ocean() {
  const mat = new T.ShaderMaterial({
    uniforms: { t: { value: 0 }, stage: { value: 0 }, scroll: { value: 0 } },
    vertexShader: `varying vec3 pos;void main(){
      pos=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
    }`,
    fragmentShader: `
      uniform float t,stage,scroll;
      varying vec3 pos;
      void main(){
        vec2 p=pos.xz*.01;
        float y=clamp((pos.z*.585+scroll)/1600.,0.,1.);
        vec3 a=mix(vec3(.04,.525,.913),vec3(.025,.46,.89),stage);
        vec3 b=vec3(.025,.903,.85);
        float wave=sin(p.x*.85+p.y*.58+t*.41)*cos(p.y*.4-t*.31);
        float onshore=sin(p.x*1.3-p.y*.42+t*.48+wave);
        float swash=sin(4.*p.y+.8*p.x+wave*2.+t*.56);
        vec3 c=mix(a,b,clamp(y*.78+.16+.14*wave+.087*onshore,.0,1.));
        float foam=sin(13.*p.y+1.6*p.x+swash*1.3+wave*3.+t*.52);
        float light=cos(3.2*p.x+wave*1.8+t*.45)*sin(4.1*p.y-t*.35);
        c+=vec3(.06,.12,.13)*smoothstep(.85,.98,foam)*smoothstep(.21,.85,light);
        c+=.052*smoothstep(.984,1.,swash)*smoothstep(.24,.9,wave);
        c+=vec3(.019,.041,.038)*wave*light;
        float glint=cos(42.*p.y+7.4*p.x+swash*2.3+t*2.)*cos(7.*p.x+wave*3.+t*.91);
        c+=vec3(.54,.61,.55)*smoothstep(.85,.99,glint)*smoothstep(.38,.83,light);
        float caustic=sin(4.*p.x+wave*3.+swash*.44+t*.5)+sin(5.*p.y+onshore*2.2-t*.37)+.48*light;
        c+=vec3(.03,.079,.056)*(1.-smoothstep(.001,.18,abs(caustic)))*smoothstep(.29,.74,wave);
        gl_FragColor=vec4(c,1.);
      }`,
  });
  const plane = new T.Mesh(new T.PlaneGeometry(100000, 90000), mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = -1;
  return { plane, uniforms: mat.uniforms };
}
export function surf() {
  const mat = new T.ShaderMaterial({
    uniforms: { t: { value: 0 } },
    vertexShader: `varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 v;uniform float t;
    void main(){
      float l=length(v);
      float wave=sin(v.x*16.+1.6*t)*sin(v.y*19.+t);
      float r=l+.013*wave+.007*cos(49.*v.x+18.*v.y+t);
      float line=smoothstep(.815,.829,r)*(1.-smoothstep(.829,.859,r));
      float wash=smoothstep(.70,.78,r)*(1.-smoothstep(.78,.835,r));
      float glow=1.-smoothstep(.79,1.,r);
      float ao=(1.-smoothstep(.60,.86,length(v-vec2(.045,.07))));
      vec3 c=mix(vec3(.39,1.,.97),vec3(.0,.19,.60),ao);
      float outer=1.-smoothstep(.003,.014,abs(r-.917-.02*wave));
      float white=line*.94+wash*.6+.7*outer*smoothstep(.15,.8,wave);
      gl_FragColor=vec4(mix(c,vec3(.99,1.,1.),white),.58*glow+white*.55);
    }`,
    transparent: true,
    depthWrite: false,
  });
  return new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mat);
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
  const jet = look === 'skin-4',
    ghost = look === 'skin-5',
    royal = look === 'skin-6',
    orange = look === 'boat-orange';
  const skin = fishing ? 0xed4727 : orange ? 0xff5d11 : ghost ? 0x441588 : royal ? 0x1640cd : 0xffbb17;
  b.relief(ghost ? 0x240d48 : orange ? 0xff5d11 : 0x1b528c, outline, 6, 3, 2, 0, 3, 0, [-Math.PI / 2, 0, 0]);
  b.relief(ghost ? 0xcb6bff : jet ? 0x18172a : royal ? 0xffc20c : 0xffffff, outline, 7, 6, 2, 0, 10, 0, [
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
  } else {
    b.box(jet ? 0x171631 : 0x192e51, 0, 21, 16, 30, 6, 20, 2);
    b.box(0x183869, 0, 24, -7, 32, 10, 27, 4, [-0.32, 0, 0]);
    b.box(0x5bcdf7, -11, 29, -7, 4, 1, 20, 0, [-0.32, 0, 0]);
    if (jet) {
      b.box(0x241939, 0, 35, -3, 42, 6, 8, 3);
      b.box(0xffda00, 0, 30, 16, 18, 13, 33, 6);
      for (const s of [-1, 1])
        b.relief(
          0xffe700,
          [
            [-5, -18],
            [10, 0],
            [2, 0],
            [8, 22],
            [-9, -4],
            [-2, -4],
          ],
          1,
          4,
          1,
          24 * s,
          20,
          15,
          [-Math.PI / 2, 0, -s * 0.43],
        );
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
      r = shore(index, a);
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
