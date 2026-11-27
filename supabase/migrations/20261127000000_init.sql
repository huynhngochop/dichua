-- Đi Chùa Online — schema khởi tạo
-- Chạy bằng: supabase db push  (hoặc dán vào SQL Editor)

create extension if not exists pgcrypto;

-- ───────────────────────── Tông phái ─────────────────────────
create table public.sects (
  id           text primary key,              -- slug: bac-tong, nam-tong, ...
  name         text not null,
  short_desc   text not null default '',
  description  text not null default '',
  style        text not null,                 -- khóa kiểu kiến trúc trong src/three/styles
  sort_order   int  not null default 0,
  created_at   timestamptz not null default now()
);

-- ───────────────────────── Chùa ─────────────────────────
create table public.temples (
  id              uuid primary key default gen_random_uuid(),
  sect_id         text not null references public.sects(id) on delete restrict,
  slug            text not null unique,
  name            text not null,
  province        text not null default '',
  description     text not null default '',
  size            smallint not null default 2 check (size between 1 and 3), -- 1 tiểu, 2 trung, 3 đại
  map_x           real not null default 0 check (map_x between -1 and 1),
  map_y           real not null default 0 check (map_y between -1 and 1),
  style_overrides jsonb not null default '{}'::jsonb,   -- ghi đè bảng màu / số gian / tầng mái
  visit_count     bigint not null default 0,
  is_published    boolean not null default true,
  created_at      timestamptz not null default now()
);
create index temples_sect_idx   on public.temples (sect_id) where is_published;
create index temples_visits_idx on public.temples (visit_count desc) where is_published;

-- ───────────────────────── Hồ sơ người dùng ─────────────────────────
create table public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Phật tử',
  created_at   timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data->>'full_name', ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Phật tử'
    )
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────────────────── Lượt viếng ─────────────────────────
create table public.visits (
  id         bigint generated always as identity primary key,
  temple_id  uuid not null references public.temples(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index visits_dedupe_idx on public.visits (user_id, temple_id, created_at desc);

-- Ghi 1 lượt viếng; mỗi người chỉ được tính 1 lượt / chùa / 30 phút.
create or replace function public.record_visit(p_temple_id uuid)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_count bigint;
begin
  if v_uid is null then
    select visit_count into v_count from temples where id = p_temple_id;
    return coalesce(v_count, 0);
  end if;

  if not exists (
    select 1 from visits
    where user_id = v_uid and temple_id = p_temple_id
      and created_at > now() - interval '30 minutes'
  ) then
    insert into visits (temple_id, user_id) values (p_temple_id, v_uid);
    update temples set visit_count = visit_count + 1
      where id = p_temple_id
      returning visit_count into v_count;
  else
    select visit_count into v_count from temples where id = p_temple_id;
  end if;
  return coalesce(v_count, 0);
end $$;

-- ───────────────────────── Cúng dường (thắp hương, dâng hoa, ...) ─────────────────────────
create type public.offering_kind as enum ('incense', 'flower', 'fruit', 'lamp', 'bell');

create table public.offerings (
  id         bigint generated always as identity primary key,
  temple_id  uuid not null references public.temples(id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind       public.offering_kind not null,
  created_at timestamptz not null default now()
);
create index offerings_temple_idx on public.offerings (temple_id, created_at desc);

-- Chống spam: tối đa 1 lần / loại / 10 giây cho mỗi người.
create or replace function public.offerings_rate_limit()
returns trigger language plpgsql as $$
begin
  if exists (
    select 1 from public.offerings
    where user_id = new.user_id and kind = new.kind
      and created_at > now() - interval '10 seconds'
  ) then
    raise exception 'Xin chậm lại một chút' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger offerings_rate_limit before insert on public.offerings
  for each row execute function public.offerings_rate_limit();

-- ───────────────────────── Lời nguyện ─────────────────────────
create table public.prayers (
  id           bigint generated always as identity primary key,
  temple_id    uuid not null references public.temples(id) on delete cascade,
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  display_name text not null default 'Phật tử' check (char_length(display_name) <= 40),
  content      text not null check (char_length(content) between 1 and 280),
  is_public    boolean not null default true,
  created_at   timestamptz not null default now()
);
create index prayers_temple_idx on public.prayers (temple_id, created_at desc) where is_public;

-- ───────────────────────── Thống kê nhanh cho 1 chùa ─────────────────────────
create or replace function public.temple_stats(p_temple_id uuid)
returns table (visits bigint, incense_today bigint, offerings_today bigint)
language sql stable security definer set search_path = public as $$
  select
    (select visit_count from temples where id = p_temple_id),
    (select count(*) from offerings where temple_id = p_temple_id and kind = 'incense'
       and created_at >= date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh'),
    (select count(*) from offerings where temple_id = p_temple_id
       and created_at >= date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh');
$$;

-- ───────────────────────── RLS ─────────────────────────
alter table public.sects     enable row level security;
alter table public.temples   enable row level security;
alter table public.profiles  enable row level security;
alter table public.visits    enable row level security;
alter table public.offerings enable row level security;
alter table public.prayers   enable row level security;

create policy "sects: ai cũng xem" on public.sects for select using (true);
create policy "temples: xem chùa đã công bố" on public.temples for select using (is_published);

create policy "profiles: xem của mình" on public.profiles for select using (id = auth.uid());
create policy "profiles: sửa của mình" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- visits: không truy cập trực tiếp, chỉ qua record_visit()

create policy "offerings: xem" on public.offerings for select using (true);
create policy "offerings: thêm của mình" on public.offerings for insert to authenticated
  with check (user_id = auth.uid());

create policy "prayers: xem công khai hoặc của mình" on public.prayers for select
  using (is_public or user_id = auth.uid());
create policy "prayers: thêm của mình" on public.prayers for insert to authenticated
  with check (user_id = auth.uid());
create policy "prayers: xoá của mình" on public.prayers for delete to authenticated
  using (user_id = auth.uid());

-- Chỉ cấp quyền tối thiểu
revoke all on public.visits from anon, authenticated;
revoke execute on function public.record_visit(uuid) from public;
grant  execute on function public.record_visit(uuid) to anon, authenticated;
grant  execute on function public.temple_stats(uuid) to anon, authenticated;

-- ───────────────────────── Realtime ─────────────────────────
alter publication supabase_realtime add table public.offerings;
alter publication supabase_realtime add table public.prayers;
