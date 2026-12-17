import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { upcomingHolyDays } from '../../../src/lib/lunar';
import { EVENTS } from '../../../src/data/events';
import { teachingFor } from '../../../src/data/teachings';
import { kv } from './storage';
import { track } from './telemetry';

/**
 * Nhắc lịch âm bằng thông báo trên máy (không cần máy chủ): rằm, mùng một, ngày lễ lúc 6:30 sáng và
 * (tuỳ chọn) giờ công phu mỗi ngày. Tối đa 1 thông báo / ngày: ngày lễ thì không nhắc công phu.
 * Lên lịch lại mỗi lần mở app (60 ngày tới, dưới giới hạn 64 thông báo chờ của iOS).
 */
const KEY = 'dichua:reminders';
export interface ReminderPrefs {
  /** Đã hỏi người dùng chưa (chỉ hỏi 1 lần, sau lần viếng đầu). */
  asked: boolean;
  holy: boolean;
  /** Giờ nhắc công phu "HH:MM", null = tắt. */
  practice: string | null;
}
const DEFAULT: ReminderPrefs = { asked: false, holy: false, practice: null };

export function reminderPrefs(): ReminderPrefs {
  try {
    return { ...DEFAULT, ...(JSON.parse(kv.getItem(KEY) ?? '{}') as Partial<ReminderPrefs>) };
  } catch {
    return { ...DEFAULT };
  }
}

export async function setReminderPrefs(p: Partial<ReminderPrefs>): Promise<boolean> {
  const next = { ...reminderPrefs(), ...p, asked: true };
  if ((next.holy || next.practice) && !(await askPermission())) {
    next.holy = false;
    next.practice = null;
    kv.setItem(KEY, JSON.stringify(next));
    await reschedule();
    return false;
  }
  kv.setItem(KEY, JSON.stringify(next));
  track('reminders', { holy: next.holy, practice: next.practice ?? 'off' });
  await reschedule();
  return true;
}

async function askPermission(): Promise<boolean> {
  try {
    const cur = await Notifications.getPermissionsAsync();
    if (cur.granted) return true;
    if (!cur.canAskAgain) return false;
    const r = await Notifications.requestPermissionsAsync();
    return r.granted;
  } catch {
    return false;
  }
}

const at = (d: Date, hh: number, mm: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), hh, mm);

/** Lên lịch lại toàn bộ (gọi khi mở app và khi đổi cài đặt). */
export async function reschedule(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    const p = reminderPrefs();
    if (!p.holy && !p.practice) return;
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('nhac-le', { name: 'Nhắc rằm, ngày lễ, giờ công phu', importance: Notifications.AndroidImportance.DEFAULT });
    }
    const now = new Date();
    const holyDays = new Set<string>();
    let count = 0;
    if (p.holy) {
      for (const h of upcomingHolyDays(now, 60)) {
        const when = at(h.date, 6, 30);
        holyDays.add(when.toDateString());
        if (when <= now) continue;
        const ev = EVENTS.find((e) => e.from[0] === h.lunar.month && e.from[1] === h.lunar.day && !h.lunar.leap);
        await Notifications.scheduleNotificationAsync({
          content: {
            title: h.name === 'Rằm' || h.name === 'Mùng một' ? `🪷 Hôm nay là ${h.name.toLowerCase()}` : `🪷 Hôm nay: ${h.name}`,
            body: ev ? ev.greeting : 'Mời bạn ghé chùa thắp nén hương, lắng lòng đôi phút.',
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when, channelId: 'nhac-le' },
        });
        if (++count >= 40) break;
      }
    }
    if (p.practice) {
      const [hh, mm] = p.practice.split(':').map(Number);
      // nhắc công phu theo từng ngày (bỏ ngày lễ đã có nhắc) ⇒ tổng ≤ 60
      for (let i = 0; i < 60 && count < 60; i++) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
        const when = at(d, hh, mm);
        if (when <= now || holyDays.has(when.toDateString())) continue;
        await Notifications.scheduleNotificationAsync({
          content: { title: '🔔 Giờ công phu', body: teachingFor(Math.floor(when.getTime() / 86400000)) },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when, channelId: 'nhac-le' },
        });
        count++;
      }
    }
  } catch {
    // máy không hỗ trợ / bị từ chối: bỏ qua
  }
}
