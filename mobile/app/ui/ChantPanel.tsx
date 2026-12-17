import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Linking, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { ritualsFor, type Ritual } from '../../../src/data/rituals';
import { recordingsFor, type Recording } from '../../../src/data/recordings';
import { markDone } from '../../../src/lib/progress';
import { cancelRetreat, chantCounts, noteChant, retreatState, startRetreat } from '../../../src/lib/practice';
import { RETREAT_DAYS } from '../../../src/data/practice';
import { sfx } from '../audio/sound';
import { toast } from '../state';
import { C, TOUCH } from '../theme';
import { Btn, Chip, k } from './kit';

/**
 * Tụng kinh trong một bảng (popup nửa màn hình dưới trong chùa, hoặc cả màn ở lối tắt):
 * 1. Chọn bài: các bài kinh (tự tụng có chuông mõ) + bản ghi tụng theo.
 * 2. Đang tụng: lời kinh tô sáng theo nhịp, hình chuông + mõ rung theo từng tiếng; Tạm dừng / Tự gõ.
 *    "Tự gõ" ⇒ app thôi gõ, hình chuông và mõ thành 2 nút để người dùng tự gõ (mõ đi từng chữ).
 * Nút ‹ nhỏ góc trên trái: về bước trước (đang tụng ⇒ chọn bài; chọn bài ⇒ đóng bảng).
 */
export function ChantPanel({ sect, onClose, style, title = 'Tụng kinh', onActive }: { sect: string; onClose: () => void; style?: StyleProp<ViewStyle>; title?: string; onActive?: (on: boolean) => void }) {
  const rituals = ritualsFor(sect);
  const recs = recordingsFor(sect);
  const [pick, setPick] = useState<{ ritual: Ritual } | { rec: Recording } | null>(null);
  useEffect(() => onActive?.(pick !== null), [pick]);
  const counts = useMemo(() => chantCounts(), [pick]);
  const back = () => (pick ? setPick(null) : onClose());
  const heading = !pick ? title : 'ritual' in pick ? pick.ritual.name : pick.rec.title;

  return (
    <View style={[s.panel, style]} accessibilityViewIsModal>
      <View style={s.head}>
        <Pressable onPress={back} style={s.back} hitSlop={8} accessibilityRole="button" accessibilityLabel={pick ? 'Về chọn bài kinh' : 'Đóng tụng kinh'}>
          <Text style={s.backT}>‹</Text>
        </Pressable>
        <Text style={s.title} numberOfLines={1} accessibilityRole="header">{heading}</Text>
      </View>
      {!pick ? (
        <ScrollView contentContainerStyle={{ padding: 12, gap: 8 }}>
          <Text style={s.group}>Tự tụng với chuông mõ</Text>
          <RetreatBox rituals={rituals} />
          {rituals.map((r) => (
            <Pressable key={r.id} onPress={() => setPick({ ritual: r })} style={s.item} accessibilityRole="button" accessibilityLabel={`Tụng ${r.name}${counts[r.id] ? `, đã tụng ${counts[r.id]} lần` : ''}`}>
              <Text style={s.itemT}>{r.name}</Text>
              <Text style={k.muted} numberOfLines={2}>{`${r.desc}${r.bpm ? ` · nhịp ${r.bpm}/phút` : ''}${counts[r.id] ? ` · đã tụng ${counts[r.id]} lần` : ''}`}</Text>
            </Pressable>
          ))}
          {recs.length ? <Text style={[s.group, { marginTop: 8 }]}>Tụng theo bản ghi (cần mạng)</Text> : null}
          {recs.map((r) => (
            <Pressable key={r.id} onPress={() => setPick({ rec: r })} style={s.item} accessibilityRole="button" accessibilityLabel={`Tụng theo ${r.title}`}>
              <Text style={s.itemT}>{r.title}</Text>
              <Text style={s.credit} numberOfLines={1}>{`${r.author} · ${r.license}`}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : 'ritual' in pick ? (
        <SelfChant key={pick.ritual.id} r={pick.ritual} />
      ) : (
        <FollowChant key={pick.rec.id} rec={pick.rec} />
      )}
    </View>
  );
}

const syllables = (t: string) => t.split(/\s+/).filter(Boolean);

function SelfChant({ r }: { r: Ritual }) {
  const [line, setLine] = useState(0);
  const [syl, setSyl] = useState(0);
  const [running, setRunning] = useState(r.bpm > 0);
  const [manual, setManual] = useState(r.bpm === 0);
  const state = useRef({ line: 0, syl: 0, rest: 0 });
  const scroll = useRef<ScrollView>(null);
  const ys = useRef<number[]>([]);
  const bell = useRef<Hit>(null);
  const mo = useRef<Hit>(null);
  const words = useMemo(() => r.lines.map((l) => syllables(l.text)), [r]);

  const ringBell = () => {
    sfx.bell();
    bell.current?.hit();
  };
  const knock = () => {
    if (r.beat === 'drum') sfx.drum();
    else sfx.mo();
    mo.current?.hit();
  };

  /** Tiến 1 tiếng (1 âm tiết = 1 tiếng mõ). Trả về false khi hết bài. */
  const step = (): boolean => {
    const st = state.current;
    if (st.rest > 0) {
      st.rest--;
      return true;
    }
    if (st.line >= r.lines.length) return false;
    st.syl++;
    if (st.syl >= words[st.line].length) {
      if (r.lines[st.line].bell) {
        ringBell();
        st.rest = 3;
      }
      st.line++;
      st.syl = 0;
      if (st.line >= r.lines.length) {
        setLine(st.line);
        setSyl(0);
        markDone('chant');
        const n = noteChant(r.id);
        const rt = retreatState();
        toast(rt && rt.ritual === r.id && !rt.broken ? `Viên mãn thời tụng thứ ${n}. Khoá tụng ${rt.done.length}/${rt.days} ngày.` : `Viên mãn thời tụng thứ ${n} bài này. Công đức hồi hướng.`);
        return false;
      }
    }
    setLine(st.line);
    setSyl(st.syl);
    return true;
  };

  useEffect(() => {
    if (!running || manual || !r.bpm) return;
    const id = setInterval(() => {
      if (state.current.rest === 0 && r.beat !== 'none') knock();
      if (!step()) setRunning(false);
    }, 60000 / r.bpm);
    return () => clearInterval(id);
  }, [running, manual, r]);

  useEffect(() => {
    const y = ys.current[line];
    if (y !== undefined) scroll.current?.scrollTo({ y: Math.max(0, y - 40), animated: true });
  }, [line]);

  const finished = line >= r.lines.length;
  const restart = () => {
    state.current = { line: 0, syl: 0, rest: 0 };
    setLine(0);
    setSyl(0);
    setRunning(!manual);
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 6, gap: 4 }}>
        {r.lines.map((l, i) => (
          <View key={i} onLayout={(e) => (ys.current[i] = e.nativeEvent.layout.y)} style={[s.line, i === line && s.lineOn]}>
            <Text style={s.lineT}>
              {words[i].map((w, j) => (
                <Text key={j} style={i < line || (i === line && j < syl) ? s.said : undefined}>{w + ' '}</Text>
              ))}
            </Text>
            {l.say ? <Text style={k.muted}>{l.say}</Text> : null}
          </View>
        ))}
      </ScrollView>
      <View style={s.bar}>
        {/* Chuông, mõ: chỉ là hình rung theo nhịp khi app gõ; thành nút bấm khi "Tự gõ" */}
        <Instrument ref={bell} kind="bell" active={manual} onPress={ringBell} label="Thỉnh chuông" />
        <Instrument ref={mo} kind="mo" active={manual} onPress={() => { knock(); if (!finished) step(); }} label={r.beat === 'drum' ? 'Gõ trống pháp' : 'Gõ mõ'} />
        <View style={{ flex: 1, gap: 6 }}>
          {finished ? (
            <Btn label="Tụng lại" small onPress={restart} />
          ) : manual ? (
            r.bpm ? <Btn label="Theo nhịp" small kind="ghost" onPress={() => { setManual(false); setRunning(true); }} a11y="Để app gõ theo nhịp" /> : null
          ) : (
            <Btn label={running ? 'Tạm dừng' : 'Tiếp tục'} small kind="ghost" onPress={() => setRunning((v) => !v)} />
          )}
          {!manual && !finished ? <Btn label="Tự gõ" small onPress={() => { setManual(true); setRunning(false); }} /> : null}
        </View>
      </View>
    </View>
  );
}

interface Hit {
  hit(): void;
}

/** Hình chuông đồng / mõ gỗ vẽ bằng View (không dùng ảnh); rung nhẹ mỗi lần gõ. */
const Instrument = forwardRef<Hit, { kind: 'bell' | 'mo'; active: boolean; onPress: () => void; label: string }>(function Instrument({ kind, active, onPress, label }, ref) {
  const a = useRef(new Animated.Value(0)).current;
  useImperativeHandle(ref, () => ({
    hit: () => {
      a.setValue(1);
      Animated.spring(a, { toValue: 0, friction: 3, tension: 120, useNativeDriver: true }).start();
    },
  }));
  const scale = a.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] });
  const rotate = a.interpolate({ inputRange: [0, 1], outputRange: ['0deg', kind === 'bell' ? '8deg' : '-6deg'] });
  const body = (
    <Animated.View style={{ transform: [{ scale }, { rotate }], alignItems: 'center' }}>
      {kind === 'bell' ? (
        <View style={{ alignItems: 'center' }}>
          <View style={s.bellLoop} />
          <View style={s.bellTop} />
          <View style={s.bellBody}>
            <View style={[s.bellBand, { top: 8 }]} />
            <View style={[s.bellBand, { top: 26 }]} />
            <View style={s.bellKnob} />
          </View>
          <View style={s.bellLip} />
        </View>
      ) : (
        <View style={s.moBody}>
          <View style={s.moSlit} />
          <View style={s.moShine} />
        </View>
      )}
    </Animated.View>
  );
  return (
    <Pressable
      onPress={active ? onPress : undefined}
      disabled={!active}
      style={({ pressed }) => [s.inst, active && s.instOn, pressed && { opacity: 0.8 }]}
      accessibilityRole={active ? 'button' : 'image'}
      accessibilityLabel={active ? label : kind === 'bell' ? 'Chuông' : 'Mõ'}
    >
      {body}
      {active ? <Text style={s.instT}>{kind === 'bell' ? 'Chuông' : 'Mõ'}</Text> : null}
    </Pressable>
  );
});

const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

function FollowChant({ rec }: { rec: Recording }) {
  const player = useAudioPlayer({ uri: rec.url });
  const st = useAudioPlayerStatus(player);
  const credited = useRef(false);
  useEffect(() => {
    player.play();
  }, [player]);
  useEffect(() => {
    if (!credited.current && st.duration > 0 && (st.didJustFinish || st.currentTime / st.duration > 0.9)) {
      credited.current = true;
      markDone('chant');
      toast('Viên mãn một thời tụng. Công đức hồi hướng.');
    }
  }, [st.currentTime, st.didJustFinish, st.duration]);
  const pct = st.duration > 0 ? Math.min(1, st.currentTime / st.duration) : 0;
  return (
    <View style={{ padding: 12, gap: 10 }}>
      <Text style={k.muted}>{rec.desc}</Text>
      <Text style={s.credit}>{`${rec.author} · ${rec.license}`}</Text>
      <Pressable onPress={() => void Linking.openURL(rec.source)} accessibilityRole="link" hitSlop={8}>
        <Text style={s.link}>Xem nguồn ›</Text>
      </Pressable>
      <View style={s.track} accessibilityLabel={`Đã phát ${Math.round(pct * 100)} phần trăm`}>
        <View style={[s.fill, { width: `${pct * 100}%` as const }]} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={k.muted}>{`${mmss(st.currentTime)} / ${mmss(st.duration || rec.duration)}`}</Text>
        {st.isBuffering ? <ActivityIndicator color={C.gold} /> : null}
        <View style={{ flex: 1 }} />
        <Btn label="Mõ" small kind="ghost" onPress={() => sfx.mo()} />
        <Btn label={st.playing ? 'Tạm dừng' : 'Phát'} small onPress={() => (st.playing ? player.pause() : player.play())} />
      </View>
    </View>
  );
}

const BRONZE = '#b8863a';
const s = StyleSheet.create({
  panel: { backgroundColor: '#120c09f4', borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: 1, borderColor: C.gold, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 6, paddingTop: 6, paddingBottom: 4, borderBottomWidth: 1, borderBottomColor: C.line },
  back: { width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: C.panel },
  backT: { color: C.ink, fontSize: 24, lineHeight: 26, marginTop: -2 },
  title: { flex: 1, color: C.gold, fontSize: 16, fontWeight: '800' },
  group: { color: C.ink, fontWeight: '700', fontSize: 14 },
  item: { padding: 12, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.panel, gap: 2, minHeight: TOUCH },
  itemT: { color: C.ink, fontSize: 15, fontWeight: '700' },
  credit: { color: C.gold, fontSize: 12 },
  link: { color: C.gold, fontSize: 13, textDecorationLine: 'underline' },
  line: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: 'transparent' },
  lineOn: { borderColor: C.gold, backgroundColor: C.panel },
  lineT: { color: C.muted, fontSize: 18, lineHeight: 27, fontFamily: 'serif' },
  said: { color: C.gold },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderTopWidth: 1, borderTopColor: C.line },
  inst: { width: 76, height: 82, borderRadius: 14, alignItems: 'center', justifyContent: 'center', opacity: 0.85 },
  instOn: { backgroundColor: C.panel2, borderWidth: 1, borderColor: C.gold, opacity: 1 },
  instT: { color: C.gold, fontSize: 11, fontWeight: '800', marginTop: 2 },
  bellLoop: { width: 12, height: 8, borderTopLeftRadius: 6, borderTopRightRadius: 6, borderWidth: 2, borderBottomWidth: 0, borderColor: BRONZE },
  bellTop: { width: 26, height: 10, borderTopLeftRadius: 13, borderTopRightRadius: 13, backgroundColor: '#c9984a' },
  bellBody: { width: 34, height: 36, backgroundColor: BRONZE, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },
  bellBand: { position: 'absolute', left: 0, right: 0, height: 3, backgroundColor: '#8a5f24' },
  bellKnob: { position: 'absolute', left: 13, top: 14, width: 8, height: 8, borderRadius: 4, backgroundColor: '#e2b765' },
  bellLip: { width: 42, height: 6, borderRadius: 3, backgroundColor: '#9a6c2c' },
  moBody: { width: 58, height: 44, borderRadius: 24, backgroundColor: '#7a3a1c', borderWidth: 2, borderColor: '#4e220e', alignItems: 'center', justifyContent: 'center' },
  moSlit: { width: 34, height: 5, borderRadius: 3, backgroundColor: '#2a1006', marginTop: 10 },
  moShine: { position: 'absolute', left: 10, top: 6, width: 16, height: 6, borderRadius: 3, backgroundColor: '#b0643a88' },
  track: { height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: C.gold },
});

/** Khoá tụng: phát nguyện tụng một bài liên tục 7 / 21 / 49 ngày; lỡ 1 ngày thì báo gián đoạn, phát nguyện lại được. */
function RetreatBox({ rituals }: { rituals: Ritual[] }) {
  const [rt, setRt] = useState(() => retreatState());
  const [choosing, setChoosing] = useState(false);
  const [ritual, setRitual] = useState<Ritual | null>(null);
  if (rt && !choosing) {
    return (
      <View style={[s.item, { borderColor: rt.broken ? C.line : C.gold }]}>
        <Text style={s.itemT}>{`Khoá tụng ${rt.days} ngày · ${rt.name}`}</Text>
        <Text style={k.muted}>
          {rt.finished ? `Viên mãn ${rt.days} ngày. Tùy hỷ công đức!` : rt.broken ? 'Khoá tụng đã gián đoạn (lỡ một ngày). Bạn có thể phát nguyện lại.' : `Ngày ${rt.day}/${rt.days} · đã tụng ${rt.done.length} ngày`}
        </Text>
        {rt.finished || rt.broken ? (
          <Btn label="Phát nguyện khoá mới" small kind="ghost" onPress={() => { cancelRetreat(); setRt(null); setChoosing(true); }} />
        ) : (
          <Btn label="Dừng khoá tụng" small kind="ghost" onPress={() => { cancelRetreat(); setRt(null); }} />
        )}
      </View>
    );
  }
  if (!choosing) return <Btn label="Phát nguyện khoá tụng 7 / 21 / 49 ngày" small kind="ghost" onPress={() => setChoosing(true)} />;
  return (
    <View style={[s.item, { gap: 8 }]}>
      <Text style={s.itemT}>Chọn bài cho khoá tụng</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {rituals.map((r) => (
          <Chip key={r.id} label={r.name} on={ritual?.id === r.id} onPress={() => setRitual(r)} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {RETREAT_DAYS.map((d) => (
          <Chip key={d} label={`${d} ngày`} on={false} onPress={() => { if (!ritual) return toast('Chọn bài kinh trước'); setRt(retreatState() ?? { ...startRetreat(ritual.id, ritual.name, d), day: 1, broken: false, finished: false }); setChoosing(false); toast(`Đã phát nguyện khoá tụng ${d} ngày`); }} />
        ))}
      </View>
    </View>
  );
}
