import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { C } from '../theme';
import { Btn } from './kit';

const STEPS: { icon: string; title: string; body: string }[] = [
  { icon: '👆', title: 'Chạm để đi', body: 'Chạm lên nền sân hay nền điện, nhân vật sẽ đi tới chỗ đó. Kéo một ngón để xoay nhìn quanh.' },
  { icon: '🚪', title: 'Chạm cửa để vào điện', body: 'Chạm vào cánh cửa chánh điện (hoặc nút Chánh điện ở dải trên) để bước vào, thấy toàn cảnh bàn Phật.' },
  { icon: '🪷', title: 'Chạm bồ đoàn để ngồi', body: 'Trong điện, chạm một bồ đoàn trống: nhân vật tới ngồi và hiện bảng thiền.' },
  { icon: '🕯️', title: 'Nơi đến ở trên, việc làm ở dưới', body: 'Dải trên đưa bạn tới cổng, sân, bàn Phật… Dải dưới là việc làm ở chỗ bạn đứng, việc khác nằm trong nút Thêm. Nút ◉ trên cùng ẩn / hiện các nút cho thoáng.' },
];

/** Hướng dẫn lần đầu vào chùa (4 bước, bỏ qua được). */
export function CoachMarks({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const s = STEPS[i];
  const last = i === STEPS.length - 1;
  return (
    <View style={st.wrap} accessibilityViewIsModal>
      <View style={st.card} accessibilityLiveRegion="polite">
        <Text style={st.icon}>{s.icon}</Text>
        <Text style={st.title} accessibilityRole="header">{s.title}</Text>
        <Text style={st.body}>{s.body}</Text>
        <View style={st.dots}>
          {STEPS.map((_, k) => (
            <View key={k} style={[st.dot, k === i && st.dotOn]} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
          <Pressable onPress={onDone} style={st.skip} accessibilityRole="button" accessibilityLabel="Bỏ qua hướng dẫn">
            <Text style={{ color: C.muted, fontWeight: '700' }}>Bỏ qua</Text>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Btn label={last ? 'Bắt đầu' : 'Tiếp'} onPress={() => (last ? onDone() : setI(i + 1))} />
          </View>
        </View>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { ...StyleSheet.absoluteFillObject, backgroundColor: '#000a', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { alignSelf: 'stretch', alignItems: 'center', gap: 10, padding: 18, borderRadius: 18, backgroundColor: C.panel, borderWidth: 1, borderColor: C.gold },
  icon: { fontSize: 40 },
  title: { color: C.gold, fontSize: 18, fontWeight: '800' },
  body: { color: C.ink, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  dots: { flexDirection: 'row', gap: 6, marginVertical: 4 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.line },
  dotOn: { width: 18, backgroundColor: C.gold },
  skip: { paddingHorizontal: 14, justifyContent: 'center', minHeight: 44 },
});
