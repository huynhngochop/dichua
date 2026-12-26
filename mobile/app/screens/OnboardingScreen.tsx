import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { DEMO_SECTS } from '../../../src/data/demo';
import { sendEmailCode, setDisplayName, signInDemo, verifyEmailCode } from '../../../src/lib/auth';
import { isDemo } from '../../../src/lib/supabase';
import { claimDaily, getAvatar, saveAvatar } from '../../../src/lib/shop';
import { DEFAULT_AVATAR, defaultOutfit, sanitizeAvatar, type Gender } from '../../../src/sim/avatar';
import { saveProfile, toast, errText } from '../state';
import { C, TOUCH } from '../theme';
import { Btn, k } from '../ui/kit';

/** Lần đầu mở app: tên, nam/nữ, tông phái ⇒ tặng quà Liên Hoa chào mừng. Không có menu dưới, không banner (chưa vào app). */
export function OnboardingScreen({ onDone, insets, loginOnly }: { onDone: () => void; insets: { top: number; bottom: number }; loginOnly?: boolean }) {
  // Có máy chủ ⇒ đăng nhập bằng mã email trước (để ví, túi đồ đồng bộ với bản web)
  const [step, setStep] = useState(isDemo ? 0 : -1);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [name, setName] = useState('');
  const [gender, setGender] = useState<Gender>('female');
  const [sect, setSect] = useState(DEMO_SECTS[0]?.style ?? 'bac-tong');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    try {
      await sendEmailCode(email);
      setSent(true);
      toast('Đã gửi mã 6 số tới email của bạn');
    } catch (e) {
      toast(errText(e));
    } finally {
      setBusy(false);
    }
  };
  const verify = async () => {
    setBusy(true);
    try {
      const u = await verifyEmailCode(email, code);
      if (loginOnly) {
        onDone();
        return;
      }
      setName(u.name);
      setStep(0);
    } catch (e) {
      toast(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    setBusy(true);
    try {
      saveProfile({ name, sect });
      if (isDemo) signInDemo(name);
      else await setDisplayName(name);
      const w = await claimDaily(); // trước saveAvatar: lần đầu tạo ví mới có quà chào mừng
      // tài khoản cũ (đã có nhân vật từ web / máy khác) thì giữ nguyên
      const cur = await getAvatar();
      if (isDemo || JSON.stringify(cur) === JSON.stringify(sanitizeAvatar(DEFAULT_AVATAR))) {
        await saveAvatar({ ...DEFAULT_AVATAR, gender, hair: gender === 'female' ? 'bun' : 'short', outfit: defaultOutfit(gender) });
      }
      toast(`Chào mừng bạn! Nhận ${w.gift} điểm Liên Hoa — điểm tích trong app, không phải tiền`);
      onDone();
    } catch (e) {
      toast(errText(e));
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[s.wrap, { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
        <Text style={s.lotus} accessibilityElementsHidden>❀</Text>
        <Text style={s.h}>Đi Chùa</Text>
        <Text style={s.p}>Thăm chùa 3D, thắp hương, tụng kinh, ngồi thiền và làm công quả mỗi ngày.</Text>
        {step === -1 && (
          <View style={s.box}>
            <Text style={s.q}>{sent ? 'Nhập mã trong email' : 'Đăng nhập bằng email'}</Text>
            {!sent ? (
              <>
                <TextInput value={email} onChangeText={setEmail} placeholder="ban@email.com" placeholderTextColor="#a08c72" style={s.input} keyboardType="email-address" autoCapitalize="none" autoComplete="email" accessibilityLabel="Email" />
                <Text style={k.muted}>Không cần mật khẩu. Điểm Liên Hoa, đồ đã mua và nhân vật dùng chung với trang web Đi Chùa.</Text>
                <Btn label={busy ? 'Đang gửi…' : 'Gửi mã'} onPress={() => void send()} disabled={busy || !/^\S+@\S+\.\S+$/.test(email.trim())} style={{ marginTop: 12 }} />
              </>
            ) : (
              <>
                <TextInput value={code} onChangeText={setCode} placeholder="6 số" placeholderTextColor="#a08c72" style={[s.input, { letterSpacing: 6, textAlign: 'center' }]} keyboardType="number-pad" maxLength={8} autoComplete="one-time-code" accessibilityLabel="Mã đăng nhập" />
                <View style={s.row}>
                  <Btn label="Đổi email" kind="ghost" onPress={() => { setSent(false); setCode(''); }} style={{ flex: 1 }} />
                  <Btn label={busy ? 'Đang kiểm tra…' : 'Xác nhận'} onPress={() => void verify()} disabled={busy || code.trim().length < 6} style={{ flex: 1 }} />
                </View>
              </>
            )}
          </View>
        )}

        <View style={[s.dots, step < 0 && { display: 'none' }]} accessibilityLabel={`Bước ${step + 1} trên 3`}>
          {[0, 1, 2].map((i) => <View key={i} style={[s.dot, i === step && { backgroundColor: C.gold, width: 22 }]} />)}
        </View>

        {step === 0 && (
          <View style={s.box}>
            <Text style={s.q}>Bạn muốn được gọi là gì?</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Ví dụ: Diệu Hạnh"
              placeholderTextColor="#a08c72"
              style={s.input}
              maxLength={40}
              autoFocus
              returnKeyType="next"
              onSubmitEditing={() => setStep(1)}
              accessibilityLabel="Tên hiển thị"
            />
            <Text style={k.muted}>Tên hiện trên lời nguyện bạn viết ở chùa. Có thể đổi sau.</Text>
            <Btn label="Tiếp tục" onPress={() => setStep(1)} style={{ marginTop: 16 }} />
          </View>
        )}

        {step === 1 && (
          <View style={s.box}>
            <Text style={s.q}>Nhân vật của bạn</Text>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              {(['female', 'male'] as const).map((g) => (
                <Pressable key={g} onPress={() => setGender(g)} style={[s.opt, gender === g && s.optOn]} accessibilityRole="radio" accessibilityState={{ checked: gender === g }}>
                  <Text style={s.optG}>{g === 'female' ? '♀' : '♂'}</Text>
                  <Text style={s.optT}>{g === 'female' ? 'Nữ' : 'Nam'}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={[k.muted, { marginTop: 8 }]}>Kiểu tóc, áo tràng, chuỗi hạt chọn sau trong mục Cá nhân.</Text>
            <View style={s.row}>
              <Btn label="Quay lại" kind="ghost" onPress={() => setStep(0)} style={{ flex: 1 }} />
              <Btn label="Tiếp tục" onPress={() => setStep(2)} style={{ flex: 1 }} />
            </View>
          </View>
        )}

        {step === 2 && (
          <View style={s.box}>
            <Text style={s.q}>Bạn thường theo tông phái nào?</Text>
            {DEMO_SECTS.map((x) => (
              <Pressable key={x.id} onPress={() => setSect(x.style)} style={[s.sect, sect === x.style && s.optOn]} accessibilityRole="radio" accessibilityState={{ checked: sect === x.style }}>
                <Text style={s.optT}>{x.name}</Text>
                <Text style={k.muted}>{x.short_desc}</Text>
              </Pressable>
            ))}
            <Text style={[k.muted, { marginTop: 4 }]}>Tông quyết định kiến trúc chùa gợi ý, bài tụng và nhạc thiền. Vẫn viếng được chùa mọi tông.</Text>
            <View style={s.row}>
              <Btn label="Quay lại" kind="ghost" onPress={() => setStep(1)} style={{ flex: 1 }} />
              <Btn label={busy ? 'Đang chuẩn bị…' : 'Vào chùa'} onPress={() => void finish()} disabled={busy} style={{ flex: 1 }} />
            </View>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: 20, alignItems: 'stretch' },
  lotus: { color: '#f2a6b8', fontSize: 48, textAlign: 'center' },
  h: { color: C.gold, fontSize: 34, fontWeight: '700', textAlign: 'center', fontFamily: 'serif' },
  p: { color: C.muted, fontSize: 15, textAlign: 'center', marginTop: 6, lineHeight: 21 },
  dots: { flexDirection: 'row', gap: 6, justifyContent: 'center', marginVertical: 20 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.line },
  box: { gap: 10 },
  q: { color: C.ink, fontSize: 19, fontWeight: '700' },
  input: { minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.panel, color: C.ink, paddingHorizontal: 14, fontSize: 17 },
  opt: { flex: 1, minHeight: 96, borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: C.panel, alignItems: 'center', justifyContent: 'center', gap: 4 },
  optOn: { borderColor: C.gold, backgroundColor: C.panel2 },
  optG: { color: C.gold, fontSize: 30 },
  optT: { color: C.ink, fontSize: 16, fontWeight: '700' },
  sect: { minHeight: TOUCH + 16, borderRadius: 14, borderWidth: 1, borderColor: C.line, backgroundColor: C.panel, padding: 12, gap: 2 },
  row: { flexDirection: 'row', gap: 10, marginTop: 16 },
});
