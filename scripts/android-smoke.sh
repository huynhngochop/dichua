#!/usr/bin/env bash
# Thử mở app trên máy ảo: cài APK, mở, chờ, chạm vài lần, ghi logcat + ảnh màn hình.
# Thoát mã 1 nếu app chết (không còn tiến trình) hoặc có FATAL EXCEPTION.
set -u
PKG=com.huynhngochop.dichua
mkdir -p smoke
APK=$(ls apk/*x86_64*.apk | head -1)
echo "Cài $APK"
adb install -r -g "$APK" || { echo "Cài APK lỗi"; exit 1; }
adb logcat -c
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 > /dev/null
sleep 25
adb exec-out screencap -p > smoke/1-mo-app.png
# chạm giữa màn hình vài lần (qua ô nhập / nút của màn giới thiệu nếu có)
for i in 1 2 3; do adb shell input tap 540 1700; sleep 3; done
adb exec-out screencap -p > smoke/2-sau-khi-cham.png
sleep 5
adb logcat -d > smoke/logcat.txt
ALIVE=0
adb shell pidof "$PKG" > /dev/null && ALIVE=1

echo "===== Dòng đáng chú ý trong logcat ====="
grep -nE "FATAL EXCEPTION|AndroidRuntime|ReactNativeJS|ReactNative.*(Error|Exception)|Hermes|SoLoader|UnsatisfiedLink|ClassNotFound|NoSuchMethod|libc.*Fatal|DEBUG +: " smoke/logcat.txt | head -150
echo "===== Hết ====="
if [ "$ALIVE" = 0 ] || grep -q "FATAL EXCEPTION" smoke/logcat.txt; then
  echo "App KHÔNG chạy được (còn tiến trình: $ALIVE)"
  grep -n -A40 "FATAL EXCEPTION" smoke/logcat.txt | head -120
  exit 1
fi
echo "App chạy ổn sau khi mở."
