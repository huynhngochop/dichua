import * as THREE from 'three';
import { Engine, addLights, addSky, type View } from './engine';
import { Kit } from './kit';
import { createRng } from '../lib/rng';
import { resolveStyle, type StyleOverrides } from './styles';
import { buildHall } from './halls';
import { buildGarden } from './garden';
import { Smoke } from './props';
import { optimizeStatic } from './optimize';
import { cyl, mesh, sph, type BuildCtx } from './ctx';

export type ViewName = 'gate' | 'court' | 'garden' | 'inside';

export interface TempleSceneInput {
  slug: string;
  name: string;
  size: number;
  style: string;
  style_overrides?: StyleOverrides | null;
}

export interface TempleScene {
  views: Record<ViewName, View>;
  go(name: ViewName): Promise<void>;
  lightIncense(): void;
  ringBell(): void;
  offerFlower(): void;
  offerFruit(): void;
  lightLamp(): void;
  dispose(): void;
  stats: { before: number; after: number };
}

/** Dựng toàn cảnh một ngôi chùa: chánh điện + sân vườn + bầu trời. */
export function createTempleScene(engine: Engine, t: TempleSceneInput, startAt: ViewName = 'gate'): TempleScene {
  const kit = new Kit();
  const style = resolveStyle(t.style, t);
  const ctx: BuildCtx = {
    kit,
    rng: createRng(t.slug),
    lod: engine.quality.tier === 'low' ? 'low' : 'high',
    style,
    updaters: [],
    lightBudget: engine.quality.tier === 'low' ? 1 : 4,
  };
  // Bản nhẹ vẫn giữ nội thất (tượng, lư hương) vì là trọng tâm trải nghiệm
  const interiorCtx: BuildCtx = { ...ctx, lod: 'high' };

  const root = new THREE.Group();
  engine.scene.add(root);
  const smoke = new Smoke(ctx);
  engine.scene.add(smoke.points);

  const hallZ = -(8 + style.size * 3);
  const hall = buildHall(root, interiorCtx, smoke, 0, hallZ);
  const garden = buildGarden(root, ctx, hall, hallZ);

  const P = style.palette;
  const radius = Math.max(garden.groundR * 0.55, 40);
  const sunDir = addLights(engine.scene, engine.quality, {
    skyColor: P.skyTop, groundColor: P.ground, sunColor: style.sun.color, intensity: style.sun.intensity,
    elev: style.sun.elev, azim: style.sun.azim, radius,
  });
  addSky(engine.scene, P.skyTop, P.skyBottom, sunDir, P.fog, style.fogDensity);

  const stats = optimizeStatic(root);

  const inDir = new THREE.Vector3().subVectors(hall.altar, hall.inside).normalize();
  const views: Record<ViewName, View> = {
    gate: { pos: new THREE.Vector3(0, 2.4, garden.gateZ + 16), target: new THREE.Vector3(0, 4, hallZ) },
    court: { pos: new THREE.Vector3(garden.courtW * 0.32, 5, garden.courtMidZ + 4), target: new THREE.Vector3(0, 4, hallZ) },
    garden: { pos: new THREE.Vector3(-garden.groundR * 0.42, 24 + style.size * 4, garden.gateZ + 26), target: new THREE.Vector3(0, 2, garden.courtMidZ - 4) },
    inside: { pos: hall.inside.clone(), target: hall.inside.clone().addScaledVector(inDir, 4).setY(hall.altar.y - 0.3) },
  };

  const limits = (name: ViewName) => {
    const c = engine.controls;
    if (name === 'inside') {
      c.minDistance = 0.5;
      c.maxDistance = 6;
      c.enablePan = false;
    } else {
      c.minDistance = 4;
      c.maxDistance = garden.groundR * 0.9;
      c.enablePan = true;
    }
  };
  engine.setView(views[startAt]);
  limits(startAt);
  engine.setUpdaters(ctx.updaters);

  // ───── Hành động cúng dường (hiệu ứng tại chỗ) ─────
  const dyn = (o: THREE.Object3D) => {
    o.userData.dynamic = true;
    hall.interior.add(o);
  };
  let flowers = 0;
  let fruits = 0;
  let lamps = 0;
  const off = hall.offering;
  const local = (x: number, y: number, z: number) => hall.interior.worldToLocal(new THREE.Vector3(off.x + x, off.y + y, off.z + z));

  return {
    views,
    stats,
    go: async (name) => {
      // nới giới hạn khi bay, nếu không OrbitControls sẽ kéo giật camera về maxDistance
      engine.controls.minDistance = 0.1;
      engine.controls.maxDistance = Infinity;
      await engine.flyTo(views[name]);
      limits(name);
    },
    lightIncense: () => hall.burner?.addStick(),
    ringBell: () => (garden.bell ?? hall.bell)?.ring(),
    offerFlower: () => {
      if (flowers >= 6) return;
      const side = flowers % 2 ? 1 : -1;
      const p = local(side * (0.55 + Math.floor(flowers / 2) * 0.28), 0, -0.3);
      const g = new THREE.Group();
      g.position.copy(p);
      mesh(g, cyl(0.07, 0.1, 0.35, 10), kit.std(0x2f6fa8, { rough: 0.3 }), 0, 0.17, 0, { shadow: false });
      for (let k = 0; k < 5; k++) mesh(g, sph(0.08, 8, 6), kit.std([0xffd23f, 0xf2a6b8, 0xffffff][k % 3], { rough: 0.7 }), Math.cos(k * 1.3) * 0.08, 0.42 + (k % 2) * 0.06, Math.sin(k * 1.3) * 0.08, { shadow: false });
      dyn(g);
      flowers++;
    },
    offerFruit: () => {
      if (fruits >= 3) return;
      const p = local(0.32 * (fruits - 1), 0, 0.35);
      const g = new THREE.Group();
      g.position.copy(p);
      mesh(g, cyl(0.2, 0.12, 0.06, 14), kit.gold(P.gold, 0.4), 0, 0.03, 0, { shadow: false });
      const colors = [0xff8c1a, 0xd8341f, 0x8cbf3f, 0xffd23f];
      for (let k = 0; k < 5; k++) mesh(g, sph(0.065, 8, 6), kit.std(colors[(k + fruits) % 4], { rough: 0.5 }), Math.cos(k * 1.26) * 0.09, 0.1 + (k === 4 ? 0.08 : 0), Math.sin(k * 1.26) * 0.09, { shadow: false });
      dyn(g);
      fruits++;
    },
    lightLamp: () => {
      if (lamps >= 12) return;
      const row = Math.floor(lamps / 6);
      const p = local(-0.75 + (lamps % 6) * 0.3, 0, 0.5 - row * 0.2);
      const g = new THREE.Group();
      g.position.copy(p);
      mesh(g, cyl(0.06, 0.04, 0.08, 8), kit.gold(P.gold, 0.4), 0, 0.04, 0, { shadow: false });
      mesh(g, sph(0.025, 6, 4), kit.glow(0xffb347, 4), 0, 0.11, 0, { s: [1, 1.7, 1], shadow: false });
      dyn(g);
      lamps++;
    },
    // Hình học do Engine.dispose() giải phóng; ở đây giải phóng vật liệu/texture
    dispose: () => kit.dispose(),
  };
}

