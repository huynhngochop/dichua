import * as THREE from 'three';
import { box, cone, cyl, mesh, type BuildCtx } from './ctx';
import { addBuddha } from './statue';

/**
 * Công trình ngoài sân:
 * - Án dâng sớ: án thư gỗ sơn son dưới mái nhỏ, hòm sớ sơn đỏ; dâng sớ ⇒ một cuộn sớ đặt lên khay rồi cất vào hòm.
 *   (Thay lò hoá vàng: Giáo hội Phật giáo Việt Nam khuyến cáo không đốt vàng mã tại cơ sở thờ tự Phật giáo.)
 * - Tượng Phật lộ thiên giữa sân: bệ đá tròn nhiều cấp, tòa sen, tượng ngồi lớn (điêu khắc như tượng trong điện).
 * Mọi món khai báo vật cản + chỗ đứng qua ctx.nav.
 */

export interface PetitionAltar {
  /** Chỗ đứng trước án (world). */
  stand: THREE.Vector3;
  /** Hướng mặt khi đứng dâng sớ. */
  yaw: number;
  /** Cuộn sớ hiện trên khay `sec` giây rồi thu vào hòm. */
  place(sec?: number): void;
}

export function addPetitionAltar(parent: THREE.Object3D, ctx: BuildCtx, x: number, z: number, ry: number): PetitionAltar {
  const { kit } = ctx;
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  parent.add(g);
  const lacquer = kit.std(ctx.style.palette.column, { rough: 0.55 });
  const red = kit.std(0x9a1f17, { rough: 0.5 });
  const stone = kit.std(ctx.style.palette.stone, { map: 'stone' });
  const roof = kit.std(ctx.style.palette.roof, { rough: 0.7 });
  const trim = kit.gold(ctx.style.palette.gold, 0.4);
  // bệ đá + án thư 4 chân + mặt án
  mesh(g, box(2.0, 0.16, 1.3), stone, 0, 0.08, 0);
  for (const [sx, sz] of [[-0.7, -0.35], [0.7, -0.35], [-0.7, 0.35], [0.7, 0.35]]) mesh(g, box(0.09, 0.78, 0.09), lacquer, sx, 0.55, sz);
  mesh(g, box(1.7, 0.08, 0.95), lacquer, 0, 0.98, 0);
  mesh(g, box(1.78, 0.05, 1.03), trim, 0, 0.93, 0, { shadow: false });
  // hòm sớ sơn đỏ, nắp viền vàng, khe nhận sớ
  mesh(g, box(0.62, 0.4, 0.42), red, -0.38, 1.22, -0.1);
  mesh(g, box(0.68, 0.05, 0.48), trim, -0.38, 1.44, -0.1, { shadow: false });
  mesh(g, box(0.34, 0.02, 0.05), kit.std(0x1a0d08), -0.38, 1.47, -0.1, { shadow: false });
  // khay gỗ đặt sớ + lư hương nhỏ
  mesh(g, box(0.5, 0.04, 0.32), lacquer, 0.4, 1.04, 0.12);
  mesh(g, cyl(0.12, 0.09, 0.14, 12), kit.bronze(), 0.4, 1.09, -0.25);
  // 2 cột + mái nhỏ che án
  for (const sx of [-0.95, 0.95]) mesh(g, cyl(0.06, 0.06, 2.1, 8), red, sx, 1.13, -0.55);
  mesh(g, cone(1.45, 0.5, 4), roof, 0, 2.42, -0.15, { ry: Math.PI / 4, s: [1, 0.6, 1] });
  // biển "DÂNG SỚ"
  mesh(g, new THREE.PlaneGeometry(0.9, 0.22), kit.textPlaque('DÂNG SỚ', '#f4d27a', '#7a1414'), 0, 1.95, -0.5, { shadow: false });
  // cuộn sớ (động): giấy vàng nhạt cuộn tròn, hiện trên khay khi dâng
  const scroll = mesh(g, cyl(0.045, 0.045, 0.36, 10), kit.std(0xf2dc9a, { emissive: 0xffd27a, emissiveIntensity: 0.25 }), 0.4, 1.1, 0.12, { rz: Math.PI / 2, shadow: false });
  scroll.userData.dynamic = true;
  scroll.visible = false;
  let until = 0;
  let t = 0;
  ctx.updaters.push((time) => {
    t = time;
    const left = until - time;
    scroll.visible = left > 0;
    if (left > 0) {
      // 0.6 s cuối: cuộn sớ trượt vào khe hòm
      const k = Math.min(1, Math.max(0, (0.6 - left) / 0.6));
      scroll.position.set(0.4 - 0.78 * k, 1.1 + 0.4 * Math.sin(k * Math.PI) + 0.35 * k, 0.12 - 0.22 * k);
      scroll.scale.setScalar(1 - 0.6 * k);
    }
  });
  ctx.nav?.rect(x, z, 1.05, 0.7, ry);
  const fwd = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
  const stand = new THREE.Vector3(x, 0, z).addScaledVector(fwd, 1.4);
  ctx.nav?.spot({ kind: 'petition', x: stand.x, z: stand.z, yaw: ry + Math.PI });
  return {
    stand,
    yaw: ry + Math.PI,
    place: (sec = 4) => {
      until = t + sec;
    },
  };
}

/** Tượng Phật lộ thiên giữa sân: bệ tròn 3 cấp + tượng ngồi lớn nhìn ra cổng. */
export function addOutdoorBuddha(parent: THREE.Object3D, ctx: BuildCtx, x: number, z: number, height: number): number {
  const { kit } = ctx;
  const stone = kit.std(ctx.style.palette.stone, { map: 'stone', rough: 0.85 });
  const trim = kit.gold(ctx.style.palette.gold, 0.4);
  const R = Math.max(1.6, height * 0.42);
  mesh(parent, cyl(R + 0.6, R + 0.7, 0.35, 32), stone, x, 0.175, z);
  mesh(parent, cyl(R + 0.2, R + 0.3, 0.35, 32), stone, x, 0.525, z);
  mesh(parent, cyl(R - 0.1, R, 0.5, 32), stone, x, 0.95, z);
  mesh(parent, new THREE.TorusGeometry(R - 0.05, 0.05, 6, 48), trim, x, 1.2, z, { rx: Math.PI / 2, shadow: false });
  addBuddha(parent, { ...ctx, far: true }, ctx.style.statue, height, x, 1.2, z); // luôn nhìn từ xa ⇒ điêu khắc thô hơn
  ctx.nav?.circle(x, z, R + 0.75);
  // chỗ đứng chiêm bái trước tượng
  ctx.nav?.spot({ kind: 'view', x, z: z + R + 1.6, yaw: Math.PI });
  return R + 0.75;
}

/** Kiểu trang trí sân theo mùa lễ (src/data/events.ts) — trùng tên với EventDecor. */
export type YardDecor = 'red-lanterns' | 'lotus-lanterns' | 'flags' | 'roses';

/**
 * Trang trí ngày lễ dọc lối vào sân, mỗi kiểu 1 InstancedMesh (+ dây):
 * - red-lanterns: đèn lồng đỏ (rằm, mùng một, Tết)
 * - lotus-lanterns: đèn hoa sen hồng (Phật Đản, Vu Lan)
 * - flags: dây cờ Phật giáo ngũ sắc (xanh, vàng, đỏ, trắng, cam) giăng cao
 * - roses: khóm hồng đỏ hai bên lối đi (Vu Lan)
 */
export function addFestiveDecor(parent: THREE.Object3D, ctx: BuildCtx, z0: number, z1: number, kinds: YardDecor[]): void {
  for (const k of kinds) {
    if (k === 'red-lanterns') addLanternRow(parent, ctx, z0, z1, 3.4, 2.4, 'red');
    else if (k === 'lotus-lanterns') addLanternRow(parent, ctx, z0, z1, kinds.includes('red-lanterns') ? 2.9 : 3.4, kinds.includes('red-lanterns') ? 3.1 : 2.4, 'lotus');
    else if (k === 'flags') addFlagLines(parent, ctx, z0, z1);
    else if (k === 'roses') addRoseBeds(parent, ctx, z0, z1);
  }
}

/** Giữ tên cũ: ngày rằm / mùng một ⇒ đèn lồng đỏ. */
export function addFestiveLanterns(parent: THREE.Object3D, ctx: BuildCtx, z0: number, z1: number): void {
  addLanternRow(parent, ctx, z0, z1, 3.4, 2.4, 'red');
}

function addLanternRow(parent: THREE.Object3D, ctx: BuildCtx, z0: number, z1: number, height: number, x: number, kind: 'red' | 'lotus'): void {
  const { kit } = ctx;
  const n = Math.max(4, Math.floor(Math.abs(z1 - z0) / 1.6));
  const geo =
    kind === 'red'
      ? kit.track(new THREE.SphereGeometry(0.22, 12, 8).scale(1, 1.25, 1))
      : kit.track(new THREE.ConeGeometry(0.24, 0.34, 8, 1, true).rotateX(Math.PI)); // đài sen ngửa
  const mat =
    kind === 'red'
      ? kit.std(0xd8261c, { emissive: 0xff3a1a, emissiveIntensity: 0.55, rough: 0.6 })
      : kit.std(0xf4a0c0, { emissive: 0xff8ab8, emissiveIntensity: 0.6, rough: 0.6, side: THREE.DoubleSide });
  const im = new THREE.InstancedMesh(geo, mat, n * 2);
  const m = new THREE.Matrix4();
  let i = 0;
  for (const sx of [-1, 1]) {
    for (let k = 0; k < n; k++) {
      const z = z0 + ((z1 - z0) * (k + 0.5)) / n;
      const sag = Math.sin(((k + 0.5) / n) * Math.PI) * 0.35; // dây võng ở giữa
      m.makeTranslation(sx * x, height - sag, z);
      im.setMatrixAt(i++, m);
    }
    mesh(parent, cyl(0.012, 0.012, Math.abs(z1 - z0), 4), kit.std(0x3a2a1a), sx * x, height + 0.25, (z0 + z1) / 2, { rx: Math.PI / 2, shadow: false });
  }
  im.userData.dynamic = true;
  im.computeBoundingSphere();
  parent.add(im);
}

/** Dây cờ ngũ sắc giăng ngang lối vào, mỗi lá cờ một tam giác nhỏ (1 InstancedMesh, màu theo từng lá). */
function addFlagLines(parent: THREE.Object3D, ctx: BuildCtx, z0: number, z1: number): void {
  const { kit } = ctx;
  const COLORS = [0x2a5fb8, 0xf2c230, 0xc8281e, 0xf4f1ea, 0xe8822a];
  const lines = Math.max(2, Math.floor(Math.abs(z1 - z0) / 4));
  const per = 14;
  const span = 5.6;
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.13, 0, 0, 0.13, 0, 0, 0, -0.3, 0], 3));
  tri.computeVertexNormals();
  const im = new THREE.InstancedMesh(kit.track(tri), kit.std(0xffffff, { side: THREE.DoubleSide, rough: 0.8 }), lines * per);
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  let i = 0;
  for (let l = 0; l < lines; l++) {
    const z = z0 + ((z1 - z0) * (l + 0.5)) / lines;
    for (let k = 0; k < per; k++) {
      const t = (k + 0.5) / per;
      const x = -span / 2 + span * t;
      const y = 4.2 - Math.sin(t * Math.PI) * 0.45;
      m.makeTranslation(x, y, z);
      im.setMatrixAt(i, m);
      im.setColorAt(i++, c.setHex(COLORS[k % COLORS.length]));
    }
    mesh(parent, cyl(0.01, 0.01, span, 4), kit.std(0x3a2a1a), 0, 4.2, z, { rz: Math.PI / 2, shadow: false });
  }
  im.userData.dynamic = true;
  im.computeBoundingSphere();
  parent.add(im);
}

/** Khóm hồng đỏ hai bên lối đi (cụm cầu nhỏ trên bụi lá), không chắn lối: đặt sát mép lối. */
function addRoseBeds(parent: THREE.Object3D, ctx: BuildCtx, z0: number, z1: number): void {
  const { kit } = ctx;
  const n = Math.max(3, Math.floor(Math.abs(z1 - z0) / 3));
  const bush = new THREE.InstancedMesh(kit.track(new THREE.SphereGeometry(0.32, 8, 6).scale(1, 0.7, 1)), kit.std(0x2f5a2a, { rough: 0.9 }), n * 2);
  const rose = new THREE.InstancedMesh(kit.track(new THREE.IcosahedronGeometry(0.07, 0)), kit.std(0xd8344a, { rough: 0.6 }), n * 2 * 5);
  const m = new THREE.Matrix4();
  let b = 0;
  let r = 0;
  for (const sx of [-1, 1]) {
    for (let k = 0; k < n; k++) {
      const z = z0 + ((z1 - z0) * (k + 0.5)) / n;
      const x = sx * 2.6;
      m.makeTranslation(x, 0.22, z);
      bush.setMatrixAt(b++, m);
      for (let f = 0; f < 5; f++) {
        const a = (f / 5) * Math.PI * 2 + k;
        m.makeTranslation(x + Math.cos(a) * 0.22, 0.4 + (f % 2) * 0.05, z + Math.sin(a) * 0.2);
        rose.setMatrixAt(r++, m);
      }
      ctx.nav?.circle(x, z, 0.35);
    }
  }
  for (const im of [bush, rose]) {
    im.userData.dynamic = true;
    im.computeBoundingSphere();
    parent.add(im);
  }
}
