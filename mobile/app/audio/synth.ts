/**
 * Tổng hợp âm thanh thành WAV (PCM 16-bit mono) — không đóng gói file âm thanh vào app.
 * Mọi hàm thuần (không đụng thiết bị), có thể test.
 */
export const RATE = 22050;

export function wav(samples: Float32Array, rate = RATE): Uint8Array {
  const n = samples.length;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  str(0, 'RIFF');
  v.setUint32(4, 36 + n * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, n * 2, true);
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(samples[i]));
  const k = peak > 0.98 ? 0.98 / peak : 1;
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(samples[i] * k * 32767), true);
  return new Uint8Array(buf);
}

const TAU = Math.PI * 2;

/** Đại hồng chung / chuông gia trì: các phân âm không điều hoà, tắt dần khác nhau, hơi "đập" (beating). */
export function bell(base = 98, seconds = 6): Float32Array {
  const n = Math.round(RATE * seconds);
  const out = new Float32Array(n);
  const partials: [ratio: number, amp: number, decay: number][] = [
    [0.5, 0.55, 1.1],
    [1, 1, 0.8],
    [1.19, 0.6, 0.9],
    [1.56, 0.45, 1.3],
    [2, 0.35, 1.6],
    [2.51, 0.25, 2.2],
    [3.01, 0.18, 2.8],
    [4.1, 0.1, 3.8],
  ];
  for (const [r, a, d] of partials) {
    const f = base * r;
    const beat = f * 1.003;
    for (let i = 0; i < n; i++) {
      const t = i / RATE;
      const env = Math.exp((-t * d) / (seconds / 6)) * Math.min(1, t * 400);
      out[i] += a * env * (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * beat * t));
    }
  }
  return out;
}

/** Mõ gỗ: tiếng gõ ngắn, cộng hưởng ~ 800 Hz, tắt nhanh. */
export function woodfish(pitch = 820): Float32Array {
  const n = Math.round(RATE * 0.28);
  const out = new Float32Array(n);
  let seed = 7;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    seed = (seed * 16807) % 2147483647;
    const noise = (seed / 2147483647) * 2 - 1;
    out[i] = Math.exp(-t * 38) * (Math.sin(TAU * pitch * t) + 0.45 * Math.sin(TAU * pitch * 1.52 * t)) + noise * Math.exp(-t * 400) * 0.5;
  }
  return out;
}

/** Trống pháp: âm trầm, cao độ trượt xuống. */
export function drum(): Float32Array {
  const n = Math.round(RATE * 0.7);
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const f = 48 + 62 * Math.exp(-t * 9);
    ph += (TAU * f) / RATE;
    out[i] = Math.sin(ph) * Math.exp(-t * 6) * Math.min(1, t * 300);
  }
  return out;
}

/** Chuông nhỏ (khánh) báo hết giờ thiền / hít thở. */
export function chime(f = 1318): Float32Array {
  const n = Math.round(RATE * 2.5);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    out[i] = Math.exp(-t * 2.2) * Math.min(1, t * 600) * (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * f * 2.76 * t) + 0.15 * Math.sin(TAU * f * 5.4 * t));
  }
  return out;
}

/** Chất nhạc thiền theo tông: cao độ nền, độ dày hoà âm, có "giọng trầm" kiểu Himalaya hay không. */
export const DRONES: Record<string, { base: number; partials: [number, number][]; throat: boolean; label: string }> = {
  'bac-tong': { base: 130.81, partials: [[1, 1], [1.5, 0.5], [2, 0.45], [3, 0.2]], throat: false, label: 'Chuông xoay và đàn nền (Bắc tông)' },
  'truc-lam': { base: 116.54, partials: [[1, 1], [2, 0.35], [2.99, 0.15]], throat: false, label: 'Tịch lặng Thiền môn (Trúc Lâm)' },
  'khat-si': { base: 146.83, partials: [[1, 1], [1.5, 0.4], [2, 0.3]], throat: false, label: 'Nhẹ nhàng khất thực (Khất sĩ)' },
  'nam-tong': { base: 110, partials: [[1, 1], [1.25, 0.3], [1.5, 0.45], [2, 0.3]], throat: false, label: 'Rừng thiền Nam tông' },
  'kim-cang': { base: 65.41, partials: [[1, 1], [2, 0.7], [3, 0.45], [4, 0.3], [5, 0.2]], throat: true, label: 'Tụng trầm Himalaya (Kim Cang)' },
};

/**
 * Nền thiền phát lặp (loop) liền mạch: mọi tần số làm tròn để chẵn chu kỳ trong `seconds`,
 * biên độ "thở" chậm theo chu kỳ cũng chẵn ⇒ không có tiếng tách ở chỗ nối.
 */
export function drone(sect: string, seconds = 16): Float32Array {
  const d = DRONES[sect] ?? DRONES['bac-tong'];
  const n = Math.round(RATE * seconds);
  const out = new Float32Array(n);
  const snap = (f: number) => Math.max(1, Math.round(f * seconds)) / seconds;
  for (const [r, a] of d.partials) {
    for (const det of [0, 1 / seconds]) {
      const f = snap(d.base * r) + det; // 2 bản lệch 1 chu kỳ ⇒ "đập" chậm như chuông xoay
      const lfo = (2 + r) / seconds;
      for (let i = 0; i < n; i++) {
        const t = i / RATE;
        out[i] += (a / 2) * Math.sin(TAU * f * t) * (0.75 + 0.25 * Math.sin(TAU * lfo * t));
      }
    }
  }
  if (d.throat) {
    // formant "o" của giọng tụng trầm: nhấn hoạ âm 4–6
    const f0 = snap(d.base);
    for (let h = 4; h <= 7; h++) {
      const amp = 0.18 / (1 + Math.abs(h - 5));
      for (let i = 0; i < n; i++) out[i] += amp * Math.sin((TAU * f0 * h * i) / RATE);
    }
  }
  return out;
}
