-- Dữ liệu mẫu. Mô hình 3D được dựng theo kiểu kiến trúc chung của từng tông,
-- không phải bản sao chính xác của ngôi chùa thật. Sửa / thêm chùa tại đây hoặc trong Dashboard.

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
('bac-tong', 'bai-dinh',      'Chùa Bái Đính',   'Ninh Bình', 'Quần thể chùa quy mô lớn giữa núi non Tràng An.', 3, -0.15, -0.55, 1280),
('bac-tong', 'vinh-nghiem',   'Chùa Vĩnh Nghiêm','TP. Hồ Chí Minh', 'Ngôi chùa lớn giữa lòng thành phố, có tháp chuông nhiều tầng.', 3,  0.45,  0.50, 960),
('bac-tong', 'thien-mu',      'Chùa Thiên Mụ',   'Huế', 'Cổ tự bên bờ sông Hương với tháp Phước Duyên.', 2,  0.20, -0.05, 870),
('bac-tong', 'tran-quoc',     'Chùa Trấn Quốc',  'Hà Nội', 'Cổ tự trên bán đảo Hồ Tây.', 2, -0.45, -0.25, 640),
('bac-tong', 'mot-cot',       'Chùa Một Cột',    'Hà Nội', 'Ngôi chùa nhỏ hình đoá sen giữa hồ.', 1, -0.60,  0.15, 520),
('bac-tong', 'chua-huong',    'Chùa Hương',      'Hà Nội', 'Chùa trong động giữa núi rừng Hương Sơn.', 2, -0.05,  0.35, 700),
-- Nam tông
('nam-tong', 'buu-long',      'Chùa Bửu Long',   'TP. Hồ Chí Minh', 'Chánh điện và bảo tháp dát vàng bên sông Đồng Nai.', 3,  0.10, -0.40, 830),
('nam-tong', 'chua-doi',      'Chùa Dơi',        'Sóc Trăng', 'Chùa Khmer cổ trong vườn cây cổ thụ.', 2, -0.40,  0.10, 450),
('nam-tong', 'chua-ang',      'Chùa Âng',        'Trà Vinh', 'Chùa Khmer cổ kính giữa rừng dầu.', 2,  0.45,  0.25, 390),
('nam-tong', 'ky-vien',       'Chùa Kỳ Viên',    'TP. Hồ Chí Minh', 'Ngôi chùa Nam tông Việt nhỏ ấm cúng.', 1, -0.10,  0.55, 260),
('nam-tong', 'xiem-can',      'Chùa Xiêm Cán',   'Bạc Liêu', 'Chùa Khmer rực rỡ với nhiều tượng Naga.', 2, -0.55, -0.45, 310),
-- Khất sĩ
('khat-si',  'ngoc-vien',     'Tịnh xá Ngọc Viên','Vĩnh Long', 'Tổ đình của Hệ phái Khất sĩ.', 3,  0.00, -0.30, 540),
('khat-si',  'trung-tam',     'Tịnh xá Trung Tâm','TP. Hồ Chí Minh', 'Tịnh xá với chánh điện bát giác.', 2,  0.45,  0.30, 410),
('khat-si',  'ngoc-phuong',   'Tịnh xá Ngọc Phương','TP. Hồ Chí Minh', 'Tịnh xá Ni giới Khất sĩ.', 2, -0.45,  0.25, 330),
('khat-si',  'ngoc-an',       'Tịnh xá Ngọc An (mẫu)','Đồng Tháp', 'Tịnh xá nhỏ ven sông (dữ liệu mẫu).', 1, -0.20,  0.60, 120),
-- Trúc Lâm
('truc-lam', 'yen-tu',        'Thiền viện Trúc Lâm Yên Tử','Quảng Ninh', 'Nơi khởi nguồn dòng thiền Trúc Lâm.', 3, -0.30, -0.50, 990),
('truc-lam', 'da-lat',        'Thiền viện Trúc Lâm Đà Lạt','Lâm Đồng', 'Thiền viện trên đồi thông bên hồ Tuyền Lâm.', 3,  0.40,  0.35, 1100),
('truc-lam', 'thuong-chieu',  'Thiền viện Thường Chiếu','Đồng Nai', 'Thiền viện giữa vườn cây xanh mát.', 2,  0.50, -0.20, 480),
('truc-lam', 'tay-thien',     'Thiền viện Trúc Lâm Tây Thiên','Vĩnh Phúc', 'Thiền viện trên sườn núi Tam Đảo.', 2, -0.55,  0.10, 520),
('truc-lam', 'bach-ma',       'Thiền viện Trúc Lâm Bạch Mã','Huế', 'Thiền viện bên hồ Truồi.', 1,  0.00,  0.05, 300),
-- Kim Cang thừa (dữ liệu mẫu)
('kim-cang', 'kim-cang-tu',   'Tu viện Kim Cang (mẫu)','Lâm Đồng', 'Tu viện phong cách Himalaya trên cao nguyên (dữ liệu mẫu).', 3,  0.00, -0.35, 420),
('kim-cang', 'lien-hoa-tu',   'Tu viện Liên Hoa (mẫu)','Lào Cai', 'Tu viện nhỏ giữa núi mây (dữ liệu mẫu).', 2, -0.45,  0.25, 260),
('kim-cang', 'bao-thap-tu',   'Bảo tháp Mạn Đà La (mẫu)','Gia Lai', 'Quần thể bảo tháp trắng (dữ liệu mẫu).', 1,  0.45,  0.35, 150)
on conflict (slug) do nothing;
