import { View } from 'react-native';

/**
 * Icon tượng vẽ bằng View (không emoji / ảnh), cùng cỡ 28 với các icon emoji khác:
 * - buddha: Phật ngồi kiết già (nhục kế, đầu, vai, lòng, tòa sen) + hào quang
 * - guanyin: Quan Âm đứng, khăn trùm đầu, tay nâng bình
 * - ksitigarbha: Địa Tạng đứng, đầu tròn, tay cầm tích trượng có khoen
 */
export function StatueIcon({ kind, color = '#e8bd62', size = 28 }: { kind: 'buddha' | 'guanyin' | 'ksitigarbha'; color?: string; size?: number }) {
  const k = size / 28;
  const halo = (top: number) => (
    <View style={{ position: 'absolute', top: top * k, width: 14 * k, height: 14 * k, borderRadius: 7 * k, borderWidth: 1.5 * k, borderColor: color, opacity: 0.7 }} />
  );
  if (kind === 'buddha') {
    return (
      <View style={{ width: size, height: size, alignItems: 'center' }}>
        {halo(1)}
        <View style={{ marginTop: 1 * k, width: 4 * k, height: 3 * k, borderTopLeftRadius: 2 * k, borderTopRightRadius: 2 * k, backgroundColor: color }} />
        <View style={{ width: 8 * k, height: 8 * k, borderRadius: 4 * k, backgroundColor: color }} />
        <View style={{ marginTop: 0.5 * k, width: 12 * k, height: 7 * k, borderTopLeftRadius: 5 * k, borderTopRightRadius: 5 * k, backgroundColor: color }} />
        <View style={{ width: 20 * k, height: 5 * k, borderRadius: 3 * k, backgroundColor: color }} />
        <View style={{ marginTop: 0.5 * k, width: 22 * k, height: 3 * k, borderBottomLeftRadius: 8 * k, borderBottomRightRadius: 8 * k, backgroundColor: color, opacity: 0.75 }} />
      </View>
    );
  }
  const staff = kind === 'ksitigarbha';
  return (
    <View style={{ width: size, height: size, alignItems: 'center' }}>
      {halo(0)}
      {/* đầu: Quan Âm có khăn trùm nhọn, Địa Tạng đầu tròn */}
      <View style={{ marginTop: 2 * k, width: 7 * k, height: 8 * k, borderTopLeftRadius: staff ? 3.5 * k : 4 * k, borderTopRightRadius: staff ? 3.5 * k : 4 * k, borderBottomLeftRadius: 3 * k, borderBottomRightRadius: 3 * k, backgroundColor: color }} />
      {/* áo dài xòe nhẹ */}
      <View style={{ marginTop: 0.5 * k, width: 0, height: 0, borderLeftWidth: 6 * k, borderRightWidth: 6 * k, borderBottomWidth: 16 * k, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: color }} />
      {staff ? (
        <>
          <View style={{ position: 'absolute', right: 4 * k, top: 4 * k, width: 1.6 * k, height: 23 * k, backgroundColor: color }} />
          <View style={{ position: 'absolute', right: 1.8 * k, top: 1 * k, width: 6 * k, height: 6 * k, borderRadius: 3 * k, borderWidth: 1.3 * k, borderColor: color }} />
        </>
      ) : (
        <View style={{ position: 'absolute', left: 6 * k, top: 11 * k, width: 4 * k, height: 6 * k, borderRadius: 2 * k, backgroundColor: color }} />
      )}
    </View>
  );
}
