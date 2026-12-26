// Bật thu gọn bản phát hành sau `expo prebuild` (chạy từ mobile/): R8 (minify) + bỏ tài nguyên thừa.
// Template Expo SDK 55 đọc các thuộc tính này trong android/app/build.gradle (mặc định tắt).
// Thêm luật giữ lớp cho thư viện native ⇒ sửa mobile/proguard-extra.pro (được nối vào proguard-rules.pro).
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

appendFileSync(
  'android/gradle.properties',
  '\n# dichua: thu gọn bản release\nandroid.enableMinifyInReleaseBuilds=true\nandroid.enableShrinkResourcesInReleaseBuilds=true\n',
);
if (existsSync('proguard-extra.pro')) {
  appendFileSync('android/app/proguard-rules.pro', '\n' + readFileSync('proguard-extra.pro', 'utf8'));
}
console.log('Đã bật R8 + shrinkResources cho bản release.');
