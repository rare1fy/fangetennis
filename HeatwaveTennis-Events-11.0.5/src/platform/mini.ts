// Only the subset of the WeChat game host consumed by the platform and sound stage.
export interface ScreenInfo {
  windowWidth: number;
  windowHeight: number;
  pixelRatio: number;
  statusBarHeight?: number;
  safeArea?: { top: number; bottom: number; left?: number; right?: number };
}

export interface TouchEvent {
  changedTouches: { identifier: number; clientX: number; clientY: number }[];
}

interface HostEvents {
  TouchStart: TouchEvent;
  TouchMove: TouchEvent;
  TouchEnd: TouchEvent;
  TouchCancel: TouchEvent;
  WindowResize: Partial<ScreenInfo>;
  Hide: void;
  Show: void;
}

type Subscriptions = {
  [K in keyof HostEvents as `on${K}`]: (listener: (event: HostEvents[K]) => void) => void;
} & {
  [K in keyof HostEvents as `off${K}`]?: (listener: (event: HostEvents[K]) => void) => void;
};

export interface MiniHost extends Subscriptions {
  createCanvas(): HTMLCanvasElement;
  createImage(): HTMLImageElement;
  getWindowInfo?(): ScreenInfo;
  getSystemInfoSync(): ScreenInfo;
  getMenuButtonBoundingClientRect?(): { bottom: number };
  getStorageSync(key: string): unknown;
  setStorageSync(key: string, value: string): void;
  loadSubpackage(params: { name: string; success(): void; fail(error: { errMsg?: string }): void }): void;
  createWebAudioContext?(): AudioContext;
  base64ToArrayBuffer?(data: string): ArrayBuffer;
  getFileSystemManager?(): {
    readFile(params: {
      filePath: string;
      success(result: { data: ArrayBuffer }): void;
      fail(error: { errMsg?: string }): void;
    }): void;
  };
}

declare const wx: MiniHost | undefined;
export const mini = typeof wx !== 'undefined' && typeof wx?.createCanvas === 'function' ? wx : undefined;
