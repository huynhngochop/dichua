-- Đi Chùa chạy chung project Supabase với nhiều app (nam-core, Singapore).
-- Tài khoản đăng nhập Supabase (auth.users) dùng chung giữa các app; người dùng CỦA ĐI CHÙA là người có dòng
-- core.app_users (user_id, app_id = 'dichua'). Dữ liệu Đi Chùa nằm riêng trong schema dichua
-- (scripts/namcore-sql.mjs đổi public. -> dichua. khi triển khai), mọi bảng khoá theo user_id + RLS.
-- Chạy được cả trên project riêng: core.apps chỉ có 'dichua' thì mọi người đăng ký đều là người dùng Đi Chùa.

create schema if not exists core;
create table if not exists core.apps (
  id         text primary key,
  name       text not null,
  created_at timestamptz not null default now()
);
insert into core.apps (id, name) values ('dichua', 'Đi Chùa') on conflict (id) do nothing;

create table if not exists core.app_users (
  user_id    uuid not null references auth.users(id) on delete cascade,
  app_id     text not null references core.apps(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, app_id)
);
create index if not exists app_users_app_idx on core.app_users (app_id, created_at desc);
alter table core.app_users enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'core' and tablename = 'app_users' and policyname = 'app_users: xem của mình') then
    create policy "app_users: xem của mình" on core.app_users for select to authenticated using (user_id = auth.uid());
  end if;
end $$;
grant usage on schema core to authenticated;
grant select on core.app_users to authenticated;

-- Ghi danh 1 người vào Đi Chùa: dòng app_users + hồ sơ Đi Chùa (không đụng dữ liệu app khác)
create or replace function public.join_app(p_uid uuid, p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into core.app_users (user_id, app_id) values (p_uid, 'dichua') on conflict do nothing;
  insert into public.profiles (id, display_name)
  values (p_uid, coalesce(nullif(left(trim(p_name), 40), ''), 'Phật tử'))
  on conflict (id) do nothing;
end $$;
revoke all on function public.join_app(uuid, text) from public;

-- Đăng ký mới: chỉ ghi danh khi đăng ký TỪ app Đi Chùa (metadata app = 'dichua'),
-- hoặc khi project chỉ phục vụ mình Đi Chùa. Người đăng ký app khác không bị tạo hồ sơ Đi Chùa.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.raw_user_meta_data->>'app', '') = 'dichua'
     or not exists (select 1 from core.apps where id <> 'dichua') then
    perform public.join_app(
      new.id,
      coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), nullif(split_part(coalesce(new.email, ''), '@', 1), ''))
    );
  end if;
  return new;
end $$;

-- Người đã có tài khoản (từ app khác, hoặc đăng nhập Google) mở Đi Chùa lần đầu: app gọi sau khi đăng nhập
create or replace function public.register_member()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid  uuid := auth.uid();
  v_name text;
begin
  if v_uid is null then raise exception 'Cần đăng nhập' using errcode = '28000'; end if;
  select coalesce(nullif(raw_user_meta_data->>'full_name', ''), nullif(split_part(coalesce(email, ''), '@', 1), ''))
    into v_name from auth.users where id = v_uid;
  perform public.join_app(v_uid, v_name);
  return jsonb_build_object('app', 'dichua', 'member', true);
end $$;
revoke all on function public.register_member() from public;
grant execute on function public.register_member() to authenticated;
