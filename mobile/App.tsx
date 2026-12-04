import { useEffect, useState } from 'react';
import { AppState, BackHandler, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { setSurfaceFactory } from '../src/three/surface';
import { DEMO_SECTS, DEMO_TEMPLES } from '../src/data/demo';
import type { ItemCategory } from '../src/data/catalog';
import type { QuestId } from '../src/data/quests';
import { claimDaily, getQuestState, onBalance } from '../src/lib/shop';
import { initAuth } from '../src/lib/auth';
import type { Sect, Temple } from '../src/types';
import { skiaSurfaceFactory } from './app/gl/skiaSurface';
import { flushStorage } from './app/lib/storage';
import { getProfile, toast, useDoneToday } from './app/state';
import { C } from './app/theme';
import { AdBanner } from './app/ui/AdBanner';
import { ToastHost } from './app/ui/kit';
import { TabBar, type Tab } from './app/ui/TabBar';
import { OnboardingScreen } from './app/screens/OnboardingScreen';
import { HomeScreen } from './app/screens/HomeScreen';
import { QuestsScreen } from './app/screens/QuestsScreen';
import { ShopScreen } from './app/screens/ShopScreen';
import { ProfileScreen } from './app/screens/ProfileScreen';
import { TempleScreen } from './app/screens/TempleScreen';
import { ChantScreen } from './app/screens/ChantScreen';
import { MeditateScreen } from './app/screens/MeditateScreen';
import { SourcesScreen } from './app/screens/SourcesScreen';

// Texture dựng bằng code (ngói, gỗ, hoành phi) vẽ bằng Skia thay cho <canvas> của web.
setSurfaceFactory(skiaSurfaceFactory);

type Overlay =
  | { kind: 'temple'; temple: Temple; sect: Sect }
  | { kind: 'chant' }
  | { kind: 'meditate' }
  | { kind: 'sources' };

/** Chùa gợi ý cho nhiệm vụ: chùa lớn nhất của tông người dùng chọn. */
function suggestedTemple(style: string): { temple: Temple; sect: Sect } | null {
  const sect = DEMO_SECTS.find((s) => s.style === style) ?? DEMO_SECTS[0];
  const temple = DEMO_TEMPLES.filter((t) => t.sect_id === sect?.id).sort((a, b) => b.size - a.size)[0];
  return sect && temple ? { temple, sect } : null;
}

function Root() {
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState(getProfile());
  const [tab, setTab] = useState<Tab>('chua');
  const [shopCat, setShopCat] = useState<ItemCategory | undefined>();
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const done = useDoneToday();
  const [waiting, setWaiting] = useState(0);
  const [walletTick, setWalletTick] = useState(0);
  useEffect(() => onBalance(() => setWalletTick((n) => n + 1)), []);
  const sect = profile?.sect ?? 'bac-tong';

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
    void initAuth();
    if (getProfile()) {
      void claimDaily()
        .then((w) => w.gift > 0 && toast(`Quà hôm nay: +${w.gift} điểm Liên Hoa`))
        .catch(() => {});
    }
    const sub = AppState.addEventListener('change', (st) => st !== 'active' && flushStorage());
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (overlay) {
        setOverlay(null);
        return true;
      }
      if (tab !== 'chua') {
        setTab('chua');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [overlay, tab]);

  if (!profile) {
    return <OnboardingScreen insets={insets} onDone={() => setProfile(getProfile())} />;
  }

  const close = () => setOverlay(null);
  const goShop = (cat?: ItemCategory) => {
    setOverlay(null);
    setShopCat(cat);
    setTab('cuahang');
  };

  if (overlay) {
    switch (overlay.kind) {
      case 'temple':
        return <TempleScreen temple={overlay.temple} sect={overlay.sect} onBack={close} onShop={() => goShop('flower')} insets={insets} />;
      case 'chant':
        return <ChantScreen sect={sect} onClose={close} insets={insets} />;
      case 'meditate':
        return <MeditateScreen sect={sect} onClose={close} insets={insets} />;
      case 'sources':
        return <SourcesScreen onClose={close} insets={insets} />;
    }
  }

  const doQuest = (q: QuestId) => {
    if (q === 'chant') return setOverlay({ kind: 'chant' });
    if (q === 'meditate') return setOverlay({ kind: 'meditate' });
    const t = suggestedTemple(sect);
    if (!t) return;
    const hint: Partial<Record<QuestId, string>> = {
      incense: 'Bấm "Thắp hương" ở thanh dưới',
      offer: 'Bấm "Lễ vật" để dâng hoa, quả, đèn',
      donate: 'Bấm "Phước sương" để gieo điểm',
      sweep: 'Ra sân, bấm "Công quả" để quét lá',
    };
    setOverlay({ kind: 'temple', ...t });
    if (hint[q]) setTimeout(() => toast(hint[q]!), 2800);
  };

  const badge = { nhiemvu: waiting };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ flex: 1 }}>
        {tab === 'chua' && (
          <HomeScreen
            top={insets.top}
            sectStyle={sect}
            onOpen={(temple, s) => setOverlay({ kind: 'temple', temple, sect: s })}
            onChant={() => setOverlay({ kind: 'chant' })}
            onMeditate={() => setOverlay({ kind: 'meditate' })}
          />
        )}
        {tab === 'nhiemvu' && <QuestsScreen top={insets.top} onGo={doQuest} />}
        {tab === 'cuahang' && <ShopScreen top={insets.top} initial={shopCat} />}
        {tab === 'canhan' && (
          <ProfileScreen top={insets.top} onShop={() => goShop('outfit')} onSources={() => setOverlay({ kind: 'sources' })} onSectChange={() => setProfile(getProfile())} />
        )}
      </View>
      {/* Banner cố định ngay trên menu dưới */}
      <AdBanner bottomInset={0} />
      <TabBar tab={tab} onTab={(t) => { setShopCat(undefined); setTab(t); }} bottom={insets.bottom} badge={badge} />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Root />
      <ToastHost />
    </SafeAreaProvider>
  );
}
