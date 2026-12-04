// Ngân sách dung lượng bundle JS của app di động (sau `expo export`). CI fail nếu vượt.
// Chạy: node scripts/mobile-size.mjs mobile/dist
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Đo thực tế 12/2026: 3770 KB Hermes bytecode (881 module: RN + Expo + three + Skia + app).
// Ngân sách = đo thực + ~10% đệm; tăng ngân sách phải có lý do trong PR.
const BUDGET_KB = { js: 4150, asset: 300 };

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
