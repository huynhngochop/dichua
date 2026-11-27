// Sinh src/data/demo.ts từ supabase/seed.sql để chế độ demo luôn khớp dữ liệu thật.
// Chạy: node scripts/gen-demo.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const sql = readFileSync(new URL('../supabase/seed.sql', import.meta.url), 'utf8');
const [sectPart, templePart] = sql.split('insert into public.temples');

function tuples(txt) {
  const out = [];
  const re = /\(('(?:[^']|'')*'(?:\s*,\s*(?:'(?:[^']|'')*'|-?[\d.]+))+)\)/g;
  for (const m of txt.matchAll(re)) {
    const vals = [...m[1].matchAll(/'((?:[^']|'')*)'|(-?[\d.]+)/g)].map((v) => (v[1] !== undefined ? v[1].replace(/''/g, "'") : Number(v[2])));
    out.push(vals);
  }
  return out;
}

const sects = tuples(sectPart)
  .filter((t) => t.length === 6)
  .map(([id, name, short_desc, description, style, sort_order]) => ({ id, name, short_desc, description, style, sort_order }));
const temples = tuples(templePart)
  .filter((t) => t.length === 9)
  .map(([sect_id, slug, name, province, description, size, map_x, map_y, visit_count]) => ({
    id: `demo-${slug}`, sect_id, slug, name, province, description, size, map_x, map_y, style_overrides: null, visit_count,
  }));

const ts = `// Sinh tự động từ supabase/seed.sql — dùng cho chế độ demo (chưa cấu hình Supabase).
// Đừng sửa tay: sửa seed.sql rồi chạy \`node scripts/gen-demo.mjs\`.
import type { Sect, Temple } from '../types';

export const DEMO_SECTS: Sect[] = ${JSON.stringify(sects, null, 2)};

export const DEMO_TEMPLES: Temple[] = ${JSON.stringify(temples, null, 2)} as Temple[];
`;
writeFileSync(new URL('../src/data/demo.ts', import.meta.url), ts);
console.log(`demo.ts: ${sects.length} tông, ${temples.length} chùa`);
