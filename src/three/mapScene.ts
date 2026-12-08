import * as THREE from 'three';
import { addLights, addSky, type EngineHost } from './engine';
import { Kit } from './kit';
import { createRng, fbm, makeNoise2D } from '../lib/rng';
import { resolveStyle, STYLES } from './styles';
import { buildHall } from './halls';
import { addChedi, addPagodaTower, addStupa, plantTrees, type TreeSpot } from './props';
import { optimizeStatic } from './optimize';
import { group, mesh, type BuildCtx } from './ctx';

export interface MapTemple {
  slug: string;
  name: string;
  size: number;
  map_x: number;
  map_y: number;
}

export interface MapSite {
  slug: string;
  pos: THREE.Vector3;
  labelPos: THREE.Vector3;
  r: number;
}

export interface MapScene {
  sites: MapSite[];
  pick(ndcX: number, ndcY: number): string | null;
  highlight(slug: string | null): void;
  focus(slug: string): Promise<void>;
  dispose(): void;
}

const SPREAD = 80;
const SIZE_SCALE = [0.3, 0.38, 0.5];

/** Bản đồ 3D của một tông: đảo địa hình + mô hình thu nhỏ từng chùa (lớn nhỏ theo quy mô). */
export function createMapScene(engine: EngineHost, styleKey: string, temples: MapTemple[]): MapScene {
  const kit = new Kit({ noEnv: !engine.scene.environment, cheap: engine.quality.tier === 'low' });
  const base = STYLES[styleKey] ?? STYLES['bac-tong'];
  const P = base.palette;
  const rng = createRng('map:' + styleKey);
  const noise = makeNoise2D('map:' + styleKey);
  const low = engine.quality.tier === 'low';
  const updaters: BuildCtx['updaters'] = [];

  const sitesXZ = temples.map((t) => ({ x: t.map_x * SPREAD, z: t.map_y * SPREAD, r: 9 + t.size * 3 }));
  const heightAt = (x: number, z: number) => {
    const d = Math.hypot(x, z) / 125;
    const fall = Math.max(0, 1 - d * d);
    let h = (fbm(noise, x * 0.018, z * 0.018, 5) * 22 + 6) * fall - (1 - fall) * 6;
    for (const s of sitesXZ) {
      const dd = Math.hypot(x - s.x, z - s.z);
      if (dd < s.r * 1.6) {
        // san phẳng nền chùa, chuyển mượt ra địa hình xung quanh
        const k = 1 - THREE.MathUtils.smoothstep(dd, s.r * 0.6, s.r * 1.6);
        h = THREE.MathUtils.lerp(h, Math.max(2.5, platHeight(s.x, s.z)), k);
      }
    }
    return h;
  };
  // độ cao bằng phẳng tại chỗ đặt chùa (tính một lần, không đệ quy)
  const platCache = new Map<string, number>();
  function platHeight(x: number, z: number): number {
    const key = x.toFixed(1) + ',' + z.toFixed(1);
    let v = platCache.get(key);
    if (v === undefined) {
      const d = Math.hypot(x, z) / 125;
      const fall = Math.max(0, 1 - d * d);
      v = (fbm(noise, x * 0.018, z * 0.018, 5) * 22 + 6) * fall;
      platCache.set(key, v);
    }
    return v;
  }

  // ── Địa hình
  const seg = low ? 70 : 120;
  const tg = new THREE.PlaneGeometry(260, 260, seg, seg);
  tg.rotateX(-Math.PI / 2);
  const pos = tg.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cSand = new THREE.Color(0xd9c79a);
  const cGrass = new THREE.Color(P.ground);
  const cForest = new THREE.Color(P.foliage);
  const cRock = new THREE.Color(P.stone);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    if (h < 1.2) c.copy(cSand);
    else if (h < 9) c.copy(cGrass).lerp(cForest, THREE.MathUtils.smoothstep(h, 4, 9));
    else c.copy(cForest).lerp(cRock, THREE.MathUtils.smoothstep(h, 11, 17));
    const v = 0.92 + rng() * 0.12;
    colors.set([c.r * v, c.g * v, c.b * v], i * 3);
  }
  tg.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  tg.computeVertexNormals();
  const terrain = new THREE.Mesh(kit.track(tg), kit.track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true })));
  terrain.receiveShadow = true;
  engine.scene.add(terrain);

  const water = new THREE.Mesh(
    kit.track(new THREE.CircleGeometry(600, 48)),
    kit.std(P.water, { rough: 0.08, metal: 0.35 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.4;
  engine.scene.add(water);

  // ── Chùa thu nhỏ
  const root = new THREE.Group();
  engine.scene.add(root);
  const rings: Record<string, THREE.Mesh> = {};
  const ringMat = kit.std(0xffd27a, { emissive: 0xffb84a, emissiveIntensity: 1.2, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
  const sites: MapSite[] = temples.map((t, i) => {
    const { x, z } = sitesXZ[i];
    const y = heightAt(x, z);
    const s = SIZE_SCALE[Math.min(2, Math.max(0, t.size - 1))];
    const style = resolveStyle(styleKey, t);
    const ctx: BuildCtx = { kit, rng: createRng(t.slug), lod: 'low', style, updaters: [], lightBudget: 0 };
    const g = group(root, x, y, z, Math.atan2(-x, 60 - z) * 0.5);
    g.scale.setScalar(s);
    g.updateWorldMatrix(true, false);
    const hall = buildHall(g, ctx, null, 0, 0);
    // nền sân
    mesh(g, new THREE.CylinderGeometry(hall.width * 0.9, hall.width * 0.95, 0.6, 24), kit.std(P.path, { rough: 1 }), 0, 0.3, 4, { shadow: false });
    if (t.size >= 3) {
      if (style.tower === 'pagoda') addPagodaTower(g, ctx, hall.width * 0.55, hall.front + 2, 5, 6, 0.8);
      else if (style.tower === 'chedi') addChedi(g, ctx, hall.width * 0.6, hall.front, 0.7);
      else if (style.tower === 'stupa') addStupa(g, ctx, hall.width * 0.6, hall.front, 0.9);
    }
    const ring = new THREE.Mesh(kit.track(new THREE.RingGeometry(hall.width * 0.95, hall.width * 1.05, 40)), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.65, 4);
    ring.visible = false;
    ring.userData.dynamic = true;
    g.add(ring);
    rings[t.slug] = ring;
    const r = (hall.width * 0.8) * s;
    return { slug: t.slug, pos: new THREE.Vector3(x, y + 2, z), labelPos: new THREE.Vector3(x, y + 12 * s + 7, z), r: Math.max(r, 4) };
  });

  // ── Cây rải trên đảo
  const spots: TreeSpot[] = [];
  const trees = base.trees;
  const want = low ? 260 : 650;
  for (let k = 0; spots.length < want && k < want * 6; k++) {
    const x = rng.range(-120, 120);
    const z = rng.range(-120, 120);
    const h = heightAt(x, z);
    if (h < 1.6 || h > 14) continue;
    if (sitesXZ.some((s) => Math.hypot(x - s.x, z - s.z) < s.r * 1.3)) continue;
    spots.push({ kind: trees[k % trees.length], x, z, y: h - 0.2, s: rng.range(0.4, 0.75), ry: rng() * 6 });
  }
  const treeCtx: BuildCtx = { kit, rng, lod: 'low', style: resolveStyle(styleKey, { name: '', size: 1 }), updaters: [], lightBudget: 0 };
  plantTrees(engine.scene, treeCtx, spots);

  // ── Mây trôi
  const cloudMat = kit.std(0xffffff, { rough: 1, transparent: true, opacity: 0.85 });
  const clouds: THREE.Group[] = [];
  for (let i = 0; i < (low ? 5 : 10); i++) {
    const cg = new THREE.Group();
    for (let k = 0; k < 5; k++) {
      const b = new THREE.Mesh(kit.track(new THREE.IcosahedronGeometry(rng.range(4, 8), 1)), cloudMat);
      b.position.set(k * 5 - 10, rng.range(-1, 2), rng.range(-3, 3));
      b.scale.y = 0.55;
      cg.add(b);
    }
    cg.position.set(rng.range(-150, 150), rng.range(38, 55), rng.range(-150, 150));
    cg.userData.speed = rng.range(1.5, 3.5);
    clouds.push(cg);
    engine.scene.add(cg);
  }
  updaters.push((_t, dt) => {
    for (const cg of clouds) {
      cg.position.x += cg.userData.speed * dt;
      if (cg.position.x > 180) cg.position.x = -180;
    }
  });
  let hovered: string | null = null;
  updaters.push((t) => {
    if (hovered && rings[hovered]) {
      const s = 1 + Math.sin(t * 4) * 0.05;
      rings[hovered].scale.set(s, s, s);
    }
  });

  const sunDir = addLights(engine.scene, engine.quality, {
    skyColor: P.skyTop, groundColor: P.ground, sunColor: base.sun.color, intensity: base.sun.intensity * 0.9,
    elev: Math.max(35, base.sun.elev), azim: base.sun.azim, radius: 140,
  });
  addSky(engine.scene, P.skyTop, P.skyBottom, sunDir, P.fog, 0.0022);
  optimizeStatic(root);

  engine.setView({ pos: new THREE.Vector3(0, 105, 135), target: new THREE.Vector3(0, 0, 5) });
  const ctl = engine.controls;
  ctl.minDistance = 25;
  ctl.maxDistance = 230;
  ctl.maxPolarAngle = 1.25;
  ctl.enablePan = true;
  engine.setUpdaters(updaters);

  const ray = new THREE.Raycaster();
  const sphere = new THREE.Sphere();
  return {
    sites,
    pick(nx, ny) {
      ray.setFromCamera(new THREE.Vector2(nx, ny), engine.camera);
      let best: string | null = null;
      let bestD = Infinity;
      for (const s of sites) {
        sphere.set(s.pos, s.r * 1.4);
        const hit = ray.ray.intersectSphere(sphere, new THREE.Vector3());
        if (hit) {
          const d = hit.distanceTo(engine.camera.position);
          if (d < bestD) {
            bestD = d;
            best = s.slug;
          }
        }
      }
      return best;
    },
    highlight(slug) {
      if (hovered && rings[hovered]) rings[hovered].visible = false;
      hovered = slug;
      if (slug && rings[slug]) rings[slug].visible = true;
    },
    focus(slug) {
      const s = sites.find((x) => x.slug === slug);
      if (!s) return Promise.resolve();
      engine.controls.minDistance = 0.1;
      return engine.flyTo({ pos: s.pos.clone().add(new THREE.Vector3(0, 22, 30)), target: s.pos.clone() }, 1.2);
    },
    dispose: () => kit.dispose(),
  };
}
