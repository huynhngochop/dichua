import * as THREE from 'three';
import { mesh, type BuildCtx } from './ctx';

/**
 * Đầu tượng Phật / Bồ Tát dựng thủ tục (không file model): khối cầu được nắn từng đỉnh theo
 * đường nét khuôn mặt truyền thống — mày cong, mắt khép hờ nhìn xuống, sống mũi thẳng, cánh mũi,
 * môi trên/dưới với khoé miệng hơi cong (nụ cười từ bi), cằm tròn, má đầy, hàm thon.
 * Thêm tai dài chạm vai, nhục kế, tóc xoắn ốc (1 InstancedMesh), bạch hào giữa trán.
 *
 * Đơn vị: đầu cao 1 (từ cằm tới đỉnh đầu, chưa tính nhục kế), mặt nhìn về +z, tâm ở giữa đầu.
 */
const RX = 0.4;
const RY = 0.5;
const RZ = 0.44;

const g2 = (u: number, v: number, cu: number, cv: number, su: number, sv: number) => Math.exp(-(((u - cu) / su) ** 2) - ((v - cv) / sv) ** 2);
const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Độ lồi/lõm (theo pháp tuyến, đơn vị đầu) tại toạ độ mặt u (ngang, −1..1) và v (dọc, −1..1). */
export function faceRelief(u: number, v: number): number {
  const au = Math.abs(u);
  let d = 0;
  // Gò mày cong
  d += 0.028 * Math.exp(-(((v - (0.23 - 0.12 * u * u)) / 0.055) ** 2)) * Math.exp(-((u / 0.62) ** 2));
  // Hốc mắt + mí trên khép hờ (mắt nhìn xuống)
  d -= 0.05 * g2(au, v, 0.34, 0.1, 0.17, 0.085);
  d += 0.032 * g2(au, v, 0.34, 0.065, 0.15, 0.045);
  // Đường khép mắt: cong nhẹ xuống ở đuôi mắt
  const lid = 0.035 - 0.25 * (au - 0.34) ** 2;
  if (au > 0.18 && au < 0.52) d -= 0.02 * Math.exp(-(((v - lid) / 0.012) ** 2));
  // Sống mũi: cao dần từ giữa hai mắt tới chóp, rộng dần xuống cánh mũi
  if (v < 0.2 && v > -0.3) {
    const h = 0.015 + 0.12 * sstep(0.16, -0.17, v);
    const w = 0.065 + 0.05 * sstep(0.0, -0.2, v);
    const cut = v < -0.19 ? Math.exp(-(((v + 0.19) / 0.035) ** 2)) : 1; // mũi dừng gọn dưới chóp
    d += h * Math.exp(-((u / w) ** 2)) * cut;
  }
  d += 0.035 * g2(au, v, 0.11, -0.2, 0.055, 0.045); // cánh mũi
  d -= 0.012 * g2(au, v, 0.09, -0.235, 0.03, 0.02); // lỗ mũi
  // Nhân trung
  d -= 0.01 * g2(u, v, 0, -0.28, 0.035, 0.04);
  // Môi: môi trên, khe môi cong lên ở khoé (nụ cười từ bi), môi dưới
  d += 0.036 * g2(u, v, 0, -0.33, 0.2, 0.034);
  const mouthV = -0.365 + 0.22 * u * u;
  if (au < 0.24) d -= 0.022 * Math.exp(-(((v - mouthV) / 0.011) ** 2)) * (1 - sstep(0.17, 0.24, au));
  d += 0.03 * g2(u, v, 0, -0.405, 0.16, 0.03);
  d -= 0.012 * g2(u, v, 0, -0.46, 0.14, 0.025); // rãnh dưới môi
  // Cằm tròn, má đầy
  d += 0.045 * g2(u, v, 0, -0.56, 0.2, 0.08);
  d += 0.03 * g2(au, v, 0.46, -0.16, 0.2, 0.18);
  return d;
}

/** Khối đầu đã nắn mặt (BufferGeometry, đơn vị đầu cao 1). */
export function headGeometry(high: boolean): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, high ? 80 : 32, high ? 64 : 24);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    n.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    let x = n.x * RX;
    const y = n.y * RY;
    let z = n.z * RZ;
    const v = n.y;
    // Hàm thon dần về cằm, mặt phẳng hơn ở trước
    const taper = 1 - 0.2 * sstep(-0.2, -0.95, v);
    x *= taper;
    if (n.z > 0) z *= 1 - 0.07 * sstep(0.2, 0.9, n.z) * (1 - Math.abs(n.x));
    // Nét mặt chỉ ở nửa trước
    const front = sstep(0.05, 0.4, n.z);
    if (front > 0) {
      const u = x / (RX * taper);
      const d = faceRelief(u, v) * front;
      x += n.x * d;
      z += n.z * d + d * 0.6 * front;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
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
}

/** Gắn đầu tượng vào `parent`. `size` = chiều cao đầu (đơn vị của parent). */
export function addSculptedHead(parent: THREE.Object3D, ctx: BuildCtx, mat: THREE.Material, x: number, y: number, z: number, size: number, o: HeadOpts): THREE.Group {
  const { kit } = ctx;
  const high = ctx.lod !== 'low';
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(size);
  parent.add(g);
  mesh(g, kit.track(headGeometry(high)), mat);

  // Tai dài (dái tai chạm gần vai) — tướng hảo
  const ear = kit.track(new THREE.CapsuleGeometry(0.07, 0.42, 4, high ? 10 : 6));
  for (const s of [-1, 1]) {
    mesh(g, ear, mat, s * 0.395, -0.12, -0.03, { s: [0.5, 1, 1], rz: s * -0.08 });
    mesh(g, kit.track(new THREE.SphereGeometry(0.075, 10, 8)), mat, s * 0.395, -0.4, -0.01, { s: [0.55, 1.15, 0.9] });
  }

  // Bạch hào
  if (o.urna) mesh(g, kit.track(new THREE.SphereGeometry(0.026, 8, 6)), mat, 0, 0.3, RZ * Math.sqrt(1 - 0.3 * 0.3) + 0.012, { shadow: false });

  // Nhục kế
  if (o.ushnisha !== 'none') mesh(g, kit.track(new THREE.SphereGeometry(0.25, high ? 24 : 12, high ? 16 : 8, 0, Math.PI * 2, 0, Math.PI / 2)), mat, 0, 0.42, -0.04, { s: [1, 0.9, 1] });
  if (o.ushnisha === 'flame') mesh(g, kit.track(new THREE.ConeGeometry(0.08, 0.42, 10)), mat, 0, 0.84, -0.04);

  // Tóc búi + tóc ôm trán (Quan Âm)
  if (o.bun) {
    mesh(g, kit.track(new THREE.SphereGeometry(1.03, high ? 32 : 16, high ? 16 : 8, 0, Math.PI * 2, 0, Math.PI * 0.42)), mat, 0, 0.02, -0.01, { s: [RX, RY, RZ] });
    mesh(g, kit.track(new THREE.SphereGeometry(0.2, 16, 12)), mat, 0, 0.56, -0.08, { s: [1, 1.2, 1] });
  }

  // Tóc xoắn ốc: rải đều trên da đầu trên đường chân tóc (+ phủ nhục kế)
  if (o.curls) {
    const pts: THREE.Vector3[] = [];
    const N = high ? 900 : 260;
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      const yy = 1 - (i / (N - 1)) * 2;
      const r = Math.sqrt(1 - yy * yy);
      const a = i * golden;
      const n = new THREE.Vector3(Math.cos(a) * r, yy, Math.sin(a) * r);
      // chân tóc: cao ở trán, thấp dần ra sau gáy, chừa tai
      const hairline = n.z > 0 ? 0.36 - 0.25 * (1 - n.z) : 0.1 - 0.45 * -n.z;
      if (n.y < hairline || (Math.abs(n.x) > 0.85 && n.y < 0.25)) continue;
      pts.push(new THREE.Vector3(n.x * RX, n.y * RY, n.z * RZ).addScaledVector(n, 0.018));
    }
    if (o.ushnisha !== 'none') {
      const M = high ? 220 : 70;
      for (let i = 0; i < M; i++) {
        const yy = 1 - (i / (M - 1));
        const r = Math.sqrt(1 - yy * yy);
        const a = i * golden;
        const n = new THREE.Vector3(Math.cos(a) * r, yy, Math.sin(a) * r);
        pts.push(new THREE.Vector3(n.x * 0.25, 0.42 + n.y * 0.225, -0.04 + n.z * 0.25).addScaledVector(n, 0.015));
      }
    }
    const curl = new THREE.InstancedMesh(kit.track(new THREE.SphereGeometry(1, high ? 7 : 5, high ? 5 : 4)), mat, pts.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const s = new THREE.Vector3(0.034, 0.024, 0.034);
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
