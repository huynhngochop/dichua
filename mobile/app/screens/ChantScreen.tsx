import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { ritualsFor, type Ritual } from '../../../src/data/rituals';
import { recordingsFor, type Recording } from '../../../src/data/recordings';
import { markDone } from '../../../src/lib/progress';
import { sfx } from '../audio/sound';
import { toast } from '../state';
import { C, TOUCH } from '../theme';
import { AdBanner } from '../ui/AdBanner';
import { Btn, Chip, ChipRow, Header, k } from '../ui/kit';

type Mode = 'self' | 'follow';

/**
 * Tụng kinh 2 chế độ:
 * - Tự tụng: chỉ có chuông + mõ (hoặc trống pháp). App gõ đều theo nhịp nghi thức, tô sáng chữ đang tụng;
 *   hoặc tự gõ mõ từng tiếng để đi theo tốc độ của mình.
 * - Tụng theo: phát bản ghi trực tuyến miễn phí, ghi rõ tác giả, giấy phép và nguồn.
 * Màn không có menu dưới ⇒ banner sát đáy.
 */
export function ChantScreen({ sect, onClose, insets, subtitle }: { sect: string; onClose: () => void; insets: { top: number; bottom: number }; subtitle?: string }) {
  const [mode, setMode] = useState<Mode>('self');
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Tụng kinh" sub={subtitle} onBack={onClose} top={insets.top} />
      <View style={s.seg} accessibilityRole="tablist">
        {([['self', 'Tự tụng (chuông mõ)'], ['follow', 'Tụng theo bản ghi']] as const).map(([m, l]) => (
          <Pressable key={m} onPress={() => setMode(m)} style={[s.segB, mode === m && s.segOn]} accessibilityRole="tab" accessibilityState={{ selected: mode === m }}>
            <Text style={[s.segT, mode === m && { color: '#17110d' }]}>{l}</Text>
          </Pressable>
        ))}
      </View>
      {mode === 'self' ? <SelfChant sect={sect} /> : <FollowChant sect={sect} />}
      <AdBanner bottomInset={insets.bottom} />
    </View>
  );
}

const syllables = (t: string) => t.split(/\s+/).filter(Boolean);

function SelfChant({ sect }: { sect: string }) {
  const rituals = ritualsFor(sect);
  const [r, setR] = useState<Ritual>(rituals[0]);
  const [line, setLine] = useState(0);
  const [syl, setSyl] = useState(0);
  const [running, setRunning] = useState(false);
  const state = useRef({ line: 0, syl: 0, rest: 0 });
  const scroll = useRef<ScrollView>(null);
  const ys = useRef<number[]>([]);

  const words = useMemo(() => r.lines.map((l) => syllables(l.text)), [r]);

  const reset = (next: Ritual) => {
    setRunning(false);
    setR(next);
    state.current = { line: 0, syl: 0, rest: 0 };
    setLine(0);
    setSyl(0);
  };

  /** Tiến 1 tiếng (1 âm tiết = 1 tiếng mõ). `beat`: app tự gõ (false khi người dùng tự bấm mõ). Trả về false khi hết bài. */
  const step = (beat = true): boolean => {
    const st = state.current;
    if (st.rest > 0) {
      st.rest--;
      return true;
    }
    if (st.line >= r.lines.length) return false;
    if (beat && r.beat === 'mo') sfx.mo();
    else if (beat && r.beat === 'drum') sfx.drum();
    st.syl++;
    if (st.syl >= words[st.line].length) {
      if (r.lines[st.line].bell) {
        sfx.bell();
        st.rest = 3;
      }
      st.line++;
      st.syl = 0;
      if (st.line >= r.lines.length) {
        setLine(st.line);
        setSyl(0);
        markDone('chant');
        toast('Viên mãn một thời tụng. Công đức hồi hướng.');
        return false;
      }
    }
    setLine(st.line);
    setSyl(st.syl);
    return true;
  };

  useEffect(() => {
    if (!running) return;
    const ms = 60000 / (r.bpm || 72);
    const id = setInterval(() => {
      if (!step()) setRunning(false);
    }, ms);
    return () => clearInterval(id);
  }, [running, r]);

  useEffect(() => {
    const y = ys.current[line];
    if (y !== undefined) scroll.current?.scrollTo({ y: Math.max(0, y - 120), animated: true });
  }, [line]);

  const finished = line >= r.lines.length;
  return (
    <View style={{ flex: 1 }}>
      <ChipRow>
        {rituals.map((x) => <Chip key={x.id} label={x.name} on={x.id === r.id} onPress={() => reset(x)} />)}
      </ChipRow>
      <Text style={[k.muted, { paddingHorizontal: 16, marginTop: 8 }]}>{`${r.desc}${r.bpm ? ` · nhịp ${r.bpm}/phút` : ' · tụng không mõ'}`}</Text>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 10 }}>
        {r.lines.map((l, i) => (
          <View key={i} onLayout={(e) => (ys.current[i] = e.nativeEvent.layout.y)} style={[s.line, i === line && s.lineOn]}>
            <Text style={s.lineT}>
              {words[i].map((w, j) => (
                <Text key={j} style={i < line || (i === line && j < syl) ? s.said : undefined}>{w + ' '}</Text>
              ))}
            </Text>
            {l.say ? <Text style={k.muted}>{l.say}</Text> : null}
            {l.bell ? <Text style={s.bellMark}>◉ chuông</Text> : null}
          </View>
        ))}
      </ScrollView>
      <View style={s.bar}>
        <Btn label={finished ? 'Tụng lại' : running ? 'Tạm dừng' : 'Tự gõ theo nhịp'} kind="red" onPress={() => (finished ? reset(r) : setRunning((v) => !v))} style={{ flex: 1 }} />
        <Pressable onPress={() => { sfx.mo(); if (!running && !finished) step(false); }} style={s.mo} accessibilityRole="button" accessibilityLabel="Gõ mõ (tụng theo tốc độ của bạn)">
          <Text style={s.moT}>Mõ</Text>
        </Pressable>
        <Pressable onPress={() => sfx.bell()} style={s.mo} accessibilityRole="button" accessibilityLabel="Thỉnh chuông">
          <Text style={s.moT}>Chuông</Text>
        </Pressable>
      </View>
    </View>
  );
}

const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

function FollowChant({ sect }: { sect: string }) {
  const list = recordingsFor(sect);
  const [rec, setRec] = useState<Recording | null>(list[0] ?? null);
  const player = useAudioPlayer(rec ? { uri: rec.url } : null);
  const st = useAudioPlayerStatus(player);
  const credited = useRef(false);

  useEffect(() => {
    credited.current = false;
  }, [rec]);
  useEffect(() => {
    if (!credited.current && st.duration > 0 && (st.didJustFinish || st.currentTime / st.duration > 0.9)) {
      credited.current = true;
      markDone('chant');
      toast('Viên mãn một thời tụng. Công đức hồi hướng.');
    }
  }, [st.currentTime, st.didJustFinish, st.duration]);

  const pct = st.duration > 0 ? Math.min(1, st.currentTime / st.duration) : 0;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }}>
      <Text style={k.muted}>Bản ghi phát trực tuyến (cần mạng). Tất cả đều miễn phí với giấy phép cho phép dùng lại.</Text>
      {list.map((x) => (
        <Pressable key={x.id} onPress={() => setRec(x)} style={[s.rec, rec?.id === x.id && s.recOn]} accessibilityRole="radio" accessibilityState={{ checked: rec?.id === x.id }}>
          <Text style={s.recT}>{x.title}</Text>
          <Text style={k.muted}>{x.desc}</Text>
          <Text style={s.credit}>{`${x.author} · ${x.license} · ${mmss(x.duration)}`}</Text>
          <Pressable onPress={() => void Linking.openURL(x.source)} accessibilityRole="link" hitSlop={8}>
            <Text style={s.link}>Xem nguồn ›</Text>
          </Pressable>
        </Pressable>
      ))}
      {rec ? (
        <View style={s.player}>
          <View style={s.track} accessibilityLabel={`Đã phát ${Math.round(pct * 100)} phần trăm`}>
            <View style={[s.fill, { width: `${pct * 100}%` as const }]} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={k.muted}>{`${mmss(st.currentTime)} / ${mmss(st.duration || rec.duration)}`}</Text>
            {st.isBuffering ? <ActivityIndicator color={C.gold} /> : null}
            <View style={{ flex: 1 }} />
            <Btn label="Mõ" small kind="ghost" onPress={() => sfx.mo()} />
            <Btn label={st.playing ? 'Tạm dừng' : 'Phát'} onPress={() => (st.playing ? player.pause() : player.play())} />
          </View>
        </View>
      ) : (
        <Text style={k.muted}>Chưa có bản ghi phù hợp cho tông này.</Text>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  seg: { flexDirection: 'row', marginHorizontal: 16, marginBottom: 10, borderRadius: 12, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  segB: { flex: 1, minHeight: TOUCH, alignItems: 'center', justifyContent: 'center', backgroundColor: C.panel },
  segOn: { backgroundColor: C.gold },
  segT: { color: C.ink, fontWeight: '700', fontSize: 14 },
  line: { padding: 12, borderRadius: 12, borderWidth: 1, borderColor: 'transparent', gap: 4 },
  lineOn: { borderColor: C.gold, backgroundColor: C.panel },
  lineT: { color: C.muted, fontSize: 20, lineHeight: 30, fontFamily: 'serif' },
  said: { color: C.gold },
  bellMark: { color: '#f2a6b8', fontSize: 12 },
  bar: { flexDirection: 'row', gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: C.line },
  mo: { minWidth: 64, minHeight: TOUCH + 4, borderRadius: 14, borderWidth: 1, borderColor: C.gold, alignItems: 'center', justifyContent: 'center', backgroundColor: C.panel2 },
  moT: { color: C.gold, fontWeight: '800' },
  rec: { padding: 12, borderRadius: 14, borderWidth: 1, borderColor: C.line, backgroundColor: C.panel, gap: 4 },
  recOn: { borderColor: C.gold },
  recT: { color: C.ink, fontSize: 15, fontWeight: '700' },
  credit: { color: C.gold, fontSize: 12 },
  link: { color: C.gold, fontSize: 13, textDecorationLine: 'underline', paddingVertical: 4 },
  player: { padding: 12, borderRadius: 14, backgroundColor: C.panel2, gap: 10 },
  track: { height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: C.gold },
});
