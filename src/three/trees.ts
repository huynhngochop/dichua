import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BuildCtx } from './ctx';
import type { TreeKind } from './styles';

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
  leafShape: 'broad' | 'needle' | 'bamboo' | 'palm';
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
function limb(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, seg: number): THREE.BufferGeometry {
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
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') n.deleteAttribute(k);
    return n;
  });
function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = mergeGeometries(clean(list), false)!;
  list.forEach((g) => g.dispose());
  return out;
}

/** Cây tán rộng (bồ đề, sứ…): thân chia cành đệ quy, cụm thẻ lá ở đầu cành. */
function broadTree(o: { seed: number; trunkH: number; trunkR: number; depth: number; spread: number; branchLen: number; cluster: number; cardSize: number; low: boolean }): { wood: THREE.BufferGeometry; leaves: THREE.BufferGeometry; tips: THREE.Vector3[] } {
  const r = rng(o.seed);
  const wood: THREE.BufferGeometry[] = [];
  const tips: THREE.Vector3[] = [];
  const seg = o.low ? 5 : 8;
  const top = new THREE.Vector3(0, o.trunkH, 0);
  wood.push(limb(new THREE.Vector3(0, 0, 0), top, o.trunkR, o.trunkR * 0.72, seg));
  // rễ nổi quanh gốc
  if (!o.low) for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + r();
    wood.push(limb(new THREE.Vector3(0, 0.5, 0), new THREE.Vector3(Math.cos(a) * o.trunkR * 2.4, 0, Math.sin(a) * o.trunkR * 2.4), o.trunkR * 0.45, o.trunkR * 0.15, 5));
  }
  const grow = (from: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, d: number) => {
    const to = from.clone().addScaledVector(dir, len);
    wood.push(limb(from, to, rad, rad * 0.65, d > 1 ? seg : 4));
    if (d >= o.depth) {
      tips.push(to);
      return;
    }
    const n = d === 0 ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 1.2;
      const nd = dir.clone().multiplyScalar(0.55).add(new THREE.Vector3(Math.cos(a), 0.35 + r() * 0.4, Math.sin(a)).multiplyScalar(o.spread)).normalize();
      grow(to, nd, len * (0.62 + r() * 0.2), rad * 0.62, d + 1);
    }
  };
  grow(top, new THREE.Vector3(0, 1, 0), o.branchLen, o.trunkR * 0.72, 0);
  const center = tips.reduce((c, p) => c.add(p), new THREE.Vector3()).divideScalar(tips.length);
  const cards: THREE.BufferGeometry[] = [];
  const per = o.low ? Math.ceil(o.cluster / 2) : o.cluster;
  for (const t of tips)
    for (let i = 0; i < per; i++) {
      const p = t.clone().add(new THREE.Vector3((r() - 0.5) * 1.6, (r() - 0.3) * 1.1, (r() - 0.5) * 1.6).multiplyScalar(o.cardSize));
      cards.push(card(p, o.cardSize * (0.8 + r() * 0.5), r, center));
    }
  return { wood: merge(wood), leaves: merge(cards), tips };
}

function template(kind: TreeKind, low: boolean): Template {
  switch (kind) {
    case 'bodhi': {
      const t = broadTree({ seed: 11, trunkH: 3.4, trunkR: 0.55, depth: 3, spread: 0.9, branchLen: 2.2, cluster: 9, cardSize: 1.5, low });
      return { wood: t.wood, leaves: t.leaves, leafShape: 'broad', woodColor: 0x6b5a48 };
    }
    case 'frangipani': {
      const t = broadTree({ seed: 23, trunkH: 1.4, trunkR: 0.22, depth: 3, spread: 1.1, branchLen: 1.1, cluster: 5, cardSize: 0.9, low });
      // hoa sứ trắng ở đầu cành
      const r = rng(5);
      const fl = low ? [] : t.tips.flatMap((p) => Array.from({ length: 3 }, () => {
        const g = new THREE.IcosahedronGeometry(0.09, 0);
        g.scale(1, 0.6, 1);
        g.translate(p.x + (r() - 0.5) * 0.5, p.y + 0.25 + r() * 0.2, p.z + (r() - 0.5) * 0.5);
        return g;
      }));
      return { wood: t.wood, leaves: t.leaves, leafShape: 'broad', woodColor: 0x7a6a58, flowers: fl.length ? merge(fl) : undefined };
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
      [t.leaves, kit.foliage(kind === 'bamboo' ? 0x9cbf5a : kind === 'palm' ? 0x7ea04a : P.foliage, t.leafShape), true],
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
