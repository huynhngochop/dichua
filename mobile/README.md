# Đi Chùa — app di động

App Android/iOS dựng bằng **Expo + expo-gl + three.js**. Cảnh chùa 3D (chánh điện, sân vườn, khách viếng, điều hướng không va chạm) **dùng chung code** với bản web ở `../src/three` và `../src/sim`, nên sửa một chỗ là cả web lẫn app cùng đổi.

## Chạy thử

```bash
cd mobile
npm install
npx expo install --fix      # khớp phiên bản với Expo SDK
npx expo run:android        # cần Android Studio / thiết bị thật (expo-gl + Skia không chạy trong Expo Go cũ)
```

## Cách app dùng lại code web

| Phần | Web | App |
|---|---|---|
| Dựng cảnh | `createTempleScene(engine, …)` | gọi y hệt |
| Engine (renderer, camera, vòng lặp) | `src/three/engine.ts` → `Engine` | `app/gl/ExpoEngine.ts` (context expo-gl, `endFrameEXP`) |
| Điều khiển camera | OrbitControls | `app/gl/rig.ts` (xoay/zoom từ cử chỉ chạm) |
| Texture vẽ bằng code | `<canvas>` | `app/gl/skiaSurface.ts` (Skia → DataTexture) |
| Model người .glb | biến môi trường Vite | `setGlbUrls()` (để trống ⇒ người dựng bằng code) |

Hai giao diện chung nằm ở `src/three/engine.ts` (`EngineHost`, `CameraRig`) và `src/three/surface.ts` (`setSurfaceFactory`).

## Quy tắc (giống bản web, áp dụng mọi thay đổi)

- Nhẹ và nhanh là bắt buộc: mặc định đồ hoạ mức `low` (không bóng đổ), CI chạy `scripts/mobile-size.mjs` sau `expo export`.
- Không thêm thư viện khi vài chục dòng tự viết là đủ; không file ảnh/âm thanh nặng.
- Banner quảng cáo cố định: màn có menu dưới ⇒ ngay trên menu; màn không menu (trong chùa) ⇒ sát đáy (`app/ui/AdBanner.tsx`).
- Nút bấm tối thiểu 44pt; chữ tiếng Việt đầy đủ dấu.

## Lộ trình

1. **Đã có:** chọn tông → chọn chùa → vào cảnh 3D dùng chung; chạm để đi, kéo để xoay, chụm để phóng to; thắp hương, thỉnh chuông, lạy, quỳ, ngồi thiền, phước sương; banner.
2. Đưa các phần của bản chạy thử (artifact) vào `src/three` để cả web lẫn app cùng có: chánh điện rộng theo quy mô với bàn thờ phụ Quan Âm / Địa Tạng, camera chánh điện cố định theo góc đặt sẵn, ao sen có thành + cá koi + hòn non bộ, lá rụng và công quả quét sân, nhân vật đổi kiểu tóc.
3. Đăng nhập + ví Liên Hoa + cửa hàng qua Supabase (dùng lại `src/lib`), lưu nhân vật.
4. Tụng kinh 2 chế độ (tự tụng chuông mõ / tụng theo bản ghi có ghi nguồn), nhạc thiền theo tông.
5. Nhiệm vụ hằng ngày, chuỗi ngày, hộ chiếu dấu chùa, lịch âm.
6. AdMob thật (`react-native-google-mobile-ads`) khi có ad unit; build APK qua EAS.
