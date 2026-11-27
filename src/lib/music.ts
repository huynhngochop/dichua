import { audioCtx, bell } from './audio';
import { createRng, type Rng } from './rng';

/**
 * Nhạc thiền tự sinh (generative) bằng WebAudio — 0 byte file nhạc, không lặp lại y hệt.
 * Mỗi tông một "bản phối" nhạc cụ & thang âm riêng:
 *  - Bắc tông: đàn tranh (Karplus-Strong) thang ngũ cung, drone trầm, chuông chùa xa.
 *  - Thiền Trúc Lâm: sáo trúc, gió núi, chim hót, rất thưa.
 *  - Nam tông: roneat (đàn gõ Khmer) giai điệu lặp, cồng nhỏ.
 *  - Khất sĩ: đàn bầu luyến láy, chuông nhỏ.
 *  - Kim Cang thừa: drone trầm, chuông xoay (singing bowl), kèn dungchen xa.
 */
type Voice = (a: AudioContext, out: AudioNode, t: number, rng: Rng) => number; // trả về thời gian tới lần gọi sau (giây)

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
const scale = (root: number, steps: number[], octaves = 2) => {
  const out: number[] = [];
  for (let o = 0; o < octaves; o++) for (const s of steps) out.push(root + o * 12 + s);
  return out;
};

// ───── Nhạc cụ ─────

const ksCache = new Map<string, AudioBuffer>();
/** Dây gảy Karplus-Strong (đàn tranh). */
function pluck(a: AudioContext, out: AudioNode, f: number, t: number, vol = 0.25, bend = 0): void {
  const key = f.toFixed(1);
  let buf = ksCache.get(key);
  if (!buf) {
    const sr = a.sampleRate;
    const len = Math.floor(sr * 2.6);
    buf = a.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    const N = Math.max(2, Math.round(sr / f));
    const ring = new Float32Array(N).map(() => Math.random() * 2 - 1);
    let i = 0;
    for (let k = 0; k < len; k++) {
      const nxt = (i + 1) % N;
      const v = (ring[i] + ring[nxt]) * 0.4985;
      d[k] = ring[i];
      ring[i] = v;
      i = nxt;
    }
    ksCache.set(key, buf);
  }
  const src = a.createBufferSource();
  src.buffer = buf;
  if (bend) {
    // nhấn nhá: luyến cao độ sau khi gảy (đặc trưng đàn tranh)
    src.playbackRate.setValueAtTime(1, t + 0.25);
    src.playbackRate.linearRampToValueAtTime(Math.pow(2, bend / 12), t + 0.6);
    src.playbackRate.linearRampToValueAtTime(1, t + 1.1);
  }
  const g = a.createGain();
  g.gain.value = vol;
  const lp = a.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 3200;
  src.connect(lp).connect(g).connect(out);
  src.start(t);
}

function tone(
  a: AudioContext, out: AudioNode, f: number, t: number, dur: number,
  o: { type?: OscillatorType; vol?: number; attack?: number; release?: number; vibrato?: number; glideTo?: number; filter?: number } = {},
): void {
  const osc = a.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(f, t);
  if (o.glideTo) osc.frequency.exponentialRampToValueAtTime(o.glideTo, t + dur * 0.6);
  const g = a.createGain();
  const vol = o.vol ?? 0.15;
  const at = o.attack ?? 0.02;
  const rel = o.release ?? dur * 0.6;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + at);
  g.gain.setValueAtTime(vol, t + Math.max(at, dur - rel));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node: AudioNode = osc;
  if (o.filter) {
    const lp = a.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = o.filter;
    osc.connect(lp);
    node = lp;
  }
  if (o.vibrato) {
    const lfo = a.createOscillator();
    const lg = a.createGain();
    lfo.frequency.value = 5.2;
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(f * o.vibrato, t + Math.min(0.8, dur * 0.5));
    lfo.connect(lg).connect(osc.frequency);
    lfo.start(t);
    lfo.stop(t + dur);
  }
  node.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

let noiseBuf: AudioBuffer | null = null;
function noise(a: AudioContext): AudioBuffer {
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

function breath(a: AudioContext, out: AudioNode, f: number, t: number, dur: number, vol: number): void {
  const src = a.createBufferSource();
  src.buffer = noise(a);
  src.loop = true;
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = f * 2;
  bp.Q.value = 6;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.12);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(bp).connect(g).connect(out);
  src.start(t);
  src.stop(t + dur + 0.05);
}

/** Chuông xoay (singing bowl): các hoạ âm lệch ngân rất lâu, có nhịp phách. */
function bowl(a: AudioContext, out: AudioNode, f: number, t: number, vol = 0.16): void {
  for (const [r, v, life] of [[1, 1, 1], [2.71, 0.5, 0.7], [5.06, 0.25, 0.45]] as const) {
    tone(a, out, f * r, t, 14 * life, { vol: vol * v, attack: 0.01, release: 14 * life * 0.95 });
    tone(a, out, f * r * 1.003, t, 14 * life, { vol: vol * v * 0.6, attack: 0.01, release: 14 * life * 0.95 });
  }
}

function mallet(a: AudioContext, out: AudioNode, f: number, t: number, vol = 0.12): void {
  tone(a, out, f, t, 0.7, { vol, attack: 0.004, release: 0.69 });
  tone(a, out, f * 3.93, t, 0.18, { vol: vol * 0.35, attack: 0.002, release: 0.17 });
}

/** Âm nền (drone) kéo dài, có thở chậm. Trả về hàm dừng. */
function drone(a: AudioContext, out: AudioNode, freqs: number[], type: OscillatorType, vol: number, filter = 900): () => void {
  const g = a.createGain();
  g.gain.value = 0;
  g.gain.linearRampToValueAtTime(vol, a.currentTime + 6);
  const lp = a.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = filter;
  const lfo = a.createOscillator();
  const lg = a.createGain();
  lfo.frequency.value = 0.07;
  lg.gain.value = vol * 0.35;
  lfo.connect(lg).connect(g.gain);
  lfo.start();
  const oscs = freqs.map((f, i) => {
    const o = a.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.detune.value = i * 3;
    o.connect(lp);
    o.start();
    return o;
  });
  lp.connect(g).connect(out);
  return () => {
    const t = a.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(0, t + 2);
    oscs.forEach((o) => o.stop(t + 2.1));
    lfo.stop(t + 2.1);
  };
}

function wind(a: AudioContext, out: AudioNode, vol: number): () => void {
  const src = a.createBufferSource();
  src.buffer = noise(a);
  src.loop = true;
  const lp = a.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 500;
  const lfo = a.createOscillator();
  const lg = a.createGain();
  lfo.frequency.value = 0.05;
  lg.gain.value = 300;
  lfo.connect(lg).connect(lp.frequency);
  const g = a.createGain();
  g.gain.value = vol;
  src.connect(lp).connect(g).connect(out);
  src.start();
  lfo.start();
  return () => {
    src.stop();
    lfo.stop();
  };
}

// ───── Giai điệu theo tông ─────

/** Đi bước trên thang âm (bước nhỏ, đôi khi nhảy), có nghỉ — nghe "thiền" chứ không ngẫu nhiên hỗn loạn. */
function walker(notes: number[], rng: Rng) {
  let i = Math.floor(notes.length / 3);
  return () => {
    const step = rng.pick([-1, -1, 1, 1, 0, 2, -2]);
    i = Math.max(0, Math.min(notes.length - 1, i + step));
    return notes[i];
  };
}

interface Arrangement {
  start(a: AudioContext, out: AudioNode): () => void;
  voices: Voice[];
}

const ARR: Record<string, (rng: Rng) => Arrangement> = {
  'bac-tong': (rng) => {
    const next = walker(scale(62, [0, 2, 5, 7, 9]), rng); // D ngũ cung (hò xự xang xê cống)
    return {
      start: (a, out) => drone(a, out, [midi(38), midi(45)], 'sine', 0.05),
      voices: [
        (a, out, t) => {
          const n = rng.int(2, 5);
          let tt = t;
          for (let k = 0; k < n; k++) {
            pluck(a, out, midi(next()), tt, 0.22, k === n - 1 && rng.chance(0.5) ? rng.pick([1, 2]) : 0);
            tt += rng.pick([0.45, 0.9, 0.9, 1.35]);
          }
          return tt - t + rng.range(2, 5);
        },
        (_a, _out, t) => {
          bell(82, 9, t, 0.18); // chuông chùa xa
          return rng.range(35, 60);
        },
      ],
    };
  },
  'truc-lam': (rng) => {
    const next = walker(scale(64, [0, 3, 5, 7, 10]), rng); // E ngũ cung thứ
    return {
      start: (a, out) => {
        const s1 = wind(a, out, 0.035);
        const s2 = drone(a, out, [midi(40)], 'sine', 0.025);
        return () => {
          s1();
          s2();
        };
      },
      voices: [
        (a, out, t) => {
          let tt = t;
          const n = rng.int(2, 4);
          for (let k = 0; k < n; k++) {
            const f = midi(next() + 12);
            const d = rng.pick([1.2, 1.8, 2.6]);
            tone(a, out, f, tt, d, { vol: 0.07, attack: 0.18, release: d * 0.5, vibrato: 0.006 });
            breath(a, out, f, tt, d * 0.8, 0.012);
            tt += d * 0.92;
          }
          return tt - t + rng.range(4, 9);
        },
        (a, out, t) => {
          // tiếng chim xa
          for (let k = 0; k < rng.int(2, 4); k++) tone(a, out, 2600 + rng() * 900, t + k * 0.14, 0.09, { vol: 0.015, attack: 0.01, glideTo: 3400 + rng() * 600 });
          return rng.range(9, 22);
        },
      ],
    };
  },
  'nam-tong': (rng) => {
    const notes = scale(72, [0, 2, 4, 7, 9]); // C ngũ cung trưởng, âm vực cao (roneat)
    let motif = Array.from({ length: 8 }, () => rng.pick(notes));
    let bar = 0;
    return {
      start: () => () => {},
      voices: [
        (a, out, t) => {
          const beat = 60 / 84;
          motif.forEach((n, k) => {
            if (k % 4 !== 3 || rng.chance(0.6)) mallet(a, out, midi(n), t + k * beat * 0.5, 0.07);
            if (k % 2 === 0) mallet(a, out, midi(n - 12), t + k * beat * 0.5, 0.04);
          });
          if (++bar % 4 === 0) motif = motif.map((n) => (rng.chance(0.3) ? rng.pick(notes) : n));
          return beat * 4 + (bar % 8 === 0 ? beat * 4 : 0);
        },
        (a, out, t) => {
          tone(a, out, 196, t, 3.5, { vol: 0.05, attack: 0.005, release: 3.4 });
          tone(a, out, 196 * 2.4, t, 2.5, { vol: 0.02, attack: 0.005, release: 2.4 });
          return rng.range(12, 20);
        },
      ],
    };
  },
  'khat-si': (rng) => {
    const next = walker(scale(57, [0, 2, 5, 7, 9]), rng);
    return {
      start: (a, out) => drone(a, out, [midi(45)], 'sine', 0.035),
      voices: [
        (a, out, t) => {
          // đàn bầu: một nốt ngân, luyến lên/xuống
          const f = midi(next() + 12);
          const to = f * Math.pow(2, rng.pick([-2, 2, 3, -3, 0]) / 12);
          const d = rng.range(2.2, 3.6);
          tone(a, out, f, t, d, { vol: 0.08, attack: 0.03, release: d * 0.8, vibrato: 0.008, glideTo: to, type: 'triangle', filter: 1800 });
          return d + rng.range(1, 3.5);
        },
        (a, out, t) => {
          tone(a, out, 1568, t, 2.2, { vol: 0.025, attack: 0.003, release: 2.1 });
          return rng.range(14, 26);
        },
      ],
    };
  },
  'kim-cang': (rng) => ({
    start: (a, out) => drone(a, out, [midi(38), midi(38) * 1.5], 'sawtooth', 0.03, 380),
    voices: [
      (a, out, t) => {
        bowl(a, out, rng.pick([196, 220, 174.6]), t);
        return rng.range(14, 22);
      },
      (a, out, t) => {
        // kèn dungchen xa: rất trầm, vào chậm
        tone(a, out, 58, t, 7, { type: 'sawtooth', vol: 0.03, attack: 2.2, release: 2.5, filter: 260 });
        return rng.range(30, 55);
      },
    ],
  }),
};

export class MeditationMusic {
  private stopFns: (() => void)[] = [];
  private timer = 0;
  private out: GainNode | null = null;
  private volume = 0.7;
  playing = false;

  /** Bắt đầu nhạc của một tông. Phải gọi từ thao tác người dùng (chính sách autoplay). */
  start(style: string): void {
    this.stop();
    const a = audioCtx();
    if (!a) return;
    const rng = createRng('music:' + style + ':' + Date.now());
    const arr = (ARR[style] ?? ARR['bac-tong'])(rng);
    const out = a.createGain();
    out.gain.value = 0;
    out.gain.linearRampToValueAtTime(this.volume, a.currentTime + 3);
    // vang nhẹ kiểu chánh điện (impulse sinh bằng code)
    const rev = a.createConvolver();
    rev.buffer = impulse(a, 3.2);
    const wet = a.createGain();
    wet.gain.value = 0.45;
    out.connect(a.destination);
    out.connect(rev).connect(wet).connect(a.destination);
    this.out = out;
    this.stopFns.push(arr.start(a, out));
    const due = arr.voices.map((_, i) => a.currentTime + 0.5 + i * 2);
    const tick = () => {
      const now = a.currentTime;
      arr.voices.forEach((v, i) => {
        while (due[i] < now + 0.6) due[i] += Math.max(0.2, v(a, out, Math.max(due[i], now + 0.05), rng));
      });
    };
    tick();
    this.timer = window.setInterval(tick, 200);
    this.playing = true;
  }

  setVolume(v: number): void {
    this.volume = v;
    const a = audioCtx();
    if (a && this.out) this.out.gain.setTargetAtTime(v, a.currentTime, 0.5);
  }

  /** Hạ nhỏ nhạc khi đang tụng kinh. */
  duck(on: boolean): void {
    const a = audioCtx();
    if (a && this.out) this.out.gain.setTargetAtTime(on ? this.volume * 0.25 : this.volume, a.currentTime, 0.6);
  }

  stop(): void {
    clearInterval(this.timer);
    const a = audioCtx();
    if (a && this.out) {
      const o = this.out;
      o.gain.setTargetAtTime(0, a.currentTime, 0.4);
      setTimeout(() => o.disconnect(), 2500);
    }
    this.stopFns.forEach((f) => f());
    this.stopFns = [];
    this.out = null;
    this.playing = false;
  }
}

function impulse(a: AudioContext, secs: number): AudioBuffer {
  const len = Math.floor(a.sampleRate * secs);
  const b = a.createBuffer(2, len, a.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
  }
  return b;
}
