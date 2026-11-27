import { audioCtx, bell, woodfish } from './audio';
import type { Ritual } from '../data/rituals';

/**
 * Trình tụng kinh: giọng đọc (Web Speech, giọng tiếng Việt của máy) + mõ / trống / chuông
 * gõ theo nhịp nghi thức. Máy không có giọng tiếng Việt ⇒ ngân giọng tổng hợp (hum) theo từng âm tiết.
 */
export interface ChantEvents {
  onLine(i: number): void;
  onEnd(): void;
}

let viVoice: SpeechSynthesisVoice | null | undefined;
function pickVoice(): SpeechSynthesisVoice | null {
  if (viVoice !== undefined) return viVoice;
  if (!('speechSynthesis' in window)) return (viVoice = null);
  const vs = speechSynthesis.getVoices();
  if (!vs.length) return null; // danh sách giọng nạp chậm — thử lại lần sau
  viVoice = vs.find((v) => v.lang.toLowerCase().startsWith('vi')) ?? null;
  return viVoice;
}
if ('speechSynthesis' in window) speechSynthesis.addEventListener?.('voiceschanged', () => (viVoice = undefined));

export const hasVietnameseVoice = () => !!pickVoice();

function drum(at: number): void {
  const a = audioCtx();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.frequency.setValueAtTime(110, at);
  o.frequency.exponentialRampToValueAtTime(48, at + 0.35);
  g.gain.setValueAtTime(0.6, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.6);
  o.connect(g).connect(a.destination);
  o.start(at);
  o.stop(at + 0.65);
}

/** Ngân 1 âm tiết bằng formant (giọng tụng trầm, đều). */
function hum(at: number, dur: number, pitch: number, vowel: 'a' | 'o' | 'u'): void {
  const a = audioCtx();
  if (!a) return;
  const F = { a: [730, 1090], o: [570, 840], u: [300, 870] }[vowel];
  const src = a.createOscillator();
  src.type = 'sawtooth';
  src.frequency.value = 110 * pitch;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(0.14, at + 0.05);
  g.gain.setValueAtTime(0.14, at + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  for (const f of F) {
    const bp = a.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f;
    bp.Q.value = 8;
    src.connect(bp).connect(g);
  }
  g.connect(a.destination);
  src.start(at);
  src.stop(at + dur + 0.02);
}

export class ChantPlayer {
  private ev: ChantEvents;
  private ritual: Ritual | null = null;
  private i = 0;
  private beatTimer = 0;
  private nextTimer = 0;
  private alive = false;
  private voice = true;

  constructor(ev: ChantEvents) {
    this.ev = ev;
  }

  get playing(): boolean {
    return this.alive;
  }

  start(r: Ritual, useVoice: boolean): void {
    this.stop();
    if (!audioCtx()) return; // đã tắt âm thanh
    this.ritual = r;
    this.voice = useVoice && !!pickVoice();
    this.alive = true;
    this.i = 0;
    bell(98, 7);
    if (r.beat !== 'none' && r.bpm > 0) {
      const a = audioCtx()!;
      let next = a.currentTime + 1.6;
      const period = 60 / r.bpm;
      const tick = () => {
        while (next < a.currentTime + 0.4) {
          if (r.beat === 'mo') woodfish(next, 0.35);
          else drum(next);
          next += period;
        }
      };
      this.beatTimer = window.setInterval(tick, 100);
    }
    this.nextTimer = window.setTimeout(() => this.line(), 1800);
  }

  stop(): void {
    const was = this.alive;
    this.alive = false;
    clearInterval(this.beatTimer);
    clearTimeout(this.nextTimer);
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    if (was) this.ev.onEnd();
  }

  private line(): void {
    const r = this.ritual;
    if (!this.alive || !r) return;
    if (this.i >= r.lines.length) {
      bell(98, 8);
      this.nextTimer = window.setTimeout(() => this.stop(), 2500);
      return;
    }
    const L = r.lines[this.i];
    this.ev.onLine(this.i);
    const after = () => {
      if (!this.alive) return;
      if (L.bell) bell(98, 7, undefined, 0.45);
      this.i++;
      this.nextTimer = window.setTimeout(() => this.line(), L.bell ? 1600 : 450);
    };
    const said = L.say ?? L.text;
    if (this.voice) {
      const u = new SpeechSynthesisUtterance(said);
      u.voice = pickVoice();
      u.lang = 'vi-VN';
      u.rate = r.voice.rate;
      u.pitch = r.voice.pitch;
      u.volume = 0.9;
      u.onend = after;
      u.onerror = after;
      speechSynthesis.speak(u);
    } else {
      // ngân theo âm tiết, mỗi âm tiết 1 nhịp
      const a = audioCtx()!;
      const syl = said.replace(/[.,:!?]/g, ' ').split(/\s+/).filter(Boolean);
      const beat = 60 / (r.bpm || 70);
      syl.forEach((s, k) => {
        const v = /[ouôơư]/i.test(s) ? 'o' : /[iuy]$/i.test(s) ? 'u' : 'a';
        const last = k === syl.length - 1;
        hum(a.currentTime + 0.05 + k * beat, beat * (last ? 1.8 : 0.92), r.voice.pitch * (last ? 0.94 : 1), v);
      });
      this.nextTimer = window.setTimeout(after, (syl.length * beat + 0.9) * 1000);
    }
  }
}
