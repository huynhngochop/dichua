import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AMBIENT, RECORDINGS } from '../../../src/data/recordings';
import { C } from '../theme';
import { AdBanner } from '../ui/AdBanner';
import { Card, Header, Section, k } from '../ui/kit';

/** Nguồn và giấy phép của mọi nội dung không tự làm. */
export function SourcesScreen({ onClose, insets }: { onClose: () => void; insets: { top: number; bottom: number } }) {
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Nguồn & giấy phép" onBack={onClose} top={insets.top} />
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <Card style={{ marginHorizontal: 16, gap: 8 }}>
          <Text style={k.body}>Tự làm trong app (không dùng file của bên ngoài):</Text>
          <Text style={k.muted}>• Chùa, tượng Phật, Bồ Tát, nhân vật: dựng 3D bằng code. Tên chùa và kiến trúc là hư cấu, không mô phỏng ngôi chùa có thật nào.</Text>
          <Text style={k.muted}>• Liên Hoa là điểm tích trong app: không phải tiền, không quy đổi ra tiền, không chuyển cho chùa hay tổ chức nào.</Text>
          <Text style={k.muted}>• Tiếng chuông, mõ, trống, nhạc thiền: tổng hợp bằng code ngay trên máy.</Text>
          <Text style={k.muted}>• Kinh văn: bản Hán Việt cổ, tiếng Pali và chân ngôn — không dùng bản dịch hiện đại có bản quyền.</Text>
          <Text style={k.muted}>• Âm lịch: tính theo thuật toán thiên văn của Hồ Ngọc Đức.</Text>
        </Card>
        <Section title="Bản ghi tụng theo">
          <List items={RECORDINGS} />
        </Section>
        <Section title="Âm thanh thiền">
          <List items={AMBIENT} />
        </Section>
      </ScrollView>
      <AdBanner bottomInset={insets.bottom} />
    </View>
  );
}

function List({ items }: { items: typeof RECORDINGS }) {
  return (
    <View style={{ gap: 10, paddingHorizontal: 16 }}>
      {items.map((r) => (
        <Pressable key={r.id} onPress={() => void Linking.openURL(r.source)} style={s.row} accessibilityRole="link" accessibilityLabel={`${r.title}, ${r.author}, giấy phép ${r.license}. Mở trang nguồn`}>
          <Text style={s.t}>{r.title}</Text>
          <Text style={k.muted}>{`Tác giả: ${r.author}`}</Text>
          <Text style={s.lic}>{`Giấy phép: ${r.license}`}</Text>
          <Text style={s.url} numberOfLines={1}>{r.source}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  row: { padding: 12, borderRadius: 14, borderWidth: 1, borderColor: C.line, backgroundColor: C.panel, gap: 3 },
  t: { color: C.ink, fontWeight: '700', fontSize: 15 },
  lic: { color: C.gold, fontSize: 13 },
  url: { color: C.gold, fontSize: 12, textDecorationLine: 'underline' },
});
