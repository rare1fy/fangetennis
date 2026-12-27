import * as T from 'three';

// One transparent draw per equipped racket. In view space even an edge-on
// racket can show a snow crystal or a feather without a fixed screen size.
const themes = [
  [0x92fa34, 0xffd90b],
  [0x9a60ff, 0x89fff4],
  [0xff3518, 0xffb31c],
  [0x009aff, 0xff385c],
  [0xffe419, 0xffac27],
  [0x26dfff, 0xbffffe],
  [0xff2668, 0x22ed96],
  [0x9d44ed, 0x4df9ff],
  [0xff4c18, 0xffcf17],
  [0xffe955, 0xf393ff],
];
export function enchant(theme: number) {
  const geometry = new T.BufferGeometry(),
    q = [],
    index = [],
    seed = [];
  for (let j = 0; j < 13; j++) {
    const s = 4 * j;
    q.push(-1, -1, 1, -1, 1, 1, -1, 1);
    index.push(s, s + 1, s + 2, s, s + 2, s + 3);
    for (let v = 0; v < 4; v++) seed.push(j);
  }
  geometry.setIndex(index);
  geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute(Array.from({ length: 52 }, () => [0, 0.31, 0]).flat(), 3),
  );
  geometry.setAttribute('uv', new T.Float32BufferAttribute(q, 2));
  geometry.setAttribute('seed', new T.Float32BufferAttribute(seed, 1));
  geometry.boundingSphere = new T.Sphere(new T.Vector3(0, 0.31, 0), 0.33);
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.FrontSide,
    uniforms: {
      theme: { value: theme },
      time: { value: 0 },
      grade: { value: 2 },
      stroke: { value: 0 },
      shadeA: { value: new T.Color(themes[theme][0]).convertLinearToSRGB() },
      shadeB: { value: new T.Color(themes[theme][1]).convertLinearToSRGB() },
    },
    vertexShader: `
     attribute float seed;
     uniform float theme,time,stroke,grade;
     varying vec2 st;
     varying float fade,kind,angle,variant;
     void main(){
       st=uv;
       bool epic=grade>1.5;
       bool head=seed<.5;
       float t=time;
       float phase=fract(seed*.61803+t*(theme==5.?.56:theme==6.?1.05:.83));
       float pulse=sin(phase*3.1415926);
       float theta=seed*2.4+t*.87;
       float r=1.08+phase*(.37+stroke*.19);
       if(theme==7.){theta+=t*1.57;r=1.58-.42*phase;}
       if(theme==2.||theme==8.)theta=seed*.72;
       if(theme==4.)theta=seed*2.4+floor(t*5.)*.33;
       vec3 center=vec3(.098*sin(theta),.129*cos(theta),0.)*r;
       center.z=.022*sin(t*2.7+seed);
       float k=1.;
       if(theme==0.){center.y-=.038*phase;center.x+=.014*sin(phase*7.+seed);}
       if(theme==1.){center.y+=.062*phase;center.x+=.011*sin(phase*5.+seed);k=1.22;}
       if(theme==2.||theme==8.){center.y+=.062*phase;k=1.24;}
       if(theme==3.){center.y+=.018*cos(t*8.+seed);}
       if(theme==5.||theme==6.){center.y-=.058*phase;k=1.16;}
       if(theme==9.){k=1.33;}
       float sz=k*(.023+.008*sin(seed*26.))*(.71+.29*pulse)*(1.+stroke*.41);
       if(!epic)sz*=.68;
       float unit=length(modelViewMatrix[0].xyz);
       vec4 anchor=modelViewMatrix*vec4(position+(head?vec3(0.):center),1.);
       if(head)sz=.219;
       anchor.xy+=uv*sz*unit;
       gl_Position=projectionMatrix*anchor;
       fade=head?(epic?.36:.13)*(.79+.19*sin(4.*t)+stroke*.35):pulse*(epic?.99:.46);
       angle=seed+time*(theme==5.?1.2:2.48);
       kind=head?-1.:theme;
       variant=mod(seed,2.);
     }`,
    fragmentShader: `
     varying vec2 st;
     varying float fade,kind,angle,variant;
     uniform vec3 shadeA,shadeB;
     mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
     float disc(vec2 p,float r){return 1.-smoothstep(r-.064,r+.064,length(p));}
     float bar(float x,float r){return 1.-smoothstep(r-.053,r+.053,abs(x));}
     void main(){
       vec2 p=st;
       float d=length(p), ink=0.,glow=1.-smoothstep(.08,1.,d);
       vec3 c=mix(shadeA,shadeB,variant);
       if(kind<0.){
         float r=length(p);float halo=bar(r-.61,.055)*.58+bar(r-.6,.19)*.24;
         c=mix(shadeA,shadeB,.5+.5*sin(7.*p.y-angle));
         gl_FragColor=vec4(c,halo*fade);return;
       }
       if(kind==0.){
         p=rot(angle)*p;
         ink=disc(vec2(p.x+p.y*p.y*.63,p.y*.4),.34);
       }else if(kind==1.){
         ink=disc(p-vec2(0.,.17),.49)+bar(p.x,.48)*bar(p.y+.21,.32+.13*sin(12.*p.x+angle));
         ink=clamp(ink,0.,1.)*(1.-disc(vec2(abs(p.x)-.19,p.y-.21),.096));
       }else if(kind==2.){
         p.x+=sin(p.y*4.+angle*2.)*.15;
         ink=disc(vec2(p.x,p.y*.57),.38-.22*p.y);
       }else if(kind==3.||kind==4.){
         p=rot(.22*sin(angle))*p;
         float zig=p.x-.36*p.y+.20*sign(p.y);
         ink=max(bar(zig,.17)*bar(p.y,.78),bar(p.y,.12)*bar(p.x,.35));
       }else if(kind==5.){
         for(int j=0;j<3;j++)ink=max(ink,bar((rot(angle+float(j)*1.047)*p).x,.095)*disc(p,.78));
       }else if(kind==6.){
         p=rot(angle)*p;
         ink=bar(p.x,.31)*bar(p.y,.58);
       }else if(kind==7.){
         p=rot(angle)*p;ink=bar(length(vec2(p.x,p.y*1.7))-.56,.144);
       }else if(kind==8.){
         p=rot(.49*sin(angle))*p;
         ink=disc(vec2(p.x+p.y*p.y*.51,p.y*.38),.32)*(1.-bar(p.x+.21*p.y,.055)*step(.0,p.y));
       }else{
         p=rot(angle*.42)*p;
         ink=1.-smoothstep(.78,1.05,sqrt(abs(p.x))+sqrt(abs(p.y)));
       }
       c=mix(c,vec3(1.),ink*(.27+.61*glow));
       gl_FragColor=vec4(c,fade*min(1.,ink+.69*glow)*(1.-smoothstep(.71,.999,max(abs(p.x),abs(p.y)))));
     }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'RacketVFX';
  mesh.renderOrder = 2;
  return mesh;
}
export function updateEnchant(
  fx: ReturnType<typeof enchant>,
  grade: number,
  time: number,
  stroke: number,
  compact: boolean,
  enabled: boolean,
) {
  fx.visible = enabled && grade > 0;
  if (!fx.visible) return;
  fx.geometry.setDrawRange(0, 6 * (grade === 1 ? 4 : compact ? 9 : 13));
  const u = fx.material.uniforms;
  u.time.value = time;
  u.grade.value = grade;
  u.stroke.value = stroke;
}
