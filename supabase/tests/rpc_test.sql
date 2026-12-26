\set ON_ERROR_STOP on
-- Người dùng giả
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'an@example.com', '{"full_name":"Nguyễn An"}'),
  ('22222222-2222-2222-2222-222222222222', 'binh@example.com', '{}');
select 'profiles' as check, count(*) from public.profiles;

set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

-- Ví: quà chào mừng 300 + quà ngày 35 = 335; gọi lại trong ngày không cộng thêm
select 'claim1' as check, public.claim_daily();
select 'claim2' as check, public.claim_daily();

-- Mua: chuỗi bồ đề 120, 3 bó sen 60 ⇒ còn 155
select 'buy beads' as check, public.buy_item('chuoi-bo-de', 1);
select 'buy lotus' as check, public.buy_item('hoa-sen', 3);

-- Lỗi phải đúng: mua lại đồ đã có / đồ miễn phí / không đủ tiền
do $$ begin perform public.buy_item('chuoi-bo-de', 1); raise exception 'FAIL: mua trùng'; exception when sqlstate 'P0001' then raise notice 'ok: chặn mua trùng'; end $$;
do $$ begin perform public.buy_item('ao-lam', 1); raise exception 'FAIL: mua đồ free'; exception when sqlstate 'P0001' then raise notice 'ok: chặn mua đồ miễn phí'; end $$;
do $$ begin perform public.buy_item('chuoi-tram-huong', 1); raise exception 'FAIL: âm ví'; exception when sqlstate 'P0001' then raise notice 'ok: không đủ điểm'; end $$;

-- Dâng hoa: còn 2, tạo offering 'flower'
select 'use lotus' as check, public.use_item('hoa-sen', (select id from public.temples where slug = 'van-son'));
select 'offerings' as check, kind, count(*) from public.offerings group by kind;

-- Phước sương 50 ⇒ ví 105; tổng của chùa 50
select 'donate' as check, public.donate((select id from public.temples where slug = 'van-son'), 50);
do $$ begin perform public.donate((select id from public.temples where slug = 'van-son'), 999999); raise exception 'FAIL'; exception when sqlstate 'P0001' then raise notice 'ok: chặn số điểm quá lớn'; end $$;

-- Nhân vật: mặc đồ đã có được; mặc đồ chưa mua bị chặn
select 'avatar ok' as check, public.save_avatar('{"gender":"female","outfit":"ao-lam","beads":"chuoi-bo-de"}');
do $$ begin perform public.save_avatar('{"outfit":"chuba-kim-cang"}'); raise exception 'FAIL'; exception when sqlstate 'P0001' then raise notice 'ok: chặn mặc đồ chưa mua'; end $$;

-- Lượt viếng: 1 lượt / 30 phút
select 'visit1' as check, public.record_visit((select id from public.temples where slug = 'van-son'));
select 'visit2' as check, public.record_visit((select id from public.temples where slug = 'van-son'));

-- Nhiệm vụ: có lượt viếng + lễ vật hôm nay ⇒ nhận được; chưa dâng hương ⇒ bị chặn; mỗi ngày 1 lần
select 'quest visit' as check, public.claim_quest('visit');
select 'quest offer' as check, public.claim_quest('offer');
select 'quest chant' as check, public.claim_quest('chant');
do $$ begin perform public.claim_quest('visit'); raise exception 'FAIL: nhận 2 lần'; exception when sqlstate 'P0001' then raise notice 'ok: mỗi nhiệm vụ 1 lần/ngày'; end $$;
do $$ begin perform public.claim_quest('incense'); raise exception 'FAIL: chưa thắp hương'; exception when sqlstate 'P0001' then raise notice 'ok: chặn nhiệm vụ chưa làm'; end $$;
do $$ begin perform public.claim_quest('hack'); raise exception 'FAIL'; exception when sqlstate 'P0001' then raise notice 'ok: chặn nhiệm vụ lạ'; end $$;
select 'streak' as check, current, best from public.streaks;
do $$ begin if (select count(*) from public.quest_claims) <> 3 then raise exception 'FAIL: số nhiệm vụ đã nhận'; end if; end $$;

-- RLS: người khác không thấy ví / túi đồ của người này; không ghi thẳng vào ví được
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select 'other sees wallets' as check, count(*) from public.wallets;
select 'other sees inventory' as check, count(*) from public.inventory;
do $$ begin update public.wallets set balance = 999999; if found then raise exception 'FAIL: sửa được ví'; end if; raise notice 'ok: không sửa được ví người khác'; end $$;
do $$ begin insert into public.wallets (user_id, balance) values ('22222222-2222-2222-2222-222222222222', 999999); raise exception 'FAIL: tự tạo ví'; exception when insufficient_privilege then raise notice 'ok: không tự tạo ví'; end $$;

reset role;
select 'final wallet' as check, balance from public.wallets;
select 'temple' as check, visit_count, donation_total from public.temples where slug = 'van-son';
select 'top temple' as check, slug from public.temples order by visit_count desc limit 1;

-- ───── Thương mại hoá (20261216) ─────
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
-- tối đa 3 nhiệm vụ / ngày (đã nhận visit, offer, chant)
do $$ begin perform public.claim_quest('teaching'); raise exception 'FAIL: nhận nhiệm vụ thứ 4'; exception when sqlstate 'P0001' then raise notice 'ok: tối đa 3 nhiệm vụ / ngày'; end $$;
-- nhiệm vụ tuần: đã viếng 1 chùa, 1 ngày có nhiệm vụ ⇒ chưa đủ
select 'weekly' as check, public.weekly_progress()->'progress' as progress;
do $$ begin perform public.claim_weekly('w-temples'); raise exception 'FAIL: chưa đủ 3 chùa'; exception when sqlstate 'P0001' then raise notice 'ok: chặn nhiệm vụ tuần chưa xong'; end $$;
-- quảng cáo có thưởng: 5 lần / ngày
select public.claim_ad_reward() from generate_series(1, 5);
do $$ begin perform public.claim_ad_reward(); raise exception 'FAIL: lần thứ 6'; exception when sqlstate 'P0001' then raise notice 'ok: tối đa 5 lần xem quảng cáo / ngày'; end $$;
-- sao lưu: ghi / đọc của mình
insert into public.saves (data) values ('{"v":1}');
select 'saves mine' as check, count(*) from public.saves;
-- số liệu sử dụng: ghi qua RPC, tên sai bị bỏ qua, không ai đọc thẳng được
select 'log_events' as check, public.log_events('device-test-1', '0.2.0', '[{"name":"app_open"},{"name":"BAD NAME"},{"name":"temple_ready","props":{"ms":1200}}]');
select 'events visible to user' as check, count(*) from public.app_events;
do $$ begin perform public.log_events('x', '', '[]'); raise exception 'FAIL: mã máy ngắn'; exception when sqlstate 'P0001' then raise notice 'ok: chặn mã máy sai'; end $$;
select 'config' as check, count(*) from public.app_config where key = 'livePeers' and value = 'false'::jsonb;
-- lời nguyện luôn riêng tư (20261217)
insert into public.prayers (temple_id, content) select id, 'Con xin nguyện bình an' from public.temples limit 1;
do $$ begin
  insert into public.prayers (temple_id, content, is_public) select id, 'công khai', true from public.temples limit 1;
  raise exception 'FAIL: ghi được lời nguyện công khai';
exception when check_violation then raise notice 'ok: không thể đặt lời nguyện công khai'; end $$;
select 'prayers mine' as check, count(*) from public.prayers;
-- vàng mã ngừng bán: mua bị chặn
do $$ begin perform public.buy_item('vang-ma', 1); raise exception 'FAIL: vẫn bán vàng mã'; exception when sqlstate 'P0001' or sqlstate 'P0002' then raise notice 'ok: ngừng bán vàng mã'; end $$;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select 'other sees saves' as check, count(*) from public.saves;
do $$ begin if (select count(*) from public.saves) <> 0 then raise exception 'FAIL: thấy bản sao lưu người khác'; end if; end $$;
do $$ begin if (select count(*) from public.prayers) <> 0 then raise exception 'FAIL: đọc được lời nguyện người khác'; end if; end $$;
do $$ begin if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'prayers') then raise exception 'FAIL: lời nguyện còn phát realtime'; end if; end $$;
reset role;
do $$ begin if (select count(*) from public.app_events) <> 2 then raise exception 'FAIL: số sự kiện'; end if; end $$;

-- Ghi danh theo app (project dùng chung nhiều app): người đăng ký app khác KHÔNG thành người dùng Đi Chùa
insert into core.apps (id, name) values ('app-khac', 'App khác') on conflict do nothing;
insert into auth.users (id, email, raw_user_meta_data) values
  ('33333333-3333-3333-3333-333333333333', 'khac@example.com', '{}'),
  ('44444444-4444-4444-4444-444444444444', 'dc@example.com', '{"app":"dichua","full_name":"Chùa Viên"}');
do $$ begin
  if exists (select 1 from core.app_users where user_id = '33333333-3333-3333-3333-333333333333')
     or exists (select 1 from public.profiles where id = '33333333-3333-3333-3333-333333333333') then
    raise exception 'FAIL: người dùng app khác bị ghi danh Đi Chùa';
  end if;
  if not exists (select 1 from core.app_users where user_id = '44444444-4444-4444-4444-444444444444' and app_id = 'dichua') then
    raise exception 'FAIL: đăng ký từ Đi Chùa chưa được ghi danh';
  end if;
  raise notice 'ok: ghi danh đúng app';
end $$;
-- người của app khác mở Đi Chùa lần đầu ⇒ tự ghi danh, thấy đúng dòng của mình
set role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
select 'register' as check, public.register_member();
select 'my app rows' as check, count(*) from core.app_users;
reset role;
do $$ begin
  if not exists (select 1 from public.profiles where id = '33333333-3333-3333-3333-333333333333') then raise exception 'FAIL: register_member không tạo hồ sơ'; end if;
end $$;
