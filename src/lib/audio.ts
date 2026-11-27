/**
 * Âm thanh tổng hợp bằng WebAudio — không cần file mp3 nào (0 KB tải về).
 */
let ac: AudioContext | null = null;
const KEY = 'dichua:sound';

export const soundOn = () => localStorage.getItem(KEY) !== 'off';
const soundListeners = new Set<(on: boolean) => void>();
export function onSoundChange(cb: (on: boolean) => void): () => void {
  soundListeners.add(cb);
  return () => soundListeners.delete(cb);
}
export function setSound(on: boolean): void {
  localStorage.setItem(KEY, on ? 'on' : 'off');
  soundListeners.forEach((l) => l(on));
}

/** AudioContext dùng chung (tạo khi có thao tác đầu tiên của người dùng). */
export function audioCtx(): AudioContext | null {
  return ctx();
}

function ctx(): AudioContext | null {
  if (!soundOn()) return null;
  ac ??= new AudioContext();
  if (ac.state === 'suspended') void ac.resume();
  return ac;
}

/** Tiếng chuông đồng: tổng các hoạ âm lệch (inharmonic) tắt dần. */
export function bell(base = 98, length = 7, at?: number, volume = 0.55): void {
  const a = ctx();
  if (!a) return;
  const t0 = at ?? a.currentTime;
  const out = a.createGain();
  out.gain.value = volume;
  out.connect(a.destination);
  const partials: [number, number, number][] = [
    [0.5, 0.5, 1.0], [1, 1.0, 0.85], [1.183, 0.6, 0.6], [1.506, 0.5, 0.5], [2.0, 0.35, 0.4], [2.514, 0.25, 0.3], [3.011, 0.2, 0.2], [4.166, 0.12, 0.15],
  ];
  for (const [ratio, amp, life] of partials) {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = 'sine';
    o.frequency.value = base * ratio;
    // "beating" nhẹ giữa 2 nhánh tạo độ ngân
    o.detune.setValueAtTime(0, t0);
    o.detune.linearRampToValueAtTime(3, t0 + length);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(amp * 0.25, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + length * life);
    o.connect(g).connect(out);
    o.start(t0);
    o.stop(t0 + length);
  }
}

/** Tiếng mõ gỗ. */
export function woodfish(at?: number, volume = 0.5): void {
  const a = ctx();
  if (!a) return;
  const t0 = at ?? a.currentTime;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = 'triangle';
  o.frequency.setValueAtTime(820, t0);
  o.frequency.exponentialRampToValueAtTime(520, t0 + 0.08);
  g.gain.setValueAtTime(volume, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + 0.2);
}

/** Tiếng chuông gió nhỏ khi dâng lễ. */
export function chime(): void {
  const a = ctx();
  if (!a) return;
  [1320, 1760, 2093].forEach((f, i) => {
    const t0 = a.currentTime + i * 0.09;
    const o = a.createOscillator();
    const g = a.createGain();
    o.frequency.value = f;
    g.gain.setValueAtTime(0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.4);
    o.connect(g).connect(a.destination);
    o.start(t0);
    o.stop(t0 + 1.5);
  });
}
