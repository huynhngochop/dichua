import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { CATALOG, CATEGORY_LABEL } from '../../../src/data/catalog';
import { DEMO_SECTS } from '../../../src/data/demo';
import { journal, passport } from '../../../src/lib/progress';
import { sealBook } from '../../../src/lib/sealbook';
import { getSects, getTemplesBySect } from '../../../src/lib/api';
import type { Temple } from '../../../src/types';
import { upcomingHolyDays } from '../../../src/lib/lunar';
import { getUser, setDisplayName, signOut } from '../../../src/lib/auth';
import { isDemo } from '../../../src/lib/supabase';
import { getAvatar, getInventory, owned, saveAvatar, type Inventory } from '../../../src/lib/shop';
import { DEFAULT_AVATAR, HAIR_COLORS, SKINS, type Avatar, type Hair } from '../../../src/sim/avatar';
import { setSound, soundOn } from '../audio/sound';
import { AvatarPreview } from '../gl/AvatarPreview';
import { errText, getProfile, highGfx, saveProfile, setHighGfx, toast, useBalance } from '../state';
import { bigText, setBigText } from '../lib/fontScale';
import { lastSynced, uploadSave } from '../lib/cloudSave';
import { reminderPrefs, setReminderPrefs, type ReminderPrefs } from '../lib/reminders';
import { C } from '../theme';
import { Balance, Btn, Card, Chip, ChipRow, Header, Section, k } from '../ui/kit';
import { hex } from './ShopScreen';

const HAIRS: Record<'male' | 'female', { id: Hair; label: string }[]> = {
  male: [
    { id: 'short', label: 'Tóc ngắn' },
    { id: 'bald', label: 'Cạo trọc' },
    { id: 'long', label: 'Buộc sau' },
  ],
  female: [
    { id: 'bun', label: 'Búi cao' },
    { id: 'long', label: 'Tóc dài' },
    { id: 'short', label: 'Tóc ngắn' },
    { id: 'bald', label: 'Cạo trọc' },
  ],
};

/** Tab Cá nhân: nhân vật (xem trước 3D), túi đồ, hộ chiếu dấu chùa, cài đặt, nguồn. */
export function ProfileScreen({ top, onShop, onSources, onPrivacy, onHermitage, onSectChange }: { top: number; onShop: () => void; onSources: () => void; onPrivacy: () => void; onHermitage: () => void; onSectChange: (s: string) => void }) {
  const balance = useBalance();
  const [av, setAv] = useState<Avatar>(DEFAULT_AVATAR);
  const [saved, setSaved] = useState<Avatar>(DEFAULT_AVATAR);
  const [inv, setInv] = useState<Inventory>({});
  const [sound, setSoundState] = useState(soundOn());
  const [gfx, setGfx] = useState(highGfx());
  const [big, setBig] = useState(bigText());
  const [rem, setRem] = useState(reminderPrefs());
  const changeRem = async (p: Partial<ReminderPrefs>) => {
    const ok = await setReminderPrefs(p);
    setRem(reminderPrefs());
    if (!ok) toast('Máy chưa cho phép thông báo — bật trong Cài đặt của máy');
  };
  const prof = getProfile();
  const [name, setName] = useState(prof?.name ?? '');
  const [sect, setSect] = useState(prof?.sect ?? 'bac-tong');

  useEffect(() => {
    void getAvatar().then((a) => {
      setAv(a);
      setSaved(a);
    });
    void getInventory().then(setInv).catch(() => {});
  }, []);

  const dirty = JSON.stringify(av) !== JSON.stringify(saved);
  const set = (p: Partial<Avatar>) => setAv((a) => ({ ...a, ...p }));
  const outfits = useMemo(() => owned(inv, 'outfit'), [inv]);
  const lockedOutfits = CATALOG.filter((i) => i.category === 'outfit' && !outfits.includes(i));
  const beads = owned(inv, 'beads');
  const bracelets = owned(inv, 'bracelet');
  const stamps = passport();
  const [allTemples, setAllTemples] = useState<Temple[]>([]);
  useEffect(() => {
    void getSects()
      .then((ss) => Promise.all(ss.map((x) => getTemplesBySect(x.id).catch(() => [] as Temple[]))))
      .then((ls) => setAllTemples(ls.flat()))
      .catch(() => {});
  }, []);
  const book = useMemo(() => sealBook(allTemples, stamps), [allTemples, stamps.length]);
  const merits = journal();
  const upcoming = upcomingHolyDays(new Date(), 45).slice(0, 6);
  const [showAll, setShowAll] = useState(false);
  const bag = CATALOG.filter((i) => i.consumable && (inv[i.id] ?? 0) > 0);

  const save = async () => {
    try {
      await saveAvatar(av);
      setSaved(av);
      toast('Đã lưu nhân vật');
    } catch (e) {
      toast(errText(e));
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Cá nhân" sub={prof?.name} top={top} right={<Balance value={balance} />} />
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <View style={{ paddingHorizontal: 16 }}>
          <AvatarPreview avatar={av} />
          <Btn label="🏯 Am thất của tôi" kind="ghost" onPress={onHermitage} />
        </View>

        <Section title="Nhân vật" action={dirty ? <Btn label="Lưu" small onPress={() => void save()} /> : undefined}>
          <Text style={s.lab}>Giới tính</Text>
          <ChipRow>
            <Chip label="Nữ" on={av.gender === 'female'} onPress={() => set({ gender: 'female', hair: av.hair === 'short' ? 'bun' : av.hair })} />
            <Chip label="Nam" on={av.gender === 'male'} onPress={() => set({ gender: 'male', hair: av.hair === 'bun' ? 'short' : av.hair })} />
          </ChipRow>
          <Text style={s.lab}>Kiểu tóc</Text>
          <ChipRow>
            {HAIRS[av.gender].map((h) => <Chip key={h.id} label={h.label} on={av.hair === h.id} onPress={() => set({ hair: h.id })} />)}
          </ChipRow>
          <Text style={s.lab}>Màu tóc · màu da</Text>
          <View style={s.swRow}>
            {HAIR_COLORS.map((c) => <Swatch key={c} color={c} on={av.hairColor === c} onPress={() => set({ hairColor: c })} label="Màu tóc" />)}
            <View style={{ width: 12 }} />
            {SKINS.map((c) => <Swatch key={c} color={c} on={av.skin === c} onPress={() => set({ skin: c })} label="Màu da" />)}
          </View>
          <Text style={s.lab}>Trang phục</Text>
          <ChipRow>
            {outfits.map((o) => <Chip key={o.id} label={o.name} on={av.outfit === o.id} onPress={() => set({ outfit: o.id })} />)}
            {lockedOutfits.map((o) => <Chip key={o.id} label={`🔒 ${o.name} · ${o.price}`} onPress={onShop} />)}
          </ChipRow>
          <Text style={s.lab}>Chuỗi hạt · vòng tay</Text>
          <ChipRow>
            <Chip label="Không đeo chuỗi" on={!av.beads} onPress={() => set({ beads: null })} />
            {beads.map((o) => <Chip key={o.id} label={o.name.replace('Chuỗi 108 hạt ', 'Chuỗi ')} on={av.beads === o.id} onPress={() => set({ beads: o.id })} />)}
            <Chip label="Không đeo vòng" on={!av.bracelet} onPress={() => set({ bracelet: null })} />
            {bracelets.map((o) => <Chip key={o.id} label={o.name.replace('Vòng tay 18 hạt ', 'Vòng ')} on={av.bracelet === o.id} onPress={() => set({ bracelet: o.id })} />)}
          </ChipRow>
          {!beads.length ? (
            <Pressable onPress={onShop} style={{ paddingHorizontal: 16, marginTop: 6 }} accessibilityRole="link">
              <Text style={[k.muted, { color: C.gold }]}>Mua chuỗi hạt, áo tràng ở Cửa hàng ›</Text>
            </Pressable>
          ) : null}
        </Section>

        <Section title="Túi đồ lễ vật">
          <View style={{ paddingHorizontal: 16, gap: 6 }}>
            {bag.length ? (
              bag.map((i) => (
                <View key={i.id} style={s.bagRow}>
                  <View style={[s.dot, { backgroundColor: hex(i.color) }]} />
                  <Text style={[k.body, { flex: 1 }]}>{i.name}</Text>
                  <Text style={s.qty}>{`× ${inv[i.id]}`}</Text>
                </View>
              ))
            ) : (
              <Text style={k.muted}>Chưa có lễ vật. Mua hoa, quả, đèn ở Cửa hàng rồi dâng khi vào chùa.</Text>
            )}
            <Text style={[k.muted, { marginTop: 4 }]}>{`${CATEGORY_LABEL.flower}, ${CATEGORY_LABEL.fruit.toLowerCase()}, ${CATEGORY_LABEL.lamp.toLowerCase()} dùng một lần khi dâng.`}</Text>
          </View>
        </Section>

        <Section title={`Sổ ấn chùa · ${stamps.length} dấu`}>
          {!stamps.length ? <Text style={[k.muted, { paddingHorizontal: 16, marginBottom: 8 }]}>Thăm một ngôi chùa để nhận dấu đầu tiên.</Text> : null}
          {book.length ? (
            book.map((g) => (
              <View key={g.region} style={{ marginBottom: 12 }}>
                <Text style={s.region} accessibilityRole="header">{`${g.complete ? '🏅 ' : ''}${g.name} · ${g.done}/${g.total} chùa`}</Text>
                <View style={s.stamps}>
                  {g.temples.map((t) =>
                    t.stamp ? (
                      <View key={t.id} style={s.stamp} accessibilityLabel={`${t.name}, đã thăm ${t.stamp.count} lần, lần đầu ${t.stamp.first}`}>
                        <Text style={s.stampT} numberOfLines={2}>{t.name}</Text>
                        <Text style={s.stampD}>{t.stamp.first.split('-').reverse().join('/')}</Text>
                        <Text style={s.stampD}>{`${t.stamp.count} lần`}</Text>
                      </View>
                    ) : (
                      <View key={t.id} style={[s.stamp, s.stampEmpty]} accessibilityLabel={`${t.name}, ${t.province}, chưa thăm`}>
                        <Text style={s.emptyT} numberOfLines={2}>{t.name}</Text>
                        <Text style={s.emptyD}>{t.province}</Text>
                      </View>
                    ),
                  )}
                </View>
              </View>
            ))
          ) : (
            <View style={s.stamps}>
              {stamps.map((p) => (
                <View key={p.templeId} style={s.stamp} accessibilityLabel={`${p.name}, đã thăm ${p.count} lần, lần đầu ${p.first}`}>
                  <Text style={s.stampT} numberOfLines={2}>{p.name}</Text>
                  <Text style={s.stampD}>{p.first.split('-').reverse().join('/')}</Text>
                  <Text style={s.stampD}>{`${p.count} lần`}</Text>
                </View>
              ))}
            </View>
          )}
          {/* Chia sẻ hộ chiếu: người chơi tự giới thiệu app cho bạn bè (lời rủ đi chùa cùng) */}
          {stamps.length ? (
            <View style={{ paddingHorizontal: 16, marginTop: 10 }}>
              <Btn
                label="Chia sẻ hộ chiếu chùa"
                kind="ghost"
                small
                onPress={() =>
                  void Share.share({
                    message: `🪷 Hộ chiếu chùa của tôi có ${stamps.length} dấu: ${stamps.slice(-5).map((p) => p.name).join(', ')}${stamps.length > 5 ? '…' : ''}.\nCùng đi chùa, thắp hương, tụng kinh với tôi trên app Đi Chùa nhé!`,
                  }).catch(() => {})
                }
              />
            </View>
          ) : null}
        </Section>

        <Section title="Ngày lành sắp tới">
          <Card style={{ marginHorizontal: 16, gap: 6 }}>
            {upcoming.length ? (
              upcoming.map((d) => (
                <View key={d.date.toDateString()} style={{ flexDirection: 'row', gap: 10 }} accessibilityLabel={`${d.name}, ngày ${d.date.getDate()} tháng ${d.date.getMonth() + 1}`}>
                  <Text style={[k.body, { width: 64, color: C.gold }]}>{`${d.date.getDate()}/${d.date.getMonth() + 1}`}</Text>
                  <Text style={[k.body, { flex: 1 }]}>{`${d.name} (${d.lunar.day}/${d.lunar.month} âm)`}</Text>
                </View>
              ))
            ) : (
              <Text style={k.muted}>Không có ngày lễ trong 45 ngày tới.</Text>
            )}
          </Card>
        </Section>

        <Section title={`Sổ công đức · ${merits.length} việc lành`}>
          <Card style={{ marginHorizontal: 16, gap: 6 }}>
            {merits.length ? (
              merits.slice(0, showAll ? 300 : 12).map((m) => (
                <View key={m.at} style={{ flexDirection: 'row', gap: 10 }}>
                  <Text style={[k.muted, { width: 64 }]}>{new Date(m.at).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}</Text>
                  <Text style={[k.body, { flex: 1 }]}>{m.text}</Text>
                </View>
              ))
            ) : (
              <Text style={k.muted}>Thắp hương, dâng hoa, tụng kinh, thiền… sẽ được ghi lại ở đây.</Text>
            )}
            {merits.length > 12 && !showAll ? <Btn label="Xem tất cả" small kind="ghost" onPress={() => setShowAll(true)} /> : null}
          </Card>
        </Section>

        <Section title="Cài đặt">
          <Card style={{ marginHorizontal: 16, gap: 12 }}>
            <Row label="Âm thanh (chuông, mõ, nhạc thiền)">
              <Switch value={sound} onValueChange={(v) => { setSound(v); setSoundState(v); }} trackColor={{ true: C.gold }} accessibilityLabel="Âm thanh" />
            </Row>
            <Row label="Đồ hoạ cao (bóng đổ, nhiều cây) — tốn pin hơn">
              <Switch value={gfx} onValueChange={(v) => { setHighGfx(v); setGfx(v); }} trackColor={{ true: C.gold }} accessibilityLabel="Đồ hoạ cao" />
            </Row>
            <Row label="Chữ lớn (áp dụng khi mở lại app)">
              <Switch value={big} onValueChange={(v) => { setBigText(v); setBig(v); toast('Đóng và mở lại app để đổi cỡ chữ'); }} trackColor={{ true: C.gold }} accessibilityLabel="Chữ lớn" />
            </Row>
            <Row label="Nhắc rằm, mùng một, ngày lễ (6:30 sáng)">
              <Switch value={rem.holy} onValueChange={(v) => void changeRem({ holy: v })} trackColor={{ true: C.gold }} accessibilityLabel="Nhắc rằm, mùng một" />
            </Row>
            <View style={{ gap: 6 }}>
              <Text style={k.body}>Nhắc giờ công phu mỗi ngày</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {[null, '05:00', '18:00', '21:00'].map((t) => (
                  <Chip key={t ?? 'off'} label={t ?? 'Tắt'} on={rem.practice === t} onPress={() => void changeRem({ practice: t })} />
                ))}
              </View>
            </View>
            <View style={{ gap: 6 }}>
              <Text style={k.body}>Tên hiển thị</Text>
              <TextInput value={name} onChangeText={setName} onEndEditing={() => { saveProfile({ name, sect }); void setDisplayName(name).catch(() => {}); }} maxLength={40} style={s.input} accessibilityLabel="Tên hiển thị" />
            </View>
            <View style={{ gap: 6 }}>
              <Text style={k.body}>Tông phái mặc định</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {DEMO_SECTS.map((x) => (
                  <Chip key={x.id} label={x.name} on={sect === x.style} onPress={() => { setSect(x.style); saveProfile({ name, sect: x.style }); onSectChange(x.style); }} />
                ))}
              </View>
            </View>
          </Card>
        </Section>

        <View style={{ paddingHorizontal: 16, marginTop: 16, gap: 10 }}>
          <Btn label="Nguồn âm thanh, kinh văn & giấy phép" kind="ghost" onPress={onSources} />
          <Btn label="Quyền riêng tư" kind="ghost" onPress={onPrivacy} />
          {isDemo ? (
            <Text style={k.muted}>Dữ liệu (điểm, đồ đã mua, hộ chiếu) đang lưu trên máy này.</Text>
          ) : (
            <>
              <Text style={k.muted}>{`Đã đăng nhập: ${getUser()?.email ?? getUser()?.name ?? ''} · điểm và đồ đã mua dùng chung với trang web.`}</Text>
              <Text style={k.muted}>{lastSynced() ? `Sổ công đức, hộ chiếu, am thất đã sao lưu lúc ${new Date(lastSynced()!).toLocaleString('vi-VN')}` : 'Sổ công đức, hộ chiếu, am thất tự sao lưu lên tài khoản.'}</Text>
              <Btn label="Sao lưu ngay" small kind="ghost" onPress={() => void uploadSave().then((ok) => toast(ok ? 'Đã sao lưu' : 'Chưa sao lưu được, thử lại sau'))} />
              <Btn label="Đăng xuất" kind="ghost" onPress={() => void signOut()} />
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function Swatch({ color, on, onPress, label }: { color: number; on: boolean; onPress: () => void; label: string }) {
  return (
    <Pressable onPress={onPress} style={[s.sw, { backgroundColor: hex(color) }, on && s.swOn]} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label} hitSlop={6} />
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Text style={[k.body, { flex: 1 }]}>{label}</Text>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  lab: { color: C.muted, fontSize: 13, paddingHorizontal: 16, marginTop: 10, marginBottom: 6 },
  swRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16 },
  sw: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: C.line },
  swOn: { borderColor: C.gold, borderWidth: 3 },
  bagRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 },
  dot: { width: 16, height: 16, borderRadius: 8 },
  qty: { color: C.gold, fontWeight: '700' },
  stamps: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16 },
  stamp: { width: 100, height: 100, borderRadius: 50, borderWidth: 2, borderColor: '#c4473a', alignItems: 'center', justifyContent: 'center', padding: 8, transform: [{ rotate: '-8deg' }] },
  stampT: { color: '#e46a5c', fontWeight: '800', fontSize: 11, textAlign: 'center' },
  stampD: { color: '#e46a5c', fontSize: 10 },
  stampEmpty: { borderStyle: 'dashed', borderColor: '#6b5a4a', transform: [] },
  emptyT: { color: '#b3a189', fontWeight: '700', fontSize: 11, textAlign: 'center' },
  emptyD: { color: '#a08c72', fontSize: 10.5 },
  region: { color: C.gold, fontWeight: '800', fontSize: 14, paddingHorizontal: 16, marginBottom: 6 },
  input: { minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: C.line, backgroundColor: C.panel2, color: C.ink, paddingHorizontal: 12, fontSize: 16 },
});
