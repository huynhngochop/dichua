import * as THREE from 'three';
import { box, cone, cyl, mesh, type BuildCtx } from './ctx';
import { lathe } from './geo';
import { addBuddha } from './statue';

/**
 * Công trình ngoài sân:
 * - Lò hoá vàng: tháp gạch nung mái ngói, miệng lò hồng lửa; hoá vàng ⇒ lửa bùng lên vài giây.
 * - Tượng Phật lộ thiên giữa sân: bệ đá tròn nhiều cấp, tòa sen, tượng ngồi lớn (điêu khắc như tượng trong điện).
 * Mọi món khai báo vật cản + chỗ đứng qua ctx.nav.
 */

export interface PaperFurnace {
  /** Chỗ đứng trước miệng lò (world). */
  stand: THREE.Vector3;
  /** Hướng mặt khi đứng hoá vàng. */
  yaw: number;
  /** Lửa bùng lên `sec` giây. */
  burn(sec?: number): void;
}

export function addPaperFurnace(parent: THREE.Object3D, ctx: BuildCtx, x: number, z: number, ry: number): PaperFurnace {
  const { kit } = ctx;
  const low = ctx.lod === 'low';
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  parent.add(g);
  const brick = kit.std(0x9a4a2c, { map: low ? undefined : 'stone', rough: 0.95 });
  const stone = kit.std(ctx.style.palette.stone, { map: 'stone' });
  const roof = kit.std(ctx.style.palette.roof, { rough: 0.7 });
  // bệ + thân lò vuông thu dần + mái chóp nhỏ + ống khói
  mesh(g, box(1.7, 0.3, 1.7), stone, 0, 0.15, 0);
  mesh(g, box(1.3, 1.3, 1.3), brick, 0, 0.95, 0);
  mesh(g, box(1.05, 0.7, 1.05), brick, 0, 1.95, 0);
  mesh(g, cone(0.95, 0.55, 4), roof, 0, 2.58, 0, { ry: Math.PI / 4 });
  mesh(g, cyl(0.16, 0.2, 0.8, 8), brick, 0, 3.1, 0);
  mesh(g, box(0.5, 0.5, 0.06), kit.std(0x2a1610), 0, 1.0, 0.64); // khung miệng lò
  // miệng lò hồng lửa (sáng nhấp nháy) + ngọn lửa bùng khi hoá vàng
  const ember = kit.std(0xff7a2a, { emissive: 0xff5a10, emissiveIntensity: 0.8 });
  const mouth = mesh(g, new THREE.PlaneGeometry(0.4, 0.38), ember, 0, 1.0, 0.68, { shadow: false });
  mouth.userData.dynamic = true;
  const flame = mesh(g, lathe([[0, 0], [0.14, 0.05], [0.12, 0.25], [0.05, 0.45], [0, 0.55]], 10), kit.glow(0xffa040, 1.6), 0, 0.82, 0.72, { shadow: false });
  flame.userData.dynamic = true;
  flame.scale.setScalar(0.001);
  // chữ "Hoá vàng" trên mi lò
  mesh(g, new THREE.PlaneGeometry(0.9, 0.22), kit.textPlaque('HOÁ VÀNG', '#f4d27a', '#7a1414'), 0, 1.75, 0.53, { shadow: false });
  let until = 0;
  let t = 0;
  ctx.updaters.push((time) => {
    t = time;
    const m = mouth.material as THREE.MeshStandardMaterial;
    const burning = time < until;
    m.emissiveIntensity = (burning ? 2.2 : 0.7) + Math.sin(time * 9) * 0.15 + Math.sin(time * 23) * 0.08;
    const k = burning ? Math.min(1, (until - time) * 1.5) : 0;
    flame.scale.set(k * (1 + Math.sin(time * 14) * 0.12), k * (1.1 + Math.sin(time * 11) * 0.2), k);
  });
  ctx.nav?.rect(x, z, 0.9, 0.9, ry);
  const fwd = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
  const stand = new THREE.Vector3(x, 0, z).addScaledVector(fwd, 1.6);
  ctx.nav?.spot({ kind: 'furnace', x: stand.x, z: stand.z, yaw: ry + Math.PI });
  return {
    stand,
    yaw: ry + Math.PI,
    burn: (sec = 4) => {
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

/**
 * Ngày rằm / mùng một / lễ lớn: hai dây đèn lồng đỏ giăng dọc lối vào sân (1 InstancedMesh, phát sáng nhẹ).
 */
export function addFestiveLanterns(parent: THREE.Object3D, ctx: BuildCtx, z0: number, z1: number, height = 3.4): void {
  const { kit } = ctx;
  const n = Math.max(4, Math.floor(Math.abs(z1 - z0) / 1.6));
  const geo = kit.track(new THREE.SphereGeometry(0.22, 12, 8));
  geo.scale(1, 1.25, 1);
  const im = new THREE.InstancedMesh(geo, kit.std(0xd8261c, { emissive: 0xff3a1a, emissiveIntensity: 0.55, rough: 0.6 }), n * 2);
  const m = new THREE.Matrix4();
  let i = 0;
  for (const sx of [-1, 1]) {
    for (let k = 0; k < n; k++) {
      const z = z0 + ((z1 - z0) * (k + 0.5)) / n;
      const sag = Math.sin(((k + 0.5) / n) * Math.PI) * 0.35; // dây võng ở giữa
      m.makeTranslation(sx * 2.4, height - sag, z);
      im.setMatrixAt(i++, m);
    }
    // dây
    mesh(parent, cyl(0.012, 0.012, Math.abs(z1 - z0), 4), kit.std(0x3a2a1a), sx * 2.4, height + 0.25, (z0 + z1) / 2, { rx: Math.PI / 2, shadow: false });
  }
  im.userData.dynamic = true;
  im.computeBoundingSphere();
  parent.add(im);
}
