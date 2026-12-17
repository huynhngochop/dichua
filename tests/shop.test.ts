import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATALOG, DAILY_GIFT, WELCOME_GIFT } from '../src/data/catalog.ts';
import { readdirSync } from 'node:fs';
import { lookOf, randomPilgrim, sanitizeAvatar } from '../src/sim/avatar.ts';
import { createRng } from '../src/lib/rng.ts';
import { LAY_PERIOD, poseJoints } from '../src/sim/pose.ts';
import { ritualsFor, RITUALS } from '../src/data/rituals.ts';

test('cửa hàng: seed_shop.sql khớp catalog; giá hợp lệ; đồ miễn phí không bán tiền', () => {
  const seed = readFileSync(new URL('../supabase/seed_shop.sql', import.meta.url), 'utf8');
  const ids = [...seed.matchAll(/^\('([a-z0-9-]+)', '/gm)].map((m) => m[1]).sort();
  assert.deepEqual(ids, CATALOG.map((i) => i.id).sort(), 'chạy lại scripts/gen-shop-seed.mjs');
  assert.equal(new Set(CATALOG.map((i) => i.id)).size, CATALOG.length, 'trùng id');
  for (const i of CATALOG) {
    assert.ok(i.price >= 0 && Number.isInteger(i.price), i.id);
    if (i.free) assert.equal(i.price, 0, i.id);
    if (i.category === 'outfit') assert.ok(i.look, `${i.id} thiếu kiểu dáng`);
  }
});

test('nhân vật: dữ liệu lạ từ mạng bị lọc về giá trị an toàn', () => {
  const a = sanitizeAvatar({ gender: 'x', skin: 123, hair: '<script>', outfit: 'chuoi-bo-de', beads: 'ao-lam', height: 99 });
  assert.equal(a.gender, 'male');
  assert.equal(a.hair, 'short');
  assert.equal(a.outfit, 'ao-trang-nau-pt', 'chuỗi hạt không được dùng làm áo ⇒ về áo tràng mặc định của nam');
  assert.equal(sanitizeAvatar({ gender: 'female' }).outfit, 'ao-trang-xam', 'nữ mặc định áo tràng xám');
  assert.equal(a.beads, null, 'áo không được dùng làm chuỗi');
  assert.ok(a.height >= 1.5 && a.height <= 1.9);
  const r = createRng(3);
  for (let i = 0; i < 50; i++) {
    const p = randomPilgrim(r, 'nam-tong');
    assert.ok(lookOf(p).top >= 0);
    if (p.monk) assert.equal(p.hair, 'bald', 'tăng ni cạo tóc');
  }
});

test('tư thế: mọi góc khớp hữu hạn, ngồi/quỳ hạ thấp hông, áo co lại', () => {
  for (const pose of ['idle', 'walk', 'bow', 'kneel', 'chant', 'sit', 'offer'] as const) {
    for (let t = 0; t < 10; t += 0.37) {
      const j = poseJoints(pose, t * 1.3, t, t);
      for (const [k, v] of Object.entries(j)) assert.ok(Number.isFinite(v), `${pose}.${k}`);
    }
  }
  assert.ok(poseJoints('sit', 0, 1, 1).hipY < 0.3);
  assert.ok(poseJoints('kneel', 0, 0, 0).hipY < 0.6);
  assert.ok(poseJoints('sit', 0, 1, 1).robeScale < 0.5);
});

test('lạy: gối đứng yên trên sàn suốt nhịp lạy, lúc cúi hẳn hông ngồi xuống gót và lưng gập', () => {
  let minHip = 9;
  let maxSpine = 0;
  for (let t = 0; t < LAY_PERIOD; t += 0.05) {
    const j = poseJoints('kneel', 0, t, t);
    // tâm gối = hông + khớp háng (-0.03) + đùi 0.43 xoay theo góc đùi (âm = ra trước)
    const ky = j.hipY - 0.03 - 0.43 * Math.cos(j.thighL);
    const kz = j.hipZ + 0.43 * Math.sin(-j.thighL);
    assert.ok(Math.abs(ky - 0.07) < 0.005, `gối cao ${ky.toFixed(3)} lúc ${t.toFixed(2)}s`);
    assert.ok(Math.abs(kz - 0.02) < 0.005, `gối trượt ${kz.toFixed(3)} lúc ${t.toFixed(2)}s`);
    // ống chân nằm ngang sàn
    assert.ok(Math.abs(j.thighL + j.kneeL - Math.PI / 2) < 0.06);
    minHip = Math.min(minHip, j.hipY);
    maxSpine = Math.max(maxSpine, j.spine);
  }
  assert.ok(minHip < 0.26, 'ngồi xuống gót');
  assert.ok(maxSpine > 1.6, 'cúi tới trán chạm đất');
  // quỳ tụng kinh: lưng thẳng, không cúi lạy
  for (let t = 0; t < 10; t += 0.5) assert.ok(poseJoints('chant', 0, t, t).spine < 0.2);
});

test('nghi thức: mỗi tông có ≥ 3 bài, câu không rỗng, có chuông kết thúc', () => {
  for (const sect of ['bac-tong', 'nam-tong', 'khat-si', 'truc-lam', 'kim-cang']) {
    const list = ritualsFor(sect);
    assert.ok(list.length >= 3, sect);
    for (const r of list) {
      assert.ok(r.lines.length > 0 && r.lines.every((l) => l.text.trim().length > 0), `${sect}/${r.id}`);
      assert.ok(r.lines.some((l) => l.bell), `${sect}/${r.id} thiếu chuông`);
    }
  }
  assert.equal(Object.keys(RITUALS).length, 5);
});

test('quà mỗi ngày / chào mừng khớp với claim_daily mới nhất ở server', () => {
  const dir = new URL('../supabase/migrations/', import.meta.url);
  const last = readdirSync(dir).sort().reverse().map((f) => readFileSync(new URL(f, dir), 'utf8')).find((s) => s.includes('function public.claim_daily'))!;
  assert.ok(last.includes(`v_gift := ${DAILY_GIFT};`), 'sửa DAILY_GIFT thì thêm migration claim_daily');
  assert.ok(last.includes(`values (v_uid, ${WELCOME_GIFT})`), 'quà chào mừng');
});
