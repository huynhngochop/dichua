-- Đi Chùa — ví Liên Hoa (tiền ảo), cửa hàng vật phẩm, túi đồ, nhân vật, thùng phước sương.
-- Mọi thay đổi số dư đi qua RPC security definer (khoá dòng ví) ⇒ không âm ví, không trừ 2 lần.

-- ───── Danh mục vật phẩm (sinh từ src/data/catalog.ts → supabase/seed_shop.sql) ─────
create table public.shop_items (
  id          text primary key,
  category    text not null check (category in ('beads', 'bracelet', 'flower', 'fruit', 'lamp', 'outfit')),
  name        text not null,
  description text not null default '',
  price       int  not null check (price >= 0),
  color       int  not null default 16777215,
  consumable  boolean not null default false,
  is_free     boolean not null default false,
  sect_id     text references public.sects(id) on delete set null,
  sort        int  not null default 0,
  active      boolean not null default true
);

-- ───── Ví & sổ giao dịch ─────
create table public.wallets (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  balance    bigint not null default 0 check (balance >= 0),
  last_daily date,
  created_at timestamptz not null default now()
);

create table public.wallet_tx (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  amount     int  not null,
  reason     text not null check (reason in ('welcome', 'daily', 'buy', 'donate')),
  item_id    text references public.shop_items(id) on delete set null,
  temple_id  uuid references public.temples(id) on delete set null,
  created_at timestamptz not null default now()
);
create index wallet_tx_user_idx on public.wallet_tx (user_id, created_at desc);

-- ───── Túi đồ & nhân vật ─────
create table public.inventory (
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null references public.shop_items(id) on delete cascade,
  qty     int  not null default 0 check (qty >= 0),
  primary key (user_id, item_id)
);

create table public.avatars (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null check (pg_column_size(data) < 2048),
  updated_at timestamptz not null default now()
);

-- ───── Thùng phước sương ─────
alter table public.temples add column if not exists donation_total bigint not null default 0;

create table public.donations (
  id         bigint generated always as identity primary key,
  temple_id  uuid not null references public.temples(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  amount     int  not null check (amount between 1 and 10000),
  created_at timestamptz not null default now()
);
create index donations_temple_idx on public.donations (temple_id, created_at desc);

-- ───── RPC ─────

-- Tạo ví (tặng quà chào mừng) và nhận quà hằng ngày theo giờ Việt Nam.
create or replace function public.claim_daily()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_w     wallets%rowtype;
  v_gift  int := 0;
begin
  if v_uid is null then raise exception 'Cần đăng nhập' using errcode = '28000'; end if;
  insert into wallets (user_id, balance) values (v_uid, 300) on conflict (user_id) do nothing;
  if found then
    insert into wallet_tx (user_id, amount, reason) values (v_uid, 300, 'welcome');
  end if;
  select * into v_w from wallets where user_id = v_uid for update;
  if v_w.last_daily is distinct from v_today then
    v_gift := 100;
    update wallets set balance = balance + v_gift, last_daily = v_today where user_id = v_uid returning * into v_w;
    insert into wallet_tx (user_id, amount, reason) values (v_uid, v_gift, 'daily');
  end if;
  return jsonb_build_object('balance', v_w.balance, 'gift', v_gift);
end $$;

-- Mua vật phẩm. Đồ mặc/đeo chỉ mua 1 lần; đồ dâng cúng mua tối đa 20 / lần.
create or replace function public.buy_item(p_item text, p_qty int default 1)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid  uuid := auth.uid();
  v_item shop_items%rowtype;
  v_qty  int := greatest(1, least(coalesce(p_qty, 1), 20));
  v_cost bigint;
  v_bal  bigint;
begin
  if v_uid is null then raise exception 'Cần đăng nhập' using errcode = '28000'; end if;
  select * into v_item from shop_items where id = p_item and active;
  if not found then raise exception 'Vật phẩm không tồn tại' using errcode = 'P0002'; end if;
  if not v_item.consumable then
    v_qty := 1;
    if v_item.is_free or exists (select 1 from inventory where user_id = v_uid and item_id = p_item and qty > 0) then
      raise exception 'Bạn đã có vật phẩm này' using errcode = 'P0001';
    end if;
  end if;
  v_cost := v_item.price::bigint * v_qty;
  perform 1 from wallets where user_id = v_uid for update;
  if not found then raise exception 'Hãy nhận quà Liên Hoa trước' using errcode = 'P0001'; end if;
  update wallets set balance = balance - v_cost where user_id = v_uid and balance >= v_cost returning balance into v_bal;
  if not found then raise exception 'Không đủ điểm Liên Hoa' using errcode = 'P0001'; end if;
  insert into inventory (user_id, item_id, qty) values (v_uid, p_item, v_qty)
    on conflict (user_id, item_id) do update set qty = inventory.qty + excluded.qty;
  insert into wallet_tx (user_id, amount, reason, item_id) values (v_uid, -v_cost, 'buy', p_item);
  return jsonb_build_object('balance', v_bal, 'qty', (select qty from inventory where user_id = v_uid and item_id = p_item));
end $$;

-- Dâng 1 vật phẩm (hoa / quả / đèn) lên bàn thờ của 1 chùa.
create or replace function public.use_item(p_item text, p_temple uuid)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_uid  uuid := auth.uid();
  v_cat  text;
  v_left int;
begin
  if v_uid is null then raise exception 'Cần đăng nhập' using errcode = '28000'; end if;
  select category into v_cat from shop_items where id = p_item and consumable;
  if v_cat is null then raise exception 'Vật phẩm này không dâng được' using errcode = 'P0001'; end if;
  update inventory set qty = qty - 1 where user_id = v_uid and item_id = p_item and qty > 0 returning qty into v_left;
  if not found then raise exception 'Bạn chưa có vật phẩm này' using errcode = 'P0001'; end if;
  insert into offerings (temple_id, user_id, kind) values (p_temple, v_uid, v_cat::offering_kind);
  return v_left;
end $$;

-- Bỏ thùng phước sương.
create or replace function public.donate(p_temple uuid, p_amount int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_bal   bigint;
  v_total bigint;
begin
  if v_uid is null then raise exception 'Cần đăng nhập' using errcode = '28000'; end if;
  if p_amount is null or p_amount < 1 or p_amount > 10000 then raise exception 'Số điểm không hợp lệ' using errcode = 'P0001'; end if;
  if not exists (select 1 from temples where id = p_temple and is_published) then raise exception 'Không tìm thấy chùa' using errcode = 'P0002'; end if;
  perform 1 from wallets where user_id = v_uid for update;
  update wallets set balance = balance - p_amount where user_id = v_uid and balance >= p_amount returning balance into v_bal;
  if not found then raise exception 'Không đủ điểm Liên Hoa' using errcode = 'P0001'; end if;
  insert into donations (temple_id, user_id, amount) values (p_temple, v_uid, p_amount);
  update temples set donation_total = donation_total + p_amount where id = p_temple returning donation_total into v_total;
  insert into wallet_tx (user_id, amount, reason, temple_id) values (v_uid, -p_amount, 'donate', p_temple);
  return jsonb_build_object('balance', v_bal, 'total', v_total);
end $$;

-- Lưu nhân vật: chỉ được mặc/đeo đồ miễn phí hoặc đồ đã mua.
create or replace function public.save_avatar(p_data jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  k text;
  v_id text;
begin
  if v_uid is null then raise exception 'Cần đăng nhập' using errcode = '28000'; end if;
  foreach k in array array['outfit', 'beads', 'bracelet'] loop
    v_id := p_data->>k;
    if v_id is not null and not exists (
      select 1 from shop_items s where s.id = v_id and (s.is_free or exists (select 1 from inventory i where i.user_id = v_uid and i.item_id = v_id and i.qty > 0))
    ) then
      raise exception 'Bạn chưa sở hữu %', v_id using errcode = 'P0001';
    end if;
  end loop;
  insert into avatars (user_id, data, updated_at) values (v_uid, p_data, now())
    on conflict (user_id) do update set data = excluded.data, updated_at = now();
end $$;

-- ───── RLS ─────
alter table public.shop_items enable row level security;
alter table public.wallets    enable row level security;
alter table public.wallet_tx  enable row level security;
alter table public.inventory  enable row level security;
alter table public.avatars    enable row level security;
alter table public.donations  enable row level security;

create policy "shop_items: xem đồ đang bán" on public.shop_items for select using (active);
create policy "wallets: xem ví của mình" on public.wallets for select using (user_id = auth.uid());
create policy "wallet_tx: xem giao dịch của mình" on public.wallet_tx for select using (user_id = auth.uid());
create policy "inventory: xem túi đồ của mình" on public.inventory for select using (user_id = auth.uid());
create policy "avatars: xem của mình" on public.avatars for select using (user_id = auth.uid());
create policy "donations: ai cũng xem" on public.donations for select using (true);
-- Không có policy insert/update/delete: chỉ RPC ở trên được ghi.

revoke execute on function public.claim_daily(), public.buy_item(text, int), public.use_item(text, uuid), public.donate(uuid, int), public.save_avatar(jsonb) from public, anon;
grant execute on function public.claim_daily(), public.buy_item(text, int), public.use_item(text, uuid), public.donate(uuid, int), public.save_avatar(jsonb) to authenticated;

alter publication supabase_realtime add table public.donations;
