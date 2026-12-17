import * as THREE from 'three';
import { mesh, type BuildCtx } from './ctx';
import { sculptedHead, sculptRes, type SculptRes } from './sculpt';

/**
 * Đầu tượng Phật / Bồ Tát dựng thủ tục (không file model): khối đầu điêu khắc bằng SDF (sculpt.ts) —
 * mày cung, mắt khép hờ nhìn xuống, mũi thẳng có cánh, môi cười từ bi, cằm tròn, tai dài có dái tai.
 * Thêm nhục kế, tóc xoắn ốc (1 InstancedMesh), bạch hào giữa trán.
 *
 * Đơn vị: đầu cao 1 (từ cằm tới đỉnh đầu, chưa tính nhục kế), mặt nhìn về +z, tâm ở giữa đầu.
 */
// hộp sọ của khối đầu SDF (sculpt.ts headSDF): tóc / búi bám theo
const RX = 0.39;
const RY = 0.46;
const RZ = 0.42;
const CY = 0.05;
const CZ = -0.03;

/** Khối đầu điêu khắc (SDF, xem sculpt.ts): BufferGeometry đơn vị đầu cao 1, kèm bóng khuất nướng sẵn. */
export function headGeometry(res: SculptRes): THREE.BufferGeometry {
  const h = sculptedHead(res);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(h.pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(h.nor, 3));
  if (h.col) geo.setAttribute('color', new THREE.BufferAttribute(h.col, 3));
  geo.setIndex(new THREE.BufferAttribute(h.idx, 1));
  geo.computeBoundingSphere();
  return geo;
}

export interface HeadOpts {
  /** Tóc xoắn ốc (Phật); false ⇒ đầu trơn (tỳ kheo, Địa Tạng) hoặc tóc búi (Quan Âm). */
  curls: boolean;
  /** Nhục kế: tròn (Bắc tông), ngọn lửa (Nam tông), không. */
  ushnisha: 'round' | 'flame' | 'none';
  /** Búi tóc + tóc rẽ (Quan Âm). */
  bun?: boolean;
  /** Bạch hào giữa trán. */
  urna?: boolean;
  /** Vật liệu có vertexColors cho khối đầu (bóng khuất nướng sẵn); không có thì dùng `mat`. */
  aoMat?: THREE.Material;
}

/** Gắn đầu tượng vào `parent`. `size` = chiều cao đầu (đơn vị của parent). */
export function addSculptedHead(parent: THREE.Object3D, ctx: BuildCtx, mat: THREE.Material, x: number, y: number, z: number, size: number, o: HeadOpts): THREE.Group {
  const { kit } = ctx;
  // máy yếu (lite): tóc xoắn / nhục kế / búi tóc ít đa giác hơn — đầu tượng nhỏ trên màn hình, khác biệt khó thấy
  const res = sculptRes(ctx);
  const high = res === 'hi';
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(size);
  parent.add(g);
  // mặt, tai dài có dái tai, cổ: một khối điêu khắc liền
  mesh(g, kit.track(headGeometry(res)), o.aoMat ?? mat);

  // Bạch hào
  if (o.urna) mesh(g, kit.track(new THREE.SphereGeometry(0.02, 8, 6)), mat, 0, 0.115, 0.405, { shadow: false });

  // Nhục kế
  if (o.ushnisha !== 'none') mesh(g, kit.track(new THREE.SphereGeometry(0.25, high ? 24 : 12, high ? 16 : 8, 0, Math.PI * 2, 0, Math.PI / 2)), mat, 0, 0.42, -0.04, { s: [1, 0.9, 1] });
  if (o.ushnisha === 'flame') mesh(g, kit.track(new THREE.ConeGeometry(0.08, 0.42, 10)), mat, 0, 0.84, -0.04);

  // Tóc búi + tóc ôm trán (Quan Âm)
  if (o.bun) {
    mesh(g, kit.track(new THREE.SphereGeometry(1.03, high ? 32 : 16, high ? 16 : 8, 0, Math.PI * 2, 0, Math.PI * 0.42)), mat, 0, CY + 0.02, CZ + 0.01, { s: [RX, RY, RZ] });
    mesh(g, kit.track(new THREE.SphereGeometry(0.2, 16, 12)), mat, 0, 0.56, -0.08, { s: [1, 1.2, 1] });
  }

  // Tóc xoắn ốc: rải đều trên da đầu trên đường chân tóc (+ phủ nhục kế)
  if (o.curls) {
    const pts: THREE.Vector3[] = [];
    const N = high ? 600 : 220;
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      const yy = 1 - (i / (N - 1)) * 2;
      const r = Math.sqrt(1 - yy * yy);
      const a = i * golden;
      const n = new THREE.Vector3(Math.cos(a) * r, yy, Math.sin(a) * r);
      // chân tóc: cao ở trán, thấp dần ra sau gáy, chừa tai
      const hairline = n.z > 0 ? 0.36 - 0.25 * (1 - n.z) : 0.1 - 0.45 * -n.z;
      if (n.y < hairline || (Math.abs(n.x) > 0.85 && n.y < 0.25)) continue;
      pts.push(new THREE.Vector3(n.x * RX, CY + n.y * RY, CZ + n.z * RZ).addScaledVector(n, 0.016));
    }
    if (o.ushnisha !== 'none') {
      const M = high ? 150 : 56;
      for (let i = 0; i < M; i++) {
        const yy = 1 - (i / (M - 1));
        const r = Math.sqrt(1 - yy * yy);
        const a = i * golden;
        const n = new THREE.Vector3(Math.cos(a) * r, yy, Math.sin(a) * r);
        pts.push(new THREE.Vector3(n.x * 0.25, 0.42 + n.y * 0.225, -0.04 + n.z * 0.25).addScaledVector(n, 0.015));
      }
    }
    // khối 20 mặt (thay cầu 7×5 = 56 mặt): lọn tóc chỉ vài mm trên màn hình, mỗi đầu Phật có hàng trăm lọn
    const curl = new THREE.InstancedMesh(kit.track(new THREE.IcosahedronGeometry(1, 0)), mat, pts.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const s = new THREE.Vector3(high ? 0.038 : 0.04, 0.026, high ? 0.038 : 0.04); // ít lọn hơn ⇒ lọn to hơn chút, vẫn phủ kín
    pts.forEach((p, i) => {
      q.setFromUnitVectors(up, p.clone().normalize());
      m.compose(p, q, s);
      curl.setMatrixAt(i, m);
    });
    curl.castShadow = high;
    curl.userData.dynamic = true; // InstancedMesh: không gộp
    g.add(curl);
  }
  return g;
}
