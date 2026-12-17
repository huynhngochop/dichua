-- Dữ liệu mẫu. Tên chùa và kiến trúc đều là HƯ CẤU (không dùng tên, hình ảnh chùa có thật),
-- dựng theo kiểu kiến trúc chung của từng tông. Sửa / thêm chùa tại đây hoặc trong Dashboard.

insert into public.sects (id, name, short_desc, description, style, sort_order) values
('bac-tong', 'Bắc tông', 'Đại thừa — mái cong đầu đao, tam quan, hồ sen',
 'Truyền thống Phật giáo Đại thừa phổ biến nhất Việt Nam. Chánh điện mái ngói cong vút, cột gỗ son son thếp vàng, tượng A Di Đà / Thích Ca uy nghiêm, sân vườn có hồ sen và tháp nhiều tầng.',
 'bac-tong', 1),
('nam-tong', 'Nam tông', 'Theravada — mái nhọn nhiều lớp, chóp vàng, rắn thần Naga',
 'Phật giáo Nguyên thủy, gắn với văn hoá Khmer Nam Bộ. Chánh điện trên nền cao, mái dốc nhiều lớp chồng nhau, đầu mái uốn hình Naga, chóp vàng rực, sân có hàng thốt nốt.',
 'nam-tong', 2),
('khat-si', 'Khất sĩ', 'Hệ phái Khất sĩ — chánh điện bát giác, bình bát trên đỉnh',
 'Hệ phái do Tổ sư Minh Đăng Quang khai lập, kết hợp Nam và Bắc truyền. Tịnh xá có chánh điện hình bát giác, đỉnh mái đặt bình bát, sắc vàng nhạt thanh khiết.',
 'khat-si', 3),
('truc-lam', 'Thiền Trúc Lâm', 'Thiền tông — gỗ mộc, rừng trúc, vườn đá tĩnh lặng',
 'Dòng thiền Việt do Phật hoàng Trần Nhân Tông khai sáng. Thiền viện mộc mạc, tông màu gỗ trầm, mái ngói nâu, giữa rừng trúc và rừng thông, có hồ tĩnh tâm và vườn đá.',
 'truc-lam', 4),
('kim-cang', 'Kim Cang thừa', 'Mật tông — tường trắng, viền đỏ, mái vàng, cờ phướn ngũ sắc',
 'Truyền thống Mật tông (Kim Cang thừa) mang phong cách Himalaya: tu viện tường trắng thót dần lên trên, dải viền đỏ, mái đồng vàng, bảo tháp trắng, bánh xe kinh và dây cờ ngũ sắc.',
 'kim-cang', 5)
on conflict (id) do update set
  name = excluded.name, short_desc = excluded.short_desc, description = excluded.description,
  style = excluded.style, sort_order = excluded.sort_order;

insert into public.temples (sect_id, slug, name, province, description, size, map_x, map_y, visit_count) values
-- Bắc tông
('bac-tong', 'van-son', 'Chùa Vân Sơn', 'Ninh Bình', 'Quần thể chùa lớn tựa lưng vào dãy núi đá vôi.', 3, -0.15, -0.55, 1280),
('bac-tong', 'hoa-dang', 'Chùa Hoa Đăng', 'TP. Hồ Chí Minh', 'Ngôi chùa lớn giữa phố, có tháp chuông nhiều tầng.', 3,  0.45,  0.50, 960),
('bac-tong', 'tinh-giang', 'Chùa Tĩnh Giang', 'Huế', 'Cổ tự bên dòng sông, có bảo tháp bát giác.', 2,  0.20, -0.05, 870),
('bac-tong', 'nguyet-ho', 'Chùa Nguyệt Hồ', 'Hà Nội', 'Cổ tự yên tĩnh bên mặt hồ rộng.', 2, -0.45, -0.25, 640),
('bac-tong', 'lien-tri', 'Chùa Liên Trì', 'Hà Nội', 'Ngôi chùa nhỏ dáng hoa sen giữa ao.', 1, -0.60,  0.15, 520),
('bac-tong', 'thach-dong', 'Chùa Thạch Động', 'Hà Nội', 'Chùa trong hang đá giữa núi rừng.', 2, -0.05,  0.35, 700),
-- Nam tông
('nam-tong', 'kim-quang', 'Chùa Kim Quang', 'TP. Hồ Chí Minh', 'Chánh điện và bảo tháp vàng bên dòng sông.', 3,  0.10, -0.40, 830),
('nam-tong', 'co-thu', 'Chùa Cổ Thụ', 'Sóc Trăng', 'Chùa Khmer giữa vườn cây cổ thụ.', 2, -0.40,  0.10, 450),
('nam-tong', 'rung-dau', 'Chùa Rừng Dầu', 'Trà Vinh', 'Chùa Khmer cổ kính giữa rừng dầu.', 2,  0.45,  0.25, 390),
('nam-tong', 'tuong-an', 'Chùa Tường An', 'TP. Hồ Chí Minh', 'Ngôi chùa Nam tông nhỏ, ấm cúng.', 1, -0.10,  0.55, 260),
('nam-tong', 'hai-dang', 'Chùa Hải Đăng', 'Bạc Liêu', 'Chùa Khmer rực rỡ với nhiều tượng rắn thần Naga.', 2, -0.55, -0.45, 310),
-- Khất sĩ
('khat-si', 'ngoc-tuyen', 'Tịnh xá Ngọc Tuyền', 'Vĩnh Long', 'Tịnh xá lớn với tháp chuông và ao sen.', 3,  0.00, -0.30, 540),
('khat-si', 'ngoc-chau', 'Tịnh xá Ngọc Châu', 'TP. Hồ Chí Minh', 'Tịnh xá với chánh điện bát giác.', 2,  0.45,  0.30, 410),
('khat-si', 'ngoc-lien', 'Tịnh xá Ngọc Liên', 'TP. Hồ Chí Minh', 'Tịnh xá nhỏ giữa khu vườn yên tĩnh.', 2, -0.45,  0.25, 330),
('khat-si', 'ngoc-thuy', 'Tịnh xá Ngọc Thuỷ', 'Đồng Tháp', 'Tịnh xá nhỏ ven sông.', 1, -0.20,  0.60, 120),
-- Trúc Lâm
('truc-lam', 'tung-lam', 'Thiền viện Tùng Lâm', 'Quảng Ninh', 'Thiền viện trên đỉnh núi cao giữa rừng tùng.', 3, -0.30, -0.50, 990),
('truc-lam', 'suong-mai', 'Thiền viện Sương Mai', 'Lâm Đồng', 'Thiền viện trên đồi thông bên hồ.', 3,  0.40,  0.35, 1100),
('truc-lam', 'thanh-tam', 'Thiền viện Thanh Tâm', 'Đồng Nai', 'Thiền viện giữa vườn cây xanh mát.', 2,  0.50, -0.20, 480),
('truc-lam', 'may-ngan', 'Thiền viện Mây Ngàn', 'Vĩnh Phúc', 'Thiền viện trên sườn núi mây phủ.', 2, -0.55,  0.10, 520),
('truc-lam', 'ho-tinh', 'Thiền viện Hồ Tịnh', 'Huế', 'Thiền viện nhỏ bên hồ nước trong.', 1,  0.00,  0.05, 300),
-- Kim Cang thừa
('kim-cang', 'tuyet-son', 'Tu viện Tuyết Sơn', 'Lâm Đồng', 'Tu viện phong cách Himalaya trên cao nguyên.', 3,  0.00, -0.35, 420),
('kim-cang', 'van-dinh', 'Tu viện Vân Đỉnh', 'Lào Cai', 'Tu viện nhỏ giữa núi mây.', 2, -0.45,  0.25, 260),
('kim-cang', 'bach-thap', 'Bảo tháp Bạch Liên', 'Gia Lai', 'Quần thể bảo tháp trắng.', 1,  0.45,  0.35, 150)
on conflict (slug) do nothing;
