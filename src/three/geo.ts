import * as THREE from 'three';

/**
 * Hình học mái chùa dựng thủ tục (procedural), không cần file model.
 * Mái lõm (concave) + đầu đao cong vút ở góc — đặc trưng mái chùa Á Đông.
 */

export interface RoofSurface {
  geometry: THREE.BufferGeometry;
  /** Vòng mép mái (đã cong vút), dùng để chạy viền / đặt đầu đao. */
  eave: THREE.Vector3[];
  /** Chỉ số các điểm góc trong `eave`. */
  cornerIdx: number[];
  /** Đường sống mái từ góc lên nóc, mỗi góc 1 mảng điểm. */
  hips: THREE.Vector3[][];
  ridgeHalf: number;
  rise: number;
}

interface LoftOpts {
  rise: number;
  upturn: number;
  flare: number;
  segV: number;
  /** >1: mái lõm, càng lớn càng lõm. */
  concave: number;
  tile: number;
}

/** Dựng mặt mái nối vòng mép (ring) tới vòng đỉnh (top) — dùng chung cho mái chữ nhật và mái đa giác. */
function loft(
  ring: { x: number; z: number; c: number; dir: THREE.Vector2 }[],
  top: { x: number; z: number }[],
  corners: number[],
  o: LoftOpts,
): Omit<RoofSurface, 'ridgeHalf'> {
  const N = ring.length;
  const V = o.segV;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const eave: THREE.Vector3[] = [];
  let perim = 0;
  const p = new THREE.Vector3();

  for (let i = 0; i < N; i++) {
    const r = ring[i];
    if (i > 0) perim += Math.hypot(r.x - ring[i - 1].x, r.z - ring[i - 1].z);
    const ex = r.x + r.dir.x * o.flare * r.c;
    const ez = r.z + r.dir.y * o.flare * r.c;
    const ey = o.upturn * r.c;
    const slope = Math.hypot(ex - top[i].x, ez - top[i].z) + o.rise;
    for (let j = 0; j <= V; j++) {
      const s = j / V;
      p.set(
        ex + (top[i].x - ex) * s,
        o.rise * Math.pow(s, o.concave) + ey * (1 - s) * (1 - s),
        ez + (top[i].z - ez) * s,
      );
      pos.push(p.x, p.y, p.z);
      uv.push(perim / o.tile, (s * slope) / o.tile);
      if (j === 0) eave.push(p.clone());
    }
  }
  for (let i = 0; i < N - 1; i++) {
    for (let j = 0; j < V; j++) {
      const a = i * (V + 1) + j;
      const b = (i + 1) * (V + 1) + j;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();

  const hips = corners.map((ci) => {
    const pts: THREE.Vector3[] = [];
    for (let j = 0; j <= V; j += Math.max(1, Math.floor(V / 6))) {
      const k = ci * (V + 1) + j;
      pts.push(new THREE.Vector3(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]));
    }
    const k = ci * (V + 1) + V;
    pts.push(new THREE.Vector3(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]));
    return pts;
  });
  return { geometry: g, eave, cornerIdx: corners, hips, rise: o.rise };
}

export interface HipRoofOpts {
  hw: number; // nửa chiều ngang tại mép mái
  hd: number; // nửa chiều sâu tại mép mái
  rise: number;
  upturn?: number;
  flare?: number;
  ridgeHalf?: number;
  concave?: number;
  seg?: number;
  segV?: number;
  tile?: number;
}

/** Mái chữ nhật 4 mái (mái chùa Bắc bộ, Trúc Lâm, Khmer khi ridgeHalf ~ hw). */
export function curvedHipRoof(o: HipRoofOpts): RoofSurface {
  const seg = o.seg ?? 14;
  const ridgeHalf = o.ridgeHalf ?? Math.max(o.hw - o.hd * 0.9, o.hw * 0.18);
  const ring: { x: number; z: number; c: number; dir: THREE.Vector2 }[] = [];
  const top: { x: number; z: number }[] = [];
  const corners: number[] = [];
  // 4 cạnh: trước(+z) → phải(+x) → sau(-z) → trái(-x)
  const edges: [number, number, number, number][] = [
    [-o.hw, o.hd, o.hw, o.hd],
    [o.hw, o.hd, o.hw, -o.hd],
    [o.hw, -o.hd, -o.hw, -o.hd],
    [-o.hw, -o.hd, -o.hw, o.hd],
  ];
  edges.forEach(([x0, z0, x1, z1]) => {
    for (let k = 0; k < seg; k++) {
      const t = k / seg;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      const nx = x / o.hw;
      const nz = z / o.hd;
      const c = Math.pow(Math.abs(nx) * Math.abs(nz), 4);
      if (k === 0) corners.push(ring.length);
      ring.push({ x, z, c, dir: new THREE.Vector2(Math.sign(x) || 0, Math.sign(z) || 0).normalize() });
      top.push({ x: nx * ridgeHalf, z: nz * o.hd * 0.03 });
    }
  });
  ring.push({ ...ring[0], dir: ring[0].dir.clone() });
  top.push({ ...top[0] });
  const s = loft(ring, top, corners, {
    rise: o.rise,
    upturn: o.upturn ?? 0.8,
    flare: o.flare ?? 0.5,
    segV: o.segV ?? 10,
    concave: o.concave ?? 1.7,
    tile: o.tile ?? 1.6,
  });
  return { ...s, ridgeHalf };
}

export interface PolyRoofOpts {
  sides: number;
  radius: number; // bán kính tại mép mái (tới đỉnh đa giác)
  rise: number;
  upturn?: number;
  flare?: number;
  concave?: number;
  seg?: number;
  segV?: number;
  rotation?: number;
  tile?: number;
}

/** Mái đa giác chụm về 1 đỉnh (chánh điện bát giác, tháp nhiều tầng). */
export function curvedPolyRoof(o: PolyRoofOpts): RoofSurface {
  const seg = o.seg ?? 8;
  const rot = o.rotation ?? Math.PI / o.sides;
  const ring: { x: number; z: number; c: number; dir: THREE.Vector2 }[] = [];
  const top: { x: number; z: number }[] = [];
  const corners: number[] = [];
  const vtx = (i: number) => {
    const a = rot + (i / o.sides) * Math.PI * 2;
    return new THREE.Vector2(Math.cos(a) * o.radius, Math.sin(a) * o.radius);
  };
  for (let i = 0; i < o.sides; i++) {
    const A = vtx(i);
    const B = vtx(i + 1);
    for (let k = 0; k < seg; k++) {
      const t = k / seg;
      const x = A.x + (B.x - A.x) * t;
      const z = A.y + (B.y - A.y) * t;
      const c = Math.max(Math.pow(1 - t, 5), Math.pow(t, 5));
      if (k === 0) corners.push(ring.length);
      const dir = new THREE.Vector2(x, z).normalize();
      ring.push({ x, z, c, dir });
      top.push({ x: dir.x * 0.02, z: dir.y * 0.02 });
    }
  }
  ring.push({ ...ring[0], dir: ring[0].dir.clone() });
  top.push({ ...top[0] });
  const s = loft(ring, top, corners, {
    rise: o.rise,
    upturn: o.upturn ?? 0.6,
    flare: o.flare ?? 0.35,
    segV: o.segV ?? 8,
    concave: o.concave ?? 1.6,
    tile: o.tile ?? 1.4,
  });
  return { ...s, ridgeHalf: 0 };
}

/** Hộp thót dần lên trên (tường tu viện Himalaya). */
export function taperedBox(w: number, h: number, d: number, taper: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > 0) {
      p.setX(i, p.getX(i) * (1 - taper));
      p.setZ(i, p.getZ(i) * (1 - taper));
    }
  }
  g.computeVertexNormals();
  return g;
}

/** Đầu đao: đường cong vút lên từ góc mái. */
export function eaveHornCurve(corner: THREE.Vector3, scale: number, vertical = 1): THREE.CatmullRomCurve3 {
  const out = new THREE.Vector3(corner.x, 0, corner.z).normalize();
  const p = (o: number, y: number) =>
    new THREE.Vector3(corner.x + out.x * o * scale, corner.y + y * scale * vertical, corner.z + out.z * o * scale);
  // đầu đao cong vút như ngọn lửa / lá đề: vươn ra rồi hất lên, chóp hơi quặp vào (không cuộn tròn như móc câu)
  return new THREE.CatmullRomCurve3([p(-0.3, -0.05), p(0, 0), p(0.42, 0.14), p(0.66, 0.46), p(0.74, 0.84), p(0.64, 1.02)]);
}

/** Ống thuôn dần (gốc to, chóp nhỏ): đầu đao, râu rồng… */
export function taperTube(curve: THREE.Curve<THREE.Vector3>, r0: number, r1: number, seg = 16, rs = 6): THREE.TubeGeometry {
  const g = new THREE.TubeGeometry(curve, seg, 1, rs, false);
  const p = g.attributes.position as THREE.BufferAttribute;
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    curve.getPointAt(t, c);
    const r = r0 + (r1 - r0) * Math.pow(t, 0.8);
    for (let j = 0; j <= rs; j++) {
      const k = i * (rs + 1) + j;
      v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

/** Profile lathe tiện lợi: [bán kính, cao] */
export function lathe(profile: [number, number][], seg = 24): THREE.LatheGeometry {
  return new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    seg,
  );
}
