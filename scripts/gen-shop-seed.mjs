// Sinh supabase/seed_shop.sql từ src/data/catalog.ts (nguồn duy nhất cho vật phẩm).
// Chạy: node --experimental-strip-types scripts/gen-shop-seed.mjs
import { writeFileSync } from 'node:fs';
const { CATALOG, RETIRED } = await import('../src/data/catalog.ts');

const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const rows = CATALOG.map((i, k) =>
  `(${q(i.id)}, ${q(i.category)}, ${q(i.name)}, ${q(i.desc)}, ${i.price}, ${i.color}, ${i.consumable}, ${!!i.free}, ${i.sect ? q(i.sect) : 'null'}, ${k})`,
);
const sql = `-- Sinh tự động từ src/data/catalog.ts — đừng sửa tay. Chạy sau seed.sql.
insert into public.shop_items (id, category, name, description, price, color, consumable, is_free, sect_id, sort) values
${rows.join(',\n')}
on conflict (id) do update set
  category = excluded.category, name = excluded.name, description = excluded.description, price = excluded.price,
  color = excluded.color, consumable = excluded.consumable, is_free = excluded.is_free, sect_id = excluded.sect_id,
  sort = excluded.sort, active = true;
${Object.keys(RETIRED).length ? `-- Ngừng bán (hoàn Liên Hoa trong migration 20261216000000_commercial.sql):
update public.shop_items set active = false where id in (${Object.keys(RETIRED).map(q).join(', ')});
` : ''}`;
writeFileSync(new URL('../supabase/seed_shop.sql', import.meta.url), sql);
console.log(`seed_shop.sql: ${CATALOG.length} vật phẩm`);
