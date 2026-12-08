import * as THREE from 'three';
import type { Kit } from './kit';
import { lathe } from './geo';

/**
 * Lễ vật dựng thủ tục, gần với đồ thật trên bàn thờ chùa Việt (không file model):
 * bình sen, bình cúc, bình huệ, chậu lan, mâm ngũ quả, mâm chuối – bưởi, đèn hoa sen, đèn bơ.
 * Gốc toạ độ ở đáy giữa món đồ; đơn vị mét (bình hoa cao ~0.55 m).
 */

/** Ô đặt lễ vật trên bàn lễ (toạ độ so với tâm mặt bàn: x ngang, z ra phía người lễ). */
export const ALTAR_SLOTS: { id: string; label: string; x: number; z: number }[] = [
  { id: 'trai-ngoai', label: 'Bên trái ngoài', x: -0.95, z: -0.3 },
  { id: 'trai-trong', label: 'Bên trái trong', x: -0.5, z: -0.33 },
  { id: 'phai-trong', label: 'Bên phải trong', x: 0.5, z: -0.33 },
  { id: 'phai-ngoai', label: 'Bên phải ngoài', x: 0.95, z: -0.3 },
  { id: 'truoc-trai', label: 'Phía trước trái', x: -0.62, z: 0.36 },
  { id: 'truoc-phai', label: 'Phía trước phải', x: 0.62, z: 0.36 },
];

export type OfferingKind = 'flower' | 'fruit' | 'lamp';

const geoCache = new WeakMap<Kit, Map<string, THREE.BufferGeometry>>();
function cached(kit: Kit, key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let m = geoCache.get(kit);
  if (!m) geoCache.set(kit, (m = new Map()));
  let g = m.get(key);
  if (!g) m.set(key, (g = kit.track(make())));
  return g;
}

/** Cánh hoa cong lòng chảo, nhọn đầu (mọc theo +y, mặt lõm quay về +z). */
export function petalGeometry(len: number, width: number, cup: number, rows = 8, cols = 6): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    const w = width * Math.pow(Math.sin(Math.PI * Math.min(0.999, t * 0.92 + 0.04)), 0.75) * (1 - 0.25 * t);
    for (let c = 0; c <= cols; c++) {
      const s = (c / cols) * 2 - 1;
      const x = s * w;
      const y = t * len;
      const z = -(s * s) * w * cup + t * t * len * 0.18; // lòng chảo + uốn ra ngoài ở chóp
      pos.push(x, y, z);
    }
  }
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      idx.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function add(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: number | [number, number, number] = 1): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz, 'YXZ');
  if (typeof s === 'number') m.scale.setScalar(s);
  else m.scale.set(...s);
  m.castShadow = false;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Một bông sen nở: 3 vòng cánh (trong khép, ngoài xoè), gương sen vàng. */
function lotus(kit: Kit, parent: THREE.Object3D, x: number, y: number, z: number, color: number, s = 1, open = 1): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(s);
  parent.add(g);
  const petal = cached(kit, 'petal-lotus', () => petalGeometry(0.11, 0.045, 0.9));
  const pink = kit.std(color, { rough: 0.55, side: THREE.DoubleSide });
  const light = kit.std(new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45).getHex(), { rough: 0.55, side: THREE.DoubleSide });
  const rings: [n: number, tilt: number, r: number, mat: THREE.Material, sc: number][] = [
    [5, 0.25, 0.01, light, 0.8],
    [7, 0.55 * open, 0.02, pink, 0.95],
    [9, 0.95 * open, 0.03, pink, 1],
  ];
  rings.forEach(([n, tilt, r, mat, sc], k) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + k * 0.35;
      add(g, petal, mat, Math.sin(a) * r, 0, Math.cos(a) * r, -tilt, a + Math.PI, 0, sc);
    }
  });
  add(g, cached(kit, 'seedpod', () => new THREE.CylinderGeometry(0.022, 0.014, 0.03, 12)), kit.std(0xd9c24a, { rough: 0.7 }), 0, 0.03, 0);
}

function stem(kit: Kit, parent: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, bend: number, radius = 0.006): void {
  const mid = from.clone().lerp(to, 0.5).add(new THREE.Vector3(bend, 0, bend * 0.5));
  const geo = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, mid, to), 8, radius, 5);
  add(parent, kit.track(geo), kit.std(0x4f7a2e, { rough: 0.8 }), 0, 0, 0);
}

/** Bình gốm men lam (bình cắm hoa trên bàn thờ). */
function vase(kit: Kit, parent: THREE.Object3D, color = 0x2f5f9e): number {
  const geo = cached(kit, 'vase', () => lathe([[0, 0], [0.05, 0], [0.065, 0.03], [0.08, 0.1], [0.06, 0.18], [0.035, 0.22], [0.04, 0.25], [0.035, 0.26]], 18));
  add(parent, geo, kit.std(color, { rough: 0.25, metal: 0.05 }), 0, 0, 0);
  add(parent, cached(kit, 'vase-band', () => new THREE.TorusGeometry(0.078, 0.006, 6, 24)), kit.gold(0xd4a73c, 0.3), 0, 0.1, 0, Math.PI / 2);
  // đánh dấu bình để khi cầm trên tay chỉ còn bó hoa (ôm hoa vào lòng, chưa cắm bình)
  for (const c of parent.children.slice(-2)) c.userData.vase = true;
  parent.userData.vaseTop = 0.25;
  return 0.25;
}

function fruitSphere(kit: Kit, parent: THREE.Object3D, x: number, y: number, z: number, r: number, color: number, stretch: [number, number, number] = [1, 1, 1], rough = 0.45): void {
  add(parent, cached(kit, 'fruit', () => new THREE.SphereGeometry(1, 14, 10)), kit.std(color, { rough }), x, y, z, 0, 0, 0, [r * stretch[0], r * stretch[1], r * stretch[2]]);
}

function banana(kit: Kit, parent: THREE.Object3D, x: number, y: number, z: number, ry: number, color: number, n = 5): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  parent.add(g);
  const geo = cached(kit, 'banana', () => {
    const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.08, 0.06, 0), new THREE.Vector3(0.17, 0.02, 0));
    return new THREE.TubeGeometry(c, 10, 0.018, 6);
  });
  const mat = kit.std(color, { rough: 0.6 });
  for (let i = 0; i < n; i++) add(g, geo, mat, 0, i * 0.012, (i - (n - 1) / 2) * 0.034, 0, 0, -0.15 + (i % 2) * 0.05);
  add(g, cached(kit, 'banana-crown', () => new THREE.CylinderGeometry(0.02, 0.025, 0.05, 6)), kit.std(0x5a6a2a, { rough: 0.8 }), -0.01, 0.02, 0, 0, 0, Math.PI / 2);
}

/** Dựng lễ vật theo mã vật phẩm trong cửa hàng (src/data/catalog.ts). */
export function buildOffering(kit: Kit, itemId: string, kind: OfferingKind, color: number): THREE.Group {
  const g = new THREE.Group();
  g.userData.dynamic = true;
  if (kind === 'flower') {
    if (itemId === 'hoa-lan') {
      // Chậu lan hồ điệp: cành cong, hoa 5 cánh xoè dẹt
      add(g, cached(kit, 'pot', () => lathe([[0, 0], [0.06, 0], [0.08, 0.12], [0.085, 0.13], [0, 0.13]], 16)), kit.std(0xf4efe6, { rough: 0.3 }), 0, 0, 0);
      for (const s of [-1, 1]) add(g, cached(kit, 'orchid-leaf', () => new THREE.SphereGeometry(1, 10, 6)), kit.std(0x2f6a2a, { rough: 0.6 }), s * 0.07, 0.14, 0, 0, 0, s * 0.3, [0.09, 0.015, 0.035]);
      const top = new THREE.Vector3(0.12, 0.45, 0);
      stem(kit, g, new THREE.Vector3(0, 0.12, 0), top, -0.08, 0.004);
      const petal = cached(kit, 'petal-orchid', () => petalGeometry(0.045, 0.03, 0.15, 5, 4));
      const mat = kit.std(color, { rough: 0.5, side: THREE.DoubleSide });
      for (let k = 0; k < 6; k++) {
        const t = k / 5;
        const p = new THREE.Vector3(0.02 + t * 0.12, 0.38 + Math.sin(t * Math.PI) * 0.08 - t * 0.05, 0.02);
        for (let i = 0; i < 5; i++) add(g, petal, mat, p.x, p.y, p.z, -Math.PI / 2 + 0.25, 0, (i / 5) * Math.PI * 2, 1 - t * 0.35);
        add(g, cached(kit, 'orchid-lip', () => new THREE.SphereGeometry(0.008, 6, 4)), kit.std(0xf2d24a), p.x, p.y, p.z + 0.012);
      }
      return g;
    }
    const top = vase(kit, g, itemId === 'hoa-cuc' ? 0xc9a24a : itemId === 'hoa-hue' ? 0x3d6fa8 : 0x2f5f9e);
    if (itemId === 'hoa-cuc') {
      // Bình cúc: các bông cúc đại đoá kết từ nhiều cánh nhỏ
      const petal = cached(kit, 'petal-mum', () => new THREE.SphereGeometry(1, 5, 4));
      const mat = kit.std(color, { rough: 0.6 });
      const heads: [number, number, number][] = [[0, 0.5, 0], [-0.08, 0.44, 0.04], [0.08, 0.45, 0.03], [-0.04, 0.42, -0.07], [0.05, 0.4, -0.06]];
      for (const [x, y, z] of heads) {
        stem(kit, g, new THREE.Vector3(0, top, 0), new THREE.Vector3(x, y, z), x * 0.4);
        for (let i = 0; i < 34; i++) {
          const a = i * 2.39996;
          const r = Math.sqrt(i / 34);
          add(g, petal, mat, x + Math.cos(a) * r * 0.045, y + (1 - r) * 0.025, z + Math.sin(a) * r * 0.045, 0, -a, Math.PI / 2 - r * 1.1, [0.02, 0.006, 0.008]);
        }
      }
      return g;
    }
    if (itemId === 'hoa-hue') {
      // Bình huệ: nhánh thẳng, nụ và hoa trắng nhỏ dọc thân
      const bud = cached(kit, 'tuberose', () => new THREE.ConeGeometry(0.012, 0.04, 6));
      const mat = kit.std(color, { rough: 0.5 });
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        const tip = new THREE.Vector3(Math.cos(a) * 0.06, 0.6 + (k % 2) * 0.05, Math.sin(a) * 0.06);
        stem(kit, g, new THREE.Vector3(0, top, 0), tip, Math.cos(a) * 0.02, 0.005);
        for (let i = 0; i < 7; i++) {
          const t = 0.55 + i * 0.065;
          const p = new THREE.Vector3(0, top, 0).lerp(tip, t);
          add(g, bud, mat, p.x + Math.cos(a + i) * 0.012, p.y, p.z + Math.sin(a + i) * 0.012, Math.PI, 0, 0.4 * Math.sin(i), 1 - i * 0.06);
        }
      }
      return g;
    }
    // Bình sen: 3 bông nở + 2 nụ + 1 lá sen
    const blooms: [number, number, number, number][] = [[0, 0.55, 0, 1], [-0.09, 0.47, 0.05, 0.85], [0.09, 0.48, -0.03, 0.9]];
    for (const [x, y, z, s] of blooms) {
      stem(kit, g, new THREE.Vector3(0, top, 0), new THREE.Vector3(x, y, z), x * 0.5);
      lotus(kit, g, x, y, z, color, s);
    }
    const bud = cached(kit, 'lotus-bud', () => lathe([[0, 0], [0.025, 0.02], [0.03, 0.05], [0.018, 0.09], [0, 0.11]], 10));
    for (const [x, z] of [[-0.05, -0.08], [0.06, 0.07]]) {
      stem(kit, g, new THREE.Vector3(0, top, 0), new THREE.Vector3(x, 0.5, z), 0.02);
      add(g, bud, kit.std(color, { rough: 0.55 }), x, 0.5, z);
    }
    add(g, cached(kit, 'lotus-leaf', () => new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2)), kit.std(0x3f7a33, { rough: 0.6, side: THREE.DoubleSide }), 0.1, 0.36, 0.08, 0.5, 0, -0.4, [0.08, 0.02, 0.08]);
    return g;
  }

  if (kind === 'fruit') {
    // Mâm bồng gỗ sơn son thếp vàng
    add(g, cached(kit, 'tray', () => lathe([[0, 0], [0.09, 0], [0.06, 0.03], [0.04, 0.07], [0.07, 0.09], [0.2, 0.1], [0.21, 0.12], [0, 0.11]], 22)), kit.gold(0xd4a73c, 0.35), 0, 0, 0);
    const y0 = 0.12;
    if (itemId === 'mam-chuoi-buoi') {
      banana(kit, g, -0.12, y0 + 0.01, 0, 0.2, 0x8fae3a, 6);
      banana(kit, g, -0.12, y0 + 0.04, 0.02, -0.25, 0x9cb844, 5);
      fruitSphere(kit, g, 0.03, y0 + 0.12, 0, 0.1, 0xd9d24a, [1, 1.1, 1], 0.55);
      add(g, cached(kit, 'fruit-cap', () => new THREE.CylinderGeometry(0.008, 0.012, 0.03, 6)), kit.std(0x4f6a2a), 0.03, y0 + 0.24, 0);
      return g;
    }
    // Mâm ngũ quả: bưởi giữa, cam, táo, thanh long, nho, nải chuối
    banana(kit, g, -0.16, y0 + 0.01, -0.02, 0.3, 0xf2cf3a, 5);
    fruitSphere(kit, g, 0, y0 + 0.13, 0, 0.095, 0xc8cf48, [1, 1.08, 1], 0.55);
    for (const [x, z, c] of [[0.12, 0.07, 0xff8c1a], [0.11, -0.08, 0xff9a2a], [-0.02, 0.13, 0xff8c1a]] as const) fruitSphere(kit, g, x, y0 + 0.055, z, 0.05, c, [1, 0.95, 1], 0.7);
    for (const [x, z] of [[0.05, -0.13], [-0.1, 0.1]]) fruitSphere(kit, g, x, y0 + 0.05, z, 0.048, 0xc8262a, [1, 0.9, 1], 0.35);
    // thanh long: hồng, có vảy xanh
    const dx = 0.15;
    const dz = 0.0;
    fruitSphere(kit, g, dx, y0 + 0.08, dz, 0.055, 0xd8326e, [0.9, 1.3, 0.9], 0.5);
    const scale = cached(kit, 'scale', () => new THREE.ConeGeometry(0.012, 0.035, 4));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      add(g, scale, kit.std(i % 2 ? 0x7aa43a : 0xd8326e, { rough: 0.6 }), dx + Math.cos(a) * 0.05, y0 + 0.08 + (i % 3) * 0.025 - 0.02, dz + Math.sin(a) * 0.05, 0, -a, Math.PI / 2 - 0.6);
    }
    // chùm nho
    for (let i = 0; i < 12; i++) fruitSphere(kit, g, -0.08 + (i % 3) * 0.022, y0 + 0.03 + Math.floor(i / 3) * 0.02, -0.12 + (i % 2) * 0.015, 0.014, 0x5a2a6e, [1, 1, 1], 0.3);
    return g;
  }

  // Đèn
  if (itemId === 'den-duoc') {
    // Đèn bơ Himalaya: chân cốc đồng, bấc vàng
    add(g, cached(kit, 'butter', () => lathe([[0, 0], [0.04, 0], [0.025, 0.02], [0.012, 0.06], [0.03, 0.08], [0.045, 0.1], [0.045, 0.11], [0, 0.105]], 16)), kit.gold(0xc9902f, 0.25), 0, 0, 0);
  } else {
    // Đèn hoa sen: đế + đài sen nhỏ đỡ ngọn nến
    add(g, cached(kit, 'lamp-base', () => lathe([[0, 0], [0.045, 0], [0.04, 0.015], [0.015, 0.03], [0.015, 0.05], [0, 0.05]], 14)), kit.gold(0xd4a73c, 0.3), 0, 0, 0);
    const petal = cached(kit, 'petal-lamp', () => petalGeometry(0.05, 0.022, 0.8, 5, 4));
    const pm = kit.std(color === 0xffb347 ? 0xf2a6b8 : color, { rough: 0.5, side: THREE.DoubleSide });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      add(g, petal, pm, Math.sin(a) * 0.012, 0.05, Math.cos(a) * 0.012, -0.8, a + Math.PI, 0);
    }
    add(g, cached(kit, 'candle', () => new THREE.CylinderGeometry(0.018, 0.018, 0.05, 10)), kit.std(0xfff3d6, { rough: 0.8 }), 0, 0.075, 0);
  }
  const flame = add(g, cached(kit, 'flame', () => new THREE.SphereGeometry(0.012, 8, 6)), kit.glow(0xffb347, 4), 0, itemId === 'den-duoc' ? 0.125 : 0.115, 0, 0, 0, 0, [1, 2, 1]);
  flame.userData.flame = true;
  return g;
}

/** Ngọn lửa đèn lay nhẹ (gọi mỗi khung hình cho các nhóm lễ vật đang có đèn). */
export function flickerFlames(root: THREE.Object3D, t: number): void {
  root.traverse((o) => {
    if (o.userData.flame) {
      const k = 1 + Math.sin(t * 13 + o.id) * 0.12 + Math.sin(t * 7.3 + o.id * 0.7) * 0.08;
      o.scale.set(k, 2 * k, k);
    }
  });
}
