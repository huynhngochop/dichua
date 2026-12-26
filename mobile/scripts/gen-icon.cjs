// Sinh icon app bằng code (dự án không lưu file ảnh): hoa sen vàng trên nền đỏ son, có vầng hào quang.
// Gọi tự động từ app.config.js mỗi khi Expo đọc cấu hình (prebuild / export / start) nếu file chưa có.
// Ra: assets/icon.png (1024, nền đầy đủ — iOS / icon cũ), assets/adaptive-fg.png (1024, nền trong — Android).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = path.join(__dirname, '..', 'assets');
const VERSION = '3'; // đổi khi sửa hình để sinh lại
const BG_IN = [0x8e, 0x24, 0x18];
const BG_OUT = [0x3a, 0x0e, 0x09];

// ── PNG tối giản (RGBA 8 bit, zlib của Node)
const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ── Hình: toạ độ chuẩn hoá [0,1], gốc trên trái
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const petal = (ang, len, wid, col) => ({ ang: (ang * Math.PI) / 180, len, wid, col });
const GOLD_HI = [0xfb, 0xe3, 0x9a];
const GOLD = [0xe6, 0xb4, 0x4c];
const GOLD_LO = [0xb0, 0x7a, 0x24];
const LAYERS = [
  [petal(-86, 0.22, 0.07, 0.72), petal(86, 0.22, 0.07, 0.72)],
  [petal(-60, 0.26, 0.085, 0.8), petal(60, 0.26, 0.085, 0.8)],
  [petal(-33, 0.3, 0.09, 0.9), petal(33, 0.3, 0.09, 0.9)],
  [petal(-15, 0.34, 0.095, 1), petal(15, 0.34, 0.095, 1)],
  [petal(0, 0.39, 0.1, 1.06)],
];
const BASE = { x: 0.5, y: 0.7 };

/** Màu (RGBA, a ∈ 0..1) của hoa sen + hào quang tại (x, y); null nếu trống. */
function lotus(x, y) {
  let out = null;
  // hào quang
  const hd = Math.hypot(x - 0.5, y - 0.46);
  if (hd < 0.33) {
    const ring = Math.abs(hd - 0.3) < 0.012;
    out = ring ? [...GOLD, 0.9] : [0xf6, 0xd9, 0x8c, 0.16 * (1 - hd / 0.33) + 0.06];
  }
  for (const layer of LAYERS) {
    for (const p of layer) {
      // toạ độ theo cánh: u dọc cánh từ gốc (0..1), v ngang
      const dx = x - BASE.x;
      const dy = BASE.y - y;
      const ca = Math.cos(p.ang);
      const sa = Math.sin(p.ang);
      const along = dx * sa + dy * ca;
      const across = dx * ca - dy * sa;
      const u = along / p.len;
      if (u <= 0 || u >= 1) continue;
      const half = p.wid * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.85)), 0.75);
      const v = Math.abs(across) / half;
      if (v >= 1) continue;
      const edge = v > 0.86 || u > 0.97;
      let c = mix(GOLD_LO, mix(GOLD, GOLD_HI, Math.max(0, 1 - v * 1.3)), Math.min(1, 0.35 + u * 0.9));
      c = c.map((k) => k * p.col);
      if (edge) c = GOLD_LO.map((k) => k * 0.85);
      out = [...c.map((k) => Math.min(255, k)), 1];
    }
  }
  return out;
}

function render(size, { background, scale }) {
  const buf = Buffer.alloc(size * size * 4);
  const SS = 2;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const nx = (px + (sx + 0.5) / SS) / size;
          const ny = (py + (sy + 0.5) / SS) / size;
          let c = [0, 0, 0, 0];
          if (background) {
            const d = Math.min(1, Math.hypot(nx - 0.5, ny - 0.45) / 0.75);
            c = [...mix(BG_IN, BG_OUT, d * d), 1];
          }
          const l = lotus(0.5 + (nx - 0.5) / scale, 0.5 + (ny - 0.5) / scale);
          if (l) {
            const la = l[3];
            const ca = la + c[3] * (1 - la);
            c = ca ? [0, 1, 2].map((i) => (l[i] * la + c[i] * c[3] * (1 - la)) / ca).concat(ca) : c;
          }
          r += c[0] * c[3];
          g += c[1] * c[3];
          b += c[2] * c[3];
          a += c[3];
        }
      }
      const o = (py * size + px) * 4;
      buf[o] = a ? Math.round(r / a) : 0;
      buf[o + 1] = a ? Math.round(g / a) : 0;
      buf[o + 2] = a ? Math.round(b / a) : 0;
      buf[o + 3] = Math.round((a / (SS * SS)) * 255);
    }
  }
  return png(size, size, buf);
}

function ensureIcons() {
  const stamp = path.join(OUT, '.version');
  const files = ['icon.png', 'adaptive-fg.png'].map((f) => path.join(OUT, f));
  if (files.every((f) => fs.existsSync(f)) && fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === VERSION) return;
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(files[0], render(1024, { background: true, scale: 1 }));
  // adaptive icon: Android cắt theo hình tròn / bo góc, chỉ 66% giữa chắc chắn hiện ⇒ thu nhỏ hình
  fs.writeFileSync(files[1], render(1024, { background: false, scale: 0.7 }));
  fs.writeFileSync(stamp, VERSION);
}

module.exports = { ensureIcons, BG: '#6e1a12' };
if (require.main === module) {
  ensureIcons();
  console.log('Đã sinh icon vào', OUT);
}
