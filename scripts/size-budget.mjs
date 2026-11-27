// Ngân sách dung lượng bản build (gzip). CI fail nếu vượt — giữ site nhẹ & nhanh.
// Chạy sau `vite build`: node scripts/size-budget.mjs
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const BUDGET_KB = {
  totalJs: 330, // toàn bộ JS (three ~170 + supabase ~50 + app)
  entryJs: 95, // JS tải ngay khi mở trang (gồm supabase cho đăng nhập)
  css: 16,
  asset: 50, // bất kỳ ảnh/font nào khác (hiện không có — mọi texture vẽ bằng canvas)
};

const dir = 'dist/assets';
const files = readdirSync(dir).map((f) => ({ f, p: join(dir, f), gz: gzipSync(readFileSync(join(dir, f))).length / 1024, raw: statSync(join(dir, f)).size / 1024 }));
const html = readFileSync('dist/index.html', 'utf8');
const entry = new Set([...html.matchAll(/(?:src|href)="\.?\/?assets\/([^"]+\.js)"/g)].map((m) => m[1]));

const sum = (xs) => xs.reduce((a, b) => a + b.gz, 0);
const js = files.filter((x) => x.f.endsWith('.js'));
const css = files.filter((x) => x.f.endsWith('.css'));
const other = files.filter((x) => !/\.(js|css)$/.test(x.f));
const checks = [
  ['Tổng JS', sum(js), BUDGET_KB.totalJs],
  ['JS ban đầu', sum(js.filter((x) => entry.has(x.f))), BUDGET_KB.entryJs],
  ['CSS', sum(css), BUDGET_KB.css],
  ...other.map((x) => [`Asset ${x.f}`, x.gz, BUDGET_KB.asset]),
];

console.table(files.map((x) => ({ file: x.f, 'raw KB': x.raw.toFixed(1), 'gzip KB': x.gz.toFixed(1), entry: entry.has(x.f) ? '✓' : '' })));
let fail = false;
for (const [name, kb, max] of checks) {
  const ok = kb <= max;
  fail ||= !ok;
  console.log(`${ok ? '✓' : '✗'} ${name}: ${kb.toFixed(1)} KB gzip (ngân sách ${max} KB)`);
}
process.exit(fail ? 1 : 0);
