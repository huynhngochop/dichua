import * as THREE from 'three';
import { Platform } from 'react-native';
// Chỉ nạp phần lõi Skia (vẽ CPU): gói gốc còn kéo theo phần animation đòi react-native-reanimated (app không dùng)
// ⇒ thiếu reanimated là app chết ngay khi mở. Kiểu dữ liệu lấy từ gói gốc bằng import type (bị xoá lúc build).
// Cài API native của Skia (global.SkiaApi) — gói gốc làm bước này trong file index, phải gọi riêng khi import phần lõi.
import '@shopify/react-native-skia/lib/module/skia/NativeSetup';
import { AlphaType, ColorType, PaintStyle, Skia, TileMode, matchFont } from '@shopify/react-native-skia/lib/module/skia';
import type { SkCanvas, SkFont, SkPaint, SkPath, SkShader } from '@shopify/react-native-skia';
import type { Surface2D, SurfaceFactory } from '../../../src/three/surface';

/**
 * Bề mặt vẽ 2D cho React Native dựa trên Skia (CPU raster), đóng vai CanvasRenderingContext2D
 * ở mức đủ cho kit.ts: fillRect / strokeRect / path / gradient / fillText.
 * Vẽ xong → đọc pixel → THREE.DataTexture (lật dòng vì WebGL đặt gốc ở dưới).
 * Nếu Skia lỗi, trả texture trắng 1×1 để cảnh vẫn chạy (màu thật nằm ở material.color).
 */
type Grad = { kind: 'grad'; make: () => SkShader; addColorStop(o: number, c: string): void };

function makeGrad(build: (colors: number[][], pos: number[]) => SkShader): Grad {
  const stops: { o: number; c: string }[] = [];
  return {
    kind: 'grad',
    addColorStop(o, c) {
      stops.push({ o, c });
    },
    make() {
      stops.sort((a, b) => a.o - b.o);
      return build(stops.map((s) => Array.from(Skia.Color(s.c))), stops.map((s) => s.o));
    },
  };
}

class SkiaCtx {
  fillStyle: string | Grad = '#000';
  strokeStyle: string | Grad = '#000';
  lineWidth = 1;
  font = '16px serif';
  textAlign: 'left' | 'center' | 'right' | 'start' | 'end' = 'left';
  textBaseline: 'alphabetic' | 'middle' | 'top' | 'bottom' = 'alphabetic';
  private path: SkPath = Skia.Path.Make();
  private fonts = new Map<string, SkFont>();

  constructor(private c: SkCanvas) {}

  private paint(style: string | Grad, stroke: boolean): SkPaint {
    const p = Skia.Paint();
    p.setAntiAlias(true);
    if (typeof style === 'string') p.setColor(Skia.Color(style));
    else p.setShader(style.make());
    if (stroke) {
      p.setStyle(PaintStyle.Stroke);
      p.setStrokeWidth(this.lineWidth);
    }
    return p;
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    this.c.drawRect(Skia.XYWHRect(x, y, w, h), this.paint(this.fillStyle, false));
  }
  strokeRect(x: number, y: number, w: number, h: number): void {
    this.c.drawRect(Skia.XYWHRect(x, y, w, h), this.paint(this.strokeStyle, true));
  }
  beginPath(): void {
    this.path = Skia.Path.Make();
  }
  moveTo(x: number, y: number): void {
    this.path.moveTo(x, y);
  }
  lineTo(x: number, y: number): void {
    this.path.lineTo(x, y);
  }
  bezierCurveTo(a: number, b: number, c: number, d: number, x: number, y: number): void {
    this.path.cubicTo(a, b, c, d, x, y);
  }
  quadraticCurveTo(a: number, b: number, x: number, y: number): void {
    this.path.quadTo(a, b, x, y);
  }
  arc(x: number, y: number, r: number, a0: number, a1: number): void {
    this.path.addArc(Skia.XYWHRect(x - r, y - r, r * 2, r * 2), (a0 * 180) / Math.PI, ((a1 - a0) * 180) / Math.PI);
  }
  closePath(): void {
    this.path.close();
  }
  stroke(): void {
    this.c.drawPath(this.path, this.paint(this.strokeStyle, true));
  }
  fill(): void {
    this.c.drawPath(this.path, this.paint(this.fillStyle, false));
  }
  createLinearGradient(x0: number, y0: number, x1: number, y1: number): Grad {
    return makeGrad((cols, pos) => Skia.Shader.MakeLinearGradient({ x: x0, y: y0 }, { x: x1, y: y1 }, cols.map((c) => Float32Array.from(c)), pos, TileMode.Clamp));
  }
  createRadialGradient(_x0: number, _y0: number, _r0: number, x1: number, y1: number, r1: number): Grad {
    return makeGrad((cols, pos) => Skia.Shader.MakeRadialGradient({ x: x1, y: y1 }, r1, cols.map((c) => Float32Array.from(c)), pos, TileMode.Clamp));
  }
  private skFont(): SkFont {
    let f = this.fonts.get(this.font);
    if (!f) {
      const m = /(\d+)px/.exec(this.font);
      const size = m ? Number(m[1]) : 16;
      const bold = /\b(700|bold)\b/.test(this.font);
      f = matchFont({ fontFamily: Platform.select({ ios: 'Times New Roman', default: 'serif' }), fontSize: size, fontWeight: bold ? 'bold' : 'normal' });
      this.fonts.set(this.font, f);
    }
    return f;
  }
  measureText(text: string): { width: number } {
    return { width: this.skFont().measureText(text).width };
  }
  fillText(text: string, x: number, y: number): void {
    const f = this.skFont();
    const w = f.measureText(text).width;
    const met = f.getMetrics();
    let dx = x;
    if (this.textAlign === 'center') dx -= w / 2;
    else if (this.textAlign === 'right' || this.textAlign === 'end') dx -= w;
    let dy = y;
    if (this.textBaseline === 'middle') dy -= (met.ascent + met.descent) / 2;
    else if (this.textBaseline === 'top') dy -= met.ascent;
    else if (this.textBaseline === 'bottom') dy -= met.descent;
    this.c.drawText(text, dx, dy, this.paint(this.fillStyle, false), f);
  }
}

function blankTexture(): THREE.Texture {
  const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  t.needsUpdate = true;
  return t;
}

let warned = false;
export const skiaSurfaceFactory: SurfaceFactory = (w, h): Surface2D => {
  const surface = Skia.Surface.Make(w, h);
  if (!surface) return { ctx: new Proxy({}, { get: () => () => undefined }) as unknown as CanvasRenderingContext2D, toTexture: blankTexture };
  const ctx = new SkiaCtx(surface.getCanvas());
  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    toTexture() {
      try {
        surface.flush();
        const img = surface.makeImageSnapshot();
        const px = img.readPixels(0, 0, { width: w, height: h, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Unpremul });
        if (!px || !(px instanceof Uint8Array)) return blankTexture();
        const flipped = new Uint8Array(px.length);
        const row = w * 4;
        for (let y = 0; y < h; y++) flipped.set(px.subarray((h - 1 - y) * row, (h - y) * row), y * row);
        const t = new THREE.DataTexture(flipped, w, h, THREE.RGBAFormat);
        t.generateMipmaps = true;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.magFilter = THREE.LinearFilter;
        t.needsUpdate = true;
        return t;
      } catch (e) {
        if (!warned) {
          warned = true;
          console.warn('[dichua] Skia không vẽ được texture, dùng texture trắng:', e instanceof Error ? e.message : e);
        }
        return blankTexture();
      }
    },
  };
};
