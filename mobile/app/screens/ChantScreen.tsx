import { useState } from 'react';
import { View } from 'react-native';
import { C } from '../theme';
import { AdBanner } from '../ui/AdBanner';
import { ChantPanel } from '../ui/ChantPanel';

/** Lối tắt tụng kinh từ bản đồ / nhiệm vụ: cùng bảng tụng như trong chùa, chiếm cả màn. Không có menu dưới ⇒ banner sát đáy. */
export function ChantScreen({ sect, onClose, insets }: { sect: string; onClose: () => void; insets: { top: number; bottom: number } }) {
  const [active, setActive] = useState(false);
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top + 6 }}>
      <ChantPanel sect={sect} onClose={onClose} onActive={setActive} style={{ flex: 1, borderTopLeftRadius: 0, borderTopRightRadius: 0, borderWidth: 0 }} />
      {/* đang tụng: không quảng cáo */}
      {active ? <View style={{ height: insets.bottom }} /> : <AdBanner bottomInset={insets.bottom} />}
    </View>
  );
}
