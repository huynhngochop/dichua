import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { kv } from '../lib/storage';
import { bell, chime, drone, drum, wav, woodfish } from './synth';

/**
 * Âm thanh của app: tổng hợp 1 lần thành WAV trong thư mục cache (không đóng gói file),
 * phát bằng expo-audio. Mỗi tiếng có vài player xoay vòng để gõ nhanh không bị cắt.
 */
const VERSION = 1;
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

function fileFor(name: string, make: () => Float32Array): string {
  const f = new File(Paths.cache, `dichua-${name}-v${VERSION}.wav`);
  if (!f.exists) {
    f.create();
    f.write(wav(make()));
  }
  return f.uri;
}

const pools = new Map<string, { players: AudioPlayer[]; next: number }>();
function play(name: string, make: () => Float32Array, volume = 1, voices = 3): void {
  if (!soundOn()) return;
  void ensureMode();
  let pool = pools.get(name);
  if (!pool) {
    const uri = fileFor(name, make);
    pool = { players: Array.from({ length: voices }, () => createAudioPlayer({ uri })), next: 0 };
    pools.set(name, pool);
  }
  const p = pool.players[pool.next];
  pool.next = (pool.next + 1) % pool.players.length;
  p.volume = volume;
  void p.seekTo(0).then(() => p.play());
}

export const sfx = {
  bell: () => play('bell', () => bell(98, 7), 0.9, 2),
  smallBell: () => play('bell-s', () => bell(392, 3.5), 0.6, 2),
  mo: () => play('mo', () => woodfish(), 0.8, 4),
  drum: () => play('drum', drum, 0.9, 3),
  chime: () => play('chime', () => chime(), 0.7, 2),
};

let loop: AudioPlayer | null = null;
/** Nhạc thiền nền theo tông (lặp liền mạch). */
export function startDrone(sect: string, volume = 0.5): void {
  stopDrone();
  if (!soundOn()) return;
  void ensureMode();
  const uri = fileFor(`drone-${sect}`, () => drone(sect));
  loop = createAudioPlayer({ uri });
  loop.loop = true;
  loop.volume = volume;
  loop.play();
}
export function stopDrone(): void {
  if (!loop) return;
  loop.pause();
  loop.remove();
  loop = null;
}

/** Phát bản ghi trực tuyến (tụng theo). */
export function streamPlayer(url: string): AudioPlayer {
  void ensureMode();
  return createAudioPlayer({ uri: url });
}

export function stopAll(): void {
  stopDrone();
  for (const p of pools.values()) for (const pl of p.players) pl.pause();
}

/** Giải phóng khi app đóng (hiếm khi cần: pool nhỏ, dùng lại suốt phiên). */
export function releaseAll(): void {
  stopDrone();
  for (const p of pools.values()) for (const pl of p.players) pl.remove();
  pools.clear();
}
