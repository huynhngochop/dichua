-- Nhiệm vụ hằng ngày + chuỗi ngày. Thưởng do server quyết, mỗi nhiệm vụ 1 lần / ngày (giờ Việt Nam).
-- Nhiệm vụ kiểm chứng được (viếng, hương, lễ vật, phước sương) phải có dữ liệu thật trong ngày.
-- Bảng thưởng khớp src/data/quests.ts (tests/quests.test.ts kiểm tra).

alter table public.wallet_tx drop constraint if exists wallet_tx_reason_check;
alter table public.wallet_tx add constraint wallet_tx_reason_check check (reason in ('welcome', 'daily', 'buy', 'donate', 'quest', 'streak'));

create table public.quest_claims (
  user_id uuid not null references auth.users(id) on delete cascade,
  quest   text not null,
  day     date not null,
  reward  int  not null,
  primary key (user_id, quest, day)
);

create table public.streaks (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  current  int  not null default 0,
  best     int  not null default 0,
  last_day date
);

alter table public.quest_claims enable row level security;
alter table public.streaks      enable row level security;
create policy "quest_claims: xem của mình" on public.quest_claims for select using (user_id = auth.uid());
create policy "streaks: xem của mình" on public.streaks for select using (user_id = auth.uid());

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
    when 'chant' then 30 when 'meditate' then 30 when 'sweep' then 25 end;
  if v_reward is null then raise exception 'Nhiệm vụ không tồn tại'; end if;

  v_done := case p_quest
    when 'visit'   then exists (select 1 from visits where user_id = v_uid and created_at >= v_start)
    when 'incense' then exists (select 1 from offerings where user_id = v_uid and kind = 'incense' and created_at >= v_start)
    when 'offer'   then exists (select 1 from offerings where user_id = v_uid and kind in ('flower', 'fruit', 'lamp') and created_at >= v_start)
    when 'donate'  then exists (select 1 from donations where user_id = v_uid and created_at >= v_start)
    else true end;
  if not v_done then raise exception 'Bạn chưa làm nhiệm vụ này hôm nay'; end if;

  insert into quest_claims (user_id, quest, day, reward) values (v_uid, p_quest, v_today, v_reward)
    on conflict do nothing;
  if not found then raise exception 'Bạn đã nhận thưởng nhiệm vụ này hôm nay'; end if;

  insert into wallets (user_id, balance) values (v_uid, 0) on conflict (user_id) do nothing;

  -- Chuỗi ngày: tính ở nhiệm vụ đầu tiên trong ngày
  insert into streaks (user_id) values (v_uid) on conflict (user_id) do nothing;
  select * into v_s from streaks where user_id = v_uid for update;
  if v_s.last_day is distinct from v_today then
    v_s.current := case when v_s.last_day = v_today - 1 then v_s.current + 1 else 1 end;
    v_s.best := greatest(v_s.best, v_s.current);
    update streaks set current = v_s.current, best = v_s.best, last_day = v_today where user_id = v_uid;
    v_bonus := case when v_s.current % 30 = 0 then 100 when v_s.current % 7 = 0 then 50 when v_s.current % 3 = 0 then 20 else 0 end;
  end if;

  update wallets set balance = balance + v_reward + v_bonus where user_id = v_uid returning balance into v_bal;
  insert into wallet_tx (user_id, amount, reason) values (v_uid, v_reward, 'quest');
  if v_bonus > 0 then insert into wallet_tx (user_id, amount, reason) values (v_uid, v_bonus, 'streak'); end if;

  return jsonb_build_object('balance', v_bal, 'reward', v_reward, 'bonus', v_bonus, 'streak', v_s.current, 'best', v_s.best);
end $$;

revoke execute on function public.claim_quest(text) from public, anon;
grant execute on function public.claim_quest(text) to authenticated;
