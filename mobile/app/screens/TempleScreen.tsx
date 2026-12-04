import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { createTempleScene, type ChorePhase, type PlayerAct, type TempleScene, type ViewName } from '../../../src/three/templeScene';
import { getAvatar, getInventory, donate, useItem, type Inventory } from '../../../src/lib/shop';
import { addPrayer, getPrayers, joinTemple, offer, recordVisit, type LiveRoom } from '../../../src/lib/api';
import { markDone, stamp } from '../../../src/lib/progress';
import { CATALOG, type CatalogItem } from '../../../src/data/catalog';
import type { OfferingKind, Prayer, Sect, Temple } from '../../../src/types';
import { ExpoEngine, mobileQuality } from '../gl/ExpoEngine';
import { sfx, startDrone, stopDrone } from '../audio/sound';
import { kv } from '../lib/storage';
import { errText, highGfx, toast, useBalance } from '../state';
import { C, TOUCH } from '../theme';
import { AdBanner } from '../ui/AdBanner';
import { Balance, Btn, Sheet, k } from '../ui/kit';
import { hex } from './ShopScreen';
import { ChantScreen } from './ChantScreen';
import { MeditateScreen } from './MeditateScreen';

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
type SheetName = 'offer' | 'donate' | 'prayer' | null;
type Overlay = 'chant' | 'meditate' | null;
const AMOUNTS = [10, 20, 50, 100];
const OFFER_TEXT: Record<OfferingKind, string> = {
  incense: 'thắp hương',
  flower: 'dâng hoa',
  fruit: 'dâng mâm quả',
  lamp: 'thắp đèn',
  bell: 'thỉnh chuông',
};
const MUSIC_KEY = 'dichua:garden-music';

/**
 * Màn trong chùa: cảnh 3D dùng chung với bản web (createTempleScene).
 * Chạm mặt đất để đi; kéo xoay / chụm zoom ở ngoài sân (trong chánh điện camera đứng yên theo góc đặt sẵn).
 * Nút lễ: nhân vật tự đi tới đúng chỗ rồi mới lễ. Không có menu dưới ⇒ banner sát đáy.
 */
export function TempleScreen({ temple, sect, onBack, onShop, insets }: { temple: Temple; sect: Sect; onBack: () => void; onShop: () => void; insets: { top: number; bottom: number } }) {
  const engineRef = useRef<ExpoEngine | null>(null);
  const sceneRef = useRef<TempleScene | null>(null);
  const roomRef = useRef<LiveRoom | null>(null);
  const [presence, setPresence] = useState(1);
  const [music, setMusic] = useState(kv.getItem(MUSIC_KEY) !== 'off');
  const size = useRef({ w: 1, h: 1 });
  const balance = useBalance();
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<ViewName | 'walk'>('gate');
  const [available, setAvailable] = useState<string[]>(['gate', 'court', 'garden', 'hall', 'inside']);
  const [standing, setStanding] = useState(true);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [inv, setInv] = useState<Inventory>({});
  const [busy, setBusy] = useState(false);
  const [chore, setChore] = useState<{ open: boolean; phase: ChorePhase; loose: number; pile: number; carried: number; busy: boolean }>({ open: false, phase: 'idle', loose: 0, pile: 0, carried: 0, busy: false });

  // cập nhật số lá khi đang làm công quả
  useEffect(() => {
    if (!chore.open) return;
    const id = setInterval(() => {
      const c = sceneRef.current?.chores;
      if (c) setChore((v) => ({ ...v, phase: c.phase, ...c.status() }));
    }, 800);
    return () => clearInterval(id);
  }, [chore.open]);

  const choreDo = async (step: 'take' | 'sweep' | 'scoop' | 'dump' | 'giveBack') => {
    const c = sceneRef.current?.chores;
    if (!c) return;
    setChore((v) => ({ ...v, busy: true }));
    const r = await c[step]();
    setChore((v) => ({ ...v, busy: false, phase: c.phase, ...c.status() }));
    if (step === 'take' && !r) toast('Không tới được chỗ để chổi, bạn thử lại nhé.');
    if (step === 'sweep' && r === 0) toast('Sân đã sạch lá. Hốt đống lá rồi bỏ vào thùng rác nhé.');
    if (step === 'dump' && typeof r === 'number' && r > 0) {
      markDone('sweep');
      toast(`Đã dọn ${r} chiếc lá. Công quả tròn đầy!`);
    }
    if (step === 'giveBack' && r) setChore((v) => ({ ...v, open: false }));
  };

  useEffect(() => {
    void getInventory().then(setInv).catch(() => {});
    return () => {
      roomRef.current?.leave();
      roomRef.current = null;
      sceneRef.current?.dispose();
      engineRef.current?.dispose();
      sceneRef.current = null;
      engineRef.current = null;
    };
  }, []);

  const onContextCreate = async (gl: ExpoWebGLRenderingContext) => {
    const engine = new ExpoEngine(gl, mobileQuality(highGfx()));
    engineRef.current = engine;
    const avatar = await getAvatar();
    if (engineRef.current !== engine) return; // đã rời màn trong lúc chờ
    const scene = createTempleScene(engine, { slug: temple.slug, name: temple.name, size: temple.size, style: sect.style, style_overrides: temple.style_overrides }, 'gate', { player: avatar });
    sceneRef.current = scene;
    engine.start();
    setAvailable(scene.available);
    setReady(true);
    // Người cùng viếng (chỉ khi nối máy chủ): thấy nhau đi lại, lễ vật, lời nguyện, phước sương
    const room = joinTemple(
      temple.id,
      {
        onPresence: setPresence,
        onOffering: (kind, mine) => {
          if (mine) return;
          if (kind === 'incense') scene.lightIncense();
          else if (kind === 'flower') scene.offerFlower();
          else if (kind === 'fruit') scene.offerFruit();
          else if (kind === 'lamp') scene.lightLamp();
          else scene.ringBell();
          toast(`Một Phật tử vừa ${OFFER_TEXT[kind]}`);
        },
        onPrayer: (pr) => toast(`${pr.display_name} vừa gửi lời nguyện`),
        onDonation: (_amount, mine) => !mine && scene.dropCoin(),
        onPeer: (id, _name, look) => scene.addPeer(id, look),
        onPeerLeave: (id) => scene.removePeer(id),
        onPeerMove: (id, st) => scene.movePeer(id, st),
      },
      avatar,
    );
    roomRef.current = room;
    scene.onPlayerMove = (st) => room.move(st);
    const p = stamp(temple.id, temple.name);
    void recordVisit(temple).catch(() => {});
    toast(p.count === 1 ? `Đã đóng dấu ${temple.name} vào hộ chiếu` : `Viếng ${temple.name} lần thứ ${p.count}`);
  };

  // Nhạc thiền theo tông khi đang ở chùa (tắt khi vào tụng kinh / thiền — các màn đó có âm thanh riêng)
  useEffect(() => {
    if (!ready || !music || overlay) return;
    startDrone(sect.style, 0.22);
    return () => stopDrone();
  }, [ready, music, overlay]);
  const toggleMusic = () => {
    kv.setItem(MUSIC_KEY, music ? 'off' : 'on');
    setMusic(!music);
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
        start = { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY, t: Date.now() };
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
        if (Math.hypot(locationX - start.x, locationY - start.y) < 8 && Date.now() - start.t < 300) {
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

  const perform = async (act: PlayerAct, hold?: number) => {
    const sc = sceneRef.current;
    if (!sc) return false;
    const ok = await sc.perform(act, { hold });
    if (!ok) toast('Chỗ đó đang có người, mời bạn đợi giây lát rồi thử lại.');
    else if (!hold) setStanding(false);
    return ok;
  };

  const incense = async () => {
    if (!(await perform('offer', 9))) return;
    sceneRef.current?.lightIncense();
    void offer(temple.id, 'incense').catch(() => {});
    markDone('incense');
    toast('Đã thắp ba nén hương');
  };

  const offerItem = async (it: CatalogItem) => {
    setBusy(true);
    try {
      const left = await useItem(it.id, temple.id);
      setInv((v) => ({ ...v, [it.id]: left }));
      setSheet(null);
      await perform('offer', 6);
      const sc = sceneRef.current;
      if (it.category === 'flower') sc?.offerFlower(it.color);
      else if (it.category === 'fruit') sc?.offerFruit(it.color);
      else sc?.lightLamp();
      markDone('offer');
      toast(`Đã dâng ${it.name.toLowerCase()}`);
    } catch (e) {
      toast(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const give = async (amount: number) => {
    setBusy(true);
    try {
      await donate(temple.id, amount);
      setSheet(null);
      if (await perform('donate', 4)) sceneRef.current?.dropCoin();
      markDone('donate');
      toast(`Đã gieo ${amount} điểm phước sương. Tuỳ hỷ công đức!`);
    } catch (e) {
      toast(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const openRitual = (o: 'chant' | 'meditate') => {
    void perform(o === 'chant' ? 'kneel' : 'sit');
    setOverlay(o);
  };

  const actions: { label: string; run: () => void }[] = [
    { label: 'Thắp hương', run: () => void incense() },
    { label: 'Lễ vật', run: () => setSheet('offer') },
    { label: 'Lạy Phật', run: () => void perform('bow', 6) },
    { label: 'Thỉnh chuông', run: () => { sceneRef.current?.ringBell(); sfx.bell(); void offer(temple.id, 'bell').catch(() => {}); } },
    { label: 'Tụng kinh', run: () => openRitual('chant') },
    { label: 'Thiền', run: () => openRitual('meditate') },
    { label: 'Phước sương', run: () => setSheet('donate') },
    { label: 'Lời nguyện', run: () => setSheet('prayer') },
    { label: 'Công quả', run: () => { setChore((v) => ({ ...v, open: true })); void go('court'); } },
  ];

  const offerables = CATALOG.filter((i) => i.consumable && (inv[i.id] ?? 0) > 0);

  return (
    <View style={s.root}>
      <View style={s.stage} onLayout={onLayout} {...gesture.panHandlers}>
        <GLView style={StyleSheet.absoluteFill} onContextCreate={(gl) => void onContextCreate(gl)} />
        {!ready && (
          <View style={s.loading}>
            <ActivityIndicator color={C.gold} />
            <Text style={s.loadT}>Đang mở cổng {temple.name}…</Text>
          </View>
        )}
      </View>

      <View style={[s.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
        <View style={s.topRow}>
          <Pressable onPress={onBack} style={s.back} accessibilityRole="button" accessibilityLabel="Rời chùa">
            <Text style={s.backT}>‹</Text>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={s.name} numberOfLines={1}>{temple.name}</Text>
            <Text style={s.meta} numberOfLines={1}>{presence > 1 ? `${presence} người đang viếng · ` : ''}{sect.name} · {temple.province}</Text>
          </View>
          <Pressable onPress={toggleMusic} style={[s.music, music && { borderColor: C.gold }]} accessibilityRole="switch" accessibilityState={{ checked: music }} accessibilityLabel="Nhạc thiền">
            <Text style={{ color: music ? C.gold : C.muted, fontSize: 18 }}>♪</Text>
          </Pressable>
          <Balance value={balance} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.views}>
          {VIEWS.filter((v) => v.id === 'walk' || available.includes(v.id)).map((v) => (
            <Pressable key={v.id} onPress={() => void go(v.id)} style={[s.vbtn, view === v.id && s.vbtnOn]} accessibilityRole="button" accessibilityState={{ selected: view === v.id }}>
              <Text style={[s.vbtnT, view === v.id && { color: '#17110d' }]}>{v.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <View style={s.bottom}>
        {chore.open && (
          <View style={s.chore} accessibilityLabel="Công quả quét sân">
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={[s.name, { flex: 1 }]}>Công quả quét sân</Text>
              <Pressable onPress={() => setChore((v) => ({ ...v, open: false }))} style={{ padding: 8 }} accessibilityRole="button" accessibilityLabel="Đóng công quả">
                <Text style={{ color: C.ink, fontSize: 20 }}>×</Text>
              </Pressable>
            </View>
            <Text style={k.muted}>{`Lá trên sân ${chore.loose} · trong đống ${chore.pile} · trên ky ${chore.carried}`}</Text>
            <View style={s.choreBtns}>
              {chore.phase === 'idle' ? (
                <Btn label="1. Nhận chổi" small onPress={() => void choreDo('take')} disabled={chore.busy} />
              ) : (
                <>
                  <Btn label="Quét lá" small onPress={() => void choreDo('sweep')} disabled={chore.busy || chore.loose === 0} />
                  <Btn label="Hốt lá" small onPress={() => void choreDo('scoop')} disabled={chore.busy || chore.pile === 0} />
                  <Btn label="Bỏ thùng rác" small onPress={() => void choreDo('dump')} disabled={chore.busy || chore.carried === 0} />
                  <Btn label="Trả chổi" small kind="ghost" onPress={() => void choreDo('giveBack')} disabled={chore.busy} />
                </>
              )}
            </View>
          </View>
        )}
        {!standing && (
          <Pressable onPress={() => { sceneRef.current?.standUp(); setStanding(true); }} style={s.stand} accessibilityRole="button">
            <Text style={s.standT}>Đứng dậy</Text>
          </Pressable>
        )}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.acts}>
          {actions.map((a) => (
            <Pressable key={a.label} onPress={a.run} disabled={!ready} style={({ pressed }) => [s.act, !ready && { opacity: 0.5 }, pressed && { opacity: 0.8 }]} accessibilityRole="button">
              <Text style={s.actT}>{a.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <AdBanner bottomInset={insets.bottom} />
      </View>

      <Sheet open={sheet === 'offer'} onClose={() => setSheet(null)} title="Dâng lễ vật" bottom={insets.bottom}>
        {offerables.length ? (
          <ScrollView contentContainerStyle={{ gap: 8 }}>
            {offerables.map((it) => (
              <Pressable key={it.id} onPress={() => void offerItem(it)} disabled={busy} style={s.item} accessibilityRole="button" accessibilityLabel={`Dâng ${it.name}, còn ${inv[it.id]}`}>
                <View style={[s.dot, { backgroundColor: hex(it.color) }]} />
                <Text style={[k.body, { flex: 1 }]}>{it.name}</Text>
                <Text style={s.qty}>{`× ${inv[it.id]}`}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={k.body}>Túi đồ chưa có hoa, quả hay đèn.</Text>
            <Btn label="Mua lễ vật ở Cửa hàng" onPress={() => { setSheet(null); onShop(); }} />
          </View>
        )}
      </Sheet>

      <Sheet open={sheet === 'donate'} onClose={() => setSheet(null)} title="Thùng phước sương" bottom={insets.bottom}>
        <Text style={[k.muted, { marginBottom: 10 }]}>{`Gieo điểm Liên Hoa cúng dường ${temple.name}. Bạn đang có ${balance}.`}</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {AMOUNTS.map((a) => <Btn key={a} label={`${a}`} onPress={() => void give(a)} disabled={busy || balance < a} style={{ flex: 1 }} a11y={`Gieo ${a} điểm`} />)}
        </View>
      </Sheet>

      <PrayerSheet open={sheet === 'prayer'} onClose={() => setSheet(null)} temple={temple} bottom={insets.bottom} />

      <Modal visible={overlay !== null} animationType="slide" onRequestClose={() => setOverlay(null)}>
        {overlay === 'chant' ? (
          <ChantScreen sect={sect.style} subtitle={temple.name} onClose={() => setOverlay(null)} insets={insets} />
        ) : overlay === 'meditate' ? (
          <MeditateScreen sect={sect.style} onClose={() => setOverlay(null)} insets={insets} />
        ) : null}
      </Modal>
    </View>
  );
}

/** Viết lời nguyện (công khai hoặc riêng) + xem lời nguyện của mọi người. Nội dung người dùng chỉ hiển thị dạng chữ. */
function PrayerSheet({ open, onClose, temple, bottom }: { open: boolean; onClose: () => void; temple: Temple; bottom: number }) {
  const [text, setText] = useState('');
  const [pub, setPub] = useState(true);
  const [list, setList] = useState<Prayer[]>([]);
  useEffect(() => {
    if (open) void getPrayers(temple.id, 20).then(setList).catch(() => {});
  }, [open]);
  const send = async () => {
    try {
      const p = await addPrayer(temple.id, text, pub);
      if (pub) setList((l) => [p, ...l]);
      setText('');
      toast('Lời nguyện đã được gửi lên Tam Bảo');
    } catch (e) {
      toast(errText(e));
    }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Lời nguyện" bottom={bottom}>
      <TextInput value={text} onChangeText={setText} placeholder="Con xin nguyện…" placeholderTextColor="#8a7760" multiline maxLength={280} style={s.prayer} accessibilityLabel="Nội dung lời nguyện" />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 8 }}>
        <Switch value={pub} onValueChange={setPub} trackColor={{ true: C.gold }} accessibilityLabel="Công khai lời nguyện" />
        <Text style={[k.muted, { flex: 1 }]}>{pub ? 'Công khai (mọi người viếng chùa đều thấy)' : 'Chỉ mình tôi'}</Text>
        <Btn label="Gửi" small onPress={() => void send()} disabled={!text.trim()} />
      </View>
      <ScrollView style={{ maxHeight: 220 }} contentContainerStyle={{ gap: 8 }}>
        {list.map((p) => (
          <View key={p.id} style={s.pItem}>
            <Text style={s.pName}>{p.display_name}</Text>
            <Text style={k.body}>{p.content}</Text>
          </View>
        ))}
      </ScrollView>
    </Sheet>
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
  bottom: { backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.line },
  stand: { alignSelf: 'center', marginTop: 8, minHeight: TOUCH, paddingHorizontal: 18, borderRadius: 12, backgroundColor: C.gold, justifyContent: 'center' },
  standT: { color: '#17110d', fontWeight: '700' },
  acts: { padding: 10, gap: 8 },
  act: { minHeight: TOUCH + 4, paddingHorizontal: 16, borderRadius: 14, backgroundColor: C.red, borderWidth: 1, borderColor: C.gold, justifyContent: 'center' },
  actT: { color: C.ink, fontWeight: '700' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: TOUCH + 4, paddingHorizontal: 12, borderRadius: 12, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line },
  dot: { width: 18, height: 18, borderRadius: 9 },
  qty: { color: C.gold, fontWeight: '700' },
  prayer: { minHeight: 90, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.panel, color: C.ink, padding: 12, fontSize: 16, textAlignVertical: 'top' },
  pItem: { padding: 10, borderRadius: 10, backgroundColor: C.panel, gap: 2 },
  pName: { color: C.gold, fontWeight: '700', fontSize: 13 },
  music: { width: TOUCH, height: TOUCH, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line },
  chore: { margin: 10, marginBottom: 0, padding: 12, borderRadius: 14, backgroundColor: C.panel, borderWidth: 1, borderColor: C.gold, gap: 6 },
  choreBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
