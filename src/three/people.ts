import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Agent } from '../sim/agents';
import { poseJoints, blendJoints, type Joints } from '../sim/pose';
import { lookOf, type Avatar } from '../sim/avatar';
import { byId } from '../data/catalog';
import type { Kit } from './kit';

/** Lớp hiển thị người — có 2 bản: dựng bằng code (mặc định) và GLB (khi cấu hình model thật). */
export interface PeopleView {
  setLook(id: string, a: Avatar): void;
  remove(id: string): void;
  update(agents: Agent[], t: number): void;
  dispose(): void;
}

type Slot = 'skin' | 'top' | 'bottom' | 'robe' | 'shoes' | 'hair' | 'eyes' | 'beads' | 'bracelet';
type Bind =
  | 'pelvis' | 'torsoM' | 'torsoF' | 'neck' | 'head' | 'eyes' | 'brows'
  | 'hairShort' | 'hairBun' | 'hairLong' | 'robe' | 'beads'
  | 'upperArm' | 'foreArm' | 'hand' | 'thigh' | 'shin' | 'foot' | 'bracelet';

interface PartDef {
  bind: Bind;
  slot: Slot;
  paired: boolean;
  geo: () => THREE.BufferGeometry;
  double?: boolean;
}

// ───── Hình học bộ phận (gốc = khớp; đơn vị mét, người 1.7m) ─────
const S = (r: number, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
  g.scale(sx, sy, sz);
  g.translate(x, y, z);
  return g;
};
const merge = (gs: THREE.BufferGeometry[]) => {
  const clean = gs.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k);
    return n;
  });
  return mergeGeometries(clean, false)!;
};
const capsule = (r: number, len: number) => {
  const g = new THREE.CapsuleGeometry(r, len, 4, 10);
  g.translate(0, -(len / 2 + r * 0.6), 0); // đầu trên nằm ở khớp
  return g;
};
const lathe = (pts: [number, number][], seg = 18) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

const torsoProfile: [number, number][] = [[0.0, -0.02], [0.15, 0], [0.155, 0.1], [0.148, 0.24], [0.185, 0.4], [0.16, 0.47], [0.075, 0.52], [0, 0.53]];

const PARTS: PartDef[] = [
  { bind: 'pelvis', slot: 'bottom', paired: false, geo: () => at(S(1, 14, 10), 0, 0, 0, 0.17, 0.12, 0.115) },
  { bind: 'torsoM', slot: 'top', paired: false, geo: () => at(lathe(torsoProfile), 0, 0, 0, 1, 1, 0.64) },
  { bind: 'torsoF', slot: 'top', paired: false, geo: () => merge([at(lathe(torsoProfile), 0, 0, 0, 0.92, 1, 0.62), at(S(0.068, 10, 8), 0.065, 0.33, 0.07), at(S(0.068, 10, 8), -0.065, 0.33, 0.07)]) },
  { bind: 'neck', slot: 'skin', paired: false, geo: () => at(new THREE.CylinderGeometry(0.048, 0.055, 0.12, 10), 0, 0.03, 0) },
  {
    bind: 'head', slot: 'skin', paired: false,
    geo: () => merge([
      at(S(0.105, 20, 16), 0, 0.115, 0.012, 0.92, 1.13, 1.0),
      at(S(0.05, 10, 8), 0, 0.055, 0.045, 1.4, 0.8, 1), // cằm, má
      at(S(0.018, 8, 6), 0, 0.105, 0.115, 1, 1.2, 1.1), // mũi
      at(S(0.022, 8, 6), 0.097, 0.11, 0, 0.5, 1.2, 0.9), // tai
      at(S(0.022, 8, 6), -0.097, 0.11, 0, 0.5, 1.2, 0.9),
    ]),
  },
  { bind: 'eyes', slot: 'eyes', paired: false, geo: () => merge([at(S(0.012, 8, 6), 0.034, 0.128, 0.1), at(S(0.012, 8, 6), -0.034, 0.128, 0.1)]) },
  { bind: 'brows', slot: 'hair', paired: false, geo: () => merge([at(new THREE.BoxGeometry(0.035, 0.007, 0.01), 0.035, 0.152, 0.104), at(new THREE.BoxGeometry(0.035, 0.007, 0.01), -0.035, 0.152, 0.104)]) },
  { bind: 'hairShort', slot: 'hair', paired: false, geo: () => at(new THREE.SphereGeometry(0.112, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), 0, 0.128, 0.0, 0.95, 1.12, 1.03) },
  {
    bind: 'hairBun', slot: 'hair', paired: false,
    geo: () => merge([at(new THREE.SphereGeometry(0.113, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), 0, 0.126, 0, 0.95, 1.12, 1.04), at(S(0.055, 10, 8), 0, 0.17, -0.11)]),
  },
  {
    bind: 'hairLong', slot: 'hair', paired: false,
    geo: () => merge([at(new THREE.SphereGeometry(0.114, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), 0, 0.124, 0, 0.96, 1.12, 1.05), at(S(1, 12, 10), 0, 0.0, -0.07, 0.105, 0.2, 0.055)]),
  },
  // Áo tràng: hai vạt trước / sau rủ thẳng tới mắt cá, xẻ hai bên hông (không xoè như váy)
  {
    bind: 'robe', slot: 'robe', paired: false, double: true,
    geo: () => {
      const prof = [[0.178, 0], [0.19, -0.14], [0.2, -0.45], [0.215, -0.75], [0.225, -0.9]].map(([r, y]) => new THREE.Vector2(r, y));
      const front = new THREE.LatheGeometry(prof, 10, -1.2, 2.4);
      const back = new THREE.LatheGeometry(prof, 10, Math.PI - 1.25, 2.5);
      // phần trên kín quanh hông (đường xẻ bắt đầu từ ngang đùi)
      const top = new THREE.LatheGeometry([[0.178, 0], [0.19, -0.14], [0.196, -0.3]].map(([r, y]) => new THREE.Vector2(r, y)), 18);
      return merge([front, back, top]);
    },
  },
  { bind: 'beads', slot: 'beads', paired: false, geo: () => new THREE.TorusGeometry(0.13, 0.011, 6, 36) },
  // ống tay áo (dài hơn xương một chút để khuỷu không hở khi gập tay)
  { bind: 'upperArm', slot: 'top', paired: true, geo: () => capsule(0.052, 0.24) },
  // ống tay loe dần về cổ tay như tay áo tràng / áo dài, có viền gấu ôm cổ tay (không còn là khúc gỗ tròn)
  {
    bind: 'foreArm', slot: 'top', paired: true,
    geo: () => lathe([[0, 0.045], [0.032, 0.035], [0.047, 0.0], [0.05, -0.06], [0.058, -0.15], [0.07, -0.22], [0.074, -0.245], [0.06, -0.255], [0.034, -0.25]], 14),
  },
  // bàn tay: lòng bàn tay dẹt + các ngón khép thuôn dần (chắp tay nhìn ra hai bàn tay áp nhau)
  {
    bind: 'hand', slot: 'skin', paired: true,
    geo: () => merge([at(S(1, 10, 8), 0, -0.04, 0.004, 0.036, 0.048, 0.019), at(S(1, 10, 8), 0, -0.098, 0.004, 0.031, 0.05, 0.014)]),
  },
  { bind: 'bracelet', slot: 'bracelet', paired: false, geo: () => new THREE.TorusGeometry(0.04, 0.009, 6, 20) },
  { bind: 'thigh', slot: 'bottom', paired: true, geo: () => capsule(0.075, 0.3) },
  { bind: 'shin', slot: 'bottom', paired: true, geo: () => capsule(0.055, 0.32) },
  { bind: 'foot', slot: 'shoes', paired: true, geo: () => merge([at(S(1, 12, 8), 0, -0.035, 0.06, 0.048, 0.034, 0.12), at(S(1, 10, 6), 0, -0.03, -0.035, 0.04, 0.035, 0.05)]) }, // bàn chân bo tròn + gót
];

/** Người dựng bằng code: mỗi bộ phận là 1 InstancedMesh dùng chung cho mọi người ⇒ ~20 draw call cho cả đám đông. */
export function createProceduralPeople(scene: THREE.Scene, kit: Kit, max: number, shadows: boolean): PeopleView {
  const mats: Record<Slot, THREE.Material> = {
    skin: kit.std(0xffffff, { rough: 0.62 }),
    top: kit.std(0xffffff, { rough: 0.85 }),
    bottom: kit.std(0xffffff, { rough: 0.85 }),
    robe: kit.std(0xffffff, { rough: 0.85, side: THREE.DoubleSide }),
    shoes: kit.std(0xffffff, { rough: 0.7 }),
    hair: kit.std(0xffffff, { rough: 0.55 }),
    eyes: kit.std(0x111111, { rough: 0.2 }),
    beads: kit.std(0xffffff, { rough: 0.35, metal: 0.1 }),
    bracelet: kit.std(0xffffff, { rough: 0.35, metal: 0.1 }),
  };
  const meshes = PARTS.map((p) => {
    const im = new THREE.InstancedMesh(kit.track(p.geo()), mats[p.slot], max * (p.paired ? 2 : 1));
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false; // instance trải khắp sân, bounding mặc định không đúng
    im.castShadow = shadows;
    im.receiveShadow = true;
    im.userData.dynamic = true;
    im.count = 0;
    const c = new THREE.Color(0xffffff);
    for (let i = 0; i < im.instanceMatrix.count; i++) im.setColorAt(i, c);
    scene.add(im);
    return { def: p, im };
  });
  const byBind = Object.fromEntries(meshes.map((m) => [m.def.bind, m.im])) as Record<Bind, THREE.InstancedMesh>;

  const slots = new Map<string, number>();
  const looks = new Map<string, Avatar>();
  const free: number[] = Array.from({ length: max }, (_, i) => max - 1 - i);
  let used = 0;

  const slotOf = (id: string) => {
    let s = slots.get(id);
    if (s === undefined) {
      s = free.pop();
      if (s === undefined) return -1;
      slots.set(id, s);
      used = Math.max(used, s + 1);
    }
    return s;
  };

  const color = new THREE.Color();
  const paint = (id: string) => {
    const s = slotOf(id);
    const a = looks.get(id);
    if (s < 0 || !a) return;
    const L = lookOf(a);
    const shoes = L.shoes === 'bare' ? a.skin : L.shoes;
    const values: Record<Slot, number> = {
      skin: a.skin, top: L.top, bottom: L.bottom, robe: L.robe || L.top, shoes, hair: a.hairColor, eyes: 0x111111,
      beads: a.beads ? byId.get(a.beads)?.color ?? 0xffffff : 0xffffff,
      bracelet: a.bracelet ? byId.get(a.bracelet)?.color ?? 0xffffff : 0xffffff,
    };
    for (const { def, im } of meshes) {
      color.setHex(values[def.slot]);
      if (def.paired) {
        im.setColorAt(s * 2, color);
        im.setColorAt(s * 2 + 1, color);
      } else im.setColorAt(s, color);
      im.instanceColor!.needsUpdate = true;
    }
  };

  // Ma trận dùng lại mỗi khung hình (không cấp phát mới)
  const M = () => new THREE.Matrix4();
  const root = M(), pelvis = M(), spine = M(), neck = M(), head = M(), tmp = M(), out = M();
  const shL = M(), shR = M(), elL = M(), elR = M(), haL = M(), haR = M();
  const hiL = M(), hiR = M(), knL = M(), knR = M(), anL = M(), anR = M();
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const rx = new THREE.Matrix4();
  const rz = new THREE.Matrix4();
  const tr = new THREE.Matrix4();
  const ry = new THREE.Matrix4();
  const joint = (dst: THREE.Matrix4, parent: THREE.Matrix4, x: number, y: number, z: number, pitch = 0, roll = 0, yaw = 0) => {
    tr.makeTranslation(x, y, z);
    dst.multiplyMatrices(parent, tr);
    if (yaw) dst.multiply(ry.makeRotationY(yaw));
    if (roll) dst.multiply(rz.makeRotationZ(roll));
    if (pitch) dst.multiply(rx.makeRotationX(pitch));
    return dst;
  };
  const put = (b: Bind, i: number, m: THREE.Matrix4 | null) => byBind[b].setMatrixAt(i, m ?? ZERO);
  const smooth = new Map<number, { id: string; J: Joints; t: number }>();
  const scratchJ = {} as Joints;

  return {
    setLook(id, a) {
      looks.set(id, a);
      paint(id);
    },
    remove(id) {
      const s = slots.get(id);
      if (s === undefined) return;
      slots.delete(id);
      looks.delete(id);
      free.push(s);
      for (const { def, im } of meshes) {
        if (def.paired) {
          im.setMatrixAt(s * 2, ZERO);
          im.setMatrixAt(s * 2 + 1, ZERO);
        } else im.setMatrixAt(s, ZERO);
        im.instanceMatrix.needsUpdate = true;
      }
    },
    update(agents, t) {
      for (const a of agents) {
        const s = slots.get(a.id);
        const look = looks.get(a.id);
        if (s === undefined || !look) continue;
        const target = poseJoints(a.pose, a.phase, a.poseT, t + s * 1.3, a.carry, scratchJ);
        // tư thế hiển thị đuổi theo tư thế đích (chuyển mượt khi đổi tư thế)
        let sm = smooth.get(s);
        if (!sm || sm.id !== a.id) {
          sm = { id: a.id, J: { ...target }, t };
          smooth.set(s, sm);
        }
        const J = blendJoints(sm.J, target, t - sm.t);
        sm.t = t;
        const fem = look.gender === 'female';
        const L = lookOf(look);
        const k = look.height / 1.7;
        root.makeRotationY(a.yaw);
        root.setPosition(a.x, a.y, a.z);
        root.multiply(tmp.makeScale(k, k, k));

        joint(pelvis, root, 0, J.hipY, J.hipZ, 0, J.sway, -J.twist * 0.4);
        joint(spine, pelvis, 0, 0.06, 0, J.spine, -J.sway * 0.6, J.twist);
        joint(neck, spine, 0, 0.5, 0);
        joint(head, neck, 0, 0.08, 0, J.head);
        const sw = fem ? 0.172 : 0.2;
        joint(shL, spine, sw, 0.44, 0, J.armL, J.armRollL, J.armYawL);
        joint(shR, spine, -sw, 0.44, 0, J.armR, -J.armRollR, -J.armYawR);
        joint(elL, shL, 0, -0.3, 0, J.elbowL);
        joint(elR, shR, 0, -0.3, 0, J.elbowR);
        joint(haL, elL, 0, -0.26, 0, J.wristL);
        joint(haR, elR, 0, -0.26, 0, J.wristR);
        const hw = fem ? 0.1 : 0.095;
        joint(hiL, pelvis, hw, -0.03, 0, J.thighL, J.thighRollL);
        joint(hiR, pelvis, -hw, -0.03, 0, J.thighR, J.thighRollR);
        joint(knL, hiL, 0, -0.43, 0, J.kneeL);
        joint(knR, hiR, 0, -0.43, 0, J.kneeR);
        // bàn chân giữ phẳng so với mặt đất khi đứng/đi
        joint(anL, knL, 0, -0.42, 0, -(J.thighL + J.kneeL) * (a.pose === 'sit' ? 0.2 : 1) + J.ankle);
        joint(anR, knR, 0, -0.42, 0, -(J.thighR + J.kneeR) * (a.pose === 'sit' ? 0.2 : 1) + J.ankle);

        const w = fem ? 1.08 : 1;
        put('pelvis', s, out.multiplyMatrices(pelvis, tmp.makeScale(w, 1, 1)));
        put('torsoM', s, fem ? null : spine);
        put('torsoF', s, fem ? spine : null);
        put('neck', s, neck);
        put('head', s, head);
        put('eyes', s, head);
        put('brows', s, head);
        put('hairShort', s, look.hair === 'short' ? head : null);
        put('hairBun', s, look.hair === 'bun' ? head : null);
        put('hairLong', s, look.hair === 'long' ? head : null);
        if (L.robe && L.robeLen > 0) {
          const kneeling = a.pose === 'kneel' || a.pose === 'chant';
          tmp.makeScale(w * (fem ? 1.02 : 1), L.robeLen * J.robeScale, 0.85 * (a.pose === 'sit' ? 1.6 : kneeling ? 1.08 : 1));
          out.multiplyMatrices(pelvis, tr.makeTranslation(0, 0.1, 0));
          // quỳ / lạy: vạt áo phủ theo đùi (ngả ra trước khi ngồi xuống gót) thay vì thõng thẳng như cái ống
          if (kneeling) out.multiply(rx.makeRotationX((J.thighL + J.thighR) * 0.45));
          out.multiply(tmp);
          put('robe', s, out);
        } else put('robe', s, null);
        if (look.beads) {
          out.copy(spine).multiply(tr.makeTranslation(0, 0.43, 0.03)).multiply(rx.makeRotationX(1.25)).multiply(tmp.makeScale(1, 1.15, 1));
          put('beads', s, out);
        } else put('beads', s, null);
        if (look.bracelet) {
          out.copy(haL).multiply(tr.makeTranslation(0, 0.015, 0)).multiply(rx.makeRotationX(Math.PI / 2));
          put('bracelet', s, out);
        } else put('bracelet', s, null);
        const i0 = s * 2;
        put('upperArm', i0, shL);
        put('upperArm', i0 + 1, shR);
        put('foreArm', i0, elL);
        put('foreArm', i0 + 1, elR);
        put('hand', i0, haL);
        put('hand', i0 + 1, haR);
        put('thigh', i0, hiL);
        put('thigh', i0 + 1, hiR);
        put('shin', i0, knL);
        put('shin', i0 + 1, knR);
        put('foot', i0, anL);
        put('foot', i0 + 1, anR);
      }
      for (const { def, im } of meshes) {
        im.count = used * (def.paired ? 2 : 1);
        im.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      meshes.forEach(({ im }) => scene.remove(im));
    },
  };
}
