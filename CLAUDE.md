# Đi Chùa — quy tắc dự án

Site đi chùa online 3D: Vite + TypeScript + three.js (không framework UI) + Supabase.

## Lệnh

- `npm run dev` — chạy local (không có `.env` ⇒ chế độ demo)
- `npm test` — test module thuần (node:test, không cần trình duyệt)
- `npm run build` — typecheck + build
- `npm run size` — kiểm ngân sách dung lượng (chạy sau build; CI fail nếu vượt)
- `node scripts/gen-demo.mjs` — sinh lại `src/data/demo.ts` sau khi sửa `supabase/seed.sql`
- `node --experimental-strip-types scripts/gen-shop-seed.mjs` — sinh lại `supabase/seed_shop.sql` sau khi sửa `src/data/catalog.ts`
- CI job `database` chạy migration + seed + `supabase/tests/rpc_test.sql` trên Postgres thật
- Máy chủ: project Supabase dùng chung **nam-core** (Singapore, nhiều app). Dữ liệu Đi Chùa ở schema riêng `dichua`
  (client: `db: { schema: DB_SCHEMA }` trong `src/lib/supabase.ts`). Migration vẫn viết theo `public.*`;
  `node scripts/namcore-sql.mjs [--since <version>] [--test]` đổi sang `dichua.*` để triển khai (CI chạy thử cả bản này).
  Version đã chạy ghi ở `dichua.schema_versions` — không dùng `supabase db push` (lịch sử migration của nam-core thuộc repo nam-app).
- Tài khoản đăng nhập (auth.users) dùng chung giữa các app; người dùng Đi Chùa = có dòng `core.app_users` (app_id `dichua`).
  Đăng ký từ app gửi metadata `app: 'dichua'`; người đã có tài khoản được ghi danh qua RPC `register_member()` khi đăng nhập.
  Không tạo trigger/bảng ngoài schema `dichua` ngoài `core.app_users`; không đụng dữ liệu app khác.
- Phụ thuộc khoá bằng `package-lock.json` (gốc + `mobile/`), CI dùng `npm ci`. Thêm/đổi thư viện ⇒ chạy `npm install` để cập nhật lock rồi commit cả lock. App: CI chỉ `expo install --check`, không tự sửa phiên bản.
- Bản release Android: R8 + shrinkResources (`scripts/android-release-props.mjs`), luật giữ lớp ở `mobile/proguard-extra.pro`; CI ra cả APK (cài thử) và AAB (Google Play), `versionCode` = số lần chạy workflow.

## Hiệu năng là bắt buộc (áp dụng cho mọi thay đổi)

- Không thêm dependency khi vài chục dòng code tự viết là đủ. Thêm dep phải qua `npm run size`.
- Không file ảnh / model / âm thanh: texture vẽ bằng canvas (`Kit`), âm thanh & nhạc thiền tổng hợp WebAudio (`lib/audio.ts`, `lib/music.ts`), kiến trúc dựng thủ tục.
  Ngoại lệ duy nhất: model người `.glb` tuỳ chọn (`VITE_AVATAR_*_GLB`) — phải nén, ≤ 2 MB/file, GLTFLoader chỉ tải khi có cấu hình.
- Chỉ import đúng thứ cần: `three/addons/...` theo từng file, không import cả thư mục.
- Mesh tĩnh phải đi qua `optimizeStatic()` (gộp theo vật liệu). Mesh động gắn `userData.dynamic = true`.
- Vật liệu lấy từ `Kit` (cache dùng chung), không `new MeshStandardMaterial` rải rác.
- Vật thể lặp lại (cây, đệm, cờ, đá, **người**) dùng `InstancedMesh`. Người: mỗi bộ phận cơ thể 1 InstancedMesh cho cả đám đông (`three/people.ts`).
- Có 2 mức chất lượng (`detectQuality`): bản `low` không bóng đổ, DPR ≤ 1.25, ít cây, ≤ 1 point light.
  Bản `low` dùng `Kit({ cheap: true })` ⇒ bề mặt thường là Lambert (vàng/đồng giữ PBR); tượng điêu khắc / tóc xoắn giảm đa giác theo `ctx.lite`.
- App: `ExpoEngine` vẽ vào khung phụ theo `quality.dpr` (thấp 1.25, cao 1.75 điểm ảnh / điểm) rồi phóng lên; tối đa 60 khung/giây, 30 khi có bảng che (`setFpsCap`).
- Cảnh chùa gộp theo 3 vùng (`hallRoot` vỏ điện + đèn, `interiorRoot` đồ trong điện, `yardRoot`): đồ mới đặt đúng vùng; trong điện nhìn vào bàn thờ thì ẩn vùng sân; ngoài điện (cửa đóng hoặc ở xa) thì ẩn đồ trong điện. Đèn luôn ở `hallRoot` (ẩn đèn ⇒ dịch lại shader).
- Tượng lộ thiên ngoài sân dựng với `{ ...ctx, far: true }` ⇒ điêu khắc thô hơn một bậc (`farRes`).
- `optimizeStatic` giữ chỉ số (indexed). Không cấp phát trong vòng mỗi khung (dùng lại Vector/Matrix/Joints); A* dùng lại bộ đệm, mỗi khung tối đa 2 NPC tính việc.
- Đổi độ phân giải điêu khắc ⇒ tăng `SCULPT_VERSION` (app tự xoá file cũ).
- Mọi trang 3D phải trả về cleanup gọi `scene.dispose()` + `engine.dispose()` (giải phóng GPU).
- Trang được lazy-load theo route; trang đăng nhập / chọn tông không tải three.js.
- Bản release bỏ `console`/`debugger` (cấu hình trong `vite.config.ts`).

## Người đi lại (không va chạm, không đè đồ vật)

- Mọi đồ vật đặt trong cảnh chùa PHẢI khai báo vật cản qua `ctx.nav` (`circle` / `rect` / `ellipse`); nền cao khai báo `floorRect` + bậc thềm `ramp`.
  Thiếu khai báo ⇒ người sẽ đi xuyên đồ vật. Bản đồ thu nhỏ không có `ctx.nav` (dùng `?.`).
- Chỗ đứng / ngồi / lễ khai báo bằng `ctx.nav.spot(...)`; bước lên đồ vật (bồ đoàn) dùng `snap`.
- Logic di chuyển ở `src/sim/` (thuần TS, có test): A* trên `NavGrid`, tránh nhau + ràng buộc cứng không chồng người, giữ chỗ không trùng.

## Tiền ảo Liên Hoa

- Mọi thay đổi số dư / túi đồ chỉ qua RPC (`claim_daily`, `buy_item`, `use_item`, `donate`, `save_avatar`) — bảng ví không có policy ghi.
- Vật phẩm: sửa `src/data/catalog.ts` rồi sinh lại `seed_shop.sql` (test kiểm tra khớp nhau).
- Nội dung tụng kinh (`src/data/rituals.ts`) chỉ dùng kinh văn cổ / chân ngôn; không chép bản dịch hiện đại có bản quyền.

## Mở rộng

- Thêm tông: thêm 1 mục trong `src/three/styles.ts` (`STYLES`) + 1 dòng `sects` trong seed với `style` = key.
- Thêm kiểu chánh điện mới: thêm hàm trong `src/three/halls.ts` và nhánh trong `buildHall`.
- Tuỳ biến 1 chùa không cần code: cột `temples.style_overrides` (`{ "bays": 9, "tiers": 3, "palette": { "roof": 1193046 } }`).

## Bảo mật

- Mọi bảng bật RLS (có test kiểm tra). Ghi lượt viếng chỉ qua RPC `record_visit` (chống spam 30 phút).
- Nội dung người dùng (lời nguyện) luôn render bằng `textContent` qua `h()` — không `innerHTML`.

## App di động (`mobile/`)

- Expo + expo-gl + three.js; **dùng chung** `src/three` và `src/sim` với web. Không chép code dựng cảnh sang `mobile/`.
- Code dùng chung không được đụng DOM/Vite: texture qua `makeSurface()` (`src/three/surface.ts`), engine qua `EngineHost`, cấu hình .glb qua `src/three/glbConfig.ts`. Không dùng `document`, `window`, `import.meta` trong `src/three`, `src/sim`.
- CI job `mobile`: `tsc` + `expo export` (Metro gộp được code chung) + `scripts/mobile-size.mjs` (ngân sách bundle).
- Icon app vẽ bằng code: `mobile/scripts/gen-icon.cjs` (tự chạy từ `app.config.js`, ra `mobile/assets/` — không commit ảnh). Sửa hình thì tăng `VERSION`.
- Banner quảng cáo cố định: trên menu dưới nếu màn có menu, không thì sát đáy.
- `localStorage` trên app là `mobile/app/lib/storage.ts` (import đầu tiên trong `index.ts`); Supabase tuỳ chọn qua `EXPO_PUBLIC_SUPABASE_*` (`app/lib/backend.ts`).
- Âm thanh app tổng hợp bằng `app/audio/synth.ts` (hàm thuần, có test) — không thêm file âm thanh.
- Tăng ngân sách bundle phải ghi số đo + lý do trong `scripts/mobile-size.mjs`.

## Nhiệm vụ, công quả, bản ghi

- Nhiệm vụ: sửa `src/data/quests.ts` và RPC `claim_quest` cùng lúc (test kiểm tra thưởng khớp). Nhiệm vụ kiểm chứng được phải kiểm trong dữ liệu thật ở server.
- Lá rụng / công quả: `src/three/chores.ts` + `TempleScene.chores`. Thùng rác, giá chổi khai báo vật cản trong `garden.ts`.
- Bản ghi tụng theo (`src/data/recordings.ts`): chỉ CC0 / CC BY / phạm vi công cộng, ghi đủ tác giả + trang nguồn; app có quảng cáo nên không dùng NC/ND.

## Thương mại hoá, đo lường, tuân thủ

- Lời nguyện **luôn riêng tư**, không có cờ bật công khai: RLS chỉ cho chủ xem, ràng buộc `prayers_private`, không phát realtime (migration 20261217). Không thêm tính năng cho người khác đọc lời nguyện.
- Cờ từ xa: bảng `app_config` + `src/lib/config.ts` (`livePeers`, `breakMinutes`, `rewardedPerDay`, `disabledEvents`). Mặc định tắt "người cùng viếng" (rủi ro phân loại G1 theo NĐ 147); bật lại chỉ khi đã có tư vấn pháp lý.
- Số liệu sử dụng: app gọi RPC `log_events` (ẩn danh theo mã máy, tắt được trong Quyền riêng tư) — `mobile/app/lib/telemetry.ts`. Không gửi tên, lời nguyện, vị trí. Xem số liệu qua view `stats_*` (chỉ service role).
- Không hoá vàng mã (khuyến nghị GHPGVN): dùng án dâng sớ (`addPetitionAltar`, spot `'petition'`). `vang-ma` đã ngừng bán, hoàn Liên Hoa qua `RETIRED` trong catalog.
- Nhiệm vụ ngày: 3 việc xoay vòng (`dailyQuests`), trần `DAILY_LIMIT` ở cả client lẫn `claim_quest`; chuỗi ngày mềm (`STREAK_GRACE_DAYS`); nhiệm vụ tuần `claim_weekly`. Sửa thưởng ⇒ sửa cả `quests.ts` và migration (test so khớp).
- Kinh tế 1.0: quà ngày `DAILY_GIFT` = 35 (khớp `claim_daily` mới nhất — test kiểm), đồ am thất đủ bộ mất ~6–8 tuần. Lời trong app nói "việc lành", "tuỳ hỷ", tránh "nhiệm vụ", "thưởng".
- Tên chùa và kiến trúc đều hư cấu: không thêm tên, mô tả, hình dáng nhận ra được chùa có thật.
- Mùa lễ: `src/data/events.ts` (theo âm lịch) ⇒ trang trí sân (`YardDecor`) + vật phẩm `event` chỉ bán trong dịp lễ.
- Am thất (`src/three/hermitage.ts`): mỗi món decor phải có `slot`; thêm món mới ⇒ thêm nhánh dựng trong `build`. Bố cục lưu `dichua:hermitage`.
- Quảng cáo có thưởng: chỉ khi người chơi tự bấm; thưởng do RPC `claim_ad_reward` (giới hạn/ngày). Chưa có SSV ⇒ đừng tăng thưởng lớn.
- Mua trong app (`mobile/app/lib/billing.ts`, expo-iap): quyền lợi chỉ ở máy (không quảng cáo, huy hiệu). Không cộng tiền ảo từ giao dịch khi chưa kiểm biên lai ở server.
- Sao lưu tiến độ: bảng `saves` (RLS chủ sở hữu), `mobile/app/lib/cloudSave.ts`. Thêm khoá kv cần sao lưu ⇒ thêm vào `EXTRA_KEYS`.
- Nhắc giờ nghỉ (`BreakReminder`), nhắc rằm/mùng một (expo-notifications, chỉ khi người dùng đồng ý), chữ lớn (`fontScale.ts`).
- Widget Android (`mobile/app/widget/widget.tsx`): chỉ đọc dữ liệu trên máy, không gọi mạng.
