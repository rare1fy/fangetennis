import * as T from 'three';
import { disposeScenes } from './dispose';
import { layoutMetrics } from '../platform/layout';
interface Display {
  width: number;
  height: number;
  safeTop: number;
  safeBottom: number;
  safeLeft?: number;
  safeRight?: number;
}

// Sizes from the platform already include devicePixelRatio. Limit the total
// framebuffer too: on desktop the 9:16 safe area is only part of the canvas.
export const resolution = {
  software: { width: 432, pixels: 640 * 1024 },
  showcase: { width: 1440, pixels: 1440 * 3200 },
  high: { width: 1170, pixels: 1170 * 2600 },
  auto: { width: 900, pixels: 1920 * 1080 },
  compact: { width: 540, pixels: 1600 * 1024 },
} as const;
type Budget = (typeof resolution)[keyof typeof resolution];

export function courtBudget(quality: string, compact: boolean) {
  if (compact || quality === '流畅') return resolution.compact;
  return quality === '高清' ? resolution.high : resolution.auto;
}

export function viewport({ width, height, safeTop, safeBottom, safeLeft, safeRight }: Display, budget: Budget, edge = 4096) {
  const area = layoutMetrics(width, height, safeTop, safeBottom, safeLeft, safeRight);
  const span = area.scale * 900;
  const density = Math.min(
    1,
    budget.width / span,
    edge / Math.max(width, height),
    Math.sqrt(budget.pixels / (width * height)),
  );
  const bufferW = Math.max(1, Math.floor(width * density + 1e-7)),
    bufferH = Math.max(1, Math.floor(height * density + 1e-7));
  // Map from physical pixels to the rounded buffer independently on each axis.
  // This keeps the court and the full-bleed overlay on the same pixel centres.
  const w = Math.max(1, Math.round((span * bufferW) / width)),
    h = Math.max(1, Math.round((span * 16 * bufferH) / (9 * height)));
  // Canvas and touch coordinates have a top-left origin. WebGL's viewport starts at the bottom left.
  const x = Math.round((bufferW - w + (((safeLeft ?? 0) - (safeRight ?? 0)) * bufferW) / width) / 2),
    y = Math.round((bufferH - h + ((safeBottom - safeTop) * bufferH) / height) / 2);
  return { bufferW, bufferH, x, y, w, h };
}

const fullscreen = `
 varying vec2 texCoord;
 void main() {
   texCoord = uv;
   gl_Position = vec4(position.xy, 0., 1.);
 }`;

function createPodium() {
  const scene = new T.Scene();
  const material = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      clock: { value: 0 },
      kit: { value: new T.Color() },
      winner: { value: 0 },
    },
    vertexShader: fullscreen,
    fragmentShader: `
    varying vec2 texCoord;
    uniform float clock,winner;
    uniform vec3 kit;
    void main(){
      vec2 p=(texCoord-vec2(.5,.57))*vec2(1.,1.77778);
      float d=length(p);
      float a=atan(p.y,p.x)+clock*.349;
      float spokes=smoothstep(.16,.21,fract(a*2.54648));
      vec3 bg=mix(vec3(.025,.084,.181),vec3(.059,.197,.381),1.-smoothstep(.0,.88,d));
      float line=texCoord.y+.11*p.x;
      float stripe=step(.35,line)*step(line,.892);
      float angle=texCoord.x-.83*texCoord.y;
      vec3 band=mix(kit,vec3(.135,.52,.932),.53);
      band=mix(band,vec3(.032,.144,.318),.58*step(.03,angle));
      band+=.047*step(.56,fract(angle*28.));
      bg=mix(bg,band,stripe*.84);
      bg+=vec3(.13,.28,.36)*exp(-d*d*7.);
      bg+=vec3(.08,.075,.046)*spokes*(1.-smoothstep(.2,.84,d))*(.4+.6*winner);
      gl_FragColor=vec4(bg,1.);
    }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return { scene, uniforms: material.uniforms };
}

export function createSurface(
  canvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  overlayArea: 'screen' | 'viewport' = 'screen',
) {
  const options: WebGLContextAttributes = {
    alpha: false,
    antialias: true,
    powerPreference: 'high-performance',
  };
  // Some mini-game canvases throw for unknown context names instead of returning null.
  let gl: WebGLRenderingContext | null = null;
  if (typeof WebGL2RenderingContext !== 'undefined') {
    try {
      gl = canvas.getContext('webgl2', options);
    } catch {}
  }
  gl ??= canvas.getContext('webgl', options);
  if (!gl) throw new Error('无法启动 3D 球场，请启用 WebGL');
  if (!('drawArraysInstanced' in gl) && !gl.getExtension('ANGLE_instanced_arrays'))
    throw new Error('该设备缺少 WebGL 实例绘制支持');
  const renderer = new T.WebGLRenderer({ canvas, context: gl, ...options });
  const maxViewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array;
  const maxEdge = Math.min(4096, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), maxViewport[0], maxViewport[1]);
  renderer.autoClear = false;
  renderer.setClearColor(0x06152f, 1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;

  // Render the scene directly on the display and blend one transparent, unlit
  // canvas layer. It already holds sRGB pixels, so no transfer function is applied.
  const camera = new T.Camera();
  const ui = new T.Scene();
  const tex = new T.CanvasTexture(overlay);
  tex.generateMipmaps = false;
  tex.minFilter = T.LinearFilter;

  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      vertexShader: fullscreen,
      uniforms: { layer: { value: tex } },
      fragmentShader: `varying vec2 texCoord;
        uniform sampler2D layer;
        void main() { gl_FragColor=texture2D(layer,texCoord); }`,
    }),
  );
  quad.frustumCulled = false;
  ui.add(quad);
  const podium = createPodium();
  let display = {
    width: canvas.width,
    height: canvas.height,
    safeTop: 0,
    safeBottom: 0,
    safeLeft: 0,
    safeRight: 0,
  };

  let active: ReturnType<typeof viewport> | undefined;
  const lens = new T.Matrix4(),
    view = new T.Vector4();

  function resize(width: number, height: number, safeTop = 0, safeBottom = 0, safeLeft = 0, safeRight = 0) {
    if (
      width !== display.width ||
      height !== display.height ||
      safeTop !== display.safeTop ||
      safeBottom !== display.safeBottom ||
      safeLeft !== display.safeLeft ||
      safeRight !== display.safeRight
    ) {
      tex.dispose();
      tex.needsUpdate = true;
    }
    display = { width, height, safeTop, safeBottom, safeLeft, safeRight };
  }
  function begin(budget: Budget) {
    const v = viewport(display, budget, maxEdge);
    if (canvas.width !== v.bufferW || canvas.height !== v.bufferH)
      renderer.setSize(v.bufferW, v.bufferH, false);
    renderer.setScissorTest(false);
    renderer.clear();
    renderer.setViewport(v.x, v.y, v.w, v.h);
    renderer.setScissor(v.x, v.y, v.w, v.h);
    renderer.setScissorTest(true);
    active = v;

    return v;
  }
  // Extend the frustum to cover the physical display on all four edges. Render
  // once, with the original 900 x 1600 rectangle unchanged for aim, HUD and input.
  function drawCourt(scene: T.Scene, camera: T.PerspectiveCamera) {
    const v = active;
    if (!v || (v.bufferH === v.h && v.bufferW === v.w)) {
      renderer.render(scene, camera);
      return;
    }
    renderer.getViewport(view);
    lens.copy(camera.projectionMatrix);
    const m = camera.projectionMatrix.elements;
    m[0] *= view.z / v.bufferW;
    m[8] = 1 - (2 * view.x + view.z) / v.bufferW;
    m[5] *= view.w / v.bufferH;
    m[9] = 1 - (2 * view.y + view.w) / v.bufferH;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    renderer.setScissor(0, 0, v.bufferW, v.bufferH);
    renderer.setViewport(0, 0, v.bufferW, v.bufferH);
    try {
      renderer.render(scene, camera);
    } finally {
      camera.projectionMatrix.copy(lens);
      camera.projectionMatrixInverse.copy(lens).invert();
    }
  }
  function background(color: string, clock: number, winner: boolean) {
    podium.uniforms.clock.value = clock;
    podium.uniforms.kit.value.set(color).convertLinearToSRGB();
    podium.uniforms.winner.value = +winner;
    renderer.render(podium.scene, camera);
  }
  // When the browser presents the foreground directly, there is no texture
  // upload or fullscreen draw at the end of the frame.
  function finish() {
    active = undefined;
  }
  function compose(dirty = true, keepFrame = false) {
    const v = active ?? begin(resolution.auto);
    // Game overlays already include overscan. Studio controls share the actor's
    // 9:16 safe area and the same touch coordinates on tablets and tall screens.
    if (overlayArea === 'screen') {
      renderer.setViewport(0, 0, v.bufferW, v.bufferH);
      renderer.setScissor(0, 0, v.bufferW, v.bufferH);
    }
    if (dirty) tex.needsUpdate = true;
    renderer.render(ui, camera);
    if (keepFrame) renderer.setViewport(v.x, v.y, v.w, v.h);
    else active = undefined;
  }
  function dispose() {
    disposeScenes(ui, podium.scene);
    tex.dispose();
    renderer.dispose();
  }
  return { renderer, resize, begin, drawCourt, background, compose, finish, dispose };
}
