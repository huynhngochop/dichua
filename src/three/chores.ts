import * as THREE from 'three';
import type { Kit } from './kit';
import type { Rng } from '../lib/rng';
import type { Updater } from './ctx';

/**
 * Lá rụng trên sân lát + đồ công quả (chổi, ky hốt rác). Toàn bộ lá là 1 InstancedMesh.
 * Trạng thái mỗi lá: nằm rải (loose) → đang bị quét (moving) → nằm trong đống (pile) → đã hốt (gone).
 * Lá đã hốt rụng lại dần từ trên cây xuống để sân không bao giờ sạch hẳn.
 */
const LOOSE = 0;
const MOVING = 1;
const PILE = 2;
const GONE = 3;
const FALLING = 4;

export interface Leaves {
  readonly mesh: THREE.InstancedMesh;
  loose(): number;
  pile(): { x: number; z: number; n: number } | null;
  /** Lá rải gần (x, z) nhất. */
  nearest(x: number, z: number): { x: number; z: number } | null;
  /** Quét lá trong bán kính r quanh (x, z) dồn về đống; trả về số lá vừa quét. */
  sweep(x: number, z: number, r: number): number;
  /** Hốt cả đống; trả về số lá hốt được. */
  scoop(): number;
}

export function createLeaves(parent: THREE.Object3D, kit: Kit, rng: Rng, updaters: Updater[], spots: { x: number; z: number; y: number }[], regrowSec = 6): Leaves {
  const n = spots.length;
  const geo = kit.track(new THREE.PlaneGeometry(0.15, 0.09).rotateX(-Math.PI / 2));
  const im = new THREE.InstancedMesh(geo, kit.std(0xffffff, { rough: 0.9, side: THREE.DoubleSide }), Math.max(1, n));
  im.userData.dynamic = true;
  im.receiveShadow = true;
  im.frustumCulled = false;
  parent.add(im);

  const COLORS = [0xc98a2c, 0xa8551f, 0xd9b23a, 0x7d5a2a, 0x9c3b1c, 0x8a7a2a];
  const c = new THREE.Color();
  const st = new Uint8Array(n);
  const x = new Float32Array(n);
  const z = new Float32Array(n);
  const y = new Float32Array(n);
  const rot = new Float32Array(n);
  const from = new Float32Array(n * 2);
  const to = new Float32Array(n * 2);
  const t0 = new Float32Array(n);
  const home = spots.map((p) => ({ ...p }));
  for (let i = 0; i < n; i++) {
    x[i] = spots[i].x;
    z[i] = spots[i].z;
    y[i] = spots[i].y;
    rot[i] = rng() * Math.PI * 2;
    c.setHex(COLORS[i % COLORS.length]).offsetHSL(0, 0, rng.range(-0.06, 0.06));
    im.setColorAt(i, c);
  }
  let pileAt: { x: number; z: number } | null = null;
  let now = 0;
  let regrow = 0;

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = new THREE.Vector3(1, 1, 1);
  const hidden = new THREE.Vector3(0, 0, 0);
  const p = new THREE.Vector3();
  const write = (i: number, lift = 0, tilt = 0) => {
    if (st[i] === GONE) {
      m.compose(p.set(0, -50, 0), q.identity(), hidden);
    } else {
      e.set(tilt, rot[i], tilt * 0.6);
      q.setFromEuler(e);
      m.compose(p.set(x[i], y[i] + 0.012 + lift, z[i]), q, s);
    }
    im.setMatrixAt(i, m);
  };
  for (let i = 0; i < n; i++) write(i);

  updaters.push((_t, dt) => {
    now += dt;
    let dirty = false;
    for (let i = 0; i < n; i++) {
      if (st[i] === MOVING) {
        const k = Math.min(1, (now - t0[i]) / 0.9);
        x[i] = from[i * 2] + (to[i * 2] - from[i * 2]) * k;
        z[i] = from[i * 2 + 1] + (to[i * 2 + 1] - from[i * 2 + 1]) * k;
        rot[i] += dt * 4;
        write(i, Math.sin(k * Math.PI) * 0.18, Math.sin(k * Math.PI) * 0.8);
        if (k >= 1) {
          st[i] = PILE;
          write(i, 0.03 + rng() * 0.08, rng() * 0.6);
        }
        dirty = true;
      } else if (st[i] === FALLING) {
        const k = Math.min(1, (now - t0[i]) / 3.5);
        rot[i] += dt * 2;
        x[i] += Math.sin(now * 2 + i) * dt * 0.3;
        write(i, (1 - k) * 4, Math.sin(now * 3 + i) * 0.9);
        if (k >= 1) {
          st[i] = LOOSE;
          write(i);
        }
        dirty = true;
      }
    }
    // lá rụng lại dần (chỉ những lá đã hốt)
    regrow += dt;
    if (regrow > regrowSec) {
      regrow = 0;
      const gone: number[] = [];
      for (let i = 0; i < n; i++) if (st[i] === GONE) gone.push(i);
      if (gone.length) {
        const i = gone[Math.floor(rng() * gone.length)];
        const h = home[Math.floor(rng() * home.length)];
        x[i] = h.x + rng.range(-0.6, 0.6);
        z[i] = h.z + rng.range(-0.6, 0.6);
        y[i] = h.y;
        st[i] = FALLING;
        t0[i] = now;
        dirty = true;
      }
    }
    if (dirty) im.instanceMatrix.needsUpdate = true;
  });

  return {
    mesh: im,
    loose: () => {
      let k = 0;
      for (let i = 0; i < n; i++) if (st[i] === LOOSE) k++;
      return k;
    },
    pile: () => {
      if (!pileAt) return null;
      let k = 0;
      for (let i = 0; i < n; i++) if (st[i] === PILE || st[i] === MOVING) k++;
      return k ? { ...pileAt, n: k } : null;
    },
    nearest: (px, pz) => {
      let best = -1;
      let bd = Infinity;
      for (let i = 0; i < n; i++) {
        if (st[i] !== LOOSE) continue;
        const d = (x[i] - px) ** 2 + (z[i] - pz) ** 2;
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      return best < 0 ? null : { x: x[best], z: z[best] };
    },
    sweep: (px, pz, r) => {
      if (!pileAt) pileAt = { x: px, z: pz };
      let k = 0;
      for (let i = 0; i < n; i++) {
        if (st[i] !== LOOSE || (x[i] - px) ** 2 + (z[i] - pz) ** 2 > r * r) continue;
        st[i] = MOVING;
        t0[i] = now + rng() * 0.4;
        from[i * 2] = x[i];
        from[i * 2 + 1] = z[i];
        const a = rng() * Math.PI * 2;
        const rr = Math.sqrt(rng()) * 0.35;
        to[i * 2] = pileAt.x + Math.cos(a) * rr;
        to[i * 2 + 1] = pileAt.z + Math.sin(a) * rr;
        k++;
      }
      return k;
    },
    scoop: () => {
      let k = 0;
      for (let i = 0; i < n; i++) {
        if (st[i] !== PILE && st[i] !== MOVING) continue;
        st[i] = GONE;
        write(i);
        k++;
      }
      if (k) im.instanceMatrix.needsUpdate = true;
      pileAt = null;
      return k;
    },
  };
}

/** Chổi tre + ky hốt rác cầm tay (bám theo nhân vật mỗi khung hình). */
export function createChoreTools(parent: THREE.Object3D, kit: Kit): { broom: THREE.Group; pan: THREE.Group; heap: THREE.Mesh } {
  const bamboo = kit.std(0xb89a5a, { rough: 0.7 });
  const straw = kit.std(0x8a6a34, { rough: 1, side: THREE.DoubleSide });
  const broom = new THREE.Group();
  const stick = new THREE.Mesh(kit.track(new THREE.CylinderGeometry(0.018, 0.022, 1.25, 6)), bamboo);
  stick.position.y = 0.62;
  // chổi tre: đầu chổi xoè dẹt như chổi quét sân thật
  const bristle = new THREE.Mesh(kit.track(new THREE.ConeGeometry(0.2, 0.55, 10, 1, true)), straw);
  bristle.position.y = 0.12;
  bristle.rotation.x = Math.PI;
  bristle.scale.set(1.6, 1, 0.45);
  broom.add(stick, bristle);

  const pan = new THREE.Group();
  const tin = kit.std(0x4f6a3a, { rough: 0.6, metal: 0.3 });
  const tray = new THREE.Mesh(kit.track(new THREE.BoxGeometry(0.32, 0.03, 0.26)), tin);
  const back = new THREE.Mesh(kit.track(new THREE.BoxGeometry(0.32, 0.12, 0.02)), tin);
  back.position.set(0, 0.06, -0.12);
  const handle = new THREE.Mesh(kit.track(new THREE.CylinderGeometry(0.015, 0.015, 0.7, 6)), bamboo);
  handle.position.set(0, 0.35, -0.13);
  const heap = new THREE.Mesh(kit.track(new THREE.SphereGeometry(0.12, 8, 6)), kit.std(0xa8551f, { rough: 1 }));
  heap.position.set(0, 0.04, 0);
  heap.scale.set(1, 0.4, 0.9);
  pan.add(tray, back, handle, heap);

  for (const g of [broom, pan]) {
    g.visible = false;
    g.userData.dynamic = true;
    g.traverse((o) => (o.userData.dynamic = true));
    parent.add(g);
  }
  return { broom, pan, heap };
}
