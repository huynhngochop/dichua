import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import { useAudioPlayer } from 'expo-audio';
import { AMBIENT } from '../../../src/data/recordings';
import { addMeditation } from '../../../src/lib/progress';
import { DRONES } from '../audio/synth';
import { sfx, startDrone, stopDrone } from '../audio/sound';
import { toast } from '../state';
import { C } from '../theme';
import { AdBanner } from '../ui/AdBanner';
import { Btn, Chip, ChipRow, Header, k } from '../ui/kit';

const MINUTES = [5, 10, 15, 20];
/** Nhịp thở 4 – 4 – 6 giây (hít vào – giữ – thở ra). */
const PHASES: { label: string; sec: number; to: number }[] = [
  { label: 'Hít vào', sec: 4, to: 1 },
  { label: 'Giữ hơi', sec: 4, to: 1 },
  { label: 'Thở ra', sec: 6, to: 0.55 },
];
type Music = 'drone' | 'bowl' | 'none';

/** Thiền hít thở có hẹn giờ; nhạc nền theo tông. Màn sáng suốt buổi. Không menu dưới ⇒ banner sát đáy. */
export function MeditateScreen({ sect, onClose, insets }: { sect: string; onClose: () => void; insets: { top: number; bottom: number } }) {
  useKeepAwake();
  const [min, setMin] = useState(5);
  const [music, setMusic] = useState<Music>('drone');
  const [running, setRunning] = useState(false);
  const [left, setLeft] = useState(5 * 60);
  const [phase, setPhase] = useState(0);
  const scale = useRef(new Animated.Value(0.55)).current;
  const started = useRef(0);
  const counted = useRef(0);
  const bowl = useAudioPlayer(music === 'bowl' ? { uri: AMBIENT[0].url } : null);

  useEffect(() => {
    if (!running) setLeft(min * 60);
  }, [min, running]);

  // nhịp thở
  useEffect(() => {
    if (!running) return;
    let i = 0;
    let stop = false;
    const run = () => {
      if (stop) return;
      const p = PHASES[i % PHASES.length];
      setPhase(i % PHASES.length);
      Animated.timing(scale, { toValue: p.to, duration: p.sec * 1000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }).start(() => {
        i++;
        run();
      });
    };
    run();
    return () => {
      stop = true;
      scale.stopAnimation();
    };
  }, [running]);

  // đồng hồ
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const el = (Date.now() - started.current) / 1000;
      const l = Math.max(0, Math.round(min * 60 - el));
      setLeft(l);
      if (l <= 0) end(true);
    }, 500);
    return () => clearInterval(id);
  }, [running]);

  // nhạc nền
  useEffect(() => {
    if (!running) return;
    if (music === 'drone') startDrone(sect, 0.45);
    if (music === 'bowl') {
      bowl.loop = true;
      bowl.play();
    }
    return () => {
      stopDrone();
      bowl.pause();
    };
  }, [running, music]);

  useEffect(() => () => end(false), []);

  function end(complete: boolean): void {
    if (!started.current) return;
    const sec = (Date.now() - started.current) / 1000 - counted.current;
    counted.current += sec;
    const total = addMeditation(sec);
    started.current = 0;
    counted.current = 0;
    setRunning(false);
    if (complete) {
      sfx.bell();
      toast(total >= 300 ? 'Viên mãn buổi thiền. Đã xong việc lành ngồi thiền.' : 'Viên mãn buổi thiền.');
    }
  }

  const start = () => {
    started.current = Date.now();
    counted.current = 0;
    sfx.bell();
    setRunning(true);
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Thiền định" sub="Theo dõi hơi thở, buông bỏ suy nghĩ" onBack={() => { end(false); onClose(); }} top={insets.top} />
      <View style={s.stage}>
        <Animated.View style={[s.orb, { transform: [{ scale }] }]} />
        <View style={s.center} pointerEvents="none">
          <Text style={s.phase} accessibilityLiveRegion="polite">{running ? PHASES[phase].label : 'Sẵn sàng'}</Text>
          <Text style={s.time}>{`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}</Text>
        </View>
      </View>
      {!running ? (
        <View style={{ gap: 10, paddingBottom: 12 }}>
          <ChipRow>
            {MINUTES.map((m) => <Chip key={m} label={`${m} phút`} on={min === m} onPress={() => setMin(m)} />)}
          </ChipRow>
          <ChipRow>
            <Chip label={DRONES[sect]?.label ?? 'Nhạc thiền'} on={music === 'drone'} onPress={() => setMusic('drone')} />
            <Chip label="Chuông xoay (bản ghi)" on={music === 'bowl'} onPress={() => setMusic('bowl')} />
            <Chip label="Im lặng" on={music === 'none'} onPress={() => setMusic('none')} />
          </ChipRow>
          {music === 'bowl' ? <Text style={[k.muted, { paddingHorizontal: 16 }]}>{`Chuông xoay: ${AMBIENT[0].author} · ${AMBIENT[0].license} (cần mạng)`}</Text> : null}
          <Btn label="Bắt đầu" onPress={start} style={{ marginHorizontal: 16 }} />
        </View>
      ) : (
        <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
          <Btn label="Kết thúc" kind="ghost" onPress={() => end(false)} />
        </View>
      )}
      {/* đang thiền: không quảng cáo, chỉ giữ khoảng an toàn đáy */}
      {running ? <View style={{ height: insets.bottom }} /> : <AdBanner bottomInset={insets.bottom} />}
    </View>
  );
}

const s = StyleSheet.create({
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  orb: { width: 260, height: 260, borderRadius: 130, backgroundColor: '#e0b15833', borderWidth: 2, borderColor: C.gold },
  center: { position: 'absolute', alignItems: 'center' },
  phase: { color: C.ink, fontSize: 22, fontWeight: '700' },
  time: { color: C.gold, fontSize: 40, fontWeight: '300', marginTop: 4 },
});
