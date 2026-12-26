#!/usr/bin/env bash
# Thử app trên máy ảo như người dùng thật, đi qua mọi chức năng chính, chụp màn hình từng bước + logcat:
# giới thiệu → mua hoa ở cửa hàng → bản đồ chùa → chọn chùa trên bản đồ → vào chùa → chánh điện → bàn thờ (mặt tượng) → thỉnh chuông (kiểm có tiếng)
# → dâng hoa vào ô trên bàn thờ → ngồi thiền → ra sân → công quả: nhận chổi, quét, hốt, đổ rác.
# Thoát mã 1 nếu app chết, có FATAL EXCEPTION, có lỗi JS, hoặc có bước không làm được.
set -u
PKG=com.huynhngochop.dichua
OUT=smoke
mkdir -p "$OUT"
FAIL=0

shot() { adb exec-out screencap -p > "$OUT/$1.png"; }
alive() { adb shell pidof "$PKG" > /dev/null; }
read -r SW SH < <(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1 | tr 'x' ' ')
swipe_up() { adb shell input swipe $((SW / 2)) $((SH * 3 / 4)) $((SW / 2)) $((SH / 4)) 300; sleep 1; }

# Tìm phần tử (đang bấm được) theo chữ trên màn hình hoặc nhãn trợ năng, chạm vào tâm.
# Chờ tối đa $2 giây (mặc định 20) cho phần tử xuất hiện — máy ảo không có GPU chạy cảnh 3D chậm.
tap_ui() {
  local xy waited=0 limit="${2:-20}"
  while :; do
    adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1
    adb pull /sdcard/ui.xml "$OUT/ui.xml" > /dev/null 2>&1
    if xy=$(python3 scripts/ui-find.py "$1" "$OUT/ui.xml"); then break; fi
    if [ "$waited" -ge "$limit" ]; then echo "Không thấy trên màn hình: $1"; return 1; fi
    sleep 2; waited=$((waited + 2))
  done
  if [ -n "${PEEK:-}" ]; then echo "Thấy \"$1\" (sau ${waited}s)"; return 0; fi
  echo "Chạm \"$1\" tại $xy (sau ${waited}s)"
  adb shell input tap $xy
}
# Chờ tới khi thấy phần tử (không chạm)
wait_ui() { PEEK=1 tap_ui "$@"; }
# Chạm rồi kiểm lại: bảng còn đang co giãn (vị trí trong cây giao diện chưa kịp cập nhật) thì chạm lại, tối đa 3 lần
tap_until_gone() {
  for _ in 1 2 3; do
    tap_ui "$1" 5 || return 1
    sleep 1.5
    PEEK=1 tap_ui "$1" 1 >/dev/null 2>&1 || return 0
    echo "Vẫn còn '$1' ⇒ chạm lại"
  done
  return 1
}

# Chạm theo tỉ lệ màn hình — chỉ dùng khi màn đang chạy hiệu ứng liên tục (tụng kinh theo nhịp)
# làm uiautomator không chụp được cây giao diện.
tap_rel() { adb shell input tap $(python3 -c "print(int($1*$SW), int($2*$SH))"); }
tap_ui_or() { tap_ui "$1" 6 || { echo "  → chạm theo vị trí ($2, $3)"; tap_rel "$2" "$3"; }; }

step() { # $1 tên bước, $2 lệnh, $3 giây chờ sau đó (mặc định 3)
  echo "── $1"
  if ! eval "$2"; then echo "BƯỚC LỖI: $1"; FAIL=1; fi
  sleep "${3:-3}"
  if ! alive; then
    # app chết ⇒ dừng ngay (không chờ từng bước còn lại hết hạn), lưu logcat để xem nguyên nhân
    echo "App đã chết sau bước: $1"
    adb logcat -d > "$OUT/logcat.txt"
    grep -n -B2 -A40 -E "FATAL EXCEPTION|Fatal signal|Abort message" "$OUT/logcat.txt" | head -160
    exit 1
  fi
}

# Có âm thanh đang phát từ app không (AudioPlaybackConfiguration ở trạng thái started)
audio_check() {
  local n
  n=$(adb shell dumpsys audio | grep -A2 -i "AudioPlaybackConfiguration" | grep -ci "state:started")
  echo "Âm thanh đang phát ($1): $n luồng"
  echo "$1: $n" >> "$OUT/audio.txt"
}

APK=$(ls apk/*x86_64*.apk | head -1)
echo "Cài $APK"
adb install -r -g "$APK" || { echo "Cài APK lỗi"; exit 1; }
adb logcat -c
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 > /dev/null
sleep 20
shot 01-mo-app

if alive; then
  step "Chọn cỡ chữ (lần cài mới)" "tap_ui '^Chữ vừa[|]'" 4
  step "Nhập tên" "tap_ui 'Diệu Hạnh|Tên hiển thị' && adb shell input text Test"
  adb shell input keyevent 111
  step "Bước 1 sang 2" "tap_ui '^Tiếp tục'"
  step "Bước 2 sang 3" "tap_ui '^Tiếp tục'"
  swipe_up; swipe_up
  step "Vào app" "tap_ui '^Vào chùa[|]'" 6
  shot 02-trang-chu

  step "Mở Cửa hàng" "tap_ui '^Cửa hàng[|]'" 4
  step "Mua bó hoa sen" "tap_ui '^Mua 1[|]'" 4
  shot 03-cua-hang
  step "Về tab Chùa (bản đồ)" "tap_ui '^Chùa[|]'" 4
  shot 03b-ban-do
  step "Chạm chùa trên bản đồ" "tap_ui '[|]Chùa Hoa Đăng, '" 2
  shot 03c-the-chua
  step "Vào chùa" "tap_ui '^Vào chùa'" 3
  step "Hướng dẫn lần đầu: Tiếp" "tap_ui '^Tiếp' 90" 2
  shot 04a-huong-dan
  step "Bỏ qua hướng dẫn" "tap_ui '[|]Bỏ qua hướng dẫn$'" 6
  shot 04-cong-chua

  step "Góc Chánh điện" "tap_ui '[|]Chánh điện$'" 12
  shot 05-chanh-dien
  step "Góc Bàn Phật (mặt tượng)" "tap_ui '[|]Bàn Phật$' 30" 12
  shot 06-ban-tho
  step "Góc Toàn điện" "tap_ui '[|]Toàn điện$'" 8

  # trong điện có hơn 5 việc ⇒ dải đáy hiện 4 việc + "Thêm"; thỉnh chuông nằm trong bảng Thêm việc
  step "Mở Thêm việc" "tap_ui '[|]Thêm việc$'" 3
  shot 06b-them-viec
  step "Thỉnh chuông" "tap_ui '[|]Thỉnh chuông$'" 6
  shot 07-thinh-chuong
  audio_check "sau khi thỉnh chuông"

  step "Mở Lễ vật" "tap_ui '[|]Lễ vật$' 40" 3
  step "Cầm bó hoa sen lên tay" "tap_ui 'Bó hoa sen'" 3
  shot 08-cam-hoa-tren-tay
  step "Tới sát bàn thờ: chạm ô tròn bên trái ngoài" "tap_ui '[|]Đặt ở Bên trái ngoài' 60" 4
  shot 09-dang-dat
  sleep 18
  shot 10-hoa-tren-ban-tho

  # hết hoa ⇒ mua thêm ngay trong chùa (cửa hàng dạng popup), mua xong quay lại chọn lễ vật
  step "Mở Lễ vật (hết đồ)" "tap_ui '[|]Lễ vật$' 40" 3
  step "Mua lễ vật (popup)" "tap_ui '^Mua lễ vật'" 3
  step "Mua 1 trong popup" "tap_ui '^Mua 1[|]'" 4
  shot 10b-mua-trong-chua
  step "Xong, quay lại" "tap_ui '^Xong, quay lại'" 3
  shot 10c-quay-lai-le-vat
  adb shell input keyevent 4; sleep 2

  # tụng kinh: popup nửa màn hình dưới → chọn bài → tự gõ chuông mõ → ‹ về chọn bài → đóng
  step "Tụng kinh" "tap_ui '[|]Tụng kinh$' 40" 3
  step "Chọn bài kinh" "tap_ui '[|]Tụng [^t]' 10" 4
  shot 10d-dang-tung
  step "Tự gõ" "tap_ui_or '^Tự gõ' 0.77 0.87" 2
  step "Gõ mõ" "tap_ui_or '[|]Gõ (mõ|trống pháp)$' 0.42 0.85" 1
  step "Gõ chuông" "tap_ui_or '[|]Thỉnh chuông$' 0.14 0.85" 1
  shot 10e-tu-go
  step "Về chọn bài" "tap_ui '[|]Về chọn bài kinh$'" 2
  step "Đóng tụng kinh" "tap_ui '[|]Đóng tụng kinh$'" 3

  step "Ngồi thiền" "tap_ui '[|]Ngồi thiền$' 40" 6
  shot 11-ngoi-thien
  step "Bắt đầu thiền" "tap_ui '^Bắt đầu thiền'" 8
  shot 12-dang-thien
  audio_check "đang thiền"
  step "Đóng bảng thiền" "tap_until_gone '[|]Đóng bảng thiền$'" 3

  step "Ra sân" "tap_ui '[|]Ra sân$'" 10
  step "Ra cổng" "tap_ui '[|]Cổng$' 30" 10
  shot 13-ngoai-san
  step "Công quả" "tap_ui '[|]Công quả$'" 6
  step "Nhận chổi" "tap_ui '^Nhận chổi'" 3
  step "Quét lá" "tap_ui '^Quét lá' 60" 1
  shot 14-cam-choi
  sleep 1
  shot 15-dang-quet
  step "Hốt lá" "tap_ui '^Hốt lá' 60" 1
  shot 16-dang-hot
  step "Bỏ thùng rác" "tap_ui '^Bỏ thùng rác' 60" 10
  shot 17-bo-rac

  step "Về bản đồ" "tap_ui '[|]Về bản đồ chùa$'" 3
  # đã làm việc lành trong lần viếng ⇒ thẻ tùy hỷ hiện trước khi về bản đồ
  step "Thẻ tùy hỷ: Xong" "tap_ui '^Xong[|]' 20" 4
  shot 18-ban-do-sau-khi-vieng
  step "Sang tab Cửa hàng" "tap_ui '^Cửa hàng[|]'" 3
  step "Tab Chùa ⇒ vào thẳng chùa lần trước" "tap_ui '^Chùa[|]'" 3
  step "Đã ở trong chùa (góc Toàn cảnh)" "tap_ui '[|]Toàn (cảnh|điện)$' 50" 8
  shot 19-vao-lai-chua-cu

  # ── Màn khác cỡ + chữ phóng to + nút Back của Android ở từng màn
  echo "===== Màn lớn 1080x2340, chữ 130% ====="
  adb shell settings put system font_scale 1.3
  adb shell wm size 1080x2340
  adb shell wm density 420
  read -r SW SH < <(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1 | tr 'x' ' ')
  adb shell am force-stop "$PKG"; sleep 2
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1
  step "Mở lại app (vào thẳng chùa cũ)" "wait_ui '[|]Về bản đồ chùa$' 90" 6
  shot 20-man-lon-trong-chua
  step "Back trong chùa ⇒ về bản đồ" "adb shell input keyevent 4" 4
  step "Đang ở bản đồ" "tap_ui '^Cửa hàng[|]' 20" 3
  shot 21-man-lon-cua-hang
  step "Back ở cửa hàng ⇒ về tab Chùa" "adb shell input keyevent 4" 3
  step "Tab Việc lành" "tap_ui '^Việc lành[|]' 20" 3
  shot 22-man-lon-nhiem-vu
  step "Back ⇒ về tab Chùa" "adb shell input keyevent 4" 3
  step "Tab Cá nhân" "tap_ui '^Cá nhân[|]' 20" 3
  shot 23-man-lon-ca-nhan
  step "Mở Am thất" "tap_ui 'Am thất của tôi' 20" 8
  shot 24-am-that
  step "Back ở Am thất ⇒ về Cá nhân" "adb shell input keyevent 4" 3
  adb shell input keyevent 4; sleep 2
  if ! alive; then echo "App thoát khi bấm Back ở tab con (phải về tab Chùa)"; FAIL=1; fi
  adb shell settings put system font_scale 1.0
  adb shell wm size reset
  adb shell wm density reset
fi

adb logcat -d > "$OUT/logcat.txt"
echo "===== Dòng đáng chú ý trong logcat ====="
grep -nE "FATAL EXCEPTION|ReactNativeJS|\[dichua\]|UnsatisfiedLink|ClassNotFound|NoSuchMethod|Abort message|EGL_BAD" "$OUT/logcat.txt" | head -150
echo "===== Hết ====="

# chỉ tính FATAL của chính app (uiautomator của máy ảo đôi khi tự crash khi màn đang chạy hiệu ứng)
if ! alive || grep -A2 "FATAL EXCEPTION" "$OUT/logcat.txt" | grep -q "Process: $PKG"; then
  echo "App KHÔNG chạy được"
  grep -n -A40 "FATAL EXCEPTION" "$OUT/logcat.txt" | head -120
  FAIL=1
fi
if grep -qE " E ReactNativeJS" "$OUT/logcat.txt"; then
  echo "Có lỗi JavaScript (xem các dòng E ReactNativeJS ở trên)"
  FAIL=1
fi
# Ngân sách tốc độ: dựng chùa trên máy ảo (không GPU, CPU chậm hơn điện thoại tầm trung) không quá 4 s
echo "===== Tốc độ ====="
grep -aoE "\[dichua\] (mở app|dựng chùa|giai đoạn|fps|cây)[^\r]*" "$OUT/logcat.txt" | head -24
SLOW=$(grep -aoE "dựng chùa [a-z0-9-]+: [0-9]+ ms" "$OUT/logcat.txt" | grep -oE "[0-9]+ ms" | grep -oE "[0-9]+" | sort -n | tail -1)
if [ -n "$SLOW" ] && [ "$SLOW" -gt 4000 ]; then echo "Dựng chùa chậm: $SLOW ms (> 4000)"; FAIL=1; fi

# Kiểm ảnh: màn không đen / trơn một màu, tượng không đen
echo "===== Kiểm ảnh ====="
python3 scripts/shot-check.py "$OUT" || FAIL=1

[ "$FAIL" = 0 ] && echo "App chạy ổn qua mọi bước."
exit "$FAIL"
