import * as THREE from 'three';
import { addHipRoof, addSpire } from './roofs';
import { addGuanyin } from './statue';
import { box, cyl, group, mesh, sph, tube, type BuildCtx } from './ctx';
import {
  addBell, addChedi, addLotusPond, addPagodaTower, addPrayerFlags, addPrayerWheels, addRedLantern,
  addStoneLantern, addStupa, plantTrees, scatterRocks, type Bell, type TreeSpot,
} from './props';
import type { HallInfo } from './halls';

interface Rect { x0: number; x1: number; z0: number; z1: number }
const inside = (r: Rect, x: number, z: number, pad = 0) => x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad;

export interface GardenInfo {
  gateZ: number;
  groundR: number;
  bell?: Bell;
  courtMidZ: number;
  courtW: number;
}

// ───────────────────────── Cổng ─────────────────────────

function gate(parent: THREE.Object3D, ctx: BuildCtx, z: number): void {
  const { kit, style } = ctx;
  const P = style.palette;
  const low = ctx.lod === 'low';
  const g = group(parent, 0, 0, z);
  const pillar = kit.std(style.gate === 'zen' ? P.column : P.wall, { map: low ? undefined : 'plaster' });
  const gold = kit.gold(P.gold, 0.35);
  const R = style.roof;
  switch (style.gate) {
    case 'tamquan': {
      // Tam quan: 3 lối, lối giữa cao, mái cong riêng
      const spans: [number, number, number][] = style.size === 1 ? [[0, 3.2, 4.6]] : [[0, 3.6, 5.2], [-4.2, 2.4, 3.8], [4.2, 2.4, 3.8]];
      for (const [cx, w, h] of spans) {
        for (const s of [-1, 1]) {
          mesh(g, box(0.75, h, 0.75), pillar, cx + s * (w / 2 + 0.375), h / 2, 0);
          if (!low) mesh(g, sph(0.28, 8, 6), gold, cx + s * (w / 2 + 0.375), h + 0.2, 0);
        }
        mesh(g, box(w + 1.5, 0.7, 0.9), pillar, cx, h - 0.35, 0);
        addHipRoof(g, ctx, {
          hw: w / 2 + 1.6, hd: 1.5, rise: R.rise * 0.55, upturn: R.upturn * 0.7, flare: R.flare * 0.6, concave: R.concave,
          y: h, ornament: cx === 0 ? 'dragons' : 'none', hornScale: 0.6,
        });
      }
      const ph = style.size === 1 ? 4.6 : 5.2;
      mesh(g, new THREE.PlaneGeometry(3.0, 0.6), kit.textPlaque(style.name.toUpperCase(), '#f4d27a', '#7a1414'), 0, ph - 0.35, 0.47, { shadow: false });
      mesh(g, new THREE.PlaneGeometry(3.0, 0.6), kit.textPlaque('NAM MÔ A DI ĐÀ PHẬT', '#f4d27a', '#7a1414'), 0, ph - 0.35, -0.47, { ry: Math.PI, shadow: false });
      if (!low && style.lanterns === 'red') for (const s of [-1, 1]) addRedLantern(g, ctx, s * 1.3, ph - 1.3, 0.9, 0.7);
      break;
    }
    case 'zen': {
      const h = 4.2;
      for (const s of [-1, 1]) {
        mesh(g, cyl(0.25, 0.28, h, 10), pillar, s * 2, h / 2, 0);
        mesh(g, cyl(0.38, 0.42, 0.3, 8), kit.std(P.stone), s * 2, 0.15, 0);
      }
      mesh(g, box(5.2, 0.4, 0.5), pillar, 0, h - 0.2, 0);
      addHipRoof(g, ctx, { hw: 3.6, hd: 1.6, rise: R.rise * 0.5, upturn: R.upturn * 0.6, flare: R.flare * 0.5, concave: R.concave, y: h, ornament: 'lotus', hornScale: 0.5 });
      mesh(g, new THREE.PlaneGeometry(2.8, 0.55), kit.textPlaque(style.name.toUpperCase(), '#f0d9a8', '#3b2716'), 0, h - 0.75, 0.3, { shadow: false });
      break;
    }
    case 'khmer': {
      const h = 5;
      for (const s of [-1, 1]) {
        mesh(g, box(0.9, h, 0.9), pillar, s * 2.4, h / 2, 0);
        mesh(g, box(1.1, 0.3, 1.1), gold, s * 2.4, h - 0.15, 0);
        addSpire(g, ctx, s * 2.4, h, 0, 0.5);
      }
      mesh(g, box(5.7, 1.2, 1.0), pillar, 0, h + 0.6, 0);
      mesh(g, box(5.8, 0.2, 1.1), gold, 0, h + 1.25, 0);
      addSpire(g, ctx, 0, h + 1.3, 0, 1.0);
      if (!low) {
        const arch = new THREE.CatmullRomCurve3([new THREE.Vector3(-1.95, h - 0.4, 0.5), new THREE.Vector3(-1, h + 0.2, 0.5), new THREE.Vector3(0, h + 0.4, 0.5), new THREE.Vector3(1, h + 0.2, 0.5), new THREE.Vector3(1.95, h - 0.4, 0.5)]);
        mesh(g, tube(arch, 0.12, 20, 6), gold);
      }
      mesh(g, new THREE.PlaneGeometry(3.4, 0.6), kit.textPlaque(style.name.toUpperCase(), '#7a1414', '#f2cf73'), 0, h + 0.6, 0.51, { shadow: false });
      break;
    }
    case 'tibetan': {
      const h = 4.5;
      const white = kit.std(0xf6f3ec, { rough: 0.7, map: low ? undefined : 'plaster' });
      for (const s of [-1, 1]) mesh(g, box(1.6, h, 2.2), white, s * 2.3, h / 2, 0);
      mesh(g, box(6.2, 1.2, 2.4), white, 0, h + 0.6, 0);
      mesh(g, box(6.3, 0.35, 2.5), kit.std(P.roofEdge), 0, h + 1.3, 0);
      addStupa(g, ctx, 0, 0, 0.32);
      g.children[g.children.length - 1].position.y = h + 1.45;
      break;
    }
  }
}

function bellTower(parent: THREE.Object3D, ctx: BuildCtx, x: number, z: number): Bell {
  const { kit, style } = ctx;
  const P = style.palette;
  const g = group(parent, x, 0, z);
  const h = 4.6;
  mesh(g, box(5, 0.6, 5), kit.std(P.stone, { map: 'stone' }), 0, 0.3, 0);
  const col = kit.std(P.column, { rough: 0.5 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(g, cyl(0.2, 0.22, h, 10), col, sx * 1.9, 0.6 + h / 2, sz * 1.9);
  const R = style.roof;
  addHipRoof(g, ctx, { hw: 3.3, hd: 3.3, rise: R.rise * 0.7, upturn: R.upturn * 0.8, flare: R.flare * 0.6, concave: R.concave, y: 0.6 + h, ornament: 'lotus', ridgeHalf: 0.25, hornScale: 0.7 });
  return addBell(g, ctx, 0, 0.6 + h - 3.2, 0, 1.0);
}

// ───────────────────────── Sân vườn ─────────────────────────

export function buildGarden(parent: THREE.Object3D, ctx: BuildCtx, hall: HallInfo, hallZ: number): GardenInfo {
  const { kit, style, rng } = ctx;
  const P = style.palette;
  const low = ctx.lod === 'low';
  const size = style.size;
  const court = 14 + size * 6;
  const gateZ = hall.front + court;
  const courtMidZ = (hall.front + gateZ) / 2;
  const courtW = Math.max(hall.width + 8, 22 + size * 6);
  const groundR = 70 + size * 22;
  const keep: Rect[] = [];

  // Nền đất + sân lát + lối đi
  mesh(parent, new THREE.CircleGeometry(groundR, low ? 32 : 64), kit.std(P.ground, { map: 'grass', repeat: groundR / 3, rough: 1 }), 0, 0, 0, { rx: -Math.PI / 2, shadow: false });
  const yard: Rect = { x0: -courtW / 2, x1: courtW / 2, z0: hallZ - hall.depth / 2 - 4, z1: gateZ + 2 };
  keep.push(yard);
  mesh(parent, box(courtW, 0.06, yard.z1 - yard.z0), kit.std(P.path, { map: 'stone', repeat: 12, rough: 0.95 }), 0, 0.03, (yard.z0 + yard.z1) / 2, { shadow: false });
  mesh(parent, box(3.2, 0.1, gateZ + 18 - hall.front), kit.std(P.stone, { map: 'stone', repeat: 8 }), 0, 0.05, (hall.front + gateZ + 18) / 2, { shadow: false });
  keep.push({ x0: -3, x1: 3, z0: gateZ, z1: gateZ + 22 });

  gate(parent, ctx, gateZ);

  // Đèn dọc lối đi
  const lamps = Math.floor(court / 5);
  for (let i = 0; i < lamps; i++) {
    const lz = hall.front + 3 + i * 5;
    for (const s of [-1, 1]) {
      if (style.lanterns === 'stone') addStoneLantern(parent, ctx, s * 2.6, lz, 0.9);
      else if (style.lanterns === 'red') {
        mesh(parent, cyl(0.06, 0.08, 3, 6), kit.std(P.column), s * 2.6, 1.5, lz);
        if (!low) addRedLantern(parent, ctx, s * 2.6, 3.1, lz, 0.6);
      }
    }
  }

  // Hồ sen + Quan Âm
  if (style.pond) {
    const rx = 4 + size * 1.5;
    const rz = 3 + size;
    const px = -(courtW / 2 - rx - 1.5);
    addLotusPond(parent, ctx, px, courtMidZ, rx, rz);
    if (style.extras.includes('guanyin')) {
      mesh(parent, cyl(1, 1.2, 0.8, 16), kit.std(P.stone, { map: 'stone' }), px, 0.4, courtMidZ);
      addGuanyin(parent, ctx, 3.4, px, 0.8, courtMidZ, Math.PI / 2);
    }
  }

  // Tháp
  const tx = courtW / 2 - 5;
  if (style.tower === 'pagoda') {
    addPagodaTower(parent, ctx, tx, courtMidZ, 3 + size * 2 - (size === 3 ? 2 : 0), style.key === 'truc-lam' ? 4 : 6, 0.9 + size * 0.1);
  } else if (style.tower === 'chedi') {
    addChedi(parent, ctx, tx, courtMidZ, 0.8 + size * 0.15);
    if (size >= 2) addChedi(parent, ctx, -tx, courtMidZ, 0.8 + size * 0.15);
  } else if (style.tower === 'stupa') {
    addStupa(parent, ctx, tx, courtMidZ, 1.2 + size * 0.3);
  }

  let bell: Bell | undefined;
  if (style.bellTower && !low) bell = bellTower(parent, ctx, -(courtW / 2 - 4), gateZ - 5);

  // Phụ kiện riêng của tông
  if (style.extras.includes('stupas')) {
    const n = 3 + size * 2;
    for (let i = 0; i < n; i++) {
      const sz = hall.front + 3 + (i / Math.max(1, n - 1)) * (court - 6);
      addStupa(parent, ctx, -(courtW / 2 - 2), sz, 0.45);
    }
  }
  if (style.extras.includes('flags')) addPrayerFlags(parent, ctx, new THREE.Vector3(courtW / 2 - 4, 0, gateZ - 4), 9, 9, low ? 4 : 7);
  if (style.extras.includes('wheels')) addPrayerWheels(parent, ctx, 0, hall.front + court * 0.35, 6 + size * 2, 0);
  if (style.extras.includes('bodhi')) {
    const bx = style.pond ? courtW / 2 - 6 : -(courtW / 2 - 6);
    const bz = style.tower === 'none' ? courtMidZ : gateZ - 5;
    mesh(parent, cyl(3.2, 3.4, 0.6, 20), kit.std(P.stone, { map: 'stone' }), bx, 0.3, bz);
    plantTrees(parent, ctx, [{ kind: 'bodhi', x: bx, z: bz, y: 0.6, s: 1.25, ry: rng() * 6 }]);
  }
  if (style.extras.includes('naga') && !low) {
    for (const s of [-1, 1]) {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 16; k++) {
        const t = k / 16;
        pts.push(new THREE.Vector3(s * 2.1, 0.45 + Math.sin(t * Math.PI * 6) * 0.08, hall.front + 1 + t * (court - 2)));
      }
      mesh(parent, tube(new THREE.CatmullRomCurve3(pts), 0.18, 64, 8), kit.gold(P.gold, 0.35));
      for (let k = -2; k <= 2; k++) mesh(parent, sph(0.22, 8, 6), kit.gold(P.gold, 0.35), s * 2.1 + k * 0.2, 0.9 + (2 - Math.abs(k)) * 0.14, gateZ - 1, { s: [0.8, 1.3, 1] });
    }
  }
  if (style.extras.includes('rocks')) {
    const rs: { x: number; z: number; s: number }[] = [];
    const cx = courtW / 2 + 8;
    for (let i = 0; i < (low ? 6 : 18); i++) rs.push({ x: cx + rng.range(-7, 7), z: courtMidZ + rng.range(-8, 8), s: rng.range(0.4, 1.6) });
    scatterRocks(parent, ctx, rs);
  }

  // Cây: rải ngoài sân, tránh công trình
  const spots: TreeSpot[] = [];
  const target = Math.floor((low ? 18 : 42) * size * style.treeDensity);
  for (let tries = 0; spots.length < target && tries < target * 30; tries++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * (groundR - 6);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (keep.some((k) => inside(k, x, z, 3))) continue;
    if (spots.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < 9)) continue;
    spots.push({ kind: rng.pick(style.trees), x, z, s: rng.range(0.8, 1.3), ry: rng() * Math.PI * 2 });
  }
  // Hàng cây hai bên sân (cân đối)
  const rowKind = style.trees[0] === 'bamboo' ? 'bamboo' : style.trees[0] === 'palm' ? 'palm' : 'cypress';
  for (let i = 0; i < Math.floor(court / 6); i++) {
    for (const s of [-1, 1]) spots.push({ kind: rowKind, x: s * (courtW / 2 + 2), z: hall.front + 3 + i * 6, s: 1, ry: i });
  }
  plantTrees(parent, ctx, spots);

  // Núi xa (cảm giác không gian, rất rẻ: 1 draw call)
  const hills = new THREE.InstancedMesh(kit.track(new THREE.ConeGeometry(1, 1, 7)), kit.std(P.foliage, { flat: true, rough: 1 }), low ? 18 : 36);
  const m = new THREE.Matrix4();
  for (let i = 0; i < hills.count; i++) {
    const a = (i / hills.count) * Math.PI * 2 + rng() * 0.2;
    const r = groundR + 30 + rng() * 60;
    const h = 20 + rng() * 45;
    const w = 25 + rng() * 30;
    m.compose(new THREE.Vector3(Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r), new THREE.Quaternion(), new THREE.Vector3(w, h, w));
    hills.setMatrixAt(i, m);
  }
  hills.userData.dynamic = true;
  parent.add(hills);
  mesh(parent, new THREE.CircleGeometry(groundR + 120, 24), kit.std(P.ground, { rough: 1 }), 0, -0.05, 0, { rx: -Math.PI / 2, shadow: false });

  return { gateZ, groundR, bell, courtMidZ, courtW };
}

