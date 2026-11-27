import * as THREE from 'three';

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
}

export class Kit {
  private mats = new Map<string, THREE.Material>();
  private texs = new Map<string, THREE.Texture>();
  private extra: { dispose(): void }[] = [];

  std(color: number, o: MatOpts = {}): THREE.MeshStandardMaterial {
    const key = JSON.stringify([color, o]);
    let m = this.mats.get(key) as THREE.MeshStandardMaterial | undefined;
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        color,
        roughness: o.rough ?? 0.85,
        metalness: o.metal ?? 0,
        side: o.side ?? THREE.FrontSide,
        transparent: o.transparent ?? false,
        opacity: o.opacity ?? 1,
        flatShading: o.flat ?? false,
      });
      if (o.emissive !== undefined) {
        m.emissive.setHex(o.emissive);
        m.emissiveIntensity = o.emissiveIntensity ?? 1;
      }
      if (o.map) {
        const t = this.texture(o.map).clone();
        t.repeat.set(o.repeat ?? 1, o.repeat ?? 1);
        t.needsUpdate = true;
        this.extra.push(t);
        m.map = t;
      }
      this.mats.set(key, m);
    }
    return m;
  }

  gold(shade = 0xd9a945, rough = 0.3): THREE.MeshStandardMaterial {
    return this.std(shade, { metal: 1, rough });
  }

  bronze(): THREE.MeshStandardMaterial {
    return this.std(0x7a5230, { metal: 0.85, rough: 0.45 });
  }

  glow(color: number, intensity = 2): THREE.MeshStandardMaterial {
    return this.std(color, { emissive: color, emissiveIntensity: intensity, rough: 1 });
  }

  /** Texture chữ (hoành phi, biển tên chùa). */
  textPlaque(text: string, fg = '#f4d27a', bg = '#7a1414', w = 1024, h = 192): THREE.MeshStandardMaterial {
    const key = 'plaque:' + text + fg + bg;
    let m = this.mats.get(key) as THREE.MeshStandardMaterial | undefined;
    if (m) return m;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;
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
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    this.extra.push(t);
    m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, metalness: 0.2 });
    this.mats.set(key, m);
    return m;
  }

  /** Texture tròn mềm cho khói hương, ánh nến. */
  softDot(): THREE.Texture {
    return this.texture('dot');
  }

  track<T extends { dispose(): void }>(r: T): T {
    this.extra.push(r);
    return r;
  }

  dispose(): void {
    this.mats.forEach((m) => m.dispose());
    this.texs.forEach((t) => t.dispose());
    this.extra.forEach((e) => e.dispose());
    this.mats.clear();
    this.texs.clear();
    this.extra = [];
  }

  private texture(kind: string): THREE.Texture {
    let t = this.texs.get(kind);
    if (t) return t;
    const S = kind === 'dot' ? 64 : 256;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d')!;
    paint(kind, g, S);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = kind === 'dot' ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    this.texs.set(kind, t);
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
