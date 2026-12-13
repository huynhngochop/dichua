#!/usr/bin/env python3
"""Kiểm ảnh chụp màn hình (thay so ảnh mẫu — cảnh 3D có người đi lại nên không cố định từng điểm ảnh):
- phần cảnh 3D (giữa màn, bỏ thanh trên / quảng cáo) không được đen hay trơn một màu (lỗi tượng đen, màn đen, mất hình)
- vùng tượng ở ảnh "06-ban-tho" phải có màu vàng / sáng (tượng không đen)

Dùng: shot-check.py <thư mục ảnh>. In kết quả từng ảnh; mã thoát 1 nếu có ảnh lỗi.
Chỉ dùng thư viện chuẩn (đọc PNG bằng zlib).
"""
import struct
import sys
import zlib
from pathlib import Path


def read_png(path: Path):
    data = path.read_bytes()
    assert data[:8] == b"\x89PNG\r\n\x1a\n"
    pos, idat, w, h, ct = 8, b"", 0, 0, 0
    while pos < len(data):
        n = struct.unpack(">I", data[pos:pos + 4])[0]
        t = data[pos + 4:pos + 8]
        body = data[pos + 8:pos + 8 + n]
        if t == b"IHDR":
            w, h, _, ct = struct.unpack(">IIBB", body[:10])
        elif t == b"IDAT":
            idat += body
        pos += 12 + n
    bpp = {2: 3, 6: 4}[ct]
    raw = zlib.decompress(idat)
    stride = w * bpp
    rows, prev = [], bytearray(stride)
    i = 0
    for _ in range(h):
        f = raw[i]
        line = bytearray(raw[i + 1:i + 1 + stride])
        i += 1 + stride
        for x in range(stride):
            a = line[x - bpp] if x >= bpp else 0
            b = prev[x]
            c = prev[x - bpp] if x >= bpp else 0
            if f == 1:
                line[x] = (line[x] + a) & 255
            elif f == 2:
                line[x] = (line[x] + b) & 255
            elif f == 3:
                line[x] = (line[x] + (a + b) // 2) & 255
            elif f == 4:
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                line[x] = (line[x] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        rows.append(line)
        prev = line
    return w, h, bpp, rows


def stats(img, x0, y0, x1, y1, step=4):
    w, h, bpp, rows = img
    n = dark = gold = 0
    lum_sum = lum_sq = 0.0
    for y in range(int(y0 * h), int(y1 * h), step):
        r = rows[y]
        for x in range(int(x0 * w), int(x1 * w), step):
            R, G, B = r[x * bpp], r[x * bpp + 1], r[x * bpp + 2]
            L = 0.299 * R + 0.587 * G + 0.114 * B
            n += 1
            lum_sum += L
            lum_sq += L * L
            dark += L < 18
            gold += R > 150 and G > 100 and B < G * 0.85
    mean = lum_sum / n
    return {"mean": mean, "std": max(0.0, lum_sq / n - mean * mean) ** 0.5, "dark": dark / n, "gold": gold / n}


# Ảnh chụp lúc đang mở bảng phủ cảnh (lễ vật, tụng kinh, bảng chọn giờ thiền che nửa dưới)
OVERLAY = ("quay-lai-le-vat", "dang-tung", "tu-go", "ngoi-thien")


def main():
    root = Path(sys.argv[1])
    bad = 0
    for f in sorted(root.glob("*.png")):
        img = read_png(f)
        s = stats(img, 0.05, 0.14, 0.95, 0.82)  # vùng cảnh, bỏ thanh trên + banner
        msg = f"{f.name}: sáng {s['mean']:.0f}, tương phản {s['std']:.0f}, tối {s['dark'] * 100:.0f}%"
        # ảnh có bảng / popup che (nền cảnh bị làm mờ có chủ ý): chỉ kiểm không trắng trơn / đen kịt
        overlay = any(k in f.name for k in OVERLAY)
        problem = s["std"] < 6 or s["dark"] > (0.95 if overlay else 0.7)
        if f.name.startswith("06-"):
            g = stats(img, 0.25, 0.25, 0.75, 0.6)
            msg += f", vàng vùng tượng {g['gold'] * 100:.1f}%"
            problem = problem or g["gold"] < 0.01
        print(("LỖI ẢNH  " if problem else "ổn       ") + msg)
        bad += problem
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
