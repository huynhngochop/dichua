# Phát hành app Đi Chùa — thêm khoá và mã

Mọi khoá đều thêm vào **GitHub Secrets** của repo. Workflow "Android APK" đọc các khoá này lúc build. Không ghi khoá vào code.

**Cách thêm 1 secret:** vào repo trên GitHub → **Settings** → **Secrets and variables** → **Actions** → **New repository secret** → điền **Name** (đúng như tên in đậm bên dưới) và **Secret** → **Add secret**.
Hoặc dùng dòng lệnh: `gh secret set TEN_SECRET` rồi dán giá trị.

Thêm xong, vào tab **Actions** → **Android APK** → **Run workflow** để build lại. Bản mới có ở trang **Releases**.

---

## 1. Khoá ký bản phát hành (bắt buộc để lên Google Play)

Khoá này xác nhận app là của anh. **Mất khoá là không cập nhật được app trên Google Play nữa.** Hãy cất 1 bản sao an toàn ngoài máy, ví dụ trình quản lý mật khẩu hoặc ổ lưu trữ riêng.

1. Mở Terminal (macOS/Linux) hoặc PowerShell (Windows). Cần có Java: Android Studio có sẵn, hoặc cài JDK 17.
2. Tạo khoá:
   ```bash
   keytool -genkeypair -v -storetype PKCS12 -keystore dichua-release.keystore -alias dichua -keyalg RSA -keysize 2048 -validity 10000
   ```
   Lệnh hỏi mật khẩu (nhớ kỹ), họ tên, tổ chức… điền tuỳ ý.
3. Đổi file khoá thành chữ (base64) để dán vào GitHub:
   - macOS: `base64 -i dichua-release.keystore | pbcopy` (đã chép vào bộ nhớ tạm)
   - Linux: `base64 -w0 dichua-release.keystore`
   - Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("dichua-release.keystore")) | Set-Clipboard`
4. Thêm 4 secret:

| Name | Giá trị |
|---|---|
| **ANDROID_KEYSTORE_BASE64** | chuỗi base64 ở bước 3 |
| **ANDROID_KEYSTORE_PASSWORD** | mật khẩu khoá đã đặt ở bước 2 |
| **ANDROID_KEY_ALIAS** | `dichua` |
| **ANDROID_KEY_PASSWORD** | mật khẩu khoá (định dạng PKCS12 dùng chung mật khẩu với keystore) |

Lưu ý: điện thoại đã cài bản thử (ký bằng khoá debug) phải **gỡ app cũ** trước khi cài bản ký bằng khoá thật.

## 2. Quảng cáo AdMob thật

1. Vào https://admob.google.com → đăng nhập → **Apps** → **Add app** → Android → "chưa có trên Google Play" → tên **Đi Chùa**.
2. Lấy **App ID**, dạng `ca-app-pub-1234567890123456~1234567890`.
3. Trong app vừa tạo: **Ad units** → **Add ad unit** → **Banner** → đặt tên "Banner chính" → lấy **Ad unit ID**, dạng `ca-app-pub-1234567890123456/1234567890`.
4. Thêm 2 secret:

| Name | Giá trị |
|---|---|
| **ADMOB_ANDROID_APP_ID** | App ID (có dấu `~`) |
| **EXPO_PUBLIC_ADMOB_BANNER_ANDROID** | Ad unit ID (có dấu `/`) |

Ghi chú:
- Khi còn thử nghiệm, đừng bấm vào quảng cáo thật trên máy mình, vì Google có thể khoá tài khoản. Có thể thêm máy mình làm "thiết bị thử" trong AdMob (Settings → Test devices).
- Quảng cáo thật có thể mất vài giờ đến 1–2 ngày sau khi tạo mới bắt đầu hiện.
- Khi app lên Google Play: liên kết app trong AdMob với Play và thêm file `app-ads.txt` lên website của anh theo hướng dẫn của AdMob.

## 3. Dùng chung tài khoản với web (Supabase) — tuỳ chọn

Không thêm thì app chạy cục bộ: điểm và đồ đã mua chỉ lưu trên máy.

1. Áp dụng migration mới lên database thật: `supabase/migrations/20261204000000_quests.sql` (bảng nhiệm vụ + RPC `claim_quest`). Cách làm: `supabase db push`, hoặc dán nội dung file vào **SQL Editor** của Supabase rồi chạy.
2. Supabase Dashboard → **Project Settings** → **API**: lấy **Project URL** và **anon / publishable key**.
3. **Authentication** → **Emails** → mẫu **Magic Link**: thêm dòng có `{{ .Token }}` để email chứa mã 6 số, ví dụ `Mã đăng nhập Đi Chùa của bạn: {{ .Token }}`.
4. Thêm 2 secret:

| Name | Giá trị |
|---|---|
| **EXPO_PUBLIC_SUPABASE_URL** | Project URL |
| **EXPO_PUBLIC_SUPABASE_ANON_KEY** | anon / publishable key (khoá công khai, không phải service_role) |

**Không bao giờ** đưa khoá `service_role` vào app.

## 4. Lên Google Play

- Google Play nhận file **AAB**, không nhận APK. Khi có khoá ký thật, build AAB bằng `./gradlew bundleRelease` (có thể thêm bước này vào workflow).
- Cần tài khoản Google Play Console (phí một lần 25 USD), chính sách quyền riêng tư (app có quảng cáo và đăng nhập email), và khai báo "Có quảng cáo" trong mục nội dung ứng dụng.
