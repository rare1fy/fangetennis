import * as T from 'three';

import { rigs } from './landmarks';
import { resultPlayer } from './resultRig';

const vertexShader = `
uniform vec2 neck,grip,freeArm,shift,anchor;
uniform vec4 pose;
uniform vec3 follow;
uniform float portraitHeight, defeated;
uniform float player;
varying vec2 local;
vec2 turn(vec2 p, vec2 joint, float angle){
  float c=cos(angle), s=sin(angle);
  return joint + mat2(c,s,-s,c)*(p-joint);
}
void main(){
  vec2 v=vec2(uv.x, 1.-uv.y)*(defeated>.5?vec2(724.):vec2(619.,845.));
  local=v;
  // Weight the planted legs out of the spine bend. The free arm and racket
  // rotate from separate joints. Both hands stay on the grip for player 0.
  float trunk=1.-smoothstep(340.,680.,v.y);
  float pelvis=1.-smoothstep(495.,707.,v.y);
  float cut=neck.x-145.;
  if(player>1.5 && player<3.5)cut=player<2.5?207.:253.;
  if(player>4.5)cut=182.;
  float wrist=(1.-smoothstep(cut-22.,cut+20.,v.x))*(1.-smoothstep(grip.y+28.,grip.y+73.,v.y));
  if(player<.5)wrist=smoothstep(361.,421.,v.x)*(1.-smoothstep(351.,427.,v.y));
  if(player>2.5 && player<3.5)wrist*=smoothstep(107.,184.,v.y);
  float head=(1.-wrist)*(1.-smoothstep(neck.y-24.,neck.y+32.,v.y));
  float hand=player<.5?0.:smoothstep(freeArm.x-50.,freeArm.x+25.,v.x)*smoothstep(265.,333.,v.y)*(1.-smoothstep(432.,496.,v.y));
  vec2 p=v;
  p=mix(p,turn(p,grip,pose.z)+vec2(follow.z,follow.z*.46),wrist);
  p=mix(p,turn(p,freeArm,pose.w),hand);
  p=mix(p,turn(p,neck,pose.y),head);
  float ends=head*(1.-smoothstep(65.,neck.y-75.,v.y));
  p+=ends*follow.xy;
  if(player>4.5)p+=smoothstep(365.,423.,v.x)*(1.-smoothstep(293.,348.,v.y))*follow.xy*1.65;
  p=mix(p,turn(p,vec2(320.,477.),pose.x),trunk);
  p+=vec2(shift.x*pelvis,shift.y*trunk);
  if(defeated>.5)p=position.xy;
  vec2 screen=anchor+(defeated>.5?(p-vec2(362.,724.))*(portraitHeight/724.):(p-vec2(310.,845.))*(portraitHeight/845.));
  gl_Position=vec4(screen.x/450.-1.,1.-screen.y/800.,0.,1.);
}`;

const fragmentShader = `
uniform sampler2D atlas;
uniform vec2 sheetSize;
uniform float startX,blink,player,defeated;
uniform vec4 eyeA,eyeB;
uniform vec2 curveA,curveB;
uniform vec3 skin,lash;
varying vec2 local;
void main(){
  vec2 uv0=vec2((startX+clamp(local.x,.5,618.5))/sheetSize.x,1.-clamp(local.y,.5,844.5)/sheetSize.y);
  if(defeated>.5)uv0=vec2((startX+clamp(local.x,.5,723.5))/sheetSize.x,1.-clamp(local.y,.5,723.5)/sheetSize.y);
  vec4 col=texture2D(atlas,uv0);
  if(blink>.001 && local.y>160. && local.y<303.){
    bool left=local.x<eyeA.y;
    vec4 eye=left?eyeA:eyeB;
    vec2 curve=left?curveA:curveB;
    float t=(local.x-eye.x)/(eye.y-eye.x);
    if(t>0. && t<1.){
      float k=4.*t*(1.-t);
      float y=mix(eye.z,eye.w,t);
      float top=y+curve.x*k-3.5;
      float base=y+curve.y*sqrt(k)+3.5;
      if(player==5. || player==1.)base+=max(0.,(left?1.-t:t)-.54)*17.;
      float lid=mix(top,y+min(23.,curve.y*.68)*(.82*k+.18*sqrt(k))+.5,blink);
      float a=smoothstep(0.,.24,blink)*smoothstep(0.,.07,k);
      float fill=smoothstep(top-3.,top+1.2,local.y)*(1.-smoothstep(lid-1.,lid+1.,local.y));
      float close=smoothstep(.72,.98,blink)*smoothstep(lid-2.,lid,local.y)*(1.-smoothstep(base-2.,base+3.,local.y));
      vec3 tint=skin*(.89+.14*clamp((local.y-top)/(base-top),0.,1.));
      col.rgb=mix(col.rgb,tint,max(fill,close)*a);
      float line=1.-smoothstep(.8,2.7,abs(local.y-lid));
      col.rgb=mix(col.rgb,lash,line*a);
    }
  }
  gl_FragColor=col;
}`;

export function createLobbyRig(renderer: T.WebGLRenderer) {
  const scene = new T.Scene(),
    camera = new T.Camera();
  const sheets = new Map<CanvasImageSource, T.Texture>();
  const v2 = () => ({ value: new T.Vector2() });
  const uniforms = {
    atlas: { value: null as T.Texture | null },
    sheetSize: v2(),
    startX: { value: 0 },
    anchor: v2(),
    portraitHeight: { value: 820 },
    defeated: { value: 0 },
    neck: v2(),
    grip: v2(),
    freeArm: v2(),
    shift: v2(),
    player: { value: 0 },
    pose: { value: new T.Vector4() },
    follow: { value: new T.Vector3() },
    eyeA: { value: new T.Vector4() },
    eyeB: { value: new T.Vector4() },
    curveA: v2(),
    curveB: v2(),
    skin: { value: new T.Vector3() },
    lash: { value: new T.Vector3() },
    blink: { value: 0 },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const geometry = new T.PlaneGeometry(1, 1, 48, 64);
  const mesh = new T.Mesh<T.BufferGeometry, T.ShaderMaterial>(geometry, material);
  function createResult(i:number, win:boolean, honor:number) {
    const player = resultPlayer(i,win,honor),
      geo = new T.BufferGeometry();
    const uv = player.mesh.uvs.map((v, j) => (j % 2 ? 1 - v : v));
    geo.setIndex(player.mesh.triangles);
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    const coords = new Float32Array((uv.length / 2) * 3);
    const dst = new T.BufferAttribute(coords, 3).setUsage(T.DynamicDrawUsage);
    geo.setAttribute('position', dst);
    return {
      geo,
      step(sec: number) {
        const shut = player.animate(sec, coords);
        dst.needsUpdate = true;
        return shut;
      },
    };
  }
  const results: ReturnType<typeof createResult>[] = [];
  mesh.frustumCulled = false;
  scene.add(mesh);
  function draw(
    id: number,
    ms: number,
    x: number,
    y: number,
    sheet: CanvasImageSource,
    height = 820,
    defeated?: boolean,
    honor = 0,
  ) {
    let tex = sheets.get(sheet);
    if (!tex) {
      tex = new T.Texture(sheet as HTMLImageElement);
      tex.minFilter = T.LinearFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      sheets.set(sheet, tex);
    }
    const cfg = rigs[id],
      u = uniforms;
    const image = sheet as HTMLImageElement;
    u.atlas.value = tex;
    u.sheetSize.value.set(image.width, image.height);
    u.startX.value = (id % 3) * (defeated===undefined?620:724);
    u.player.value = id;
    u.portraitHeight.value = height;
    u.anchor.value.set(450 + x, 1142 + y);
    u.neck.value.fromArray(cfg.neck);
    u.grip.value.fromArray(cfg.grip);
    u.freeArm.value.fromArray(cfg.free);
    u.eyeA.value.fromArray(cfg.eyes[0]);
    u.eyeB.value.fromArray(cfg.eyes[1]);
    u.curveA.value.fromArray(cfg.eyes[0], 4);
    u.curveB.value.fromArray(cfg.eyes[1], 4);
    u.skin.value.fromArray(cfg.skin).multiplyScalar(1 / 255);
    u.lash.value.fromArray(cfg.lash).multiplyScalar(1 / 255);
    const sec = ms * 0.001,
      a = (sec * 2 * Math.PI) / cfg.period + id * 0.71;
    const slow = 0.5 * a + 0.65;
    const breath = Math.sin(a + 0.13 * Math.sin(a));
    const weight = Math.sin(slow);
    u.shift.value.set(4.1 * weight, -5.5 * breath);
    u.pose.value.set(
      0.011 * Math.sin(slow - 0.34),
      0.022 * Math.sin(slow - 0.58) + 0.01 * Math.sin(a - 0.43),
      (id === 0 ? 0.029 : 0.043) * Math.sin(a - 0.88) + 0.013 * Math.sin(slow),
      0.041 * Math.sin(a - 1.16),
    );
    u.follow.value.set(
      cfg.hair * 1.6 * Math.sin(a - 1.14),
      cfg.hair * 1.15 * Math.sin(a - 1.38),
      1.8 * Math.sin(a - 0.5),
    );
    const clock = (sec + id * 0.43) % 8.37;
    const pulse = (t: number) =>
      T.MathUtils.smoothstep(t, 0, 0.082) * (1 - T.MathUtils.smoothstep(t, 0.112, 0.239));
    u.blink.value = Math.max(pulse(clock - 1.74), pulse(clock - 5.51));
    u.defeated.value = defeated===undefined ? 0 : 1;
    if (defeated!==undefined) {
      const key = id + (defeated ? 6 : honor >= 4 ? 18 : honor === 3 ? 12 : 0);
      const player = (results[key] ??= createResult(id,!defeated,honor));
      mesh.geometry = player.geo;
      u.blink.value = player.step(sec);
    } else {
      mesh.geometry = geometry;
      if (honor >= 4) {
        // A short salute followed by a nod. Keep the gaze on the camera.
        const beat = (sec + 7.45) % 8.37;
        const salute = T.MathUtils.smoothstep(beat, 0, .32) * (1 - T.MathUtils.smoothstep(beat, .59, 1.12));
        u.pose.value.z -= .098 * salute;
        u.pose.value.y += .032 * salute;
        u.pose.value.x -= .016 * salute;
        u.follow.value.z += 3 * salute;
      }
    }
    renderer.render(scene, camera);
  }
  return {
    draw,
    dispose() {
      for (const t of sheets.values()) t.dispose();
      sheets.clear();
      geometry.dispose();
      results.forEach((v) => v.geo.dispose());
      material.dispose();
    },
  };
}
