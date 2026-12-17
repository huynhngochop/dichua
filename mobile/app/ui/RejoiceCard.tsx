import { Modal, Share, StyleSheet, Text, View } from 'react-native';
import { teachingFor } from '../../../src/data/teachings';
import { track } from '../lib/telemetry';
import { C } from '../theme';
import { Btn, k } from './kit';

/**
 * Màn "Tùy hỷ" khi kết thúc một lần viếng: khép lại trải nghiệm bằng một khoảnh khắc đẹp
 * (việc lành vừa làm, một lời nhắc trong ngày) và cho chia sẻ — không khoe điểm, không bảng xếp hạng.
 */
export function RejoiceCard({ open, temple, deeds, first, onClose }: { open: boolean; temple: string; deeds: string[]; first?: boolean; onClose: () => void }) {
  const teaching = teachingFor(Math.floor(Date.now() / 86400000));
  const list = deeds.slice(0, 4);
  const share = () => {
    track('rejoice_share');
    const lines = [`🙏 Hôm nay con viếng ${temple}`, ...list.map((d) => `• ${d}`), '', `“${teaching}”`, '— app Đi Chùa'];
    void Share.share({ message: lines.join('\n') }).catch(() => {});
  };
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.back}>
        <View style={s.card} accessibilityViewIsModal>
          <Text style={s.lotus}>🪷</Text>
          <Text style={s.title} accessibilityRole="header">{first ? 'Lần viếng đầu tiên trọn vẹn' : 'Tùy hỷ công đức'}</Text>
          <Text style={[k.muted, { textAlign: 'center' }]}>{temple}</Text>
          {list.length ? (
            <View style={s.deeds}>
              {list.map((d, i) => (
                <Text key={i} style={k.body}>{`• ${d}`}</Text>
              ))}
            </View>
          ) : null}
          <Text style={s.quote}>{`“${teaching}”`}</Text>
          {first ? <Text style={[k.muted, { textAlign: 'center' }]}>Mỗi ngày có 3 việc lành gợi ý trong tab Việc lành. Rằm, mùng một app sẽ nhắc bạn.</Text> : null}
          <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
            <View style={{ flex: 1 }}>
              <Btn label="Chia sẻ" kind="ghost" onPress={share} />
            </View>
            <View style={{ flex: 1 }}>
              <Btn label="Xong" onPress={onClose} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(0,0,0,0.62)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { backgroundColor: C.panel, borderRadius: 20, borderWidth: 1, borderColor: C.gold, padding: 20, gap: 10, alignItems: 'center', width: '100%', maxWidth: 400 },
  lotus: { fontSize: 46 },
  title: { color: C.gold, fontSize: 20, fontWeight: '800', textAlign: 'center' },
  deeds: { alignSelf: 'stretch', gap: 4, padding: 12, borderRadius: 14, backgroundColor: C.panel2 },
  quote: { color: C.ink, fontSize: 16, lineHeight: 24, fontStyle: 'italic', textAlign: 'center', marginVertical: 4 },
});
