import { test } from 'node:test';
import assert from 'node:assert/strict';

// localStorage trong bộ nhớ cho module dùng chung
const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(),
  key: () => null,
  length: 0,
} as Storage;

test('tu tập: lộ trình thiền mỗi ngày 1 bài, đủ phút mới tính; đếm tụng; khoá tụng', async () => {
  const p = await import('../src/lib/practice.ts');
  const { MEDITATION_COURSE } = await import('../src/data/practice.ts');
  assert.equal(MEDITATION_COURSE.length, 7);
  assert.equal(p.courseState().index, 0);
  assert.equal(p.completeCourseDay(1), false, 'chưa đủ phút');
  assert.equal(p.completeCourseDay(MEDITATION_COURSE[0].minutes), true);
  assert.equal(p.completeCourseDay(10), false, 'mỗi ngày 1 bài');
  assert.equal(p.courseState().todayDone, true);
  assert.equal(p.courseState().index, 1);

  assert.equal(p.noteChant('bat-nha'), 1);
  assert.equal(p.noteChant('bat-nha'), 2);
  assert.equal(p.chantCount('bat-nha'), 2);

  p.startRetreat('bat-nha', 'Bát Nhã Tâm Kinh', 7);
  p.noteChant('bat-nha');
  const r = p.retreatState()!;
  assert.equal(r.day, 1);
  assert.equal(r.done.length, 1);
  assert.equal(r.broken, false);
  assert.equal(r.finished, false);
  p.cancelRetreat();
  assert.equal(p.retreatState(), null);
});

test('tiến độ: sổ tuần, sao lưu và gộp sổ công đức', async () => {
  const pr = await import('../src/lib/progress.ts');
  pr.stamp('t1', 'Chùa A');
  pr.stamp('t2', 'Chùa B');
  pr.stamp('t1', 'Chùa A');
  assert.equal(pr.weekLog().temples.length, 2);
  pr.noteQuestClaimed('meditate');
  assert.equal(pr.weekLog().meditateDays.length, 1);
  const raw = pr.exportProgress();
  mem.delete('dichua:progress');
  pr.stamp('t3', 'Chùa C');
  pr.importProgress(raw);
  const ids = pr.passport().map((s) => s.templeId).sort();
  assert.deepEqual(ids, ['t1', 't2', 't3']);
  assert.equal(pr.passport().find((s) => s.templeId === 't1')!.count, 2);
});

test('sổ ấn chùa: gom theo miền, đếm đủ dấu', async () => {
  const { sealBook, regionOf } = await import('../src/lib/sealbook.ts');
  const { DEMO_TEMPLES } = await import('../src/data/demo.ts');
  assert.equal(regionOf('Hà Nội'), 'bac');
  assert.equal(regionOf('Huế'), 'trung');
  assert.equal(regionOf('Lâm Đồng'), 'tay-nguyen');
  assert.equal(regionOf('TP. Hồ Chí Minh'), 'nam');
  const bac = DEMO_TEMPLES.filter((t) => regionOf(t.province) === 'bac');
  const stamps = bac.map((t) => ({ templeId: t.id, name: t.name, first: '2026-12-01', count: 1 }));
  const book = sealBook(DEMO_TEMPLES, stamps);
  assert.equal(book.reduce((n, g) => n + g.total, 0), DEMO_TEMPLES.length);
  const b = book.find((g) => g.region === 'bac')!;
  assert.ok(b.complete && b.done === bac.length);
  assert.ok(book.filter((g) => g.region !== 'bac').every((g) => !g.complete && g.done === 0));
  assert.deepEqual(book.map((g) => g.region), ['bac', 'trung', 'tay-nguyen', 'nam']);
});
