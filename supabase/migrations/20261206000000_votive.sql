-- Vàng mã / sớ: loại vật phẩm mới dùng ở lò hoá vàng ngoài sân.
-- use_item ghi offerings.kind = category ⇒ thêm giá trị 'votive' vào enum offering_kind.

alter table public.shop_items drop constraint if exists shop_items_category_check;
alter table public.shop_items add constraint shop_items_category_check
  check (category in ('beads', 'bracelet', 'flower', 'fruit', 'lamp', 'outfit', 'votive'));

alter type public.offering_kind add value if not exists 'votive';
