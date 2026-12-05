// Gắn khoá ký bản phát hành vào mobile/android sau `expo prebuild`, nếu có secret trong CI.
// Không có secret ⇒ giữ mặc định của Expo (bản release ký bằng khoá debug — cài thử được, không lên Google Play được).
// Chạy từ thư mục mobile/: node ../scripts/android-signing.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const { KS_B64, KS_PASS, KEY_ALIAS, KEY_PASS } = process.env;
if (!KS_B64 || !KS_PASS || !KEY_ALIAS || !KEY_PASS) {
  console.log('Không có khoá ký ⇒ ký bằng khoá debug.');
  process.exit(0);
}

writeFileSync('android/app/release.keystore', Buffer.from(KS_B64, 'base64'));
const props = 'android/gradle.properties';
writeFileSync(
  props,
  readFileSync(props, 'utf8') +
    `\nDICHUA_STORE_FILE=release.keystore\nDICHUA_STORE_PASSWORD=${KS_PASS}\nDICHUA_KEY_ALIAS=${KEY_ALIAS}\nDICHUA_KEY_PASSWORD=${KEY_PASS}\n`,
);

const gradle = 'android/app/build.gradle';
let g = readFileSync(gradle, 'utf8');
const release = `
        release {
            storeFile file(DICHUA_STORE_FILE)
            storePassword DICHUA_STORE_PASSWORD
            keyAlias DICHUA_KEY_ALIAS
            keyPassword DICHUA_KEY_PASSWORD
        }`;
// thêm signingConfigs.release cạnh debug, rồi cho buildTypes.release dùng nó
g = g.replace(/signingConfigs\s*\{/, (m) => m + release);
const before = g;
g = g.replace(/(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/, '$1signingConfig signingConfigs.release');
if (g === before) {
  console.error('Không tìm thấy chỗ đặt signingConfig trong build.gradle — mẫu của Expo đã đổi, cần sửa script.');
  process.exit(1);
}
writeFileSync(gradle, g);
console.log('Đã gắn khoá ký bản phát hành.');
