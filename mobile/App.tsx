import { useEffect, useState } from 'react';
import { AppState, BackHandler, InteractionManager, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { setSurfaceFactory } from '../src/three/surface';
import { getSects, getTemplesBySect } from '../src/lib/api';
import type { ItemCategory } from '../src/data/catalog';
import type { QuestId } from '../src/data/quests';
import { claimDaily, getQuestState, onBalance } from '../src/lib/shop';
import { getUser, initAuth, onAuth } from '../src/lib/auth';
import { isDemo } from '../src/lib/supabase';
import type { Sect, Temple } from '../src/types';
import { skiaSurfaceFactory } from './app/gl/skiaSurface';
import { flushStorage, JS_START } from './app/lib/storage';
import { ensureDefaultOutfit, getLastTemple, getProfile, highGfx, toast, useDoneToday } from './app/state';
import { C } from './app/theme';
import { AdBanner } from './app/ui/AdBanner';
import { ToastHost } from './app/ui/kit';
import { TabBar, type Tab } from './app/ui/TabBar';
import { OnboardingScreen } from './app/screens/OnboardingScreen';
import { MapScreen } from './app/screens/MapScreen';
import { QuestsScreen } from './app/screens/QuestsScreen';
import { ShopScreen } from './app/screens/ShopScreen';
import { ProfileScreen } from './app/screens/ProfileScreen';
import { TempleScreen } from './app/screens/TempleScreen';
import { ChantScreen } from './app/screens/ChantScreen';
import { MeditateScreen } from './app/screens/MeditateScreen';
import { SourcesScreen } from './app/screens/SourcesScreen';
import { pruneSculptFiles, sculptStore } from './app/gl/sculptStore';
import { setSculptStore, warmSculptJobs } from '../src/three/sculpt';
import { refreshConfig } from '../src/lib/config';
import { startTelemetry, track } from './app/lib/telemetry';
import { reschedule } from './app/lib/reminders';
import { startCloudSave } from './app/lib/cloudSave';
import { setActionSink } from '../src/lib/progress';
import { BreakReminder } from './app/ui/BreakReminder';
import { PrivacyScreen } from './app/screens/PrivacyScreen';
import { HermitageScreen } from './app/screens/HermitageScreen';
import { refreshWidget } from './app/widget/widget';
import { startBilling } from './app/lib/billing';

// Texture dựng bằng code (ngói, gỗ, hoành phi) vẽ bằng Skia thay cho <canvas> của web.
setSurfaceFactory(skiaSurfaceFactory);
// Khối tượng điêu khắc lưu ra file: chỉ tính một lần, các lần mở chùa sau đọc lại
setSculptStore(sculptStore);
setTimeout(pruneSculptFiles, 4000); // dọn file cũ sau khi app đã mở xong
// Số liệu sử dụng ẩn danh + cấu hình từ xa (bật/tắt tính năng không cần cập nhật app)
startTelemetry();
setActionSink((id) => track('action', { id }));
void refreshConfig();
setTimeout(() => void reschedule(), 3000); // nhắc rằm / mùng một: lên lịch lại 60 ngày tới
setTimeout(() => void startBilling(), 4000); // khôi phục quyền lợi đã mua (không chặn lúc mở app)

type Overlay =
  | { kind: 'temple'; temple: Temple; sect: Sect }
  | { kind: 'chant' }
  | { kind: 'meditate' }
  | { kind: 'sources' }
  | { kind: 'privacy' }
  | { kind: 'hermitage' };

/** Chùa gợi ý cho nhiệm vụ: chùa viếng lần trước, chưa có thì chùa lớn nhất của tông người dùng chọn. */
async function suggestedTemple(style: string): Promise<{ temple: Temple; sect: Sect } | null> {
  const last = getLastTemple();
  if (last) return last;
  const sects = await getSects();
  const sect = sects.find((s) => s.style === style) ?? sects[0];
  if (!sect) return null;
  const temple = (await getTemplesBySect(sect.id)).sort((a, b) => b.size - a.size)[0];
  return temple ? { temple, sect } : null;
}

function Root() {
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState(getProfile());
  const [authed, setAuthed] = useState<boolean | null>(isDemo ? true : null);
  const [tab, setTab] = useState<Tab>('chua');
  const [shopCat, setShopCat] = useState<ItemCategory | undefined>();
  // Mở app: vào thẳng chùa viếng lần trước (muốn chùa khác thì bấm ‹ Bản đồ trong chùa)
  const [overlay, setOverlay] = useState<Overlay | null>(() => {
    const last = getLastTemple();
    return last ? { kind: 'temple', ...last } : null;
  });
  // Cửa hàng mở từ màn khác (Cá nhân…) ⇒ có nút quay lại đúng màn đó
  const [shopFrom, setShopFrom] = useState<Tab | null>(null);
  const done = useDoneToday();
  const [waiting, setWaiting] = useState(0);
  const [walletTick, setWalletTick] = useState(0);
  useEffect(() => onBalance(() => setWalletTick((n) => n + 1)), []);
  const sect = profile?.sect ?? 'bac-tong';
  // Đang xem bản đồ (chưa vào chùa) ⇒ tính sẵn tượng từng khối một, cách nhau một nhịp, để mở chùa nhanh
  useEffect(() => {
    if (overlay || tab !== 'chua') return;
    const jobs = warmSculptJobs(!highGfx(), sect === 'nam-tong');
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      const job = jobs.shift();
      if (!job) return;
      timer = setTimeout(() => {
        InteractionManager.runAfterInteractions(() => {
          job();
          next();
        });
      }, 600);
    };
    next();
    return () => clearTimeout(timer);
  }, [overlay, tab, sect]);

  // số việc đã làm nhưng chưa nhận thưởng ⇒ số trên tab Nhiệm vụ
  useEffect(() => {
    let alive = true;
    void getQuestState()
      .then((q) => alive && setWaiting(done.filter((d) => !q.claimed.includes(d)).length))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [done.length, tab, walletTick]);

  useEffect(() => {
    const off = onAuth((u) => {
      setAuthed(isDemo || !!u);
      if (u) startCloudSave();
    });
    void initAuth().then(() => {
      setAuthed(isDemo || !!getUser());
      if (getUser()) startCloudSave(); // sao lưu sổ công đức, hộ chiếu, am thất lên tài khoản
      if (getProfile() && (isDemo || getUser())) {
        void claimDaily()
          .then((w) => w.gift > 0 && toast(`Quà hôm nay: +${w.gift} điểm Liên Hoa`))
          .catch(() => {});
        void ensureDefaultOutfit();
      }
    });
    const sub = AppState.addEventListener('change', (st) => st !== 'active' && (flushStorage(), refreshWidget()));
    return () => {
      sub.remove();
      off();
    };
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (overlay) {
        setOverlay(null);
        return true;
      }
      if (tab === 'cuahang' && shopFrom) {
        setTab(shopFrom);
        setShopFrom(null);
        return true;
      }
      if (tab !== 'chua') {
        setTab('chua');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [overlay, tab, shopFrom]);

  // Đo tốc độ mở app (logcat bài thử máy ảo, so giữa các bản): JS bắt đầu chạy → màn đầu có nội dung
  const ready = authed !== null;
  useEffect(() => {
    if (ready) console.warn(`[dichua] mở app: màn đầu ${Date.now() - JS_START} ms sau khi JS chạy`);
  }, [ready]);

  if (authed === null) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  if (!profile || !authed) {
    return <OnboardingScreen insets={insets} loginOnly={!!profile} onDone={() => { setProfile(getProfile()); setAuthed(true); }} />;
  }

  const close = () => setOverlay(null);
  const goShop = (cat?: ItemCategory) => {
    setOverlay(null);
    setShopCat(cat);
    setShopFrom(tab === 'cuahang' ? null : tab);
    setTab('cuahang');
  };
  const backFromShop = shopFrom
    ? () => {
        setTab(shopFrom);
        setShopFrom(null);
      }
    : undefined;
  // Bấm tab Chùa từ tab khác ⇒ vào lại chùa lần trước; đang ở bản đồ thì vẫn ở bản đồ
  const onTab = (t: Tab) => {
    setShopCat(undefined);
    setShopFrom(null);
    if (t === 'chua' && tab !== 'chua') {
      const last = getLastTemple();
      if (last) setOverlay({ kind: 'temple', ...last });
    }
    setTab(t);
  };

  if (overlay) {
    switch (overlay.kind) {
      case 'temple':
        return <TempleScreen key={overlay.temple.id} temple={overlay.temple} sect={overlay.sect} onBack={() => { close(); setTab('chua'); }} insets={insets} />;
      case 'chant':
        return <ChantScreen sect={sect} onClose={close} insets={insets} />;
      case 'meditate':
        return <MeditateScreen sect={sect} onClose={close} insets={insets} />;
      case 'sources':
        return <SourcesScreen onClose={close} insets={insets} />;
      case 'privacy':
        return <PrivacyScreen onClose={close} insets={insets} />;
      case 'hermitage':
        return <HermitageScreen sect={sect} onClose={close} insets={insets} />;
    }
  }

  const doQuest = async (q: QuestId) => {
    if (q === 'chant') return setOverlay({ kind: 'chant' });
    if (q === 'meditate') return setOverlay({ kind: 'meditate' });
    const t = await suggestedTemple(sect).catch(() => null);
    if (!t) return toast('Không tải được danh sách chùa, bạn thử lại nhé.');
    const hint: Partial<Record<QuestId, string>> = {
      incense: 'Bấm "Thắp hương" ở thanh dưới',
      offer: 'Bấm "Lễ vật" để dâng hoa, quả, đèn',
      donate: 'Bấm "Phước sương" để gieo điểm',
      sweep: 'Ra sân, bấm "Công quả" để quét lá',
      bell: 'Bấm "Thỉnh chuông" ở thanh dưới',
      petition: 'Ra sân, bấm "Dâng sớ" ở án dâng sớ',
      teaching: 'Chạm vào thầy đứng trước chánh điện',
    };
    setOverlay({ kind: 'temple', ...t });
    if (hint[q]) setTimeout(() => toast(hint[q]!), 2800);
  };

  const badge = { nhiemvu: waiting };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ flex: 1 }}>
        {tab === 'chua' && (
          <MapScreen
            top={insets.top}
            sectStyle={sect}
            onOpen={(temple, s) => setOverlay({ kind: 'temple', temple, sect: s })}
          />
        )}
        {tab === 'nhiemvu' && <QuestsScreen top={insets.top} onGo={(q) => void doQuest(q)} />}
        {tab === 'cuahang' && <ShopScreen top={insets.top} initial={shopCat} onClose={backFromShop} />}
        {tab === 'canhan' && (
          <ProfileScreen
            top={insets.top}
            onShop={() => goShop('outfit')}
            onSources={() => setOverlay({ kind: 'sources' })}
            onPrivacy={() => setOverlay({ kind: 'privacy' })}
            onHermitage={() => setOverlay({ kind: 'hermitage' })}
            onSectChange={() => setProfile(getProfile())}
          />
        )}
      </View>
      {/* Banner cố định ngay trên menu dưới */}
      <AdBanner bottomInset={0} />
      <TabBar tab={tab} onTab={onTab} bottom={insets.bottom} badge={badge} />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Root />
      <BreakReminder />
      <ToastHost />
    </SafeAreaProvider>
  );
}
