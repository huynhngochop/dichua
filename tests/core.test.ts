import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRng, fbm, hashString, makeNoise2D } from '../src/lib/rng.ts';
import { resolveStyle, STYLES } from '../src/three/styles.ts';

test('rng: cùng seed ⇒ cùng dãy số (bố cục chùa ổn định giữa các lần vào)', () => {
  const a = createRng('bai-dinh');
  const b = createRng('bai-dinh');
  const xs = Array.from({ length: 50 }, () => a());
  const ys = Array.from({ length: 50 }, () => b());
  assert.deepEqual(xs, ys);
  assert.ok(xs.every((x) => x >= 0 && x < 1));
  assert.notDeepEqual(xs, Array.from({ length: 50 }, createRng('thien-mu')));
});

test('rng: int/range/pick nằm trong khoảng', () => {
  const r = createRng(42);
  for (let i = 0; i < 2000; i++) {
    const n = r.int(1, 3);
    assert.ok(n >= 1 && n <= 3 && Number.isInteger(n));
    const f = r.range(-2, 5);
    assert.ok(f >= -2 && f < 5);
  }
  const seen = new Set(Array.from({ length: 200 }, () => r.pick(['a', 'b', 'c'] as const)));
  assert.equal(seen.size, 3);
  assert.equal(hashString('abc'), hashString('abc'));
});

test('noise: liên tục và bị chặn', () => {
  const n = makeNoise2D('map');
  for (let i = 0; i < 500; i++) {
    const x = i * 0.137;
    const v = fbm(n, x, x * 0.7, 5);
    assert.ok(Math.abs(v) <= 1, `fbm ngoài [-1,1]: ${v}`);
    const d = Math.abs(n(x, 1) - n(x + 1e-4, 1));
    assert.ok(d < 1e-2, 'noise phải mượt');
  }
});

test('styles: mỗi tông trong seed đều có kiểu kiến trúc', () => {
  const seed = readFileSync(new URL('../supabase/seed.sql', import.meta.url), 'utf8');
  const sectStyles = [...seed.matchAll(/^\('([a-z-]+)', '[^']+', '[^']*',\s*$/gm)].map((m) => m[1]);
  assert.ok(sectStyles.length >= 5, 'đọc được danh sách tông từ seed');
  for (const s of sectStyles) assert.ok(STYLES[s], `thiếu style cho tông ${s}`);
});

test('styles: resolveStyle chặn quy mô, số gian và tầng mái theo quy mô', () => {
  const small = resolveStyle('bac-tong', { name: 'A', size: 1 });
  const big = resolveStyle('bac-tong', { name: 'B', size: 3 });
  assert.equal(small.bays, 3);
  assert.equal(big.bays, 7);
  assert.ok(small.roof.tiers < big.roof.tiers, 'chùa nhỏ ít tầng mái hơn');
  assert.equal(resolveStyle('bac-tong', { name: 'C', size: 9 }).size, 3);
  assert.equal(resolveStyle('khong-co', { name: 'D', size: 2 }).key, 'bac-tong', 'style lạ ⇒ dùng mặc định');
  const ov = resolveStyle('truc-lam', { name: 'E', size: 2, style_overrides: { bays: 9, palette: { roof: 0x123456 } } });
  assert.equal(ov.bays, 9);
  assert.equal(ov.palette.roof, 0x123456);
  assert.equal(ov.palette.wall, STYLES['truc-lam'].palette.wall, 'các màu khác giữ nguyên');
});

test('demo data khớp seed.sql (cùng tập chùa, toạ độ hợp lệ)', () => {
  const seed = readFileSync(new URL('../supabase/seed.sql', import.meta.url), 'utf8');
  const demo = readFileSync(new URL('../src/data/demo.ts', import.meta.url), 'utf8');
  const seedSlugs = [...seed.matchAll(/^\('[a-z-]+',\s*'([a-z0-9-]+)',/gm)].map((m) => m[1]).sort();
  const demoSlugs = [...demo.matchAll(/"slug": "([a-z0-9-]+)"/g)].map((m) => m[1]).sort();
  assert.ok(seedSlugs.length > 10);
  assert.deepEqual(demoSlugs, seedSlugs, 'chạy lại script sinh demo.ts sau khi sửa seed.sql');
  for (const m of demo.matchAll(/"map_[xy]": (-?[\d.]+)/g)) assert.ok(Math.abs(Number(m[1])) <= 1);
});

test('migration: mọi bảng public đều bật RLS', () => {
  const dir = new URL('../supabase/migrations/', import.meta.url);
  const sql = readdirSync(dir).filter((f) => f.endsWith('.sql')).map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n');
  const tables = [...sql.matchAll(/create table public\.(\w+)/g)].map((m) => m[1]);
  for (const t of tables) assert.match(sql, new RegExp(`alter table public\\.${t}\\s+enable row level security`), `bảng ${t} chưa bật RLS`);
});

test('Ánh sáng theo giờ: đêm / ngày / giờ vàng', async () => {
  const { dayPhase, mixHex } = await import('../src/three/scene/daylight.ts');
  assert.equal(dayPhase(2).night, 1);
  assert.equal(dayPhase(12).night, 0);
  assert.equal(dayPhase(22).label, 'Ban đêm');
  assert.equal(dayPhase(12).label, 'Ban ngày');
  assert.ok(dayPhase(18).dusk > 0.9 && dayPhase(6).dusk > 0.9, 'bình minh / hoàng hôn là giờ vàng');
  assert.ok(dayPhase(18.5).night > 0 && dayPhase(18.5).night < 1, 'chạng vạng chuyển dần');
  assert.equal(mixHex(0x000000, 0xffffff, 0.5), 0x808080);
});

test('Ngày lành: rằm / mùng một trong 45 ngày tới luôn có', async () => {
  const { upcomingHolyDays } = await import('../src/lib/lunar.ts');
  const list = upcomingHolyDays(new Date(2026, 11, 6), 45);
  assert.ok(list.length >= 2, 'ít nhất một rằm và một mùng một');
  assert.ok(list.every((d) => d.lunar.day === 1 || d.lunar.day === 15 || d.name.length > 0));
});

test('Lời thầy nhắc và giờ công phu', async () => {
  const { TEACHINGS, teachingFor, isChantHour } = await import('../src/data/teachings.ts');
  assert.ok(TEACHINGS.length >= 10 && TEACHINGS.every((t) => t.length > 10 && t.length < 140));
  assert.equal(teachingFor(-1), TEACHINGS[TEACHINGS.length - 1]);
  assert.ok(isChantHour(4.5) && isChantHour(17) && !isChantHour(12) && !isChantHour(19));
});

test('mùa lễ: Tết, Phật Đản, Vu Lan đúng ngày âm; tắt từ xa được', async () => {
  const { activeEvent, nextEvent, EVENTS } = await import('../src/data/events.ts');
  const { fromLunar } = await import('../src/lib/lunar.ts');
  const at = (d: number, m: number, y: number) => {
    const [dd, mm, yy] = fromLunar(d, m, y)!;
    return new Date(yy, mm - 1, dd, 12);
  };
  assert.equal(activeEvent(at(1, 1, 2027))?.id, 'tet');
  assert.equal(activeEvent(at(14, 1, 2027))?.id, 'ram-gieng');
  assert.equal(activeEvent(at(15, 4, 2027))?.id, 'phat-dan');
  assert.equal(activeEvent(at(10, 7, 2027))?.id, 'vu-lan');
  assert.equal(activeEvent(at(20, 5, 2027)), null);
  assert.equal(activeEvent(at(15, 4, 2027), ['phat-dan']), null, 'tắt từ xa');
  assert.equal(nextEvent(at(1, 4, 2027), 30)?.event.id, 'phat-dan');
  const { CATALOG } = await import('../src/data/catalog.ts');
  for (const it of CATALOG) if (it.event) assert.ok(EVENTS.some((e) => e.id === it.event), `${it.id}: sự kiện lạ`);
});

test('cấu hình từ xa: mặc định an toàn, bỏ khoá lạ / sai kiểu', async () => {
  const { mergeConfig, DEFAULT_CONFIG } = await import('../src/lib/config.ts');
  assert.ok(!('publicPrayers' in DEFAULT_CONFIG), 'lời nguyện luôn riêng tư — không có cờ bật công khai');
  assert.equal(DEFAULT_CONFIG.livePeers, false);
  const c = mergeConfig([{ key: 'livePeers', value: true }, { key: 'publicPrayers', value: true }, { key: 'breakMinutes', value: '9' }, { key: 'evil', value: 1 }, { key: 'disabledEvents', value: ['tet'] }]);
  assert.equal(c.livePeers, true);
  assert.ok(!('publicPrayers' in c), 'cờ cũ từ server bị bỏ qua');
  assert.equal(c.breakMinutes, 60, 'sai kiểu giữ mặc định');
  assert.deepEqual(c.disabledEvents, ['tet']);
  assert.ok(!('evil' in c));
});
