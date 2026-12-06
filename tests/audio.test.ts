import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DRONES, RATE, bell, chime, drone, drum, footstep, wav, woodfish } from '../mobile/app/audio/synth.ts';

test('âm thanh app: WAV hợp lệ, không NaN, nhạc thiền lặp liền mạch', () => {
  const w = wav(new Float32Array([0, 0.5, -0.5, 2]));
  assert.equal(String.fromCharCode(...w.slice(0, 4)), 'RIFF');
  assert.equal(String.fromCharCode(...w.slice(8, 12)), 'WAVE');
  assert.equal(w.length, 44 + 4 * 2);
  const peak = new DataView(w.buffer).getInt16(44 + 3 * 2, true);
  assert.ok(peak <= 32767 && peak > 30000, 'chuẩn hoá biên độ, không vỡ tiếng');
  for (const s of [footstep(true), footstep(false)]) {
    assert.ok(s.length > RATE * 0.05 && s.length < RATE * 0.3, 'bước chân ngắn, gọn');
    assert.ok(s.every((v) => Number.isFinite(v) && Math.abs(v) <= 1.5));
  }
  for (const s of [bell(98, 2), woodfish(), drum(), chime()]) {
    assert.ok(s.length > RATE * 0.2);
    assert.ok(s.every(Number.isFinite));
    assert.ok(Math.abs(s[s.length - 1]) < 0.05, 'tắt dần về 0');
  }
  for (const sect of Object.keys(DRONES)) for (const space of ['hall', 'yard'] as const) {
    const d = drone(sect, 4, space);
    assert.ok(d.every(Number.isFinite), sect);
    // mẫu cuối nối với mẫu đầu: chênh lệch nhỏ như giữa 2 mẫu liền kề bất kỳ
    let maxStep = 0;
    for (let i = 1; i < d.length; i++) maxStep = Math.max(maxStep, Math.abs(d[i] - d[i - 1]));
    assert.ok(Math.abs(d[0] - d[d.length - 1]) <= maxStep * 1.5, `${sect}/${space}: tiếng tách ở chỗ nối vòng lặp`);
  }
});
