import * as THREE from 'three';
import { addHipRoof, addSpire } from './roofs';
import { addGuanyin } from './statue';
import { box, cone, cyl, group, mesh, sph, tube, type BuildCtx } from './ctx';
import {
  addBell, addChedi, addKoiPond, addPagodaTower, addPrayerFlags, addPrayerWheels, addRedLantern,
  addStoneLantern, addStupa, plantTrees, scatterRocks, type Bell, type TreeSpot,
} from './props';
import type { HallInfo } from './halls';
import { addBonsai, addFlowerBeds, addRockery, type Bed } from './landscape';
import { addOutdoorBuddha, addPetitionAltar, type PetitionAltar } from './yardFeatures';

export interface Rect { x0: number; x1: number; z0: number; z1: number }
const inside = (r: Rect, x: number, z: number, pad = 0) => x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad;

export interface GardenInfo {
  /** Khung lưới đi lại (world): x0, z0, x1, z1. */
  navBounds: [number, number, number, number];
  gateZ: number;
  groundR: number;
  bell?: Bell;
  courtMidZ: number;
  /** Án dâng sớ (null nếu sân không còn chỗ). */
  petition: PetitionAltar | null;
  courtW: number;
  /** Sân lát (world) — nơi lá rụng và làm công quả quét sân. */
  yard: Rect;
  /** Thùng rác + giá chổi công quả (world): chỗ đứng nhận/trả chổi và đổ lá. */
  bin: { x: number; z: number };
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
          ctx.nav?.rect(cx + s * (w / 2 + 0.375), z, 0.38, 0.38);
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
        ctx.nav?.circle(s * 2, z, 0.42);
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
        ctx.nav?.rect(s * 2.4, z, 0.45, 0.45);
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
      for (const s of [-1, 1]) {
        mesh(g, box(1.6, h, 2.2), white, s * 2.3, h / 2, 0);
        ctx.nav?.rect(s * 2.3, z, 0.8, 1.1);
      }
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
  ctx.nav?.rect(x, z, 2.5, 2.5);
  ctx.nav?.spot({ kind: 'view', x, z: z + 3.3, yaw: Math.PI });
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
  let pondRect: Rect | null = null;
  // chỗ đã có công trình trong sân (để đặt bồn hoa / tiểu cảnh không đè lên)
  const occ: { x: number; z: number; r: number }[] = [];
  const free = (x: number, z: number, r: number) => occ.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + r);

  // Nền đất + sân lát + lối đi
  mesh(parent, new THREE.CircleGeometry(groundR, low ? 32 : 64), kit.std(P.ground, { map: 'grass', repeat: groundR / 3, rough: 1 }), 0, 0, 0, { rx: -Math.PI / 2, shadow: false });
  const yard: Rect = { x0: -courtW / 2, x1: courtW / 2, z0: hallZ - hall.depth / 2 - 4, z1: gateZ + 2 };
  keep.push(yard);
  mesh(parent, box(courtW, 0.06, yard.z1 - yard.z0), kit.std(P.path, { map: 'stone', repeat: 12, rough: 0.95 }), 0, 0.03, (yard.z0 + yard.z1) / 2, { shadow: false });
  mesh(parent, box(3.2, 0.1, gateZ + 18 - hall.front), kit.std(P.stone, { map: 'stone', repeat: 8 }), 0, 0.05, (hall.front + gateZ + 18) / 2, { shadow: false });
  keep.push({ x0: -3, x1: 3, z0: gateZ, z1: gateZ + 22 });

  gate(parent, ctx, gateZ);
  const nav = ctx.nav;
  nav?.spot({ kind: 'gate', x: 0, z: gateZ + 7, yaw: Math.PI });
  nav?.spot({ kind: 'view', x: 0, z: hall.front + 1.6, yaw: Math.PI });

  // Tượng Phật lộ thiên giữa sân (lối đi vòng quanh bệ)
  const plazaR = addOutdoorBuddha(parent, ctx, 0, courtMidZ, 2.8 + size * 0.8);
  occ.push({ x: 0, z: courtMidZ, r: plazaR + 0.4 });

  // Đèn dọc lối đi (chừa quảng trường tượng)
  const lamps = Math.floor(court / 5);
  for (let i = 0; i < lamps; i++) {
    const lz = hall.front + 3 + i * 5;
    if (Math.abs(lz - courtMidZ) < plazaR + 1) continue;
    for (const s of [-1, 1]) {
      occ.push({ x: s * 2.6, z: lz, r: 0.5 });
      if (style.lanterns === 'stone') {
        addStoneLantern(parent, ctx, s * 2.6, lz, 0.9);
        nav?.rect(s * 2.6, lz, 0.28, 0.28);
      } else if (style.lanterns === 'red') {
        mesh(parent, cyl(0.06, 0.08, 3, 6), kit.std(P.column), s * 2.6, 1.5, lz);
        nav?.circle(s * 2.6, lz, 0.1);
        if (!low) addRedLantern(parent, ctx, s * 2.6, 3.1, lz, 0.6);
      }
    }
  }

  // Hồ sen + Quan Âm
  if (style.pond) {
    // Ao lớn nằm ngoài sân lát (bên trái), thành đá sát mép sân để khách đứng ngắm cá
    const rx = 6 + size * 2;
    const rz = 4.5 + size * 1.3;
    const px = -(courtW / 2 + rx + 1.2);
    const guanyin = style.extras.includes('guanyin');
    pondRect = addKoiPond(parent, ctx, px, courtMidZ, rx, rz, guanyin).bounds;
    keep.push(pondRect);
    nav?.spot({ kind: 'view', x: -(courtW / 2 - 0.8), z: courtMidZ, yaw: -Math.PI / 2 });
    nav?.spot({ kind: 'view', x: -(courtW / 2 - 0.8), z: courtMidZ + rz * 0.6, yaw: -Math.PI / 2 });
    if (guanyin) {
      mesh(parent, cyl(1, 1.2, 0.8, 16), kit.std(P.stone, { map: 'stone' }), px, 0.4, courtMidZ);
      addGuanyin(parent, { ...ctx, far: true }, 3.4, px, 0.8, courtMidZ, Math.PI / 2); // tượng ngoài sân: điêu khắc thô hơn
    }
  }

  // Tháp
  const tx = courtW / 2 - 5;
  const towerSpot = (x: number, half: number) => {
    nav?.spot({ kind: 'view', x, z: courtMidZ + half + 1.3, yaw: Math.PI });
  };
  if (style.tower === 'pagoda') {
    const sc = 0.9 + size * 0.1;
    addPagodaTower(parent, ctx, tx, courtMidZ, 3 + size * 2 - (size === 3 ? 2 : 0), style.key === 'truc-lam' ? 4 : 6, sc);
    nav?.circle(tx, courtMidZ, 2.45 * sc);
    occ.push({ x: tx, z: courtMidZ, r: 2.45 * sc + 1.3 });
    towerSpot(tx, 2.45 * sc);
  } else if (style.tower === 'chedi') {
    const sc = 0.8 + size * 0.15;
    for (const x of size >= 2 ? [tx, -tx] : [tx]) {
      addChedi(parent, ctx, x, courtMidZ, sc);
      nav?.rect(x, courtMidZ, 2.5 * sc, 2.5 * sc);
      occ.push({ x, z: courtMidZ, r: 3.6 * sc + 1.3 });
      towerSpot(x, 2.5 * sc);
    }
  } else if (style.tower === 'stupa') {
    const sc = 1.2 + size * 0.3;
    addStupa(parent, ctx, tx, courtMidZ, sc);
    nav?.rect(tx, courtMidZ, 1.6 * sc, 1.6 * sc);
    occ.push({ x: tx, z: courtMidZ, r: 2.3 * sc + 1.3 });
    towerSpot(tx, 1.6 * sc);
  }

  // Góc công quả: thùng rác + giá chổi ở góc sân phía cổng (bên phải)
  const bin = { x: courtW / 2 - 1.4, z: gateZ - 2.2 };
  {
    const wood = kit.std(0x6b4a2c, { rough: 0.8, map: low ? undefined : 'wood' });
    mesh(parent, cyl(0.38, 0.32, 0.8, 12), kit.std(0x3f5a3a, { rough: 0.6 }), bin.x, 0.4, bin.z);
    mesh(parent, cyl(0.4, 0.4, 0.05, 12), kit.std(0x2e4230, { rough: 0.6 }), bin.x, 0.82, bin.z);
    mesh(parent, box(0.9, 1.1, 0.08), wood, bin.x + 0.9, 0.55, bin.z - 0.3);
    for (const k of [-0.25, 0, 0.25]) {
      mesh(parent, cyl(0.018, 0.022, 1.2, 5), kit.std(0xb89a5a), bin.x + 0.9 + k, 0.62, bin.z - 0.22, { rz: 0.08 });
      mesh(parent, cone(0.12, 0.35, 6), kit.std(0x8a6a34, { rough: 1 }), bin.x + 0.9 + k, 0.12, bin.z - 0.22, { rx: Math.PI });
    }
    nav?.circle(bin.x, bin.z, 0.45);
    occ.push({ x: bin.x + 0.4, z: bin.z, r: 2.2 });
    nav?.rect(bin.x + 0.9, bin.z - 0.3, 0.5, 0.15);
  }

  let bell: Bell | undefined;
  // Lầu chuông sát góc trước chánh điện (không đè lên hồ sen ở chùa nhỏ)
  if (style.bellTower) {
    bell = bellTower(parent, ctx, -(courtW / 2 - 4), hall.front + 2.8);
    occ.push({ x: -(courtW / 2 - 4), z: hall.front + 2.8, r: 3.6 });
  }

  // Phụ kiện riêng của tông
  if (style.extras.includes('stupas')) {
    const n = 3 + size * 2;
    for (let i = 0; i < n; i++) {
      const sz = hall.front + 3 + (i / Math.max(1, n - 1)) * (court - 6);
      addStupa(parent, ctx, -(courtW / 2 - 2), sz, 0.45);
      nav?.rect(-(courtW / 2 - 2), sz, 0.74, 0.74);
      occ.push({ x: -(courtW / 2 - 2), z: sz, r: 1.6 });
    }
  }
  if (style.extras.includes('flags')) {
    addPrayerFlags(parent, ctx, new THREE.Vector3(courtW / 2 - 4, 0, gateZ - 4), 9, 9, low ? 4 : 7);
    nav?.circle(courtW / 2 - 4, gateZ - 4, 0.15);
    occ.push({ x: courtW / 2 - 4, z: gateZ - 4, r: 1.5 });
  }
  if (style.extras.includes('wheels')) {
    // Hàng kinh luân dọc bên trái sân (không chắn lối giữa), người đi dọc theo để xoay
    const n = 6 + size * 2;
    const wx = -(courtW / 2 - 4.5);
    const wz = hall.front + 3 + (n * 0.9) / 2;
    addPrayerWheels(parent, ctx, wx, wz, n, Math.PI / 2);
    nav?.rect(wx, wz, 0.75, (n * 0.9 + 0.8) / 2);
    for (let k = 0; k < n; k += 2) occ.push({ x: wx, z: hall.front + 3 + k * 0.9, r: 2.2 });
    nav?.spot({ kind: 'view', x: wx + 1.3, z: wz, yaw: -Math.PI / 2 });
  }
  if (style.extras.includes('bodhi')) {
    const bx = style.pond ? courtW / 2 - 6 : -(courtW / 2 - 6);
    const bz = style.tower === 'none' ? courtMidZ : gateZ - 5;
    mesh(parent, cyl(3.2, 3.4, 0.6, 20), kit.std(P.stone, { map: 'stone' }), bx, 0.3, bz);
    nav?.circle(bx, bz, 3.45);
    occ.push({ x: bx, z: bz, r: 4.6 });
    nav?.spot({ kind: 'view', x: bx, z: bz + 4.4, yaw: Math.PI });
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
      nav?.rect(s * 2.1, hall.front + 1 + (court - 2) / 2, 0.2, (court - 2) / 2 + 0.3);
      for (let k = -2; k <= 2; k++) mesh(parent, sph(0.22, 8, 6), kit.gold(P.gold, 0.35), s * 2.1 + k * 0.2, 0.9 + (2 - Math.abs(k)) * 0.14, gateZ - 1, { s: [0.8, 1.3, 1] });
    }
  }
  if (style.extras.includes('rocks')) {
    const rs: { x: number; z: number; s: number }[] = [];
    const cx = courtW / 2 + 8;
    for (let i = 0; i < (low ? 6 : 18); i++) rs.push({ x: cx + rng.range(-7, 7), z: courtMidZ + rng.range(-8, 8), s: rng.range(0.4, 1.6) });
    scatterRocks(parent, ctx, rs);
    rs.forEach((r) => nav?.circle(r.x, r.z, r.s));
  }

  // ── Tiểu cảnh trong sân: chậu bonsai hai bên thềm, bồn hoa dọc hai mép sân, cây tỉa tròn, hòn non bộ
  const spots: TreeSpot[] = [];
  for (const sx of [-1, 1]) {
    const bx = sx * 4.1;
    const bz = hall.front + 1.3;
    if (free(bx, bz, 0.6)) {
      addBonsai(parent, ctx, bx, bz, 1.05, sx);
      occ.push({ x: bx, z: bz, r: 0.6 });
    }
  }
  const rockR = 1.8 + size * 0.25;
  for (const [rx0, rz0] of [[courtW / 2 - 4.6, hall.front + 6.5], [-(courtW / 2 - 4.6), gateZ - 6.5], [courtW / 2 - 4.6, gateZ - 7.5], [-(courtW / 2 - 4.6), hall.front + 7.5]]) {
    if (free(rx0, rz0, rockR + 0.4)) {
      addRockery(parent, ctx, rx0, rz0, rockR);
      occ.push({ x: rx0, z: rz0, r: rockR + 0.3 });
      break;
    }
  }
  // Án dâng sớ: góc sân gần cổng, mặt án quay vào sân
  let petition: PetitionAltar | null = null;
  for (const [fx, fz, ry] of [[-(courtW / 2 - 2), gateZ - 3.2, Math.PI / 2], [courtW / 2 - 2, gateZ - 6.5, -Math.PI / 2], [-(courtW / 2 - 2), hall.front + 5, Math.PI / 2]] as const) {
    if (free(fx, fz, 1.4) && free(fx + Math.sin(ry) * 1.6, fz, 0.6)) {
      petition = addPetitionAltar(parent, ctx, fx, fz, ry);
      occ.push({ x: fx, z: fz, r: 1.3 }, { x: fx + Math.sin(ry) * 1.6, z: fz, r: 0.7 });
      break;
    }
  }
  const beds: Bed[] = [];
  for (const sx of [-1, 1]) {
    const x = sx * (courtW / 2 - 1.1);
    for (let z = hall.front + 5; z < gateZ - 4; z += 4.4) {
      if (free(x, z + 1.3, 1.5)) {
        beds.push({ x, z: z + 1.3, w: 1.3, d: 2.8 });
        occ.push({ x, z: z + 1.3, r: 1.5 });
      }
      // cây tỉa tròn giữa hai bồn
      if (free(x, z + 3.5, 0.6)) {
        spots.push({ kind: 'shrub', x, z: z + 3.5, s: 0.9 + rng() * 0.4, ry: rng() * 6 });
        occ.push({ x, z: z + 3.5, r: 0.6 });
      }
    }
  }
  // bồn hoa hai bên lối vào ngoài cổng
  for (const sx of [-1, 1]) for (let z = gateZ + 5; z < gateZ + 16; z += 4) beds.push({ x: sx * 2.55, z, w: 0.9, d: 2.6 });
  addFlowerBeds(parent, ctx, beds);

  // Cây đa và cây bồ đề cổ thụ hai bên ngoài cổng (cây đa bên trái, bồ đề bên phải)
  const feature: TreeSpot[] = ([
    { kind: 'banyan', x: -(courtW / 2 + 10), z: gateZ + 1, s: 0.95 + size * 0.1, ry: rng() * 6 },
    { kind: 'bodhi', x: courtW / 2 + 9, z: gateZ + 1, s: 1.05 + size * 0.1, ry: rng() * 6 },
  ] as TreeSpot[]).filter((f) => !(pondRect && inside(pondRect, f.x, f.z, 5)) && !keep.some((k) => inside(k, f.x, f.z, 2)));
  spots.push(...feature);

  // Cây: rải ngoài sân, tránh công trình
  const target = Math.floor((low ? 18 : 42) * size * style.treeDensity);
  for (let tries = 0; spots.length < target && tries < target * 30; tries++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * (groundR - 6);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (keep.some((k) => inside(k, x, z, 3))) continue;
    if (spots.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < 9)) continue;
    if (feature.some((f) => (f.x - x) ** 2 + (f.z - z) ** 2 < (f.kind === 'banyan' ? 81 : 49))) continue; // dưới tán cổ thụ
    spots.push({ kind: rng.pick(style.trees), x, z, s: rng.range(0.8, 1.3), ry: rng() * Math.PI * 2 });
  }
  // Hàng cây hai bên sân (cân đối)
  const rowKind = style.trees[0] === 'bamboo' ? 'bamboo' : style.trees[0] === 'palm' ? 'palm' : 'cypress';
  for (let i = 0; i < Math.floor(court / 6); i++) {
    for (const s of [-1, 1]) {
      const x = s * (courtW / 2 + 2);
      const z = hall.front + 3 + i * 6;
      if (pondRect && inside(pondRect, x, z, 1)) continue; // không trồng vào ao
      spots.push({ kind: rowKind, x, z, s: 1, ry: i });
    }
  }
  const tT = Date.now();
  plantTrees(parent, ctx, spots);
  console.warn(`[dichua] cây: ${Date.now() - tT} ms (${spots.length} cây)`);
  const navBounds: [number, number, number, number] = [-(courtW / 2 + 16), yard.z0 - 8, courtW / 2 + 16, gateZ + 20];
  for (const t of spots) {
    if (t.x < navBounds[0] - 2 || t.x > navBounds[2] + 2 || t.z < navBounds[1] - 2 || t.z > navBounds[3] + 2) continue;
    nav?.circle(t.x, t.z, (t.kind === 'bamboo' ? 1.0 : t.kind === 'palm' ? 0.35 : t.kind === 'banyan' ? 1.9 : t.kind === 'bodhi' ? 0.9 : 0.5) * t.s);
  }

  // Núi xa (cảm giác không gian, rất rẻ: 1 draw call)
  // đồi tròn có sống núi (bán cầu gợn sóng) thay cho chóp nón: trông như núi rừng thật trong sương
  const hills = new THREE.InstancedMesh(kit.track(hillGeometry()), kit.std(P.foliage, { rough: 1 }), low ? 18 : 36);
  const m = new THREE.Matrix4();
  const hq = new THREE.Quaternion();
  for (let i = 0; i < hills.count; i++) {
    const a = (i / hills.count) * Math.PI * 2 + rng() * 0.2;
    const r = groundR + 30 + rng() * 60;
    const h = 16 + rng() * 38;
    const w = 28 + rng() * 34;
    hq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * Math.PI * 2);
    m.compose(new THREE.Vector3(Math.cos(a) * r, -2, Math.sin(a) * r), hq, new THREE.Vector3(w, h, w * (0.7 + rng() * 0.5)));
    hills.setMatrixAt(i, m);
  }
  hills.userData.dynamic = true;
  parent.add(hills);
  mesh(parent, new THREE.CircleGeometry(groundR + 120, 24), kit.std(P.ground, { rough: 1 }), 0, -0.05, 0, { rx: -Math.PI / 2, shadow: false });

  return { navBounds, gateZ, groundR, bell, courtMidZ, courtW, yard, bin, petition };
}

/** Đồi: nửa trên hình cầu, đỉnh hơi nhọn, sườn gợn sống núi (tính một lần, dùng chung mọi đồi). */
function hillGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const a = Math.atan2(z, x);
    // sống núi chạy từ đỉnh xuống chân + đỉnh nhọn dần, chân đồi loe rộng
    const ridge = 1 + 0.09 * Math.sin(a * 5) + 0.05 * Math.sin(a * 11 + 1.3);
    const k = (1 - y) * ridge + y * 0.35;
    p.setXYZ(i, x * k * (1 + (1 - y) * 0.25), Math.pow(y, 0.85), z * k * (1 + (1 - y) * 0.25));
  }
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}

