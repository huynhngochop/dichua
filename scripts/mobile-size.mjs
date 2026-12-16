// Ngân sách dung lượng bundle JS của app di động (sau `expo export`). CI fail nếu vượt.
// Chạy: node scripts/mobile-size.mjs mobile/dist
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Lịch sử đo (Hermes bytecode): 3770 KB khung 3D ban đầu → 4029 KB đủ màn + âm thanh tổng hợp
// → 4700 KB khi thêm supabase-js + react-native-url-polyfill (đồng bộ ví / túi đồ với web; URL của RN thiếu setter
// mà supabase-js cần). Ngân sách = đo thực + ~5% đệm; tăng phải có lý do trong PR.
// → 4958 KB thêm nhiệm vụ tuần, số liệu, nhắc lễ (expo-notifications), am thất, widget Android
// → 5082 KB thêm expo-iap (+124 KB: gỡ quảng cáo / hội viên qua Google Play Billing; đo bằng cách bỏ import).
//   Ngân sách 5250 KB (~3% đệm).
const BUDGET_KB = { js: 5250, asset: 300 };

const root = process.argv[2] ?? 'mobile/dist';
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const files = walk(root).map((p) => ({ p, kb: statSync(p).size / 1024 }));
const js = files.filter((f) => /\.(hbc|js)$/.test(f.p));
const assets = files.filter((f) => !/\.(hbc|js|json|map|html)$/.test(f.p));
const totalJs = js.reduce((a, b) => a + b.kb, 0);
console.table(files.map((f) => ({ file: f.p.replace(root + '/', ''), KB: f.kb.toFixed(1) })));
let fail = false;
if (totalJs > BUDGET_KB.js) {
  console.error(`JS ${totalJs.toFixed(0)} KB vượt ngân sách ${BUDGET_KB.js} KB`);
  fail = true;
}
for (const a of assets) if (a.kb > BUDGET_KB.asset) {
  console.error(`Asset ${a.p} ${a.kb.toFixed(0)} KB vượt ${BUDGET_KB.asset} KB`);
  fail = true;
}
console.log(`JS: ${totalJs.toFixed(0)} / ${BUDGET_KB.js} KB`);
process.exit(fail ? 1 : 0);
