#!/usr/bin/env bash
# Thử app trên máy ảo như người dùng thật: mở app → màn giới thiệu (nhập tên, chọn, vào chùa)
# → chọn 1 ngôi chùa → chờ cảnh 3D → góc Chánh điện → thỉnh chuông. Ghi ảnh màn hình mỗi bước + logcat.
# Thoát mã 1 nếu app chết, có FATAL EXCEPTION, có lỗi JS, hoặc không đi hết luồng.
set -u
PKG=com.huynhngochop.dichua
OUT=smoke
mkdir -p "$OUT"
FAIL=0

shot() { adb exec-out screencap -p > "$OUT/$1.png"; }
alive() { adb shell pidof "$PKG" > /dev/null; }
# Cuộn lên theo kích thước màn hình thật của máy ảo (vd. 320x640)
read -r SW SH < <(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1 | tr 'x' ' ')
swipe_up() { adb shell input swipe $((SW / 2)) $((SH * 3 / 4)) $((SW / 2)) $((SH / 4)) 300; sleep 1; }

# Tìm phần tử theo chữ trên màn hình (text) hoặc nhãn trợ năng (content-desc), chạm vào tâm.
# $1: biểu thức chính quy khớp "text|content-desc". Trả về 1 nếu không thấy.
tap_ui() {
  adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1
  adb pull /sdcard/ui.xml "$OUT/ui.xml" > /dev/null 2>&1
  local xy
  xy=$(python3 scripts/ui-find.py "$1" "$OUT/ui.xml") || { echo "Không thấy trên màn hình: $1"; return 1; }
  echo "Chạm \"$1\" tại $xy"
  adb shell input tap $xy
}

step() { # $1 tên bước, $2 lệnh
  echo "── $1"
  if ! eval "$2"; then echo "BƯỚC LỖI: $1"; FAIL=1; fi
  sleep 3
  if ! alive; then echo "App đã chết sau bước: $1"; FAIL=1; fi
}

APK=$(ls apk/*x86_64*.apk | head -1)
echo "Cài $APK"
adb install -r -g "$APK" || { echo "Cài APK lỗi"; exit 1; }
adb logcat -c
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 > /dev/null
sleep 20
shot 1-mo-app

if alive; then
  step "Nhập tên" "tap_ui 'Diệu Hạnh|Tên hiển thị' && adb shell input text Test"
  adb shell input keyevent 111 # đóng bàn phím
  step "Bước 1 sang 2" "tap_ui '^Tiếp tục'"
  shot 2-chon-gioi-tinh
  step "Bước 2 sang 3" "tap_ui '^Tiếp tục'"
  shot 3-chon-tong
  swipe_up; swipe_up
  step "Vào app" "tap_ui '^Vào chùa[|]'"
  sleep 5
  shot 4-trang-chu
  swipe_up
  step "Chọn chùa" "tap_ui '[|]Vào (Chùa|Tịnh|Thiền|Tu viện|Wat|Viện)'"
  echo "Chờ cảnh 3D dựng xong (máy ảo vẽ bằng CPU nên chậm)…"
  sleep 45
  shot 5-trong-chua
  step "Góc nhìn chánh điện" "tap_ui '^Chánh điện[|]'"
  sleep 15
  shot 6-chanh-dien
  step "Thỉnh chuông" "tap_ui '^Thỉnh chuông[|]'"
  sleep 4
  shot 7-thinh-chuong
fi

adb logcat -d > "$OUT/logcat.txt"
echo "===== Dòng đáng chú ý trong logcat ====="
grep -nE "FATAL EXCEPTION|ReactNativeJS|\[dichua\]|UnsatisfiedLink|ClassNotFound|NoSuchMethod|Abort message|EGL_BAD" "$OUT/logcat.txt" | head -150
echo "===== Hết ====="

if ! alive || grep -q "FATAL EXCEPTION" "$OUT/logcat.txt"; then
  echo "App KHÔNG chạy được"
  grep -n -A40 "FATAL EXCEPTION" "$OUT/logcat.txt" | head -120
  FAIL=1
fi
if grep -qE " E ReactNativeJS" "$OUT/logcat.txt"; then
  echo "Có lỗi JavaScript (xem các dòng E ReactNativeJS ở trên)"
  FAIL=1
fi
[ "$FAIL" = 0 ] && echo "App chạy ổn: mở app, qua giới thiệu, vào chùa 3D, chánh điện, thỉnh chuông."
exit "$FAIL"
