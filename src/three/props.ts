import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lathe } from './geo';
import { addPolyRoof, addSpire } from './roofs';
import { box, cone, cyl, group, mesh, sph, type BuildCtx } from './ctx';
import type { TreeKind } from './styles';

// ───────────────────────── Khói hương ─────────────────────────

/** Hệ hạt khói dùng chung cho cả scene: 1 draw call cho mọi nén hương. */
export class Smoke {
  readonly points: THREE.Points;
  private emitters: THREE.Vector3[] = [];
  private pos: Float32Array;
  private col: Float32Array;
  private age: Float32Array;
  private vel: Float32Array;
  private max: number;

  constructor(ctx: BuildCtx, max = 260) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.age = new Float32Array(max).fill(99);
    this.vel = new Float32Array(max * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.PointsMaterial({
      size: 0.45,
      map: ctx.kit.softDot(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    ctx.kit.track(geo);
    ctx.kit.track(mat);
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.userData.dynamic = true;
    let acc = 0;
    let cursor = 0;
    ctx.updaters.push((t, dt) => {
      if (!this.emitters.length) return;
      acc += dt * Math.min(60, this.emitters.length * 6);
      while (acc > 1) {
        acc -= 1;
        const e = this.emitters[cursor % this.emitters.length];
        cursor++;
        const i = cursor % this.max;
        this.age[i] = 0;
        this.pos[i * 3] = e.x;
        this.pos[i * 3 + 1] = e.y;
        this.pos[i * 3 + 2] = e.z;
        this.vel[i * 3] = (Math.random() - 0.5) * 0.06;
        this.vel[i * 3 + 1] = 0.35 + Math.random() * 0.25;
        this.vel[i * 3 + 2] = (Math.random() - 0.5) * 0.06;
      }
      for (let i = 0; i < this.max; i++) {
        const a = (this.age[i] += dt);
        const k = i * 3;
        if (a > 5) {
          this.col[k] = this.col[k + 1] = this.col[k + 2] = 0;
          continue;
        }
        this.pos[k] += this.vel[k] * dt + Math.sin(t * 1.3 + i) * 0.004;
        this.pos[k + 1] += this.vel[k + 1] * dt;
        this.pos[k + 2] += this.vel[k + 2] * dt + Math.cos(t * 1.1 + i) * 0.004;
        const f = Math.min(1, a * 2) * Math.max(0, 1 - a / 5) * 0.22;
        this.col[k] = f;
        this.col[k + 1] = f * 0.97;
        this.col[k + 2] = f * 0.92;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    });
  }

  add(p: THREE.Vector3): void {
    this.emitters.push(p.clone());
  }
}

// ───────────────────────── Lư hương, nến, chuông, trống ─────────────────────────

export interface IncenseBurner {
  group: THREE.Group;
  addStick(): void;
}

export function addIncenseBurner(parent: THREE.Object3D, ctx: BuildCtx, smoke: Smoke | null, x: number, y: number, z: number, scale = 1): IncenseBurner {
  const g = group(parent, x, y, z);
  g.scale.setScalar(scale);
  const bronze = ctx.kit.bronze();
  mesh(g, lathe([[0, 0], [0.42, 0], [0.5, 0.1], [0.55, 0.35], [0.48, 0.55], [0.52, 0.62], [0, 0.62]], 20), bronze, 0, 0.18, 0);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    mesh(g, cyl(0.05, 0.08, 0.25, 6), bronze, Math.cos(a) * 0.32, 0.09, Math.sin(a) * 0.32);
  }
  for (const s of [-1, 1]) mesh(g, new THREE.TorusGeometry(0.12, 0.03, 6, 12), bronze, s * 0.56, 0.62, 0, { ry: Math.PI / 2 });
  const stickMat = ctx.kit.std(0xa8432a, { rough: 0.9 });
  const tipMat = ctx.kit.glow(0xff5a1a, 3);
  const sticks = group(g, 0, 0.8, 0);
  sticks.userData.dynamic = true;
  let n = 0;
  const addStick = () => {
    if (n >= 24) return;
    const a = n * 2.4;
    const r = 0.05 + (n % 6) * 0.05;
    const sx = Math.cos(a) * r;
    const sz = Math.sin(a) * r;
    const h = 0.7 + (n % 3) * 0.08;
    mesh(sticks, cyl(0.012, 0.012, h, 4), stickMat, sx, h / 2 - 0.1, sz, { shadow: false, dynamic: true });
    mesh(sticks, sph(0.022, 6, 4), tipMat, sx, h - 0.1, sz, { shadow: false, dynamic: true });
    if (smoke) {
      const w = new THREE.Vector3(sx, h - 0.05, sz);
      sticks.localToWorld(w);
      smoke.add(w);
    }
    n++;
  };
  // Hương đã cháy sẵn
  parent.updateWorldMatrix(true, true);
  for (let i = 0; i < 3; i++) addStick();
  return { group: g, addStick };
}

export function addCandle(parent: THREE.Object3D, ctx: BuildCtx, x: number, y: number, z: number, withLight: boolean): void {
  const g = group(parent, x, y, z);
  mesh(g, lathe([[0, 0], [0.16, 0], [0.05, 0.1], [0.04, 0.6], [0.12, 0.66], [0.12, 0.7], [0, 0.7]], 12), ctx.kit.gold(ctx.style.palette.gold, 0.35));
  mesh(g, cyl(0.06, 0.06, 0.3, 10), ctx.kit.std(0xc92a1e, { rough: 0.6 }), 0, 0.85, 0);
  const flame = mesh(g, sph(0.05, 8, 6), ctx.kit.glow(0xffb347, 4), 0, 1.05, 0, { s: [1, 1.8, 1], shadow: false, dynamic: true });
  if (withLight && ctx.lightBudget > 0) {
    ctx.lightBudget--;
    const L = new THREE.PointLight(0xffa24a, ctx.lod === 'high' ? 9 : 5, 9, 1.6);
    L.position.set(0, 1.2, 0.1);
    g.add(L);
    const seed = Math.random() * 10;
    ctx.updaters.push((t) => {
      const f = 0.85 + Math.sin(t * 9 + seed) * 0.06 + Math.sin(t * 23 + seed) * 0.05;
      L.intensity = (ctx.lod === 'high' ? 9 : 5) * f;
      flame.scale.set(1, 1.8 * f, 1);
    });
  }
}

export interface Bell {
  group: THREE.Group;
  ring(): void;
}

/** Đại hồng chung treo trên giá gỗ. */
export function addBell(parent: THREE.Object3D, ctx: BuildCtx, x: number, y: number, z: number, scale = 1, ry = 0): Bell {
  const g = group(parent, x, y, z, ry);
  g.scale.setScalar(scale);
  const wood = ctx.kit.std(ctx.style.palette.column, { rough: 0.7 });
  for (const s of [-1, 1]) mesh(g, box(0.18, 2.6, 0.18), wood, s * 0.85, 1.3, 0);
  mesh(g, box(2.1, 0.2, 0.24), wood, 0, 2.6, 0);
  const pivot = group(g, 0, 2.5, 0);
  pivot.userData.dynamic = true;
  mesh(pivot, lathe([[0, 0], [0.55, 0], [0.5, 0.12], [0.45, 0.8], [0.38, 1.05], [0.2, 1.15], [0, 1.15]], 24), ctx.kit.bronze(), 0, -1.35, 0, { dynamic: true });
  mesh(pivot, new THREE.TorusGeometry(0.08, 0.03, 6, 10), ctx.kit.bronze(), 0, -0.12, 0, { dynamic: true });
  let swing = 0;
  ctx.updaters.push((t, dt) => {
    if (swing <= 0.001) return;
    swing *= Math.pow(0.35, dt);
    pivot.rotation.z = Math.sin(t * 5) * swing;
  });
  return { group: g, ring: () => (swing = 0.12) };
}

export function addDrum(parent: THREE.Object3D, ctx: BuildCtx, x: number, y: number, z: number, scale = 1, ry = 0): void {
  const g = group(parent, x, y, z, ry);
  g.scale.setScalar(scale);
  const wood = ctx.kit.std(ctx.style.palette.column, { rough: 0.7 });
  for (const s of [-1, 1]) mesh(g, box(0.16, 1.9, 0.16), wood, s * 0.75, 0.95, 0);
  mesh(g, cyl(0.6, 0.6, 0.8, 20), ctx.kit.std(0xa3231b, { rough: 0.5 }), 0, 1.35, 0, { rz: Math.PI / 2 });
  for (const s of [-1, 1]) mesh(g, cyl(0.58, 0.58, 0.02, 20), ctx.kit.std(0xe9d6a8, { rough: 0.9 }), s * 0.41, 1.35, 0, { rz: Math.PI / 2 });
}

/** Bồ đoàn (đệm ngồi) — instanced: hàng trăm cái vẫn 1 draw call. */
export function addCushions(parent: THREE.Object3D, ctx: BuildCtx, spots: [number, number][], y = 0): void {
  if (!spots.length) return;
  const im = new THREE.InstancedMesh(ctx.kit.track(cyl(0.32, 0.36, 0.16, 14)), ctx.kit.std(0xd8a21e, { rough: 0.9 }), spots.length);
  const m = new THREE.Matrix4();
  spots.forEach(([x, z], i) => {
    m.makeTranslation(x, y + 0.08, z);
    im.setMatrixAt(i, m);
  });
  im.receiveShadow = true;
  im.userData.dynamic = true;
  parent.add(im);
}

/** Thùng phước sương bằng gỗ sơn đỏ, chữ vàng. Trả về vị trí khe bỏ tiền (toạ độ của parent). */
export function addDonationBox(parent: THREE.Object3D, ctx: BuildCtx, x: number, y: number, z: number): THREE.Vector3 {
  const g = group(parent, x, y, z);
  const wood = ctx.kit.std(0x7a1610, { rough: 0.5, map: ctx.lod === 'low' ? undefined : 'wood' });
  const gold = ctx.kit.gold(ctx.style.palette.gold, 0.35);
  mesh(g, box(0.8, 0.9, 0.6), wood, 0, 0.45, 0);
  mesh(g, box(0.86, 0.06, 0.66), gold, 0, 0.92, 0);
  mesh(g, box(0.86, 0.06, 0.66), gold, 0, 0.03, 0);
  mesh(g, box(0.32, 0.03, 0.05), ctx.kit.std(0x111111), 0, 0.96, 0, { shadow: false });
  mesh(g, new THREE.PlaneGeometry(0.62, 0.42), ctx.kit.textPlaque('PHƯỚC SƯƠNG', '#f4d27a', '#7a1610', 512, 320), 0, 0.5, 0.305, { shadow: false });
  return new THREE.Vector3(x, y + 0.97, z);
}

// ───────────────────────── Đèn ─────────────────────────

export function addStoneLantern(parent: THREE.Object3D, ctx: BuildCtx, x: number, z: number, s = 1): void {
  const g = group(parent, x, 0, z);
  g.scale.setScalar(s);
  const st = ctx.kit.std(ctx.style.palette.stone, { rough: 0.95, map: 'stone' });
  mesh(g, box(0.6, 0.2, 0.6), st, 0, 0.1, 0);
  mesh(g, cyl(0.12, 0.15, 0.9, 8), st, 0, 0.65, 0);
  mesh(g, box(0.5, 0.12, 0.5), st, 0, 1.15, 0);
  mesh(g, box(0.36, 0.38, 0.36), ctx.kit.glow(0xffc26a, 1.4), 0, 1.4, 0, { shadow: false });
  mesh(g, cone(0.5, 0.35, 4), st, 0, 1.77, 0, { ry: Math.PI / 4 });
  mesh(g, sph(0.08, 6, 4), st, 0, 2.0, 0);
}

export function addRedLantern(parent: THREE.Object3D, ctx: BuildCtx, x: number, y: number, z: number, s = 1): void {
  const g = group(parent, x, y, z);
  g.scale.setScalar(s);
  const gold = ctx.kit.gold(ctx.style.palette.gold, 0.4);
  mesh(g, sph(0.35, 14, 10), ctx.kit.std(0xd0241b, { emissive: 0xff3a1a, emissiveIntensity: 0.55, rough: 0.6 }), 0, 0, 0, { s: [1, 0.85, 1], shadow: false });
  mesh(g, cyl(0.16, 0.16, 0.08, 10), gold, 0, 0.32, 0);
  mesh(g, cyl(0.16, 0.16, 0.08, 10), gold, 0, -0.32, 0);
  mesh(g, cyl(0.03, 0.03, 0.4, 4), ctx.kit.std(0xd0241b), 0, -0.55, 0, { shadow: false });
}

// ───────────────────────── Tháp ─────────────────────────

/** Tháp nhiều tầng mái cong (Bắc tông, Trúc Lâm). */
export function addPagodaTower(parent: THREE.Object3D, ctx: BuildCtx, x: number, z: number, tiers: number, sides = 6, scale = 1): void {
  const g = group(parent, x, 0, z);
  g.scale.setScalar(scale);
  const P = ctx.style.palette;
  const wall = ctx.kit.std(P.wall, { map: ctx.lod === 'low' ? undefined : 'plaster' });
  mesh(g, cyl(2.2, 2.4, 0.6, sides), ctx.kit.std(P.stone, { map: 'stone' }), 0, 0.3, 0);
  let y = 0.6;
  let r = 1.6;
  for (let i = 0; i < tiers; i++) {
    const h = i === 0 ? 2.2 : 1.5 - i * 0.05;
    mesh(g, cyl(r * 0.92, r, h, sides), wall, 0, y + h / 2, 0);
    if (ctx.lod === 'high') mesh(g, box(0.5, h * 0.55, 0.05), ctx.kit.std(0x2a1a10), 0, y + h * 0.45, r * 0.88);
    y += h;
    addPolyRoof(g, ctx, { sides, radius: r * 1.45, rise: 0.9, upturn: 0.45, flare: 0.25, concave: 1.6, y, ornament: 'none', hornScale: 0.45 });
    y += 0.55;
    r *= 0.86;
  }
  addSpire(g, ctx, 0, y - 0.2, 0, 0.7);
}

/** Tháp chedi Khmer: chuông xếp tầng thót nhọn dát vàng. */
export function addChedi(parent: THREE.Object3D, ctx: BuildCtx, x: number, z: number, scale = 1): void {
  const g = group(parent, x, 0, z);
  g.scale.setScalar(scale);
  const P = ctx.style.palette;
  const seg = ctx.lod === 'low' ? 8 : 4;
  const white = ctx.kit.std(P.stone, { rough: 0.7 });
  for (let i = 0; i < 3; i++) mesh(g, box(5 - i * 1.1, 0.7, 5 - i * 1.1), white, 0, 0.35 + i * 0.7, 0);
  mesh(g, lathe([[0, 0], [1.4, 0], [1.5, 0.4], [1.2, 1.4], [0.7, 2.6], [0.45, 3.4], [0.5, 3.6], [0, 3.6]], seg === 4 ? 4 : 8), white, 0, 2.1, 0, { ry: Math.PI / 4 });
  addSpire(g, ctx, 0, 5.6, 0, 1.6);
}

/** Bảo tháp trắng (chorten) Himalaya. */
export function addStupa(parent: THREE.Object3D, ctx: BuildCtx, x: number, z: number, scale = 1): void {
  const g = group(parent, x, 0, z);
  g.scale.setScalar(scale);
  const white = ctx.kit.std(0xf6f3ec, { rough: 0.6, map: ctx.lod === 'low' ? undefined : 'plaster' });
  const gold = ctx.kit.gold(ctx.style.palette.gold);
  const seg = ctx.lod === 'low' ? 10 : 24;
  [3.2, 2.7, 2.2, 1.8].forEach((w, i) => mesh(g, box(w, 0.45, w), white, 0, 0.225 + i * 0.45, 0));
  mesh(g, lathe([[0, 0], [1.2, 0], [1.3, 0.35], [1.25, 0.9], [0.95, 1.4], [0.5, 1.65], [0, 1.7]], seg), white, 0, 1.8, 0);
  mesh(g, box(0.75, 0.4, 0.75), white, 0, 3.7, 0);
  mesh(g, box(0.85, 0.1, 0.85), ctx.kit.std(ctx.style.palette.roofEdge), 0, 3.95, 0);
  for (let i = 0; i < 9; i++) mesh(g, cyl(0.42 - i * 0.035, 0.44 - i * 0.035, 0.14, seg), gold, 0, 4.1 + i * 0.16, 0);
  mesh(g, cyl(0.55, 0.35, 0.12, seg), gold, 0, 5.6, 0);
  mesh(g, sph(0.18, 10, 8), gold, 0, 5.85, 0);
  mesh(g, cone(0.07, 0.5, 6), gold, 0, 6.2, 0);
}

// ───────────────────────── Cờ phướn, kinh luân ─────────────────────────

export function addPrayerFlags(parent: THREE.Object3D, ctx: BuildCtx, center: THREE.Vector3, height: number, radius: number, strings: number): void {
  const pole = ctx.kit.std(0x6b4a2a);
  mesh(parent, cyl(0.08, 0.12, height, 6), pole, center.x, height / 2, center.z);
  const per = ctx.lod === 'low' ? 8 : 18;
  const im = new THREE.InstancedMesh(ctx.kit.track(new THREE.PlaneGeometry(0.42, 0.5)), ctx.kit.std(0xffffff, { side: THREE.DoubleSide, rough: 1 }), strings * per);
  const colors = [0x2d6bd1, 0xf5f5f5, 0xd12d2d, 0x2da34f, 0xf2c230].map((c) => new THREE.Color(c));
  const base: THREE.Matrix4[] = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  let i = 0;
  for (let s = 0; s < strings; s++) {
    const a = (s / strings) * Math.PI * 2;
    const end = new THREE.Vector3(center.x + Math.cos(a) * radius, 0.6, center.z + Math.sin(a) * radius);
    const top = new THREE.Vector3(center.x, height, center.z);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + Math.PI / 2);
    for (let k = 1; k <= per; k++) {
      const t = k / (per + 1);
      const p = top.clone().lerp(end, t);
      p.y -= Math.sin(t * Math.PI) * height * 0.08; // dây võng
      p.y -= 0.25;
      m.compose(p, q, new THREE.Vector3(1, 1, 1));
      base.push(m.clone());
      im.setMatrixAt(i, m);
      im.setColorAt(i, colors[i % 5]);
      i++;
    }
  }
  im.userData.dynamic = true;
  parent.add(im);
  if (ctx.lod === 'high') {
    const tmp = new THREE.Matrix4();
    const rot = new THREE.Matrix4();
    let frame = 0;
    ctx.updaters.push((t) => {
      if (frame++ % 2) return; // cập nhật cách khung để tiết kiệm CPU
      for (let j = 0; j < base.length; j++) {
        rot.makeRotationX(Math.sin(t * 2.2 + j * 0.7) * 0.35);
        tmp.multiplyMatrices(base[j], rot);
        im.setMatrixAt(j, tmp);
      }
      im.instanceMatrix.needsUpdate = true;
    });
  }
}

export function addPrayerWheels(parent: THREE.Object3D, ctx: BuildCtx, x: number, z: number, count: number, ry = 0): void {
  const g = group(parent, x, 0, z, ry);
  const P = ctx.style.palette;
  mesh(g, box(count * 0.9 + 0.6, 2.6, 0.5), ctx.kit.std(P.wall, { map: 'plaster' }), 0, 1.3, -0.45);
  mesh(g, box(count * 0.9 + 0.8, 0.3, 1.4), ctx.kit.std(P.roofEdge), 0, 2.75, 0);
  const im = new THREE.InstancedMesh(ctx.kit.track(cyl(0.3, 0.3, 0.9, 16)), ctx.kit.gold(P.gold, 0.35), count);
  const m = new THREE.Matrix4();
  const set = (t: number) => {
    for (let i = 0; i < count; i++) {
      m.makeRotationY(t * 0.8 + i);
      m.setPosition((i - (count - 1) / 2) * 0.9, 1.3, 0.1);
      im.setMatrixAt(i, m);
    }
    im.instanceMatrix.needsUpdate = true;
  };
  set(0);
  im.castShadow = true;
  im.userData.dynamic = true;
  g.add(im);
  if (ctx.lod === 'high') ctx.updaters.push((t) => set(t));
}

// ───────────────────────── Cây (instanced) ─────────────────────────

export interface TreeSpot {
  kind: TreeKind;
  x: number;
  z: number;
  y?: number;
  s: number;
  ry: number;
}

type Part = { geo: THREE.BufferGeometry; color: 'trunk' | 'leaf' | 'flower' | 'palm' };

function blob(r: number, x: number, y: number, z: number, sy = 0.85): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, 1);
  g.scale(1, sy, 1);
  g.translate(x, y, z);
  return g;
}
function moved(g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, rz = 0): THREE.BufferGeometry {
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}
function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const clean = list.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k);
    return n;
  });
  const out = mergeGeometries(clean, false)!;
  list.forEach((g) => g.dispose());
  return out;
}

function treeParts(kind: TreeKind, low: boolean): Part[] {
  switch (kind) {
    case 'bodhi':
      return [
        { color: 'trunk', geo: merge([moved(cyl(0.35, 0.7, 4.5, 7), 0, 2.25, 0), moved(cyl(0.12, 0.22, 2.4, 5), 0.7, 4.4, 0, 0, -0.6), moved(cyl(0.12, 0.22, 2.4, 5), -0.6, 4.3, 0.3, 0.3, 0.6)]) },
        { color: 'leaf', geo: merge(low ? [blob(3.2, 0, 6, 0)] : [blob(2.4, 0, 6.6, 0), blob(2, 1.9, 5.8, 0.4), blob(2, -1.8, 5.9, -0.3), blob(1.8, 0.3, 5.6, 1.9), blob(1.8, -0.2, 5.7, -1.9), blob(1.6, 0.4, 7.9, 0.2)]) },
      ];
    case 'frangipani':
      return [
        { color: 'trunk', geo: merge([moved(cyl(0.18, 0.3, 2, 6), 0, 1, 0), moved(cyl(0.1, 0.16, 1.6, 5), 0.5, 2.4, 0, 0, -0.5), moved(cyl(0.1, 0.16, 1.6, 5), -0.5, 2.4, 0, 0, 0.5)]) },
        { color: 'leaf', geo: merge([blob(1.1, 0.9, 3.3, 0), blob(1.1, -0.9, 3.3, 0), blob(1, 0, 3.6, 0.7)]) },
        ...(low ? [] : [{ color: 'flower' as const, geo: merge([0, 1, 2, 3, 4, 5, 6, 7].map((i) => blob(0.18, Math.cos(i) * 1.1, 3.9 + (i % 3) * 0.2, Math.sin(i * 1.7) * 0.8, 1))) }]),
      ];
    case 'cypress':
      return [
        { color: 'trunk', geo: moved(cyl(0.15, 0.25, 1.2, 6), 0, 0.6, 0) },
        { color: 'leaf', geo: moved(lathe([[0, 0], [0.9, 0.3], [1.1, 1.5], [0.9, 3.2], [0.5, 4.6], [0, 5.4]], low ? 6 : 10), 0, 0.8, 0) },
      ];
    case 'pine':
      return [
        { color: 'trunk', geo: moved(cyl(0.18, 0.32, 5, 6), 0, 2.5, 0) },
        { color: 'leaf', geo: merge([moved(cone(2.2, 2.6, 8), 0, 3.2, 0), moved(cone(1.7, 2.3, 8), 0, 4.7, 0), moved(cone(1.1, 2, 8), 0, 6.1, 0)]) },
      ];
    case 'palm': {
      const leaves: THREE.BufferGeometry[] = [];
      for (let i = 0; i < (low ? 6 : 12); i++) {
        const a = (i / (low ? 6 : 12)) * Math.PI * 2;
        const l = new THREE.ConeGeometry(0.35, 2.4, 4);
        l.scale(1, 1, 0.25);
        l.rotateZ(-Math.PI / 2 + 0.35);
        l.translate(1.1, 0, 0);
        l.rotateY(a);
        l.translate(0, 9.2, 0);
        leaves.push(l);
      }
      leaves.push(blob(0.6, 0, 9.1, 0, 1));
      return [
        { color: 'trunk', geo: moved(cyl(0.2, 0.3, 9, 7), 0, 4.5, 0) },
        { color: 'palm', geo: merge(leaves) },
      ];
    }
    case 'bamboo': {
      const stems: THREE.BufferGeometry[] = [];
      const tops: THREE.BufferGeometry[] = [];
      const n = low ? 4 : 8;
      for (let i = 0; i < n; i++) {
        const a = i * 2.39;
        const r = 0.3 + (i % 3) * 0.25;
        const h = 6.5 + (i % 4) * 0.8;
        const lean = (i % 2 ? 1 : -1) * 0.05;
        stems.push(moved(cyl(0.06, 0.08, h, 5), Math.cos(a) * r, h / 2, Math.sin(a) * r, lean, -lean));
        tops.push(blob(0.9, Math.cos(a) * (r + 0.4), h - 0.6, Math.sin(a) * (r + 0.4), 1.4));
      }
      return [
        { color: 'palm', geo: merge(stems) },
        { color: 'leaf', geo: merge(tops) },
      ];
    }
  }
}

export function plantTrees(parent: THREE.Object3D, ctx: BuildCtx, spots: TreeSpot[]): void {
  const P = ctx.style.palette;
  const colors = {
    trunk: ctx.kit.std(0x5a4030, { rough: 1, flat: true }),
    leaf: ctx.kit.std(P.foliage, { rough: 0.95, flat: true }),
    flower: ctx.kit.std(0xfff1e0, { rough: 0.8, emissive: 0x332200, emissiveIntensity: 0.2 }),
    palm: ctx.kit.std(0x6f8f3a, { rough: 0.9, flat: true }),
  };
  const byKind = new Map<TreeKind, TreeSpot[]>();
  spots.forEach((s) => byKind.set(s.kind, [...(byKind.get(s.kind) ?? []), s]));
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const tint = new THREE.Color();
  byKind.forEach((list, kind) => {
    for (const part of treeParts(kind, ctx.lod === 'low')) {
      const im = new THREE.InstancedMesh(ctx.kit.track(part.geo), colors[part.color], list.length);
      list.forEach((s, i) => {
        q.setFromAxisAngle(up, s.ry);
        m.compose(new THREE.Vector3(s.x, s.y ?? 0, s.z), q, new THREE.Vector3(s.s, s.s, s.s));
        im.setMatrixAt(i, m);
        if (part.color === 'leaf' || part.color === 'palm') {
          const v = 0.8 + ctx.rng() * 0.35;
          im.setColorAt(i, tint.setRGB(v, v * (0.95 + ctx.rng() * 0.1), v * 0.9));
        }
      });
      im.castShadow = ctx.lod === 'high';
      im.receiveShadow = true;
      im.userData.dynamic = true;
      im.computeBoundingSphere();
      parent.add(im);
    }
  });
}

export function scatterRocks(parent: THREE.Object3D, ctx: BuildCtx, spots: { x: number; z: number; s: number }[]): void {
  const im = new THREE.InstancedMesh(ctx.kit.track(new THREE.DodecahedronGeometry(1, 0)), ctx.kit.std(0x8d877c, { flat: true, rough: 1 }), spots.length);
  const m = new THREE.Matrix4();
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  spots.forEach((p, i) => {
    e.set(ctx.rng() * 3, ctx.rng() * 3, ctx.rng() * 3);
    q.setFromEuler(e);
    m.compose(new THREE.Vector3(p.x, p.s * 0.25, p.z), q, new THREE.Vector3(p.s, p.s * 0.6, p.s * 0.9));
    im.setMatrixAt(i, m);
  });
  im.castShadow = true;
  im.userData.dynamic = true;
  parent.add(im);
}

// ───────────────────────── Hồ sen ─────────────────────────

export function addLotusPond(parent: THREE.Object3D, ctx: BuildCtx, x: number, z: number, rx: number, rz: number): void {
  const g = group(parent, x, 0, z);
  const P = ctx.style.palette;
  const seg = ctx.lod === 'low' ? 16 : 40;
  mesh(g, cyl(1, 1, 0.45, seg), ctx.kit.std(P.stone, { map: 'stone', repeat: 4 }), 0, 0.22, 0, { s: [rx + 0.5, 1, rz + 0.5] });
  const water = mesh(g, new THREE.CircleGeometry(1, seg), ctx.kit.std(P.water, { rough: 0.06, metal: 0.3 }), 0, 0.4, 0, { rx: -Math.PI / 2, s: [rx, rz, 1], shadow: false });
  water.receiveShadow = true;
  const n = Math.floor(rx * rz * (ctx.lod === 'low' ? 0.3 : 0.8));
  const pads = new THREE.InstancedMesh(ctx.kit.track(new THREE.CircleGeometry(0.45, 9)), ctx.kit.std(0x3f7a33, { side: THREE.DoubleSide }), n);
  const flowers = new THREE.InstancedMesh(ctx.kit.track(lathe([[0, 0], [0.12, 0.05], [0.2, 0.18], [0.12, 0.3], [0, 0.25]], 8)), ctx.kit.std(0xf2a6b8, { rough: 0.6, emissive: 0x3a0a14, emissiveIntensity: 0.3 }), n);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  let fi = 0;
  for (let i = 0; i < n; i++) {
    const a = ctx.rng() * Math.PI * 2;
    const r = Math.sqrt(ctx.rng()) * 0.82;
    const px = Math.cos(a) * r * rx;
    const pz = Math.sin(a) * r * rz;
    const s = 0.7 + ctx.rng() * 0.6;
    m.compose(new THREE.Vector3(px, 0.42, pz), q, new THREE.Vector3(s, s, s));
    pads.setMatrixAt(i, m);
    if (ctx.rng() < 0.45) {
      m.makeTranslation(px + 0.1, 0.44, pz);
      flowers.setMatrixAt(fi++, m);
    }
  }
  flowers.count = fi;
  pads.userData.dynamic = flowers.userData.dynamic = true;
  g.add(pads, flowers);
}

// ───────────────────────── Ao sen có thành đá, cá koi, hòn non bộ ─────────────────────────

export interface KoiPond {
  /** Ô chữ nhật bao ao (world) để không trồng cây đè lên. */
  bounds: { x0: number; x1: number; z0: number; z1: number };
}

/**
 * Ao sen đầy đủ: lòng ao sẫm, mặt nước thấp hơn thành, thành ghép đá tảng (1 InstancedMesh),
 * sen + lá súng, đàn cá koi bơi (1 InstancedMesh thân + 1 vây đuôi, cập nhật mỗi khung hình),
 * hòn non bộ có tháp nhỏ và thác nước. `island`: chừa giữa ao cho tượng (Quan Âm lộ thiên).
 */
export function addKoiPond(parent: THREE.Object3D, ctx: BuildCtx, x: number, z: number, rx: number, rz: number, island: boolean): KoiPond {
  const { kit, rng } = ctx;
  const low = ctx.lod === 'low';
  const P = ctx.style.palette;
  const g = group(parent, x, 0, z);
  const seg = low ? 20 : 48;
  const waterY = 0.28;

  // Lòng ao + mặt nước
  mesh(g, new THREE.CircleGeometry(1, seg), kit.std(0x1e2a22, { rough: 1 }), 0, 0.02, 0, { rx: -Math.PI / 2, s: [rx, rz, 1], shadow: false });
  const water = mesh(g, new THREE.CircleGeometry(1, seg), kit.std(P.water, { rough: 0.05, metal: 0.25, transparent: true, opacity: 0.82 }), 0, waterY, 0, { rx: -Math.PI / 2, s: [rx, rz, 1], shadow: false, dynamic: true });
  water.receiveShadow = true;

  // Thành đá: đá tảng xếp theo chu vi elip, cao thấp so le
  const perim = Math.PI * (3 * (rx + rz) - Math.sqrt((3 * rx + rz) * (rx + 3 * rz)));
  const nRim = Math.round(perim / (low ? 0.9 : 0.6));
  const rim = new THREE.InstancedMesh(kit.track(new THREE.DodecahedronGeometry(1, low ? 0 : 1)), kit.std(0x8e8678, { flat: true, rough: 0.95, map: low ? undefined : 'stone' }), nRim);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (let i = 0; i < nRim; i++) {
    const a = (i / nRim) * Math.PI * 2;
    const s = 0.38 + rng() * 0.22;
    e.set(rng() * 0.6, -a + rng() * 0.4, rng() * 0.6);
    q.setFromEuler(e);
    m.compose(new THREE.Vector3(Math.cos(a) * (rx + 0.15), 0.18 + rng() * 0.1, Math.sin(a) * (rz + 0.15)), q, new THREE.Vector3(s * 1.4, s * 0.85, s));
    rim.setMatrixAt(i, m);
  }
  rim.castShadow = !low;
  rim.receiveShadow = true;
  rim.userData.dynamic = true;
  g.add(rim);

  // Hòn non bộ (lệch về một phía) + tháp nhỏ + thác
  const rockX = island ? -rx * 0.5 : 0;
  const rockZ = island ? -rz * 0.25 : 0;
  const rockMat = kit.std(0x77736a, { flat: true, rough: 1 });
  const stack: [number, number, number, number][] = [[0, 0.5, 0, 1.2], [0.5, 0.9, 0.2, 0.8], [-0.4, 1.3, -0.1, 0.75], [0.1, 1.9, 0.05, 0.6], [-0.15, 2.5, 0, 0.42], [0.55, 1.6, 0.4, 0.45]];
  for (const [sx, sy, sz, sc] of stack) mesh(g, new THREE.DodecahedronGeometry(sc, 0), rockMat, rockX + sx, sy, rockZ + sz, { s: [1, 1.25, 0.9], ry: rng() * 6 });
  mesh(g, cyl(0.12, 0.16, 0.5, 6), kit.std(P.wall), rockX - 0.15, 2.95, rockZ);
  mesh(g, cone(0.32, 0.25, 6), kit.std(P.roof), rockX - 0.15, 3.3, rockZ);
  if (!low) {
    for (let k = 0; k < 5; k++) mesh(g, sph(0.22, 8, 6), kit.std(P.foliage, { rough: 1 }), rockX + rng.range(-0.6, 0.6), 1.3 + rng() * 1.3, rockZ + rng.range(-0.3, 0.4), { s: [1, 0.7, 1] });
    const fall = mesh(g, new THREE.PlaneGeometry(0.45, 1.6), kit.std(0xdfeff5, { transparent: true, opacity: 0.55, emissive: 0x8fb7c4, emissiveIntensity: 0.3, side: THREE.DoubleSide }), rockX + 0.45, 1.0, rockZ + 0.75, { shadow: false, dynamic: true });
    ctx.updaters.push((t) => {
      fall.scale.y = 1 + Math.sin(t * 9) * 0.03;
      (fall.material as THREE.MeshStandardMaterial).opacity = 0.5 + Math.sin(t * 13) * 0.06;
    });
  }

  // Sen & lá súng (tránh hòn non bộ và đảo giữa)
  const n = Math.floor(rx * rz * (low ? 0.25 : 0.6));
  const pads = new THREE.InstancedMesh(kit.track(new THREE.CircleGeometry(0.45, 9)), kit.std(0x3f7a33, { side: THREE.DoubleSide }), n);
  const flowers = new THREE.InstancedMesh(kit.track(lathe([[0, 0], [0.12, 0.05], [0.2, 0.18], [0.12, 0.3], [0, 0.25]], 8)), kit.std(0xf2a6b8, { rough: 0.6, emissive: 0x3a0a14, emissiveIntensity: 0.3 }), n);
  const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  let pi = 0;
  let fi = 0;
  for (let i = 0; i < n * 3 && pi < n; i++) {
    const a = rng() * Math.PI * 2;
    const r = 0.35 + Math.sqrt(rng()) * 0.55;
    const px = Math.cos(a) * r * rx;
    const pz = Math.sin(a) * r * rz;
    if (Math.hypot(px - rockX, pz - rockZ) < 1.8 || (island && Math.hypot(px, pz) < 1.8)) continue;
    const s = 0.7 + rng() * 0.6;
    m.compose(new THREE.Vector3(px, waterY + 0.02, pz), flat, new THREE.Vector3(s, s, s));
    pads.setMatrixAt(pi++, m);
    if (rng() < 0.4) {
      m.makeTranslation(px + 0.1, waterY + 0.04, pz);
      flowers.setMatrixAt(fi++, m);
    }
  }
  pads.count = pi;
  flowers.count = fi;
  pads.userData.dynamic = flowers.userData.dynamic = true;
  g.add(pads, flowers);

  // Cá koi: thân + vây đuôi, màu từng con (trắng, cam, đỏ, vàng, đốm)
  const nKoi = low ? 5 : 8 + ctx.style.size * 3;
  const body = new THREE.InstancedMesh(kit.track(new THREE.SphereGeometry(1, 10, 8)), kit.std(0xffffff, { rough: 0.35 }), nKoi);
  const tail = new THREE.InstancedMesh(kit.track(new THREE.ConeGeometry(1, 1, 4)), kit.std(0xffffff, { rough: 0.5, side: THREE.DoubleSide }), nKoi);
  const colors = [0xff7a1a, 0xf5f1e6, 0xd8341f, 0xffc23a, 0xf0e0c8, 0x1d1d1d];
  const c = new THREE.Color();
  const fish = Array.from({ length: nKoi }, (_, i) => {
    c.setHex(colors[i % colors.length]);
    body.setColorAt(i, c);
    tail.setColorAt(i, c);
    return { r: 0.45 + rng() * 0.4, a: rng() * Math.PI * 2, w: (0.12 + rng() * 0.12) * (rng() < 0.5 ? 1 : -1), s: 0.16 + rng() * 0.1, y: waterY - 0.08 - rng() * 0.08, ph: rng() * 10 };
  });
  body.userData.dynamic = tail.userData.dynamic = true;
  body.frustumCulled = tail.frustumCulled = false;
  g.add(body, tail);
  const tq = new THREE.Quaternion();
  const ry = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const off = new THREE.Vector3();
  ctx.updaters.push((t, dt) => {
    fish.forEach((f, i) => {
      f.a += f.w * dt;
      const wob = Math.sin(t * 0.7 + f.ph) * 0.06;
      pos.set(Math.cos(f.a) * rx * (f.r + wob), f.y, Math.sin(f.a) * rz * (f.r + wob));
      const heading = Math.atan2(-Math.sin(f.a) * rz * Math.sign(f.w), Math.cos(f.a) * rx * Math.sign(f.w)) + Math.sin(t * 6 + f.ph) * 0.12;
      ry.setFromAxisAngle(up, -heading + Math.PI / 2);
      m.compose(pos, ry, new THREE.Vector3(f.s * 0.45, f.s * 0.35, f.s * 1.25));
      body.setMatrixAt(i, m);
      off.set(0, 0, -f.s * 1.4).applyQuaternion(ry);
      tq.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2).premultiply(ry);
      m.compose(pos.clone().add(off), tq, new THREE.Vector3(f.s * 0.45, f.s * 0.7, f.s * 0.12));
      tail.setMatrixAt(i, m);
    });
    body.instanceMatrix.needsUpdate = tail.instanceMatrix.needsUpdate = true;
  });

  ctx.nav?.ellipse(x, z, rx + 0.6, rz + 0.6);
  return { bounds: { x0: x - rx - 1, x1: x + rx + 1, z0: z - rz - 1, z1: z + rz + 1 } };
}
