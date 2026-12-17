import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { CATALOG, type CatalogItem, type DecorSlot } from '../../../src/data/catalog';
import { createHermitageScene, SLOT_LABEL, SLOTS, type HermitageLayout, type HermitageScene } from '../../../src/three/hermitage';
import { buy, getInventory, type Inventory } from '../../../src/lib/shop';
import { logMerit } from '../../../src/lib/progress';
import { ExpoEngine, mobileQuality } from '../gl/ExpoEngine';
import { sfx } from '../audio/sound';
import { kv } from '../lib/storage';
import { track } from '../lib/telemetry';
import { errText, highGfx, toast, useBalance } from '../state';
import { C } from '../theme';
import { AdBanner } from '../ui/AdBanner';
import { Balance, Btn, Header, Sheet, k } from '../ui/kit';
import { hex } from './ShopScreen';

const KEY = 'dichua:hermitage';
const ROTATE_X = 0.0055;
const ROTATE_Y = 0.004;

function loadLayout(): HermitageLayout {
  try {
    return { altar: 'am-ban-tho', ...(JSON.parse(kv.getItem(KEY) ?? '{}') as HermitageLayout) };
  } catch {
    return { altar: 'am-ban-tho' };
  }
}

/**
 * Am thất của tôi: khoảnh sân riêng bày trí dần bằng Liên Hoa (lớp tích luỹ dài hạn).
 * Chọn ô ⇒ bảng các món hợp ô (đã có thì đặt ngay, chưa có thì mua). Bố cục lưu trên máy + sao lưu tài khoản.
 */
export function HermitageScreen({ sect, onClose, insets }: { sect: string; onClose: () => void; insets: { top: number; bottom: number } }) {
  const balance = useBalance();
  const engineRef = useRef<ExpoEngine | null>(null);
  const sceneRef = useRef<HermitageScene | null>(null);
  const [layout, setLayout] = useState<HermitageLayout>(loadLayout);
  const [inv, setInv] = useState<Inventory>({});
  const [slot, setSlot] = useState<DecorSlot | null>(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void getInventory().then(setInv).catch(() => {});
    track('hermitage_open', { filled: Object.values(layout).filter(Boolean).length });
    return () => {
      sceneRef.current?.dispose();
      engineRef.current?.dispose();
      sceneRef.current = null;
      engineRef.current = null;
    };
  }, []);

  const onContextCreate = (gl: ExpoWebGLRenderingContext) => {
    const engine = new ExpoEngine(gl, mobileQuality(highGfx()));
    engineRef.current = engine;
    sceneRef.current = createHermitageScene(engine, sect, layout);
    try {
      engine.renderer.compile(engine.scene, engine.camera);
    } catch {
      // bỏ qua: biên dịch khi vẽ lần đầu
    }
    engine.start();
    setReady(true);
  };

  const place = (lay: HermitageLayout) => {
    setLayout(lay);
    kv.setItem(KEY, JSON.stringify(lay));
    sceneRef.current?.set(lay);
  };

  const owned = (it: CatalogItem) => it.free || (inv[it.id] ?? 0) > 0;
  const choose = async (it: CatalogItem | null) => {
    if (!slot) return;
    if (!it) {
      place({ ...layout, [slot]: undefined });
      setSlot(null);
      return;
    }
    if (!owned(it)) {
      setBusy(true);
      try {
        await buy(it.id, 1);
        setInv((v) => ({ ...v, [it.id]: 1 }));
        track('decor_buy', { id: it.id, price: it.price });
        logMerit(`Bày ${it.name.toLowerCase()} trong am thất`);
      } catch (e) {
        toast(errText(e));
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    place({ ...layout, [slot]: it.id });
    setSlot(null);
  };

  const gesture = useMemo(() => {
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
        rig.rotate((e.nativeEvent.pageX - last.x) * ROTATE_X, (e.nativeEvent.pageY - last.y) * ROTATE_Y);
        last = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
      },
      onPanResponderRelease: () => (pinch = 0),
    });
  }, []);

  const filled = SLOTS.filter((x) => layout[x]).length;
  const choices = slot ? CATALOG.filter((i) => i.category === 'decor' && i.slot === slot) : [];

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Am thất của tôi" sub={`Đã bày ${filled}/${SLOTS.length} chỗ`} onBack={onClose} top={insets.top} right={<Balance value={balance} />} />
      <View style={{ flex: 1 }} {...gesture.panHandlers}>
        <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
        {!ready ? <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg }]} /> : null}
      </View>
      <View style={s.acts}>
        <Btn label="🔔 Thỉnh chuông" small kind="ghost" onPress={() => (sceneRef.current?.ringBell() ? (sfx.bell(), logMerit('Thỉnh chuông ở am thất')) : toast('Am chưa có chuông — chọn ô Chuông để bày'))} />
        <Btn label="🕯️ Thắp hương" small kind="ghost" onPress={() => (sceneRef.current?.lightIncense() ? logMerit('Thắp hương ở am thất') : toast('Am chưa có lư hương — chọn ô Lư hương để bày'))} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.slots}>
        {SLOTS.map((x) => {
          const it = layout[x] ? CATALOG.find((i) => i.id === layout[x]) : null;
          return (
            <Pressable key={x} onPress={() => setSlot(x)} style={[s.slot, it && { borderColor: C.gold }]} accessibilityRole="button" accessibilityLabel={`${SLOT_LABEL[x]}: ${it ? it.name : 'còn trống'}`}>
              <Text style={s.slotK}>{SLOT_LABEL[x]}</Text>
              <Text style={s.slotT} numberOfLines={2}>{it ? it.name : '+ Bày'}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <AdBanner bottomInset={insets.bottom} />

      <Sheet open={!!slot} onClose={() => setSlot(null)} title={slot ? `Bày ở ô ${SLOT_LABEL[slot]}` : ''} bottom={insets.bottom}>
        <View style={{ gap: 8 }}>
          {choices.map((it) => {
            const on = slot && layout[slot] === it.id;
            return (
              <Pressable key={it.id} onPress={() => void choose(it)} disabled={busy || !!on} style={[s.row, on && { borderColor: C.gold }]} accessibilityRole="button" accessibilityLabel={`${it.name}, ${owned(it) ? 'đã có' : `giá ${it.price} Liên Hoa`}`}>
                <View style={[s.sw, { backgroundColor: hex(it.color) }]} />
                <View style={{ flex: 1 }}>
                  <Text style={s.t}>{it.name}</Text>
                  <Text style={k.muted}>{it.desc}</Text>
                </View>
                <Text style={s.price}>{on ? 'Đang bày' : owned(it) ? 'Bày' : `❀ ${it.price}`}</Text>
              </Pressable>
            );
          })}
          {slot && layout[slot] ? <Btn label="Để trống ô này" small kind="ghost" onPress={() => void choose(null)} /> : null}
        </View>
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  acts: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingTop: 8 },
  slots: { gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  slot: { width: 92, minHeight: 64, padding: 8, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.panel, gap: 2 },
  slotK: { color: C.muted, fontSize: 11.5, fontWeight: '700' },
  slotT: { color: C.ink, fontSize: 13, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 14, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line },
  sw: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: C.gold },
  t: { color: C.ink, fontSize: 15, fontWeight: '700' },
  price: { color: C.gold, fontWeight: '700' },
});
