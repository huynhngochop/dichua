import * as THREE from 'three';

/**
 * Bề mặt vẽ 2D dùng để sinh texture (ngói, gỗ, hoành phi...).
 * - Web: <canvas> của trình duyệt (mặc định).
 * - App di động (React Native, không có DOM): gọi setSurfaceFactory() lúc khởi động
 *   với bản vẽ riêng (Skia) trả về DataTexture.
 * Code dựng cảnh chỉ gọi makeSurface(), không đụng tới `document`.
 */
export interface Surface2D {
  ctx: CanvasRenderingContext2D;
  toTexture(): THREE.Texture;
}

export type SurfaceFactory = (w: number, h: number) => Surface2D;

const webFactory: SurfaceFactory = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return { ctx, toTexture: () => new THREE.CanvasTexture(c) };
};

let factory: SurfaceFactory = webFactory;

export function setSurfaceFactory(f: SurfaceFactory): void {
  factory = f;
}

export function makeSurface(w: number, h: number): Surface2D {
  return factory(w, h);
}
