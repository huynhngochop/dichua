# Đi Chùa Online 3D

Vãn cảnh chánh điện và sân vườn các ngôi chùa của nhiều tông phái Phật giáo Việt Nam, ngay trên trình duyệt: thắp hương, thỉnh chuông, dâng hoa, gửi lời nguyện, và xem cùng lúc có bao nhiêu người đang viếng.

- **Trang chủ:** hiện chánh điện của ngôi chùa có nhiều lượt viếng nhất.
- **Sau khi đăng nhập:** chọn tông, xem bản đồ 3D các chùa của tông đó (đại / trung / tiểu tự to nhỏ khác nhau), rồi bấm vào một chùa để vào viếng.
- **5 lối kiến trúc**, dựng hoàn toàn bằng code (không có file model):
  | Tông | Chánh điện | Sân vườn |
  |---|---|---|
  | Bắc tông | mái cong đầu đao 2 tầng, lưỡng long chầu nguyệt, cột son thếp vàng | tam quan, hồ sen + Quan Âm, tháp lục giác, lầu chuông, đèn lồng đỏ |
  | Nam tông | nền cao, mái Khmer dốc nhiều lớp, sừng Naga, chóp vàng | cổng Khmer, rắn thần Naga dọc lối đi, tháp chedi, thốt nốt |
  | Khất sĩ | chánh điện bát giác 3 tầng mái, bình bát trên đỉnh | hồ sen, cây bồ đề, lầu chuông, đèn đá |
  | Thiền Trúc Lâm | gỗ trầm, mái ngói nâu, tượng đồng | cổng gỗ, rừng trúc & thông, vườn đá, tháp vuông, sương mù |
  | Kim Cang thừa | tu viện Himalaya tường trắng thót, viền đỏ, điện mái vàng, Pháp luân | bảo tháp trắng, cờ phướn ngũ sắc bay, hàng kinh luân xoay |

### Trải nghiệm trong chùa

- **Nhân vật 3D nam/nữ** (chọn màu da, kiểu tóc, chiều cao, trang phục, chuỗi hạt, vòng tay). Bấm mặt đất hoặc dùng phím W A S D / mũi tên để đi; camera đi theo.
- **Khách viếng tự động**: nam, nữ, tăng ni theo đúng y phục từng tông. Họ đi ngắm cảnh, vào chánh điện dâng hương, quỳ lạy, ngồi thiền trên bồ đoàn, bỏ phước sương rồi ra về.
- **Không va chạm, không đè đồ vật**: lưới điều hướng biết từng cột, tường, cửa, bàn thờ, bồ đoàn, hồ, tháp, cây. Người chỉ lên nền chùa bằng bậc thềm, tránh nhau, không chen chỗ người khác đang lễ hay ngồi.
- **Người chơi khác** hiện ra và đi lại theo thời gian thực (Supabase Realtime).
- **Nhạc thiền theo tông**, tự sinh và không lặp: đàn tranh (Bắc tông), sáo trúc và gió núi (Trúc Lâm), roneat Khmer (Nam tông), đàn bầu (Khất sĩ), chuông xoay và kèn dungchen (Kim Cang thừa).
- **Tụng kinh theo nghi thức**: Niệm Phật, Bát Nhã Tâm Kinh (Hán Việt), Quy y, Hồi hướng, Namo tassa / Tam quy / Ngũ giới (Pali), Lục tự Đại minh. Có mõ / trống / chuông theo nhịp, chữ chạy theo câu đang tụng và giọng đọc tiếng Việt của máy. Nhân vật tự tới quỳ hoặc ngồi trong lúc tụng.
- **Cửa hàng (điểm Liên Hoa — tiền ảo, nhận miễn phí mỗi ngày)**: chuỗi 108 hạt và vòng tay 7 chất liệu (bồ đề, đàn hương, trầm hương, thạch anh tím, ngọc bích, mã não, hổ phách), hoa, mâm quả, đèn, trang phục (áo lam, áo tràng lam/nâu/vàng, đồ trắng Nam tông, áo chuba Himalaya).
- **Thùng phước sương**: nhân vật bước tới, đồng tiền rơi vào thùng, tổng phước sương của chùa cập nhật cho mọi người.

## Chạy thử

```bash
npm install
npm run dev
```

Khi chưa có file `.env`, site chạy **chế độ demo**: dữ liệu mẫu, đăng nhập giả lập, mọi thứ lưu trong localStorage.

## Kết nối Supabase

1. Tạo project tại supabase.com.
2. Chạy SQL theo thứ tự (dán vào SQL Editor, hoặc `supabase db push` nếu dùng CLI):
   1. `supabase/migrations/20261127000000_init.sql`
   2. `supabase/migrations/20261127100000_shop_wallet.sql`
   3. `supabase/seed.sql`
   4. `supabase/seed_shop.sql`
3. Authentication → Providers: bật **Email** (magic link). Muốn đăng nhập bằng Google thì bật thêm **Google**.
4. Authentication → URL Configuration: thêm URL site của bạn (ví dụ `http://localhost:5173` và domain thật) vào **Redirect URLs**.
5. `cp .env.example .env` rồi điền `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY`.

### Dữ liệu

| Bảng | Nội dung |
|---|---|
| `sects` | tông phái + `style` (khoá kiểu kiến trúc) |
| `temples` | chùa: `size` 1–3, vị trí `map_x/map_y` (−1..1), `visit_count`, `style_overrides` |
| `visits` | lượt viếng (chỉ ghi qua RPC `record_visit`, mỗi người 1 lượt / chùa / 30 phút) |
| `offerings` | thắp hương, dâng hoa, quả, đèn, thỉnh chuông (realtime, chống spam 10 giây) |
| `prayers` | lời nguyện ≤ 280 ký tự, công khai hoặc riêng tư (realtime) |
| `profiles` | tên hiển thị, tạo tự động khi đăng ký |
| `shop_items` | vật phẩm (sinh từ `src/data/catalog.ts`) |
| `wallets`, `wallet_tx` | ví Liên Hoa + sổ giao dịch (chỉ ghi qua RPC) |
| `inventory`, `avatars` | túi đồ, nhân vật đã lưu |
| `donations` | phước sương theo chùa (realtime), tổng ở `temples.donation_total` |

Thêm chùa: thêm dòng vào `temples` (Dashboard hoặc seed). Bố cục 3D sinh theo `slug` nên cố định với mỗi chùa. Có thể tuỳ biến từng chùa bằng `style_overrides`, ví dụ `{"bays": 9, "tiers": 3, "palette": {"roof": 1193046}}`.

## Kiến trúc mã

```
src/
  main.ts, router.ts         khởi động, router hash, mỗi trang lazy-load
  pages/                     home, login, sects, sectMap, temple
  lib/                       supabase, auth, api (có fallback demo), audio (WebAudio), rng
  three/
    engine.ts                renderer, camera bay, tự chọn chất lượng, bầu trời, ánh sáng
    kit.ts                   cache vật liệu + texture vẽ bằng canvas
    geo.ts, roofs.ts         mái cong đầu đao, mái đa giác, đầu đao, rồng, chóp
    halls.ts                 4 kiểu chánh điện + nội thất
    statue.ts, props.ts      tượng, lư hương, khói, chuông, cây (instanced), tháp, cờ…
    garden.ts                cổng, sân, hồ, tháp, cây, núi xa
    optimize.ts              gộp mesh tĩnh theo vật liệu (ít draw call)
    people.ts, glbPeople.ts  người 3D (instanced, dựng bằng code) + chỗ cắm model .glb
    templeScene.ts, mapScene.ts
  sim/                       thuần TS, có test: navgrid (A*), agents (đi, tránh nhau),
                             crowd (lịch trình khách viếng), pose (góc khớp), avatar
  data/                      catalog (vật phẩm), rituals (nghi thức tụng), demo
  lib/music.ts, chant.ts     nhạc thiền tự sinh, trình tụng kinh
supabase/                    migration + seed + tests/rpc_test.sql (chạy trong CI)
tests/                       test module thuần (node:test)
scripts/                     gen-demo.mjs, size-budget.mjs
```

## Hiệu năng

- Không có ảnh, model hay file âm thanh: mọi thứ sinh bằng code. three.js và supabase nằm ở chunk riêng để cache.
- Mesh tĩnh được gộp theo vật liệu; cây, đệm, cờ, đá dùng `InstancedMesh`.
- Máy yếu / điện thoại tự dùng bản nhẹ: không bóng đổ, DPR thấp, ít cây và đèn. Có thể ép mức bằng `localStorage['dichua:quality'] = 'low' | 'high'`.
- Tự dừng render khi tab bị ẩn; giải phóng GPU khi rời trang.
- CI có ngân sách dung lượng (`npm run size`): tổng JS ≤ 330 KB gzip, JS ban đầu ≤ 95 KB.

## Model người thật (tuỳ chọn)

Mặc định nhân vật dựng bằng code nên không phải tải gì thêm. Muốn dùng model người thật (Ready Player Me, Mixamo…), đặt 2 file `.glb` (nam, nữ) vào `public/models/` rồi khai báo `VITE_AVATAR_MALE_GLB` và `VITE_AVATAR_FEMALE_GLB` trong `.env`. Model cần có animation tên `idle`, `walk`, `bow`, `kneel`, `sit`, và nên nén bằng `gltf-transform` cho mỗi file ≤ 2 MB.

## Deploy

Site tĩnh (`npm run build` → `dist/`), deploy được lên Vercel, Netlify, Cloudflare Pages hoặc GitHub Pages. Router dùng `#` nên không cần cấu hình rewrite.
