import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Client Supabase dùng chung cho web và app. Nơi khởi động (web: main.ts, app: App.tsx) tạo client
 * rồi gọi setSupabase(); không gọi ⇒ chế độ demo (dữ liệu mẫu, lưu cục bộ).
 * Module này không đọc import.meta / process.env để app di động gộp được.
 */
/**
 * Schema chứa dữ liệu Đi Chùa trên máy chủ. Đi Chùa chạy chung project nam-core với các app khác,
 * mỗi app một schema riêng (triển khai bằng scripts/namcore-sql.mjs). Truyền vào createClient({ db: { schema } }).
 */
export const DB_SCHEMA = 'dichua';
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- schema dichua, không sinh kiểu
type Client = SupabaseClient<any, any, any>;
export let supabase: Client | null = null;
export let isDemo = true;

export function setSupabase(client: Client | null): void {
  supabase = client;
  isDemo = !client;
}
