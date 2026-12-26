// Cấu hình động bổ sung cho app.json: mã ứng dụng AdMob lấy từ biến môi trường lúc build.
// Chưa có mã thật ⇒ dùng mã ứng dụng MẪU của Google (chỉ hiện quảng cáo thử, không có doanh thu).
const GOOGLE_SAMPLE_ANDROID_APP = 'ca-app-pub-3940256099942544~3347511713';
const GOOGLE_SAMPLE_IOS_APP = 'ca-app-pub-3940256099942544~1458002511';

// Icon dựng bằng code (dự án không lưu file ảnh) — sinh vào assets/ nếu chưa có
const { ensureIcons, BG } = require('./scripts/gen-icon.cjs');
ensureIcons();

module.exports = ({ config }) => ({
  ...config,
  icon: './assets/icon.png',
  android: {
    ...config.android,
    // Play từ chối gói có versionCode không lớn hơn bản trước ⇒ CI đặt theo số lần build
    versionCode: Number(process.env.ANDROID_VERSION_CODE) || 1,
    adaptiveIcon: { foregroundImage: './assets/adaptive-fg.png', backgroundColor: BG },
  },
  plugins: [
    ...(config.plugins ?? []),
    [
      'react-native-google-mobile-ads',
      {
        androidAppId: process.env.ADMOB_ANDROID_APP_ID || GOOGLE_SAMPLE_ANDROID_APP,
        iosAppId: process.env.ADMOB_IOS_APP_ID || GOOGLE_SAMPLE_IOS_APP,
      },
    ],
  ],
});
