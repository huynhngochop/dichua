import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { addMeditation } from '../../../src/lib/progress';
import { MEDITATION_COURSE } from '../../../src/data/practice';
import { completeCourseDay, courseState } from '../../../src/lib/practice';
import { sfx } from '../audio/sound';
import { toast } from '../state';
import { C } from '../theme';
import { Btn, Chip, k } from './kit';

const MINUTES = [5, 10, 15, 20];
/** Nhịp thở 4 – 4 – 6 giây (hít vào – giữ – thở ra). */
const PHASES: { label: string; sec: number; to: number }[] = [
  { label: 'Hít vào', sec: 4, to: 1 },
  { label: 'Giữ hơi', sec: 4, to: 1 },
  { label: 'Thở ra', sec: 6, to: 0.55 },
];
const KEEP = 'dichua-meditate';

/**
 * Bảng thiền nổi ngay trên cảnh chánh điện (nhân vật vẫn ngồi trên bồ đoàn):
 * chọn thời gian, bắt đầu / kết thúc, nhịp thở và đồng hồ. Màn hình giữ sáng khi đang thiền.
 */
export function MeditatePanel({ onClose, onRunning }: { onClose: () => void; onRunning?: (on: boolean) => void }) {
  // Lộ trình thiền 7 ngày cho người mới: mặc định bài hôm nay (chưa xong lộ trình và hôm nay chưa thiền bài này)
  const [course] = useState(() => courseState());
  const lesson = !course.finished && !course.todayDone ? MEDITATION_COURSE[course.index] : null;
  const [min, setMin] = useState(lesson?.minutes ?? 5);
  const [running, setRunning] = useState(false);
  const [left, setLeft] = useState(5 * 60);
  const [phase, setPhase] = useState(0);
  const scale = useRef(new Animated.Value(0.55)).current;
  const started = useRef(0);

  useEffect(() => {
    if (!running) setLeft(min * 60);
  }, [min, running]);

  useEffect(() => {
    onRunning?.(running);
    if (!running) return;
    void activateKeepAwakeAsync(KEEP).catch(() => {});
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
    const id = setInterval(() => {
      const l = Math.max(0, Math.round(min * 60 - (Date.now() - started.current) / 1000));
      setLeft(l);
      if (l <= 0) end(true);
    }, 500);
    return () => {
      stop = true;
      scale.stopAnimation();
      clearInterval(id);
      void deactivateKeepAwake(KEEP);
    };
  }, [running]);

  useEffect(() => () => end(false), []);
  const [idleH, setIdleH] = useState(0);

  function end(complete: boolean): void {
    if (!started.current) return;
    const sec = (Date.now() - started.current) / 1000;
    const total = addMeditation(sec);
    const advanced = complete && lesson && completeCourseDay(sec / 60);
    started.current = 0;
    setRunning(false);
    sfx.bell();
    if (advanced) toast(course.index + 1 >= MEDITATION_COURSE.length ? 'Viên mãn lộ trình thiền 7 ngày. Tùy hỷ!' : `Xong ngày ${course.index + 1} lộ trình thiền. Mai gặp lại ở bài kế tiếp.`);
    else if (complete) toast(total >= 300 ? 'Viên mãn buổi thiền. Đã xong việc lành ngồi thiền.' : 'Viên mãn buổi thiền.');
  }

  const start = () => {
    started.current = Date.now();
    sfx.bell();
    setRunning(true);
  };

  return (
    // Giữ nguyên chiều cao khi bắt đầu thiền: bảng không "tụt" xuống, nút × đứng yên chỗ người dùng vừa thấy
    <View style={[s.panel, running && idleH > 0 && { minHeight: idleH }]} onLayout={(e) => !running && setIdleH(e.nativeEvent.layout.height)} accessibilityLabel="Thiền định">
      <View style={s.head}>
        <Text style={s.title}>Thiền định</Text>
        <Pressable onPress={() => { end(false); onClose(); }} style={s.close} accessibilityRole="button" accessibilityLabel="Đóng bảng thiền">
          <Text style={{ color: C.ink, fontSize: 20 }}>×</Text>
        </Pressable>
      </View>
      {running ? (
        <View style={[s.row, { flex: 1 }]}>
          <View style={s.orbBox}>
            <Animated.View style={[s.orb, { transform: [{ scale }] }]} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.phase} accessibilityLiveRegion="polite">{PHASES[phase].label}</Text>
            <Text style={s.time}>{`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}</Text>
          </View>
          <Btn label="Kết thúc" small kind="ghost" onPress={() => end(false)} />
        </View>
      ) : (
        <>
          {lesson ? (
            <Pressable onPress={() => setMin(lesson.minutes)} style={[s.lesson, min === lesson.minutes && { borderColor: C.gold }]} accessibilityRole="button" accessibilityLabel={`Lộ trình 7 ngày, ngày ${course.index + 1}: ${lesson.title}, ${lesson.minutes} phút`}>
              <Text style={s.lessonK}>{`Lộ trình 7 ngày · ngày ${course.index + 1}/${MEDITATION_COURSE.length} · ${lesson.minutes} phút`}</Text>
              <Text style={s.lessonT}>{lesson.title}</Text>
              <Text style={k.muted}>{lesson.focus}</Text>
            </Pressable>
          ) : null}
          <View style={s.chips}>
            {(lesson && !MINUTES.includes(lesson.minutes) ? [lesson.minutes, ...MINUTES] : MINUTES).map((m) => <Chip key={m} label={`${m} phút`} on={min === m} onPress={() => setMin(m)} />)}
          </View>
          <Text style={k.muted}>Nhạc thiền theo tông đang phát trong chánh điện; tắt bằng nút ♪ ở trên.</Text>
          <Btn label="Bắt đầu thiền" onPress={start} style={{ marginTop: 6 }} />
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  panel: { marginHorizontal: 10, marginBottom: 8, padding: 12, borderRadius: 16, backgroundColor: '#120c09ee', borderWidth: 1, borderColor: C.gold, gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1, color: C.gold, fontSize: 16, fontWeight: '700' },
  close: { width: 48, height: 48, marginRight: -8, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  lesson: { padding: 10, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.panel, gap: 3 },
  lessonK: { color: C.muted, fontSize: 11.5, fontWeight: '700' },
  lessonT: { color: C.gold, fontSize: 15, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  orbBox: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
  orb: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#e0b15840', borderWidth: 2, borderColor: C.gold },
  phase: { color: C.ink, fontSize: 18, fontWeight: '700' },
  time: { color: C.gold, fontSize: 26, fontWeight: '300' },
});
