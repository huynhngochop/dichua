import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { kv } from '../lib/storage';
import { bell, chime, drone, drum, footstep, wav, woodfish, type Space } from './synth';

/**
 * Âm thanh của app: tổng hợp 1 lần thành WAV trong thư mục cache (không đóng gói file),
 * phát bằng expo-audio. Mỗi tiếng có vài player xoay vòng để gõ nhanh không bị cắt.
 */
const VERSION = 2;
const SOUND_KEY = 'dichua:sound';

export const soundOn = () => kv.getItem(SOUND_KEY) !== 'off';
export function setSound(on: boolean): void {
  kv.setItem(SOUND_KEY, on ? 'on' : 'off');
  if (!on) stopAll();
}

let modeSet = false;
async function ensureMode(): Promise<void> {
  if (modeSet) return;
  modeSet = true;
  try {
    await setAudioModeAsync({ playsInSilentMode: true });
  } catch {
    // giữ mặc định
  }
}

function fileFor(name: string, make: () => Float32Array): string | null {
  try {
    const f = new File(Paths.cache, `dichua-${name}-v${VERSION}.wav`);
    if (!f.exists) {
      f.create({ overwrite: true });
      f.write(wav(make()));
    }
    return f.uri;
  } catch (e) {
    console.warn('[dichua] không tạo được âm thanh', name, e instanceof Error ? e.message : e);
    return null;
  }
}

const pools = new Map<string, { players: AudioPlayer[]; next: number } | null>();
function pool(name: string, make: () => Float32Array, voices: number): { players: AudioPlayer[]; next: number } | null {
  if (pools.has(name)) return pools.get(name)!;
  const uri = fileFor(name, make);
  const pl = uri ? { players: Array.from({ length: voices }, () => createAudioPlayer({ uri })), next: 0 } : null;
  pools.set(name, pl);
  return pl;
}
function play(name: string, make: () => Float32Array, volume = 1, voices = 3): void {
  if (!soundOn()) return;
  void ensureMode();
  const pl = pool(name, make, voices);
  if (!pl) return;
  const p = pl.players[pl.next];
  pl.next = (pl.next + 1) % pl.players.length;
  try {
    p.volume = volume;
    // Không chờ seekTo: trên Android lời hứa của seekTo có thể chưa xong khi âm thanh chưa nạp ⇒ play không bao giờ chạy
    if (p.currentTime > 0.01) void p.seekTo(0).catch(() => {});
    p.play();
  } catch (e) {
    console.warn('[dichua] không phát được', name, e instanceof Error ? e.message : e);
  }
}

/** Tạo sẵn & nạp trước các tiếng hay dùng (gọi khi vào chùa) ⇒ bấm là kêu ngay. */
export function warmSounds(): void {
  void ensureMode();
  pool('bell', () => bell(98, 7), 2);
  pool('mo', () => woodfish(), 4);
  pool('chime', () => chime(), 2);
}

export const sfx = {
  bell: () => play('bell', () => bell(98, 7), 0.9, 2),
  smallBell: () => play('bell-s', () => bell(392, 3.5), 0.6, 2),
  mo: () => play('mo', () => woodfish(), 0.8, 4),
  drum: () => play('drum', drum, 0.9, 3),
  chime: () => play('chime', () => chime(), 0.7, 2),
  /** Bước chân của mình (khẽ); trong điện giòn hơn ngoài sân. */
  step: (hard: boolean) => play(hard ? 'step-h' : 'step-s', () => footstep(hard), hard ? 0.22 : 0.18, 3),
};

let loop: AudioPlayer | null = null;
let loopKey = '';
/** Nhạc thiền nền theo tông và không gian (sân vườn / chánh điện), lặp liền mạch. Gọi lại cùng tham số thì giữ nguyên. */
export function startDrone(sect: string, volume = 0.5, space: Space = 'hall'): void {
  const key = `${sect}-${space}`;
  if (loop && loopKey === key) {
    loop.volume = volume;
    return;
  }
  stopDrone();
  if (!soundOn()) return;
  void ensureMode();
  const uri = fileFor(`drone-${key}`, () => drone(sect, 16, space));
  if (!uri) return;
  try {
    loop = createAudioPlayer({ uri });
    loopKey = key;
    loop.loop = true;
    loop.volume = volume;
    loop.play();
  } catch (e) {
    console.warn('[dichua] không phát được nhạc nền', e instanceof Error ? e.message : e);
  }
}
export function stopDrone(): void {
  if (!loop) return;
  loop.pause();
  loop.remove();
  loop = null;
  loopKey = '';
}

/** Phát bản ghi trực tuyến (tụng theo). */
export function streamPlayer(url: string): AudioPlayer {
  void ensureMode();
  return createAudioPlayer({ uri: url });
}

export function stopAll(): void {
  stopDrone();
  for (const p of pools.values()) for (const pl of p?.players ?? []) pl.pause();
}

/** Giải phóng khi app đóng (hiếm khi cần: pool nhỏ, dùng lại suốt phiên). */
export function releaseAll(): void {
  stopDrone();
  for (const p of pools.values()) for (const pl of p?.players ?? []) pl.remove();
  pools.clear();
}
