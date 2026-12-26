import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { C, TOUCH } from '../theme';
import { setToastHost } from '../state';

/** Bộ thành phần giao diện dùng chung — giữ cùng một nhịp chữ, màu, vùng chạm 44pt. */

export function Btn({ label, onPress, kind = 'gold', small, disabled, style, a11y }: {
  label: string;
  onPress: () => void;
  kind?: 'gold' | 'red' | 'ghost';
  small?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  a11y?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={small ? 5 : 0}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [k.btn, small && k.btnS, kind === 'red' && k.btnRed, kind === 'ghost' && k.btnGhost, disabled && { opacity: 0.45 }, pressed && { opacity: 0.8 }, style]}
    >
      <Text style={[k.btnT, kind !== 'gold' && { color: C.ink }, small && { fontSize: 14 }]}>{label}</Text>
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[k.card, style]}>{children}</View>;
}

export function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={4} style={[k.chip, on && k.chipOn]} accessibilityRole="button" accessibilityState={{ selected: !!on }}>
      <Text style={[k.chipT, on && { color: '#17110d' }]}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }} style={{ flexGrow: 0 }}>
      {children}
    </ScrollView>
  );
}

export function Balance({ value }: { value: number }) {
  return (
    <View style={k.bal} accessibilityLabel={`${value} điểm Liên Hoa`}>
      <Text style={k.balIc}>❀</Text>
      <Text style={k.balT}>{value.toLocaleString('vi-VN')}</Text>
    </View>
  );
}

export function Header({ title, sub, onBack, right, top }: { title: string; sub?: string; onBack?: () => void; right?: ReactNode; top: number }) {
  return (
    <View style={[k.head, { paddingTop: top + 8 }]}>
      {onBack ? (
        <Pressable onPress={onBack} style={k.back} accessibilityRole="button" accessibilityLabel="Quay lại">
          <Text style={k.backT}>‹</Text>
        </Pressable>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={k.h1} accessibilityRole="header" numberOfLines={1}>{title}</Text>
        {sub ? <Text style={k.sub} numberOfLines={1}>{sub}</Text> : null}
      </View>
      {right}
    </View>
  );
}

export function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <View style={{ marginTop: 18 }}>
      <View style={k.secHead}>
        <Text style={k.secT} accessibilityRole="header">{title}</Text>
        {action}
      </View>
      {children}
    </View>
  );
}

/** Bảng trượt từ dưới lên (chọn lễ vật, số điểm…). */
export function Sheet({ open, onClose, title, children, bottom }: { open: boolean; onClose: () => void; title: string; children: ReactNode; bottom: number }) {
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={k.scrim} onPress={onClose} accessibilityLabel="Đóng" />
      <View style={[k.sheet, { paddingBottom: bottom + 16 }]}>
        <View style={k.sheetHead}>
          <Text style={k.sheetT} accessibilityRole="header">{title}</Text>
          <Pressable onPress={onClose} style={k.close} accessibilityRole="button" accessibilityLabel="Đóng">
            <Text style={{ color: C.ink, fontSize: 22 }}>×</Text>
          </Pressable>
        </View>
        {children}
      </View>
    </Modal>
  );
}

/** Nơi hiện toast — đặt 1 lần ở gốc app. */
export function ToastHost() {
  const [msg, setMsg] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    setToastHost((m) => {
      setMsg(m);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setMsg(''), 2600);
    });
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);
  if (!msg) return null;
  return (
    <View style={k.toast} pointerEvents="none" accessibilityLiveRegion="polite">
      <Text style={k.toastT}>{msg}</Text>
    </View>
  );
}

export const k = StyleSheet.create({
  btn: { minHeight: TOUCH, paddingHorizontal: 18, borderRadius: 12, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  btnS: { minHeight: 38, paddingHorizontal: 12 },
  btnRed: { backgroundColor: C.red, borderWidth: 1, borderColor: C.gold },
  btnGhost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.line },
  btnT: { color: '#17110d', fontWeight: '700', fontSize: 15 },
  card: { backgroundColor: C.panel, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: 14 },
  chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: C.line, backgroundColor: C.panel, justifyContent: 'center' },
  chipOn: { backgroundColor: C.gold, borderColor: C.gold },
  chipT: { color: C.ink, fontWeight: '600', fontSize: 14 },
  bal: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 36, borderRadius: 999, backgroundColor: C.panel2, borderWidth: 1, borderColor: C.gold },
  balIc: { color: '#f2a6b8', fontSize: 16 },
  balT: { color: C.gold, fontWeight: '700', fontSize: 15 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 10 },
  back: { width: TOUCH, height: TOUCH, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: C.panel },
  backT: { color: C.ink, fontSize: 28, marginTop: -4 },
  h1: { color: C.gold, fontSize: 24, fontWeight: '700', fontFamily: 'serif' },
  sub: { color: C.muted, fontSize: 13, marginTop: 2 },
  secHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, marginBottom: 8 },
  secT: { color: C.ink, fontSize: 17, fontWeight: '700' },
  scrim: { flex: 1, backgroundColor: '#000a' },
  sheet: { backgroundColor: C.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: 1, borderColor: C.line, paddingHorizontal: 16, paddingTop: 10, maxHeight: '80%' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  sheetT: { color: C.gold, fontSize: 18, fontWeight: '700' },
  close: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  toast: { position: 'absolute', alignSelf: 'center', top: '42%', backgroundColor: '#120c09f0', borderColor: C.gold, borderWidth: 1, borderRadius: 14, paddingHorizontal: 18, paddingVertical: 12, maxWidth: '86%' },
  toastT: { color: C.ink, fontWeight: '600', textAlign: 'center', fontSize: 15 },
  muted: { color: C.muted, fontSize: 13 },
  body: { color: C.ink, fontSize: 15, lineHeight: 22 },
});
