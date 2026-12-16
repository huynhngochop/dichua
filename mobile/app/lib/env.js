// Expo thay process.env.EXPO_PUBLIC_* bằng giá trị thật lúc build (file .env trong mobile/ hoặc biến môi trường EAS).
// Để trống ⇒ app chạy cục bộ (ví, túi đồ lưu trên máy).
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
// Mã đơn vị quảng cáo banner thật (AdMob). Để trống ⇒ mã thử của Google.
export const ADMOB_BANNER_ANDROID = process.env.EXPO_PUBLIC_ADMOB_BANNER_ANDROID;
export const ADMOB_BANNER_IOS = process.env.EXPO_PUBLIC_ADMOB_BANNER_IOS;
// Quảng cáo có thưởng (AdMob). Để trống ⇒ mã thử của Google.
export const ADMOB_REWARDED_ANDROID = process.env.EXPO_PUBLIC_ADMOB_REWARDED_ANDROID;
export const ADMOB_REWARDED_IOS = process.env.EXPO_PUBLIC_ADMOB_REWARDED_IOS;
// Phiên bản app gửi kèm số liệu sử dụng (giữ khớp "version" trong app.json).
export const APP_VERSION = '0.2.0';
// Mã sản phẩm mua trong app (Play Console / App Store Connect). Để trống ⇒ ẩn mục mua.
export const IAP_REMOVE_ADS = process.env.EXPO_PUBLIC_IAP_REMOVE_ADS;
export const IAP_MEMBER = process.env.EXPO_PUBLIC_IAP_MEMBER;
