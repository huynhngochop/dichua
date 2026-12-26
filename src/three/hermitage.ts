import * as THREE from 'three';
import { box, cone, cyl, group, mesh, type BuildCtx } from './ctx';
import type { EngineHost } from './engine';
import { Kit } from './kit';
import { optimizeStatic } from './optimize';
import { addBell, addIncenseBurner, addLotusPond, addStoneLantern } from './props';
import { addBonsai, addRockery } from './landscape';
import { addHipRoof } from './roofs';
import { addBuddha } from './statue';
import { resolveStyle } from './styles';
import { plantTrees } from './trees';
import { applyDaylight } from './scene/lighting';
import { createRng } from '../lib/rng';
import type { DecorSlot } from '../data/catalog';

/**
 * Am thất của tôi: một khoảnh sân nhỏ với am tranh/ngói, 7 ô bày trí (bàn Phật, lư hương, chuông, hồ sen, cây,
 * đèn đá, góc vườn). Người chơi mua đồ bày bằng Liên Hoa (catalog loại 'decor') và chọn món cho từng ô.
 * Ô trống hiện phiến đá đánh dấu. Đổi món ⇒ dựng lại cả cảnh (nhỏ, ~100 ms) — đơn giản, không rò tài nguyên.
 * Dùng chung web / app như cảnh chùa (không đụng DOM).
 */
export type HermitageLayout = Partial<Record<DecorSlot, string>>;

export const SLOT_LABEL: Record<DecorSlot, string> = {
  altar: 'Bàn Phật',
  censer: 'Lư hương',
  bell: 'Chuông',
  pond: 'Hồ nước',
  tree: 'Cây',
  lamp: 'Đèn',
  garden: 'Góc vườn',
};
export const SLOTS = Object.keys(SLOT_LABEL) as DecorSlot[];

/** Vị trí từng ô trên sân (am ở phía sau, z âm; cổng phía trước, z dương). */
const POS: Record<DecorSlot, [number, number]> = {
  altar: [0, -3.2],
  censer: [0, 0.4],
  bell: [4.2, -1.6],
  pond: [-3.6, 2.2],
  tree: [-4.6, -2.6],
  lamp: [3.4, 2.6],
  garden: [4.6, -4.4],
};

export interface HermitageScene {
  /** Đổi món ở 1 ô (id catalog hoặc null = bỏ trống) — dựng lại cảnh. */
  set(layout: HermitageLayout): void;
  /** Thỉnh chuông (nếu đã có chuông). */
  ringBell(): boolean;
  /** Thắp hương ở lư hương (nếu đã có). */
  lightIncense(): boolean;
  dispose(): void;
}

export function createHermitageScene(engine: EngineHost, sectStyle: string, layout: HermitageLayout, hour?: number): HermitageScene {
  const style = resolveStyle(sectStyle, { name: 'Am thất', size: 1 });
  let kit: Kit | null = null;
  let root: THREE.Group | null = null;
  let bell: { ring(): void } | null = null;
  let censer: { addStick(): void } | null = null;
  let lit = false;

  const build = (lay: HermitageLayout) => {
    teardown();
    const low = engine.quality.tier === 'low';
    kit = new Kit({ noEnv: !engine.scene.environment, cheap: low });
    const ctx: BuildCtx = { kit, rng: createRng('am-that'), lod: low ? 'low' : 'high', style, updaters: [], lightBudget: low ? 1 : 2, lite: low };
    root = new THREE.Group();
    engine.scene.add(root);
    const P = style.palette;
    // nền sân: cỏ + lối đá + tường rào thấp
    mesh(root, new THREE.CircleGeometry(18, low ? 24 : 48), kit.std(P.ground, { rough: 1 }), 0, 0, 0, { rx: -Math.PI / 2 });
    mesh(root, box(1.6, 0.06, 9), kit.std(P.path, { map: 'stone', rough: 0.9 }), 0, 0.03, 1.5);
    mesh(root, box(13, 0.08, 9.5), kit.std(P.stone, { map: 'stone', rough: 0.95 }), 0, 0.04, -1.2, { s: [1, 1, 1] });
    for (const sx of [-1, 1]) mesh(root, box(0.3, 0.7, 11), kit.std(P.stone, { map: 'stone' }), sx * 6.7, 0.35, -1);
    mesh(root, box(13.7, 0.7, 0.3), kit.std(P.stone, { map: 'stone' }), 0, 0.35, -6.5);
    // am nhỏ: nền cao, 4 cột, vách sau, mái 4 mái
    const hut = group(root, 0, 0, -4.6);
    mesh(hut, box(5.2, 0.45, 3.4), kit.std(P.stone, { map: 'stone' }), 0, 0.22, 0);
    const col = kit.std(P.column, { rough: 0.6 });
    for (const [x, z] of [[-2.3, -1.4], [2.3, -1.4], [-2.3, 1.4], [2.3, 1.4]]) mesh(hut, cyl(0.12, 0.14, 2.4, 10), col, x, 1.65, z);
    mesh(hut, box(4.8, 2.4, 0.15), kit.std(P.wall, { rough: 0.9 }), 0, 1.65, -1.35);
    addHipRoof(hut, ctx, { y: 2.85, hw: 3.1, hd: 2.2, rise: 1.2, upturn: 0.35, flare: 0.3, concave: 0.25, ornament: 'none' });
    // các ô
    bell = null;
    censer = null;
    for (const slot of Object.keys(POS) as DecorSlot[]) {
      const [x, z] = POS[slot];
      const id = lay[slot];
      if (!id) {
        // ô trống: phiến đá tròn đánh dấu
        mesh(root, cyl(0.5, 0.55, 0.06, 16), kit.std(0x8a7a64, { rough: 0.95 }), x, 0.06, z);
        continue;
      }
      switch (id) {
        case 'am-ban-tho':
        case 'am-ban-tho-son': {
          const lacquer = id === 'am-ban-tho-son';
          mesh(root, box(1.8, 0.85, 0.8), kit.std(lacquer ? 0x8a1f17 : P.column, { rough: 0.55 }), x, 0.45 + 0.425, z);
          if (lacquer) mesh(root, box(1.86, 0.06, 0.86), kit.gold(P.gold, 0.4), x, 1.33, z, { shadow: false });
          addBuddha(root, { ...ctx, lod: 'high' }, style.statue, 0.9, x, 1.33, z - 0.05);
          break;
        }
        case 'am-lu-huong':
          censer = addIncenseBurner(root, ctx, null, x, 0, z, 0.9);
          if (lit) censer.addStick();
          break;
        case 'am-chuong-dong':
          bell = addBell(root, ctx, x, 0, z, 0.6, -Math.PI / 2);
          break;
        case 'am-ho-sen':
          addLotusPond(root, ctx, x, z, 1.9, 1.4);
          break;
        case 'am-cay-bo-de':
          plantTrees(root, ctx, [{ kind: 'bodhi', x, z, s: 0.75, ry: 0.4 }]);
          break;
        case 'am-cay-thong':
          plantTrees(root, ctx, [{ kind: 'pine', x, z, s: 0.8, ry: 1.1 }]);
          break;
        case 'am-den-da':
          addStoneLantern(root, ctx, x, z, 1);
          break;
        case 'am-non-bo':
          addRockery(root, ctx, x, z, 1.3);
          break;
        case 'am-bonsai':
          mesh(root, cyl(0.35, 0.3, 0.5, 12), kit.std(0x3a5a8a, { rough: 0.4 }), x, 0.25, z);
          addBonsai(root, ctx, x, z, 0.7, 3);
          break;
        default:
          mesh(root, cyl(0.5, 0.55, 0.06, 16), kit.std(0x8a7a64, { rough: 0.95 }), x, 0.06, z);
      }
    }
    // cổng nhỏ phía trước
    for (const sx of [-1, 1]) mesh(root, box(0.3, 2.2, 0.3), col, sx * 1.1, 1.1, 5.6);
    mesh(root, box(2.8, 0.25, 0.4), col, 0, 2.3, 5.6);
    mesh(root, cone(1.9, 0.5, 4), kit.std(P.roof, { rough: 0.7 }), 0, 2.7, 5.6, { ry: Math.PI / 4, s: [1, 0.6, 0.35] });
    applyDaylight(engine, style, 20, hour);
    optimizeStatic(root);
    engine.setUpdaters(ctx.updaters);
  };

  const teardown = () => {
    root?.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    kit?.dispose();
    // ánh sáng, bầu trời (applyDaylight) và sân: cảnh am thất chỉ có những thứ này ⇒ gỡ hết để dựng lại không chồng đèn
    for (const o of [...engine.scene.children]) {
      engine.scene.remove(o);
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        if (!Array.isArray(m.material)) (m.material as THREE.Material).dispose();
      }
    }
    root = null;
    kit = null;
  };

  // camera: nhìn chéo từ cổng vào am, xoay nhẹ quanh sân
  const c = engine.controls;
  c.minDistance = 6;
  c.maxDistance = 20;
  c.maxPolarAngle = Math.PI * 0.42;
  c.enablePan = false;
  c.enableRotate = true;
  engine.setView({ pos: new THREE.Vector3(6.5, 6.8, 12.5), target: new THREE.Vector3(0, 0.8, -1.2) });
  build(layout);

  return {
    set: (lay) => build(lay),
    ringBell: () => {
      if (!bell) return false;
      bell.ring();
      return true;
    },
    lightIncense: () => {
      if (!censer) return false;
      lit = true;
      censer.addStick();
      return true;
    },
    dispose: () => teardown(),
  };
}
