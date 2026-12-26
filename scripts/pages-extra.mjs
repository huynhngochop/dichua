// Điền email liên hệ vào trang chính sách và tạo app-ads.txt (AdMob) trong thư mục build web.
// Dùng: node scripts/pages-extra.mjs dist
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? 'dist';
const email = (process.env.CONTACT_EMAIL ?? '').trim();
const pub = (process.env.ADMOB_PUBLISHER_ID ?? '').trim();

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const contact = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ? `Email: <a href="mailto:${esc(email)}">${esc(email)}</a>`
  : 'Gửi góp ý hoặc yêu cầu tại <a href="https://github.com/huynhngochop/dichua/issues">trang hỗ trợ của dự án</a>.';
const file = join(dir, 'privacy.html');
writeFileSync(file, readFileSync(file, 'utf8').replace('__CONTACT__', contact));
console.log('privacy.html: liên hệ', email ? 'email' : 'GitHub Issues');

if (/^pub-\d{10,20}$/.test(pub)) {
  writeFileSync(join(dir, 'app-ads.txt'), `google.com, ${pub}, DIRECT, f08c47fec0942fa0\n`);
  console.log('app-ads.txt: đã tạo');
} else {
  console.log('app-ads.txt: bỏ qua (chưa có ADMOB_PUBLISHER_ID)');
}
