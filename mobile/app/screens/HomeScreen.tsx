import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { DEMO_SECTS, DEMO_TEMPLES } from '../../../src/data/demo';
import type { Sect, Temple } from '../../../src/types';
import { C, TOUCH } from '../theme';
import { AdBanner } from '../ui/AdBanner';

const SIZE_LABEL: Record<1 | 2 | 3, string> = { 1: 'Am · tiểu tự', 2: 'Trung tự', 3: 'Đại tự' };

/** Chọn tông rồi chọn chùa (dữ liệu mẫu; nối Supabase ở bước sau). */
export function HomeScreen({ onOpen, insets }: { onOpen: (t: Temple, s: Sect) => void; insets: { top: number; bottom: number } }) {
  const [sectId, setSectId] = useState(DEMO_SECTS[0]?.id ?? '');
  const sect = DEMO_SECTS.find((s) => s.id === sectId) ?? DEMO_SECTS[0];
  const temples = useMemo(() => DEMO_TEMPLES.filter((t) => t.sect_id === sectId).sort((a, b) => b.size - a.size), [sectId]);

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <Text style={s.h1} accessibilityRole="header">Đi Chùa</Text>
      <Text style={s.sub}>Chọn tông phái rồi chọn ngôi chùa để vào viếng</Text>
      <FlatList
        horizontal
        data={DEMO_SECTS}
        keyExtractor={(x) => x.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.chips}
        style={s.chipRow}
        renderItem={({ item }) => {
          const on = item.id === sectId;
          return (
            <Pressable onPress={() => setSectId(item.id)} style={[s.chip, on && s.chipOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
              <Text style={[s.chipT, on && s.chipTOn]}>{item.name}</Text>
            </Pressable>
          );
        }}
      />
      {sect ? <Text style={s.desc}>{sect.short_desc}</Text> : null}
      <FlatList
        data={temples}
        keyExtractor={(x) => x.id}
        contentContainerStyle={s.list}
        renderItem={({ item }) => (
          <Pressable onPress={() => sect && onOpen(item, sect)} style={({ pressed }) => [s.card, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={`Vào ${item.name}`}>
            <View style={{ flex: 1 }}>
              <Text style={s.cardT}>{item.name}</Text>
              <Text style={s.cardM}>{SIZE_LABEL[item.size]} · {item.province}</Text>
            </View>
            <Text style={s.go}>Vào chùa</Text>
          </Pressable>
        )}
      />
      <AdBanner bottomInset={insets.bottom} />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  h1: { color: C.gold, fontSize: 30, fontWeight: '700', paddingHorizontal: 20, paddingTop: 12, fontFamily: 'serif' },
  sub: { color: C.muted, fontSize: 14, paddingHorizontal: 20, marginTop: 4 },
  chipRow: { flexGrow: 0, marginTop: 14 },
  chips: { paddingHorizontal: 16, gap: 8 },
  chip: { minHeight: TOUCH, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: C.line, backgroundColor: C.panel, justifyContent: 'center' },
  chipOn: { backgroundColor: C.gold, borderColor: C.gold },
  chipT: { color: C.ink, fontWeight: '600' },
  chipTOn: { color: '#17110d' },
  desc: { color: C.muted, fontSize: 13, paddingHorizontal: 20, marginTop: 10 },
  list: { padding: 16, gap: 10 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 16, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line, minHeight: 72 },
  cardT: { color: C.ink, fontSize: 17, fontWeight: '700' },
  cardM: { color: C.muted, fontSize: 13, marginTop: 2 },
  go: { color: C.gold, fontWeight: '700' },
});
