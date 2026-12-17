import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { DAILY_LIMIT, QUESTS, STREAK_BONUS, STREAK_GRACE_DAYS, STREAK_KEEPSAKES, WEEKLY, dailyQuests, questById, type Quest, type QuestId, type WeeklyId } from '../../../src/data/quests';
import { HOLY_DAYS, fromLunar, holyName, toLunar } from '../../../src/lib/lunar';
import { claimQuest, claimWeekly, getQuestState, getWeeklyState, today, type WeeklyState } from '../../../src/lib/shop';
import { track } from '../lib/telemetry';
import { errText, toast, useBalance, useDoneToday } from '../state';
import { C } from '../theme';
import { refreshWidget } from '../widget/widget';
import { Balance, Btn, Card, Header, Section, k } from '../ui/kit';

const WEEK = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

/** Tab Nhiệm vụ: chuỗi ngày, nhiệm vụ hằng ngày (nhận thưởng Liên Hoa), lịch âm tháng này. */
export function QuestsScreen({ top, onGo }: { top: number; onGo: (q: QuestId) => void }) {
  const balance = useBalance();
  const done = useDoneToday();
  const [claimed, setClaimed] = useState<QuestId[]>([]);
  const [streak, setStreak] = useState({ cur: 0, best: 0 });
  const [busy, setBusy] = useState<QuestId | WeeklyId | null>(null);
  const [weekly, setWeekly] = useState<WeeklyState | null>(null);

  const refresh = useCallback(() => {
    void getQuestState()
      .then((q) => {
        setClaimed(q.claimed);
        setStreak({ cur: q.streak, best: q.best });
        refreshWidget(q.streak);
      })
      .catch(() => {});
    void getWeeklyState().then(setWeekly).catch(() => {});
  }, []);
  useEffect(refresh, [refresh]);

  const claim = async (id: QuestId) => {
    setBusy(id);
    try {
      const r = await claimQuest(id);
      setClaimed((c) => [...c, id]);
      setStreak({ cur: r.streak, best: r.best });
      toast(r.bonus ? `+${r.reward} Liên Hoa · tuỳ hỷ chuỗi ${r.streak} ngày +${r.bonus}` : `+${r.reward} Liên Hoa`);
      track('quest_claim', { id, streak: r.streak });
      refreshWidget(r.streak);
      void getWeeklyState().then(setWeekly).catch(() => {});
    } catch (e) {
      toast(errText(e));
    } finally {
      setBusy(null);
    }
  };

  const claimW = async (id: WeeklyId) => {
    setBusy(id);
    try {
      const r = await claimWeekly(id);
      setWeekly((w) => (w ? { ...w, claimed: [...w.claimed, id] } : w));
      toast(`+${r.reward} Liên Hoa · việc lành tuần này`);
      track('weekly_claim', { id });
    } catch (e) {
      toast(errText(e));
    } finally {
      setBusy(null);
    }
  };

  const next = STREAK_BONUS.map(([d, b]) => ({ d: Math.ceil((streak.cur + 1) / d) * d, b })).sort((a, b) => a.d - b.d)[0];
  // 3 việc gợi ý hôm nay + việc lành khác đã làm (vẫn nhận được nếu chưa đủ 3)
  const picks = dailyQuests(today());
  const extra = QUESTS.filter((q) => !picks.includes(q.id) && (done.includes(q.id) || claimed.includes(q.id)));
  const full = claimed.length >= DAILY_LIMIT;
  const row = (q: Quest) => {
    const isClaimed = claimed.includes(q.id);
    const isDone = done.includes(q.id);
    return (
      <View key={q.id} style={[s.q, (isClaimed || (full && !isClaimed)) && { opacity: 0.6 }]}>
        <Text style={[s.tick, (isDone || isClaimed) && { color: C.gold, borderColor: C.gold }]} accessibilityLabel={isClaimed ? 'Đã nhận' : isDone ? 'Đã làm' : 'Chưa làm'}>
          {isDone || isClaimed ? '✓' : ''}
        </Text>
        <View style={{ flex: 1 }}>
          <Text style={s.qT}>{q.name}</Text>
          <Text style={k.muted}>{`${q.hint} · +${q.reward}`}</Text>
        </View>
        {isClaimed ? (
          <Text style={s.got}>Đã nhận</Text>
        ) : full ? (
          <Text style={s.got}>Đủ 3 việc</Text>
        ) : isDone ? (
          <Btn label={busy === q.id ? '…' : `Tuỳ hỷ +${q.reward}`} small onPress={() => void claim(q.id)} disabled={busy !== null} />
        ) : (
          <Btn label="Làm" small kind="ghost" onPress={() => onGo(q.id)} a11y={`Làm nhiệm vụ: ${q.name}`} />
        )}
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Việc lành" sub="Mỗi ngày ba việc lành, tuỳ hỷ bằng hoa Liên Hoa" top={top} right={<Balance value={balance} />} />
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <Card style={s.streak}>
          <Text style={s.big}>{streak.cur}</Text>
          <View style={{ flex: 1 }}>
            <Text style={s.streakT}>ngày liên tục</Text>
            <Text style={k.muted}>{`Kỷ lục ${streak.best} ngày · mốc ${next.d} ngày tuỳ hỷ thêm ${next.b}`}</Text>
            <Text style={k.muted}>{`Lỡ ${STREAK_GRACE_DAYS - 1} ngày vẫn giữ chuỗi.`}</Text>
          </View>
        </Card>
        <View style={s.keeps}>
          {STREAK_KEEPSAKES.map((kp) => {
            const got = streak.best >= kp.days;
            return (
              <View key={kp.days} style={[s.keep, got && s.keepOn]} accessibilityLabel={`${kp.name}${got ? ', đã đạt' : `, cần ${kp.days} ngày`}`}>
                <Text style={[s.keepN, got && { color: C.gold }]}>{kp.days}</Text>
                <Text style={[k.muted, { fontSize: 11, textAlign: 'center' }]} numberOfLines={2}>{kp.name}</Text>
              </View>
            );
          })}
        </View>

        <Section title={`Hôm nay · nhận ${Math.min(claimed.length, DAILY_LIMIT)}/${DAILY_LIMIT}`}>
          <View style={{ gap: 10, paddingHorizontal: 16 }}>
            {picks.map((id) => row(questById.get(id)!))}
            {extra.length ? <Text style={[k.muted, { marginTop: 4 }]}>Việc lành khác đã làm hôm nay</Text> : null}
            {extra.map(row)}
          </View>
        </Section>

        <Section title="Tuần này">
          <View style={{ gap: 10, paddingHorizontal: 16 }}>
            {WEEKLY.map((q) => {
              const have = Math.min(q.goal, weekly?.progress[q.id] ?? 0);
              const got = weekly?.claimed.includes(q.id);
              return (
                <View key={q.id} style={[s.q, got && { opacity: 0.6 }]}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={s.qT}>{q.name}</Text>
                    <Text style={k.muted}>{`${q.hint} · +${q.reward}`}</Text>
                    <View style={s.bar} accessibilityLabel={`Tiến độ ${have} trên ${q.goal}`}>
                      <View style={[s.barIn, { width: `${(have / q.goal) * 100}%` }]} />
                    </View>
                  </View>
                  {got ? (
                    <Text style={s.got}>Đã nhận</Text>
                  ) : have >= q.goal ? (
                    <Btn label={busy === q.id ? '…' : `Tuỳ hỷ +${q.reward}`} small onPress={() => void claimW(q.id)} disabled={busy !== null} />
                  ) : (
                    <Text style={s.got}>{`${have}/${q.goal}`}</Text>
                  )}
                </View>
              );
            })}
          </View>
        </Section>

        <Calendar />
      </ScrollView>
    </View>
  );
}

/** Lịch tháng: ngày dương + âm, tô rằm / mùng 1 / ngày vía; danh sách ngày lễ sắp tới. */
function Calendar() {
  const [offset, setOffset] = useState(0);
  const now = new Date();
  const base = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const y = base.getFullYear();
  const m = base.getMonth();
  const days = new Date(y, m + 1, 0).getDate();
  const lead = (base.getDay() + 6) % 7; // thứ Hai đầu tuần

  const cells = useMemo(() => {
    const out: ({ d: number; l: ReturnType<typeof toLunar>; holy: string | null } | null)[] = Array(lead).fill(null);
    for (let d = 1; d <= days; d++) {
      const l = toLunar(d, m + 1, y);
      out.push({ d, l, holy: holyName(l) });
    }
    return out;
  }, [y, m, days, lead]);

  const upcoming = useMemo(() => {
    const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const ly = toLunar(now.getDate(), now.getMonth() + 1, now.getFullYear()).year;
    const list: { t: number; name: string; date: string }[] = [];
    for (const yy of [ly, ly + 1]) {
      for (const h of HOLY_DAYS) {
        const g = fromLunar(h.d, h.m, yy);
        if (!g) continue;
        const t = new Date(g[2], g[1] - 1, g[0]).getTime();
        if (t >= t0) list.push({ t, name: h.name, date: `${g[0]}/${g[1]} (${h.d}/${h.m} âm)` });
      }
    }
    return list.sort((a, b) => a.t - b.t).slice(0, 4);
  }, []);

  const today = offset === 0 ? now.getDate() : -1;
  return (
    <Section
      title={`Lịch tháng ${m + 1}/${y}`}
      action={
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Btn label="‹" small kind="ghost" onPress={() => setOffset((o) => o - 1)} a11y="Tháng trước" />
          <Btn label="›" small kind="ghost" onPress={() => setOffset((o) => o + 1)} a11y="Tháng sau" />
        </View>
      }
    >
      <View style={s.cal}>
        {WEEK.map((w) => <Text key={w} style={s.wd}>{w}</Text>)}
        {cells.map((c, i) =>
          c ? (
            <Pressable
              key={i}
              style={[s.cell, c.holy && s.cellHoly, c.d === today && s.cellToday]}
              onPress={() => c.holy && toast(`${c.d}/${m + 1}: ${c.holy}`)}
              accessibilityLabel={`Ngày ${c.d}, âm lịch ${c.l.day} tháng ${c.l.month}${c.holy ? ', ' + c.holy : ''}`}
            >
              <Text style={[s.sd, c.d === today && { color: '#17110d' }]}>{c.d}</Text>
              <Text style={[s.ld, c.holy && { color: '#f2a6b8' }, c.d === today && { color: '#17110d' }]}>{c.l.day === 1 ? `${c.l.day}/${c.l.month}` : c.l.day}</Text>
            </Pressable>
          ) : (
            <View key={i} style={s.cell} />
          ),
        )}
      </View>
      <View style={{ paddingHorizontal: 16, gap: 6, marginTop: 10 }}>
        <Text style={s.qT}>Ngày lễ sắp tới</Text>
        {upcoming.map((u) => (
          <Text key={u.t + u.name} style={k.body}>{`${u.date} · ${u.name}`}</Text>
        ))}
      </View>
    </Section>
  );
}

const s = StyleSheet.create({
  streak: { marginHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 14 },
  big: { color: C.gold, fontSize: 44, fontWeight: '800', minWidth: 56, textAlign: 'center' },
  streakT: { color: C.ink, fontSize: 17, fontWeight: '700' },
  q: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line, minHeight: 64 },
  tick: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: C.line, textAlign: 'center', color: C.gold, fontWeight: '800', lineHeight: 22 },
  qT: { color: C.ink, fontSize: 15, fontWeight: '700' },
  got: { color: C.muted, fontWeight: '600' },
  keeps: { flexDirection: 'row', gap: 8, marginHorizontal: 16, marginTop: 10 },
  keep: { flex: 1, alignItems: 'center', padding: 8, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.panel, opacity: 0.55 },
  keepOn: { borderColor: C.gold, opacity: 1 },
  keepN: { color: C.muted, fontSize: 20, fontWeight: '800' },
  bar: { height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' },
  barIn: { height: 6, backgroundColor: C.gold },
  cal: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12 },
  wd: { width: '14.2857%', textAlign: 'center', color: C.muted, fontSize: 12, paddingVertical: 4 },
  cell: { width: '14.2857%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  cellHoly: { backgroundColor: '#3a1f1a' },
  cellToday: { backgroundColor: C.gold },
  sd: { color: C.ink, fontSize: 15, fontWeight: '600' },
  ld: { color: C.muted, fontSize: 10 },
});
