-- Cân lại kinh tế cho bản 1.0: quà mỗi ngày 100 -> 35 (Liên Hoa chủ yếu đến từ việc lành).
-- Phải khớp DAILY_GIFT trong src/data/catalog.ts (tests/shop.test.ts kiểm tra).
-- Giá đồ am thất tăng ~3,5 lần nằm trong seed_shop.sql (chạy lại seed sau migration này).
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
    v_gift := 35;
    update wallets set balance = balance + v_gift, last_daily = v_today where user_id = v_uid returning * into v_w;
    insert into wallet_tx (user_id, amount, reason) values (v_uid, v_gift, 'daily');
  end if;
  return jsonb_build_object('balance', v_w.balance, 'gift', v_gift);
end $$;
