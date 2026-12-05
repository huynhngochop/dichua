\set ON_ERROR_STOP on
-- Người dùng giả
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'an@example.com', '{"full_name":"Nguyễn An"}'),
  ('22222222-2222-2222-2222-222222222222', 'binh@example.com', '{}');
select 'profiles' as check, count(*) from public.profiles;

set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

-- Ví: quà chào mừng 300 + quà ngày 100 = 400; gọi lại trong ngày không cộng thêm
select 'claim1' as check, public.claim_daily();
select 'claim2' as check, public.claim_daily();

-- Mua: chuỗi bồ đề 120, 3 bó sen 60 ⇒ còn 220
select 'buy beads' as check, public.buy_item('chuoi-bo-de', 1);
select 'buy lotus' as check, public.buy_item('hoa-sen', 3);

-- Lỗi phải đúng: mua lại đồ đã có / đồ miễn phí / không đủ tiền
do $$ begin perform public.buy_item('chuoi-bo-de', 1); raise exception 'FAIL: mua trùng'; exception when sqlstate 'P0001' then raise notice 'ok: chặn mua trùng'; end $$;
do $$ begin perform public.buy_item('ao-lam', 1); raise exception 'FAIL: mua đồ free'; exception when sqlstate 'P0001' then raise notice 'ok: chặn mua đồ miễn phí'; end $$;
do $$ begin perform public.buy_item('chuoi-tram-huong', 1); raise exception 'FAIL: âm ví'; exception when sqlstate 'P0001' then raise notice 'ok: không đủ điểm'; end $$;

-- Dâng hoa: còn 2, tạo offering 'flower'
select 'use lotus' as check, public.use_item('hoa-sen', (select id from public.temples where slug = 'bai-dinh'));
select 'offerings' as check, kind, count(*) from public.offerings group by kind;

-- Phước sương 50 ⇒ ví 170; tổng của chùa 50
select 'donate' as check, public.donate((select id from public.temples where slug = 'bai-dinh'), 50);
do $$ begin perform public.donate((select id from public.temples where slug = 'bai-dinh'), 999999); raise exception 'FAIL'; exception when sqlstate 'P0001' then raise notice 'ok: chặn số điểm quá lớn'; end $$;

-- Nhân vật: mặc đồ đã có được; mặc đồ chưa mua bị chặn
select 'avatar ok' as check, public.save_avatar('{"gender":"female","outfit":"ao-lam","beads":"chuoi-bo-de"}');
do $$ begin perform public.save_avatar('{"outfit":"chuba-kim-cang"}'); raise exception 'FAIL'; exception when sqlstate 'P0001' then raise notice 'ok: chặn mặc đồ chưa mua'; end $$;

-- Lượt viếng: 1 lượt / 30 phút
select 'visit1' as check, public.record_visit((select id from public.temples where slug = 'bai-dinh'));
select 'visit2' as check, public.record_visit((select id from public.temples where slug = 'bai-dinh'));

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
select 'temple' as check, visit_count, donation_total from public.temples where slug = 'bai-dinh';
select 'top temple' as check, slug from public.temples order by visit_count desc limit 1;
