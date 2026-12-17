import { Linking, ScrollView, Text, View } from 'react-native';
import { C } from '../theme';
import { AdBanner } from '../ui/AdBanner';
import { Card, Header, Section, k } from '../ui/kit';
import { deviceId, setTelemetry, telemetryOn } from '../lib/telemetry';
import { Btn } from '../ui/kit';
import { useState } from 'react';

/** Trang chính sách công khai (khai trong Play Console) — đăng bởi .github/workflows/pages.yml. */
export const POLICY_URL = 'https://huynhngochop.github.io/dichua/privacy.html';
import { isDemo } from '../../../src/lib/supabase';

/**
 * Chính sách quyền riêng tư (bản tóm tắt trong app; bản đầy đủ đăng cùng trang store).
 * Ghi đúng những gì app thu thập — sửa ở đây khi thêm SDK / sự kiện mới.
 */
export function PrivacyScreen({ onClose, insets }: { onClose: () => void; insets: { top: number; bottom: number } }) {
  const [on, setOn] = useState(telemetryOn());
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Quyền riêng tư" onBack={onClose} top={insets.top} />
      <ScrollView contentContainerStyle={{ paddingBottom: 24, gap: 4 }}>
        {isDemo ? (
          <Section title="Bản chạy trên máy">
            <Card style={{ marginHorizontal: 16, gap: 6 }}>
              <Text style={k.body}>Bản này chưa kết nối máy chủ: điểm, đồ đã mua, lời nguyện, sổ công đức chỉ lưu trên máy này và không gửi đi đâu.</Text>
              <Text style={k.muted}>Android có thể tự sao lưu dữ liệu app vào tài khoản Google của bạn (Sao lưu của Google) để khôi phục khi đổi máy. Riêng quảng cáo Google AdMob vẫn dùng mạng theo chính sách của Google.</Text>
            </Card>
          </Section>
        ) : null}
        <Section title="App thu thập gì">
          <Card style={{ marginHorizontal: 16, gap: 6 }}>
            <Text style={k.muted}>• Tài khoản (nếu đăng nhập): email, tên hiển thị, nhân vật, ví Liên Hoa, túi đồ, nhiệm vụ đã nhận.</Text>
            <Text style={k.muted}>• Lời nguyện: lưu riêng tư, chỉ bạn xem lại được.</Text>
            <Text style={k.muted}>• Sao lưu: sổ công đức, hộ chiếu chùa, am thất — để không mất khi đổi máy.</Text>
            <Text style={k.muted}>• Số liệu sử dụng ẩn danh: mở app, vào chùa, việc lễ đã làm, thời gian tải, lỗi app. Gắn với một mã máy ngẫu nhiên, không có tên, số điện thoại hay vị trí.</Text>
            <Text style={k.muted}>• Quảng cáo: Google AdMob có thể dùng mã quảng cáo của máy theo chính sách của Google; người dùng EU/UK được hỏi đồng ý trước.</Text>
          </Card>
        </Section>
        <Section title="Dùng để làm gì">
          <Card style={{ marginHorizontal: 16, gap: 6 }}>
            <Text style={k.muted}>• Giữ tiến độ, ví và đồ của bạn; tính nhiệm vụ.</Text>
            <Text style={k.muted}>• Biết app chậm, lỗi ở đâu và tính năng nào hữu ích để làm tốt hơn.</Text>
            <Text style={k.muted}>• Không bán dữ liệu, không dùng lời nguyện vào việc gì khác.</Text>
          </Card>
        </Section>
        <Section title="Bạn có thể">
          <Card style={{ marginHorizontal: 16, gap: 10 }}>
            {isDemo ? (
              <Text style={k.muted}>Xoá toàn bộ dữ liệu: vào Cài đặt điện thoại › Ứng dụng › Đi Chùa › Bộ nhớ › Xoá dữ liệu.</Text>
            ) : (
              <>
                <Text style={k.body}>{on ? 'Đang gửi số liệu sử dụng ẩn danh.' : 'Đã tắt gửi số liệu sử dụng.'}</Text>
                <Btn
                  label={on ? 'Tắt gửi số liệu sử dụng' : 'Bật lại gửi số liệu sử dụng'}
                  kind="ghost"
                  small
                  onPress={() => {
                    setTelemetry(!on);
                    setOn(!on);
                  }}
                />
                <Text style={k.muted}>{`Xoá tài khoản và mọi dữ liệu: gửi email tới nhà phát triển kèm mã máy ${deviceId().slice(0, 12)}… hoặc email đăng nhập; dữ liệu được xoá trong 30 ngày.`}</Text>
              </>
            )}
          </Card>
        </Section>
        <View style={{ paddingHorizontal: 16, marginTop: 8 }}>
          <Btn label="Đọc chính sách đầy đủ" kind="ghost" onPress={() => void Linking.openURL(POLICY_URL).catch(() => {})} />
        </View>
      </ScrollView>
      <AdBanner bottomInset={insets.bottom} />
    </View>
  );
}
