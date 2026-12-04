import { StyleSheet, Text, View } from 'react-native';
import { C } from '../theme';

/**
 * Chỗ đặt banner AdMob (quy tắc chung của mọi app):
 * - Cố định, không cuộn theo nội dung.
 * - Màn có menu dưới: nằm ngay trên menu. Màn không có menu (như trong chùa): sát đáy màn hình.
 * Bản này giữ chỗ 56pt; gắn react-native-google-mobile-ads khi có ad unit của app Đi Chùa.
 */
export function AdBanner({ bottomInset }: { bottomInset: number }) {
  return (
    <View style={[s.wrap, { paddingBottom: bottomInset }]} accessibilityRole="none">
      <View style={s.box}>
        <Text style={s.t}>Banner quảng cáo</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { backgroundColor: C.bg },
  box: { height: 56, marginHorizontal: 8, marginVertical: 4, borderWidth: 1, borderStyle: 'dashed', borderColor: '#5a4636', borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  t: { color: '#b8a58a', fontSize: 12 },
});
