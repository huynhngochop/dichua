import * as THREE from 'three';
import { lathe } from './geo';
import { box, cone, cyl, mesh, sph, tube, type BuildCtx } from './ctx';
import { addSculptedHead } from './face';
import type { StatueKind } from './styles';

/**
 * Tượng Phật ngồi kiết già trên tòa sen, dựng từ khối lathe/ellipsoid.
 * Đơn vị gốc ~3 cao; `height` là chiều cao thực mong muốn.
 */
export function addBuddha(parent: THREE.Object3D, ctx: BuildCtx, kind: StatueKind, height: number, x = 0, y = 0, z = 0): THREE.Group {
  const { kit } = ctx;
  const low = ctx.lod === 'low';
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(height / 3.1);
  parent.add(g);

  const body =
    kind === 'zen' ? kit.std(0x6b4a2a, { metal: 0.9, rough: 0.38 })
    : kind === 'vajra' ? kit.gold(0xe2b247, 0.25)
    : kit.gold(ctx.style.palette.gold, 0.27);
  const petal = kit.std(kind === 'zen' ? 0x8a6a42 : 0xe7a3a8, { rough: 0.5, metal: kind === 'zen' ? 0.6 : 0.1 });
  const seg = low ? 10 : 28;

  // Tòa sen
  mesh(g, cyl(1.05, 1.15, 0.28, seg), kit.gold(ctx.style.palette.gold, 0.4), 0, 0.14, 0);
  if (!low) {
    for (const [n, R, yy, sc] of [[16, 0.98, 0.42, 1], [12, 0.78, 0.6, 0.85]] as const) {
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + (R < 0.9 ? 0.2 : 0);
        mesh(g, sph(0.3, 10, 8), petal, Math.cos(a) * R, yy, Math.sin(a) * R, {
          s: [0.85 * sc, 1.25 * sc, 0.4 * sc],
          ry: Math.PI / 2 - a,
        });
      }
    }
  }
  mesh(g, cyl(0.85, 0.9, 0.18, seg), petal, 0, 0.62, 0);

  // Chân kiết già
  mesh(g, sph(1, seg, 12), body, 0, 0.88, 0.05, { s: [1.0, 0.32, 0.74] });
  // Thân
  mesh(g, lathe([[0, 0], [0.62, 0], [0.66, 0.3], [0.58, 0.72], [0.62, 1.05], [0.5, 1.26], [0.22, 1.36], [0.16, 1.48], [0, 1.48]], seg), body, 0, 0.86, 0, { s: [1, 1, 0.72] });
  // Đầu có khuôn mặt (mắt khép, mũi, môi, cằm), tai dài, tóc xoắn ốc, nhục kế, bạch hào
  addSculptedHead(g, ctx, body, 0, 2.6, 0.04, 0.74, { curls: true, ushnisha: kind === 'theravada' ? 'flame' : 'round', urna: kind !== 'theravada' });
  // Cổ có ba ngấn (tam đạo)
  mesh(g, cyl(0.15, 0.19, 0.24, seg), body, 0, 2.2, 0.02);
  if (kind === 'vajra') {
    // Mũ ngũ Phật
    for (let k = 0; k < 5; k++) {
      const a = Math.PI / 2 + (k - 2) * 0.45;
      mesh(g, cone(0.09, 0.3, 6), body, Math.cos(a) * 0.3, 2.86, Math.sin(a) * 0.3);
    }
  }
  for (const sx of [-1, 1]) {
    // Tay: từ vai xuống đặt trong lòng (ấn thiền định)
    const arm = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.52, 2.02, 0),
      new THREE.Vector3(sx * 0.7, 1.55, 0.05),
      new THREE.Vector3(sx * 0.55, 1.15, 0.35),
      new THREE.Vector3(sx * 0.18, 1.06, 0.48),
    ]);
    mesh(g, tube(arm, 0.14, low ? 6 : 16, low ? 5 : 8), body);
  }
  mesh(g, sph(0.22, 10, 8), body, 0, 1.06, 0.5, { s: [1.3, 0.5, 0.8] });

  // Hào quang
  const halo = kit.glow(0xffd77a, 0.9);
  mesh(g, new THREE.TorusGeometry(0.56, 0.035, 6, low ? 16 : 40), halo, 0, 2.6, -0.38, { shadow: false });
  if (!low) {
    const disc = kit.std(0xffe2a0, { emissive: 0xffc860, emissiveIntensity: 0.6, transparent: true, opacity: 0.35, side: THREE.DoubleSide });
    const d = mesh(g, new THREE.CircleGeometry(0.54, 32), disc, 0, 2.6, -0.4, { shadow: false });
    d.userData.dynamic = true; // trong suốt: không gộp
    // Vầng hào quang lớn sau thân (mandorla) có lửa
    mesh(g, new THREE.TorusGeometry(1.35, 0.05, 6, 48), halo, 0, 1.75, -0.6, { shadow: false, s: [1, 1.25, 1] });
    for (let k = 0; k < 15; k++) {
      const a = Math.PI * 0.05 + (k / 14) * Math.PI * 0.9;
      const px = Math.cos(a) * 1.35;
      const py = 1.75 + Math.sin(a) * 1.69;
      mesh(g, cone(0.09, 0.32, 6), halo, px, py, -0.6, { rz: a - Math.PI / 2, shadow: false });
    }
  }
  return g;
}

/** Quan Thế Âm Bồ Tát đứng trên tòa sen (sân chùa Bắc tông). */
export function addGuanyin(parent: THREE.Object3D, ctx: BuildCtx, height: number, x = 0, y = 0, z = 0, ry = 0): THREE.Group {
  const { kit } = ctx;
  const low = ctx.lod === 'low';
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  g.scale.setScalar(height / 3.4);
  parent.add(g);
  const white = kit.std(0xf3f0ea, { rough: 0.45 });
  const seg = low ? 10 : 24;
  mesh(g, cyl(0.7, 0.8, 0.3, seg), kit.std(0xe8b6b9, { rough: 0.6 }), 0, 0.15, 0);
  mesh(g, lathe([[0, 0], [0.55, 0], [0.48, 0.3], [0.4, 1.4], [0.44, 2.15], [0.36, 2.55], [0.17, 2.7], [0, 2.7]], seg), white, 0, 0.3, 0, { s: [1, 1, 0.8] });
  addSculptedHead(g, ctx, white, 0, 3.15, 0.02, 0.5, { curls: false, ushnisha: 'none', bun: true, urna: true });
  // Khăn choàng trùm đầu, chừa mặt
  const veil = [[0.27, 0], [0.29, 0.12], [0.24, 0.3], [0.12, 0.42], [0, 0.45]].map(([r, h]) => new THREE.Vector2(r, h));
  mesh(g, kit.track(new THREE.LatheGeometry(veil, seg, Math.PI / 3, (Math.PI * 4) / 3)), kit.std(0xf3f0ea, { rough: 0.5, side: THREE.DoubleSide }), 0, 3.12, -0.02);
  // Bình cam lồ
  mesh(g, lathe([[0, 0], [0.08, 0], [0.12, 0.12], [0.05, 0.28], [0.07, 0.36], [0, 0.36]], 12), white, 0.32, 1.9, 0.3);
  mesh(g, new THREE.TorusGeometry(0.62, 0.03, 6, 32), kit.glow(0xffe7a6, 0.7), 0, 3.15, -0.3, { shadow: false });
  return g;
}

/** Địa Tạng Vương Bồ Tát đứng trên tòa sen: đầu tròn (tướng tỳ kheo), tay trái nâng ngọc minh châu, tay phải cầm tích trượng. */
export function addKsitigarbha(parent: THREE.Object3D, ctx: BuildCtx, height: number, x = 0, y = 0, z = 0, ry = 0): THREE.Group {
  const { kit } = ctx;
  const low = ctx.lod === 'low';
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  g.scale.setScalar(height / 3.4);
  parent.add(g);
  const gold = kit.gold(ctx.style.palette.gold, 0.3);
  const robe = kit.std(0x9a3b1c, { rough: 0.55, metal: 0.2 });
  const seg = low ? 10 : 24;
  mesh(g, cyl(0.7, 0.8, 0.3, seg), kit.std(0xe8b6b9, { rough: 0.6 }), 0, 0.15, 0);
  // Áo cà sa phủ thân + vạt chéo vai
  mesh(g, lathe([[0, 0], [0.55, 0], [0.5, 0.3], [0.42, 1.4], [0.46, 2.15], [0.36, 2.55], [0.17, 2.7], [0, 2.7]], seg), robe, 0, 0.3, 0, { s: [1, 1, 0.8] });
  mesh(g, box(0.18, 1.7, 0.05), gold, 0.05, 2.0, 0.34, { rz: 0.45 });
  // Đầu tròn (tướng tỳ kheo) có khuôn mặt, tai dài
  addSculptedHead(g, ctx, gold, 0, 3.13, 0.02, 0.52, { curls: false, ushnisha: 'none', urna: true });
  // Ngọc minh châu (tay trái, trước ngực)
  mesh(g, sph(0.09, 10, 8), gold, -0.2, 1.95, 0.42, { s: [1.3, 0.5, 1] });
  mesh(g, sph(0.08, 12, 10), kit.glow(0xfff1c2, 1.6), -0.2, 2.05, 0.42, { shadow: false });
  // Tích trượng (tay phải) với khoen trên đỉnh
  mesh(g, cyl(0.03, 0.03, 3.4, 6), gold, 0.62, 1.95, 0.25);
  mesh(g, sph(0.08, 8, 6), gold, 0.48, 2.1, 0.3, { s: [1, 1.4, 1] });
  mesh(g, new THREE.TorusGeometry(0.17, 0.02, 6, low ? 12 : 24), gold, 0.62, 3.72, 0.25, { shadow: false });
  mesh(g, new THREE.TorusGeometry(0.62, 0.03, 6, 32), kit.glow(0xffe7a6, 0.7), 0, 3.15, -0.3, { shadow: false });
  return g;
}
