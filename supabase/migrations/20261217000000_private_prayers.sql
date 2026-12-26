-- Lời nguyện luôn riêng tư (tránh rủi ro pháp lý khi người lạ đọc / đăng nội dung cho nhau).
-- Chặn ở cơ sở dữ liệu, không phụ thuộc app: chỉ chủ lời nguyện đọc được, không thể ghi công khai,
-- không phát realtime cho người khác. Bỏ hẳn cờ từ xa publicPrayers.

update public.prayers set is_public = false where is_public;
alter table public.prayers alter column is_public set default false;
alter table public.prayers add constraint prayers_private check (not is_public);

drop index if exists public.prayers_temple_idx;
create index if not exists prayers_owner_idx on public.prayers (user_id, temple_id, created_at desc);

drop policy if exists "prayers: xem công khai hoặc của mình" on public.prayers;
create policy "prayers: chỉ xem của mình" on public.prayers for select to authenticated
  using (user_id = auth.uid());
revoke select on public.prayers from anon;

do $$
begin
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'prayers') then
    alter publication supabase_realtime drop table public.prayers;
  end if;
end $$;

delete from public.app_config where key = 'publicPrayers';
