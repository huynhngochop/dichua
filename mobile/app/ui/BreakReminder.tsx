import { useEffect, useRef, useState } from 'react';
import { AppState, Modal, StyleSheet, Text, View } from 'react-native';
import { config } from '../../../src/lib/config';
import { track } from '../lib/telemetry';
import { C } from '../theme';
import { Btn, k } from './kit';

/**
 * Nhắc nghỉ nhẹ nhàng sau `breakMinutes` phút dùng liên tục (mặc định 60, đặt từ xa trong app_config).
 * Hợp tinh thần app (không giữ người dùng bằng mọi giá) và với giới hạn giờ chơi của Nghị định 147/2024.
 * App vào nền quá 5 phút ⇒ tính lại từ đầu.
 */
export function BreakReminder() {
  const [open, setOpen] = useState(false);
  const used = useRef(0); // phút đã dùng liên tục
  const away = useRef(0);
  useEffect(() => {
    const id = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      used.current++;
      const lim = config().breakMinutes;
      if (lim > 0 && used.current >= lim) {
        used.current = 0;
        setOpen(true);
        track('break_shown', { minutes: lim });
      }
    }, 60000);
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') away.current = Date.now();
      else if (away.current && Date.now() - away.current > 5 * 60000) used.current = 0;
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, []);
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={s.back}>
        <View style={s.card} accessibilityRole="alert">
          <Text style={s.lotus}>🪷</Text>
          <Text style={s.title}>Nghỉ một chút nhé</Text>
          <Text style={[k.body, { textAlign: 'center' }]}>
            {`Bạn đã ở cùng chùa ${config().breakMinutes} phút. Rời mắt khỏi màn hình, uống ngụm nước, hít thở ba hơi thật chậm.`}
          </Text>
          <Btn label="Con xin nghỉ" onPress={() => setOpen(false)} style={{ alignSelf: 'stretch', marginTop: 8 }} />
          <Btn label="Tiếp tục" kind="ghost" small onPress={() => setOpen(false)} />
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: C.panel, borderRadius: 18, borderWidth: 1, borderColor: C.line, padding: 20, gap: 10, alignItems: 'center', maxWidth: 380, width: '100%' },
  lotus: { fontSize: 40 },
  title: { color: C.gold, fontSize: 19, fontWeight: '700' },
});
