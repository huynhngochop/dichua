import * as THREE from 'three';
import { makeSurface } from './surface';

/**
 * Kho vật liệu + texture dùng chung cho một scene.
 * - Cùng tham số ⇒ cùng 1 instance vật liệu ⇒ gộp mesh được nhiều hơn (ít draw call).
 * - Texture vẽ bằng canvas (không tải file nào) ⇒ bundle nhẹ, không request ảnh.
 * - dispose() giải phóng toàn bộ GPU resource khi rời trang.
 */
export interface MatOpts {
  rough?: number;
  metal?: number;
  map?: 'tile' | 'floor' | 'plaster' | 'grass' | 'wood' | 'stone';
  repeat?: number;
  emissive?: number;
  emissiveIntensity?: number;
  side?: THREE.Side;
  transparent?: boolean;
  opacity?: number;
  flat?: boolean;
  /** Dùng màu đỉnh (vertex color) — ví dụ bóng khuất nướng sẵn của tượng. */
  vcolor?: boolean;
  /**
   * Phản chiếu môi trường giả bằng phép tính trong shader (không texture, không PMREM):
   * dùng cho kim loại khi máy không có bản đồ môi trường ⇒ vàng vẫn có ánh trần/đèn/nền như thật.
   */
  fakeEnv?: number;
}

/**
 * Môi trường giả cho kim loại: theo hướng phản xạ trong hệ toạ độ camera, tính dải sáng
 * (trần ấm, dải cửa sáng ngang tầm mắt, sàn tối) + một vệt đèn mềm phía trên-trước.
 * Chỉ vài phép tính / điểm ảnh, chạy được trên GPU điện thoại yếu.
 */
const FAKE_ENV_GLSL = `
  {
    vec3 fe_v = normalize(vViewPosition);
    vec3 fe_r = reflect(-fe_v, normal);
    float fe_y = fe_r.y;
    vec3 fe_c = mix(vec3(0.10, 0.07, 0.05), vec3(0.55, 0.42, 0.30), smoothstep(-0.55, 0.05, fe_y));
    fe_c = mix(fe_c, vec3(0.85, 0.72, 0.56), smoothstep(-0.05, 0.12, fe_y) * (1.0 - smoothstep(0.12, 0.45, fe_y)));
    fe_c = mix(fe_c, vec3(0.42, 0.30, 0.20), smoothstep(0.45, 0.95, fe_y));
    float fe_k = pow(max(dot(fe_r, normalize(vec3(-0.35, 0.65, 0.68))), 0.0), mix(6.0, 40.0, 1.0 - roughnessFactor));
    fe_c += vec3(0.9, 0.76, 0.56) * fe_k;
    float fe_f = pow(1.0 - max(dot(normal, fe_v), 0.0), 4.0);
    vec3 fe_spec = mix(vec3(0.04), diffuseColor.rgb, metalnessFactor);
    fe_spec = fe_spec + (vec3(1.0) - fe_spec) * fe_f * 0.6;
    outgoingLight += fe_c * fe_spec * (1.0 - 0.55 * roughnessFactor) * FE_K;
  }
`;

export type LeafShape = 'broad' | 'needle' | 'bamboo' | 'palm' | 'heart' | 'small';

/**
 * Texture vẽ thủ tục dùng chung giữa các lần vào chùa: chỉ vẽ một lần mỗi phiên (vẽ bằng Skia / canvas tốn công),
 * Kit.dispose() chỉ giải phóng bản trên GPU; lần sau dùng lại three tự tải lên từ dữ liệu điểm ảnh còn giữ.
 */
const TEX_CACHE = new Map<string, THREE.Texture>();

type Listenable = { addEventListener?: (t: string, f: () => void) => void; removeEventListener?: (t: string, f: () => void) => void };

export class Kit {
  /**
   * Không có bản đồ phản chiếu môi trường (GPU điện thoại không render được texture số thực):
   * kim loại 100% sẽ đen sì ⇒ vàng/đồng chuyển sang ít kim loại + tự phát sáng nhẹ để vẫn óng ánh.
   */
  readonly noEnv: boolean;
  /**
   * Máy yếu: bề mặt thường (tường, mái, sân, cây, người) dùng Lambert — tính sáng mỗi điểm ảnh rẻ hơn PBR nhiều lần.
   * Vàng / đồng / kim loại (tượng) vẫn PBR để giữ ánh óng. Lambert có đủ thuộc tính mà code dùng
   * (color, map, emissive, opacity, vertexColors, flatShading, alphaTest) nên trả về chung kiểu.
   */
  readonly cheap: boolean;
  constructor(o: { noEnv?: boolean; cheap?: boolean } = {}) {
    this.noEnv = !!o.noEnv;
    this.cheap = !!o.cheap;
  }
  private mats = new Map<string, THREE.Material>();
  private texs = new Map<string, THREE.Texture>();
  /** Tài nguyên cần giải phóng + hàm nghe 'dispose' của nó (gỡ ra khi Kit bị huỷ để không giữ Kit cũ trong bộ nhớ). */
  private extra = new Map<{ dispose(): void }, (() => void) | null>();

  std(color: number, o: MatOpts = {}): THREE.MeshStandardMaterial {
    const key = JSON.stringify([color, o]);
    let m = this.mats.get(key) as THREE.MeshStandardMaterial | undefined;
    if (!m) {
      const lambert = this.cheap && (o.metal ?? 0) < 0.2;
      m = lambert
        ? (new THREE.MeshLambertMaterial({
            color,
            side: o.side ?? THREE.FrontSide,
            transparent: o.transparent ?? false,
            opacity: o.opacity ?? 1,
            flatShading: o.flat ?? false,
            vertexColors: o.vcolor ?? false,
          }) as unknown as THREE.MeshStandardMaterial)
        : new THREE.MeshStandardMaterial({
        color,
        roughness: o.rough ?? 0.85,
        metalness: o.metal ?? 0,
        side: o.side ?? THREE.FrontSide,
        transparent: o.transparent ?? false,
        opacity: o.opacity ?? 1,
        flatShading: o.flat ?? false,
        vertexColors: o.vcolor ?? false,
      });
      if (o.fakeEnv && !lambert) {
        const k = o.fakeEnv.toFixed(3);
        m.onBeforeCompile = (sh) => {
          sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', FAKE_ENV_GLSL.replace('FE_K', k) + '#include <opaque_fragment>');
        };
        m.customProgramCacheKey = () => 'fakeEnv' + k;
      }
      if (o.emissive !== undefined) {
        m.emissive.setHex(o.emissive);
        m.emissiveIntensity = o.emissiveIntensity ?? 1;
      }
      if (o.map) {
        const t = this.texture(o.map).clone();
        t.repeat.set(o.repeat ?? 1, o.repeat ?? 1);
        t.needsUpdate = true;
        this.extra.set(t, null);
        m.map = t;
      }
      this.mats.set(key, m);
    }
    return m;
  }

  gold(shade = 0xd9a945, rough = 0.3, vcolor = false): THREE.MeshStandardMaterial {
    if (this.noEnv) return this.std(shade, { metal: 0.8, rough: Math.max(0.36, rough), emissive: shade, emissiveIntensity: 0.03, vcolor, fakeEnv: 1 });
    return this.std(shade, { metal: 1, rough, vcolor });
  }

  bronze(vcolor = false): THREE.MeshStandardMaterial {
    if (this.noEnv) return this.std(0x8a6038, { metal: 0.7, rough: 0.5, emissive: 0x3a2410, emissiveIntensity: 0.12, vcolor, fakeEnv: 0.8 });
    return this.std(0x7a5230, { metal: 0.85, rough: 0.45, vcolor });
  }

  glow(color: number, intensity = 2): THREE.MeshStandardMaterial {
    return this.std(color, { emissive: color, emissiveIntensity: intensity, rough: 1 });
  }

  /** Texture chữ (hoành phi, biển tên chùa). */
  textPlaque(text: string, fg = '#f4d27a', bg = '#7a1414', w = 1024, h = 192): THREE.MeshStandardMaterial {
    const key = 'plaque:' + text + fg + bg;
    let m = this.mats.get(key) as THREE.MeshStandardMaterial | undefined;
    if (m) return m;
    const surf = makeSurface(w, h);
    const g = surf.ctx;
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = fg;
    g.lineWidth = 10;
    g.strokeRect(14, 14, w - 28, h - 28);
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = Math.floor(h * 0.48);
    g.font = `700 ${size}px "Noto Serif", "Times New Roman", serif`;
    while (g.measureText(text).width > w - 80 && size > 16) {
      size -= 4;
      g.font = `700 ${size}px "Noto Serif", "Times New Roman", serif`;
    }
    g.fillText(text, w / 2, h / 2 + 4);
    const t = surf.toTexture();
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    this.extra.set(t, null);
    m = this.cheap ? (new THREE.MeshLambertMaterial({ map: t }) as unknown as THREE.MeshStandardMaterial) : new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, metalness: 0.2 });
    this.mats.set(key, m);
    return m;
  }

  /** Texture phướn dọc: mỗi chữ một dòng, viền kim, hoa sen trên đầu, tua đuôi én dưới (nền trong suốt ngoài đuôi). */
  textBanner(words: string[], fg = '#f4d27a', bg = '#8e1a14'): THREE.Material {
    const key = 'banner:' + words.join('|') + fg + bg;
    let m = this.mats.get(key);
    if (m) return m;
    const w = 192;
    const h = 1024;
    const surf = makeSurface(w, h);
    const g = surf.ctx;
    const tail = 110;
    g.fillStyle = bg;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(w, 0);
    g.lineTo(w, h);
    g.lineTo(w / 2, h - tail);
    g.lineTo(0, h);
    g.closePath();
    g.fill();
    g.strokeStyle = fg;
    g.lineWidth = 8;
    g.strokeRect(16, 16, w - 32, h - tail - 40);
    // hoa sen nhỏ trên đầu phướn
    g.fillStyle = fg;
    for (let i = -2; i <= 2; i++) {
      // cánh sen: hai đường cong từ gốc lên ngọn, nghiêng dần ra hai bên
      const bx = w / 2 + i * 6;
      const tx = w / 2 + i * 26;
      const ty = 44 + Math.abs(i) * 14;
      g.beginPath();
      g.moveTo(bx, 112);
      g.quadraticCurveTo(tx - 22, (112 + ty) / 2, tx, ty);
      g.quadraticCurveTo(tx + 22, (112 + ty) / 2, bx, 112);
      g.closePath();
      g.fill();
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const top = 140;
    const span = h - tail - 60 - top;
    const step = span / words.length;
    let size = Math.min(Math.floor(step * 0.62), 64);
    g.font = `700 ${size}px "Noto Serif", "Times New Roman", serif`;
    for (const wd of words) while (g.measureText(wd).width > w - 48 && size > 14) {
      size -= 2;
      g.font = `700 ${size}px "Noto Serif", "Times New Roman", serif`;
    }
    words.forEach((wd, i) => g.fillText(wd, w / 2, top + step * (i + 0.5)));
    const t = surf.toTexture();
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    this.extra.set(t, null);
    m = this.cheap
      ? new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.75, metalness: 0.05 });
    this.mats.set(key, m);
    return m;
  }

  /**
   * Vật liệu tán lá: thẻ có hình nhiều chiếc lá (nền trong suốt, cắt bằng alphaTest), 2 mặt.
   * `shape`: lá rộng (bồ đề, sứ), lá kim (thông, tùng), lá tre, tàu dừa/cau.
   */
  /** Lá cây: texture nhiều chiếc lá (nền trong suốt); màu đỉnh (vertex color) làm tối lòng tán, sáng ngọn. */
  foliage(color: number, shape: LeafShape): THREE.MeshStandardMaterial {
    const key = 'foliage:' + shape + color;
    let m = this.mats.get(key) as THREE.MeshStandardMaterial | undefined;
    if (m) return m;
    m = this.cheap
      ? (new THREE.MeshLambertMaterial({ color, map: this.texture('leaf-' + shape), alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true }) as unknown as THREE.MeshStandardMaterial)
      : new THREE.MeshStandardMaterial({ color, map: this.texture('leaf-' + shape), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.8, vertexColors: true });
    this.mats.set(key, m);
    return m;
  }

  /** Texture tròn mềm cho khói hương, ánh nến. */
  softDot(): THREE.Texture {
    return this.texture('dot');
  }

  track<T extends { dispose(): void }>(r: T): T {
    if (this.extra.has(r)) return r;
    // hình học đã gộp (optimizeStatic) bị dispose sớm ⇒ bỏ khỏi danh sách để mảng đỉnh gốc được thu hồi ngay
    const ev = r as unknown as Listenable;
    if (ev.addEventListener) {
      const f = () => {
        ev.removeEventListener?.('dispose', f);
        this.extra.delete(r);
      };
      ev.addEventListener('dispose', f);
      this.extra.set(r, f);
    } else this.extra.set(r, null);
    return r;
  }

  dispose(): void {
    this.mats.forEach((m) => m.dispose());
    this.texs.forEach((t) => t.dispose());
    const list = [...this.extra];
    this.extra.clear();
    for (const [r, f] of list) {
      if (f) (r as unknown as Listenable).removeEventListener?.('dispose', f);
      r.dispose();
    }
    this.mats.clear();
    this.texs.clear();
  }

  private texture(kind: string): THREE.Texture {
    let t = this.texs.get(kind) ?? TEX_CACHE.get(kind);
    if (t) {
      this.texs.set(kind, t);
      return t;
    }
    const S = kind === 'dot' ? 64 : kind.startsWith('leaf-') ? 256 : 256;
    const surf = makeSurface(S, S);
    paint(kind, surf.ctx, S);
    t = surf.toTexture();
    t.colorSpace = kind === 'dot' ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    if (kind.startsWith('leaf-')) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    else t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    this.texs.set(kind, t);
    TEX_CACHE.set(kind, t);
    return t;
  }
}

/** Vẽ texture xám-trắng; màu thật lấy từ material.color (nhân vào). */
function paint(kind: string, g: CanvasRenderingContext2D, S: number): void {
  const noise = (amt: number, n = 2600) => {
    for (let i = 0; i < n; i++) {
      const v = 255 - Math.random() * amt;
      g.fillStyle = `rgba(${v},${v},${v},0.35)`;
      g.fillRect(Math.random() * S, Math.random() * S, 2, 2);
    }
  };
  if (kind.startsWith('leaf-')) return paintLeaves(kind.slice(5), g, S);
  switch (kind) {
    case 'dot': {
      const r = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
      r.addColorStop(0, 'rgba(255,255,255,1)');
      r.addColorStop(0.4, 'rgba(255,255,255,0.45)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, S, S);
      return;
    }
    case 'tile': {
      // ngói âm dương: các rãnh dọc + hàng ngang
      g.fillStyle = '#fff';
      g.fillRect(0, 0, S, S);
      const cols = 8;
      for (let i = 0; i < cols; i++) {
        const x = (i / cols) * S;
        const grd = g.createLinearGradient(x, 0, x + S / cols, 0);
        grd.addColorStop(0, '#8a8a8a');
        grd.addColorStop(0.5, '#ffffff');
        grd.addColorStop(1, '#8a8a8a');
        g.fillStyle = grd;
        g.fillRect(x, 0, S / cols, S);
      }
      g.fillStyle = 'rgba(0,0,0,0.25)';
      for (let j = 0; j < 8; j++) g.fillRect(0, (j / 8) * S, S, 3);
      return;
    }
    case 'floor': {
      g.fillStyle = '#f0f0f0';
      g.fillRect(0, 0, S, S);
      g.fillStyle = '#cfcfcf';
      g.fillRect(0, 0, S / 2, S / 2);
      g.fillRect(S / 2, S / 2, S / 2, S / 2);
      g.strokeStyle = '#9a9a9a';
      g.lineWidth = 3;
      g.strokeRect(0, 0, S, S);
      g.strokeRect(0, 0, S / 2, S / 2);
      g.strokeRect(S / 2, S / 2, S / 2, S / 2);
      noise(40, 800);
      return;
    }
    case 'stone': {
      g.fillStyle = '#e8e8e8';
      g.fillRect(0, 0, S, S);
      g.strokeStyle = '#a8a8a8';
      g.lineWidth = 3;
      const rows = 4;
      for (let r = 0; r < rows; r++) {
        const y = (r / rows) * S;
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(S, y);
        g.stroke();
        const off = r % 2 ? S / 4 : 0;
        for (let x = off; x < S; x += S / 2) {
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x, y + S / rows);
          g.stroke();
        }
      }
      noise(60);
      return;
    }
    case 'grass': {
      g.fillStyle = '#d8d8d8';
      g.fillRect(0, 0, S, S);
      for (let i = 0; i < 4000; i++) {
        const v = 170 + Math.random() * 85;
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(Math.random() * S, Math.random() * S, 1.5, 3);
      }
      return;
    }
    case 'wood': {
      g.fillStyle = '#d0d0d0';
      g.fillRect(0, 0, S, S);
      for (let i = 0; i < 40; i++) {
        const v = 150 + Math.random() * 100;
        g.strokeStyle = `rgba(${v},${v},${v},0.6)`;
        g.lineWidth = 1 + Math.random() * 2;
        g.beginPath();
        const y = Math.random() * S;
        g.moveTo(0, y);
        g.bezierCurveTo(S / 3, y + 6, (2 * S) / 3, y - 6, S, y);
        g.stroke();
      }
      return;
    }
    case 'plaster':
    default: {
      g.fillStyle = '#f2f2f2';
      g.fillRect(0, 0, S, S);
      noise(35);
    }
  }
}

/**
 * Vẽ thẻ lá: nhiều chiếc lá xám-trắng (màu thật lấy từ vật liệu) trên nền trong suốt.
 * Chỉ dùng moveTo / bezierCurveTo / lineTo / fill / stroke (bộ vẽ Skia của app cũng hỗ trợ).
 */
function paintLeaves(shape: string, g: CanvasRenderingContext2D, S: number): void {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const leaf = (cx: number, cy: number, len: number, wid: number, a: number, shade: number) => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    const P = (u: number, v: number): [number, number] => [cx + u * c - v * s, cy + u * s + v * c];
    const v = Math.round(150 + shade * 105);
    g.fillStyle = `rgba(${v},${v},${v},1)`;
    g.beginPath();
    g.moveTo(...P(0, 0));
    g.bezierCurveTo(...P(len * 0.3, -wid), ...P(len * 0.75, -wid * 0.8), ...P(len, 0));
    g.bezierCurveTo(...P(len * 0.75, wid * 0.8), ...P(len * 0.3, wid), ...P(0, 0));
    g.fill();
    // gân lá
    const d = Math.round(v * 0.75);
    g.strokeStyle = `rgba(${d},${d},${d},1)`;
    g.lineWidth = Math.max(1, wid * 0.12);
    g.beginPath();
    g.moveTo(...P(0, 0));
    g.lineTo(...P(len * 0.92, 0));
    g.stroke();
  };
  if (shape === 'needle') {
    for (let i = 0; i < 340; i++) {
      const cx = S * (0.2 + rnd() * 0.6);
      const cy = S * (0.2 + rnd() * 0.6);
      const a = rnd() * Math.PI * 2;
      const l = S * (0.12 + rnd() * 0.1);
      const v = Math.round(150 + rnd() * 100);
      g.strokeStyle = `rgba(${v},${v},${v},1)`;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l);
      g.stroke();
    }
    return;
  }
  if (shape === 'palm') {
    // 1 tàu lá: sống giữa dọc thẻ, lá chét xếp hai bên
    g.strokeStyle = 'rgba(200,200,200,1)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(S / 2, S);
    g.lineTo(S / 2, 0);
    g.stroke();
    for (let i = 0; i < 22; i++) {
      const y = S * (0.04 + (i / 22) * 0.92);
      const l = S * 0.46 * Math.sin(Math.PI * (0.15 + (i / 22) * 0.85));
      for (const side of [-1, 1]) leaf(S / 2, y, l, S * 0.018, side < 0 ? Math.PI + 0.5 : -0.5, rnd());
    }
    return;
  }
  // Cụm lá tròn đầy (dày ở giữa, thưa dần ra mép) ⇒ mỗi thẻ là một chùm lá, nhìn xa liền thành tán
  const heart = (cx: number, cy: number, len: number, a: number, shade: number) => {
    // lá bồ đề: hình tim, đuôi lá dài nhọn
    const c = Math.cos(a);
    const s = Math.sin(a);
    const P = (u: number, v: number): [number, number] => [cx + u * c - v * s, cy + u * s + v * c];
    const v = Math.round(140 + shade * 115);
    g.fillStyle = `rgba(${v},${v},${v},1)`;
    g.beginPath();
    g.moveTo(...P(0, 0));
    g.bezierCurveTo(...P(-len * 0.1, -len * 0.42), ...P(len * 0.45, -len * 0.5), ...P(len * 0.72, -len * 0.08));
    g.lineTo(...P(len * 1.15, 0));
    g.lineTo(...P(len * 0.72, len * 0.08));
    g.bezierCurveTo(...P(len * 0.45, len * 0.5), ...P(-len * 0.1, len * 0.42), ...P(0, 0));
    g.fill();
    const d = Math.round(v * 0.78);
    g.strokeStyle = `rgba(${d},${d},${d},1)`;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(...P(0.02 * len, 0));
    g.lineTo(...P(len * 1.05, 0));
    g.stroke();
  };
  const n = shape === 'bamboo' ? 40 : shape === 'small' ? 150 : shape === 'heart' ? 70 : 95;
  for (let i = 0; i < n; i++) {
    const rr = Math.sqrt(rnd()) * 0.42;
    const aa = rnd() * Math.PI * 2;
    const cx = S * (0.5 + Math.cos(aa) * rr);
    const cy = S * (0.5 + Math.sin(aa) * rr);
    const shade = Math.min(1, rnd() * 0.7 + (1 - rr / 0.42) * 0.3);
    const ang = Math.atan2(cy - S / 2, cx - S / 2) + (rnd() - 0.5) * 1.6;
    if (shape === 'heart') heart(cx, cy, S * (0.1 + rnd() * 0.04), ang, shade);
    else if (shape === 'small') leaf(cx, cy, S * (0.05 + rnd() * 0.025), S * 0.022, ang, shade);
    else if (shape === 'bamboo') leaf(cx, cy, S * (0.2 + rnd() * 0.1), S * 0.024, ang, shade);
    else leaf(cx, cy, S * (0.085 + rnd() * 0.04), S * 0.034, ang, shade);
  }
}
