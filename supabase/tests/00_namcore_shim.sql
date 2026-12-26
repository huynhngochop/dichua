-- Thêm phần nam-core cần cho bản triển khai schema dichua (chạy sau 00_supabase_shim.sql).
do $$ begin create role service_role nologin; exception when duplicate_object then null; end $$;
create schema extensions;
