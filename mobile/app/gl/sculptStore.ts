import { Directory, File, Paths } from 'expo-file-system';
import { SCULPT_VERSION } from '../../../src/three/sculpt';
import type { Sculpted, SculptStore } from '../../../src/three/sculpt';

/**
 * Lưu khối tượng đã điêu khắc ra file (thư mục tài liệu của app) để lần mở chùa sau đọc lại thay vì tính
 * (Hermes tính SDF chậm hơn V8 nhiều lần). Nén gọn: vị trí float32, pháp tuyến int8, bóng khuất uint8,
 * chỉ số uint16 khi đủ ⇒ ~0.3–0.5 MB / khối.
 *
 * Bố cục: [u32 nVert, u32 nIdx, u32 flags(bit0 = có màu, bit1 = idx 32 bit)] pos | nor | col? | idx
 */
const file = (key: string) => new File(Paths.document, `sculpt-${key}.bin`);

export const sculptStore: SculptStore = {
  get(key) {
    const f = file(key);
    if (!f.exists) return null;
    const bytes = f.bytesSync();
    const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const head = new Uint32Array(buf, 0, 3);
    const [nv, ni, flags] = head;
    let o = 12;
    const pos = new Float32Array(buf.slice(o, o + nv * 12));
    o += nv * 12;
    const n8 = new Int8Array(buf, o, nv * 3);
    o += nv * 3;
    const nor = new Float32Array(nv * 3);
    for (let i = 0; i < nor.length; i++) nor[i] = n8[i] / 127;
    let col: Float32Array | undefined;
    if (flags & 1) {
      const c8 = new Uint8Array(buf, o, nv);
      o += nv;
      col = new Float32Array(nv * 3);
      for (let i = 0; i < nv; i++) col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = c8[i] / 255;
    }
    o = (o + 3) & ~3; // canh 4 byte cho mảng chỉ số
    const idx = flags & 2 ? new Uint32Array(buf.slice(o, o + ni * 4)) : Uint32Array.from(new Uint16Array(buf, o, ni));
    return { pos, nor, idx, col } satisfies Sculpted;
  },
  put(key, s) {
    const nv = s.pos.length / 3;
    const ni = s.idx.length;
    const big = nv > 65535;
    let size = 12 + nv * 12 + nv * 3 + (s.col ? nv : 0);
    size = (size + 3) & ~3;
    size += ni * (big ? 4 : 2);
    const buf = new ArrayBuffer(size);
    new Uint32Array(buf, 0, 3).set([nv, ni, (s.col ? 1 : 0) | (big ? 2 : 0)]);
    let o = 12;
    new Float32Array(buf, o, nv * 3).set(s.pos);
    o += nv * 12;
    const n8 = new Int8Array(buf, o, nv * 3);
    for (let i = 0; i < n8.length; i++) n8[i] = Math.round(s.nor[i] * 127);
    o += nv * 3;
    if (s.col) {
      const c8 = new Uint8Array(buf, o, nv);
      for (let i = 0; i < nv; i++) c8[i] = Math.round(s.col[i * 3] * 255);
      o += nv;
    }
    o = (o + 3) & ~3;
    if (big) new Uint32Array(buf, o, ni).set(s.idx);
    else new Uint16Array(buf, o, ni).set(s.idx);
    const f = file(key);
    f.create({ overwrite: true });
    f.write(new Uint8Array(buf));
  },
};

/** Xoá file khối tượng của phiên bản cũ (đổi độ phân giải ⇒ đổi SCULPT_VERSION): không để rác chiếm bộ nhớ máy. */
export function pruneSculptFiles(): void {
  try {
    const keep = `sculpt-${SCULPT_VERSION}-`;
    for (const e of new Directory(Paths.document).list()) {
      if (e instanceof File && e.name.startsWith('sculpt-') && !e.name.startsWith(keep)) e.delete();
    }
  } catch {
    // không liệt kê / xoá được: bỏ qua, chỉ tốn chút dung lượng
  }
}
