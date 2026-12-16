import { Platform } from 'react-native';
import { FlexWidget, TextWidget, requestWidgetUpdate, type WidgetTaskHandlerProps } from 'react-native-android-widget';
import { dailyQuests } from '../../../src/data/quests';
import { toLunar, upcomingHolyDays } from '../../../src/lib/lunar';
import { doneToday, passport } from '../../../src/lib/progress';
import { today } from '../../../src/lib/shop';
import { kv } from '../lib/storage';

/**
 * Widget màn hình chính (Android): âm lịch hôm nay, ngày rằm/mùng một sắp tới, việc lành hôm nay và chuỗi ngày.
 * Chỉ đọc dữ liệu trên máy (không gọi mạng) ⇒ vẽ nhanh, chạy được cả khi app đóng (headless JS).
 * Chuỗi ngày lấy từ ảnh chụp app ghi lại mỗi lần nhận thưởng (`dichua:widget`).
 */
export const WIDGET_NAME = 'DiChua';
const SNAP = 'dichua:widget';
const GOLD = '#e0b158';
const INK = '#f3e6cf';
const MUTED = '#b9a68a';

interface Snapshot {
  streak: number;
}

export function DiChuaWidget() {
  const now = new Date();
  const l = toLunar(now.getDate(), now.getMonth() + 1, now.getFullYear());
  const next = upcomingHolyDays(now, 40)[0];
  const days = next ? Math.round((new Date(next.date.getFullYear(), next.date.getMonth(), next.date.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000) : -1;
  const picks = dailyQuests(today());
  const done = doneToday().filter((q) => picks.includes(q)).length;
  let snap: Snapshot = { streak: 0 };
  try {
    snap = { ...snap, ...(JSON.parse(kv.getItem(SNAP) ?? '{}') as Snapshot) };
  } catch {
    // ảnh chụp hỏng: hiện 0
  }
  const holy = next ? (days === 0 ? `Hôm nay ${next.name.toLowerCase()}` : `${next.name}: còn ${days} ngày`) : '';
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: '#1a120d', borderRadius: 18, padding: 12, flexDirection: 'column', justifyContent: 'space-between' }}
    >
      <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent' }}>
        <TextWidget text="🪷 Đi Chùa" style={{ fontSize: 15, color: GOLD, fontWeight: 'bold' }} />
        <TextWidget text={`${l.day}/${l.month} âm lịch`} style={{ fontSize: 13, color: MUTED }} />
      </FlexWidget>
      <TextWidget text={holy} style={{ fontSize: 14, color: INK }} />
      <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent' }}>
        <TextWidget text={done >= picks.length ? '✓ Đủ việc lành hôm nay' : `Việc lành: ${done}/${picks.length}`} style={{ fontSize: 13, color: done >= picks.length ? GOLD : INK }} />
        <TextWidget text={snap.streak > 0 ? `🔥 ${snap.streak} ngày` : `${passport().length} dấu chùa`} style={{ fontSize: 13, color: MUTED }} />
      </FlexWidget>
    </FlexWidget>
  );
}

export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED':
      props.renderWidget(<DiChuaWidget />);
      break;
    default:
      break;
  }
}

/** Ghi ảnh chụp (chuỗi ngày) và vẽ lại widget — gọi sau khi nhận thưởng và khi app vào nền. */
export function refreshWidget(streak?: number): void {
  if (Platform.OS !== 'android') return;
  if (streak !== undefined) kv.setItem(SNAP, JSON.stringify({ streak } satisfies Snapshot));
  void requestWidgetUpdate({ widgetName: WIDGET_NAME, renderWidget: () => <DiChuaWidget /> }).catch(() => {});
}
