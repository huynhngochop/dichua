import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, PanResponder, Pressable, ScrollView, StyleSheet, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { createTempleScene, type PlayerAct, type TempleScene, type ViewName } from '../../../src/three/templeScene';
import { DEFAULT_AVATAR } from '../../../src/sim/avatar';
import type { Sect, Temple } from '../../../src/types';
import { ExpoEngine, mobileQuality } from '../gl/ExpoEngine';
import { C, TOUCH } from '../theme';
import { AdBanner } from '../ui/AdBanner';

const VIEWS: { id: ViewName | 'walk'; label: string }[] = [
  { id: 'gate', label: 'Cổng' },
  { id: 'court', label: 'Sân chùa' },
  { id: 'garden', label: 'Toàn cảnh' },
  { id: 'hall', label: 'Chánh điện' },
  { id: 'inside', label: 'Bàn thờ chính' },
  { id: 'guanyin', label: 'Quan Âm' },
  { id: 'ksitigarbha', label: 'Địa Tạng' },
  { id: 'walk', label: 'Đi bộ' },
];

/**
 * Màn trong chùa: cảnh 3D dùng chung với bản web (createTempleScene).
 * - Chạm 1 lần lên mặt đất: nhân vật đi tới.
 * - Kéo 1 ngón: xoay góc nhìn. Chụm 2 ngón: lại gần / ra xa.
 * - Nút lễ: nhân vật tự đi tới đúng chỗ rồi mới lễ.
 */
export function TempleScreen({ temple, sect, onBack, insets }: { temple: Temple; sect: Sect; onBack: () => void; insets: { top: number; bottom: number } }) {
  const engineRef = useRef<ExpoEngine | null>(null);
  const sceneRef = useRef<TempleScene | null>(null);
  const size = useRef({ w: 1, h: 1 });
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<ViewName | 'walk'>('gate');
  const [msg, setMsg] = useState('');
  const [standing, setStanding] = useState(true);
  const [available, setAvailable] = useState<string[]>(['gate', 'court', 'garden', 'hall', 'inside']);

  useEffect(() => () => {
    sceneRef.current?.dispose();
    engineRef.current?.dispose();
    sceneRef.current = null;
    engineRef.current = null;
  }, []);

  const onContextCreate = (gl: ExpoWebGLRenderingContext) => {
    const engine = new ExpoEngine(gl, mobileQuality(false));
    engineRef.current = engine;
    sceneRef.current = createTempleScene(engine, { slug: temple.slug, name: temple.name, size: temple.size, style: sect.style, style_overrides: temple.style_overrides }, 'gate', { player: DEFAULT_AVATAR });
    engine.start();
    setAvailable(sceneRef.current.available);
    setReady(true);
  };

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    size.current = { w: width, h: height };
  };

  // Cử chỉ: chạm để đi, kéo để xoay, chụm để phóng to
  const gesture = useMemo(() => {
    let start = { x: 0, y: 0, t: 0 };
    let last = { x: 0, y: 0 };
    let pinch = 0;
    const dist = (e: GestureResponderEvent) => {
      const t = e.nativeEvent.touches;
      return t.length < 2 ? 0 : Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        const { locationX, locationY } = e.nativeEvent;
        start = { x: locationX, y: locationY, t: Date.now() };
        last = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
        pinch = dist(e);
      },
      onPanResponderMove: (e) => {
        const rig = engineRef.current?.controls;
        if (!rig) return;
        if (e.nativeEvent.touches.length >= 2) {
          const d = dist(e);
          if (pinch > 0 && d > 0) rig.zoom(d / pinch);
          pinch = d;
          return;
        }
        const { pageX, pageY } = e.nativeEvent;
        rig.rotate((pageX - last.x) * 0.005, (pageY - last.y) * 0.004);
        last = { x: pageX, y: pageY };
      },
      onPanResponderRelease: (e) => {
        const { locationX, locationY } = e.nativeEvent;
        const moved = Math.hypot(locationX - start.x, locationY - start.y);
        if (moved < 8 && Date.now() - start.t < 300) {
          const { w, h } = size.current;
          sceneRef.current?.walkToScreen((locationX / w) * 2 - 1, -(locationY / h) * 2 + 1);
        }
        pinch = 0;
      },
    });
  }, []);

  const go = async (v: ViewName | 'walk') => {
    const sc = sceneRef.current;
    if (!sc) return;
    setView(v);
    if (v === 'walk') await sc.follow();
    else await sc.go(v);
  };

  const toast = (t: string) => {
    setMsg(t);
    setTimeout(() => setMsg((m) => (m === t ? '' : m)), 2400);
  };

  const perform = async (act: PlayerAct, hold?: number) => {
    const sc = sceneRef.current;
    if (!sc) return false;
    const ok = await sc.perform(act, { hold });
    if (!ok) toast('Chỗ đó đang có người, mời bạn đợi giây lát rồi thử lại.');
    else if (!hold) setStanding(false);
    return ok;
  };

  const actions: { label: string; run: () => void }[] = [
    { label: 'Thắp hương', run: async () => { if (await perform('offer', 9)) { sceneRef.current?.lightIncense(); toast('Đã thắp hương'); } } },
    { label: 'Thỉnh chuông', run: () => { sceneRef.current?.ringBell(); toast('Chuông ngân'); } },
    { label: 'Lạy Phật', run: () => void perform('bow', 6) },
    { label: 'Quỳ lễ', run: () => void perform('kneel') },
    { label: 'Ngồi thiền', run: () => void perform('sit') },
    { label: 'Phước sương', run: async () => { if (await perform('donate', 4)) sceneRef.current?.dropCoin(); } },
  ];

  return (
    <View style={s.root}>
      <View style={s.stage} onLayout={onLayout} {...gesture.panHandlers}>
        <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
        {!ready && (
          <View style={s.loading}>
            <ActivityIndicator color={C.gold} />
            <Text style={s.loadT}>Đang mở cổng {temple.name}…</Text>
          </View>
        )}
      </View>

      <View style={[s.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
        <View style={s.topRow}>
          <Pressable onPress={onBack} style={s.back} accessibilityRole="button" accessibilityLabel="Quay lại danh sách chùa">
            <Text style={s.backT}>‹</Text>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={s.name} numberOfLines={1}>{temple.name}</Text>
            <Text style={s.meta} numberOfLines={1}>{sect.name} · {temple.province}</Text>
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.views}>
          {VIEWS.filter((v) => v.id === 'walk' || available.includes(v.id)).map((v) => (
            <Pressable key={v.id} onPress={() => void go(v.id)} style={[s.vbtn, view === v.id && s.vbtnOn]} accessibilityRole="button" accessibilityState={{ selected: view === v.id }}>
              <Text style={[s.vbtnT, view === v.id && s.vbtnTOn]}>{v.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {msg ? (
        <View style={s.toast} pointerEvents="none" accessibilityLiveRegion="polite">
          <Text style={s.toastT}>{msg}</Text>
        </View>
      ) : null}

      <View style={s.bottom}>
        {!standing && (
          <Pressable onPress={() => { sceneRef.current?.standUp(); setStanding(true); }} style={s.stand} accessibilityRole="button">
            <Text style={s.standT}>Đứng dậy</Text>
          </Pressable>
        )}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.acts}>
          {actions.map((a) => (
            <Pressable key={a.label} onPress={a.run} style={({ pressed }) => [s.act, pressed && { opacity: 0.8 }]} accessibilityRole="button">
              <Text style={s.actT}>{a.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <AdBanner bottomInset={insets.bottom} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  stage: { flex: 1 },
  loading: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: C.bg },
  loadT: { color: C.muted },
  top: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: 10, gap: 8 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#120c09cc', borderRadius: 14, padding: 6, borderWidth: 1, borderColor: C.line },
  back: { width: TOUCH, height: TOUCH, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: C.panel },
  backT: { color: C.ink, fontSize: 28, marginTop: -4 },
  name: { color: C.ink, fontSize: 16, fontWeight: '700' },
  meta: { color: C.muted, fontSize: 12 },
  views: { gap: 6 },
  vbtn: { minHeight: 38, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: C.line, backgroundColor: '#120c09d9', justifyContent: 'center' },
  vbtnOn: { backgroundColor: C.gold, borderColor: C.gold },
  vbtnT: { color: C.ink, fontWeight: '600', fontSize: 13 },
  vbtnTOn: { color: '#17110d' },
  toast: { position: 'absolute', alignSelf: 'center', top: '40%', backgroundColor: '#120c09ee', borderColor: C.gold, borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 10, maxWidth: '86%' },
  toastT: { color: C.ink, fontWeight: '600', textAlign: 'center' },
  bottom: { backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.line },
  stand: { alignSelf: 'center', marginTop: 8, minHeight: TOUCH, paddingHorizontal: 18, borderRadius: 12, backgroundColor: C.gold, justifyContent: 'center' },
  standT: { color: '#17110d', fontWeight: '700' },
  acts: { padding: 10, gap: 8 },
  act: { minHeight: TOUCH + 4, paddingHorizontal: 16, borderRadius: 14, backgroundColor: C.red, borderWidth: 1, borderColor: C.gold, justifyContent: 'center' },
  actT: { color: C.ink, fontWeight: '700' },
});
