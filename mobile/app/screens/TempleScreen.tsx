import { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Share, Vibration, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { createTempleScene, HALL_VIEWS, type ChorePhase, type PlayerAct, type TempleScene, type ViewName } from '../../../src/three/templeScene';
import { getAvatar, getInventory, donate, useItem, type Inventory } from '../../../src/lib/shop';
import { addPrayer, getPrayers, joinTemple, offer, recordVisit, type LiveRoom } from '../../../src/lib/api';
import { config } from '../../../src/lib/config';
import { doneToday, journal, logMerit, markDone, setMeritPlace, stamp } from '../../../src/lib/progress';
import { dailyQuests, type QuestId } from '../../../src/data/quests';
import { today } from '../../../src/lib/shop';
import { isHolyToday } from '../../../src/lib/lunar';
import { LAY_PERIOD } from '../../../src/sim/pose';
import { CATALOG, type CatalogItem, type ItemCategory } from '../../../src/data/catalog';
import type { OfferingKind, Prayer, Sect, Temple } from '../../../src/types';
import { ExpoEngine, mobileQuality } from '../gl/ExpoEngine';
import { sfx, startDrone, stopDrone, warmSounds } from '../audio/sound';
import { kv } from '../lib/storage';
import { errText, highGfx, setLastTemple, toast, useBalance, useProgressTick } from '../state';
import { RejoiceCard } from '../ui/RejoiceCard';
import { reminderPrefs, setReminderPrefs } from '../lib/reminders';
import { C, TOUCH } from '../theme';
import { AdBanner } from '../ui/AdBanner';
import { Balance, Btn, Sheet, k } from '../ui/kit';
import { MeditatePanel } from '../ui/MeditatePanel';
import { hex, ShopScreen } from './ShopScreen';
import { ChantPanel } from '../ui/ChantPanel';
import { StatueIcon } from '../ui/StatueIcon';
import { CoachMarks } from '../ui/CoachMarks';
import { TEACHINGS, teachingFor } from '../../../src/data/teachings';
import { activeEvent } from '../../../src/data/events';
import { track } from '../lib/telemetry';

type Zone = 'hall' | 'yard';
type SpaceId = ViewName | 'walk';
/**
 * Dải "nơi đến" dưới thanh trên, theo chỗ nhân vật đang đứng (không lặp với dải việc làm ở đáy):
 * - ngoài sân: cổng, sân, toàn cảnh, vào chánh điện
 * - trong điện: toàn điện, bàn Phật, Quan Âm, Địa Tạng, ra sân
 */
type Icon = string | 'buddha' | 'guanyin' | 'ksitigarbha';
const YARD_SPACES: { id: SpaceId; icon: Icon; label: string }[] = [
  { id: 'gate', icon: '⛩️', label: 'Cổng' },
  { id: 'court', icon: '🌳', label: 'Sân chùa' },
  { id: 'garden', icon: '🗺️', label: 'Toàn cảnh' },
  { id: 'hall', icon: '🏯', label: 'Chánh điện' },
  { id: 'walk', icon: '🚶', label: 'Đi bộ' },
];
const HALL_SPACES: { id: SpaceId; icon: Icon; label: string }[] = [
  { id: 'hall', icon: '🏯', label: 'Toàn điện' },
  { id: 'inside', icon: 'buddha', label: 'Bàn Phật' },
  { id: 'guanyin', icon: 'guanyin', label: 'Quan Âm' },
  { id: 'ksitigarbha', icon: 'ksitigarbha', label: 'Địa Tạng' },
  { id: 'court', icon: '🌳', label: 'Ra sân' },
  { id: 'walk', icon: '🚶', label: 'Đi bộ' },
];
const FIRST_KEY = 'dichua:first-visit';
const OFFER_TEXT: Record<OfferingKind, string> = {
  votive: 'dâng sớ',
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
 * - Trên: tên chùa + dải nơi đến (cổng, sân, chánh điện, bàn thờ phụ…). Dưới: dải việc làm ở chỗ đang đứng
 *   (tối đa 4 nút + "Thêm việc"). Giữa màn để trống cho cảnh 3D; nút 👁 ẩn hết cho thoáng.
 * - Chạm mặt đất ⇒ đi tới; chạm bồ đoàn ⇒ tới ngồi, bảng thiền hiện ngay trên cảnh.
 * - Kéo để xoay (chỉ ngoài sân), chụm để phóng to. Không có menu dưới ⇒ banner sát đáy.
 */
export function TempleScreen({ temple, sect, onBack, insets }: { temple: Temple; sect: Sect; onBack: () => void; insets: { top: number; bottom: number } }) {
  const engineRef = useRef<ExpoEngine | null>(null);
  const sceneRef = useRef<TempleScene | null>(null);
  const roomRef = useRef<LiveRoom | null>(null);
  const size = useRef({ w: 1, h: 1 });
  // sự kiện mùa lễ đang diễn ra (trang trí sân, lời chào); tắt gấp được bằng app_config.disabledEvents
  const season = useMemo(() => activeEvent(new Date(), config().disabledEvents), []);
  const balance = useBalance();
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<SpaceId>('gate');
  const [zone, setZone] = useState<Zone>('yard');
  const [available, setAvailable] = useState<string[]>(['gate', 'court', 'garden', 'hall', 'inside']);
  const [bells, setBells] = useState({ yard: false, hall: false });
  const [standing, setStanding] = useState(true);
  const [sheet, setSheet] = useState<'offer' | 'donate' | 'prayer' | 'votive' | 'more' | null>(null);
  const [chanting, setChanting] = useState(false);
  const [meditate, setMeditate] = useState(false);
  const [inv, setInv] = useState<Inventory>({});
  const [load, setLoad] = useState({ p: 0.02, label: 'Chuẩn bị' });
  // các dải nút: ẩn / hiện (nhớ lựa chọn), hướng dẫn lần đầu, "đang đi tới…"
  const [cols, setCols] = useState(() => kv.getItem('dichua:cols') !== '0');
  const toggleCols = () => {
    kv.setItem('dichua:cols', cols ? '0' : '1');
    setCols(!cols);
  };
  const [coach, setCoach] = useState(() => !kv.getItem('dichua:coach-v2'));
  // Lần viếng đầu có dẫn dắt (vào điện → thắp hương → thỉnh chuông → tùy hỷ); xong thì gợi ý việc trong ngày
  const [firstVisit, setFirstVisit] = useState(() => kv.getItem(FIRST_KEY) !== 'done');
  const enteredAt = useRef(new Date().toISOString());
  const [rejoice, setRejoice] = useState<null | { first: boolean; then?: () => void }>(null);
  const rejoiced = useRef(false);
  const [askRemind, setAskRemind] = useState(false);
  const progressTick = useProgressTick();
  const [walking, setWalking] = useState(false);
  const [ceremony, setCeremony] = useState(false);
  const [teaching, setTeaching] = useState<string | null>(null);
  const teachIdx = useRef(Math.floor(Date.now() / 86400000)); // mỗi ngày bắt đầu từ một lời khác
  const loadQuote = useMemo(() => teachingFor(teachIdx.current + 3), []); // lời nhắc lúc chờ mở cổng
  const soundOn = useRef(true);
  const [holding, setHolding] = useState<CatalogItem | null>(null);
  const [targets, setTargets] = useState<ReturnType<TempleScene['altarTargets']>>(null);
  const [shop, setShop] = useState<ItemCategory | null>(null);
  const closeShop = () => {
    setShop(null);
    void getInventory().then(setInv).catch(() => {});
  };
  const [busy, setBusy] = useState(false);
  const [presence, setPresence] = useState(1);
  const [music, setMusic] = useState(kv.getItem(MUSIC_KEY) !== 'off');
  const [chore, setChore] = useState<{ open: boolean; phase: ChorePhase; loose: number; pile: number; carried: number; busy: boolean }>({ open: false, phase: 'idle', loose: 0, pile: 0, carried: 0, busy: false });

  useEffect(() => {
    warmSounds();
    void getInventory().then(setInv).catch(() => {});
    setLastTemple(temple, sect);
    setMeritPlace(temple.name);
    return () => {
      setMeritPlace('');
      stopDrone();
      roomRef.current?.leave();
      roomRef.current = null;
      if (engineRef.current?.lastFps) track('temple_fps', { slug: temple.slug, fps: Math.round(engineRef.current.lastFps) });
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
    const t0 = Date.now();
    const scene = await createTempleScene(
      engine,
      { slug: temple.slug, name: temple.name, size: temple.size, style: sect.style, style_overrides: temple.style_overrides },
      'gate',
      {
        player: avatar,
        onProgress: (p, label) => setLoad({ p, label }),
        festive: !!isHolyToday(),
        decor: season?.decor,
        onStep: (hard) => {
          if (soundOn.current) sfx.step(hard);
        },
        onCeremony: (on) => setCeremony(on),
      },
    );
    if (engineRef.current !== engine) {
      scene.dispose();
      return;
    }
    // biên dịch shader trong lúc còn màn chờ (không giật khi bắt đầu xoay / đi)
    try {
      engine.renderer.compile(engine.scene, engine.camera);
    } catch {
      // một số máy không hỗ trợ: bỏ qua, shader biên dịch khi vẽ lần đầu
    }
    console.warn(`[dichua] dựng chùa ${temple.slug}: ${Date.now() - t0} ms`);
    track('temple_ready', { slug: temple.slug, ms: Date.now() - t0, tier: highGfx() ? 'high' : 'low', event: season?.id ?? '' });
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
    toast(p.count === 1 ? `Đã đóng dấu ${temple.name} vào hộ chiếu` : `Thăm ${temple.name} lần thứ ${p.count}`);
    if (season) setTimeout(() => toast(`🏮 ${season.name}: ${season.greeting}`), 2600);
  };

  // Không gian hiện tại theo VỊ TRÍ NHÂN VẬT (không theo góc nhìn): việc trong chánh điện
  // (thắp hương, lễ vật, tụng kinh, thiền…) chỉ hiện khi nhân vật đã bước vào trong
  useEffect(() => {
    if (!ready) return;
    const id = setInterval(() => {
      const z = sceneRef.current?.zone();
      if (z) setZone(z);
      setWalking(!!sceneRef.current?.isWalking());
    }, 500);
    return () => clearInterval(id);
  }, [ready]);

  // Nhạc thiền theo tông, khác nhau ngoài sân và trong chánh điện (tạm tắt khi mở màn tụng kinh)
  useEffect(() => {
    if (!ready || !music || chanting) {
      stopDrone();
      return;
    }
    startDrone(sect.style, zone === 'hall' ? 0.3 : 0.22, zone);
  }, [ready, music, chanting, zone]);
  // Nút Back của Android khi đang tụng: đóng bảng tụng (không rời chùa)
  useEffect(() => {
    if (!chanting) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setChanting(false);
      sceneRef.current?.standUp();
      setStanding(true);
      return true;
    });
    return () => sub.remove();
  }, [chanting]);
  useEffect(() => {
    if (chanting) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (rejoice) return true;
      if (!rejoiced.current && deeds.length) {
        leave();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  });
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

  // Giờ công phu: báo, chuông mở đầu + mõ đều tay; đang thiền / tụng thì không chen tiếng
  useEffect(() => {
    if (ceremony) toast('🔔 Giờ công phu — đại chúng an toạ, mời bạn cùng ngồi tịnh');
  }, [ceremony]);
  useEffect(() => {
    if (!ceremony || chanting || meditate) return;
    sfx.bell();
    let n = 0;
    const id = setInterval(() => {
      n++;
      if (n % 14 === 0) sfx.smallBell();
      else sfx.mo();
    }, 900);
    return () => {
      clearInterval(id);
      sfx.bell();
    };
  }, [ceremony, chanting, meditate]);

  // Có bảng che nửa màn hình / đang ngồi yên: vẽ 30 khung/giây là đủ mượt, đỡ nóng máy
  useEffect(() => {
    engineRef.current?.setFpsCap(chanting || meditate || sheet ? 30 : 60);
  }, [chanting, meditate, sheet, ready]);

  // bước chân: tắt khi đang tụng / thiền (đã có tiếng riêng)
  useEffect(() => {
    soundOn.current = !chanting && !meditate;
  }, [chanting, meditate]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    size.current = { w: width, h: height };
  };

  const onTap = (x: number, y: number) => {
    const sc = sceneRef.current;
    if (!sc) return;
    const { w, h } = size.current;
    const r = sc.tapScreen((x / w) * 2 - 1, -(y / h) * 2 + 1);
    if (r) Vibration.vibrate(8); // rung nhẹ xác nhận chạm
    if (r === 'taken') toast('Bồ đoàn này đã có người ngồi');
    else if (r === 'monk') {
      setTeaching(teachingFor(teachIdx.current++));
      markDone('teaching');
    }
    else if (r === 'door') void go('hall'); // chạm cửa chánh điện ⇒ mở cửa bước vào, khung bao quát
    else if (r?.startsWith('slot:')) void placeAt(r.slice(5)); // chạm vòng sáng trên bàn lễ
    else if (r === 'hold') toast(targets?.length ? 'Chạm vào một ô tròn trên bàn thờ để đặt lễ vật' : 'Đợi bạn tới sát bàn thờ đã nhé');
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

  // Chọn góc chánh điện / bàn thờ ⇒ nhân vật cũng bước vào trong; chọn cổng / sân ⇒ nhân vật ra sân
  const go = async (v: SpaceId) => {
    const sc = sceneRef.current;
    if (!sc) return;
    setView(v);
    if (v === 'walk') return sc.follow();
    const hallView = (HALL_VIEWS as readonly string[]).includes(v);
    const move = hallView ? sc.enterHall() : v === 'gate' || v === 'court' ? sc.leaveHall() : Promise.resolve(true);
    await Promise.all([sc.go(v), move]);
    setZone(sc.zone());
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
    logMerit('Thỉnh chuông');
    void offer(temple.id, 'bell').catch(() => {});
    markDone('bell');
  };

  // Lễ vật: chọn món trong túi đồ ⇒ nhân vật cầm trên tay, tự đi tới trước bàn thờ;
  // sát bàn thờ thì trên bàn hiện các ô tròn ⇒ chạm ô nào đặt vào ô đó
  const holdPick = async (it: CatalogItem) => {
    const sc = sceneRef.current;
    if (!sc) return;
    setSheet(null);
    setMeditate(false);
    setHolding(it);
    setStanding(true);
    toast(`Đang cầm ${it.name.toLowerCase()} — tới sát bàn thờ để chọn chỗ đặt`);
    await sc.holdItem({ id: it.id, kind: it.category as 'flower' | 'fruit' | 'lamp', color: it.color });
  };
  const putAway = () => {
    void sceneRef.current?.holdItem(null);
    setHolding(null);
    setTargets(null);
  };
  const placeAt = async (slotId: string) => {
    const sc = sceneRef.current;
    const it = holding;
    if (!sc || !it || busy) return;
    setBusy(true);
    try {
      const left = await useItem(it.id, temple.id);
      setInv((v) => ({ ...v, [it.id]: left }));
      setTargets(null);
      const done = await sc.placeHeld(slotId);
      if (!done) {
        // chỗ lễ đông người: vẫn đặt lễ vật lên bàn để không mất đồ đã dùng
        void sc.holdItem(null);
        if (it.category === 'flower') sc.offerFlower(it.color);
        else if (it.category === 'fruit') sc.offerFruit(it.color);
        else sc.lightLamp();
      }
      setStanding(true); // đặt xong vẫn đứng (không hiện nút "Đứng dậy" thừa)
      setHolding(null);
      markDone('offer', `Dâng ${it.name.toLowerCase()}`);
      toast(`Đã dâng ${it.name.toLowerCase()}`);
    } catch (e) {
      toast(errText(e));
    } finally {
      setBusy(false);
    }
  };
  // Theo dõi chỗ các ô tròn trên màn hình khi đang cầm lễ vật
  useEffect(() => {
    if (!holding || busy) {
      setTargets(null);
      return;
    }
    let last = '';
    const id = setInterval(() => {
      const t = sceneRef.current?.altarTargets() ?? null;
      const key = JSON.stringify(t); // chỉ vẽ lại khi các ô tròn thực sự dịch chuyển
      if (key !== last) {
        last = key;
        setTargets(t);
      }
    }, 150);
    return () => clearInterval(id);
  }, [holding, busy]);

  // Dâng sớ: dùng 1 lá sớ trong túi ⇒ nhân vật tới án, vái, đặt sớ lên khay (cuộn sớ cất vào hòm)
  const petition = async (it: CatalogItem) => {
    const sc = sceneRef.current;
    if (!sc) return;
    setBusy(true);
    try {
      const left = await useItem(it.id, temple.id);
      setInv((v) => ({ ...v, [it.id]: left }));
      setSheet(null);
      await sc.offerPetition();
      markDone('petition', `Dâng ${it.name.toLowerCase()}`);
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

  // Dải đáy: việc làm theo không gian (ngoài sân không ngồi thiền, trong điện không quét sân).
  // Thứ tự = ưu tiên: 4 việc đầu hiện ngay, còn lại trong "Thêm việc".
  const hallActions: { icon: string; label: string; run: () => void }[] = [
    { icon: '🕯️', label: 'Thắp hương', run: () => void incense() },
    { icon: '🌸', label: 'Lễ vật', run: () => setSheet('offer') },
    { icon: '📖', label: 'Tụng kinh', run: () => { void perform('chant'); setChanting(true); } },
    { icon: '🧘', label: 'Ngồi thiền', run: () => void sitMeditate() },
    { icon: '🙏', label: 'Lạy Phật', run: () => void perform('kneel', LAY_PERIOD * 3).then((ok) => ok && logMerit('Lạy Phật')) }, // ba lạy
    ...(bells.hall ? [{ icon: '🔔', label: 'Thỉnh chuông', run: () => void ringBell() }] : []),
    { icon: '💰', label: 'Phước sương', run: () => setSheet('donate') },
    { icon: '✍️', label: 'Lời nguyện', run: () => setSheet('prayer') },
  ];
  const yardActions: { icon: string; label: string; run: () => void }[] = [
    ...(bells.yard ? [{ icon: '🔔', label: 'Thỉnh chuông', run: () => void ringBell() }] : []),
    ...(sceneRef.current?.hasPetition ? [{ icon: '📜', label: 'Dâng sớ', run: () => setSheet('votive') }] : []),
    { icon: '🧹', label: 'Công quả', run: () => { setMeditate(false); setChore((v) => ({ ...v, open: true })); void go('walk'); } },
    { icon: '✍️', label: 'Lời nguyện', run: () => setSheet('prayer') },
  ];
  const actions = zone === 'hall' ? hallActions : yardActions;
  const offerables = CATALOG.filter((i) => i.consumable && i.category !== 'votive' && (inv[i.id] ?? 0) > 0);
  const votives = CATALOG.filter((i) => i.category === 'votive' && (inv[i.id] ?? 0) > 0);
  const DOCK_MAX = 5; // ≤ 5 nút thì hiện hết, hơn thì 4 nút + "Thêm việc"
  const dock = actions.length <= DOCK_MAX ? actions : actions.slice(0, DOCK_MAX - 1);
  const more = actions.length <= DOCK_MAX ? [] : actions.slice(DOCK_MAX - 1);
  const panel = meditate || chore.open || chanting;
  const bars = cols && !panel;
  const stripTop = insets.top + 66; // ngay dưới thanh trên
  const pillTop = bars ? stripTop + 62 : stripTop;
  const spaces = (zone === 'hall' ? HALL_SPACES : YARD_SPACES).filter((v) => v.id === 'walk' || available.includes(v.id));

  // Việc lành đã làm trong lần viếng này (từ sổ công đức) — cho gợi ý tiếp theo và màn tùy hỷ
  const deeds = useMemo(
    () => journal().filter((j) => j.at >= enteredAt.current && !j.text.startsWith('Thăm ')).map((j) => j.text.split(' · ')[0]).reverse(),
    [progressTick],
  );
  const doneNow = doneToday();
  const allBells = bells.hall || bells.yard;
  const next: { label: string; run: () => void } | null = (() => {
    if (!ready || panel || holding) return null;
    if (firstVisit) {
      if (!doneNow.includes('incense') && zone !== 'hall') return { label: 'Vào chánh điện', run: () => void go('hall') };
      if (!deeds.some((d) => d.startsWith('Thắp'))) return { label: 'Thắp nén hương đầu tiên', run: () => void incense() };
      if (allBells && !deeds.includes('Thỉnh chuông')) return { label: 'Thỉnh một hồi chuông', run: () => void ringBell() };
      return { label: 'Tùy hỷ lần viếng đầu', run: () => finishFirstVisit() };
    }
    const todo = dailyQuests(today()).find((q) => !doneNow.includes(q));
    const act: Partial<Record<QuestId, { label: string; run: () => void }>> = {
      incense: { label: 'Thắp hương', run: () => void incense() },
      offer: { label: 'Dâng lễ vật', run: () => setSheet('offer') },
      donate: { label: 'Gieo phước sương', run: () => setSheet('donate') },
      chant: { label: 'Tụng một bài kinh', run: () => { void perform('chant'); setChanting(true); } },
      meditate: { label: 'Ngồi thiền 5 phút', run: () => void sitMeditate() },
      sweep: { label: 'Công quả quét sân', run: () => { setChore((v) => ({ ...v, open: true })); void go('walk'); } },
      bell: allBells ? { label: 'Thỉnh chuông', run: () => void ringBell() } : undefined,
      petition: sceneRef.current?.hasPetition ? { label: 'Dâng sớ cầu an', run: () => setSheet('votive') } : undefined,
      teaching: { label: 'Nghe thầy nhắc', run: () => toast('Chạm vào thầy đứng trước chánh điện') },
    };
    return todo ? act[todo] ?? null : null;
  })();
  const finishFirstVisit = () => {
    kv.setItem(FIRST_KEY, 'done');
    setFirstVisit(false);
    rejoiced.current = true;
    track('onboard_done');
    setRejoice({ first: true });
  };
  // Rời chùa sau khi đã làm việc lành ⇒ màn tùy hỷ trước khi về bản đồ (1 lần mỗi lần viếng)
  const leave = () => {
    if (!rejoiced.current && deeds.length) {
      rejoiced.current = true;
      setRejoice({ first: false, then: onBack });
      return;
    }
    onBack();
  };

  return (
    <View style={s.root}>
      <View style={{ flex: 1 }}>
        <View style={s.stage} onLayout={onLayout} {...gesture.panHandlers}>
          <GLView style={StyleSheet.absoluteFill} onContextCreate={(gl) => void onContextCreate(gl)} />
          {!ready && (
            <View style={s.loading}>
              <Text style={s.loadLotus}>🪷</Text>
              <Text style={s.loadK}>Đang mở cổng</Text>
              <Text style={s.loadT} numberOfLines={2}>{temple.name}</Text>
              {temple.province ? <Text style={s.loadS}>{temple.province}</Text> : null}
              <View style={s.loadBar} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(load.p * 100) }}>
                <View style={[s.loadFill, { width: `${Math.round(load.p * 100)}%` }]} />
              </View>
              <Text style={s.loadS}>{load.label}</Text>
              {/* Lời nhắc trong lúc chờ: lần chờ cũng là lúc lắng lòng, không chỉ nhìn thanh tải */}
              <Text style={s.loadQ}>{`“${loadQuote}”`}</Text>
            </View>
          )}
        </View>

        {/* Thanh trên: quay lại, tên chùa, nhạc thiền, số dư */}
        <View style={[s.top, { paddingTop: insets.top + 6 }]} pointerEvents="box-none">
          <View style={s.topRow}>
            <Pressable onPress={leave} style={s.back} accessibilityRole="button" accessibilityLabel="Về bản đồ chùa">
              <Text style={s.backT}>‹</Text>
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={s.name} numberOfLines={1}>{temple.name}</Text>
              <Text style={s.meta} numberOfLines={1}>{`${zone === 'hall' ? 'Chánh điện' : 'Sân chùa'}${presence > 1 ? ` · ${presence} người đang thăm` : ''}`}</Text>
            </View>
            <Balance value={balance} />
          </View>
        </View>

        {/* Nút phụ (ẩn/hiện các nút, nhạc thiền) dọc mép phải dưới dải nơi đến: nhường chỗ cho tên chùa */}
        {!panel && (
          <View style={[s.side, { top: pillTop }]}>
            <Pressable onPress={toggleCols} style={[s.music, s.sideBtn, !cols && { borderColor: C.gold }]} accessibilityRole="switch" accessibilityState={{ checked: cols }} accessibilityLabel="Hiện các nút trên cảnh">
              <Text style={{ color: cols ? C.muted : C.gold, fontSize: 17 }}>{cols ? '◉' : '◎'}</Text>
            </Pressable>
            <Pressable onPress={toggleMusic} style={[s.music, s.sideBtn, music && { borderColor: C.gold }]} accessibilityRole="switch" accessibilityState={{ checked: music }} accessibilityLabel="Nhạc thiền">
              <Text style={{ color: music ? C.gold : C.muted, fontSize: 18 }}>♪</Text>
            </Pressable>
          </View>
        )}

        {/* Đang tự đi tới đâu đó */}
        {walking && !panel ? (
          <View style={[s.walkPill, { top: pillTop }]} pointerEvents="none" accessibilityLiveRegion="polite">
            <Text style={s.walkT}>🚶 Đang đi tới…</Text>
          </View>
        ) : ceremony && !panel ? (
          <View style={[s.walkPill, { top: pillTop }]} pointerEvents="none" accessibilityLiveRegion="polite">
            <Text style={s.walkT}>🪷 Giờ công phu</Text>
          </View>
        ) : null}

        {/* Việc tiếp theo: lần viếng đầu dẫn từng bước, sau đó gợi ý việc lành trong ngày */}
        {next && !walking && !busy && !coach ? (
          <Pressable onPress={next.run} style={[s.nextPill, { bottom: bars ? DOCK_H + 10 : 14 }]} accessibilityRole="button" accessibilityLabel={`Việc tiếp theo: ${next.label}`}>
            <Text style={s.nextK}>{firstVisit ? 'Lần viếng đầu' : 'Gợi ý'}</Text>
            <Text style={s.nextT} numberOfLines={1}>{`${next.label}  ›`}</Text>
          </Pressable>
        ) : null}

        {/* Dải nơi đến (trên) — chia đều bề ngang, không phải cuộn, không che giữa cảnh */}
        {bars && (
          <View style={[s.strip, { top: stripTop }]} accessibilityRole="tablist">
            {spaces.map((v) => {
              const on = view === v.id;
              return (
                <Pressable key={v.id} onPress={() => void go(v.id)} disabled={!ready} style={[s.space, on && s.spaceOn]} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={v.label}>
                  {v.icon === 'buddha' || v.icon === 'guanyin' || v.icon === 'ksitigarbha' ? (
                    <StatueIcon kind={v.icon} color={on ? '#17110d' : '#e8bd62'} />
                  ) : (
                    <Text style={s.spaceI}>{v.icon}</Text>
                  )}
                  <Text style={[s.spaceT, on && { color: '#17110d' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{v.label}</Text>
                </Pressable>
              );
            })}
          </View>
        )}

        {/* Dải việc làm (đáy, ngay trên banner): ngón cái với tới, cảnh giữa thoáng */}
        {bars && (
          <View style={s.dock}>
            {dock.map((a) => (
              <Pressable key={a.label} onPress={a.run} disabled={!ready || busy} style={({ pressed }) => [s.act, (!ready || busy) && { opacity: 0.5 }, pressed && s.actOn]} accessibilityRole="button" accessibilityLabel={a.label}>
                <Text style={s.actI}>{a.icon}</Text>
                <Text style={s.actT} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{a.label}</Text>
              </Pressable>
            ))}
            {more.length ? (
              <Pressable onPress={() => setSheet('more')} disabled={!ready || busy} style={({ pressed }) => [s.act, s.actMore, (!ready || busy) && { opacity: 0.5 }, pressed && s.actOn]} accessibilityRole="button" accessibilityLabel="Thêm việc">
                <Text style={[s.actI, { color: C.gold }]}>⋯</Text>
                <Text style={s.actT}>Thêm</Text>
              </Pressable>
            ) : null}
          </View>
        )}

        {/* Tụng kinh: popup nửa màn hình dưới, phía trên vẫn thấy nhân vật quỳ trước bàn thờ */}
        {chanting && (
          <ChantPanel
            sect={sect.style}
            title={`Tụng kinh · ${temple.name}`}
            onClose={() => {
              setChanting(false);
              sceneRef.current?.standUp();
              setStanding(true);
            }}
            style={s.chant}
          />
        )}

        {/* Ô tròn trên bàn thờ (chỉ hiện khi cầm lễ vật đứng sát bàn): chạm để đặt */}
        {holding && !busy && targets?.map((t) => (
          <Pressable
            key={t.id}
            onPress={() => void placeAt(t.id)}
            style={[s.target, { left: ((t.nx + 1) / 2) * size.current.w - 22, top: ((1 - t.ny) / 2) * size.current.h - 22 }]}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`Đặt ở ${t.label}${t.taken ? ', thay lễ vật cũ' : ''}`}
          >
          </Pressable>
        ))}

        {/* Bảng nổi phía dưới: thiền tại chỗ, công quả, đứng dậy */}
        <View style={[s.bottomFloat, bars && { bottom: DOCK_H + 14 }]} pointerEvents="box-none">
          {holding && (
            <View style={s.hold} accessibilityLiveRegion="polite">
              <Text style={[s.standT, { flex: 1, color: C.ink }]} numberOfLines={2}>
                {targets?.length ? `Chạm ô tròn trên bàn thờ để đặt ${holding.name.toLowerCase()}` : `Đang cầm ${holding.name.toLowerCase()}`}
              </Text>
              {!targets?.length ? <Btn label="Tới bàn thờ" small onPress={() => void holdPick(holding)} /> : null}
              <Btn label="Cất" small kind="ghost" onPress={putAway} />
            </View>
          )}
          {!standing && !meditate && !chore.open && !holding && !chanting && (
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

      {/* Không quảng cáo khi đang thiền / tụng kinh (giữ không gian tĩnh lặng); vẫn cố định sát đáy lúc khác */}
      {meditate || chanting ? <View style={{ height: insets.bottom }} /> : <AdBanner bottomInset={insets.bottom} />}

      {/* Hướng dẫn lần đầu: phủ trên mọi nút */}
      {ready && coach ? (
        <CoachMarks
          onDone={() => {
            kv.setItem('dichua:coach-v2', '1');
            setCoach(false);
            if (firstVisit) track('onboard_start');
          }}
        />
      ) : null}

      <RejoiceCard
        open={!!rejoice}
        temple={temple.name}
        deeds={deeds}
        first={rejoice?.first}
        onClose={() => {
          const then = rejoice?.then;
          const first = rejoice?.first;
          setRejoice(null);
          // ngay sau lần viếng đầu trọn vẹn: hỏi (1 lần) có muốn được nhắc rằm, mùng một không
          if (first && !reminderPrefs().asked) setAskRemind(true);
          then?.();
        }}
      />

      <Sheet open={askRemind} onClose={() => { setAskRemind(false); void setReminderPrefs({ holy: false }); }} title="Nhắc ngày rằm, mùng một?" bottom={insets.bottom}>
        <Text style={[k.body, { marginBottom: 12 }]}>App gửi một lời nhắc nhẹ lúc 6:30 sáng ngày rằm, mùng một và các ngày lễ lớn. Không quá một thông báo mỗi ngày, tắt được trong Cá nhân.</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Btn label="Để sau" kind="ghost" onPress={() => { setAskRemind(false); void setReminderPrefs({ holy: false }); }} />
          </View>
          <View style={{ flex: 1 }}>
            <Btn
              label="Nhắc tôi"
              onPress={() => {
                setAskRemind(false);
                void setReminderPrefs({ holy: true }).then((ok) => toast(ok ? 'Đã bật nhắc rằm, mùng một' : 'Máy chưa cho phép thông báo'));
              }}
            />
          </View>
        </View>
      </Sheet>

      {/* Cửa hàng dạng popup ngay trong chùa: mua xong bấm "Xong, quay lại" là về chọn lễ vật */}
      <Modal visible={!!shop} animationType="slide" onRequestClose={() => closeShop()} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: C.bg }}>
          <View style={{ flex: 1 }}>
            <ShopScreen top={insets.top} initial={shop ?? 'flower'} onClose={() => closeShop()} />
          </View>
          <AdBanner bottomInset={insets.bottom} />
        </View>
      </Modal>

      <Sheet open={sheet === 'more'} onClose={() => setSheet(null)} title={zone === 'hall' ? 'Việc khác trong chánh điện' : 'Việc khác ngoài sân'} bottom={insets.bottom}>
        <View style={s.moreGrid}>
          {more.map((a) => (
            <Pressable
              key={a.label}
              onPress={() => {
                setSheet(null);
                setTimeout(a.run, 250); // đợi bảng này đóng hẳn rồi mới mở bảng / làm việc kế
              }}
              style={({ pressed }) => [s.moreItem, pressed && s.actOn]}
              accessibilityRole="button"
              accessibilityLabel={a.label}
            >
              <Text style={s.actI}>{a.icon}</Text>
              <Text style={s.moreT} numberOfLines={1}>{a.label}</Text>
            </Pressable>
          ))}
        </View>
      </Sheet>

      <Sheet open={sheet === 'offer'} onClose={() => setSheet(null)} title="Chọn lễ vật cầm lên tay" bottom={insets.bottom}>
        {offerables.length ? (
          <ScrollView contentContainerStyle={{ gap: 8 }}>
            {offerables.map((it) => (
              <Pressable key={it.id} onPress={() => void holdPick(it)} disabled={busy} style={s.row} accessibilityRole="button" accessibilityLabel={`${it.name}, còn ${inv[it.id]}`}>
                <View style={[s.dot, { backgroundColor: hex(it.color) }]} />
                <Text style={[k.body, { flex: 1 }]}>{it.name}</Text>
                <Text style={s.qty}>{`× ${inv[it.id]}`}</Text>
              </Pressable>
            ))}
            <Btn label="Mua thêm lễ vật" kind="ghost" onPress={() => setShop('flower')} />
          </ScrollView>
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={k.body}>Túi đồ chưa có hoa, quả hay đèn.</Text>
            <Btn label="Mua lễ vật" onPress={() => setShop('flower')} />
          </View>
        )}
      </Sheet>

      <Sheet open={sheet === 'votive'} onClose={() => setSheet(null)} title="Án dâng sớ" bottom={insets.bottom}>
        {votives.length ? (
          <View style={{ gap: 8 }}>
            {votives.map((it) => (
              <Pressable key={it.id} onPress={() => void petition(it)} disabled={busy} style={s.row} accessibilityRole="button" accessibilityLabel={`Dâng ${it.name}, còn ${inv[it.id]}`}>
                <View style={[s.dot, { backgroundColor: hex(it.color) }]} />
                <Text style={[k.body, { flex: 1 }]}>{it.name}</Text>
                <Text style={s.qty}>{`× ${inv[it.id]}`}</Text>
              </Pressable>
            ))}
            <Btn label="Mua thêm sớ" kind="ghost" onPress={() => setShop('votive')} />
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={k.body}>Túi đồ chưa có sớ cầu an / cầu siêu.</Text>
            <Btn label="Mua sớ" onPress={() => setShop('votive')} />
          </View>
        )}
      </Sheet>

      <Sheet open={sheet === 'donate'} onClose={() => setSheet(null)} title="Thùng phước sương" bottom={insets.bottom}>
        <Text style={[k.muted, { marginBottom: 10 }]}>{`Gieo điểm Liên Hoa cúng dường ${temple.name}. Bạn đang có ${balance}.`}</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {AMOUNTS.map((a) => <Btn key={a} label={`${a}`} onPress={() => void give(a)} disabled={busy || balance < a} style={{ flex: 1 }} a11y={`Gieo ${a} điểm`} />)}
        </View>
      </Sheet>

      <Sheet open={!!teaching} onClose={() => setTeaching(null)} title="Thầy nhắc" bottom={insets.bottom}>
        <Text style={[k.body, { fontSize: 17, lineHeight: 26, marginBottom: 14 }]}>{teaching ?? ''}</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn label="Lời khác" kind="ghost" onPress={() => setTeaching(teachingFor(teachIdx.current++))} style={{ flex: 1 }} />
          <Btn
            label="Tuỳ hỷ"
            onPress={() => {
              logMerit('Nghe thầy nhắc: ' + (teaching ?? '').slice(0, 60));
              setTeaching(null);
            }}
            style={{ flex: 1 }}
          />
        </View>
        <Text style={[k.muted, { marginTop: 10 }]}>{`${TEACHINGS.length} lời nhắc ngắn — chạm thầy trước chánh điện để nghe.`}</Text>
      </Sheet>

      <PrayerSheet open={sheet === 'prayer'} onClose={() => setSheet(null)} temple={temple} bottom={insets.bottom} />

    </View>
  );
}

/** Viết lời nguyện + xem lại (riêng tư theo mặc định; công khai chỉ khi cờ từ xa bật). Nội dung người dùng chỉ hiển thị dạng chữ. */
function PrayerSheet({ open, onClose, temple, bottom }: { open: boolean; onClose: () => void; temple: Temple; bottom: number }) {
  const [text, setText] = useState('');
  const canPublic = config().publicPrayers;
  const [pub, setPub] = useState(canPublic);
  const [list, setList] = useState<Prayer[]>([]);
  const [sent, setSent] = useState('');
  useEffect(() => {
    if (open) void getPrayers(temple.id, 20).then(setList).catch(() => {});
  }, [open]);
  const send = async () => {
    try {
      const p = await addPrayer(temple.id, text, pub);
      setList((l) => [p, ...l]);
      logMerit('Gửi lời nguyện');
      setSent(text.trim());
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
        {canPublic ? <Switch value={pub} onValueChange={setPub} trackColor={{ true: C.gold }} accessibilityLabel="Công khai lời nguyện" /> : null}
        <Text style={[k.muted, { flex: 1 }]}>{canPublic && pub ? 'Công khai (mọi người viếng chùa đều thấy)' : 'Riêng tư — chỉ mình bạn xem lại được'}</Text>
        <Btn label="Gửi" small onPress={() => void send()} disabled={!text.trim()} />
      </View>
      {sent ? (
        <Btn
          label="Chia sẻ lời nguyện"
          kind="ghost"
          small
          onPress={() => void Share.share({ message: `🙏 Lời nguyện tại ${temple.name}:\n“${sent}”\n— gửi từ app Đi Chùa` }).catch(() => {})}
        />
      ) : null}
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

const DOCK_H = 68; // cao dải việc làm ở đáy
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  stage: { flex: 1 },
  loading: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 32, backgroundColor: C.bg },
  loadLotus: { fontSize: 44, marginBottom: 4 },
  loadK: { color: C.muted, fontSize: 13, letterSpacing: 2, textTransform: 'uppercase' },
  loadT: { color: C.gold, fontSize: 26, lineHeight: 32, fontFamily: 'serif', fontWeight: '700', textAlign: 'center' },
  loadBar: { width: '62%', height: 4, borderRadius: 2, backgroundColor: C.line, overflow: 'hidden', marginTop: 14 },
  loadFill: { height: 4, borderRadius: 2, backgroundColor: C.gold },
  loadS: { color: C.muted, fontSize: 12 },
  loadQ: { color: C.ink, opacity: 0.85, fontSize: 15, lineHeight: 23, fontFamily: 'serif', fontStyle: 'italic', textAlign: 'center', marginTop: 22 },
  top: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: 8 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#120c09cc', borderRadius: 14, padding: 6, borderWidth: 1, borderColor: C.line },
  back: { width: TOUCH, height: TOUCH, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: C.panel },
  backT: { color: C.ink, fontSize: 24, lineHeight: 24, marginTop: -2 },
  name: { color: C.ink, fontSize: 16, fontWeight: '700', fontFamily: 'serif' },
  meta: { color: C.muted, fontSize: 12 },
  music: { width: TOUCH, height: TOUCH, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line },
  strip: { position: 'absolute', left: 8, right: 8, flexDirection: 'row', gap: 4, padding: 4, borderRadius: 14, backgroundColor: '#120c09b3', borderWidth: 1, borderColor: C.line },
  space: { flex: 1, minHeight: TOUCH + 4, borderRadius: 10, paddingVertical: 3, paddingHorizontal: 1, alignItems: 'center', justifyContent: 'center' },
  spaceOn: { backgroundColor: C.gold },
  spaceI: { fontSize: 17, lineHeight: 21 },
  spaceT: { color: C.ink, fontSize: 11, fontWeight: '700', textAlign: 'center' },
  dock: { position: 'absolute', left: 8, right: 8, bottom: 8, height: DOCK_H, flexDirection: 'row', gap: 6, padding: 5, borderRadius: 18, backgroundColor: '#120c09e6', borderWidth: 1, borderColor: C.gold },
  act: { flex: 1, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#5a1410', paddingHorizontal: 2 },
  actMore: { flex: 0.8, backgroundColor: C.panel2 },
  actOn: { opacity: 0.75, transform: [{ scale: 0.97 }] },
  actI: { fontSize: 22, lineHeight: 26, color: C.ink },
  actT: { color: C.ink, fontSize: 12, fontWeight: '700', textAlign: 'center', marginTop: 2 },
  moreGrid: { gap: 8, marginBottom: 6 }, // một cột: màn 320 dp vẫn đủ chỗ cho chữ
  moreItem: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: TOUCH + 8, paddingHorizontal: 14, borderRadius: 14, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line },
  moreT: { flexShrink: 1, color: C.ink, fontSize: 14, fontWeight: '700' },
  side: { position: 'absolute', right: 8, gap: 8 },
  sideBtn: { backgroundColor: '#120c09b3' },
  nextPill: { position: 'absolute', alignSelf: 'center', maxWidth: '86%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, minHeight: 40, borderRadius: 20, backgroundColor: '#2a1c12ee', borderWidth: 1, borderColor: C.gold },
  nextK: { color: C.muted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  nextT: { color: C.gold, fontSize: 14, fontWeight: '700', flexShrink: 1 },
  walkPill: { position: 'absolute', alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, backgroundColor: '#120c09cc', borderWidth: 1, borderColor: C.line },
  walkT: { color: C.ink, fontSize: 12, fontWeight: '600' },
  bottomFloat: { position: 'absolute', left: 8, right: 8, bottom: 8, alignItems: 'stretch' },
  stand: { alignSelf: 'center', minHeight: TOUCH, paddingHorizontal: 18, borderRadius: 12, backgroundColor: C.gold, justifyContent: 'center' },
  standT: { color: '#17110d', fontWeight: '700' },
  chant: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%' },
  // vùng chạm vô hình trùng vòng sáng 3D trên bàn (cho trình đọc màn hình / kiểm thử); hình hiển thị là vòng 3D cố định
  target: { position: 'absolute', width: 44, height: 44, borderRadius: 22 },
  hold: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 14, backgroundColor: '#120c09ee', borderWidth: 1, borderColor: C.gold },
  chore: { padding: 12, borderRadius: 14, backgroundColor: '#120c09ee', borderWidth: 1, borderColor: C.gold, gap: 6 },
  choreBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: TOUCH + 4, paddingHorizontal: 12, borderRadius: 12, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line },
  dot: { width: 18, height: 18, borderRadius: 9 },
  qty: { color: C.gold, fontWeight: '700' },
  prayer: { minHeight: 90, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.panel, color: C.ink, padding: 12, fontSize: 16, textAlignVertical: 'top' },
  pItem: { padding: 10, borderRadius: 10, backgroundColor: C.panel, gap: 2 },
  pName: { color: C.gold, fontWeight: '700', fontSize: 13 },
});
