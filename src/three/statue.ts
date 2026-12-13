import * as THREE from 'three';
import { lathe } from './geo';
import { cone, cyl, mesh, sph, type BuildCtx } from './ctx';
import { petalGeometry } from './offerings';
import { addSculptedHead } from './face';
import { buddhaBody, sculptRes, standingBody, type Sculpted } from './sculpt';
import type { StatueKind } from './styles';

function sculptMesh(s: Sculpted): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(s.pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(s.nor, 3));
  if (s.col) geo.setAttribute('color', new THREE.BufferAttribute(s.col, 3));
  geo.setIndex(new THREE.BufferAttribute(s.idx, 1));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Tượng Phật ngồi kiết già trên tòa sen: thân điêu khắc liền khối (sculpt.ts), đầu có khuôn mặt (face.ts).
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
    kind === 'zen' ? kit.bronze()
    : kind === 'vajra' ? kit.gold(0xe2b247, 0.25)
    : kit.gold(ctx.style.palette.gold, 0.27);
  // thân điêu khắc dùng biến thể có bóng khuất nướng sẵn (vertex color)
  const bodyAO =
    kind === 'zen' ? kit.bronze(true)
    : kind === 'vajra' ? kit.gold(0xe2b247, 0.25, true)
    : kit.gold(ctx.style.palette.gold, 0.27, true);
  const seg = low ? 10 : 28;

  // Tòa sen: đế tròn + 3 vòng cánh sen thật (cánh cong lòng chảo, chóp uốn ra), vòng dưới úp xuống
  mesh(g, cyl(1.0, 1.1, 0.2, seg), kit.gold(ctx.style.palette.gold, 0.4), 0, 0.1, 0);
  const petalGeo = kit.track(petalGeometry(0.5, 0.2, 0.55, low ? 4 : 8, low ? 3 : 6));
  const petalMat = kit.std(kind === 'zen' ? 0x8a6a42 : 0xe7a3a8, { rough: 0.5, metal: kind === 'zen' ? 0.6 : 0.1, side: THREE.DoubleSide });
  const rings: [n: number, R: number, y: number, tilt: number, sc: number][] = [
    [18, 1.02, 0.28, Math.PI - 0.75, 0.75], // úp xuống
    [16, 0.92, 0.3, 0.62, 1], // ngửa ngoài
    [12, 0.7, 0.42, 0.3, 0.85], // ngửa trong
  ];
  if (low) rings.splice(0, 1);
  rings.forEach(([n, R, yy, tilt, sc], k) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + k * 0.17;
      const m = mesh(g, petalGeo, petalMat, Math.sin(a) * R, yy, Math.cos(a) * R, { s: sc, shadow: false });
      m.rotation.set(-tilt, a + Math.PI, 0, 'YXZ');
    }
  });
  mesh(g, cyl(0.86, 0.9, 0.16, seg), petalMat, 0, 0.6, 0);

  // Thân điêu khắc liền khối (SDF → Surface Nets): kiết già, ấn thiền định / xúc địa, y cà sa có nếp
  const mudra = kind === 'theravada' ? 'earth' : 'dhyana';
  mesh(g, kit.track(sculptMesh(buddhaBody(mudra, kind === 'theravada', sculptRes(ctx)))), bodyAO);
  // Đầu có khuôn mặt (mắt khép, mũi, môi, cằm), tai dài, tóc xoắn ốc, nhục kế, bạch hào
  addSculptedHead(g, ctx, body, 0, 2.62, 0.05, 0.74, { curls: true, ushnisha: kind === 'theravada' ? 'flame' : 'round', urna: kind !== 'theravada', aoMat: bodyAO });
  // Ba ngấn cổ (tam đạo)
  for (const [yy, r] of [[2.18, 0.158], [2.25, 0.152]] as const) mesh(g, new THREE.TorusGeometry(r, 0.008, 6, low ? 12 : 28), body, 0, yy, 0.025, { rx: Math.PI / 2, shadow: false });
  if (kind === 'vajra') {
    // Mũ ngũ Phật
    for (let k = 0; k < 5; k++) {
      const a = Math.PI / 2 + (k - 2) * 0.45;
      mesh(g, cone(0.09, 0.3, 6), body, Math.cos(a) * 0.3, 2.88, Math.sin(a) * 0.3);
    }
  }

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
  mesh(g, kit.track(sculptMesh(standingBody('guanyin', sculptRes(ctx)))), kit.std(0xf3f0ea, { rough: 0.45, vcolor: true }));
  addSculptedHead(g, ctx, white, 0, 3.15, 0.02, 0.5, { curls: false, ushnisha: 'none', bun: true, urna: true, aoMat: kit.std(0xf3f0ea, { rough: 0.45, vcolor: true }) });
  // Khăn choàng trùm đầu, chừa mặt
  const veil = [[0.27, 0], [0.29, 0.12], [0.24, 0.3], [0.12, 0.42], [0, 0.45]].map(([r, h]) => new THREE.Vector2(r, h));
  mesh(g, kit.track(new THREE.LatheGeometry(veil, seg, Math.PI / 3, (Math.PI * 4) / 3)), kit.std(0xf3f0ea, { rough: 0.5, side: THREE.DoubleSide }), 0, 3.12, -0.02);
  // Bình cam lồ
  mesh(g, lathe([[0, 0], [0.07, 0], [0.1, 0.1], [0.04, 0.24], [0.06, 0.31], [0, 0.31]], 12), white, -0.14, 2.23, 0.36);
  // cành dương liễu cắm trong bình
  mesh(g, cyl(0.006, 0.008, 0.36, 4), kit.std(0x4f7a3a, { rough: 0.7 }), -0.12, 2.68, 0.36, { rz: -0.2, shadow: false });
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
  const seg = low ? 10 : 24;
  mesh(g, cyl(0.7, 0.8, 0.3, seg), kit.std(0xe8b6b9, { rough: 0.6 }), 0, 0.15, 0);
  // Áo cà sa phủ thân + vạt chéo vai
  mesh(g, kit.track(sculptMesh(standingBody('ksitigarbha', sculptRes(ctx)))), kit.gold(ctx.style.palette.gold, 0.32, true)); // tượng thếp vàng toàn thân
  // Đầu tròn (tướng tỳ kheo) có khuôn mặt, tai dài
  addSculptedHead(g, ctx, gold, 0, 3.13, 0.02, 0.52, { curls: false, ushnisha: 'none', urna: true, aoMat: kit.gold(ctx.style.palette.gold, 0.32, true) });
  // Ngọc minh châu (tay trái, trước ngực)
  mesh(g, sph(0.075, 12, 10), kit.glow(0xfff1c2, 1.6), -0.2, 2.0, 0.42, { shadow: false });
  // Tích trượng (tay phải) với khoen trên đỉnh
  mesh(g, cyl(0.025, 0.025, 3.4, 6), gold, 0.62, 1.95, 0.25);
  mesh(g, new THREE.TorusGeometry(0.17, 0.02, 6, low ? 12 : 24), gold, 0.62, 3.72, 0.25, { shadow: false });
  mesh(g, new THREE.TorusGeometry(0.62, 0.03, 6, 32), kit.glow(0xffe7a6, 0.7), 0, 3.15, -0.3, { shadow: false });
  return g;
}
