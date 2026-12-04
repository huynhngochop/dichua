import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import mobileAds, { AdsConsent, BannerAd, BannerAdSize, TestIds } from 'react-native-google-mobile-ads';
import { ADMOB_BANNER_ANDROID, ADMOB_BANNER_IOS } from '../lib/env';
import { C } from '../theme';

/**
 * Banner AdMob (quy tắc chung của mọi app):
 * - Cố định, không cuộn theo nội dung.
 * - Màn có menu dưới: nằm ngay trên menu. Màn không có menu (trong chùa, tụng kinh, thiền): sát đáy màn hình.
 * Bản dev hoặc chưa cấu hình EXPO_PUBLIC_ADMOB_BANNER_* ⇒ dùng mã thử của Google (không tính doanh thu, không vi phạm chính sách).
 */
const REAL = Platform.OS === 'ios' ? ADMOB_BANNER_IOS : ADMOB_BANNER_ANDROID;
const UNIT = !__DEV__ && REAL ? REAL : TestIds.ADAPTIVE_BANNER;

/** Khởi tạo 1 lần cho cả app: hỏi đồng ý (người dùng vùng EEA/UK theo yêu cầu của Google) rồi mới bật SDK. */
let ready: Promise<boolean> | null = null;
function initAds(): Promise<boolean> {
  if (!ready) {
    ready = (async () => {
      try {
        const consent = await AdsConsent.gatherConsent();
        if (!consent.canRequestAds) return false;
      } catch {
        // không lấy được form đồng ý (mất mạng…) ⇒ vẫn thử khởi tạo; SDK tự xử lý theo vùng
      }
      try {
        await mobileAds().initialize();
        return true;
      } catch {
        return false;
      }
    })();
  }
  return ready;
}

export function AdBanner({ bottomInset }: { bottomInset: number }) {
  const [ok, setOk] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    void initAds().then((v) => alive && setOk(v));
    return () => {
      alive = false;
    };
  }, []);
  // Không có quảng cáo (chưa đồng ý / lỗi tải) ⇒ không giữ khoảng trống, chỉ giữ phần đệm an toàn
  if (!ok || failed) return <View style={{ height: bottomInset, backgroundColor: C.bg }} />;
  return (
    <View style={[s.wrap, { paddingBottom: bottomInset }]}>
      <BannerAd unitId={UNIT} size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER} onAdFailedToLoad={() => setFailed(true)} />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { backgroundColor: C.bg, alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
});
