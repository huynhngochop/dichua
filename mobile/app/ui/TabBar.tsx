import { Pressable, StyleSheet, Text, View } from 'react-native';
import { C } from '../theme';

export type Tab = 'chua' | 'nhiemvu' | 'cuahang' | 'canhan';

const TABS: { id: Tab; label: string; glyph: string }[] = [
  { id: 'chua', label: 'Chùa', glyph: 'map' },
  { id: 'nhiemvu', label: 'Việc lành', glyph: '✦' },
  { id: 'cuahang', label: 'Cửa hàng', glyph: '❀' },
  { id: 'canhan', label: 'Cá nhân', glyph: 'person' },
];

/** Menu dưới. Banner quảng cáo đặt ngay phía trên menu này (xem App.tsx). */
export function TabBar({ tab, onTab, bottom, badge }: { tab: Tab; onTab: (t: Tab) => void; bottom: number; badge?: Partial<Record<Tab, number>> }) {
  return (
    <View style={[s.bar, { paddingBottom: bottom }]} accessibilityRole="tablist">
      {TABS.map((t) => {
        const on = t.id === tab;
        const n = badge?.[t.id] ?? 0;
        return (
          <Pressable key={t.id} onPress={() => onTab(t.id)} style={s.item} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={n ? `${t.label}, ${n} việc chờ nhận thưởng` : t.label}>
            {t.glyph === 'map' ? <MapIcon c={on ? C.gold : C.muted} /> : t.glyph === 'person' ? <PersonIcon c={on ? C.gold : C.muted} /> : <Text style={[s.g, on && { color: C.gold }]}>{t.glyph}</Text>}
            <Text style={[s.l, on && { color: C.gold }]}>{t.label}</Text>
            {n ? (
              <View style={s.badge}>
                <Text style={s.badgeT}>{n}</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Icon bản đồ gấp 3 tấm + ghim (vẽ bằng View để đổi màu theo trạng thái, không dùng ảnh). */
function MapIcon({ c }: { c: string }) {
  return (
    <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ flexDirection: 'row', width: 22, height: 17 }}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ flex: 1, borderWidth: 1.8, borderColor: c, marginLeft: i ? -1.8 : 0, transform: [{ skewY: i % 2 ? '-12deg' : '12deg' }] }} />
        ))}
      </View>
      <View style={{ position: 'absolute', top: 0, right: 1, width: 9, height: 9, borderRadius: 5, backgroundColor: c, borderWidth: 2, borderColor: '#0d0907' }} />
    </View>
  );
}

/** Icon người: đầu tròn + vai. */
function PersonIcon({ c }: { c: string }) {
  return (
    <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'flex-end' }}>
      <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c, marginBottom: 2 }} />
      <View style={{ width: 18, height: 9, borderTopLeftRadius: 9, borderTopRightRadius: 9, backgroundColor: c }} />
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: '#0d0907', borderTopWidth: 1, borderTopColor: C.line },
  item: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 2 },
  g: { color: C.muted, fontSize: 20 },
  l: { color: C.muted, fontSize: 12, fontWeight: '600' },
  badge: { position: 'absolute', top: 6, right: '26%', minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  badgeT: { color: '#fff', fontSize: 11, fontWeight: '700' },
});
