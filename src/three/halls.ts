import * as THREE from 'three';
import { addHipRoof, addPolyRoof, addSpire, type Ornament } from './roofs';
import { addBuddha } from './statue';
import { taperedBox } from './geo';
import { box, cyl, group, mesh, sph, tube, type BuildCtx } from './ctx';
import { addBell, addCandle, addCushions, addDrum, addIncenseBurner, addRedLantern, type Bell, type IncenseBurner, type Smoke } from './props';

export interface HallInfo {
  width: number;
  depth: number;
  /** z (world) của mặt tiền. */
  front: number;
  /** Mặt tượng Phật chính (world). */
  altar: THREE.Vector3;
  /** Vị trí camera đứng trong chánh điện (world). */
  inside: THREE.Vector3;
  burner?: IncenseBurner;
  bell?: Bell;
  /** Nơi đặt lễ vật (world). */
  offering: THREE.Vector3;
  /** Group nội thất để thêm lễ vật động. */
  interior: THREE.Group;
}

/** Dựng chánh điện tại (x, z), mặt tiền hướng +z. */
export function buildHall(parent: THREE.Object3D, ctx: BuildCtx, smoke: Smoke | null, x: number, z: number): HallInfo {
  const g = group(parent, x, 0, z);
  g.updateWorldMatrix(true, false);
  let info: HallInfo;
  switch (ctx.style.hall) {
    case 'khmer':
      info = khmerHall(g, ctx, smoke);
      break;
    case 'octagon':
      info = octagonHall(g, ctx, smoke);
      break;
    case 'tibetan':
      info = tibetanHall(g, ctx, smoke);
      break;
    default:
      info = pagodaHall(g, ctx, smoke);
  }
  // đổi các điểm sang toạ độ world
  const w = (v: THREE.Vector3) => v.add(new THREE.Vector3(x, 0, z));
  w(info.altar);
  w(info.inside);
  w(info.offering);
  info.front += z;
  return info;
}

// ───────────────────────── Phần dùng chung ─────────────────────────

function plinth(g: THREE.Object3D, ctx: BuildCtx, w: number, d: number, h: number, frontZ: number, stepW: number): void {
  const st = ctx.kit.std(ctx.style.palette.stone, { map: 'stone', repeat: 3 });
  mesh(g, box(w, h, d), st, 0, h / 2, 0);
  const n = Math.max(3, Math.round(h / 0.22));
  for (let i = 0; i < n; i++) {
    const sh = (h / n) * (i + 1);
    mesh(g, box(stepW, sh, 0.4), st, 0, sh / 2, frontZ + (n - i) * 0.4 - 0.2);
  }
}

/** Nội thất chung: bàn thờ, tượng, bàn lễ, lư hương, nến, bồ đoàn. */
function furnish(
  g: THREE.Group,
  ctx: BuildCtx,
  smoke: Smoke | null,
  o: { y0: number; backZ: number; frontZ: number; W: number; H: number; statueH: number; sideStatues: boolean },
): Pick<HallInfo, 'altar' | 'inside' | 'burner' | 'offering' | 'interior'> {
  const { kit, style } = ctx;
  const P = style.palette;
  const low = ctx.lod === 'low';
  const interior = group(g, 0, 0, 0);
  const red = kit.std(0x8e1a14, { rough: 0.55 });
  const gold = kit.gold(P.gold, 0.35);
  const az = o.backZ + 1.6;
  // Bàn thờ nhiều cấp
  mesh(interior, box(o.W * 0.55, 0.7, 2.8), red, 0, o.y0 + 0.35, az);
  mesh(interior, box(o.W * 0.55 + 0.05, 0.08, 2.85), gold, 0, o.y0 + 0.72, az);
  mesh(interior, box(o.W * 0.38, 0.6, 2), red, 0, o.y0 + 1.0, az - 0.3);
  mesh(interior, box(o.W * 0.38 + 0.05, 0.08, 2.05), gold, 0, o.y0 + 1.32, az - 0.3);
  const statueY = o.y0 + 1.36;
  if (!low) addBuddha(interior, ctx, style.statue, o.statueH, 0, statueY, az - 0.3);
  if (!low && o.sideStatues) {
    for (const s of [-1, 1]) addBuddha(interior, ctx, style.statue, o.statueH * 0.6, s * o.W * 0.27, o.y0 + 0.74, az + 0.2);
  }
  // Bàn lễ + lư hương + nến
  const tz = az + 2.6;
  mesh(interior, box(3.2, 1.0, 1.2), red, 0, o.y0 + 0.5, tz);
  mesh(interior, box(3.3, 0.06, 1.3), gold, 0, o.y0 + 1.03, tz);
  const burner = low ? undefined : addIncenseBurner(interior, ctx, smoke, 0, o.y0 + 1.06, tz, 0.9);
  if (!low) {
    addCandle(interior, ctx, -1.2, o.y0 + 1.06, tz, true);
    addCandle(interior, ctx, 1.2, o.y0 + 1.06, tz, true);
    // đèn phụ chiếu tượng (không bóng)
    if (ctx.lightBudget > 0) {
      ctx.lightBudget--;
      const fill = new THREE.PointLight(0xffd59a, 14, o.H * 3, 1.4);
      fill.position.set(0, o.y0 + o.H * 0.75, az + 3.5);
      interior.add(fill);
    }
    const cols = Math.max(3, Math.min(9, Math.floor(o.W / 1.4)));
    const rows = Math.max(2, Math.min(6, Math.floor((o.frontZ - tz - 3) / 1.3)));
    addCushions(interior, ctx, cols, rows, 0, tz + 2.2, 1.3, 1.3, o.y0);
  }
  return {
    interior,
    burner,
    altar: new THREE.Vector3(0, statueY + o.statueH * 0.6, az - 0.3),
    inside: new THREE.Vector3(0, o.y0 + 1.75, Math.min(o.frontZ - 1.2, tz + 7)),
    offering: new THREE.Vector3(0, o.y0 + 1.06, tz),
  };
}

// ───────────────────────── Chánh điện mái cong (Bắc tông, Trúc Lâm) ─────────────────────────

function pagodaHall(g: THREE.Group, ctx: BuildCtx, smoke: Smoke | null): HallInfo {
  const { kit, style } = ctx;
  const P = style.palette;
  const low = ctx.lod === 'low';
  const zen = style.key === 'truc-lam';
  const bay = 3.2;
  const W = style.bays * bay;
  const D = 9 + style.size * 2;
  const H = 4.2 + style.size * 0.35;
  const y0 = 0.9;
  const ver = 1.8; // hiên trước

  plinth(g, ctx, W + 3.5, D + ver * 2 + 2, y0, (D / 2 + ver + 1), Math.min(W, bay * 3));
  mesh(g, box(W + 3.3, 0.04, D + ver * 2 + 1.8), kit.std(P.floor, { map: 'floor', repeat: 10 }), 0, y0 + 0.02, 0);

  const colMat = kit.std(P.column, { rough: 0.45, map: zen && !low ? 'wood' : undefined });
  const baseMat = kit.std(P.stone, { rough: 0.9 });
  const gold = kit.gold(P.gold, 0.35);
  const rowsZ = [-D / 2, -D / 6, D / 6, D / 2, D / 2 + ver];
  for (let i = 0; i <= style.bays; i++) {
    const cx = -W / 2 + i * bay;
    for (const cz of rowsZ) {
      const interiorCol = cz > -D / 2 && cz < D / 2 && i > 0 && i < style.bays;
      if (low && interiorCol) continue;
      const h = cz === D / 2 + ver ? H - 0.3 : H;
      mesh(g, cyl(0.23, 0.26, h, low ? 6 : 12), colMat, cx, y0 + h / 2, cz);
      if (!low) {
        mesh(g, cyl(0.36, 0.4, 0.28, 10), baseMat, cx, y0 + 0.14, cz);
        if (!zen) mesh(g, cyl(0.27, 0.27, 0.16, 12), gold, cx, y0 + h - 0.35, cz);
      }
    }
  }

  // Tường: sau + 2 bên kín; mặt tiền là cửa bức bàn, các gian giữa mở
  const wall = kit.std(P.wall, { map: low ? undefined : 'plaster', repeat: 2 });
  const panel = kit.std(zen ? 0x6a4a2c : 0x7a2416, { map: low ? undefined : 'wood', rough: 0.6 });
  mesh(g, box(W, H, 0.3), wall, 0, y0 + H / 2, -D / 2);
  for (const s of [-1, 1]) mesh(g, box(0.3, H, D), wall, s * W / 2, y0 + H / 2, 0);
  const open = style.bays >= 5 ? 3 : 1;
  for (let i = 0; i < style.bays; i++) {
    const cx = -W / 2 + (i + 0.5) * bay;
    const centerIdx = Math.abs(i - (style.bays - 1) / 2) < open / 2;
    if (centerIdx) {
      mesh(g, box(bay - 0.4, 0.5, 0.2), panel, cx, y0 + H - 0.25, D / 2); // khung trên cửa
    } else {
      mesh(g, box(bay - 0.4, H - 0.2, 0.16), panel, cx, y0 + (H - 0.2) / 2, D / 2);
    }
  }
  // Trần + xà
  mesh(g, box(W, 0.18, D), kit.std(P.interior, { rough: 0.8, map: low ? undefined : 'wood' }), 0, y0 + H + 0.05, 0);
  if (!low) for (const cz of rowsZ.slice(0, 4)) mesh(g, box(W + 0.4, 0.34, 0.3), colMat, 0, y0 + H - 0.15, cz);

  // Hoành phi tên chùa + câu đối
  const plaqueW = Math.min(bay * 1.6, 5.5);
  mesh(g, box(plaqueW + 0.2, 0.95, 0.12), gold, 0, y0 + H - 0.6, D / 2 + ver + 0.12);
  mesh(g, new THREE.PlaneGeometry(plaqueW, 0.8), kit.textPlaque(style.name.toUpperCase(), zen ? '#f0d9a8' : '#f4d27a', zen ? '#3b2716' : '#7a1414'), 0, y0 + H - 0.6, D / 2 + ver + 0.19, { shadow: false });
  if (!low && !zen) {
    for (const s of [-0.5, 0.5]) {
      const cx = s * bay * (open === 3 ? 3 : 1);
      mesh(g, box(0.42, H * 0.65, 0.06), kit.std(0x7a1414), cx, y0 + H * 0.5, D / 2 + ver + 0.27);
      mesh(g, box(0.48, H * 0.67, 0.04), gold, cx, y0 + H * 0.5, D / 2 + ver + 0.24);
    }
  }

  // Mái
  const R = style.roof;
  const tiers = Math.max(1, Math.min(3, R.tiers));
  const topOrn: Ornament = zen ? 'lotus' : 'dragons';
  const pitch = R.rise / 5; // độ dốc mái theo chiều sâu ⇒ chùa lớn không bị mái bẹt
  const hw0 = W / 2 + 2.2;
  const hd0 = D / 2 + ver + 1.6;
  const roofY = y0 + H + 0.05;
  let rise = hd0 * pitch * 0.85;
  addHipRoof(g, ctx, {
    hw: hw0, hd: hd0, rise, upturn: R.upturn, flare: R.flare, concave: R.concave, y: roofY,
    ornament: tiers === 1 ? topOrn : 'none', hornScale: 1.1, // mái dưới: chỉ đầu đao, nóc bị mái trên che
  });
  // Chồng diêm: dải tường cắm xuống mái dưới, mái trên phủ kín phần giữa mái dưới
  let y = roofY + rise * 0.35;
  let sw = W * 0.72;
  let sd = D * 0.55;
  for (let t = 1; t < tiers; t++) {
    const band = 1.1 + rise * 0.3;
    mesh(g, box(sw, band, sd), wall, 0, y + band / 2, 0);
    if (!low) {
      for (let k = 0; k < Math.floor(sw / 1.2); k++) mesh(g, box(0.5, 0.5, 0.05), kit.std(0x2a1a10), -sw / 2 + 0.6 + k * 1.2, y + band - 0.45, sd / 2 + 0.02);
    }
    y += band;
    const hw = sw / 2 + 1.6;
    const hd = sd / 2 + 1.5;
    rise = hd * pitch;
    addHipRoof(g, ctx, {
      hw, hd, rise, upturn: R.upturn * 0.9, flare: R.flare, concave: R.concave, y,
      ornament: t === tiers - 1 ? topOrn : 'none', hornScale: 0.9,
    });
    y += rise * 0.35;
    sw *= 0.7;
    sd *= 0.75;
  }

  // Đèn lồng đỏ dưới hiên
  if (!low && style.lanterns === 'red') {
    for (let i = 0; i < style.bays; i++) addRedLantern(g, ctx, -W / 2 + (i + 0.5) * bay, y0 + H - 1.1, D / 2 + ver - 0.4, 0.8);
  }

  const f = furnish(g, ctx, smoke, { y0, backZ: -D / 2, frontZ: D / 2, W, H, statueH: H * 0.55, sideStatues: style.size >= 2 });
  let bell: Bell | undefined;
  if (!low) {
    bell = addBell(f.interior, ctx, -W / 2 + 1.6, y0, D / 2 - 1.8, 0.75, Math.PI / 2);
    addDrum(f.interior, ctx, W / 2 - 1.6, y0, D / 2 - 1.8, 0.8, Math.PI / 2);
  }
  return { ...f, bell, width: W + 3.5, depth: D + ver * 2 + 2, front: D / 2 + ver + 1 + 1.6 };
}

// ───────────────────────── Chánh điện Khmer (Nam tông) ─────────────────────────

function khmerHall(g: THREE.Group, ctx: BuildCtx, smoke: Smoke | null): HallInfo {
  const { kit, style } = ctx;
  const P = style.palette;
  const low = ctx.lod === 'low';
  const W = 8 + style.size * 2.4;
  const D = W * 1.65;
  const H = 5 + style.size * 0.4;
  const y0 = 1.8;
  const gold = kit.gold(P.gold, 0.3);

  plinth(g, ctx, W + 5, D + 5, y0, D / 2 + 2.5, 4.4);
  mesh(g, box(W + 4.8, 0.05, D + 4.8), kit.std(P.floor, { map: 'floor', repeat: 12 }), 0, y0 + 0.02, 0);
  // Lan can Naga hai bên bậc thềm
  if (!low) {
    for (const s of [-1, 1]) {
      const n = Math.max(3, Math.round(y0 / 0.22));
      const zTop = D / 2 + 2.5;
      const zBot = zTop + n * 0.4;
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 2.4, y0 + 0.6, zTop - 0.3),
        new THREE.Vector3(s * 2.4, y0 * 0.55 + 0.5, (zTop + zBot) / 2),
        new THREE.Vector3(s * 2.4, 0.6, zBot),
        new THREE.Vector3(s * 2.4, 1.3, zBot + 0.5),
      ]);
      mesh(g, tube(c, 0.17, 20, 8), gold);
      // đầu rắn thần 5 đầu xoè
      for (let k = -2; k <= 2; k++) mesh(g, sph(0.2, 8, 6), gold, s * 2.4 + k * 0.18, 1.45 + (2 - Math.abs(k)) * 0.12, zBot + 0.6, { s: [0.8, 1.2, 1] });
    }
  }

  // Hàng cột hiên vuông bao quanh
  const pil = kit.std(P.column, { rough: 0.6 });
  const step = 2.6;
  const ox = W / 2 + 1.4;
  const oz = D / 2 + 1.4;
  for (let px = -ox; px <= ox + 0.01; px += (2 * ox) / Math.max(2, Math.round((2 * ox) / step))) {
    for (const pz of [-oz, oz]) {
      mesh(g, box(0.45, H, 0.45), pil, px, y0 + H / 2, pz);
      if (!low) mesh(g, box(0.6, 0.35, 0.6), gold, px, y0 + H - 0.2, pz);
    }
  }
  for (let pz = -oz; pz <= oz + 0.01; pz += (2 * oz) / Math.max(2, Math.round((2 * oz) / step))) {
    for (const px of [-ox, ox]) {
      mesh(g, box(0.45, H, 0.45), pil, px, y0 + H / 2, pz);
      if (!low) mesh(g, box(0.6, 0.35, 0.6), gold, px, y0 + H - 0.2, pz);
    }
  }

  // Tường bao + cửa chính + cửa sổ
  const wall = kit.std(P.wall, { map: low ? undefined : 'plaster', repeat: 2 });
  const dw = 2.4;
  mesh(g, box(W, H, 0.3), wall, 0, y0 + H / 2, -D / 2);
  for (const s of [-1, 1]) {
    mesh(g, box(0.3, H, D), wall, s * W / 2, y0 + H / 2, 0);
    mesh(g, box((W - dw) / 2, H, 0.3), wall, s * (dw / 2 + (W - dw) / 4), y0 + H / 2, D / 2);
  }
  mesh(g, box(dw, H - 3.4, 0.3), wall, 0, y0 + 3.4 + (H - 3.4) / 2, D / 2);
  mesh(g, box(dw + 0.5, 3.6, 0.1), gold, 0, y0 + 1.8, D / 2 + 0.12, { s: [1, 1, 1] });
  mesh(g, box(dw - 0.2, 3.3, 0.12), kit.std(0x3a1408), 0, y0 + 1.65, D / 2 + 0.16);
  // spire nhỏ trên cửa chính
  if (!low) addSpire(g, ctx, 0, y0 + 3.6, D / 2 + 0.15, 0.55);
  if (!low) {
    const win = kit.std(0x3a1d0c);
    for (let k = 0; k < Math.floor(D / 2.4); k++) {
      const wz = -D / 2 + 1.6 + k * 2.4;
      for (const s of [-1, 1]) {
        mesh(g, box(0.1, 2.0, 0.9), win, s * (W / 2 + 0.12), y0 + 2.2, wz);
        mesh(g, box(0.06, 2.3, 1.15), gold, s * (W / 2 + 0.1), y0 + 2.25, wz);
      }
    }
  }
  // Phòng trong (BackSide) + tranh tường
  mesh(g, box(W - 0.4, H - 0.05, D - 0.4), kit.std(P.wall, { side: THREE.BackSide, map: low ? undefined : 'plaster' }), 0, y0 + H / 2, 0, { shadow: false });
  if (!low) {
    const murals = [0xb8642a, 0x3f7a8a, 0x9a3a2a, 0x6a8a3a, 0xc9a040];
    for (let k = 0; k < Math.floor(D / 3); k++) {
      for (const s of [-1, 1]) {
        mesh(g, box(0.04, 1.8, 2.4), kit.std(murals[(k + (s > 0 ? 2 : 0)) % murals.length], { rough: 0.9 }), s * (W / 2 - 0.25), y0 + H - 1.6, -D / 2 + 2 + k * 3, { shadow: false });
      }
    }
  }

  // Mái nhiều lớp chồng (xoay 90° để nóc chạy dọc theo chiều sâu)
  const R = style.roof;
  const roofs = group(g, 0, 0, 0, Math.PI / 2);
  const tiers = Math.max(1, Math.min(3, R.tiers));
  let topY = 0;
  let y = y0 + H;
  let prev = { hd: 0, rise: 0 };
  for (let t = 0; t < tiers; t++) {
    const hw = D / 2 + 2.1 - t * D * 0.2;
    const hd = W / 2 + 2.0 - t * 1.0;
    const rise = hd * (R.rise / 5) * 0.8 * (1 + t * 0.1); // mái Khmer rất dốc
    // mép lớp trên đặt đúng lên mặt dốc lớp dưới (không lơ lửng)
    if (t > 0) y += prev.rise * Math.pow((prev.hd - hd) / prev.hd, R.concave);
    prev = { hd, rise };
    addHipRoof(roofs, ctx, {
      hw, hd, rise, upturn: R.upturn, flare: R.flare, concave: R.concave, y,
      ridgeHalf: hw - hd * 0.12, ornament: 'naga', hornScale: 0.9, hornVertical: 1.4,
      edgeColor: P.roofEdge,
    });
    topY = y + rise;
  }
  if (style.size >= 2) addSpire(g, ctx, 0, topY + 0.1, 0, 1.2);

  const f = furnish(g, ctx, smoke, { y0, backZ: -D / 2, frontZ: D / 2, W, H, statueH: H * 0.6, sideStatues: false });
  return { ...f, width: W + 5, depth: D + 5, front: D / 2 + 2.5 + Math.round(y0 / 0.22) * 0.4 };
}

// ───────────────────────── Chánh điện bát giác (Khất sĩ) ─────────────────────────

function octagonHall(g: THREE.Group, ctx: BuildCtx, smoke: Smoke | null): HallInfo {
  const { kit, style } = ctx;
  const P = style.palette;
  const low = ctx.lod === 'low';
  const Rr = 5 + style.size * 1.6; // bán kính tới đỉnh bát giác
  const H = 4.4 + style.size * 0.4;
  const y0 = 1.1;
  const sides = 8;
  const rot = Math.PI / sides;
  const apo = Rr * Math.cos(Math.PI / sides);
  const sideLen = 2 * Rr * Math.sin(Math.PI / sides);
  const st = kit.std(P.stone, { map: 'stone', repeat: 4 });

  mesh(g, cyl(Rr + 2.3, Rr + 2.6, y0, sides), st, 0, y0 / 2, 0, { ry: rot });
  for (let i = 0; i < 5; i++) {
    const sh = (y0 / 5) * (i + 1);
    mesh(g, box(4, sh, 0.4), st, 0, sh / 2, apo + 2.4 + (5 - i) * 0.4 - 0.2);
  }
  mesh(g, cyl(Rr + 2.2, Rr + 2.2, 0.04, sides), kit.std(P.floor, { map: 'floor', repeat: 10 }), 0, y0 + 0.02, 0, { ry: rot });

  const wall = kit.std(P.wall, { map: low ? undefined : 'plaster', repeat: 2 });
  const colMat = kit.std(P.column, { rough: 0.5 });
  const gold = kit.gold(P.gold, 0.35);
  for (let i = 0; i < sides; i++) {
    const va = rot + (i / sides) * Math.PI * 2;
    mesh(g, cyl(0.28, 0.3, H, low ? 6 : 12), colMat, Math.cos(va) * Rr, y0 + H / 2, Math.sin(va) * Rr);
    // hàng cột hiên ngoài
    mesh(g, cyl(0.2, 0.22, H - 0.4, low ? 6 : 10), colMat, Math.cos(va) * (Rr + 1.8), y0 + (H - 0.4) / 2, Math.sin(va) * (Rr + 1.8));
    const ma = (i + 0.5) / sides * Math.PI * 2 + rot; // giữa cạnh i
    const isFront = Math.abs(Math.sin(ma) - 1) < 1e-3;
    const px = Math.cos(ma) * apo;
    const pz = Math.sin(ma) * apo;
    const ry = -ma + Math.PI / 2;
    if (isFront) {
      mesh(g, box(sideLen - 0.4, 0.7, 0.25), wall, px, y0 + H - 0.35, pz, { ry });
      mesh(g, box(sideLen - 0.2, 0.12, 0.3), gold, px, y0 + H - 0.75, pz, { ry });
    } else {
      mesh(g, box(sideLen - 0.3, H, 0.28), wall, px, y0 + H / 2, pz, { ry });
      if (!low) {
        mesh(g, box(1.0, 1.6, 0.32), kit.std(0x4a2c14), px, y0 + H * 0.5, pz, { ry });
        mesh(g, box(1.25, 1.85, 0.3), gold, px, y0 + H * 0.5, pz, { ry });
      }
    }
  }
  mesh(g, cyl(Rr, Rr, 0.18, sides), kit.std(P.interior, { map: low ? undefined : 'wood' }), 0, y0 + H + 0.05, 0, { ry: rot });
  // biển tên
  mesh(g, new THREE.PlaneGeometry(4.2, 0.75), kit.textPlaque(style.name.toUpperCase(), '#7a1414', '#f2cf73'), 0, y0 + H - 0.35, apo + 1.95, { shadow: false });

  const R = style.roof;
  const tiers = Math.max(1, Math.min(3, R.tiers));
  let y = y0 + H + 0.05;
  let r = Rr + 3.2;
  let band = Rr * 0.62;
  for (let t = 0; t < tiers; t++) {
    const rise = r * (R.rise / 5) * (t === tiers - 1 ? 1.2 : 0.95);
    addPolyRoof(g, ctx, {
      sides, radius: r, rise, upturn: R.upturn, flare: R.flare, concave: R.concave, y,
      ornament: t === tiers - 1 ? 'bowl' : 'none', hornScale: 0.8,
    });
    if (t === tiers - 1) break;
    y += rise * 0.35;
    mesh(g, cyl(band, band, 1.2, sides), wall, 0, y + 0.6, 0, { ry: rot });
    y += 1.2;
    r = band + 1.6;
    band *= 0.6;
  }

  const f = furnish(g, ctx, smoke, { y0, backZ: -apo, frontZ: apo, W: apo * 1.6, H, statueH: H * 0.55, sideStatues: false });
  let bell: Bell | undefined;
  if (!low) bell = addBell(f.interior, ctx, -apo * 0.6, y0, apo * 0.35, 0.7, Math.PI / 2);
  return { ...f, bell, width: (Rr + 2.6) * 2, depth: (Rr + 2.6) * 2, front: apo + 2.4 + 2 };
}

// ───────────────────────── Tu viện Himalaya (Kim Cang thừa) ─────────────────────────

function tibetanHall(g: THREE.Group, ctx: BuildCtx, smoke: Smoke | null): HallInfo {
  const { kit, style } = ctx;
  const P = style.palette;
  const low = ctx.lod === 'low';
  const W = 10 + style.size * 4;
  const D = 9 + style.size * 2;
  const H = 5 + style.size * 1.8;
  const y0 = 0.7;
  const taper = 0.07;
  const st = kit.std(P.stone, { map: 'stone', repeat: 3 });
  mesh(g, box(W + 6, y0, D + 6), st, 0, y0 / 2, 0);
  for (let i = 0; i < 3; i++) mesh(g, box(6, (y0 / 3) * (i + 1), 0.45), st, 0, ((y0 / 3) * (i + 1)) / 2, D / 2 + 3 + (3 - i) * 0.45 - 0.2);

  const white = kit.std(P.wall, { map: low ? undefined : 'plaster', repeat: 3, rough: 0.9 });
  const maroon = kit.std(P.roofEdge, { rough: 0.9 });
  const gold = kit.gold(P.gold, 0.3);
  mesh(g, taperedBox(W, H, D, taper), white, 0, y0 + H / 2, 0);
  const topW = W * (1 - taper);
  const topD = D * (1 - taper);
  mesh(g, box(topW + 0.3, 1.1, topD + 0.3), maroon, 0, y0 + H - 0.5, 0);
  mesh(g, box(topW + 0.5, 0.2, topD + 0.5), kit.std(0x1e1a18), 0, y0 + H + 0.1, 0);
  // Cửa sổ hình thang (khung đen, mi đỏ)
  if (!low) {
    const dark = kit.std(P.trim, { rough: 0.8 });
    const floors = Math.max(1, Math.floor((H - 1.4) / 2.2));
    const n = Math.floor(W / 2.3);
    for (let f = 0; f < floors; f++) {
      const wy = y0 + 1.4 + f * 2.2 + (f === 0 ? 0.6 : 0);
      const hz = (D / 2) * (1 - taper * ((wy - y0) / H)) + 0.06;
      for (let k = 0; k < n; k++) {
        const wx = -W / 2 + 1.4 + k * ((W - 2.8) / Math.max(1, n - 1));
        if (f === 0 && Math.abs(wx) < 2.5) continue;
        mesh(g, box(0.85, 1.2, 0.12), dark, wx, wy, hz);
        mesh(g, box(1.2, 0.16, 0.25), maroon, wx, wy + 0.72, hz);
      }
    }
  }
  // Tiền sảnh cột đỏ + rèm
  const col = kit.std(P.column, { rough: 0.5 });
  for (const s of [-1.8, -0.6, 0.6, 1.8]) mesh(g, box(0.4, 3.4, 0.4), col, s, y0 + 1.7, D / 2 + 1.2);
  mesh(g, box(4.8, 0.45, 1.8), maroon, 0, y0 + 3.6, D / 2 + 0.75);
  mesh(g, box(3.6, 1.0, 0.1), kit.std(0xe8b23a, { rough: 0.9 }), 0, y0 + 2.9, D / 2 + 0.1);
  mesh(g, box(2.4, 2.4, 0.12), kit.std(0x7a1212, { rough: 0.6 }), 0, y0 + 1.2, D / 2 + 0.08);
  if (!low) {
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) mesh(g, sph(0.05, 6, 4), gold, -0.9 + c * 0.6, y0 + 0.4 + r * 0.6, D / 2 + 0.16);
  }
  // Phòng trong
  // đáy phòng cao hơn mặt nền 5cm để không bị z-fighting
  mesh(g, box(W * 0.9, H - 0.15, D * 0.86), kit.std(0xe9d9b8, { side: THREE.BackSide, map: low ? undefined : 'plaster' }), 0, y0 + 0.05 + (H - 0.15) / 2, 0, { shadow: false });
  if (!low) {
    // cột đỏ quấn phướn trong điện + tranh thangka
    for (const cx of [-W * 0.25, W * 0.25]) for (const cz of [-D * 0.1, D * 0.2]) {
      mesh(g, cyl(0.25, 0.25, H - 0.2, 10), col, cx, y0 + (H - 0.2) / 2, cz);
      [0x2d6bd1, 0xf2c230, 0x2da34f].forEach((c, i) => mesh(g, cyl(0.3, 0.3, 0.35, 10), kit.std(c, { rough: 1 }), cx, y0 + H - 1.2 - i * 0.4, cz));
    }
    [0x7a2a14, 0x1f4a7a, 0x6a2a6a, 0x2a6a4a].forEach((c, i) => {
      const tx = (i - 1.5) * (W * 0.2);
      if (Math.abs(tx) < 2) return;
      mesh(g, box(1.6, 2.4, 0.04), kit.std(c, { rough: 0.9 }), tx, y0 + H * 0.55, -D * 0.43 + 0.05, { shadow: false });
    });
  }

  // Điện mái vàng trên nóc + tràng phan + Pháp luân
  const ty = y0 + H + 0.2;
  const pw = topW * 0.38;
  const pd = topD * 0.45;
  mesh(g, box(pw, 1.8, pd), maroon, 0, ty + 0.9, -topD * 0.1);
  addHipRoof(g, ctx, {
    hw: pw / 2 + 1.0, hd: pd / 2 + 0.9, rise: style.roof.rise, upturn: style.roof.upturn, flare: style.roof.flare, concave: style.roof.concave,
    y: ty + 1.8, ornament: 'lotus', metal: true, color: P.roof, edgeColor: P.gold, hornScale: 0.6,
  });
  const vb = (x: number, z: number) => {
    mesh(g, cyl(0.28, 0.22, 1.1, 10), gold, x, ty + 0.55, z);
    mesh(g, sph(0.15, 8, 6), gold, x, ty + 1.2, z);
  };
  vb(-topW / 2 + 0.5, topD / 2 - 0.5);
  vb(topW / 2 - 0.5, topD / 2 - 0.5);
  if (style.size >= 2) {
    vb(-topW / 2 + 0.5, -topD / 2 + 0.5);
    vb(topW / 2 - 0.5, -topD / 2 + 0.5);
  }
  const wz = topD / 2 - 0.2;
  mesh(g, new THREE.TorusGeometry(0.55, 0.08, 8, low ? 12 : 28), gold, 0, ty + 0.85, wz);
  if (!low) {
    for (let k = 0; k < 8; k++) mesh(g, box(0.05, 1.0, 0.05), gold, 0, ty + 0.85, wz, { rz: (k / 8) * Math.PI });
    for (const s of [-1, 1]) mesh(g, sph(0.28, 8, 6), gold, s * 0.95, ty + 0.3, wz, { s: [1.3, 0.8, 0.7] });
  }

  const f = furnish(g, ctx, smoke, { y0, backZ: -D * 0.43, frontZ: D * 0.43, W: W * 0.85, H, statueH: Math.min(H * 0.55, 4.5), sideStatues: style.size >= 2 });
  return { ...f, width: W + 6, depth: D + 6, front: D / 2 + 3 + 1.6 };
}
