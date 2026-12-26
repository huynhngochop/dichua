# Luật giữ lớp bổ sung cho R8 (nối vào android/app/proguard-rules.pro bởi scripts/android-release-props.mjs).
# Thư viện native thường tự kèm luật (consumer rules); chỉ thêm ở đây khi bản release lỗi mà bản debug không.

# Widget màn hình chính: lớp provider khai báo trong manifest, gọi qua reflection
-keep class com.reactnativeandroidwidget.** { *; }
-keep class com.huynhngochop.dichua.widget.** { *; }

# Google Play Billing (expo-iap / openiap)
-keep class com.android.vending.billing.** { *; }
-keep class dev.hyo.openiap.** { *; }
-keep class expo.modules.iap.** { *; }

# expo-gl: mã C++ (EXGL) gọi ngược lớp/hàm Java theo tên qua JNI ⇒ không được đổi tên/xoá
-keep class expo.modules.gl.** { *; }
# Skia (bản đồ) cũng gọi JNI theo tên
-keep class com.shopify.reactnative.skia.** { *; }
