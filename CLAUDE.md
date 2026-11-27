# Đi Chùa — quy tắc dự án

Site đi chùa online 3D: Vite + TypeScript + three.js (không framework UI) + Supabase.

## Lệnh

- `npm run dev` — chạy local (không có `.env` ⇒ chế độ demo)
- `npm test` — test module thuần (node:test, không cần trình duyệt)
- `npm run build` — typecheck + build
- `npm run size` — kiểm ngân sách dung lượng (chạy sau build; CI fail nếu vượt)
- `node scripts/gen-demo.mjs` — sinh lại `src/data/demo.ts` sau khi sửa `supabase/seed.sql`

## Hiệu năng là bắt buộc (áp dụng cho mọi thay đổi)

- Không thêm dependency khi vài chục dòng code tự viết là đủ. Thêm dep phải qua `npm run size`.
- Không file ảnh / model / âm thanh: texture vẽ bằng canvas (`Kit`), âm thanh tổng hợp WebAudio (`lib/audio.ts`), kiến trúc dựng thủ tục.
- Chỉ import đúng thứ cần: `three/addons/...` theo từng file, không import cả thư mục.
- Mesh tĩnh phải đi qua `optimizeStatic()` (gộp theo vật liệu). Mesh động gắn `userData.dynamic = true`.
- Vật liệu lấy từ `Kit` (cache dùng chung), không `new MeshStandardMaterial` rải rác.
- Vật thể lặp lại (cây, đệm, cờ, đá) dùng `InstancedMesh`.
- Có 2 mức chất lượng (`detectQuality`): bản `low` không bóng đổ, DPR ≤ 1.25, ít cây, ≤ 1 point light.
- Mọi trang 3D phải trả về cleanup gọi `scene.dispose()` + `engine.dispose()` (giải phóng GPU).
- Trang được lazy-load theo route; trang đăng nhập / chọn tông không tải three.js.
- Bản release bỏ `console`/`debugger` (cấu hình trong `vite.config.ts`).

## Mở rộng

- Thêm tông: thêm 1 mục trong `src/three/styles.ts` (`STYLES`) + 1 dòng `sects` trong seed với `style` = key.
- Thêm kiểu chánh điện mới: thêm hàm trong `src/three/halls.ts` và nhánh trong `buildHall`.
- Tuỳ biến 1 chùa không cần code: cột `temples.style_overrides` (`{ "bays": 9, "tiers": 3, "palette": { "roof": 1193046 } }`).

## Bảo mật

- Mọi bảng bật RLS (có test kiểm tra). Ghi lượt viếng chỉ qua RPC `record_visit` (chống spam 30 phút).
- Nội dung người dùng (lời nguyện) luôn render bằng `textContent` qua `h()` — không `innerHTML`.
