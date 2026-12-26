/**
 * Điêu khắc bằng hàm khoảng cách (SDF): ghép các khối cơ thể (elip, ống) bằng phép hợp mềm (smooth union)
 * rồi dựng bề mặt bằng Surface Nets ⇒ thân tượng liền một khối, vai – tay – chân chuyển mượt như tượng đúc,
 * nếp y áo là gợn trên chính bề mặt. Không cần file model; tính một lần, cache mảng số theo khoá.
 */

import type { BuildCtx } from './ctx';

export type SDF = (x: number, y: number, z: number) => number;

const len3 = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);

/** Elip (xấp xỉ khoảng cách đủ tốt cho dựng bề mặt). */
export function ellipsoid(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number): SDF {
  return (x, y, z) => {
    const px = (x - cx) / rx;
    const py = (y - cy) / ry;
    const pz = (z - cz) / rz;
    const k0 = len3(px, py, pz);
    const k1 = len3(px / rx, py / ry, pz / rz);
    return k1 > 1e-6 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz);
  };
}

/** Ống bo tròn hai đầu, bán kính đổi dần từ ra (đầu a) tới rb (đầu b). */
export function capsule(ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb = ra): SDF {
  const ex = bx - ax;
  const ey = by - ay;
  const ez = bz - az;
  const ee = ex * ex + ey * ey + ez * ez || 1e-9;
  return (x, y, z) => {
    const px = x - ax;
    const py = y - ay;
    const pz = z - az;
    const h = Math.min(1, Math.max(0, (px * ex + py * ey + pz * ez) / ee));
    return len3(px - ex * h, py - ey * h, pz - ez * h) - (ra + (rb - ra) * h);
  };
}

/** Hợp mềm (polynomial smooth min) — k càng lớn chỗ nối càng đầy. */
export function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

export function unionSmooth(parts: SDF[], k: number): SDF {
  return (x, y, z) => {
    let d = parts[0](x, y, z);
    for (let i = 1; i < parts.length; i++) d = smin(d, parts[i](x, y, z), k);
    return d;
  };
}

export interface Sculpted {
  pos: Float32Array;
  nor: Float32Array;
  idx: Uint32Array;
  /** Bóng khuất nướng sẵn (vertex color xám): nếp y, kẽ tay, hốc mắt tối hơn ⇒ tượng rõ khối kể cả khi ít đèn. */
  col?: Float32Array;
}

/**
 * Ambient occlusion từ SDF: dò dọc pháp tuyến vài bước, chỗ bề mặt khác áp sát (SDF nhỏ hơn quãng đi) là chỗ khuất.
 */
export function bakeAO(f: SDF, s: Sculpted, step = 0.045, strength = 1.6): Sculpted {
  const n = s.pos.length / 3;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = s.pos[i * 3], y = s.pos[i * 3 + 1], z = s.pos[i * 3 + 2];
    const nx = s.nor[i * 3], ny = s.nor[i * 3 + 1], nz = s.nor[i * 3 + 2];
    let occ = 0;
    let w = 1;
    for (let k = 1; k <= 5; k++) {
      const h = k * step;
      occ += w * Math.max(0, h - f(x + nx * h, y + ny * h, z + nz * h));
      w *= 0.55;
    }
    const ao = Math.max(0.42, Math.min(1, 1 - (strength * occ) / step));
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = ao;
  }
  s.col = col;
  return s;
}

/**
 * Surface Nets: mỗi ô lưới có đổi dấu sinh 1 đỉnh (trung bình các điểm cắt cạnh), mỗi cạnh lưới đổi dấu sinh 1 tứ giác.
 * Pháp tuyến lấy từ gradient của SDF ⇒ bề mặt mượt dù lưới thưa.
 */
export function surfaceNets(f: SDF, min: [number, number, number], max: [number, number, number], cell: number): Sculpted {
  const nx = Math.ceil((max[0] - min[0]) / cell) + 1;
  const ny = Math.ceil((max[1] - min[1]) / cell) + 1;
  const nz = Math.ceil((max[2] - min[2]) / cell) + 1;
  const vals = new Float32Array(nx * ny * nz);
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  // Dải hẹp: lấy mẫu thô (mỗi C ô) trước; điểm lưới mịn nào ở xa bề mặt (|SDF thô| lớn) thì mượn giá trị thô
  // (chỉ cần đúng dấu), chỉ tính SDF thật quanh bề mặt ⇒ ít hơn ~6–10 lần phép tính, dựng tượng nhanh hơn hẳn.
  const C = 4;
  const cxN = Math.ceil((nx - 1) / C) + 1;
  const cyN = Math.ceil((ny - 1) / C) + 1;
  const czN = Math.ceil((nz - 1) / C) + 1;
  const coarse = new Float32Array(cxN * cyN * czN);
  for (let k = 0; k < czN; k++)
    for (let j = 0; j < cyN; j++)
      for (let i = 0; i < cxN; i++) coarse[i + cxN * (j + cyN * k)] = f(min[0] + i * C * cell, min[1] + j * C * cell, min[2] + k * C * cell);
  const far = C * cell * 1.4;
  for (let k = 0; k < nz; k++) {
    const ck = Math.min(czN - 1, Math.round(k / C));
    for (let j = 0; j < ny; j++) {
      const cj = Math.min(cyN - 1, Math.round(j / C));
      for (let i = 0; i < nx; i++) {
        const cv = coarse[Math.min(cxN - 1, Math.round(i / C)) + cxN * (cj + cyN * ck)];
        vals[at(i, j, k)] = Math.abs(cv) > far ? cv : f(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
      }
    }
  }

  const vid = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cid = (i: number, j: number, k: number) => i + (nx - 1) * (j + (ny - 1) * k);
  const pos: number[] = [];
  const corner = new Float32Array(8);
  const EDGES = [
    [0, 1], [2, 3], [4, 5], [6, 7],
    [0, 2], [1, 3], [4, 6], [5, 7],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  const off = (c: number) => [c & 1, (c >> 1) & 1, (c >> 2) & 1];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const [a, b, d] = off(c);
          const v = vals[at(i + a, j + b, k + d)];
          corner[c] = v;
          if (v < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let n = 0;
        for (const [p, q] of EDGES) {
          const vp = corner[p];
          const vq = corner[q];
          if (vp < 0 === vq < 0) continue;
          const t = vp / (vp - vq);
          const [ax, ay, az] = off(p);
          const [bx, by, bz] = off(q);
          sx += ax + (bx - ax) * t;
          sy += ay + (by - ay) * t;
          sz += az + (bz - az) * t;
          n++;
        }
        vid[cid(i, j, k)] = pos.length / 3;
        pos.push(min[0] + (i + sx / n) * cell, min[1] + (j + sy / n) * cell, min[2] + (k + sz / n) * cell);
      }

  const idx: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, d, c, a, c, b);
    else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        // cạnh theo x giữa (i,j,k)-(i+1,j,k)
        const v0 = vals[at(i, j, k)];
        const v1 = vals[at(i + 1, j, k)];
        if (v0 < 0 !== v1 < 0) quad(vid[cid(i, j - 1, k - 1)], vid[cid(i, j, k - 1)], vid[cid(i, j, k)], vid[cid(i, j - 1, k)], v0 < 0);
      }
  for (let k = 1; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const v0 = vals[at(i, j, k)];
        const v1 = vals[at(i, j + 1, k)];
        if (v0 < 0 !== v1 < 0) quad(vid[cid(i - 1, j, k - 1)], vid[cid(i - 1, j, k)], vid[cid(i, j, k)], vid[cid(i, j, k - 1)], v0 < 0);
      }
  for (let k = 0; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const v0 = vals[at(i, j, k)];
        const v1 = vals[at(i, j, k + 1)];
        if (v0 < 0 !== v1 < 0) quad(vid[cid(i - 1, j - 1, k)], vid[cid(i, j - 1, k)], vid[cid(i, j, k)], vid[cid(i - 1, j, k)], v0 < 0);
      }

  const P = new Float32Array(pos);
  const N = new Float32Array(P.length);
  const e = cell * 0.5;
  for (let v = 0; v < P.length; v += 3) {
    const x = P[v];
    const y = P[v + 1];
    const z = P[v + 2];
    const gx = f(x + e, y, z) - f(x - e, y, z);
    const gy = f(x, y + e, z) - f(x, y - e, z);
    const gz = f(x, y, z + e) - f(x, y, z - e);
    const l = len3(gx, gy, gz) || 1;
    N[v] = gx / l;
    N[v + 1] = gy / l;
    N[v + 2] = gz / l;
  }
  // Hướng mặt tam giác phải khớp pháp tuyến (hướng ra ngoài): kiểm một mẫu, ngược thì lật hết
  const I = new Uint32Array(idx);
  let agree = 0;
  for (let t = 0; t < I.length; t += 3 * Math.max(1, Math.floor(I.length / 3 / 400))) {
    const a = I[t] * 3;
    const b = I[t + 1] * 3;
    const c = I[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    agree += fx * N[a] + fy * N[a + 1] + fz * N[a + 2] > 0 ? 1 : -1;
  }
  if (agree < 0) for (let t = 0; t < I.length; t += 3) [I[t + 1], I[t + 2]] = [I[t + 2], I[t + 1]];
  return { pos: P, nor: N, idx: I };
}

/**
 * Thân tượng Phật ngồi kiết già (đơn vị như statue.ts: tượng ~3.1 cao, đáy tòa sen y = 0, mặt nhìn +z):
 * hông – bụng – ngực nở, vai tròn, cổ ba ngấn; hai tay ấn thiền định (hoặc xúc địa với Nam tông);
 * hai chân xếp bằng, bàn chân ngửa trên đùi; y cà sa vắt vai trái với đường viền chéo ngực,
 * vạt y phủ lòng với các nếp xếp hình quạt, nếp tay áo.
 */
export function buddhaBodySDF(mudra: 'dhyana' | 'earth', rightShoulderBare: boolean): SDF {
  const torso = unionSmooth(
    [
      ellipsoid(0, 1.02, 0.02, 0.6, 0.3, 0.46), // hông
      ellipsoid(0, 1.36, 0.04, 0.44, 0.4, 0.35), // bụng
      ellipsoid(0, 1.76, 0.0, 0.58, 0.4, 0.36), // ngực
      capsule(-0.5, 1.93, -0.03, 0, 2.02, -0.02, 0.18), // vai xuôi
      capsule(0.5, 1.93, -0.03, 0, 2.02, -0.02, 0.18),
      capsule(0, 1.98, 0, 0, 2.34, 0.03, 0.155, 0.14), // cổ
    ],
    0.22,
  );
  const S = 0.58; // vai
  const arms: SDF[] = [
    capsule(-S, 1.95, -0.02, -0.74, 1.4, 0.12, 0.16, 0.14),
    capsule(S, 1.95, -0.02, 0.74, 1.4, 0.12, 0.16, 0.14),
  ];
  if (mudra === 'dhyana') {
    arms.push(
      capsule(-0.74, 1.4, 0.12, -0.3, 1.09, 0.5, 0.135, 0.1),
      capsule(0.74, 1.4, 0.12, 0.3, 1.09, 0.5, 0.135, 0.1),
      ellipsoid(-0.02, 1.1, 0.52, 0.3, 0.06, 0.16), // bàn tay trái dưới
      ellipsoid(0.02, 1.15, 0.54, 0.27, 0.05, 0.14), // bàn tay phải chồng lên
      capsule(-0.08, 1.21, 0.58, 0, 1.25, 0.6, 0.032), // hai đầu ngón cái chạm nhau thành vòng
      capsule(0.08, 1.21, 0.58, 0, 1.25, 0.6, 0.032),
    );
  } else {
    arms.push(
      capsule(-0.74, 1.4, 0.12, -0.3, 1.09, 0.5, 0.135, 0.1),
      ellipsoid(-0.05, 1.08, 0.5, 0.3, 0.06, 0.16),
      capsule(0.74, 1.4, 0.12, 0.86, 1.04, 0.5, 0.13, 0.1), // tay phải duỗi xuống gối
      ellipsoid(0.88, 0.94, 0.62, 0.09, 0.17, 0.07), // bàn tay úp chạm đất
    );
  }
  const legs = unionSmooth(
    [
      capsule(-0.26, 0.92, 0.08, -0.98, 0.86, 0.46, 0.25, 0.2), // đùi
      capsule(0.26, 0.92, 0.08, 0.98, 0.86, 0.46, 0.25, 0.2),
      capsule(-0.98, 0.86, 0.46, 0.4, 0.92, 0.66, 0.17, 0.12), // ống chân bắt chéo
      capsule(0.98, 0.9, 0.46, -0.4, 1.0, 0.6, 0.17, 0.12),
      ellipsoid(0.5, 0.98, 0.62, 0.22, 0.07, 0.11), // bàn chân ngửa
      ellipsoid(-0.52, 1.06, 0.56, 0.22, 0.07, 0.11),
      ellipsoid(0, 0.84, 0.32, 1.12, 0.18, 0.56), // vạt y phủ lòng
    ],
    0.16,
  );
  const armU = unionSmooth(arms, 0.08);
  // đường viền y cà sa: đường chéo từ vai trái xuống hông phải; phía có y dày thêm ⇒ thành gờ viền
  const HX = -0.72;
  const HY = -0.69;
  const sst = (a: number, b: number, v: number) => {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  return (x, y, z) => {
    let d = smin(torso(x, y, z), legs(x, y, z), 0.14);
    d = smin(d, armU(x, y, z), 0.09);
    // nếp xếp vạt y phủ lòng: gợn hình quạt toả từ giữa lòng ra
    if (y < 1.2 && z > -0.2) {
      const a = Math.atan2(z - 0.1, x);
      const fade = Math.min(1, (1.2 - y) * 6) * Math.min(1, Math.max(0, (Math.hypot(x, z - 0.1) - 0.35) * 3));
      d += 0.016 * Math.sin(a * 16) * fade;
    }
    // y cà sa trên thân: vắt vai trái, mép chéo ngực; nếp rủ song song mép y
    if (y > 1.15 && y < 2.3 && z > -0.15) {
      const sd = (x + 0.32) * HX + (y - 2.12) * HY; // > 0: phía có y
      const robe = sst(-0.03, 0.03, sd);
      const cover = rightShoulderBare ? robe : Math.max(robe, 0.55);
      d -= 0.016 * cover * Math.min(1, (z + 0.15) * 4);
      if (sd > 0.05) d += 0.0035 * Math.sin(sd * 26) * Math.min(1, (sd - 0.05) * 8) * Math.min(1, z * 4 + 0.2);
    }
    // nếp tay áo (khuỷu)
    if (y > 1.15 && y < 1.75 && Math.abs(x) > 0.55) d += 0.004 * Math.sin(y * 30 + x * 6);
    return d;
  };
}

/**
 * Thân Bồ Tát đứng (đơn vị statue.ts: cao 3.4, mặt tòa sen y = 0.3): áo dài phủ chân xòe nhẹ ở gấu với nếp dọc,
 * tay áo rộng rủ xuống từ khuỷu, mũi chân lộ dưới gấu áo.
 * - guanyin: tay trái nâng bình cam lồ trước ngực, tay phải giơ ấn an uý.
 * - ksitigarbha: tay trái nâng ngọc minh châu, tay phải cầm tích trượng.
 */
export function standingBodySDF(pose: 'guanyin' | 'ksitigarbha'): SDF {
  const parts: SDF[] = [
    ellipsoid(0, 2.36, 0, 0.4, 0.32, 0.26), // ngực
    ellipsoid(0, 1.98, 0.01, 0.31, 0.3, 0.22), // eo
    capsule(-0.4, 2.56, -0.01, 0, 2.64, 0, 0.13), // vai
    capsule(0.4, 2.56, -0.01, 0, 2.64, 0, 0.13),
    capsule(0, 2.6, 0, 0, 2.93, 0.02, 0.1, 0.09), // cổ
    capsule(-0.43, 2.55, 0, -0.5, 2.05, 0.1, 0.1, 0.095), // cánh tay
    capsule(0.43, 2.55, 0, 0.5, 2.05, 0.1, 0.1, 0.095),
    ellipsoid(-0.47, 1.78, 0.05, 0.13, 0.36, 0.16), // tay áo rộng rủ
    ellipsoid(0.47, 1.78, 0.05, 0.13, 0.36, 0.16),
    ellipsoid(-0.13, 0.33, 0.42, 0.07, 0.05, 0.11), // mũi chân
    ellipsoid(0.13, 0.33, 0.42, 0.07, 0.05, 0.11),
  ];
  if (pose === 'guanyin') {
    parts.push(
      capsule(-0.5, 2.05, 0.1, -0.16, 2.2, 0.32, 0.075, 0.06),
      ellipsoid(-0.14, 2.2, 0.36, 0.08, 0.05, 0.06), // bàn tay đỡ bình
      capsule(0.5, 2.05, 0.1, 0.32, 2.28, 0.28, 0.075, 0.06),
      ellipsoid(0.31, 2.42, 0.3, 0.055, 0.11, 0.035), // bàn tay giơ lên
    );
  } else {
    parts.push(
      capsule(-0.5, 2.05, 0.1, -0.2, 1.92, 0.38, 0.075, 0.06),
      ellipsoid(-0.2, 1.9, 0.42, 0.09, 0.04, 0.07), // lòng bàn tay nâng ngọc
      capsule(0.5, 2.05, 0.1, 0.6, 2.12, 0.25, 0.075, 0.06),
      ellipsoid(0.61, 2.12, 0.25, 0.05, 0.09, 0.05), // bàn tay nắm tích trượng
    );
  }
  const upper = unionSmooth(parts, 0.1);
  // áo dài: thân nón cụt từ eo (r 0.33) xoè xuống gấu (r 0.52), dẹt trước sau
  const skirt: SDF = (x, y, z) => {
    const t = Math.min(1, Math.max(0, (2.05 - y) / 1.75));
    const r = 0.31 + 0.21 * t * t - 0.06 * Math.max(0, y - 2.05) * 4;
    const radial = Math.hypot(x, z / 0.82) - r;
    const cap = Math.max(0.3 - y, y - 2.3);
    return Math.max(radial * 0.85, cap);
  };
  return (x, y, z) => {
    let d = smin(upper(x, y, z), skirt(x, y, z), 0.12);
    if (y < 2.05) {
      // nếp áo dọc, sâu dần về phía gấu
      const a = Math.atan2(z, x);
      const t = Math.min(1, (2.05 - y) / 1.75);
      d += 0.022 * Math.min(1, t * 1.6) * Math.sin(a * 13 + y * 1.5);
    }
    // vạt áo vắt chéo ngực
    if (y > 2.0 && y < 2.62 && z > 0) {
      const sd = (x + 0.3) * -0.7 + (y - 2.58) * -0.72;
      d -= 0.012 * Math.min(1, Math.max(0, sd * 30 + 0.5)) * Math.min(1, z * 5);
    }
    return d;
  };
}

/** Trừ mềm: khoét b khỏi a, mép bo k. */
export function ssub(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(-b - a), 0) / k;
  return Math.max(a, -b) + h * h * k * 0.25;
}

/**
 * Đầu tượng Phật / Bồ Tát (đơn vị: đầu cao 1, mặt nhìn +z, tâm giữa đầu) theo tỉ lệ tượng truyền thống:
 * mặt đầy tròn, đôi mày cung nối liền sống mũi, mí trên dày khép hờ nhìn xuống, mũi thẳng có cánh,
 * môi đầy với khoé hơi cong (nụ cười từ bi), cằm tròn, má đầy, tai dài có dái tai xỏ lỗ, cổ.
 */
export function headSDF(): SDF {
  const base = unionSmooth(
    [
      ellipsoid(0, 0.05, -0.03, 0.39, 0.46, 0.42), // hộp sọ
      ellipsoid(0, -0.08, 0.08, 0.35, 0.4, 0.34), // khối mặt
      ellipsoid(0.19, -0.12, 0.22, 0.15, 0.14, 0.13), // má
      ellipsoid(-0.19, -0.12, 0.22, 0.15, 0.14, 0.13),
      ellipsoid(0, -0.36, 0.25, 0.12, 0.085, 0.1), // cằm
      capsule(0, -0.3, -0.05, 0, -0.62, -0.05, 0.17), // cổ
    ],
    0.08,
  );
  const sockets = [ellipsoid(0.135, 0.02, 0.42, 0.105, 0.05, 0.07), ellipsoid(-0.135, 0.02, 0.42, 0.105, 0.05, 0.07)];
  const lids = [ellipsoid(0.135, 0.005, 0.362, 0.095, 0.045, 0.05), ellipsoid(-0.135, 0.005, 0.362, 0.095, 0.045, 0.05)];
  const lidSlit = [capsule(0.06, -0.034, 0.405, 0.215, -0.024, 0.372, 0.006), capsule(-0.06, -0.034, 0.405, -0.215, -0.024, 0.372, 0.006)];
  const brows = [
    capsule(0, 0.07, 0.4, 0.13, 0.1, 0.386, 0.012),
    capsule(0.13, 0.1, 0.386, 0.255, 0.062, 0.318, 0.011),
    capsule(0, 0.07, 0.4, -0.13, 0.1, 0.386, 0.012),
    capsule(-0.13, 0.1, 0.386, -0.255, 0.062, 0.318, 0.011),
  ];
  const nose = unionSmooth(
    [
      capsule(0, 0.06, 0.405, 0, -0.1, 0.462, 0.026, 0.034),
      ellipsoid(0, -0.115, 0.46, 0.045, 0.034, 0.04),
      ellipsoid(0.042, -0.125, 0.428, 0.03, 0.026, 0.03),
      ellipsoid(-0.042, -0.125, 0.428, 0.03, 0.026, 0.03),
    ],
    0.02,
  );
  const lips = unionSmooth([ellipsoid(0, -0.19, 0.425, 0.085, 0.024, 0.03), ellipsoid(0, -0.228, 0.42, 0.072, 0.024, 0.03)], 0.01);
  const mouth = [capsule(0, -0.207, 0.45, 0.088, -0.197, 0.418, 0.0055), capsule(0, -0.207, 0.45, -0.088, -0.197, 0.418, 0.0055)];
  const philtrum = ellipsoid(0, -0.158, 0.44, 0.013, 0.026, 0.012);
  const ears = unionSmooth(
    [
      ellipsoid(0.41, 0.0, -0.02, 0.034, 0.13, 0.07),
      ellipsoid(0.415, -0.25, 0.0, 0.036, 0.12, 0.058),
      ellipsoid(-0.41, 0.0, -0.02, 0.034, 0.13, 0.07),
      ellipsoid(-0.415, -0.25, 0.0, 0.036, 0.12, 0.058),
    ],
    0.04,
  );
  const lobeHoles = [ellipsoid(0.425, -0.24, 0.0, 0.03, 0.055, 0.022), ellipsoid(-0.425, -0.24, 0.0, 0.03, 0.055, 0.022)];
  return (x, y, z) => {
    let d = base(x, y, z);
    if (z > 0.15 && y > -0.35 && y < 0.2) {
      for (const k of sockets) d = ssub(d, k(x, y, z), 0.03);
      for (const k of lids) d = smin(d, k(x, y, z), 0.012);
      for (const k of lidSlit) d = ssub(d, k(x, y, z), 0.006);
      for (const k of brows) d = smin(d, k(x, y, z), 0.035);
    }
    if (z > 0.2) {
      d = smin(d, nose(x, y, z), 0.025);
      d = smin(d, lips(x, y, z), 0.014);
      for (const k of mouth) d = ssub(d, k(x, y, z), 0.008);
      d = ssub(d, philtrum(x, y, z), 0.012);
    }
    if (Math.abs(x) > 0.25) {
      d = smin(d, ears(x, y, z), 0.035);
      for (const k of lobeHoles) d = ssub(d, k(x, y, z), 0.01);
    }
    return d;
  };
}

/**
 * Kho lưu kết quả điêu khắc bền vững (app: file trên máy) ⇒ chỉ tính một lần sau khi cài / cập nhật;
 * các lần mở chùa sau đọc lại tức thì. Web không cần (V8 tính nhanh) nên để trống.
 * Đổi hình dạng SDF thì tăng SCULPT_VERSION để bỏ bản cũ.
 */
export interface SculptStore {
  get(key: string): Sculpted | null;
  put(key: string, s: Sculpted): void;
}
export const SCULPT_VERSION = 'v2';
let store: SculptStore | null = null;
export function setSculptStore(s: SculptStore | null): void {
  store = s;
}
const cache = new Map<string, Sculpted>();
function cached(key: string, make: () => Sculpted): Sculpted {
  let s = cache.get(key);
  if (s) return s;
  try {
    s = store?.get(`${SCULPT_VERSION}-${key}`) ?? undefined;
  } catch {
    s = undefined;
  }
  if (!s) {
    s = make();
    try {
      store?.put(`${SCULPT_VERSION}-${key}`, s);
    } catch {
      // ghi đĩa lỗi: vẫn dùng bản trong bộ nhớ
    }
  }
  cache.set(key, s);
  return s;
}

/**
 * Độ mịn điêu khắc: `hi` máy khoẻ, `lo` máy yếu (mặc định trên app), `far` tượng đứng xa camera
 * (tượng lộ thiên ngoài sân — luôn nhìn từ xa ⇒ ít hơn ~55% tam giác, khác biệt không thấy được).
 * Khoá cache 'hi' / 'lo' giữ nguyên như trước để file đã lưu trên máy vẫn dùng được.
 */
export type SculptRes = 'hi' | 'lo' | 'far';
/** Tượng ở xa ⇒ hạ một bậc độ mịn so với tượng trong điện. */
export const farRes = (r: SculptRes): SculptRes => (r === 'hi' ? 'lo' : 'far');
/** Độ mịn điêu khắc theo ngữ cảnh dựng (máy yếu ⇒ lo, tượng ở xa ⇒ hạ thêm một bậc). */
export function sculptRes(ctx: Pick<BuildCtx, 'lod' | 'lite' | 'far'>): SculptRes {
  const r: SculptRes = ctx.lod === 'low' || ctx.lite ? 'lo' : 'hi';
  return ctx.far ? farRes(r) : r;
}
const CELL = {
  body: { hi: 0.04, lo: 0.05, far: 0.075 },
  stand: { hi: 0.036, lo: 0.045, far: 0.068 },
  // lo 0.03 ≈ 9k tam giác, hi 0.02 ≈ 21k (trước 0.022 / 0.016 ⇒ 17k / 33k, nặng hơn cả thân tượng), far ≈ 4k
  head: { hi: 0.02, lo: 0.03, far: 0.045 },
} as const;

/** Thân tượng (cache theo kiểu ấn + độ phân giải): lần sau vào chùa khác không phải tính lại. */
export function buddhaBody(mudra: 'dhyana' | 'earth', rightShoulderBare: boolean, res: SculptRes): Sculpted {
  return cached(`body-${mudra}-${rightShoulderBare ? 1 : 0}-${res}`, () => {
    const f = buddhaBodySDF(mudra, rightShoulderBare);
    return bakeAO(f, surfaceNets(f, [-1.3, 0.6, -0.65], [1.3, 2.38, 1.0], CELL.body[res]));
  });
}

/** Thân Bồ Tát đứng (cache như buddhaBody). */
export function standingBody(pose: 'guanyin' | 'ksitigarbha', res: SculptRes): Sculpted {
  return cached(`stand-${pose}-${res}`, () => {
    const f = standingBodySDF(pose);
    return bakeAO(f, surfaceNets(f, [-0.8, 0.26, -0.5], [0.8, 2.98, 0.62], CELL.stand[res]), 0.035);
  });
}

/** Đầu tượng (cache theo độ phân giải). */
export function sculptedHead(res: SculptRes): Sculpted {
  return cached(`head-${res}`, () => {
    const f = headSDF();
    return bakeAO(f, surfaceNets(f, [-0.5, -0.62, -0.5], [0.5, 0.56, 0.56], CELL.head[res]), 0.02, 1.4);
  });
}

/**
 * Các khối tượng cần cho chùa sắp vào, mỗi khối một việc riêng: gọi lần lượt lúc người dùng đang xem
 * bản đồ (mỗi nhịp một việc) để khi mở chùa không phải tính nữa. `lite` = máy dùng mức đồ hoạ thấp.
 */
export function warmSculptJobs(lite: boolean, theravada: boolean): (() => void)[] {
  const r: SculptRes = lite ? 'lo' : 'hi';
  const mudra = theravada ? 'earth' : 'dhyana';
  return [
    // tượng chính trong điện luôn dùng bản mịn (halls.ts)
    () => buddhaBody(mudra, theravada, 'hi'),
    () => sculptedHead('hi'),
    ...(lite ? [() => buddhaBody(mudra, theravada, r), () => sculptedHead(r)] : []),
    () => standingBody('guanyin', r),
    () => standingBody('ksitigarbha', r),
    // tượng lộ thiên ngoài sân (bản thô hơn, tính rất nhanh)
    () => buddhaBody(mudra, theravada, farRes(r)),
    () => sculptedHead(farRes(r)),
    () => standingBody('guanyin', farRes(r)),
  ];
}
