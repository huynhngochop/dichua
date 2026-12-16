import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAILY_LIMIT, QUESTS, STREAK_GRACE_DAYS, WEEKLY, dailyQuests, questById, streakBonus, weekStart } from '../src/data/quests.ts';
import { AD_REWARD } from '../src/lib/shop.ts';
import { fromLunar, holyName, toLunar, yearName } from '../src/lib/lunar.ts';

test('nhiệm vụ: thưởng trong quests.ts khớp RPC claim_quest / claim_weekly', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261216000000_commercial.sql', import.meta.url), 'utf8');
  for (const q of QUESTS) assert.match(sql, new RegExp(`when '${q.id}' then ${q.reward}\\b`), `${q.id}: thưởng lệch với SQL`);
  for (const q of WEEKLY) {
    assert.match(sql, new RegExp(`when '${q.id}' then ${q.reward}\\b`), `${q.id}: thưởng tuần lệch với SQL`);
    assert.match(sql, new RegExp(`v_goal := case[^;]*when '${q.id}' then ${q.goal}\\b`), `${q.id}: mục tiêu tuần lệch với SQL`);
  }
  assert.ok(sql.includes(`>= ${DAILY_LIMIT} then`), 'giới hạn nhiệm vụ / ngày lệch với SQL');
  assert.ok(sql.includes(`last_day >= v_today - ${STREAK_GRACE_DAYS}`), 'ân hạn chuỗi ngày lệch với SQL');
  assert.equal(new Set(QUESTS.map((q) => q.id)).size, QUESTS.length);
  assert.equal(streakBonus(3), 20);
  assert.equal(streakBonus(7), 50);
  assert.equal(streakBonus(30), 100);
  assert.equal(streakBonus(108), 300);
  assert.equal(streakBonus(5), 0);
  assert.equal(streakBonus(0), 0);
  assert.ok(sql.includes(`balance = balance + ${AD_REWARD} where`), 'thưởng quảng cáo lệch với SQL');
});

test('nhiệm vụ ngày xoay vòng: luôn có thăm chùa + 2 việc khác nhau, đổi theo ngày', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 60; i++) {
    const day = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
    const q = dailyQuests(day);
    assert.equal(q.length, 3);
    assert.equal(q[0], 'visit');
    assert.notEqual(q[1], q[2]);
    assert.ok(q.every((id) => questById.has(id)));
    seen.add(q.slice(1).join());
    assert.deepEqual(dailyQuests(day), q, 'cùng ngày ⇒ cùng bộ');
  }
  assert.ok(seen.size > 20, 'đủ đa dạng');
  assert.equal(weekStart('2026-12-16'), '2026-12-14');
  assert.equal(weekStart('2026-12-14'), '2026-12-14');
  assert.equal(weekStart('2026-12-20'), '2026-12-14');
});

test('âm lịch: Tết, rằm, chuyển đổi hai chiều', () => {
  assert.deepEqual(toLunar(29, 1, 2025), { day: 1, month: 1, year: 2025, leap: false }, 'Tết Ất Tỵ 29/1/2025');
  assert.deepEqual(toLunar(17, 2, 2026), { day: 1, month: 1, year: 2026, leap: false }, 'Tết Bính Ngọ 17/2/2026');
  assert.deepEqual(toLunar(10, 2, 2024), { day: 1, month: 1, year: 2024, leap: false }, 'Tết Giáp Thìn 10/2/2024');
  assert.equal(yearName(2026), 'Bính Ngọ');
  assert.equal(yearName(2025), 'Ất Tỵ');
  assert.deepEqual(fromLunar(1, 1, 2026), [17, 2, 2026]);
  // hai chiều trên 2 năm liền
  for (let t = Date.UTC(2025, 0, 1); t < Date.UTC(2027, 0, 1); t += 86400000 * 3) {
    const d = new Date(t);
    const l = toLunar(d.getUTCDate(), d.getUTCMonth() + 1, d.getUTCFullYear());
    assert.ok(l.day >= 1 && l.day <= 30 && l.month >= 1 && l.month <= 12);
    assert.deepEqual(fromLunar(l.day, l.month, l.year, l.leap), [d.getUTCDate(), d.getUTCMonth() + 1, d.getUTCFullYear()]);
  }
  assert.equal(holyName({ day: 15, month: 4, year: 2026, leap: false }), 'Đại lễ Phật Đản');
  assert.equal(holyName({ day: 15, month: 3, year: 2026, leap: false }), 'Rằm');
  assert.equal(holyName({ day: 9, month: 3, year: 2026, leap: false }), null);
});
