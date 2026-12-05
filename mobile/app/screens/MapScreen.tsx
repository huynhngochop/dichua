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

const css = (n: number, a = 1) => `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
const shade = (n: number, f: number) => {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return (c((n >> 16) & 255) << 16) | (c((n >> 8) & 255) << 8) | c(n & 255);
};

interface Region {
  sect: Sect;
  x: number;
  y: number;
  w: number;
  h: number;
  temples: Temple[];
}

/**
 * Tab Chùa = bản đồ: mỗi tông một vùng đất (màu đất / mái theo kiến trúc của tông), các chùa cắm trên vùng.
 * Vẽ bằng View thường (không 3D) cho nhẹ và mở tức thì; chạm chùa ⇒ thẻ thông tin + "Vào chùa".
 */
export function MapScreen({ sectStyle, onOpen, onChant, onMeditate, top }: {
  sectStyle: string;
  onOpen: (t: Temple, s: Sect) => void;
  onChant: () => void;
  onMeditate: () => void;
  top: number;
}) {
  const balance = useBalance();
  const { width } = useWindowDimensions();
  const [sects, setSects] = useState<Sect[]>([]);
  const [temples, setTemples] = useState<Record<string, Temple[]>>({});
  const [failed, setFailed] = useState(false);
  const last = useMemo(() => getLastTemple(), []);
  const [sel, setSel] = useState<string | null>(last?.temple.id ?? null);
  const vRef = useRef<ScrollView>(null);
  const hRef = useRef<ScrollView>(null);
  const [viewH, setViewH] = useState(0);
  const centered = useRef(false);

  useEffect(() => {
    void getSects()
      .then(async (all) => {
        setSects(all);
        const lists = await Promise.all(all.map((s) => getTemplesBySect(s.id).catch(() => [] as Temple[])));
        setTemples(Object.fromEntries(all.map((s, i) => [s.id, lists[i]])));
      })
      .catch(() => setFailed(true));
  }, []);

  // Bố cục: 2 vùng một hàng, vùng lẻ cuối trải ngang. Bản đồ rộng hơn màn hình ⇒ kéo ngang / dọc.
  const mapW = Math.round(Math.max(width * 1.5, 520));
  const gap = 14;
  const cell = (mapW - gap * 3) / 2;
  const rowH = Math.round(cell * 1.15);
  const regions: Region[] = useMemo(() => {
    const sorted = [...sects].sort((a, b) => a.sort_order - b.sort_order);
    return sorted.map((sect, i) => {
      const row = Math.floor(i / 2);
      const lone = i === sorted.length - 1 && sorted.length % 2 === 1;
      return {
        sect,
        x: lone ? gap : gap + (i % 2) * (cell + gap),
        y: gap + row * (rowH + gap),
        w: lone ? mapW - gap * 2 : cell,
        h: rowH,
        temples: temples[sect.id] ?? [],
      };
    });
  }, [sects, temples, mapW]);
  const mapH = regions.length ? Math.max(...regions.map((r) => r.y + r.h)) + gap : 400;

  const stamps = useMemo(() => new Set(passport().map((p) => p.templeId)), [temples]);
  const all = useMemo(() => regions.flatMap((r) => r.temples.map((t) => ({ t, r }))), [regions]);
  const picked = all.find((x) => x.t.id === sel) ?? null;

  /** Toạ độ ghim trong vùng (map_x/map_y của chùa ∈ [-0.6, 0.6]). */
  const pinAt = (r: Region, t: Temple) => ({
    x: r.x + r.w / 2 + t.map_x * (r.w * 0.72),
    y: r.y + r.h / 2 + 14 + t.map_y * (r.h * 0.62),
  });

  const focus = (x: number, y: number, animated = true) => {
    hRef.current?.scrollTo({ x: Math.max(0, x - width / 2), animated });
    vRef.current?.scrollTo({ y: Math.max(0, y - viewH / 2), animated });
  };
  const focusRegion = (r: Region) => focus(r.x + r.w / 2, r.y + r.h / 2);

  // Mở bản đồ: đưa chùa viếng lần trước (hoặc vùng của tông đang theo) vào giữa màn hình
  useEffect(() => {
    if (centered.current || !viewH || !regions.length || !all.length) return;
    centered.current = true;
    const hit = last ? all.find((x) => x.t.id === last.temple.id) : null;
    if (hit) {
      const p = pinAt(hit.r, hit.t);
      setTimeout(() => focus(p.x, p.y, false), 0);
    } else {
      const r = regions.find((x) => x.sect.style === sectStyle);
      if (r) setTimeout(() => focus(r.x + r.w / 2, r.y + r.h / 2, false), 0);
    }
  }, [viewH, regions, all.length]);

  const now = new Date();
  const l = toLunar(now.getDate(), now.getMonth() + 1, now.getFullYear());
  const holy = holyName(l);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header
        title="Bản đồ chùa"
        sub={`${l.day}/${l.month}${l.leap ? ' nhuận' : ''} âm lịch · ${holy ?? `năm ${yearName(l.year)}`}`}
        top={top}
        right={<Balance value={balance} />}
      />
      {/* Lối tắt tới từng vùng tông + tụng kinh / thiền */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.jump} style={{ flexGrow: 0 }}>
        <Pressable onPress={onChant} style={[s.jumpB, s.jumpAct]} accessibilityRole="button"><Text style={s.jumpT}>📖 Tụng kinh</Text></Pressable>
        <Pressable onPress={onMeditate} style={[s.jumpB, s.jumpAct]} accessibilityRole="button"><Text style={s.jumpT}>🧘 Thiền</Text></Pressable>
        {regions.map((r) => (
          <Pressable key={r.sect.id} onPress={() => focusRegion(r)} style={[s.jumpB, { borderColor: css(STYLES[r.sect.style]?.palette.trim ?? 0xc79a3a) }]} accessibilityRole="button" accessibilityLabel={`Tới vùng ${r.sect.name}`}>
            <Text style={s.jumpT}>{r.sect.name}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={{ flex: 1 }} onLayout={(e) => setViewH(e.nativeEvent.layout.height)}>
        {failed ? (
          <Text style={[k.body, { padding: 16 }]}>Không tải được bản đồ chùa. Kiểm tra mạng rồi mở lại app.</Text>
        ) : !regions.length ? (
          <ActivityIndicator color={C.gold} style={{ marginTop: 24 }} />
        ) : (
          <ScrollView ref={vRef} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: picked ? 150 : 16 }}>
            <ScrollView ref={hRef} horizontal showsHorizontalScrollIndicator={false} nestedScrollEnabled>
              <View style={{ width: mapW, height: mapH }}>
                {regions.map((r) => <RegionLand key={r.sect.id} r={r} />)}
                {all.map(({ t, r }) => {
                  const p = pinAt(r, t);
                  const d = PIN[t.size];
                  const on = t.id === sel;
                  const isLast = last?.temple.id === t.id;
                  return (
                    <Pressable
                      key={t.id}
                      onPress={() => setSel(t.id)}
                      style={[s.pinBox, { left: p.x - 56, top: p.y - d / 2 }]}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={`${t.name}, ${r.sect.name}${stamps.has(t.id) ? ', đã viếng' : ''}${isLast ? ', viếng lần trước' : ''}`}
                    >
                      <View style={[s.pin, { width: d, height: d, borderRadius: d / 2, borderColor: on || isLast ? C.gold : '#00000055' }, on && s.pinOn]}>
                        <Text style={{ fontSize: d * 0.5 }}>{ICON[r.sect.style] ?? '🏯'}</Text>
                        {stamps.has(t.id) ? <Text style={s.tick}>✓</Text> : null}
                      </View>
                      <Text style={[s.pinT, on && { color: C.gold }]} numberOfLines={2}>{t.name}</Text>
                      {isLast ? <Text style={s.lastT}>Lần trước</Text> : null}
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          </ScrollView>
        )}

        {picked && (
          <View style={s.card} accessibilityLiveRegion="polite">
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={s.cardT} numberOfLines={1}>{picked.t.name}</Text>
                <Text style={k.muted} numberOfLines={1}>{`${picked.r.sect.name} · ${SIZE_LABEL[picked.t.size]} · ${picked.t.province}`}</Text>
              </View>
              {stamps.has(picked.t.id) ? <Text style={s.stamp}>Đã viếng</Text> : null}
              <Pressable onPress={() => setSel(null)} style={s.x} accessibilityRole="button" accessibilityLabel="Đóng thẻ chùa">
                <Text style={{ color: C.ink, fontSize: 20 }}>×</Text>
              </Pressable>
            </View>
            <Btn label={last?.temple.id === picked.t.id ? 'Vào lại chùa' : 'Vào chùa'} onPress={() => onOpen(picked.t, picked.r.sect)} />
          </View>
        )}
      </View>
    </View>
  );
}

/** Một vùng đất của tông: nền màu đất, viền mái, tên tông, cây / núi trang trí cố định theo tông. */
function RegionLand({ r }: { r: Region }) {
  const P = (STYLES[r.sect.style] ?? STYLES['bac-tong']).palette;
  const decor = useMemo(() => {
    const rng = createRng('map-decor:' + r.sect.id);
    return Array.from({ length: Math.round((r.w * r.h) / 9000) }, () => ({
      x: 10 + rng() * (r.w - 36),
      y: 46 + rng() * (r.h - 72),
      g: DECOR[Math.floor(rng() * DECOR.length)],
      s: 14 + rng() * 10,
    }));
  }, [r.sect.id, r.w, r.h]);
  return (
    <View style={[s.land, { left: r.x, top: r.y, width: r.w, height: r.h, backgroundColor: css(shade(P.ground, 0.55)), borderColor: css(P.trim, 0.8) }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[s.glow, { backgroundColor: css(P.ground, 0.35) }]} />
      <View style={[s.water, { backgroundColor: css(P.water, 0.5) }]} />
      {decor.map((d, i) => <Text key={i} style={{ position: 'absolute', left: d.x, top: d.y, fontSize: d.s, opacity: 0.38 }}>{d.g}</Text>)}
      <View style={[s.banner, { backgroundColor: css(shade(P.roof, 0.7), 0.95) }]}>
        <Text style={s.bannerT} numberOfLines={1}>{r.sect.name}</Text>
        <Text style={s.bannerS} numberOfLines={1}>{`${r.temples.length} ngôi chùa`}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  jump: { paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  jumpB: { minHeight: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: C.line, backgroundColor: C.panel, justifyContent: 'center' },
  jumpAct: { backgroundColor: C.panel2 },
  jumpT: { color: C.ink, fontWeight: '600', fontSize: 13 },
  land: { position: 'absolute', borderRadius: 36, borderWidth: 2, borderStyle: 'dashed', overflow: 'hidden' },
  glow: { position: 'absolute', left: '15%', top: '20%', width: '70%', height: '65%', borderRadius: 999 },
  water: { position: 'absolute', right: -30, bottom: -30, width: 120, height: 90, borderRadius: 60 },
  banner: { position: 'absolute', top: 10, alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 4, borderRadius: 12, alignItems: 'center' },
  bannerT: { color: '#fff6e0', fontWeight: '800', fontSize: 15 },
  bannerS: { color: '#f3e7d0cc', fontSize: 11 },
  pinBox: { position: 'absolute', width: 112, alignItems: 'center', minHeight: TOUCH },
  pin: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff3dcee', borderWidth: 2 },
  pinOn: { transform: [{ scale: 1.15 }], backgroundColor: '#ffe7b0' },
  tick: { position: 'absolute', right: -4, top: -4, backgroundColor: '#3c8a4a', color: '#fff', fontSize: 10, fontWeight: '800', width: 16, height: 16, borderRadius: 8, textAlign: 'center', overflow: 'hidden' },
  pinT: { marginTop: 3, color: C.ink, fontSize: 11, fontWeight: '700', textAlign: 'center', textShadowColor: '#000', textShadowRadius: 3 },
  lastT: { marginTop: 2, color: '#17110d', backgroundColor: C.gold, fontSize: 10, fontWeight: '800', paddingHorizontal: 6, borderRadius: 6, overflow: 'hidden' },
  card: { position: 'absolute', left: 10, right: 10, bottom: 10, padding: 12, gap: 10, borderRadius: 16, backgroundColor: '#1a120dee', borderWidth: 1, borderColor: C.gold },
  cardT: { color: C.ink, fontSize: 17, fontWeight: '800' },
  stamp: { color: '#f2a6b8', fontSize: 12, fontWeight: '700', borderWidth: 1, borderColor: '#f2a6b8', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2, transform: [{ rotate: '-6deg' }] },
  x: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
});
