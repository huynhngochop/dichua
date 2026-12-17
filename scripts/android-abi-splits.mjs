// Tách APK theo loại chip (chạy sau `expo prebuild`, từ thư mục mobile/):
//   arm64-v8a   — điện thoại đời mới (64-bit)
//   armeabi-v7a — điện thoại 32-bit / Android Go (nhiều máy phổ thông vẫn chạy chế độ này)
//   x86_64      — chỉ để CI chạy thử trên máy ảo (không phát hành)
// Mỗi APK chỉ chứa thư viện native của 1 loại chip ⇒ nhẹ hơn bản "universal".
import { readFileSync, writeFileSync } from 'node:fs';

const gradle = 'android/app/build.gradle';
const g = readFileSync(gradle, 'utf8');
if (g.includes('splits {')) process.exit(0);
const splits = `android {
    splits {
        abi {
            // tắt khi build AAB (-PnoAbiSplits): Play tự tách theo chip, và AGP không cho AAB đi kèm tách APK
            enable !project.hasProperty('noAbiSplits')
            reset()
            include 'arm64-v8a', 'armeabi-v7a', 'x86_64'
            universalApk false
        }
    }
`;
const out = g.replace(/^android\s*\{\s*$/m, splits);
if (out === g) {
  console.error('Không tìm thấy khối android { trong build.gradle — mẫu của Expo đã đổi, cần sửa script.');
  process.exit(1);
}
writeFileSync(gradle, out);
console.log('Đã bật tách APK theo loại chip.');
