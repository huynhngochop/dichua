import { useState, type ComponentType } from 'react';
import { Pressable, Text, View } from 'react-native';
import { applyFontScale, setBigText, textSizeChosen } from './lib/fontScale';

/**
 * Màn đầu tiên của lần cài mới: chọn cỡ chữ (người lớn tuổi là nhóm dùng chính).
 * App và mọi màn hình chỉ được nạp SAU khi chọn, để hệ số chữ áp được cho mọi kiểu chữ mà không cần mở lại app.
 * Màn này cố ý không dùng theme/kit (để không tạo StyleSheet trước khi áp hệ số).
 */
const BG = '#120c09';
const GOLD = '#e0b158';
const INK = '#f3e6cf';

export function TextSizeGate() {
  const [ready, setReady] = useState(textSizeChosen());
  if (ready) {
    // nạp lười: module App (và mọi StyleSheet của nó) được tạo sau khi đã áp hệ số chữ
    const App = (require('../App') as { default: ComponentType }).default;
    return <App />;
  }
  const pick = (big: boolean) => {
    setBigText(big);
    applyFontScale();
    setReady(true);
  };
  return (
    <View style={{ flex: 1, backgroundColor: BG, justifyContent: 'center', padding: 24, gap: 16 }}>
      <Text style={{ color: GOLD, fontSize: 30, textAlign: 'center' }} accessibilityElementsHidden>❀</Text>
      <Text style={{ color: INK, fontSize: 22, fontWeight: '700', textAlign: 'center' }} accessibilityRole="header">Chọn cỡ chữ dễ đọc</Text>
      <Text style={{ color: '#c9b79c', fontSize: 15, textAlign: 'center', marginBottom: 8 }}>Đổi lại được trong mục Cá nhân.</Text>
      <Choice label="Chữ vừa" sample="Nam mô A Di Đà Phật" size={16} onPress={() => pick(false)} />
      <Choice label="Chữ lớn" sample="Nam mô A Di Đà Phật" size={20} onPress={() => pick(true)} />
    </View>
  );
}

function Choice({ label, sample, size, onPress }: { label: string; sample: string; size: number; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ minHeight: 72, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: GOLD, backgroundColor: pressed ? '#2a1d14' : '#1d140e', gap: 4 })}
    >
      <Text style={{ color: GOLD, fontSize: size, fontWeight: '700' }}>{label}</Text>
      <Text style={{ color: INK, fontSize: size }}>{sample}</Text>
    </Pressable>
  );
}
