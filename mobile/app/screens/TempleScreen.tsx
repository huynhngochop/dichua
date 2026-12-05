import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { createTempleScene, HALL_VIEWS, type ChorePhase, type PlayerAct, type TempleScene, type ViewName } from '../../../src/three/templeScene';
import { getAvatar, getInventory, donate, useItem, type Inventory } from '../../../src/lib/shop';
import { addPrayer, getPrayers, joinTemple, offer, recordVisit, type LiveRoom } from '../../../src/lib/api';
import { markDone, stamp } from '../../../src/lib/progress';
import { CATALOG, type CatalogItem } from '../../../src/data/catalog';
import type { OfferingKind, Prayer, Sect, Temple } from '../../../src/types';
import { ExpoEngine, mobileQuality } from '../gl/ExpoEngine';
import { sfx, startDrone, stopDrone, warmSounds } from '../audio/sound';
import { kv } from '../lib/storage';
import { errText, highGfx, setLastTemple, toast, useBalance } from '../state';
import { C, TOUCH } from '../theme';
import { AdBanner } from '../ui/AdBanner';
import { Balance, Btn, Sheet, k } from '../ui/kit';
import { MeditatePanel } from '../ui/MeditatePanel';
import { hex, ShopScreen } from './ShopScreen';
import { ChantScreen } from './ChantScreen';

type Zone = 'hall' | 'yard';
type SpaceId = ViewName | 'walk';
/** Cột trái: chọn không gian / góc nhìn. */
const SPACES: { id: SpaceId; icon: string; label: string }[] = [
  { id: 'gate', icon: '⛩️', label: 'Cổng' },
  { id: 'court', icon: '🌳', label: 'Sân chùa' },
  { id: 'garden', icon: '🗺️', label: 'Toàn cảnh' },
  { id: 'hall', icon: '🏯', label: 'Chánh điện' },
  { id: 'inside', icon: '🛕', label: 'Bàn thờ' },
  { id: 'guanyin', icon: '🏺', label: 'Quan Âm' },
  { id: 'ksitigarbha', icon: '📿', label: 'Địa Tạng' },
  { id: 'walk', icon: '🚶', label: 'Đi bộ' },
];
const OFFER_TEXT: Record<OfferingKind, string> = {
  incense: 'thắp hương',
  flower: 'dâng hoa',
  fruit: 'dâng mâm quả',
  lamp: 'thắp đèn',
  bell: 'thỉnh chuông',
};
const AMOUNTS = [10, 20, 50, 100];
const MUSIC_KEY = 'dichua:garden-music';
const ROTATE_X = 0.0055; // rad / điểm ảnh kéo ngang
const ROTATE_Y = 0.004;

/**
 * Màn trong chùa (cảnh 3D dùng chung với web).
 * - Cột trái: không gian (cổng, sân, chánh điện, bàn thờ phụ…); cột phải: việc làm được ở không gian hiện tại.
 * - Chạm mặt đất ⇒ đi tới; chạm bồ đoàn ⇒ tới ngồi, bảng thiền hiện ngay trên cảnh.
 * - Kéo để xoay (chỉ ngoài sân), chụm để phóng to. Không có menu dưới ⇒ banner sát đáy.
 */
export function TempleScreen({ temple, sect, onBack, insets }: { temple: Temple; sect: Sect; onBack: () => void; insets: { top: number; bottom: number } }) {
  const engineRef = useRef<ExpoEngine | null>(null);
  const sceneRef = useRef<TempleScene | null>(null);
  const roomRef = useRef<LiveRoom | null>(null);
  const size = useRef({ w: 1, h: 1 });
  const balance = useBalance();
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<SpaceId>('gate');
  const [zone, setZone] = useState<Zone>('yard');
  const [available, setAvailable] = useState<string[]>(['gate', 'court', 'garden', 'hall', 'inside']);
  const [bells, setBells] = useState({ yard: false, hall: false });
  const [standing, setStanding] = useState(true);
  const [sheet, setSheet] = useState<'offer' | 'donate' | 'prayer' | null>(null);
  const [chanting, setChanting] = useState(false);
  const [meditate, setMeditate] = useState(false);
  const [inv, setInv] = useState<Inventory>({});
  const [shop, setShop] = useState(false);
  const closeShop = () => {
    setShop(false);
    void getInventory().then(setInv).catch(() => {});
  };
  const [busy, setBusy] = useState(false);
  const [presence, setPresence] = useState(1);
  const [music, setMusic] = useState(kv.getItem(MUSIC_KEY) !== 'off');
  const [pick, setPick] = useState<CatalogItem | null>(null);
  const [chore, setChore] = useState<{ open: boolean; phase: ChorePhase; loose: number; pile: number; carried: number; busy: boolean }>({ open: false, phase: 'idle', loose: 0, pile: 0, carried: 0, busy: false });

  useEffect(() => {
    warmSounds();
    void getInventory().then(setInv).catch(() => {});
    setLastTemple(temple, sect);
    return () => {
      stopDrone();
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
    setBells(scene.bells);
    setReady(true);
    // Người cùng viếng (khi nối máy chủ): thấy nhau đi lại, lễ vật, lời nguyện, phước sương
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
          else {
            scene.ringBell();
            sfx.bell();
          }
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

  // Không gian hiện tại: theo góc nhìn đã chọn; khi "đi bộ" thì theo vị trí nhân vật
  useEffect(() => {
    if (view !== 'walk') {
      setZone((HALL_VIEWS as readonly string[]).includes(view) ? 'hall' : 'yard');
      return;
    }
    const id = setInterval(() => {
      const z = sceneRef.current?.zone();
      if (z) setZone(z);
    }, 700);
    return () => clearInterval(id);
  }, [view]);

  // Nhạc thiền theo tông, khác nhau ngoài sân và trong chánh điện (tạm tắt khi mở màn tụng kinh)
  useEffect(() => {
    if (!ready || !music || chanting) {
      stopDrone();
      return;
    }
    startDrone(sect.style, zone === 'hall' ? 0.3 : 0.22, zone);
  }, [ready, music, chanting, zone]);
  const toggleMusic = () => {
    kv.setItem(MUSIC_KEY, music ? 'off' : 'on');
    setMusic(!music);
  };

  // Số lá khi đang làm công quả
  useEffect(() => {
    if (!chore.open) return;
    const id = setInterval(() => {
      const c = sceneRef.current?.chores;
      if (c) setChore((v) => ({ ...v, phase: c.phase, ...c.status() }));
    }, 800);
    return () => clearInterval(id);
  }, [chore.open]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    size.current = { w: width, h: height };
  };

  const onTap = (x: number, y: number) => {
    const sc = sceneRef.current;
    if (!sc) return;
    const { w, h } = size.current;
    const r = sc.tapScreen((x / w) * 2 - 1, -(y / h) * 2 + 1);
    if (r === 'taken') toast('Bồ đoàn này đã có người ngồi');
    else if (r === 'sit') {
      setStanding(false);
      setMeditate(true);
      setView('walk');
    } else if (r === 'walk') {
      setMeditate(false);
      setStanding(true);
      setView('walk');
    }
  };
  const tapRef = useRef(onTap);
  tapRef.current = onTap;

  // Cử chỉ: chạm để đi / chọn bồ đoàn, kéo để xoay, chụm để phóng to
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
        rig.rotate((pageX - last.x) * ROTATE_X, (pageY - last.y) * ROTATE_Y);
        last = { x: pageX, y: pageY };
      },
      onPanResponderRelease: (e) => {
        const { locationX, locationY } = e.nativeEvent;
        if (Math.hypot(locationX - start.x, locationY - start.y) < 8 && Date.now() - start.t < 300) tapRef.current(locationX, locationY);
        pinch = 0;
      },
    });
  }, []);

  const go = async (v: SpaceId) => {
    const sc = sceneRef.current;
    if (!sc) return;
    setView(v);
    if (v === 'walk') await sc.follow();
    else await sc.go(v);
  };

  const perform = async (act: PlayerAct, hold?: number) => {
    const sc = sceneRef.current;
    if (!sc) return false;
    setMeditate(false);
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

  const ringBell = async () => {
    const sc = sceneRef.current;
    if (!sc) return;
    setBusy(true);
    const ok = await sc.ringBellAt(zone);
    setBusy(false);
    if (!ok) {
      toast('Chưa tới được chỗ chuông, bạn thử lại nhé.');
      return;
    }
    sfx.bell();
    void offer(temple.id, 'bell').catch(() => {});
  };

  // Lễ vật: chọn món trong túi đồ → chọn chỗ đặt trên bàn thờ → nhân vật cầm trên tay đi tới đặt
  const offerItem = async (it: CatalogItem, slotId: string) => {
    const sc = sceneRef.current;
    if (!sc) return;
    setBusy(true);
    try {
      const left = await useItem(it.id, temple.id);
      setInv((v) => ({ ...v, [it.id]: left }));
      setSheet(null);
      setPick(null);
      setMeditate(false);
      const kind = it.category as 'flower' | 'fruit' | 'lamp';
      const ok = await sc.offerItem({ id: it.id, kind, color: it.color }, slotId);
      if (!ok) {
        // chỗ lễ đông người: vẫn đặt lễ vật lên bàn để không mất đồ đã dùng
        if (kind === 'flower') sc.offerFlower(it.color);
        else if (kind === 'fruit') sc.offerFruit(it.color);
        else sc.lightLamp();
      } else setStanding(false);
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

  // Bảng thiền hiện ngay (nhân vật tự đi tới bồ đoàn trống gần nhất); hết bồ đoàn thì đóng lại và báo
  const sitMeditate = async () => {
    setMeditate(true);
    setStanding(false);
    const ok = await sceneRef.current?.perform('sit');
    if (!ok) {
      setMeditate(false);
      setStanding(true);
      toast('Bồ đoàn đều có người ngồi, mời bạn đợi giây lát.');
    }
  };

  // Cột phải: việc làm theo không gian (ngoài sân không ngồi thiền, trong điện không quét sân)
  const hallActions: { icon: string; label: string; run: () => void }[] = [
    { icon: '🕯️', label: 'Thắp hương', run: () => void incense() },
    { icon: '🌸', label: 'Lễ vật', run: () => setSheet('offer') },
    { icon: '🙏', label: 'Lạy Phật', run: () => void perform('bow', 6) },
    ...(bells.hall ? [{ icon: '🔔', label: 'Thỉnh chuông', run: () => void ringBell() }] : []),
    { icon: '📖', label: 'Tụng kinh', run: () => { void perform('kneel'); setChanting(true); } },
    { icon: '🧘', label: 'Ngồi thiền', run: () => void sitMeditate() },
    { icon: '💰', label: 'Phước sương', run: () => setSheet('donate') },
    { icon: '✍️', label: 'Lời nguyện', run: () => setSheet('prayer') },
  ];
  const yardActions: { icon: string; label: string; run: () => void }[] = [
    { icon: '🏯', label: 'Vào chánh điện', run: () => void go('hall') },
    ...(bells.yard ? [{ icon: '🔔', label: 'Thỉnh chuông', run: () => void ringBell() }] : []),
    { icon: '🧹', label: 'Công quả', run: () => { setMeditate(false); setChore((v) => ({ ...v, open: true })); void go('walk'); } },
    { icon: '✍️', label: 'Lời nguyện', run: () => setSheet('prayer') },
  ];
  const actions = zone === 'hall' ? hallActions : yardActions;
  const offerables = CATALOG.filter((i) => i.consumable && (inv[i.id] ?? 0) > 0);
  const slots = sceneRef.current?.altarSlots() ?? [];
  const colTop = insets.top + 62;
  const panel = meditate || chore.open;

  return (
    <View style={s.root}>
      <View style={{ flex: 1 }}>
        <View style={s.stage} onLayout={onLayout} {...gesture.panHandlers}>
          <GLView style={StyleSheet.absoluteFill} onContextCreate={(gl) => void onContextCreate(gl)} />
          {!ready && (
            <View style={s.loading}>
              <ActivityIndicator color={C.gold} />
              <Text style={s.loadT}>Đang mở cổng {temple.name}…</Text>
            </View>
          )}
        </View>

        {/* Thanh trên: quay lại, tên chùa, nhạc thiền, số dư */}
        <View style={[s.top, { paddingTop: insets.top + 6 }]} pointerEvents="box-none">
          <View style={s.topRow}>
            <Pressable onPress={onBack} style={s.back} accessibilityRole="button" accessibilityLabel="Về bản đồ chùa">
              <Text style={s.backT}>‹</Text>
              <Text style={s.backS}>Bản đồ</Text>
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={s.name} numberOfLines={1}>{temple.name}</Text>
              <Text style={s.meta} numberOfLines={1}>{`${zone === 'hall' ? 'Chánh điện' : 'Sân chùa'}${presence > 1 ? ` · ${presence} người đang viếng` : ''}`}</Text>
            </View>
            <Pressable onPress={toggleMusic} style={[s.music, music && { borderColor: C.gold }]} accessibilityRole="switch" accessibilityState={{ checked: music }} accessibilityLabel="Nhạc thiền">
              <Text style={{ color: music ? C.gold : C.muted, fontSize: 18 }}>♪</Text>
            </Pressable>
            <Balance value={balance} />
          </View>
        </View>

        {/* Hai cột ẩn khi đang thiền / công quả để bảng dưới rộng và không che cảnh */}
        {!panel && (<>
        {/* Cột trái: không gian */}
        <ScrollView style={[s.col, { left: 6, top: colTop }]} contentContainerStyle={s.colIn} showsVerticalScrollIndicator={false}>
          {SPACES.filter((v) => v.id === 'walk' || available.includes(v.id)).map((v) => (
            <Pressable key={v.id} onPress={() => void go(v.id)} disabled={!ready} style={[s.item, view === v.id && s.itemOn]} accessibilityRole="button" accessibilityState={{ selected: view === v.id }} accessibilityLabel={v.label}>
              <Text style={s.icon}>{v.icon}</Text>
              <Text style={[s.itemT, view === v.id && { color: '#17110d' }]} numberOfLines={2}>{v.label}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Cột phải: việc làm ở không gian hiện tại */}
        <ScrollView style={[s.col, { right: 6, top: colTop }]} contentContainerStyle={s.colIn} showsVerticalScrollIndicator={false}>
          {actions.map((a) => (
            <Pressable key={a.label} onPress={a.run} disabled={!ready || busy} style={({ pressed }) => [s.item, s.act, (!ready || busy) && { opacity: 0.5 }, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel={a.label}>
              <Text style={s.icon}>{a.icon}</Text>
              <Text style={s.itemT} numberOfLines={2}>{a.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
        </>)}

        {/* Bảng nổi phía dưới: thiền tại chỗ, công quả, đứng dậy */}
        <View style={[s.bottomFloat, panel && { left: 8, right: 8 }]} pointerEvents="box-none">
          {!standing && !meditate && !chore.open && (
            <Pressable onPress={() => { sceneRef.current?.standUp(); setStanding(true); }} style={s.stand} accessibilityRole="button">
              <Text style={s.standT}>Đứng dậy</Text>
            </Pressable>
          )}
          {meditate && (
            <MeditatePanel
              onClose={() => {
                setMeditate(false);
                sceneRef.current?.standUp();
                setStanding(true);
              }}
            />
          )}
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
                  <Btn label="Nhận chổi" small onPress={() => void choreDo('take')} disabled={chore.busy} />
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
        </View>
      </View>

      <AdBanner bottomInset={insets.bottom} />

      {/* Cửa hàng dạng popup ngay trong chùa: mua xong bấm "Xong, quay lại" là về chọn lễ vật */}
      <Modal visible={shop} animationType="slide" onRequestClose={() => closeShop()} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: C.bg }}>
          <View style={{ flex: 1 }}>
            <ShopScreen top={insets.top} initial="flower" onClose={() => closeShop()} />
          </View>
          <AdBanner bottomInset={insets.bottom} />
        </View>
      </Modal>

      <Sheet open={sheet === 'offer'} onClose={() => { setSheet(null); setPick(null); }} title={pick ? `Đặt ${pick.name.toLowerCase()} ở đâu?` : 'Dâng lễ vật'} bottom={insets.bottom}>
        {pick ? (
          <View style={{ gap: 10 }}>
            <Text style={k.muted}>Bàn lễ nhìn từ phía bạn đứng. Ô đã có đồ sẽ được thay bằng lễ vật mới.</Text>
            {[['trai-ngoai', 'trai-trong', 'phai-trong', 'phai-ngoai'], ['truoc-trai', 'truoc-phai']].map((row, i) => (
              <View key={i} style={s.slotRow}>
                {row.map((id) => {
                  const sl = slots.find((x) => x.id === id);
                  if (!sl) return null;
                  return (
                    <Pressable key={id} onPress={() => void offerItem(pick, id)} disabled={busy} style={[s.slot, sl.taken && s.slotTaken]} accessibilityRole="button" accessibilityLabel={`${sl.label}${sl.taken ? ', đã có lễ vật' : ''}`}>
                      <Text style={s.slotT}>{sl.label}</Text>
                      {sl.taken ? <Text style={s.slotS}>đã có</Text> : null}
                    </Pressable>
                  );
                })}
              </View>
            ))}
            <View style={s.slotTable} accessibilityElementsHidden>
              <Text style={s.slotTableT}>Lư hương · bàn lễ</Text>
            </View>
            <Btn label="Chọn lễ vật khác" kind="ghost" small onPress={() => setPick(null)} />
          </View>
        ) : offerables.length ? (
          <ScrollView contentContainerStyle={{ gap: 8 }}>
            {offerables.map((it) => (
              <Pressable key={it.id} onPress={() => setPick(it)} disabled={busy} style={s.row} accessibilityRole="button" accessibilityLabel={`${it.name}, còn ${inv[it.id]}`}>
                <View style={[s.dot, { backgroundColor: hex(it.color) }]} />
                <Text style={[k.body, { flex: 1 }]}>{it.name}</Text>
                <Text style={s.qty}>{`× ${inv[it.id]}`}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={k.body}>Túi đồ chưa có hoa, quả hay đèn.</Text>
            <Btn label="Mua lễ vật" onPress={() => setShop(true)} />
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

      <Modal visible={chanting} animationType="slide" onRequestClose={() => setChanting(false)}>
        <ChantScreen sect={sect.style} subtitle={temple.name} onClose={() => setChanting(false)} insets={insets} />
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
  top: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: 8 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#120c09cc', borderRadius: 14, padding: 6, borderWidth: 1, borderColor: C.line },
  back: { width: TOUCH, height: TOUCH, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: C.panel },
  backT: { color: C.ink, fontSize: 24, lineHeight: 24, marginTop: -2 },
  backS: { color: C.muted, fontSize: 9, fontWeight: '700', marginTop: -2 },
  name: { color: C.ink, fontSize: 16, fontWeight: '700' },
  meta: { color: C.muted, fontSize: 12 },
  music: { width: TOUCH, height: TOUCH, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line },
  col: { position: 'absolute', width: 66, bottom: 8 },
  colIn: { gap: 6, paddingBottom: 8 },
  item: { width: 66, minHeight: 58, borderRadius: 14, paddingVertical: 6, paddingHorizontal: 2, alignItems: 'center', justifyContent: 'center', backgroundColor: '#120c09cc', borderWidth: 1, borderColor: C.line },
  itemOn: { backgroundColor: C.gold, borderColor: C.gold },
  act: { backgroundColor: '#5a1410dd', borderColor: C.gold },
  icon: { fontSize: 22, lineHeight: 26 },
  itemT: { color: C.ink, fontSize: 10.5, fontWeight: '700', textAlign: 'center', marginTop: 2 },
  bottomFloat: { position: 'absolute', left: 76, right: 76, bottom: 8, alignItems: 'stretch' },
  stand: { alignSelf: 'center', minHeight: TOUCH, paddingHorizontal: 18, borderRadius: 12, backgroundColor: C.gold, justifyContent: 'center' },
  standT: { color: '#17110d', fontWeight: '700' },
  chore: { padding: 12, borderRadius: 14, backgroundColor: '#120c09ee', borderWidth: 1, borderColor: C.gold, gap: 6 },
  choreBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: TOUCH + 4, paddingHorizontal: 12, borderRadius: 12, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line },
  dot: { width: 18, height: 18, borderRadius: 9 },
  qty: { color: C.gold, fontWeight: '700' },
  slotRow: { flexDirection: 'row', gap: 6, justifyContent: 'center' },
  slot: { flex: 1, maxWidth: 120, minHeight: 56, borderRadius: 12, borderWidth: 1, borderColor: C.gold, backgroundColor: C.panel2, alignItems: 'center', justifyContent: 'center', padding: 4 },
  slotTaken: { borderColor: C.line, backgroundColor: C.panel },
  slotT: { color: C.ink, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  slotS: { color: C.muted, fontSize: 11 },
  slotTable: { alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8, backgroundColor: '#5a1410' },
  slotTableT: { color: C.gold, fontSize: 12 },
  prayer: { minHeight: 90, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.panel, color: C.ink, padding: 12, fontSize: 16, textAlignVertical: 'top' },
  pItem: { padding: 10, borderRadius: 10, backgroundColor: C.panel, gap: 2 },
  pName: { color: C.gold, fontWeight: '700', fontSize: 13 },
});
