import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { getSects, getTemplesBySect } from '../../../src/lib/api';
import { holyName, toLunar, yearName } from '../../../src/lib/lunar';
import { passport } from '../../../src/lib/progress';
import { createRng } from '../../../src/lib/rng';
import { STYLES } from '../../../src/three/styles';
import type { Sect, Temple } from '../../../src/types';
import { getLastTemple, useBalance } from '../state';
import { C, TOUCH } from '../theme';
import { Balance, Btn, Header, k } from '../ui/kit';

const SIZE_LABEL: Record<1 | 2 | 3, string> = { 1: 'Am · tiểu tự', 2: 'Trung tự', 3: 'Đại tự' };
const PIN = { 1: 34, 2: 42, 3: 52 } as const;
const ICON: Record<string, string> = { 'nam-tong': '🛕', 'kim-cang': '🏔️', 'khat-si': '☸️' };
const DECOR = ['🌳', '🌲', '⛰️', '🌾', '🪷', '🌳'];
const PEEK = 26; // mép vùng trước / sau lộ ra hai bên để biết còn vuốt được
const GAP = 10;

const css = (n: number, a = 1) => `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
const shade = (n: number, f: number) => {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return (c((n >> 16) & 255) << 16) | (c((n >> 8) & 255) << 8) | c(n & 255);
};

/**
 * Tab Chùa = bản đồ: mỗi tông một vùng đất, xếp thành hàng ngang; vùng đang xem ở giữa,
 * hai vùng kề lộ mép hai bên để biết vuốt sang. Chạm ghim chùa ⇒ thẻ thông tin + "Vào chùa".
 * Vẽ bằng View thường (không 3D) cho nhẹ và mở tức thì.
 */
export function MapScreen({ sectStyle, onOpen, top }: { sectStyle: string; onOpen: (t: Temple, s: Sect) => void; top: number }) {
  const balance = useBalance();
  const { width } = useWindowDimensions();
  const [sects, setSects] = useState<Sect[]>([]);
  const [temples, setTemples] = useState<Record<string, Temple[]>>({});
  const [failed, setFailed] = useState(false);
  const last = useMemo(() => getLastTemple(), []);
  const [sel, setSel] = useState<string | null>(last?.temple.id ?? null);
  const [page, setPage] = useState(0);
  const [boxH, setBoxH] = useState(0);
  const listRef = useRef<ScrollView>(null);
  const placed = useRef(false);

  useEffect(() => {
    void getSects()
      .then(async (all) => {
        const sorted = [...all].sort((a, b) => a.sort_order - b.sort_order);
        setSects(sorted);
        const lists = await Promise.all(sorted.map((s) => getTemplesBySect(s.id).catch(() => [] as Temple[])));
        setTemples(Object.fromEntries(sorted.map((s, i) => [s.id, lists[i]])));
      })
      .catch(() => setFailed(true));
  }, []);

  const cardW = width - (PEEK + GAP) * 2;
  const step = cardW + GAP;
  const stamps = useMemo(() => new Set(passport().map((p) => p.templeId)), [temples]);

  // Mở bản đồ ở vùng có chùa thăm lần trước (hoặc tông đang theo)
  useEffect(() => {
    if (placed.current || !sects.length || !boxH) return;
    placed.current = true;
    const i = Math.max(0, sects.findIndex((s) => (last ? s.id === last.sect.id : s.style === sectStyle)));
    setPage(i);
    setTimeout(() => listRef.current?.scrollTo({ x: i * step, animated: false }), 0);
  }, [sects, boxH]);

  const goPage = (i: number) => {
    const p = Math.max(0, Math.min(sects.length - 1, i));
    setPage(p);
    listRef.current?.scrollTo({ x: p * step, animated: true });
  };
  const picked = useMemo(() => {
    for (const s of sects) {
      const t = (temples[s.id] ?? []).find((x) => x.id === sel);
      if (t) return { t, s };
    }
    return null;
  }, [sel, sects, temples]);

  const now = new Date();
  const l = toLunar(now.getDate(), now.getMonth() + 1, now.getFullYear());
  const holy = holyName(l);
  const cardH = Math.max(260, boxH - 34);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header
        title="Bản đồ chùa"
        sub={`${l.day}/${l.month}${l.leap ? ' nhuận' : ''} âm lịch · ${holy ?? `năm ${yearName(l.year)}`}`}
        top={top}
        right={<Balance value={balance} />}
      />
      {holy ? (
        <View style={s.holy} accessibilityRole="text">
          <Text style={s.holyT}>{`🏮 Hôm nay ${holy} — các chùa giăng đèn lồng, mời bạn thắp hương, dâng hoa`}</Text>
        </View>
      ) : null}
      <View style={{ flex: 1 }} onLayout={(e) => setBoxH(e.nativeEvent.layout.height)}>
        {failed ? (
          <Text style={[k.body, { padding: 16 }]}>Không tải được bản đồ chùa. Kiểm tra mạng rồi mở lại app.</Text>
        ) : !sects.length || !boxH ? (
          <ActivityIndicator color={C.gold} style={{ marginTop: 24 }} />
        ) : (
          <>
            <ScrollView
              ref={listRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              snapToInterval={step}
              decelerationRate="fast"
              disableIntervalMomentum
              contentContainerStyle={{ paddingHorizontal: PEEK + GAP, gap: GAP, paddingTop: 8 }}
              onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / step))}
            >
              {sects.map((s, i) => (
                <Region
                  key={s.id}
                  sect={s}
                  temples={temples[s.id] ?? []}
                  w={cardW}
                  h={cardH}
                  sel={sel}
                  lastId={last?.temple.id}
                  stamps={stamps}
                  dim={i !== page}
                  onPick={(id) => {
                    if (i !== page) goPage(i);
                    setSel(id);
                  }}
                />
              ))}
            </ScrollView>
            {/* Chấm trang: vùng thứ mấy / bao nhiêu */}
            <View style={s.dots} accessibilityLabel={`Vùng ${page + 1} trên ${sects.length}: ${sects[page]?.name ?? ''}`}>
              {sects.map((x, i) => (
                <Pressable key={x.id} onPress={() => goPage(i)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Tới vùng ${x.name}`}>
                  <View style={[s.dot, i === page && s.dotOn]} />
                </Pressable>
              ))}
            </View>
          </>
        )}

        {picked && (
          <View style={s.card} accessibilityLiveRegion="polite">
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={s.cardT} numberOfLines={1}>{picked.t.name}</Text>
                <Text style={k.muted} numberOfLines={1}>{`${picked.s.name} · ${SIZE_LABEL[picked.t.size]} · ${picked.t.province}`}</Text>
              </View>
              {stamps.has(picked.t.id) ? <Text style={s.stamp}>Đã thăm</Text> : null}
              <Pressable onPress={() => setSel(null)} style={s.x} accessibilityRole="button" accessibilityLabel="Đóng thẻ chùa">
                <Text style={{ color: C.ink, fontSize: 20 }}>×</Text>
              </Pressable>
            </View>
            <Btn label={last?.temple.id === picked.t.id ? 'Vào lại chùa' : 'Vào chùa'} onPress={() => onOpen(picked.t, picked.s)} />
          </View>
        )}
      </View>
    </View>
  );
}

/** Một vùng đất của tông: nền màu đất, viền mái, tên tông, cây / núi trang trí cố định, ghim các chùa. */
function Region({ sect, temples, w, h, sel, lastId, stamps, dim, onPick }: {
  sect: Sect;
  temples: Temple[];
  w: number;
  h: number;
  sel: string | null;
  lastId?: string;
  stamps: Set<string>;
  dim: boolean;
  onPick: (id: string) => void;
}) {
  const P = (STYLES[sect.style] ?? STYLES['bac-tong']).palette;
  const decor = useMemo(() => {
    const rng = createRng('map-decor:' + sect.id);
    return Array.from({ length: Math.round((w * h) / 9000) }, () => ({
      x: 10 + rng() * (w - 36),
      y: 60 + rng() * (h - 90),
      g: DECOR[Math.floor(rng() * DECOR.length)],
      s: 14 + rng() * 10,
    }));
  }, [sect.id, w, h]);
  // map_x / map_y của chùa ∈ [-0.6, 0.6] ⇒ trải trong vùng, chừa băng tên phía trên
  const pinAt = (t: Temple) => ({ x: w / 2 + t.map_x * (w * 0.68), y: h / 2 + 24 + t.map_y * (h * 0.6) });
  return (
    <View style={[s.land, { width: w, height: h, backgroundColor: css(shade(P.ground, 0.55)), borderColor: css(P.trim, 0.8) }, dim && { opacity: 0.6 }]}>
      <View style={[s.glow, { backgroundColor: css(P.ground, 0.35) }]} />
      <View style={[s.water, { backgroundColor: css(P.water, 0.5) }]} />
      {decor.map((d, i) => (
        <Text key={i} style={{ position: 'absolute', left: d.x, top: d.y, fontSize: d.s, opacity: 0.38 }} importantForAccessibility="no">
          {d.g}
        </Text>
      ))}
      <View style={[s.banner, { backgroundColor: css(shade(P.roof, 0.7), 0.95) }]}>
        <Text style={s.bannerT} numberOfLines={1}>{sect.name}</Text>
        <Text style={s.bannerS} numberOfLines={1}>{`${temples.length} ngôi chùa`}</Text>
      </View>
      {temples.map((t) => {
        const p = pinAt(t);
        const d = PIN[t.size];
        const on = t.id === sel;
        const isLast = lastId === t.id;
        return (
          <Pressable
            key={t.id}
            onPress={() => onPick(t.id)}
            style={[s.pinBox, { left: p.x - 56, top: p.y - d / 2 }]}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`${t.name}, ${sect.name}${stamps.has(t.id) ? ', đã thăm' : ''}${isLast ? ', thăm lần trước' : ''}`}
          >
            <View style={[s.pin, { width: d, height: d, borderRadius: d / 2, borderColor: on || isLast ? C.gold : '#00000055' }, on && s.pinOn]}>
              <Text style={{ fontSize: d * 0.5 }}>{ICON[sect.style] ?? '🏯'}</Text>
              {stamps.has(t.id) ? <Text style={s.tick}>✓</Text> : null}
            </View>
            <Text style={[s.pinT, on && { color: C.gold }]} numberOfLines={2}>{t.name}</Text>
            {isLast ? <Text style={s.lastT}>Lần trước</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  land: { borderRadius: 28, borderWidth: 2, borderStyle: 'dashed', overflow: 'hidden' },
  glow: { position: 'absolute', left: '12%', top: '18%', width: '76%', height: '66%', borderRadius: 999 },
  water: { position: 'absolute', right: -30, bottom: -30, width: 130, height: 100, borderRadius: 60 },
  banner: { position: 'absolute', top: 12, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 5, borderRadius: 12, alignItems: 'center' },
  bannerT: { color: '#fff6e0', fontWeight: '800', fontSize: 16 },
  bannerS: { color: '#f3e7d0cc', fontSize: 11 },
  pinBox: { position: 'absolute', width: 112, alignItems: 'center', minHeight: TOUCH },
  pin: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff3dcee', borderWidth: 2 },
  pinOn: { transform: [{ scale: 1.15 }], backgroundColor: '#ffe7b0' },
  tick: { position: 'absolute', right: -4, top: -4, backgroundColor: '#3c8a4a', color: '#fff', fontSize: 10, fontWeight: '800', width: 16, height: 16, borderRadius: 8, textAlign: 'center', overflow: 'hidden' },
  pinT: { marginTop: 3, color: C.ink, fontSize: 11, fontWeight: '700', textAlign: 'center', textShadowColor: '#000', textShadowRadius: 3 },
  lastT: { marginTop: 2, color: '#17110d', backgroundColor: C.gold, fontSize: 10, fontWeight: '800', paddingHorizontal: 6, borderRadius: 6, overflow: 'hidden' },
  holy: { marginHorizontal: 12, marginTop: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: '#5a1410', borderWidth: 1, borderColor: C.gold },
  holyT: { color: '#fff1d0', fontSize: 13, fontWeight: '600' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 10, paddingVertical: 9 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.line },
  dotOn: { width: 22, backgroundColor: C.gold },
  card: { position: 'absolute', left: 10, right: 10, bottom: 30, padding: 12, gap: 10, borderRadius: 16, backgroundColor: '#1a120dee', borderWidth: 1, borderColor: C.gold },
  cardT: { color: C.ink, fontSize: 17, fontWeight: '800' },
  stamp: { color: '#f2a6b8', fontSize: 12, fontWeight: '700', borderWidth: 1, borderColor: '#f2a6b8', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2, transform: [{ rotate: '-6deg' }] },
  x: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
});
