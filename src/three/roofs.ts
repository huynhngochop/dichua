import * as THREE from 'three';
import { curvedHipRoof, curvedPolyRoof, eaveHornCurve, lathe, taperTube, type RoofSurface } from './geo';
import { box, cone, cyl, mesh, sph, tube, type BuildCtx } from './ctx';

export type Ornament = 'dragons' | 'naga' | 'bowl' | 'spire' | 'lotus' | 'none';

interface RoofCommon {
  y: number;
  rise: number;
  upturn: number;
  flare: number;
  concave: number;
  ornament?: Ornament;
  hornScale?: number;
  hornVertical?: number;
  color?: number;
  edgeColor?: number;
  metal?: boolean;
}

/** Mái 4 mái chữ nhật có viền, sống mái, đầu đao và trang trí nóc. */
export function addHipRoof(parent: THREE.Object3D, ctx: BuildCtx, o: RoofCommon & { hw: number; hd: number; ridgeHalf?: number }): RoofSurface {
  const low = ctx.lod === 'low';
  const s = curvedHipRoof({
    hw: o.hw, hd: o.hd, rise: o.rise, upturn: o.upturn, flare: o.flare, concave: o.concave,
    ridgeHalf: o.ridgeHalf, seg: low ? 6 : 14, segV: low ? 4 : 10,
  });
  finishRoof(parent, ctx, s, o, 'hip');
  return s;
}

/** Mái đa giác chụm đỉnh. */
export function addPolyRoof(parent: THREE.Object3D, ctx: BuildCtx, o: RoofCommon & { sides: number; radius: number }): RoofSurface {
  const low = ctx.lod === 'low';
  const s = curvedPolyRoof({
    sides: o.sides, radius: o.radius, rise: o.rise, upturn: o.upturn, flare: o.flare, concave: o.concave,
    seg: low ? 3 : 8, segV: low ? 4 : 8,
  });
  finishRoof(parent, ctx, s, o, 'poly');
  return s;
}

function finishRoof(parent: THREE.Object3D, ctx: BuildCtx, s: RoofSurface, o: RoofCommon, kind: 'hip' | 'poly'): void {
  const { kit, style } = ctx;
  const P = style.palette;
  const low = ctx.lod === 'low';
  const roofMat = o.metal
    ? kit.gold(o.color ?? P.roof, 0.35)
    : kit.std(o.color ?? P.roof, { map: low ? undefined : 'tile', rough: 0.75, side: THREE.DoubleSide });
  const edgeMat = kit.std(o.edgeColor ?? P.roofEdge, { rough: 0.7 });
  const goldMat = kit.gold(P.gold);

  const g = new THREE.Group();
  g.position.y = o.y;
  parent.add(g);
  mesh(g, s.geometry, roofMat);

  // viền mép mái (cho mái có độ dày)
  if (!low) {
    const eaveCurve = new THREE.CatmullRomCurve3(s.eave.slice(0, -1), true); // bỏ điểm trùng cuối vòng
    mesh(g, new THREE.TubeGeometry(eaveCurve, s.eave.length * 2, 0.09, 5, true), edgeMat);
  }

  // sống mái (hip) + đầu đao
  const hs = o.hornScale ?? 1;
  s.hips.forEach((pts, i) => {
    if (!low) mesh(g, tube(new THREE.CatmullRomCurve3(pts), 0.1, 16, 5), edgeMat);
    const corner = s.eave[s.cornerIdx[i]];
    if (hs > 0) {
      const horn = eaveHornCurve(corner, hs, o.hornVertical ?? 1);
      mesh(g, taperTube(horn, (low ? 0.12 : 0.11) * Math.max(0.8, hs), 0.025, low ? 6 : 16, low ? 4 : 6), o.ornament === 'naga' ? goldMat : edgeMat);
      if (!low && o.ornament === 'naga') {
        const tip = horn.getPoint(1);
        mesh(g, sph(0.13, 8, 6), goldMat, tip.x, tip.y, tip.z);
      }
    }
  });

  // sống nóc
  if (kind === 'hip' && s.ridgeHalf > 0.05) {
    mesh(g, box(s.ridgeHalf * 2 + 0.3, 0.28, 0.34), edgeMat, 0, s.rise + 0.08, 0, { shadow: !low });
  }

  const top = s.rise + 0.2;
  switch (o.ornament) {
    case 'dragons': {
      // Lưỡng long chầu nguyệt: mặt trăng giữa nóc, 2 rồng uốn lượn chầu vào
      mesh(g, sph(0.32, 14, 10), goldMat, 0, top + 0.35, 0, { s: [1, 1, 0.35] });
      if (!low) {
        mesh(g, new THREE.TorusGeometry(0.42, 0.05, 6, 20), goldMat, 0, top + 0.35, 0);
        for (const sgn of [-1, 1]) {
          const L = Math.max(0.6, s.ridgeHalf * 0.85);
          const pts: THREE.Vector3[] = [];
          for (let k = 0; k <= 8; k++) {
            const t = k / 8;
            pts.push(new THREE.Vector3(sgn * (L - t * (L - 0.55)), top + 0.12 + Math.sin(t * Math.PI * 2.5) * 0.16 + t * 0.2, 0));
          }
          mesh(g, tube(new THREE.CatmullRomCurve3(pts), 0.09, 20, 6), goldMat);
          mesh(g, sph(0.16, 8, 6), goldMat, sgn * 0.55, top + 0.42, 0);
        }
      }
      // đuôi nóc cong ở 2 đầu
      if (s.ridgeHalf > 0.05) {
        for (const sgn of [-1, 1]) {
          const base = new THREE.Vector3(sgn * (s.ridgeHalf + 0.1), s.rise + 0.15, 0);
          const c = new THREE.CatmullRomCurve3([
            base,
            base.clone().add(new THREE.Vector3(sgn * 0.25, 0.35, 0)),
            base.clone().add(new THREE.Vector3(sgn * 0.1, 0.75, 0)),
            base.clone().add(new THREE.Vector3(-sgn * 0.12, 0.8, 0)),
          ]);
          mesh(g, tube(c, 0.11, low ? 6 : 14, 5), edgeMat);
        }
      }
      break;
    }
    case 'naga': {
      // Chovea: sừng vàng vút cao ở 2 đầu nóc mái Khmer
      if (s.ridgeHalf > 0.05) {
        for (const sgn of [-1, 1]) {
          const base = new THREE.Vector3(sgn * (s.ridgeHalf + 0.1), s.rise, 0);
          const c = new THREE.CatmullRomCurve3([
            base,
            base.clone().add(new THREE.Vector3(sgn * 0.15, 0.7, 0)),
            base.clone().add(new THREE.Vector3(sgn * 0.45, 1.3, 0)),
            base.clone().add(new THREE.Vector3(sgn * 0.3, 1.6, 0)),
          ]);
          mesh(g, tube(c, 0.09, low ? 6 : 14, 5), goldMat);
        }
      }
      break;
    }
    case 'spire': {
      addSpire(g, ctx, 0, s.rise, 0, 1);
      break;
    }
    case 'bowl': {
      // Bình bát trên tòa sen — biểu tượng hệ phái Khất sĩ
      mesh(g, cyl(0.35, 0.5, 0.25, 16), goldMat, 0, top, 0);
      for (let k = 0; k < (low ? 0 : 10); k++) {
        const a = (k / 10) * Math.PI * 2;
        mesh(g, sph(0.22, 8, 6), goldMat, Math.cos(a) * 0.48, top + 0.2, Math.sin(a) * 0.48, { s: [0.6, 0.9, 0.4], ry: -a });
      }
      mesh(g, lathe([[0, 0], [0.42, 0.05], [0.62, 0.35], [0.6, 0.6], [0.3, 0.72], [0, 0.72]], low ? 10 : 24), kit.std(0x4a3426, { rough: 0.4, metal: 0.3 }), 0, top + 0.18, 0);
      mesh(g, cone(0.08, 0.7, 8), goldMat, 0, top + 1.2, 0);
      break;
    }
    case 'lotus': {
      mesh(g, sph(0.3, 12, 8), goldMat, 0, top, 0, { s: [1, 0.8, 1] });
      mesh(g, cone(0.1, 1.1, 8), goldMat, 0, top + 0.7, 0);
      break;
    }
    default:
      break;
  }
}

/** Chóp vàng nhiều tầng (Khmer / tháp). */
export function addSpire(parent: THREE.Object3D, ctx: BuildCtx, x: number, y: number, z: number, scale: number): void {
  const gold = ctx.kit.gold(ctx.style.palette.gold);
  const seg = ctx.lod === 'low' ? 8 : 16;
  const prof: [number, number][] = [
    [0.0, 0], [0.55, 0], [0.55, 0.25], [0.42, 0.3], [0.48, 0.55], [0.3, 0.65], [0.36, 0.9],
    [0.2, 1.0], [0.25, 1.25], [0.12, 1.4], [0.15, 1.6], [0.06, 1.9], [0.02, 2.6], [0, 2.7],
  ];
  mesh(parent, lathe(prof.map(([r, h]) => [r * scale, h * scale]), seg), gold, x, y, z);
}
