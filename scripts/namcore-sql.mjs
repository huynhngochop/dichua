// Sinh SQL triển khai Đi Chùa vào project dùng chung nam-core (schema riêng `dichua`).
//   node scripts/namcore-sql.mjs                 → build/namcore/dichua.sql (toàn bộ migration + seed)
//   node scripts/namcore-sql.mjs --since 2026122  → chỉ migration có version >= giá trị này (+ seed)
//   node scripts/namcore-sql.mjs --test           → thêm build/namcore/rpc_test.sql (kịch bản test đã đổi schema)
// Nguồn gốc vẫn là supabase/migrations (viết theo public.*); script đổi public.* → dichua.*, search_path,
// tên trigger trên auth.users (bảng dùng chung giữa các app) và ghi version vào dichua.schema_versions.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const since = args.includes('--since') ? args[args.indexOf('--since') + 1] : '';
const withTest = args.includes('--test');
const SCHEMA = 'dichua';

export function toNamcore(sql) {
  return sql
    .replace(/create extension if not exists pgcrypto;\n?/g, '') // nam-core đã có pgcrypto trong schema extensions
    .replace(/\bpublic\./g, `${SCHEMA}.`)
    .replace(/search_path = public\b/g, `search_path = ${SCHEMA}, public, extensions`)
    .replace(/schemaname = 'public'/g, `schemaname = '${SCHEMA}'`)
    .replace(/\bon_auth_user_created\b/g, 'dichua_on_auth_user_created');
}

const head = `-- Sinh bởi scripts/namcore-sql.mjs — không sửa tay.
create schema if not exists ${SCHEMA};
grant usage on schema ${SCHEMA} to anon, authenticated, service_role;
alter default privileges in schema ${SCHEMA} grant select, insert, update, delete on tables to anon, authenticated, service_role;
alter default privileges in schema ${SCHEMA} grant usage, select on sequences to anon, authenticated, service_role;
create table if not exists ${SCHEMA}.schema_versions (version text primary key, applied_at timestamptz not null default now());
alter table ${SCHEMA}.schema_versions enable row level security;
`;

const dir = 'supabase/migrations';
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().filter((f) => f.split('_')[0] >= since);
let out = head;
for (const f of files) {
  const v = f.split('_')[0];
  out += `\n-- ===== ${f}\n${toNamcore(readFileSync(`${dir}/${f}`, 'utf8'))}\ninsert into ${SCHEMA}.schema_versions (version) values ('${v}') on conflict do nothing;\n`;
}
for (const f of ['supabase/seed.sql', 'supabase/seed_shop.sql']) out += `\n-- ===== ${f}\n${toNamcore(readFileSync(f, 'utf8'))}\n`;
// bảng tạo trước khi đặt default privileges (không có) + quyền cho service_role như schema public của Supabase
out += `\ngrant select, insert, update, delete on all tables in schema ${SCHEMA} to service_role;\n`;

mkdirSync('build/namcore', { recursive: true });
writeFileSync('build/namcore/dichua.sql', out);
console.log(`build/namcore/dichua.sql: ${files.length} migration + seed (${Math.round(out.length / 1024)} KB)`);
if (withTest) {
  writeFileSync('build/namcore/rpc_test.sql', toNamcore(readFileSync('supabase/tests/rpc_test.sql', 'utf8')));
  console.log('build/namcore/rpc_test.sql');
}
