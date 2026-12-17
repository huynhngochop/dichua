import * as THREE from 'three';
import { addLightShaft } from './atmosphere';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addHipRoof, addPolyRoof, addSpire, type Ornament } from './roofs';
import { addBuddha, addGuanyin, addKsitigarbha } from './statue';
import { buildOffering } from './offerings';
import { box, cyl, group, mesh, sph, tube, type BuildCtx } from './ctx';
import { addBell, addCandle, addCushions, addDonationBox, addDrum, addIncenseBurner, addRedLantern, type Bell, type IncenseBurner, type Smoke } from './props';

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
  /** Miệng thùng phước sương (world) — cho hiệu ứng đồng tiền rơi. */
  donateSlot: THREE.Vector3;
  /** Góc nhìn bao quát cả chánh điện, đứng trong cửa nhìn vào (world). */
  overview: { pos: THREE.Vector3; target: THREE.Vector3 };
  /** Bàn thờ phụ hai bên (world): mặt tượng + chỗ camera đứng ngắm. */
  sideAltars: SideAltar[];
  /** Cửa chính (đóng khi không ai ở gần, tự mở khi có người tới / chạm vào). */
  doors: HallDoor[];
}

export interface HallDoor {
  /** Hai bản lề (trái, phải): xoay quanh trục đứng để mở vào trong. */
  hinges: [THREE.Object3D, THREE.Object3D];
  /** Tâm ô cửa (world). */
  center: THREE.Vector3;
  /** Mức mở 0..1 (hoạt ảnh). */
  open: number;
}

/**
 * Cửa bức bàn hai cánh sơn son, ô hộc nổi, vòng đồng — đóng mặc định; templeScene mở dần khi có người tới gần.
 * Cánh cửa là đồ động (không gộp tĩnh) để xoay được.
 */
function addDoor(g: THREE.Group, ctx: BuildCtx, doors: HallDoor[], x: number, y: number, z: number, w: number, h: number): void {
  const { kit } = ctx;
  const low = ctx.lod === 'low';
  const wood = kit.std(0x6e1a10, { map: low ? undefined : 'wood', rough: 0.55 });
  const brass = kit.gold(ctx.style.palette.gold, 0.35);
  const hinges: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const hinge = new THREE.Group();
    hinge.position.set(x + (s * w) / 2, y, z);
    hinge.userData.dynamic = true;
    g.add(hinge);
    const lw = w / 2 - 0.02;
    const cx = (-s * lw) / 2;
    // cánh cửa + ô hộc nổi gộp thành 1 khối (1 draw call / cánh)
    const parts: THREE.BufferGeometry[] = [box(lw, h, 0.09).translate(cx, h / 2, 0)];
    if (!low)
      for (const [py, ph] of [[h * 0.72, h * 0.36], [h * 0.4, h * 0.14], [h * 0.15, h * 0.18]] as const)
        for (const f of [1, -1]) parts.push(box(lw * 0.72, ph, 0.03).translate(cx, py, f * 0.055));
    const leaf = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!;
    parts.forEach((p) => p.dispose());
    mesh(hinge, kit.track(leaf), wood);
    if (!low) mesh(hinge, new THREE.TorusGeometry(0.07, 0.014, 6, 14), brass, -s * (lw - 0.14), h * 0.48, 0.07, { shadow: false });
    hinges.push(hinge);
  }
  const center = new THREE.Vector3(x, y + 1, z);
  g.localToWorld(center);
  doors.push({ hinges: hinges as [THREE.Object3D, THREE.Object3D], center, open: 0 });
}

export interface SideAltar {
  kind: 'guanyin' | 'ksitigarbha';
  face: THREE.Vector3;
  eye: THREE.Vector3;
}

/** Dựng chánh điện tại (x, z), mặt tiền hướng +z. */
export function buildHall(parent: THREE.Object3D, ctx: BuildCtx, smoke: Smoke | null, x: number, z: number): HallInfo {
  const g = group(parent, x, 0, z);
  g.updateWorldMatrix(true, false);
  ctx = { ...ctx, nav: ctx.nav?.at(x, z) }; // vật cản ghi theo toạ độ nội bộ chánh điện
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
  w(info.donateSlot);
  w(info.overview.pos);
  w(info.overview.target);
  for (const a of info.sideAltars) {
    w(a.face);
    w(a.eye);
  }
  info.front += z;
  return info;
}

// ───────────────────────── Phần dùng chung ─────────────────────────

/**
 * Trần gỗ sơn son: tự phát sáng nhẹ (như ánh nến, đèn hắt lên trần gỗ bóng) ⇒ trần không thành mảng đen
 * trên điện thoại (không có ánh sáng gián tiếp từ bản đồ môi trường), trông ấm như trong điện thật.
 */
function ceilingMat(ctx: BuildCtx, plain: boolean): THREE.Material {
  const c = ctx.style.palette.interior;
  return ctx.kit.std(c, { rough: 0.8, map: plain ? undefined : 'wood', emissive: c, emissiveIntensity: ctx.kit.noEnv ? 0.45 : 0.18 });
}

function plinth(g: THREE.Object3D, ctx: BuildCtx, w: number, d: number, h: number, frontZ: number, stepW: number): void {
  const st = ctx.kit.std(ctx.style.palette.stone, { map: 'stone', repeat: 3 });
  mesh(g, box(w, h, d), st, 0, h / 2, 0);
  const n = Math.max(3, Math.round(h / 0.22));
  for (let i = 0; i < n; i++) {
    const sh = (h / n) * (i + 1);
    mesh(g, box(stepW, sh, 0.4), st, 0, sh / 2, frontZ + (n - i) * 0.4 - 0.2);
  }
  // Nền cao chỉ lên được bằng bậc thềm phía trước
  ctx.nav?.floorRect(0, 0, w / 2, d / 2, h);
  ctx.nav?.ramp(0, frontZ + n * 0.2, stepW / 2 - 0.05, n * 0.2, h, 0);
}

/** Nội thất chung: bàn thờ, tượng, bàn lễ, lư hương, nến, bồ đoàn. */
function furnish(
  g: THREE.Group,
  ctx: BuildCtx,
  smoke: Smoke | null,
  o: { y0: number; backZ: number; frontZ: number; W: number; H: number; statueH: number; sideStatues: boolean; avoid?: [number, number][]; altarSlots?: (az: number) => AltarSlot[]; banners?: boolean },
): Pick<HallInfo, 'altar' | 'inside' | 'burner' | 'offering' | 'interior' | 'donateSlot' | 'overview' | 'sideAltars'> {
  const { kit, style } = ctx;
  const P = style.palette;
  const low = ctx.lod === 'low';
  const interior = group(g, 0, 0, 0);
  const red = kit.std(0x8e1a14, { rough: 0.55 });
  const gold = kit.gold(P.gold, 0.35);
  const az = o.backZ + 1.6;
  ctx.nav?.rect(0, az - 0.1, (o.W * 0.55) / 2, 1.5);
  // Bàn thờ nhiều cấp
  mesh(interior, box(o.W * 0.55, 0.7, 2.8), red, 0, o.y0 + 0.35, az);
  mesh(interior, box(o.W * 0.55 + 0.05, 0.08, 2.85), gold, 0, o.y0 + 0.72, az);
  mesh(interior, box(o.W * 0.38, 0.6, 2), red, 0, o.y0 + 1.0, az - 0.3);
  mesh(interior, box(o.W * 0.38 + 0.05, 0.08, 2.05), gold, 0, o.y0 + 1.32, az - 0.3);
  const statueY = o.y0 + 1.36;
  // tượng chính là tâm điểm (camera nhìn cận khi dâng lễ, tụng kinh) ⇒ luôn điêu khắc mịn, kể cả máy yếu
  if (!low) addBuddha(interior, { ...ctx, lite: false }, style.statue, o.statueH, 0, statueY, az - 0.3);
  if (!low && o.sideStatues) {
    for (const s of [-1, 1]) addBuddha(interior, ctx, style.statue, o.statueH * 0.6, s * o.W * 0.27, o.y0 + 0.74, az + 0.2);
  }
  if (!low && ctx.nav) dressAltar(interior, ctx, o, az);
  // Bàn lễ + lư hương + nến
  const tz = az + 2.6;
  ctx.nav?.rect(0, tz, 1.65, 0.65);
  mesh(interior, box(3.2, 1.0, 1.2), red, 0, o.y0 + 0.5, tz);
  // Thảm lễ trước bàn (mỏng, đi lên được) + chỗ đứng lễ / dâng hương
  mesh(interior, box(2.6, 0.02, 1.2), kit.std(0x9a1f18, { rough: 1 }), 0, o.y0 + 0.01, tz + 1.5, { shadow: false });
  ctx.nav?.spot({ kind: 'offer', x: 0, z: tz + 1.45, yaw: Math.PI });
  for (const sx of [-0.9, 0.9]) ctx.nav?.spot({ kind: 'pray', x: sx, z: tz + 1.45, yaw: Math.PI });
  // Thùng phước sương bên phải bàn lễ
  const dx = Math.min(o.W * 0.3, 3.2);
  const donateSlot = addDonationBox(interior, ctx, dx, o.y0, tz);
  ctx.nav?.rect(dx, tz, 0.45, 0.35);
  ctx.nav?.spot({ kind: 'donate', x: dx, z: tz + 0.95, yaw: Math.PI });
  mesh(interior, box(3.3, 0.06, 1.3), gold, 0, o.y0 + 1.03, tz);
  const burner = low ? undefined : addIncenseBurner(interior, ctx, smoke, 0, o.y0 + 1.06, tz, 0.72); // nhỏ vừa: không che nửa dưới tượng
  // Đèn rọi tượng (ưu tiên số 1 trong ngân sách đèn, kể cả máy yếu): chiếu từ trên – phía trước xuống mặt và thân tượng
  // ⇒ khối mặt, nếp y, bàn tay nổi rõ thay vì một mảng vàng phẳng. Nến chỉ có đèn khi còn ngân sách.
  if (ctx.lightBudget > 0) {
    ctx.lightBudget--;
    const key = new THREE.SpotLight(0xffe2b0, 34, o.H * 4.5, 0.42, 0.7, 1.3);
    key.position.set(0.8, o.y0 + o.H * 0.95, az + 4.2);
    key.target.position.set(0, o.y0 + 1.1 + o.statueH * 0.6, az);
    interior.add(key, key.target);
    // luồng sáng + bụi trầm lơ lửng: điện thờ có chiều sâu và "thở", tượng như được ánh sáng thật rọi
    if (ctx.nav) addLightShaft(interior, ctx, key.position.clone().lerp(key.target.position, 0.12), key.target.position.clone().setY(o.y0 + 1.36), o.statueH * 0.62, { motes: ctx.lite ? 45 : 80 });
  }
  if (!low) {
    addCandle(interior, ctx, -1.2, o.y0 + 1.06, tz, true);
    addCandle(interior, ctx, 1.2, o.y0 + 1.06, tz, true);
  }
  // Bồ đoàn: chừa lối giữa rộng 2.6m và lối giữa các hàng 1.6m để đi lại không đè lên
  // Sức chứa theo quy mô chùa: am nhỏ vài hàng, đại tự hàng trăm bồ đoàn
  const cap = 2 + style.size * 2;
  const perSide = Math.max(1, Math.min(cap, Math.floor((o.W * 0.42 - 1.3) / 1.3)));
  const rows = Math.max(1, Math.min(cap + 1, Math.floor((o.frontZ - tz - 3.6) / 1.6)));
  const cushions: [number, number][] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < perSide; c++)
      for (const sgn of [-1, 1]) {
        const p: [number, number] = [sgn * (1.3 + c * 1.3), tz + 2.9 + r * 1.6];
        if (!(o.avoid ?? []).some(([ax, az2]) => Math.hypot(ax - p[0], az2 - p[1]) < 1.0)) cushions.push(p); // không đặt trùng cột
      }
  if (!low) addCushions(interior, ctx, cushions, o.y0);
  for (const [cx, cz] of cushions) {
    ctx.nav?.circle(cx, cz, 0.34);
    ctx.nav?.spot({ kind: 'cushion', x: cx, z: cz + 0.8, yaw: Math.PI, snap: { x: cx, z: cz, y: o.y0 + 0.16 } });
  }
  ctx.nav?.spot({ kind: 'entry', x: 0, z: o.frontZ - 1.2, yaw: Math.PI });
  // bản đồ thu nhỏ (không có nav) không dựng bàn thờ phụ vì không nhìn thấy bên trong
  const sideAltars = ctx.nav ? addSideAltars(interior, ctx, o, o.altarSlots ? o.altarSlots(az) : rectSlots(o, az)) : [];
  const depth = o.frontZ - o.backZ;
  return {
    sideAltars,
    // Toàn điện: đứng hẳn vào trong (khoảng 3/4 lòng điện), cao ngang xà, nhìn về bàn thờ ⇒
    // bàn Phật, hai bàn thờ phụ, hàng cột và bồ đoàn lấp kín khung hình (không thấy tường / nền trống)
    overview: {
      pos: new THREE.Vector3(0, o.y0 + Math.min(3.4, o.H * 0.72), o.backZ + depth * 0.8),
      target: new THREE.Vector3(0, o.y0 + 1.5, az + 0.6),
    },
    interior,
    burner,
    altar: new THREE.Vector3(0, statueY + o.statueH * 0.6, az - 0.3),
    inside: new THREE.Vector3(0, o.y0 + 1.75, Math.min(o.frontZ - 1.2, tz + 7)),
    offering: new THREE.Vector3(0, o.y0 + 1.06, tz),
    donateSlot,
  };
}

/**
 * Bàn Phật không còn là khối gỗ trơn: bình sen, mâm ngũ quả trên cấp dưới (như chùa thật),
 * đôi phướn lụa thêu chữ treo hai bên tượng. Chỉ dựng khi có người đi lại (cảnh đầy đủ, không phải bản đồ thu nhỏ).
 */
function dressAltar(interior: THREE.Group, ctx: BuildCtx, o: { y0: number; W: number; H: number; statueH: number; banners?: boolean }, az: number): void {
  const { kit } = ctx;
  const ly = o.y0 + 0.76; // mặt cấp dưới
  const fz = az + 1.05; // dải trước cấp dưới (cấp trên dừng ở az + 0.7)
  const hw = (o.W * 0.55) / 2;
  // không đặt đèn ở giữa: quầng lửa của đèn che toà sen và chân tượng khi nhìn thẳng
  const put = (id: string, kind: 'flower' | 'fruit', color: number, x: number, s: number) => {
    const it = buildOffering(kit, id, kind, color);
    it.userData.dynamic = false; // đồ tĩnh ⇒ gộp vào lô vẽ chung
    it.position.set(x, ly, fz);
    it.scale.setScalar(s);
    interior.add(it);
  };
  for (const k of [-1, 1]) {
    put('hoa-sen', 'flower', 0xf2a6b8, k * hw * 0.62, 1.35);
    put('mam-ngu-qua', 'fruit', 0xff8c1a, k * hw * 0.3, 1.0);
  }
  if (o.banners === false) return;
  // Phướn: treo từ xà xuống, phía sau và hai bên tượng chính; thân hơi gợn sóng như lụa
  const len = Math.min(o.H * 0.5, 3.2);
  const bw = 0.62;
  const geo = kit.track(new THREE.PlaneGeometry(bw, len, 1, 10));
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const t = 0.5 - pos.getY(i) / len; // 0 đầu phướn → 1 đuôi
    pos.setZ(i, Math.sin(t * 5.2) * 0.05 * t);
  }
  geo.computeVertexNormals();
  const rod = kit.gold(ctx.style.palette.gold, 0.35);
  const words = [['PHẬT', 'PHÁP', 'VÔ', 'BIÊN'], ['TỪ', 'BI', 'HỶ', 'XẢ']];
  const bx = Math.min(o.W * 0.19 + 0.55, hw - 0.3);
  const by = o.y0 + o.H - 0.35 - len / 2;
  const bz = az - 1.0;
  [-1, 1].forEach((k, i) => {
    mesh(interior, geo, kit.textBanner(words[i]), k * bx, by, bz, { shadow: false });
    mesh(interior, cyl(0.025, 0.025, bw + 0.16, 6), rod, k * bx, by + len / 2 + 0.03, bz, { rz: Math.PI / 2, shadow: false });
  });
}

/** Chỗ đặt 1 bàn thờ phụ (toạ độ nội bộ chánh điện; `ry` = hướng mặt bàn, 0 = quay ra cửa +z). */
export interface AltarSlot {
  x: number;
  z: number;
  ry: number;
  /** Bề ngang bàn. */
  w: number;
}

/** Chỗ bàn thờ phụ mặc định cho chánh điện chữ nhật: hai góc sau, khi khoảng giữa bàn thờ chính và tường đủ rộng. */
function rectSlots(o: { W: number; avoid?: [number, number][] }, az: number): AltarSlot[] {
  const mainHalf = (o.W * 0.55) / 2;
  const room = o.W / 2 - 0.3 - mainHalf; // bề ngang còn trống mỗi bên
  if (room < 2.4) return [];
  const w = Math.min(2.4, room - 0.4);
  return [-1, 1].map((sx) => ({ x: sx * (mainHalf + 0.3 + room / 2), z: az, ry: 0, w }));
}

/**
 * Hai bàn thờ phụ: Quan Thế Âm (chỗ thứ nhất) và Địa Tạng (chỗ thứ hai), biển song ngữ, nến, chỗ đứng lễ.
 * Chỗ nào trùng cột (`avoid`) thì bỏ qua — không đặt chồng lên đồ khác.
 */
function addSideAltars(interior: THREE.Group, ctx: BuildCtx, o: { y0: number; H: number; avoid?: [number, number][] }, slots: AltarSlot[]): SideAltar[] {
  const { kit } = ctx;
  const red = kit.std(0x8e1a14, { rough: 0.55 });
  const gold = kit.gold(ctx.style.palette.gold, 0.35);
  const statueH = Math.min(o.H * 0.42, 3.2);
  const out: SideAltar[] = [];
  const defs = [
    { kind: 'guanyin' as const, han: '觀世音菩薩', vi: 'Quan Thế Âm Bồ Tát' },
    { kind: 'ksitigarbha' as const, han: '地藏王菩薩', vi: 'Địa Tạng Vương Bồ Tát' },
  ];
  defs.forEach((d, i) => {
    const sl = slots[i];
    if (!sl) return;
    const tw = sl.w;
    if ((o.avoid ?? []).some(([ax, az2]) => Math.hypot(ax - sl.x, az2 - sl.z) < tw / 2 + 0.6)) return;
    // toạ độ cục bộ của bàn (x ngang, z hướng ra trước mặt bàn) → toạ độ chánh điện
    const c = Math.cos(sl.ry);
    const sn = Math.sin(sl.ry);
    const at = (lx: number, lz: number) => ({ x: sl.x + lx * c + lz * sn, z: sl.z - lx * sn + lz * c });
    const g = group(interior, sl.x, 0, sl.z, sl.ry);
    mesh(g, box(tw, 0.9, 1.4), red, 0, o.y0 + 0.45, 0);
    mesh(g, box(tw + 0.05, 0.07, 1.45), gold, 0, o.y0 + 0.92, 0);
    const sy = o.y0 + 0.95;
    if (d.kind === 'guanyin') addGuanyin(g, ctx, statueH, 0, sy, -0.2);
    else addKsitigarbha(g, ctx, statueH, 0, sy, -0.2);
    mesh(g, new THREE.PlaneGeometry(tw * 0.9, 0.24), kit.textPlaque(d.han, '#f4d27a', '#7a1414', 512, 96), 0, o.y0 + 0.66, 0.71, { shadow: false });
    mesh(g, new THREE.PlaneGeometry(tw * 0.9, 0.2), kit.textPlaque(d.vi, '#f4d27a', '#5a1010', 768, 96), 0, o.y0 + 0.38, 0.71, { shadow: false });
    if (ctx.lod !== 'low') for (const k of [-1, 1]) addCandle(g, ctx, k * (tw / 2 - 0.25), sy, 0.4, false);
    ctx.nav?.rect(sl.x, sl.z, tw / 2, 0.7, sl.ry);
    const spot = at(0, 1.5);
    ctx.nav?.spot({ kind: 'pray', x: spot.x, z: spot.z, yaw: sl.ry + Math.PI });
    const face = at(0, -0.2);
    const eye = at(0, 4.2);
    out.push({
      kind: d.kind,
      face: new THREE.Vector3(face.x, sy + statueH * 0.9, face.z),
      // đứng lùi về phía giữa điện một chút để thấy cả bàn
      eye: new THREE.Vector3(eye.x * 0.7, o.y0 + 1.7, eye.z),
    });
  });
  return out;
}

// ───────────────────────── Chánh điện mái cong (Bắc tông, Trúc Lâm) ─────────────────────────

function pagodaHall(g: THREE.Group, ctx: BuildCtx, smoke: Smoke | null): HallInfo {
  const doors: HallDoor[] = [];
  const { kit, style } = ctx;
  const P = style.palette;
  const low = ctx.lod === 'low';
  const zen = style.key === 'truc-lam';
  // Quy mô theo độ lớn chùa: am ~11×13 m, trung tự ~20×18 m, đại tự ~30×23 m
  const bay = 3.4 + style.size * 0.3;
  const W = style.bays * bay;
  const D = 8 + style.size * 5;
  const H = 4.4 + style.size * 0.7;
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
      ctx.nav?.circle(cx, cz, 0.28);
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
  ctx.nav?.rect(0, -D / 2, W / 2, 0.15);
  for (const s of [-1, 1]) ctx.nav?.rect(s * W / 2, 0, 0.15, D / 2);
  const open = style.bays >= 5 ? 3 : 1;
  for (let i = 0; i < style.bays; i++) {
    const cx = -W / 2 + (i + 0.5) * bay;
    const centerIdx = Math.abs(i - (style.bays - 1) / 2) < open / 2;
    if (centerIdx) {
      mesh(g, box(bay - 0.4, 0.5, 0.2), panel, cx, y0 + H - 0.25, D / 2); // khung trên cửa
      addDoor(g, ctx, doors, cx, y0, D / 2, bay - 0.4, H - 0.5);
    } else {
      mesh(g, box(bay - 0.4, H - 0.2, 0.16), panel, cx, y0 + (H - 0.2) / 2, D / 2);
      ctx.nav?.rect(cx, D / 2, bay / 2, 0.1);
    }
  }
  // Trần + xà
  mesh(g, box(W, 0.18, D), ceilingMat(ctx, low), 0, y0 + H + 0.05, 0);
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

  const avoid: [number, number][] = [];
  for (let i = 0; i <= style.bays; i++) for (const cz of [-D / 6, D / 6]) avoid.push([-W / 2 + i * bay, cz]);
  const f = furnish(g, ctx, smoke, { y0, backZ: -D / 2, frontZ: D / 2, W, H, statueH: H * 0.55, sideStatues: style.size >= 2, avoid });
  // Hoành phi trong điện, trên tượng chính (chữ Hán như chùa Việt)
  if (!low && ctx.nav) {
    const pw = Math.min(W * 0.22, 3.2);
    mesh(f.interior, box(pw + 0.16, 0.74, 0.08), gold, 0, y0 + H - 0.5, -D / 2 + 0.2, { shadow: false });
    mesh(f.interior, new THREE.PlaneGeometry(pw, 0.62), kit.textPlaque('大雄寶殿', zen ? '#f0d9a8' : '#f4d27a', zen ? '#3b2716' : '#6e1210', 768, 160), 0, y0 + H - 0.5, -D / 2 + 0.245, { shadow: false });
  }
  let bell: Bell | undefined;
  bell = addBell(f.interior, ctx, -W / 2 + 1.6, y0, D / 2 - 1.8, 0.75, Math.PI / 2);
  if (!low) addDrum(f.interior, ctx, W / 2 - 1.6, y0, D / 2 - 1.8, 0.8, Math.PI / 2);
  ctx.nav?.rect(-W / 2 + 1.6, D / 2 - 1.8, 0.2, 0.75);
  ctx.nav?.rect(W / 2 - 1.6, D / 2 - 1.8, 0.55, 0.7);
  return { ...f, bell, doors, width: W + 3.5, depth: D + ver * 2 + 2, front: D / 2 + ver + 1 + 1.6 };
}

// ───────────────────────── Chánh điện Khmer (Nam tông) ─────────────────────────

function khmerHall(g: THREE.Group, ctx: BuildCtx, smoke: Smoke | null): HallInfo {
  const doors: HallDoor[] = [];
  const { kit, style } = ctx;
  const P = style.palette;
  const low = ctx.lod === 'low';
  // Quy mô: ~11×17 m (am) → ~19×29 m (đại tự)
  const W = 7 + style.size * 4;
  const D = W * 1.55;
  const H = 5 + style.size * 0.7;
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
      ctx.nav?.rect(s * 2.4, (zTop + zBot) / 2 + 0.3, 0.2, (zBot - zTop) / 2 + 0.6);
      // đầu rắn thần 5 đầu xoè
      for (let k = -2; k <= 2; k++) mesh(g, sph(0.2, 8, 6), gold, s * 2.4 + k * 0.18, 1.45 + (2 - Math.abs(k)) * 0.12, zBot + 0.6, { s: [0.8, 1.2, 1] });
    }
  }

  // Hàng cột hiên vuông bao quanh
  const pil = kit.std(P.column, { rough: 0.6 });
  const step = 2.6;
  const ox = W / 2 + 1.4;
  const oz = D / 2 + 1.4;
  const pillar = (px: number, pz: number) => {
    if (pz > 0 && Math.abs(px) < 2.2) return; // chừa lối vào trước cửa chính
    mesh(g, box(0.45, H, 0.45), pil, px, y0 + H / 2, pz);
    if (!low) mesh(g, box(0.6, 0.35, 0.6), gold, px, y0 + H - 0.2, pz);
    ctx.nav?.rect(px, pz, 0.23, 0.23);
  };
  const nx = Math.max(2, Math.round((2 * ox) / step));
  const nz = Math.max(2, Math.round((2 * oz) / step));
  for (let i = 0; i <= nx; i++) for (const pz of [-oz, oz]) pillar(-ox + (i * 2 * ox) / nx, pz);
  for (let i = 1; i < nz; i++) for (const px of [-ox, ox]) pillar(px, -oz + (i * 2 * oz) / nz);

  // Tường bao + cửa chính + cửa sổ
  const wall = kit.std(P.wall, { map: low ? undefined : 'plaster', repeat: 2 });
  const dw = 2.4;
  mesh(g, box(W, H, 0.3), wall, 0, y0 + H / 2, -D / 2);
  for (const s of [-1, 1]) {
    mesh(g, box(0.3, H, D), wall, s * W / 2, y0 + H / 2, 0);
    mesh(g, box((W - dw) / 2, H, 0.3), wall, s * (dw / 2 + (W - dw) / 4), y0 + H / 2, D / 2);
  }
  mesh(g, box(dw, H - 3.4, 0.3), wall, 0, y0 + 3.4 + (H - 3.4) / 2, D / 2);
  ctx.nav?.rect(0, -D / 2, W / 2, 0.15);
  for (const s of [-1, 1]) {
    ctx.nav?.rect(s * W / 2, 0, 0.15, D / 2);
    ctx.nav?.rect(s * (dw / 2 + (W - dw) / 4), D / 2, (W - dw) / 4, 0.15);
  }
  // khung cửa vàng (2 trụ + mi cửa) — không bịt lối vào
  for (const s of [-1, 1]) mesh(g, box(0.25, 3.6, 0.16), gold, s * (dw / 2 + 0.12), y0 + 1.8, D / 2 + 0.12);
  mesh(g, box(dw + 0.5, 0.3, 0.16), gold, 0, y0 + 3.5, D / 2 + 0.12);
  addDoor(g, ctx, doors, 0, y0, D / 2, dw, 3.35);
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
  // Trần + tranh tường
  mesh(g, box(W - 0.2, 0.2, D - 0.2), ceilingMat(ctx, true), 0, y0 + H - 0.1, 0);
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

  const f = furnish(g, ctx, smoke, { y0, backZ: -D / 2, frontZ: D / 2, W, H, statueH: H * 0.6, sideStatues: style.size >= 2, banners: false });
  // Chuông đồng treo góc trước trái (thỉnh chuông trong chánh điện)
  const bell = addBell(f.interior, ctx, -W / 2 + 1.4, y0, D / 2 - 2, 0.7, Math.PI / 2);
  ctx.nav?.rect(-W / 2 + 1.4, D / 2 - 2, 0.2, 0.7);
  return { ...f, bell, doors, width: W + 5, depth: D + 5, front: D / 2 + 2.5 + Math.round(y0 / 0.22) * 0.4 };
}

// ───────────────────────── Chánh điện bát giác (Khất sĩ) ─────────────────────────

function octagonHall(g: THREE.Group, ctx: BuildCtx, smoke: Smoke | null): HallInfo {
  const doors: HallDoor[] = [];
  const { kit, style } = ctx;
  const P = style.palette;
  const low = ctx.lod === 'low';
  const Rr = 4.5 + style.size * 2.8; // bán kính tới đỉnh bát giác: ~7 m (am) → ~13 m (đại tự)
  const H = 4.4 + style.size * 0.6;
  const y0 = 1.1;
  const sides = 8;
  const rot = Math.PI / sides;
  const apo = Rr * Math.cos(Math.PI / sides);
  const sideLen = 2 * Rr * Math.sin(Math.PI / sides);
  const st = kit.std(P.stone, { map: 'stone', repeat: 4 });

  mesh(g, cyl(Rr + 2.3, Rr + 2.6, y0, sides), st, 0, y0 / 2, 0, { ry: rot });
  ctx.nav?.floorCircle(0, 0, (Rr + 2.3) * Math.cos(Math.PI / sides), y0); // bán kính nội tiếp: không "đứng trên không" ở mép
  ctx.nav?.ramp(0, apo + 2.4 + 0.75, 1.95, 1.25, y0, 0);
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
    ctx.nav?.circle(Math.cos(va) * Rr, Math.sin(va) * Rr, 0.3);
    ctx.nav?.circle(Math.cos(va) * (Rr + 1.8), Math.sin(va) * (Rr + 1.8), 0.22);
    // hàng cột hiên ngoài
    mesh(g, cyl(0.2, 0.22, H - 0.4, low ? 6 : 10), colMat, Math.cos(va) * (Rr + 1.8), y0 + (H - 0.4) / 2, Math.sin(va) * (Rr + 1.8));
    const ma = (i + 0.5) / sides * Math.PI * 2 + rot; // giữa cạnh i
    const isFront = Math.abs(Math.sin(ma) - 1) < 1e-3;
    const px = Math.cos(ma) * apo;
    const pz = Math.sin(ma) * apo;
    const ry = -ma + Math.PI / 2;
    if (isFront) {
      mesh(g, box(sideLen - 0.4, 0.7, 0.25), wall, px, y0 + H - 0.35, pz, { ry });
      addDoor(g, ctx, doors, px, y0, pz, sideLen - 0.45, H - 0.72);
      mesh(g, box(sideLen - 0.2, 0.12, 0.3), gold, px, y0 + H - 0.75, pz, { ry });
    } else {
      mesh(g, box(sideLen - 0.3, H, 0.28), wall, px, y0 + H / 2, pz, { ry });
      ctx.nav?.rect(px, pz, sideLen / 2, 0.14, ry);
      if (!low) {
        mesh(g, box(1.0, 1.6, 0.32), kit.std(0x4a2c14), px, y0 + H * 0.5, pz, { ry });
        mesh(g, box(1.25, 1.85, 0.3), gold, px, y0 + H * 0.5, pz, { ry });
      }
    }
  }
  mesh(g, cyl(Rr, Rr, 0.18, sides), ceilingMat(ctx, low), 0, y0 + H + 0.05, 0, { ry: rot });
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

  // Bàn thờ phụ áp hai cạnh chéo phía sau, quay vào giữa điện
  const diagSlots = (): AltarSlot[] =>
    [Math.PI * 1.25, Math.PI * 1.75].map((a) => {
      const d = apo - 0.9;
      return { x: Math.cos(a) * d, z: Math.sin(a) * d, ry: Math.atan2(-Math.cos(a), -Math.sin(a)), w: Math.min(2.4, sideLen - 0.8) };
    });
  const f = furnish(g, ctx, smoke, { y0, backZ: -apo, frontZ: apo, W: apo * 1.3, H, statueH: H * 0.55, sideStatues: style.size >= 2, altarSlots: diagSlots });
  let bell: Bell | undefined;
  bell = addBell(f.interior, ctx, -apo * 0.72, y0, apo * 0.2, 0.7, Math.PI / 2);
  ctx.nav?.rect(-apo * 0.72, apo * 0.2, 0.2, 0.7);
  return { ...f, bell, doors, width: (Rr + 2.6) * 2, depth: (Rr + 2.6) * 2, front: apo + 2.4 + 2 };
}

// ───────────────────────── Tu viện Himalaya (Kim Cang thừa) ─────────────────────────

function tibetanHall(g: THREE.Group, ctx: BuildCtx, smoke: Smoke | null): HallInfo {
  const doors: HallDoor[] = [];
  const { kit, style } = ctx;
  const P = style.palette;
  const low = ctx.lod === 'low';
  // Quy mô: ~14×12 m (am) → ~22×20 m (đại tự)
  const W = 10 + style.size * 4;
  const D = 8 + style.size * 4;
  const H = 5 + style.size * 1.8;
  const y0 = 0.7;
  const t = 0.7; // tường dày kiểu tu viện Himalaya
  const dw = 2.4;
  const dh = 2.9;
  plinth(g, ctx, W + 6, D + 6, y0, D / 2 + 3, 6);

  const white = kit.std(P.wall, { map: low ? undefined : 'plaster', repeat: 3, rough: 0.9 });
  const maroon = kit.std(P.roofEdge, { rough: 0.9 });
  const gold = kit.gold(P.gold, 0.3);
  // Tường: sau, 2 bên, mặt tiền chừa cửa chính (đi vào được thật)
  mesh(g, box(W, H, t), white, 0, y0 + H / 2, -D / 2 + t / 2);
  for (const s of [-1, 1]) {
    mesh(g, box(t, H, D), white, s * (W / 2 - t / 2), y0 + H / 2, 0);
    mesh(g, box((W - dw) / 2, H, t), white, s * (dw / 2 + (W - dw) / 4), y0 + H / 2, D / 2 - t / 2);
    ctx.nav?.rect(s * (W / 2 - t / 2), 0, t / 2, D / 2);
    ctx.nav?.rect(s * (dw / 2 + (W - dw) / 4), D / 2 - t / 2, (W - dw) / 4, t / 2);
  }
  mesh(g, box(dw, H - dh, t), white, 0, y0 + dh + (H - dh) / 2, D / 2 - t / 2);
  addDoor(g, ctx, doors, 0, y0, D / 2 - t / 2, dw, dh);
  ctx.nav?.rect(0, -D / 2 + t / 2, W / 2, t / 2);
  mesh(g, box(W + 0.3, 1.1, D + 0.3), maroon, 0, y0 + H - 0.5, 0);
  mesh(g, box(W + 0.5, 0.2, D + 0.5), kit.std(0x1e1a18), 0, y0 + H + 0.1, 0);
  mesh(g, box(W - 2 * t, 0.2, D - 2 * t), ceilingMat(ctx, true), 0, y0 + H - 1.15, 0);
  mesh(g, box(W - 2 * t, 0.04, D - 2 * t), kit.std(P.floor, { map: 'wood', repeat: 6 }), 0, y0 + 0.02, 0);
  // Cửa sổ hình thang (khung đen, mi đỏ)
  if (!low) {
    const dark = kit.std(P.trim, { rough: 0.8 });
    const floors = Math.max(1, Math.floor((H - 1.4) / 2.2));
    const n = Math.floor(W / 2.3);
    for (let f = 0; f < floors; f++) {
      const wy = y0 + 1.6 + f * 2.2 + (f === 0 ? 0.6 : 0);
      for (let k = 0; k < n; k++) {
        const wx = -W / 2 + 1.4 + k * ((W - 2.8) / Math.max(1, n - 1));
        if (f === 0 && Math.abs(wx) < 2.6) continue;
        mesh(g, box(0.85, 1.2, 0.12), dark, wx, wy, D / 2 + 0.06);
        mesh(g, box(1.2, 0.16, 0.25), maroon, wx, wy + 0.72, D / 2 + 0.06);
      }
    }
  }
  // Tiền sảnh cột đỏ + rèm + cửa mở
  const col = kit.std(P.column, { rough: 0.5 });
  for (const x of [-2.2, -1.0, 1.0, 2.2]) {
    mesh(g, box(0.4, 3.4, 0.4), col, x, y0 + 1.7, D / 2 + 1.2);
    ctx.nav?.rect(x, D / 2 + 1.2, 0.2, 0.2);
  }
  mesh(g, box(5.4, 0.45, 1.9), maroon, 0, y0 + 3.6, D / 2 + 0.75);
  mesh(g, box(3.4, 0.6, 0.1), kit.std(0xe8b23a, { rough: 0.9 }), 0, y0 + dh + 0.1, D / 2 + 0.06);
  for (const s of [-1, 1]) mesh(g, box(1.15, dh - 0.1, 0.08), kit.std(0x7a1212, { rough: 0.6 }), s * (dw / 2 + 0.6), y0 + (dh - 0.1) / 2, D / 2 - t - 0.05);
  if (!low) {
    // cột đỏ quấn phướn trong điện + tranh thangka
    for (const cx of [-W * 0.25, W * 0.25]) for (const cz of [-D * 0.1, D * 0.2]) {
      mesh(g, cyl(0.25, 0.25, H - 1.2, 10), col, cx, y0 + (H - 1.2) / 2, cz);
      [0x2d6bd1, 0xf2c230, 0x2da34f].forEach((c, i) => mesh(g, cyl(0.3, 0.3, 0.35, 10), kit.std(c, { rough: 1 }), cx, y0 + H - 2.2 - i * 0.4, cz));
    }
    [0x7a2a14, 0x1f4a7a, 0x6a2a6a, 0x2a6a4a].forEach((c, i) => {
      const tx = (i - 1.5) * (W * 0.2);
      if (Math.abs(tx) < 2) return;
      mesh(g, box(1.6, 2.4, 0.04), kit.std(c, { rough: 0.9 }), tx, y0 + H * 0.45, -D / 2 + t + 0.03, { shadow: false });
    });
  }
  const avoid: [number, number][] = [];
  for (const cx of [-W * 0.25, W * 0.25]) for (const cz of [-D * 0.1, D * 0.2]) {
    ctx.nav?.circle(cx, cz, 0.3);
    avoid.push([cx, cz]);
  }

  // Điện mái vàng trên nóc + tràng phan + Pháp luân
  const ty = y0 + H + 0.2;
  const pw = W * 0.38;
  const pd = D * 0.45;
  mesh(g, box(pw, 1.8, pd), maroon, 0, ty + 0.9, -D * 0.1);
  addHipRoof(g, ctx, {
    hw: pw / 2 + 1.0, hd: pd / 2 + 0.9, rise: style.roof.rise, upturn: style.roof.upturn, flare: style.roof.flare, concave: style.roof.concave,
    y: ty + 1.8, ornament: 'lotus', metal: true, color: P.roof, edgeColor: P.gold, hornScale: 0.6,
  });
  const vb = (x: number, z: number) => {
    mesh(g, cyl(0.28, 0.22, 1.1, 10), gold, x, ty + 0.55, z);
    mesh(g, sph(0.15, 8, 6), gold, x, ty + 1.2, z);
  };
  vb(-W / 2 + 0.5, D / 2 - 0.5);
  vb(W / 2 - 0.5, D / 2 - 0.5);
  if (style.size >= 2) {
    vb(-W / 2 + 0.5, -D / 2 + 0.5);
    vb(W / 2 - 0.5, -D / 2 + 0.5);
  }
  const wz = D / 2 - 0.2;
  mesh(g, new THREE.TorusGeometry(0.55, 0.08, 8, low ? 12 : 28), gold, 0, ty + 0.85, wz);
  if (!low) {
    for (let k = 0; k < 8; k++) mesh(g, box(0.05, 1.0, 0.05), gold, 0, ty + 0.85, wz, { rz: (k / 8) * Math.PI });
    for (const s of [-1, 1]) mesh(g, sph(0.28, 8, 6), gold, s * 0.95, ty + 0.3, wz, { s: [1.3, 0.8, 0.7] });
  }

  const inner = D / 2 - t;
  const f = furnish(g, ctx, smoke, { y0, backZ: -inner, frontZ: inner, W: W - 2 * t, H: H - 1.2, statueH: Math.min(H * 0.5, 4.2), sideStatues: style.size >= 2, avoid, banners: false });
  // Chuông đồng góc trước trái
  const bell = addBell(f.interior, ctx, -W / 2 + t + 1.4, y0, D / 2 - t - 1.8, 0.7, Math.PI / 2);
  ctx.nav?.rect(-W / 2 + t + 1.4, D / 2 - t - 1.8, 0.2, 0.7);
  return { ...f, bell, doors, width: W + 6, depth: D + 6, front: D / 2 + 3 + 1.2 };
}
