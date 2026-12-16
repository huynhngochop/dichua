-- Thương mại hoá giai đoạn 1–2 + xử lý rủi ro (xem bản review "Đi Chùa — Review toàn diện & lộ trình thương mại hoá").
-- 1. Ngừng bán vàng mã (Giáo hội khuyến cáo bỏ đốt vàng mã ở chùa) ⇒ hoàn Liên Hoa; sớ dâng ở án dâng sớ.
-- 2. Cấu hình từ xa app_config (bật/tắt tính năng không cần cập nhật app; mặc định an toàn pháp lý).
-- 3. Đo lường: app_events + RPC log_events (ẩn danh theo máy, giới hạn mỗi ngày) + view giữ chân D1/D7/D30.
-- 4. Nhiệm vụ: kho 10 việc, nhận tối đa 3 / ngày; chuỗi ngày mềm (lỡ 1 ngày vẫn giữ) + mốc 108; nhiệm vụ tuần.
-- 5. Quảng cáo có thưởng: tối đa N lần / ngày (N trong app_config), mỗi lần +10.
-- 6. Sao lưu tiến độ trên máy (sổ công đức, hộ chiếu, am thất…) lên mây theo tài khoản.
-- 7. Loại vật phẩm 'decor' (đồ bày am thất).
-- Bảng thưởng khớp src/data/quests.ts (tests/quests.test.ts kiểm tra).

-- ───── 1. Lý do giao dịch + vàng mã ─────
alter table public.wallet_tx drop constraint if exists wallet_tx_reason_check;
alter table public.wallet_tx add constraint wallet_tx_reason_check
  check (reason in ('welcome', 'daily', 'buy', 'donate', 'quest', 'streak', 'refund', 'weekly', 'ad'));

alter table public.shop_items drop constraint if exists shop_items_category_check;
alter table public.shop_items add constraint shop_items_category_check
  check (category in ('beads', 'bracelet', 'flower', 'fruit', 'lamp', 'outfit', 'votive', 'decor'));

update public.shop_items set active = false where id = 'vang-ma';
with r as (
  select user_id, qty * 6 as amt from public.inventory where item_id = 'vang-ma' and qty > 0
), w as (
  update public.wallets set balance = balance + r.amt from r where wallets.user_id = r.user_id returning wallets.user_id, r.amt
)
insert into public.wallet_tx (user_id, amount, reason, item_id) select user_id, amt, 'refund', 'vang-ma' from w;
delete from public.inventory where item_id = 'vang-ma';

-- ───── 2. Cấu hình từ xa ─────
create table public.app_config (
  key        text primary key,
  value      jsonb not null,
  note       text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.app_config enable row level security;
create policy "app_config: ai cũng đọc" on public.app_config for select using (true);
insert into public.app_config (key, value, note) values
  ('publicPrayers', 'false', 'Lời nguyện công khai. Bật khi có ý kiến luật sư / giấy phép G1 (Nghị định 147/2024).'),
  ('livePeers', 'false', 'Thấy người chơi thật khác trong chùa (realtime). Bật khi có giấy phép G1.'),
  ('breakMinutes', '60', 'Nhắc nghỉ sau ngần này phút chơi liên tục (0 = tắt).'),
  ('rewardedPerDay', '5', 'Số lần xem quảng cáo có thưởng tối đa mỗi ngày.'),
  ('disabledEvents', '[]', 'Sự kiện mùa lễ tắt gấp (id trong src/data/events.ts).');

-- ───── 3. Đo lường ─────
create table public.app_events (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  device      text not null,
  user_id     uuid,
  name        text not null,
  props       jsonb not null default '{}',
  app_version text not null default ''
);
create index app_events_name_at_idx on public.app_events (name, at);
create index app_events_device_at_idx on public.app_events (device, at);
alter table public.app_events enable row level security; -- không policy: chỉ RPC ghi, chỉ quản trị đọc

create or replace function public.log_events(p_device text, p_version text, p_events jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_today timestamptz := ((now() at time zone 'Asia/Ho_Chi_Minh')::date::timestamp at time zone 'Asia/Ho_Chi_Minh');
  v_used  int;
  v_n     int := 0;
  e       jsonb;
  v_at    timestamptz;
begin
  if p_device is null or length(p_device) not between 8 and 64 then raise exception 'Mã máy không hợp lệ'; end if;
  if jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 50 then raise exception 'Quá nhiều sự kiện'; end if;
  select count(*) into v_used from app_events where device = p_device and at >= v_today;
  for e in select * from jsonb_array_elements(p_events) loop
    exit when v_used + v_n >= 1000; -- tối đa 1000 sự kiện / máy / ngày
    continue when coalesce(e->>'name', '') !~ '^[a-z0-9_]{1,40}$';
    continue when octet_length(coalesce(e->'props', '{}')::text) > 2000;
    begin
      v_at := least(now(), greatest(now() - interval '7 days', coalesce((e->>'at')::timestamptz, now())));
    exception when others then
      v_at := now();
    end;
    insert into app_events (at, device, user_id, name, props, app_version)
      values (v_at, p_device, auth.uid(), e->>'name', coalesce(e->'props', '{}'), left(coalesce(p_version, ''), 20));
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
revoke execute on function public.log_events(text, text, jsonb) from public;
grant execute on function public.log_events(text, text, jsonb) to anon, authenticated;

-- Giữ chân theo nhóm ngày cài (giờ Việt Nam): máy có mở app lại đúng ngày thứ 1 / 7 / 30.
create view public.stats_retention with (security_invoker = true) as
with opens as (
  select device, (at at time zone 'Asia/Ho_Chi_Minh')::date as day from public.app_events where name = 'app_open' group by 1, 2
), first as (
  select device, min(day) as d0 from opens group by 1
)
select f.d0 as cohort,
       count(*) as devices,
       round(100.0 * count(*) filter (where exists (select 1 from opens o where o.device = f.device and o.day = f.d0 + 1)) / count(*), 1) as d1,
       round(100.0 * count(*) filter (where exists (select 1 from opens o where o.device = f.device and o.day = f.d0 + 7)) / count(*), 1) as d7,
       round(100.0 * count(*) filter (where exists (select 1 from opens o where o.device = f.device and o.day = f.d0 + 30)) / count(*), 1) as d30
from first f group by 1 order by 1 desc;
revoke all on public.stats_retention from anon, authenticated;

-- Phễu lần viếng đầu: mở app → vào chùa → thắp hương → thỉnh chuông → tùy hỷ.
create view public.stats_first_visit with (security_invoker = true) as
select name, count(distinct device) as devices
from public.app_events
where name in ('app_open', 'onboard_start', 'temple_ready', 'onboard_incense', 'onboard_bell', 'onboard_done')
group by 1;
revoke all on public.stats_first_visit from anon, authenticated;

-- ───── 4. Nhiệm vụ ngày (kho 10, tối đa 3 / ngày) + chuỗi ngày mềm ─────
create or replace function public.claim_quest(p_quest text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid    uuid := auth.uid();
  v_today  date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_start  timestamptz := (v_today::timestamp at time zone 'Asia/Ho_Chi_Minh');
  v_reward int;
  v_done   boolean;
  v_s      streaks%rowtype;
  v_bonus  int := 0;
  v_bal    bigint;
begin
  if v_uid is null then raise exception 'Cần đăng nhập' using errcode = '28000'; end if;
  v_reward := case p_quest
    when 'visit' then 20 when 'incense' then 15 when 'offer' then 20 when 'donate' then 15
    when 'chant' then 30 when 'meditate' then 30 when 'sweep' then 25
    when 'bell' then 15 when 'petition' then 20 when 'teaching' then 15 end;
  if v_reward is null then raise exception 'Nhiệm vụ không tồn tại'; end if;
  if (select count(*) from quest_claims where user_id = v_uid and day = v_today) >= 3 then
    raise exception 'Mỗi ngày nhận tối đa 3 nhiệm vụ';
  end if;

  v_done := case p_quest
    when 'visit'    then exists (select 1 from visits where user_id = v_uid and created_at >= v_start)
    when 'incense'  then exists (select 1 from offerings where user_id = v_uid and kind = 'incense' and created_at >= v_start)
    when 'offer'    then exists (select 1 from offerings where user_id = v_uid and kind in ('flower', 'fruit', 'lamp') and created_at >= v_start)
    when 'donate'   then exists (select 1 from donations where user_id = v_uid and created_at >= v_start)
    when 'bell'     then exists (select 1 from offerings where user_id = v_uid and kind = 'bell' and created_at >= v_start)
    when 'petition' then exists (select 1 from offerings where user_id = v_uid and kind = 'votive' and created_at >= v_start)
    else true end;
  if not v_done then raise exception 'Bạn chưa làm nhiệm vụ này hôm nay'; end if;

  insert into quest_claims (user_id, quest, day, reward) values (v_uid, p_quest, v_today, v_reward)
    on conflict do nothing;
  if not found then raise exception 'Bạn đã nhận thưởng nhiệm vụ này hôm nay'; end if;

  insert into wallets (user_id, balance) values (v_uid, 0) on conflict (user_id) do nothing;

  -- Chuỗi ngày mềm: lần cuối cách hôm nay ≤ 2 ngày (lỡ 1 ngày) vẫn nối tiếp
  insert into streaks (user_id) values (v_uid) on conflict (user_id) do nothing;
  select * into v_s from streaks where user_id = v_uid for update;
  if v_s.last_day is distinct from v_today then
    v_s.current := case when v_s.last_day >= v_today - 2 then v_s.current + 1 else 1 end;
    v_s.best := greatest(v_s.best, v_s.current);
    update streaks set current = v_s.current, best = v_s.best, last_day = v_today where user_id = v_uid;
    v_bonus := case when v_s.current % 108 = 0 then 300 when v_s.current % 30 = 0 then 100
                    when v_s.current % 7 = 0 then 50 when v_s.current % 3 = 0 then 20 else 0 end;
  end if;

  update wallets set balance = balance + v_reward + v_bonus where user_id = v_uid returning balance into v_bal;
  insert into wallet_tx (user_id, amount, reason) values (v_uid, v_reward, 'quest');
  if v_bonus > 0 then insert into wallet_tx (user_id, amount, reason) values (v_uid, v_bonus, 'streak'); end if;

  return jsonb_build_object('balance', v_bal, 'reward', v_reward, 'bonus', v_bonus, 'streak', v_s.current, 'best', v_s.best);
end $$;

-- ───── 4b. Nhiệm vụ tuần (từ thứ Hai, giờ Việt Nam) ─────
create table public.weekly_claims (
  user_id uuid not null references auth.users(id) on delete cascade,
  quest   text not null,
  week    date not null,
  reward  int  not null,
  primary key (user_id, quest, week)
);
alter table public.weekly_claims enable row level security;
create policy "weekly_claims: xem của mình" on public.weekly_claims for select using (user_id = auth.uid());

create or replace function public.weekly_progress()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_week  date := v_today - ((extract(isodow from v_today)::int) - 1);
  v_start timestamptz := (v_week::timestamp at time zone 'Asia/Ho_Chi_Minh');
begin
  if v_uid is null then raise exception 'Cần đăng nhập' using errcode = '28000'; end if;
  return jsonb_build_object(
    'week', v_week,
    'claimed', (select coalesce(jsonb_agg(quest), '[]') from weekly_claims where user_id = v_uid and week = v_week),
    'progress', jsonb_build_object(
      'w-temples', (select count(distinct temple_id) from visits where user_id = v_uid and created_at >= v_start),
      'w-days', (select count(distinct day) from quest_claims where user_id = v_uid and day >= v_week),
      'w-meditate', (select count(*) from quest_claims where user_id = v_uid and quest = 'meditate' and day >= v_week)));
end $$;

create or replace function public.claim_weekly(p_quest text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid    uuid := auth.uid();
  v_p      jsonb;
  v_goal   int;
  v_reward int;
  v_week   date;
  v_bal    bigint;
begin
  if v_uid is null then raise exception 'Cần đăng nhập' using errcode = '28000'; end if;
  v_reward := case p_quest when 'w-temples' then 80 when 'w-days' then 100 when 'w-meditate' then 80 end;
  v_goal := case p_quest when 'w-temples' then 3 when 'w-days' then 5 when 'w-meditate' then 3 end;
  if v_reward is null then raise exception 'Nhiệm vụ không tồn tại'; end if;
  v_p := public.weekly_progress();
  v_week := (v_p->>'week')::date;
  if coalesce((v_p->'progress'->>p_quest)::int, 0) < v_goal then raise exception 'Chưa hoàn thành nhiệm vụ tuần'; end if;
  insert into weekly_claims (user_id, quest, week, reward) values (v_uid, p_quest, v_week, v_reward) on conflict do nothing;
  if not found then raise exception 'Bạn đã nhận thưởng nhiệm vụ tuần này'; end if;
  insert into wallets (user_id, balance) values (v_uid, 0) on conflict (user_id) do nothing;
  update wallets set balance = balance + v_reward where user_id = v_uid returning balance into v_bal;
  insert into wallet_tx (user_id, amount, reason) values (v_uid, v_reward, 'weekly');
  return jsonb_build_object('balance', v_bal, 'reward', v_reward);
end $$;
revoke execute on function public.weekly_progress() from public, anon;
revoke execute on function public.claim_weekly(text) from public, anon;
grant execute on function public.weekly_progress() to authenticated;
grant execute on function public.claim_weekly(text) to authenticated;

-- ───── 5. Quảng cáo có thưởng ─────
create table public.ad_rewards (
  user_id uuid not null references auth.users(id) on delete cascade,
  day     date not null,
  n       int  not null default 0,
  primary key (user_id, day)
);
alter table public.ad_rewards enable row level security;
create policy "ad_rewards: xem của mình" on public.ad_rewards for select using (user_id = auth.uid());

create or replace function public.claim_ad_reward()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_limit int := coalesce((select (value)::text::int from app_config where key = 'rewardedPerDay'), 5);
  v_n     int;
  v_bal   bigint;
begin
  if v_uid is null then raise exception 'Cần đăng nhập' using errcode = '28000'; end if;
  insert into ad_rewards (user_id, day, n) values (v_uid, v_today, 0) on conflict do nothing;
  update ad_rewards set n = n + 1 where user_id = v_uid and day = v_today and n < v_limit returning n into v_n;
  if v_n is null then raise exception 'Hôm nay đã nhận đủ quà xem quảng cáo'; end if;
  insert into wallets (user_id, balance) values (v_uid, 0) on conflict (user_id) do nothing;
  update wallets set balance = balance + 10 where user_id = v_uid returning balance into v_bal;
  insert into wallet_tx (user_id, amount, reason) values (v_uid, 10, 'ad');
  return jsonb_build_object('balance', v_bal, 'left', v_limit - v_n);
end $$;
revoke execute on function public.claim_ad_reward() from public, anon;
grant execute on function public.claim_ad_reward() to authenticated;

-- ───── 6. Sao lưu tiến độ ─────
create table public.saves (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  constraint saves_size check (octet_length(data::text) < 262144)
);
alter table public.saves enable row level security;
create policy "saves: xem của mình" on public.saves for select using (user_id = auth.uid());
create policy "saves: ghi của mình" on public.saves for insert to authenticated with check (user_id = auth.uid());
create policy "saves: sửa của mình" on public.saves for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
