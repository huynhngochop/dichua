// Đo thời gian dựng cảnh chùa không cần trình duyệt / điện thoại (Node, không GPU).
// Chạy: npm run bench   (mặc định bản `low` như app; thêm `-- high` để đo bản đẹp)
// In: thời gian từng giai đoạn (log của createTempleScene), số mesh vẽ (≈ draw call nếu nhìn thấy hết) và số tam giác.
import * as THREE from 'three';
import './bench-surface.ts';
import { createTempleScene } from '../src/three/templeScene.ts';
import type { EngineHost, View } from '../src/three/engine.ts';
import { DEMO_SECTS, DEMO_TEMPLES } from '../src/data/demo.ts';

const tier = process.argv.includes('high') ? 'high' : 'low';
const runs = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 3);

type Eng = EngineHost & { tick(): void };
function fakeEngine(): Eng {
  let ups: ((t: number, dt: number) => void)[] = [];
  let t = 0;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 9 / 19.5, 0.1, 600);
  const controls = { target: new THREE.Vector3(), minDistance: 1, maxDistance: 100, maxPolarAngle: 1.5, enablePan: false, enableRotate: true, update() {}, dispose() {} };
  return {
    renderer: { capabilities: { maxTextureSize: 4096 }, shadowMap: {} } as unknown as THREE.WebGLRenderer,
    scene,
    camera,
    controls,
    quality: tier === 'low' ? { tier: 'low', dpr: 1.25, shadows: false, antialias: false } : { tier: 'high', dpr: 1.75, shadows: true, antialias: true },
    setUpdaters(list) {
      ups = list;
    },
    addUpdater(u) {
      ups.push(u);
    },
    tick() {
      for (let i = 0; i < 3; i++) for (const u of ups) u((t += 0.016), 0.016);
    },
    setView(v: View) {
      camera.position.copy(v.pos);
      controls.target.copy(v.target);
    },
    flyTo: async (v: View) => {
      camera.position.copy(v.pos);
      controls.target.copy(v.target);
    },
    start() {},
    pause() {},
    dispose() {},
  };
}

function count(root: THREE.Object3D) {
  let draws = 0;
  let tris = 0;
  root.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (!(m.isMesh || (o as THREE.Points).isPoints || (o as THREE.LineSegments).isLine)) return;
    draws++;
    const g = m.geometry as THREE.BufferGeometry;
    const n = g.index ? g.index.count : (g.attributes.position?.count ?? 0);
    const inst = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1;
    if (m.isMesh) tris += (n / 3) * inst;
  });
  return { draws, tris: Math.round(tris / 1000) + 'k' };
}

const temples = ['hoa-dang', 'tinh-giang', 'lien-tri'];
const rows: Record<string, unknown>[] = [];
for (const slug of temples) {
  const t = DEMO_TEMPLES.find((x) => x.slug === slug)!;
  const sect = DEMO_SECTS.find((s) => s.id === t.sect_id)!;
  const times: number[] = [];
  let last = { draws: 0, tris: '' };
  let inside = { draws: 0, tris: '' };
  for (let i = 0; i < runs; i++) {
    const engine = fakeEngine();
    const t0 = performance.now();
    const scene = await createTempleScene(engine, { ...t, style: sect.style }, 'gate', { hour: 10 });
    times.push(performance.now() - t0);
    engine.tick(); // chạy 1 nhịp cập nhật ⇒ các vùng ẩn / hiện đúng theo chỗ camera
    last = count(engine.scene);
    await scene.go('inside');
    engine.tick();
    inside = count(engine.scene);
    scene.dispose();
  }
  const first = times[0];
  times.sort((a, b) => a - b);
  rows.push({ chùa: slug, tier, 'ms (lần đầu)': Math.round(first), 'ms (trung vị)': Math.round(times[times.length >> 1]), 'vẽ ở cổng': last.draws, 'tam giác ở cổng': last.tris, 'vẽ trong điện': inside.draws, 'tam giác trong điện': inside.tris });
}
console.table(rows);

// `-- detail`: mesh nào tốn nhiều tam giác nhất (cảnh chùa đầu danh sách)
if (process.argv.includes('detail')) {
  const engine = fakeEngine();
  const t = DEMO_TEMPLES.find((x) => x.slug === temples[0])!;
  const sect = DEMO_SECTS.find((s) => s.id === t.sect_id)!;
  await createTempleScene(engine, { ...t, style: sect.style }, 'gate', { hour: 10 });
  const list: { name: string; parent: string; tris: number; inst: number; dyn: boolean }[] = [];
  engine.scene.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry as THREE.BufferGeometry;
    const n = g.index ? g.index.count : (g.attributes.position?.count ?? 0);
    const inst = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1;
    const mat = Array.isArray(m.material) ? m.material[0] : m.material;
    list.push({ name: m.name || mat?.type || '?', parent: o.parent?.name || o.parent?.type || '', tris: Math.round((n / 3) * inst), inst, dyn: !!o.userData.dynamic });
  });
  list.sort((a, b) => b.tris - a.tris);
  console.table(list.slice(0, 25));
}
