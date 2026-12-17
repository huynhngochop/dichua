# Đi Chùa — app di động

App Android/iOS dựng bằng **Expo + expo-gl + three.js**. Cảnh chùa 3D (chánh điện, sân vườn, ao cá koi, khách viếng, điều hướng không va chạm, quét lá công quả) **dùng chung code** với bản web ở `../src/three` và `../src/sim`. Ví Liên Hoa, cửa hàng, nhiệm vụ, âm lịch cũng dùng chung `../src/lib` và `../src/data`. Sửa một chỗ là cả web lẫn app cùng đổi.

## Chạy thử

```bash
cd mobile
npm install
npx expo install --fix      # khớp phiên bản với Expo SDK
npx expo run:android        # cần Android Studio / máy thật (expo-gl + Skia không chạy trong Expo Go)
```

### Dùng chung tài khoản với web (tuỳ chọn)

Sao `mobile/.env.example` thành `mobile/.env` và điền `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` (cùng dự án Supabase với web).

- Có cấu hình: đăng nhập bằng **mã 6 số qua email**. Mẫu email "Magic Link" trong Supabase phải có `{{ .Token }}`. Điểm, đồ đã mua, nhân vật, nhiệm vụ và lời nguyện dùng chung với web, server kiểm tra mọi thay đổi số dư.
- Để trống: app chạy cục bộ, dữ liệu lưu trên máy (`dichua-store.json`).

## Các màn

| Màn | Nội dung |
|---|---|
| Giới thiệu | (Đăng nhập email) → tên → nam/nữ → tông phái → quà chào mừng |
| **Chùa** (menu) | Âm lịch hôm nay, lối tắt tụng kinh / thiền, chọn tông → chọn chùa, dấu "Đã viếng" |
| **Nhiệm vụ** (menu) | Chuỗi ngày, 7 nhiệm vụ hằng ngày nhận Liên Hoa, lịch tháng âm/dương, ngày vía sắp tới |
| **Cửa hàng** (menu) | Hoa, mâm quả, đèn (dâng ở chùa), trang phục, chuỗi hạt, vòng tay |
| **Cá nhân** (menu) | Nhân vật xem trước 3D (giới tính, tóc, màu tóc/da, áo, chuỗi, vòng), túi đồ, hộ chiếu dấu chùa, cài đặt, nguồn & giấy phép, đăng xuất |
| Trong chùa | 3D: số người đang viếng (thấy nhau đi lại, lễ vật), nhạc thiền theo tông bật/tắt; chạm để đi, kéo xoay / chụm zoom ở sân, chánh điện góc nhìn cố định (bao quát, bàn thờ chính, Quan Âm, Địa Tạng). Thắp hương, lễ vật, lạy, thỉnh chuông, tụng kinh, thiền, phước sương, lời nguyện, công quả quét sân |
| Tụng kinh | Tự tụng: app gõ mõ/trống theo nhịp, tô chữ đang tụng, chuông cuối câu, hoặc tự gõ mõ. Tụng theo: bản ghi trực tuyến có ghi tác giả, giấy phép, nguồn |
| Thiền | Hít thở 4-4-6, hẹn 5–20 phút, nhạc nền theo tông, màn hình luôn sáng |

## Cách app dùng lại code web

| Phần | Web | App |
|---|---|---|
| Dựng cảnh | `createTempleScene(engine, …)` | gọi y hệt |
| Engine | `src/three/engine.ts` → `Engine` | `app/gl/ExpoEngine.ts` (expo-gl, `endFrameEXP`) |
| Camera | OrbitControls | `app/gl/rig.ts` (xoay/zoom từ cử chỉ) |
| Texture vẽ bằng code | `<canvas>` | `app/gl/skiaSurface.ts` (Skia → DataTexture) |
| Âm thanh | WebAudio (`src/lib/audio.ts`) | `app/audio/synth.ts` tổng hợp WAV lưu cache → expo-audio |
| localStorage | trình duyệt | `app/lib/storage.ts` (1 file JSON, expo-file-system) |
| Supabase | `main.ts` tạo client | `app/lib/backend.ts` tạo client → `setSupabase()` |

## Quy tắc (giống bản web)

- Nhẹ và nhanh là bắt buộc. Mặc định đồ hoạ thấp (không bóng đổ). CI chạy `scripts/mobile-size.mjs` sau `expo export`; tăng ngân sách phải ghi lý do trong script.
- Không đóng gói file ảnh/âm thanh. Bản ghi tụng theo phát trực tuyến, chỉ nhận CC0 / CC BY / phạm vi công cộng (`src/data/recordings.ts`), không nhận NC/ND.
- Thưởng nhiệm vụ do RPC `claim_quest` quyết định; bảng thưởng ở `src/data/quests.ts` phải khớp migration (có test).
- Banner quảng cáo cố định: màn có menu dưới thì ngay trên menu, màn không menu (trong chùa, tụng kinh, thiền, nguồn) thì sát đáy (`app/ui/AdBanner.tsx`).
- Nút bấm tối thiểu 44pt, có `accessibilityLabel`. Chữ tiếng Việt đủ dấu.

## Quảng cáo (AdMob)

- Banner thích ứng `react-native-google-mobile-ads` (bản 16: bản 17 cần React Native 0.86). Trước khi bật SDK, app hỏi đồng ý theo yêu cầu của Google cho người dùng EEA/UK.
- Chưa có mã thật thì dùng mã thử của Google: hiện quảng cáo mẫu, không có doanh thu, không vi phạm chính sách.
- Mã thật: `ADMOB_ANDROID_APP_ID` / `ADMOB_IOS_APP_ID` (mã ứng dụng, dùng lúc build, xem `app.config.js`) và `EXPO_PUBLIC_ADMOB_BANNER_ANDROID` / `_IOS` (mã đơn vị banner). Bản dev luôn dùng mã thử.
- Không tải được quảng cáo thì banner thu lại, không để khoảng trống.

## Build APK

Workflow **Android APK** (`.github/workflows/android-apk.yml`) tự chạy khi code app hoặc code dùng chung thay đổi; cũng bấm tay được bằng Run workflow. APK nằm ở mục Artifacts của lần chạy (giữ 14 ngày).

- Chỉ build cho arm64 (gần như mọi điện thoại Android hiện nay). R8 thu gọn mã và bỏ tài nguyên thừa. Dung lượng APK ghi ở Summary; lần đo 12/2026 là 36,9 MB. Phần nặng nhất là thư viện native: Skia (vẽ texture), Hermes/React Native, Google Mobile Ads.
- `scripts/android-kotlin-compat.gradle`: Google Mobile Ads 25.x biên dịch bằng Kotlin 2.3, còn Expo 55 dùng 2.1. Script cho trình biên dịch bỏ qua kiểm tra phiên bản metadata. Bỏ script khi Expo nâng Kotlin.
- Secrets tuỳ chọn: Supabase, AdMob và khoá ký `ANDROID_KEYSTORE_BASE64` / `_PASSWORD` / `ANDROID_KEY_ALIAS` / `ANDROID_KEY_PASSWORD`. Chưa có khoá ký thì APK ký bằng khoá debug: cài thử được, chưa đưa lên Google Play được.
- Lên Google Play cần file AAB (`./gradlew bundleRelease`) ký bằng khoá thật.

## Còn lại

1. Khoá ký thật và mã AdMob thật (do chủ app tạo) để phát hành trên Google Play.
2. Bản iOS: cần máy Mac hoặc EAS Build và tài khoản Apple Developer.
