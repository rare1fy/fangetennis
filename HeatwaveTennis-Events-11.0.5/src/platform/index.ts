import { mini, type TouchEvent } from './mini';
import { layoutMetrics } from './layout';

export type PointerType = 'down' | 'move' | 'up' | 'cancel';
type PointerCallback = (type: PointerType, x: number, y: number, id: number) => void;
type KeyCallback = (type: 'down' | 'up', key: string) => void;
type ResizeCallback = (width: number, height: number, safeTop: number, safeBottom: number, safeLeft: number, safeRight: number) => void;

const noop = () => {};
function canvasForHost(): HTMLCanvasElement {
  if (!mini) return document.createElement('canvas');
  const canvas = mini.createCanvas();
  // Three registers context-loss handlers on its canvas. Some hosts expose
  // only getContext, width and height on the native surface.
  if (!canvas.style) Object.assign(canvas, { style: {} });
  canvas.addEventListener ??= noop;
  canvas.removeEventListener ??= noop;
  return canvas;
}

function makeCanvas(w: number, h: number) {
  const c = canvasForHost();
  c.width = w;
  c.height = h;
  drawingContext(c);
  return c;
}

export function drawingContext(c: HTMLCanvasElement, software = false) {
  // A software WebGL driver emulates GPU canvas commands too. Ask the
  // browser for its CPU raster path only in that configuration.
  const g = software ? c.getContext('2d', { willReadFrequently: true }) : c.getContext('2d');
  if (!g) throw new Error('无法创建绘图画布');
  if (!g.roundRect) {
    // All game paths use one uniform radius.
    g.roundRect = function (x, y, w, h, radius = 0) {
      const r = Math.min(Number(radius) || 0, w * 0.5, h * 0.5);
      this.moveTo(x + r, y);
      this.lineTo(x + w - r, y);
      this.quadraticCurveTo(x + w, y, x + w, y + r);
      this.lineTo(x + w, y + h - r);
      this.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      this.lineTo(x + r, y + h);
      this.quadraticCurveTo(x, y + h, x, y + h - r);
      this.lineTo(x, y + r);
      this.quadraticCurveTo(x, y, x + r, y);
      this.closePath();
    };
  }
  if (!g.ellipse) {
    g.ellipse = function (x, y, rx, ry, angle, from, to, reverse) {
      this.save();
      this.translate(x, y);
      this.rotate(angle);
      this.scale(rx, ry);
      this.arc(0, 0, 1, from, to, reverse);
      this.restore();
    };
  }
  g.resetTransform ??= () => g.setTransform(1, 0, 0, 1, 0, 0);
  return g;
}

function viewport(canvas: HTMLCanvasElement) {
  if (mini) {
    const info = mini.getWindowInfo?.() ?? mini.getSystemInfoSync();
    const { windowWidth: width, windowHeight: height, pixelRatio } = info;
    let menu = 0;
    try {
      menu = mini.getMenuButtonBoundingClientRect?.()?.bottom || 0;
    } catch {
      /* unavailable on some hosts */
    }
    const safe = info.safeArea;
    const status = Math.max(safe?.top || 0, info.statusBarHeight || 0);
    // Some hosts only expose their status bar until the first resize.
    const top = Math.max(status, menu > 0 && menu < height / 3 ? menu : status + 40);
    const bottom = Math.max(0, height - (safe?.bottom || height));
    const safeLeft = Math.max(0, safe?.left || 0);
    const safeRight = Math.max(0, width - (safe?.right || width));
    return { width, height, left: 0, y: 0, pixelRatio, top, bottom, safeLeft, safeRight };
  }

  const area = canvas.getBoundingClientRect();
  const style = getComputedStyle(canvas);
  const inset = (side: string) => parseFloat(style.getPropertyValue('--safe-' + side)) || 0;
  return {
    width: area.width || window.innerWidth,
    height: area.height || window.innerHeight,
    left: area.left,
    y: area.top,
    pixelRatio: window.devicePixelRatio,
    top: inset('top'),
    bottom: inset('bottom'),
    safeLeft: inset('left'),
    safeRight: inset('right'),
  };
}

export function createPlatform() {
  // On WeChat the first canvas is the display. No offscreen allocations before this point.
  const surface = mini ? canvasForHost() : document.querySelector('canvas');
  if (!surface) throw new Error('缺少游戏画布');
  const canvas = surface;
  if (!mini) {
    canvas.style.setProperty('--safe-top', 'env(safe-area-inset-top, 0px)');
    canvas.style.setProperty('--safe-bottom', 'env(safe-area-inset-bottom, 0px)');
    canvas.style.setProperty('--safe-left', 'env(safe-area-inset-left, 0px)');
    canvas.style.setProperty('--safe-right', 'env(safe-area-inset-right, 0px)');
  }
  const remove: Array<() => void> = [];
  const points = new Map<number, { x: number; y: number }>();
  const pressed = new Set<string>();
  let pointer: PointerCallback = noop;
  let key: KeyCallback = noop;
  let resize: ResizeCallback = noop;
  let active: (visible: boolean) => void = noop;
  let visible = !!mini || !document.hidden;
  let pending = 0;
  // Keep shader animation time small enough for single-precision uniforms.
  // The native frame callback on some hosts does not use millisecond units.
  // A phone clock correction must not leave the renderer and tap guards
  // waiting for the previous time of day. Calendar rewards still use Date.now.
  let previous = Date.now(), elapsed = 0;
  const now = mini ? () => {
    const wall = Date.now();
    elapsed += Math.max(0, wall - previous);
    previous = wall;
    return elapsed;
  } : () => performance.now();

  let left = 0,
    top = 0,
    edge = 0,
    scale = 1,
    ratio = 1;
  function interrupt() {
    for (const [id, p] of points) pointer('cancel', p.x, p.y, id);
    points.clear();
    for (const button of pressed) key('up', button);
    pressed.clear();
  }
  function fit() {
    interrupt();
    const v = viewport(canvas);
    ratio = v.pixelRatio || 1;
    const width = Math.max(1, Math.round(v.width * ratio));
    const height = Math.max(1, Math.round(v.height * ratio));
    const safeTop = Math.round(v.top * ratio);
    const safeBottom = Math.round(v.bottom * ratio);
    const safeLeft = Math.round(v.safeLeft * ratio);
    const safeRight = Math.round(v.safeRight * ratio);
    const area = layoutMetrics(width, height, safeTop, safeBottom, safeLeft, safeRight);
    scale = area.scale;
    edge = area.edge;
    left = v.left * ratio + area.x;
    top = v.y * ratio + area.y;
    resize(width, height, safeTop, safeBottom, safeLeft, safeRight);
  }
  function relay(type: PointerType, id: number, clientX: number, clientY: number) {
    if (!visible) return;
    const prev = points.get(id);
    const x = Number.isFinite(clientX) ? (clientX * ratio - left) / scale : prev?.x;
    const y = Number.isFinite(clientY) ? (clientY * ratio - top) / scale : prev?.y;
    if (x === undefined || y === undefined) return;
    if (type === 'down') {
      if (prev || x < 0 || y < -edge || x >= 900 || y >= 1600 + edge) return;
    } else if (!prev) return;
    if (type === 'down' || type === 'move') points.set(id, { x, y });
    else points.delete(id);
    pointer(type, x, y, id);
  }
  function show(next: boolean) {
    if (visible === next) return;
    visible = next;
    if (visible) fit();
    else interrupt();
    active(visible);
  }

  if (mini) {
    const host = mini;
    const touch = (type: PointerType) => (event: TouchEvent) => {
      if (type === 'cancel' && !event?.changedTouches?.length) return interrupt();
      for (const t of event.changedTouches) relay(type, t.identifier, t.clientX, t.clientY);
    };
    for (const [event, type] of [
      ['TouchStart', 'down'],
      ['TouchMove', 'move'],
      ['TouchEnd', 'up'],
      ['TouchCancel', 'cancel'],
    ] as const) {
      const handler = touch(type);
      host[`on${event}`](handler);
      remove.push(() => host[`off${event}`]?.(handler));
    }
    const hide = () => show(false);
    const restore = () => show(true);
    mini.onHide(hide);
    mini.onShow(restore);
    mini.onWindowResize(fit);
    remove.push(
      () => host.offHide?.(hide),
      () => host.offShow?.(restore),
      () => host.offWindowResize?.(fit),
    );
  } else {
    function listen<K extends keyof WindowEventMap>(
      target: EventTarget,
      name: K,
      handler: (e: WindowEventMap[K]) => void,
    ) {
      target.addEventListener(name, handler as EventListener);
      remove.push(() => target.removeEventListener(name, handler as EventListener));
    }
    listen(canvas, 'pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      try {
        canvas.setPointerCapture?.(e.pointerId);
      } catch {
        /* window still tracks the pointer */
      }
      relay('down', e.pointerId, e.clientX, e.clientY);
    });
    listen(window, 'pointermove', (e) => relay('move', e.pointerId, e.clientX, e.clientY));
    listen(window, 'pointerup', (e) => relay('up', e.pointerId, e.clientX, e.clientY));
    listen(window, 'pointercancel', (e) => relay('cancel', e.pointerId, e.clientX, e.clientY));
    listen(canvas, 'lostpointercapture', (e) => relay('cancel', e.pointerId, e.clientX, e.clientY));
    listen(window, 'keydown', (e) => {
      if (!visible || e.metaKey || e.altKey || e.ctrlKey) return;
      if (e.key.startsWith('Arrow') || e.key === ' ') e.preventDefault();
      if (pressed.has(e.key)) return;
      pressed.add(e.key);
      key('down', e.key);
    });
    listen(window, 'keyup', (e) => {
      if (pressed.delete(e.key)) key('up', e.key);
    });
    listen(window, 'resize', fit);
    listen(window, 'blur', interrupt);
    listen(window, 'pagehide', () => show(false));
    listen(window, 'pageshow', () => show(!document.hidden));
    const focus = () => show(!document.hidden);
    document.addEventListener('visibilitychange', focus);
    remove.push(() => document.removeEventListener('visibilitychange', focus));
  }
  fit();
  return {
    name: mini ? ('wx' as const) : ('web' as const),
    canvas,
    makeCanvas,
    now,
    reducedMotion: !mini && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    readStore(k: string): string | null {
      try {
        const data = mini ? mini.getStorageSync(k) : localStorage.getItem(k);
        return data == null || data === '' ? null : String(data);
      } catch {
        return null;
      }
    },
    writeStore(k: string, value: string) {
      if (mini) mini.setStorageSync(k, value);
      else localStorage.setItem(k, value);
    },
    onPointer(cb: PointerCallback) {
      pointer = cb;
    },
    onKey(cb: KeyCallback) {
      key = cb;
    },
    onResize(cb: ResizeCallback) {
      resize = cb;
      fit();
    },
    onActive(cb: (active: boolean) => void) {
      active = cb;
      if (!visible) cb(false);
    },
    raf(callback: (at: number) => void) {
      pending = requestAnimationFrame(() => callback(now()));
      return pending;
    },
    dispose() {
      if (pending) cancelAnimationFrame(pending);
      interrupt();
      for (const unsubscribe of remove.splice(0)) unsubscribe();
    },
  };
}

export type Platform = ReturnType<typeof createPlatform>;
