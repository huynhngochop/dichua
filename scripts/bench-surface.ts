// Bề mặt vẽ 2D giả cho đo đạc trên Node (không có canvas).
import * as THREE from 'three';
import { setSurfaceFactory } from '../src/three/surface.ts';

// Bề mặt vẽ 2D giả: mọi lệnh vẽ là no-op, texture là DataTexture trắng đúng kích thước.
setSurfaceFactory((w, h) => {
  const noop = () => {};
  const grad = { addColorStop: noop };
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return () => grad;
      if (k === 'measureText') return (s: string) => ({ width: s.length * 10 });
      if (k === 'getImageData') return (_x: number, _y: number, iw: number, ih: number) => ({ data: new Uint8ClampedArray(iw * ih * 4), width: iw, height: ih });
      if (k === 'canvas') return { width: w, height: h };
      return noop;
    },
    set(t, k, v) {
      t[k] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, toTexture: () => new THREE.DataTexture(new Uint8Array(w * h * 4), w, h) };
});

