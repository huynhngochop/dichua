import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BuildCtx } from './ctx';
import type { TreeKind } from './styles';
import type { LeafShape } from './kit';

/**
 * Cây dựng thủ tục gần với cây thật: thân + cành phân nhánh (gộp 1 hình học), tán là các "thẻ lá"
 * có hình nhiều chiếc lá (texture nền trong suốt), pháp tuyến hướng ra ngoài tán để ánh sáng mềm như tán thật.
 * Mỗi loài 2 InstancedMesh (gỗ + lá) cho cả khu chùa ⇒ vài draw call.
 */
export interface TreeSpot {
  kind: TreeKind;
  x: number;
  z: number;
  y?: number;
  s: number;
  ry: number;
}

interface Template {
  wood: THREE.BufferGeometry;
  leaves: THREE.BufferGeometry;
  leafShape: LeafShape;
  /** Màu lá riêng của loài (null = màu lá theo tông). */
  leafColor?: number;
  /** Màu gỗ (thân tre, thân cau có màu riêng). */
  woodColor: number;
  flowers?: THREE.BufferGeometry;
}

const UP = new THREE.Vector3(0, 1, 0);

function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** Đoạn cành từ a tới b (bán kính ra, rb). */
function limb(a0: THREE.Vector3, b0: THREE.Vector3, ra: number, rb: number, seg: number): THREE.BufferGeometry {
  // nối dài hai đầu một chút để khớp cành liền nhau, không hở
  const dir = b0.clone().sub(a0).normalize();
  const a = a0.clone().addScaledVector(dir, -ra * 0.5);
  const b = b0.clone().addScaledVector(dir, rb * 0.5);
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(rb, ra, len, seg, 1, true);
  g.translate(0, len / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize());
  g.applyQuaternion(q);
  g.translate(a.x, a.y, a.z);
  return g;
}

/** Thẻ lá đặt tại p, hướng ngẫu nhiên; pháp tuyến hướng ra khỏi tâm tán `center`. */
function card(p: THREE.Vector3, size: number, r: () => number, center: THREE.Vector3, up = 0.35): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(size, size);
  g.rotateX(-Math.PI / 2 + (r() - 0.5) * 2 * (1 - up) + up);
  g.rotateY(r() * Math.PI * 2);
  g.translate(p.x, p.y, p.z);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nor = g.attributes.normal as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).sub(center).normalize();
    nor.setXYZ(i, v.x, v.y * 0.7 + 0.3, v.z);
  }
  return g;
}

const clean = (list: THREE.BufferGeometry[]) =>
  list.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv' && k !== 'color') n.deleteAttribute(k);
    return n;
  });
function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = mergeGeometries(clean(list), false)!;
  list.forEach((g) => g.dispose());
  return out;
}

/**
 * Cây tán vòm như cây thật (bồ đề, đa, sứ): các "chùm lá" rải trên mặt vòm tán (elip), mỗi chùm có
 * một cành chạy từ ngọn thân ra tới nó ⇒ cành nào cũng mang lá, tán dày đều; thẻ lá phủ cả lớp trong.
 * Đa: nhiều thân quấn vào nhau, cành vươn ngang, rễ phụ thả từ cành xuống đất.
 */
function crownTree(o: {
  seed: number;
  trunks: number;
  trunkH: number;
  trunkR: number;
  crown: { y: number; rx: number; ry: number };
  clumps: number;
  perClump: number;
  cardSize: number;
  low: boolean;
  aerial?: number;
  roots?: number;
}): { wood: THREE.BufferGeometry; leaves: THREE.BufferGeometry; tips: THREE.Vector3[] } {
  const r = rng(o.seed);
  const wood: THREE.BufferGeometry[] = [];
  const seg = o.low ? 5 : 9;
  const tops: THREE.Vector3[] = [];
  // thân (một hoặc nhiều thân quấn nhau, hơi nghiêng ra)
  for (let k = 0; k < o.trunks; k++) {
    const a = (k / o.trunks) * Math.PI * 2 + r();
    const off = o.trunks > 1 ? o.trunkR * 0.55 : 0;
    const base = new THREE.Vector3(Math.cos(a) * off, 0, Math.sin(a) * off);
    const mid = new THREE.Vector3(Math.cos(a) * off * 0.6 + (r() - 0.5) * 0.3, o.trunkH * 0.55, Math.sin(a) * off * 0.6 + (r() - 0.5) * 0.3);
    const top = new THREE.Vector3(Math.cos(a) * off * 1.3 + (r() - 0.5) * 0.5, o.trunkH, Math.sin(a) * off * 1.3 + (r() - 0.5) * 0.5);
    const rr = o.trunkR / Math.sqrt(o.trunks);
    wood.push(limb(base, mid, rr * 1.15, rr, seg), limb(mid, top, rr, rr * 0.8, seg));
    tops.push(top);
  }
  // rễ nổi / rễ bạnh quanh gốc
  const nRoots = o.low ? 0 : (o.roots ?? 5);
  for (let i = 0; i < nRoots; i++) {
    const a = (i / nRoots) * Math.PI * 2 + r() * 0.5;
    const R = o.trunkR * (2 + r() * 1.2);
    wood.push(limb(new THREE.Vector3(0, o.trunkH * 0.12, 0), new THREE.Vector3(Math.cos(a) * R, -0.05, Math.sin(a) * R), o.trunkR * 0.42, o.trunkR * 0.1, 5));
  }
  // chùm lá trên mặt vòm tán (nửa trên + vành), phân bố đều kiểu xoắn vàng
  const C = new THREE.Vector3(0, o.crown.y, 0);
  const tips: THREE.Vector3[] = [];
  const n = o.low ? Math.ceil(o.clumps * 0.55) : o.clumps;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const yy = 1 - t * 1.35; // từ đỉnh xuống hơi dưới vành
    const rad = Math.sqrt(Math.max(0, 1 - Math.min(1, yy * yy)));
    const phi = i * 2.39996 + r() * 0.3;
    const k = 0.78 + r() * 0.22;
    tips.push(new THREE.Vector3(Math.cos(phi) * rad * o.crown.rx * k, o.crown.y + Math.max(-0.45, yy) * o.crown.ry * k, Math.sin(phi) * rad * o.crown.rx * k));
  }
  // cành chính (5–7) toả từ ngọn thân ra giữa tán; cành con từ đầu cành chính gần nhất tới từng chùm lá
  const scaffold: THREE.Vector3[] = [];
  const nS = 5 + Math.floor(r() * 3);
  for (let i = 0; i < nS; i++) {
    const a = (i / nS) * Math.PI * 2 + r() * 0.6;
    const from = tops[i % tops.length];
    const end = new THREE.Vector3(Math.cos(a) * o.crown.rx * (0.42 + r() * 0.2), o.crown.y - o.crown.ry * (0.15 + r() * 0.25), Math.sin(a) * o.crown.rx * (0.42 + r() * 0.2));
    const mid = from.clone().lerp(end, 0.5).add(new THREE.Vector3(0, 0.3 + r() * 0.4, 0));
    const rb = (o.trunkR / Math.sqrt(o.trunks)) * 0.62;
    wood.push(limb(from, mid, rb, rb * 0.75, o.low ? 5 : 7), limb(mid, end, rb * 0.75, rb * 0.5, o.low ? 4 : 6));
    scaffold.push(end);
  }
  const branchPts: THREE.Vector3[] = [...scaffold];
  for (const tip of tips) {
    const from = scaffold.reduce((b, p) => (p.distanceToSquared(tip) < b.distanceToSquared(tip) ? p : b), scaffold[0]);
    const bend = from.clone().lerp(tip, 0.5).add(new THREE.Vector3((r() - 0.5) * 0.4, 0.15 + r() * 0.3, (r() - 0.5) * 0.4));
    const rb = o.trunkR * 0.16;
    wood.push(limb(from, bend, rb, rb * 0.6, 4), limb(bend, tip, rb * 0.6, rb * 0.2, 3));
    branchPts.push(bend);
  }
  // rễ phụ của cây đa: thả thẳng từ cành xuống đất
  if (o.aerial && !o.low) {
    for (let i = 0; i < o.aerial; i++) {
      const p = branchPts[Math.floor(r() * branchPts.length)].clone().lerp(tips[Math.floor(r() * tips.length)], r() * 0.6);
      if (Math.hypot(p.x, p.z) < o.trunkR * 1.6) continue;
      const rr = 0.02 + r() * r() * 0.09;
      const sway = new THREE.Vector3((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3);
      // rễ già cắm xuống đất; rễ non còn lơ lửng
      const end = new THREE.Vector3(p.x, r() < 0.6 ? -0.05 : p.y * (0.25 + r() * 0.45), p.z).add(sway);
      wood.push(limb(end, p, rr * 1.6, rr, 4));
    }
  }
  // thẻ lá: dày quanh từng chùm + một lớp lấp lòng tán
  const cards: THREE.BufferGeometry[] = [];
  const per = o.low ? Math.ceil(o.perClump * 0.6) : o.perClump;
  for (const tip of tips)
    for (let i = 0; i < per; i++) {
      const p = tip.clone().add(new THREE.Vector3((r() - 0.5) * 1.3, (r() - 0.35) * 0.9, (r() - 0.5) * 1.3).multiplyScalar(o.cardSize));
      cards.push(card(p, o.cardSize * (0.85 + r() * 0.5), r, C));
    }
  const inner = o.low ? 6 : Math.round(n * 0.8);
  for (let i = 0; i < inner; i++) {
    const p = C.clone().add(new THREE.Vector3((r() - 0.5) * o.crown.rx * 1.1, (r() - 0.4) * o.crown.ry * 0.9, (r() - 0.5) * o.crown.rx * 1.1));
    cards.push(card(p, o.cardSize * 1.2, r, C));
  }
  return { wood: merge(wood), leaves: merge(cards), tips };
}

/**
 * Tô màu đỉnh cho lá (giả bóng khuất): lòng tán & phía dưới tối, ngọn & mặt ngoài sáng hơi ngả vàng
 * ⇒ tán có khối như cây thật thay vì một màu xanh phẳng.
 */
function shadeLeaves(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const c = bb.getCenter(new THREE.Vector3());
  const half = bb.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const dx = (pos.getX(i) - c.x) / (half.x || 1);
    const dy = (pos.getY(i) - c.y) / (half.y || 1);
    const dz = (pos.getZ(i) - c.z) / (half.z || 1);
    const out = Math.min(1, Math.sqrt(dx * dx + dy * dy + dz * dz));
    const b = Math.min(1.12, Math.max(0.38, 0.42 + 0.45 * out + 0.22 * dy));
    col[i * 3] = b * (1 + Math.max(0, dy) * 0.08);
    col[i * 3 + 1] = b;
    col[i * 3 + 2] = b * 0.86;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

/**
 * Khuôn cây dựng một lần mỗi phiên (cùng hạt giống ⇒ cùng hình), các chùa sau dùng lại.
 * Rời chùa, Kit.dispose() chỉ giải phóng bản trên GPU; three tự tải lên lại từ mảng đỉnh còn giữ.
 */
const TEMPLATES = new Map<string, Template>();
export function template(kind: TreeKind, low: boolean): Template {
  const key = kind + (low ? ':lo' : ':hi');
  let t = TEMPLATES.get(key);
  if (!t) {
    t = templateRaw(kind, low);
    t.leaves = shadeLeaves(t.leaves);
    TEMPLATES.set(key, t);
  }
  return t;
}

function templateRaw(kind: TreeKind, low: boolean): Template {
  switch (kind) {
    case 'bodhi': {
      // Bồ đề: thân xám bạc có rễ bạnh, tán vòm rộng, lá hình tim đuôi nhọn
      const t = crownTree({ seed: 11, trunks: 2, trunkH: 3.6, trunkR: 0.62, crown: { y: 6.4, rx: 5.2, ry: 3.4 }, clumps: 32, perClump: 8, cardSize: 1.7, low, roots: 7 });
      return { wood: t.wood, leaves: t.leaves, leafShape: 'heart', woodColor: 0x8c8274, leafColor: 0x4f7f34 };
    }
    case 'banyan': {
      // Đa: gốc to nhiều thân quấn, tán xoè rộng thấp, rễ phụ buông xuống đất, lá nhỏ dày
      const t = crownTree({ seed: 17, trunks: 4, trunkH: 3.0, trunkR: 1.1, crown: { y: 5.6, rx: 7.2, ry: 3.1 }, clumps: 44, perClump: 8, cardSize: 1.85, low, aerial: 28, roots: 9 });
      return { wood: t.wood, leaves: t.leaves, leafShape: 'small', woodColor: 0x6e6152, leafColor: 0x3f6a2c };
    }
    case 'frangipani': {
      // Sứ (đại): thân mập chia nhánh sớm, tán thưa tròn, chùm hoa trắng nhuỵ vàng ở đầu cành
      const t = crownTree({ seed: 23, trunks: 1, trunkH: 1.3, trunkR: 0.24, crown: { y: 2.7, rx: 2.2, ry: 1.2 }, clumps: 14, perClump: 4, cardSize: 0.95, low, roots: 0 });
      const r = rng(5);
      const fl = low ? [] : t.tips.flatMap((p) => Array.from({ length: 4 }, () => {
        const g = new THREE.IcosahedronGeometry(0.085, 0);
        g.scale(1, 0.55, 1);
        g.translate(p.x + (r() - 0.5) * 0.55, p.y + 0.32 + r() * 0.2, p.z + (r() - 0.5) * 0.55);
        return g;
      }));
      return { wood: t.wood, leaves: t.leaves, leafShape: 'broad', woodColor: 0x8a7a66, flowers: fl.length ? merge(fl) : undefined };
    }
    case 'shrub': {
      // Cây cảnh tỉa tròn (ngâu, chuỗi ngọc…): khối lá tròn sát đất
      const r = rng(61);
      const wood = [limb(new THREE.Vector3(), new THREE.Vector3(0, 0.3, 0), 0.05, 0.04, 5)];
      const cards: THREE.BufferGeometry[] = [];
      const C = new THREE.Vector3(0, 0.55, 0);
      const n = low ? 10 : 22;
      for (let i = 0; i < n; i++) {
        const yy = 1 - (i + 0.5) / n * 1.6;
        const rad = Math.sqrt(Math.max(0, 1 - Math.min(1, yy * yy)));
        const a = i * 2.39996;
        cards.push(card(new THREE.Vector3(Math.cos(a) * rad * 0.5, 0.55 + Math.max(-0.6, yy) * 0.42, Math.sin(a) * rad * 0.5), 0.6, r, C, 0.2));
      }
      return { wood: merge(wood), leaves: merge(cards), leafShape: 'small', woodColor: 0x5a4636, leafColor: 0x4c7a34 };
    }
    case 'pine': {
      // Thông: thân thẳng, các tầng cành toả ngang hơi rủ, lá kim
      const r = rng(31);
      const wood: THREE.BufferGeometry[] = [limb(new THREE.Vector3(), new THREE.Vector3(0, 8, 0), 0.3, 0.08, low ? 5 : 8)];
      const cards: THREE.BufferGeometry[] = [];
      const tiers = low ? 5 : 8;
      for (let k = 0; k < tiers; k++) {
        const y = 2.4 + k * 0.72;
        const L = 2.6 * (1 - k / tiers) + 0.5;
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + k * 0.7;
          const end = new THREE.Vector3(Math.cos(a) * L, y - 0.3, Math.sin(a) * L);
          wood.push(limb(new THREE.Vector3(0, y, 0), end, 0.06, 0.02, 4));
          for (let c = 0; c < (low ? 2 : 4); c++) {
            const p = new THREE.Vector3(0, y, 0).lerp(end, 0.45 + c * 0.18).add(new THREE.Vector3(0, 0.1, 0));
            cards.push(card(p, 1.3, r, new THREE.Vector3(0, y, 0), 0.75));
          }
        }
      }
      return { wood: merge(wood), leaves: merge(cards), leafShape: 'needle', woodColor: 0x5a4636 };
    }
    case 'cypress': {
      // Tùng tháp: tán thon dài dày thẻ lá kim quanh trục
      const r = rng(41);
      const wood = [limb(new THREE.Vector3(), new THREE.Vector3(0, 5.4, 0), 0.2, 0.05, 6)];
      const cards: THREE.BufferGeometry[] = [];
      const n = low ? 40 : 90;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const y = 0.9 + t * 4.6;
        const R = 1.05 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.95)) * (1 - t * 0.35);
        const a = i * 2.39996;
        cards.push(card(new THREE.Vector3(Math.cos(a) * R * 0.7, y, Math.sin(a) * R * 0.7), 1.1, r, new THREE.Vector3(0, y, 0), 0.5));
      }
      return { wood: merge(wood), leaves: merge(cards), leafShape: 'needle', woodColor: 0x5a4636 };
    }
    case 'palm': {
      // Cau / thốt nốt: thân cao hơi cong, tàu lá dài rủ xuống
      const wood: THREE.BufferGeometry[] = [];
      let prev = new THREE.Vector3();
      for (let k = 1; k <= 6; k++) {
        const p = new THREE.Vector3(Math.sin(k * 0.35) * 0.25, k * 1.5, 0);
        wood.push(limb(prev, p, 0.28 - k * 0.02, 0.26 - k * 0.02, low ? 6 : 9));
        if (!low) wood.push(limb(p.clone().add(new THREE.Vector3(0, -0.04, 0)), p.clone().add(new THREE.Vector3(0, 0.04, 0)), 0.3 - k * 0.02, 0.3 - k * 0.02, 9));
        prev = p;
      }
      const fronds: THREE.BufferGeometry[] = [];
      const n = low ? 8 : 14;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        // tàu lá = dải 6 đoạn uốn cong rủ xuống, texture lá chét
        const segs = 6;
        const pos: number[] = [];
        const uv: number[] = [];
        const idx: number[] = [];
        const droop = 0.25 + (i % 3) * 0.15;
        for (let s = 0; s <= segs; s++) {
          const t = s / segs;
          const along = t * 3.2;
          const y = Math.sin(t * Math.PI * 0.6) * 0.9 - t * t * 2.2 * droop * 2;
          const w = 0.55 * Math.sin(Math.PI * Math.min(1, 0.1 + t));
          for (const side of [-1, 1]) {
            pos.push(along, y - Math.abs(side) * 0.08, side * w);
            uv.push(side < 0 ? 0 : 1, t);
          }
        }
        for (let s = 0; s < segs; s++) {
          const b = s * 2;
          idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(idx);
        g.computeVertexNormals();
        g.rotateY(a);
        g.translate(prev.x, prev.y, prev.z);
        fronds.push(g);
      }
      return { wood: merge(wood), leaves: merge(fronds), leafShape: 'palm', woodColor: 0x8a7a64 };
    }
    case 'bamboo': {
      // Bụi tre: nhiều thân có đốt, ngọn cong, lá tre dày phía trên
      const r = rng(53);
      const wood: THREE.BufferGeometry[] = [];
      const cards: THREE.BufferGeometry[] = [];
      const n = low ? 5 : 11;
      for (let i = 0; i < n; i++) {
        const a = i * 2.39;
        const rr = 0.25 + (i % 4) * 0.2;
        const h = 6 + (i % 4) * 0.9;
        const lean = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.06 + (i % 3) * 0.04);
        let prev = new THREE.Vector3(Math.cos(a) * rr, 0, Math.sin(a) * rr);
        const nodes = 7;
        for (let k = 1; k <= nodes; k++) {
          const t = k / nodes;
          const p = new THREE.Vector3(Math.cos(a) * rr, t * h, Math.sin(a) * rr).addScaledVector(lean, t * t * h);
          wood.push(limb(prev, p, 0.065 - t * 0.02, 0.06 - t * 0.02, low ? 5 : 7));
          if (!low) wood.push(limb(p.clone().add(new THREE.Vector3(0, -0.03, 0)), p.clone().add(new THREE.Vector3(0, 0.03, 0)), 0.075 - t * 0.02, 0.075 - t * 0.02, 7));
          if (t > 0.45) for (let c = 0; c < (low ? 1 : 3); c++) cards.push(card(p.clone().add(new THREE.Vector3((r() - 0.5) * 0.9, (r() - 0.3) * 0.6, (r() - 0.5) * 0.9)), 1.2, r, new THREE.Vector3(0, h * 0.7, 0), 0.2));
          prev = p;
        }
      }
      return { wood: merge(wood), leaves: merge(cards), leafShape: 'bamboo', woodColor: 0x8aa04a };
    }
  }
}

export function plantTrees(parent: THREE.Object3D, ctx: BuildCtx, spots: TreeSpot[]): void {
  const { kit } = ctx;
  const low = ctx.lod === 'low';
  const P = ctx.style.palette;
  const byKind = new Map<TreeKind, TreeSpot[]>();
  spots.forEach((s) => byKind.set(s.kind, [...(byKind.get(s.kind) ?? []), s]));
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const tint = new THREE.Color();
  byKind.forEach((list, kind) => {
    const t = template(kind, low);
    const parts: [THREE.BufferGeometry, THREE.Material, boolean][] = [
      [t.wood, kit.std(t.woodColor, { rough: 0.95, map: low ? undefined : 'wood' }), false],
      [t.leaves, kit.foliage(t.leafColor ?? (kind === 'bamboo' ? 0x9cbf5a : kind === 'palm' ? 0x7ea04a : P.foliage), t.leafShape), true],
    ];
    if (t.flowers) parts.push([t.flowers, kit.std(0xfff4e6, { rough: 0.7, emissive: 0x332200, emissiveIntensity: 0.15 }), false]);
    for (const [geo, mat, tinted] of parts) {
      const im = new THREE.InstancedMesh(kit.track(geo), mat, list.length);
      list.forEach((s, i) => {
        q.setFromAxisAngle(UP, s.ry);
        m.compose(new THREE.Vector3(s.x, s.y ?? 0, s.z), q, new THREE.Vector3(s.s, s.s, s.s));
        im.setMatrixAt(i, m);
        if (tinted) {
          const v = 0.82 + ctx.rng() * 0.3;
          im.setColorAt(i, tint.setRGB(v, v * (0.95 + ctx.rng() * 0.1), v * 0.88));
        }
      });
      im.castShadow = !low;
      im.receiveShadow = true;
      im.userData.dynamic = true;
      im.computeBoundingSphere();
      parent.add(im);
    }
  });
}
