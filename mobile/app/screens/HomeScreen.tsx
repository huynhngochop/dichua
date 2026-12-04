import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { getSects, getTemplesBySect } from '../../../src/lib/api';
import { holyName, toLunar, yearName } from '../../../src/lib/lunar';
import { passport } from '../../../src/lib/progress';
import type { Sect, Temple } from '../../../src/types';
import { useBalance } from '../state';
import { C } from '../theme';
import { Balance, Btn, Card, Chip, ChipRow, Header, k } from '../ui/kit';

const SIZE_LABEL: Record<1 | 2 | 3, string> = { 1: 'Am · tiểu tự', 2: 'Trung tự', 3: 'Đại tự' };

/** Tab Chùa: hôm nay âm lịch, lối tắt tụng kinh / thiền, chọn tông rồi chọn chùa. */
export function HomeScreen({ sectStyle, onOpen, onChant, onMeditate, top }: {
  sectStyle: string;
  onOpen: (t: Temple, s: Sect) => void;
  onChant: () => void;
  onMeditate: () => void;
  top: number;
}) {
  const balance = useBalance();
  const [sects, setSects] = useState<Sect[]>([]);
  const [sectId, setSectId] = useState('');
  const [list, setList] = useState<Temple[] | null>(null);
  const [failed, setFailed] = useState(false);
  const sect = sects.find((s) => s.id === sectId);

  useEffect(() => {
    void getSects()
      .then((all) => {
        setSects(all);
        setSectId((all.find((s) => s.style === sectStyle) ?? all[0])?.id ?? '');
      })
      .catch(() => setFailed(true));
  }, []);
  useEffect(() => {
    if (!sectId) return;
    setList(null);
    void getTemplesBySect(sectId)
      .then(setList)
      .catch(() => setFailed(true));
  }, [sectId]);
  const temples = useMemo(() => [...(list ?? [])].sort((a, b) => b.size - a.size), [list]);
  const stamps = useMemo(() => new Set(passport().map((p) => p.templeId)), [list]);

  const now = new Date();
  const l = toLunar(now.getDate(), now.getMonth() + 1, now.getFullYear());
  const holy = holyName(l);

  const head = (
    <View>
      <Card style={s.today}>
        <Text style={s.lunar}>{`${l.day}/${l.month}${l.leap ? ' nhuận' : ''} âm lịch · năm ${yearName(l.year)}`}</Text>
        <Text style={k.body}>{holy ? `Hôm nay là ${holy}. Ngày lành để đi chùa.` : 'Một ngày an lành để viếng chùa, thắp nén hương.'}</Text>
        <View style={s.quick}>
          <Btn label="Tụng kinh" kind="red" small onPress={onChant} style={{ flex: 1 }} />
          <Btn label="Ngồi thiền" kind="red" small onPress={onMeditate} style={{ flex: 1 }} />
        </View>
      </Card>
      <Text style={s.label}>Tông phái</Text>
      <ChipRow>
        {sects.map((x) => <Chip key={x.id} label={x.name} on={x.id === sectId} onPress={() => setSectId(x.id)} />)}
      </ChipRow>
      {sect ? <Text style={[k.muted, { paddingHorizontal: 16, marginTop: 8 }]}>{sect.short_desc}</Text> : null}
      {failed ? <Text style={[k.body, { paddingHorizontal: 16, marginTop: 12 }]}>Không tải được danh sách chùa. Kiểm tra mạng rồi mở lại app.</Text> : null}
      {!list && !failed ? <ActivityIndicator color={C.gold} style={{ marginTop: 16 }} /> : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Đi Chùa" sub="Chọn ngôi chùa để vào viếng" top={top} right={<Balance value={balance} />} />
      <FlatList
        data={temples}
        keyExtractor={(x) => x.id}
        ListHeaderComponent={head}
        ListHeaderComponentStyle={{ marginBottom: 12 }}
        contentContainerStyle={{ paddingBottom: 16 }}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        renderItem={({ item }) => (
          <Pressable onPress={() => sect && onOpen(item, sect)} style={({ pressed }) => [s.card, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={`Vào ${item.name}${stamps.has(item.id) ? ', đã có dấu hộ chiếu' : ''}`}>
            <View style={{ flex: 1 }}>
              <Text style={s.cardT}>{item.name}</Text>
              <Text style={k.muted}>{SIZE_LABEL[item.size]} · {item.province}</Text>
            </View>
            {stamps.has(item.id) ? <Text style={s.stamp}>Đã viếng</Text> : null}
            <Text style={s.go}>›</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const s = StyleSheet.create({
  today: { marginHorizontal: 16, gap: 6 },
  lunar: { color: C.gold, fontWeight: '700', fontSize: 15 },
  quick: { flexDirection: 'row', gap: 10, marginTop: 8 },
  label: { color: C.ink, fontWeight: '700', fontSize: 16, paddingHorizontal: 16, marginTop: 18, marginBottom: 8 },
  card: { marginHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16, borderRadius: 16, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line, minHeight: 72 },
  cardT: { color: C.ink, fontSize: 17, fontWeight: '700' },
  stamp: { color: '#f2a6b8', fontSize: 12, fontWeight: '700', borderWidth: 1, borderColor: '#f2a6b8', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2, transform: [{ rotate: '-6deg' }] },
  go: { color: C.gold, fontSize: 28 },
});
