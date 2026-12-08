import * as THREE from 'three';
import { box, cyl, mesh, type BuildCtx } from './ctx';
import { lathe } from './geo';

/**
 * Tiểu cảnh sân chùa: bồn hoa (khóm lá + hoa nhiều màu), chậu bonsai dáng cổ, hòn non bộ trong bể nước.
 * Hoa / lá của mọi bồn chung 2 InstancedMesh; đá non bộ chung 1 InstancedMesh ⇒ ít draw call.
 * Mọi món khai báo vật cản qua ctx.nav để người không đi xuyên.
 */

export interface Bed {
  x: number;
  z: number;
  w: number;
  d: number;
}

const BLOOMS = [0xd8343c, 0xf06a8a, 0xf4c430, 0xffffff, 0x9b59b6, 0xf28c28, 0xe85d9a];

/** Một bông hoa nhỏ 5 cánh (dùng chung). */
function bloomGeometry(): THREE.BufferGeometry {
  // hình sao 5 cánh tròn đầu (10 tam giác), hơi khum như hoa thật
  const pos: number[] = [];
  const R = 0.075;
  for (let i = 0; i < 10; i++) {
    const a0 = (i / 10) * Math.PI * 2;
    const a1 = ((i + 1) / 10) * Math.PI * 2;
    const r0 = i % 2 ? R * 0.55 : R;
    const r1 = (i + 1) % 2 ? R * 0.55 : R;
    pos.push(0, 0.012, 0, Math.cos(a1) * r1, 0.02, Math.sin(a1) * r1, Math.cos(a0) * r0, 0.02, Math.sin(a0) * r0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function addFlowerBeds(parent: THREE.Object3D, ctx: BuildCtx, beds: Bed[]): void {
  if (!beds.length) return;
  const { kit, rng } = ctx;
  const low = ctx.lod === 'low';
  const stone = kit.std(ctx.style.palette.stone, { map: 'stone', rough: 0.9 });
  const soil = kit.std(0x3b2a1e, { rough: 1 });
  let leaves = 0;
  let flowers = 0;
  const dens = low ? 0.5 : 1;
  const plan = beds.map((b) => {
    const nl = Math.max(4, Math.round(b.w * b.d * 5 * dens));
    const nf = Math.max(6, Math.round(b.w * b.d * 22 * dens));
    leaves += nl;
    flowers += nf;
    return { b, nl, nf, c1: rng.pick(BLOOMS), c2: rng.pick(BLOOMS) };
  });
  // viền đá + đất
  for (const { b } of plan) {
    mesh(parent, box(b.w, 0.16, b.d), soil, b.x, 0.08, b.z, { shadow: false });
    for (const [dx, dz, w, d] of [[0, -b.d / 2, b.w + 0.16, 0.12], [0, b.d / 2, b.w + 0.16, 0.12], [-b.w / 2, 0, 0.12, b.d], [b.w / 2, 0, 0.12, b.d]] as const) {
      mesh(parent, box(w, 0.24, d), stone, b.x + dx, 0.12, b.z + dz);
    }
    ctx.nav?.rect(b.x, b.z, b.w / 2 + 0.08, b.d / 2 + 0.08);
  }
  // khóm lá (khối tròn dẹt, xanh đậm nhạt khác nhau)
  const leafIm = new THREE.InstancedMesh(kit.track(new THREE.IcosahedronGeometry(0.28, 1)), kit.std(0x3f7d34, { rough: 0.9 }), leaves);
  const bloomIm = new THREE.InstancedMesh(kit.track(bloomGeometry()), kit.std(0xffffff, { rough: 0.6, emissive: 0x221111, emissiveIntensity: 0.15, side: THREE.DoubleSide }), flowers);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const c = new THREE.Color();
  let li = 0;
  let fi = 0;
  for (const { b, nl, nf, c1, c2 } of plan) {
    for (let i = 0; i < nl; i++) {
      const s = 0.7 + rng() * 0.6;
      m.compose(new THREE.Vector3(b.x + (rng() - 0.5) * (b.w - 0.35), 0.2, b.z + (rng() - 0.5) * (b.d - 0.35)), q.setFromEuler(e.set(0, rng() * 6, 0)), new THREE.Vector3(s, s * 0.7, s));
      leafIm.setMatrixAt(li, m);
      leafIm.setColorAt(li++, c.setHSL(0.27 + rng() * 0.06, 0.45, 0.28 + rng() * 0.12));
    }
    for (let i = 0; i < nf; i++) {
      const s = 0.8 + rng() * 0.6;
      m.compose(new THREE.Vector3(b.x + (rng() - 0.5) * (b.w - 0.3), 0.34 + rng() * 0.12, b.z + (rng() - 0.5) * (b.d - 0.3)), q.setFromEuler(e.set((rng() - 0.5) * 0.6, rng() * 6, (rng() - 0.5) * 0.6)), new THREE.Vector3(s, s, s));
      bloomIm.setMatrixAt(fi, m);
      bloomIm.setColorAt(fi++, c.setHex(rng() < 0.6 ? c1 : c2));
    }
  }
  for (const im of [leafIm, bloomIm]) {
    im.userData.dynamic = true;
    im.receiveShadow = true;
    im.castShadow = !low && im === leafIm;
    im.computeBoundingSphere();
    parent.add(im);
  }
}

/** Chậu bonsai dáng cổ: chậu men lam, thân uốn lượn, các tầng tán "mây" xanh thẫm. */
export function addBonsai(parent: THREE.Object3D, ctx: BuildCtx, x: number, z: number, s = 1, seed = 1): void {
  const { kit } = ctx;
  const low = ctx.lod === 'low';
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(s);
  g.rotation.y = seed * 1.7;
  parent.add(g);
  mesh(g, cyl(0.42, 0.46, 0.22, 16), kit.std(ctx.style.palette.stone, { map: 'stone' }), 0, 0.11, 0); // bệ đá
  mesh(g, lathe([[0, 0], [0.3, 0], [0.36, 0.06], [0.4, 0.3], [0.44, 0.34], [0, 0.34]], low ? 10 : 20), kit.std(0x2d5a8c, { rough: 0.25, metal: 0.05 }), 0, 0.22, 0);
  mesh(g, cyl(0.4, 0.4, 0.02, 16), kit.std(0x3b2a1e, { rough: 1 }), 0, 0.555, 0);
  const pts = [
    new THREE.Vector3(0, 0.55, 0),
    new THREE.Vector3(0.14, 0.8, 0.04),
    new THREE.Vector3(-0.08, 1.05, -0.02),
    new THREE.Vector3(0.12, 1.32, 0.05),
    new THREE.Vector3(0.02, 1.55, 0),
  ];
  const wood = kit.std(0x5c4433, { rough: 0.95, map: low ? undefined : 'wood' });
  const curve = new THREE.CatmullRomCurve3(pts);
  mesh(g, new THREE.TubeGeometry(curve, low ? 8 : 20, 0.07, low ? 5 : 8, false), wood);
  const leaf = kit.std(0x2f5f2a, { rough: 0.9 });
  const pads: [number, number, number, number][] = [
    [0.38, 0.9, 0.08, 0.36],
    [-0.36, 1.12, -0.06, 0.32],
    [0.32, 1.38, 0.06, 0.3],
    [0.02, 1.62, 0, 0.34],
  ];
  for (const [px, py, pz, r] of pads) {
    const from = curve.getPoint(Math.min(1, (py - 0.55) / 1.05));
    mesh(g, cyl(0.022, 0.03, Math.hypot(px - from.x, py - from.y) + 0.05, 5), wood, (px + from.x) / 2, (py + from.y) / 2 - 0.02, (pz + from.z) / 2, { rz: Math.atan2(-(px - from.x), py - from.y + 0.0001) });
    // tán mây: vài khối dẹt chồng nhau
    for (let k = 0; k < (low ? 2 : 4); k++) {
      const a = k * 1.9 + seed;
      mesh(g, new THREE.IcosahedronGeometry(r * (0.62 + (k % 2) * 0.2), 1), leaf, px + Math.cos(a) * r * 0.45, py + 0.04, pz + Math.sin(a) * r * 0.35, { s: [1, 0.42, 0.85] });
    }
  }
  ctx.nav?.circle(x, z, 0.5 * s);
}

/**
 * Hòn non bộ: bể đá chứa nước, giữa là các khối núi đá chồng thành chóp cao thấp, rêu xanh,
 * cây cảnh nhỏ bám đá và một ngôi chùa tí hon trên gờ đá.
 */
export function addRockery(parent: THREE.Object3D, ctx: BuildCtx, x: number, z: number, r = 2): void {
  const { kit, rng } = ctx;
  const low = ctx.lod === 'low';
  const P = ctx.style.palette;
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  parent.add(g);
  const stone = kit.std(P.stone, { map: 'stone', rough: 0.9 });
  // bể bát giác
  const ring = lathe([[r - 0.18, 0], [r + 0.05, 0], [r + 0.05, 0.5], [r - 0.18, 0.5], [r - 0.18, 0.05]], 8);
  mesh(g, ring, stone, 0, 0, 0);
  mesh(g, new THREE.CircleGeometry(r - 0.17, 8), kit.std(0x1e2a22, { rough: 1 }), 0, 0.06, 0, { rx: -Math.PI / 2, shadow: false });
  mesh(g, new THREE.CircleGeometry(r - 0.17, 8), kit.std(P.water, { rough: 0.05, metal: 0.25, transparent: true, opacity: 0.8 }), 0, 0.38, 0, { rx: -Math.PI / 2, shadow: false, dynamic: true });
  // núi đá: các chóp chính + đá phụ, chung 1 InstancedMesh
  const peaks: [number, number, number][] = [
    [0, 0, 2.4],
    [-0.55, 0.25, 1.6],
    [0.5, -0.2, 1.8],
    [0.25, 0.55, 1.1],
    [-0.4, -0.45, 1.25],
  ];
  const blocks: THREE.Matrix4[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (const [px, pz, h] of peaks) {
    const n = Math.round(h / 0.32);
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const w = (0.5 - t * 0.34) * (0.9 + rng() * 0.3);
      const m = new THREE.Matrix4();
      m.compose(
        new THREE.Vector3(px * r * 0.42 + (rng() - 0.5) * 0.12 * (1 - t), 0.4 + t * h, pz * r * 0.42 + (rng() - 0.5) * 0.12 * (1 - t)),
        q.setFromEuler(e.set(rng() * 3, rng() * 6, rng() * 3)),
        new THREE.Vector3(w, 0.26 + rng() * 0.1, w * (0.8 + rng() * 0.3)),
      );
      blocks.push(m);
    }
  }
  const rocks = new THREE.InstancedMesh(kit.track(new THREE.DodecahedronGeometry(1, low ? 0 : 1)), kit.std(0x8a857a, { flat: true, rough: 1 }), blocks.length);
  blocks.forEach((m, i) => rocks.setMatrixAt(i, m));
  rocks.castShadow = !low;
  rocks.receiveShadow = true;
  rocks.userData.dynamic = true;
  rocks.computeBoundingSphere();
  g.add(rocks);
  // rêu + cây nhỏ bám đá
  const moss = kit.std(0x4f7a32, { rough: 1 });
  for (let i = 0; i < (low ? 4 : 10); i++) {
    const [px, pz, h] = peaks[i % peaks.length];
    const y = 0.6 + rng() * h * 0.8;
    mesh(g, new THREE.IcosahedronGeometry(0.12 + rng() * 0.1, 0), moss, px * r * 0.42 + (rng() - 0.5) * 0.5, y, pz * r * 0.42 + (rng() - 0.5) * 0.5, { s: [1, 0.6, 1] });
  }
  // chùa tí hon trên gờ đá
  const tiny = new THREE.Group();
  tiny.position.set(0.5 * r * 0.42 + 0.22, 1.25, -0.2 * r * 0.42 + 0.2);
  g.add(tiny);
  mesh(tiny, box(0.2, 0.14, 0.16), kit.std(P.wall), 0, 0.07, 0);
  mesh(tiny, new THREE.ConeGeometry(0.17, 0.12, 4), kit.std(P.roof), 0, 0.2, 0, { ry: Math.PI / 4 });
  ctx.nav?.circle(x, z, r + 0.15);
}
