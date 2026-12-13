/**
 * Phòng thử hình (chỉ chạy bằng `vite` dev, không vào bản build): CI mở trang này bằng Chromium không màn hình,
 * chụp tượng / tư thế người ở các góc cố định ⇒ xem được thay đổi hình ảnh trong vài phút, không cần máy ảo Android.
 *
 *   /lab.html?mode=temple&slug=vinh-nghiem&view=inside&zoom=0.6&env=0&q=low
 *   /lab.html?mode=poses&env=0
 *
 * `env=0` bỏ bản đồ phản chiếu (giống điện thoại), `q=low` mức đồ hoạ thấp. Xong thì đặt `window.__ready = true`.
 */
import * as THREE from 'three';
import { Engine, type Quality } from '../three/engine';
import { DEMO_SECTS, DEMO_TEMPLES } from '../data/demo';
import { Kit } from '../three/kit';
import { createProceduralPeople } from '../three/people';
import { makeAgent, setPose, type Agent, type Carry, type Pose } from '../sim/agents';
import { DEFAULT_AVATAR, type Avatar } from '../sim/avatar';

declare global {
  interface Window {
    __ready?: boolean;
    /** Số draw call / tam giác của khung hình cuối (để theo dõi chi phí vẽ). */
    __stats?: string;
    __error?: string;
  }
}

const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
const quality: Quality = q.get('q') === 'low' ? { tier: 'low', dpr: 1, shadows: false, antialias: false } : { tier: 'high', dpr: 1, shadows: true, antialias: true };
const el = document.getElementById('s')!;
const engine = new Engine(el, quality);
if (q.get('env') === '0') {
  engine.scene.environment?.dispose();
  engine.scene.environment = null;
}
const frames = (n: number) =>
  new Promise<void>((r) => {
    const f = () => (n-- <= 0 ? r() : requestAnimationFrame(f));
    requestAnimationFrame(f);
  });

async function temple(): Promise<void> {
  const { createTempleScene } = await import('../three/templeScene');
  const t = DEMO_TEMPLES.find((x) => x.slug === (q.get('slug') ?? 'vinh-nghiem')) ?? DEMO_TEMPLES[0];
  const sect = DEMO_SECTS.find((s) => s.id === t.sect_id) ?? DEMO_SECTS[0];
  const view = (q.get('view') ?? 'inside') as Parameters<typeof createTempleScene>[2] & string;
  const scene = await createTempleScene(engine, { ...t, style: sect.style }, view, { player: DEFAULT_AVATAR, hour: num('hour', 10) });
  engine.start();
  const v = scene.views[view as keyof typeof scene.views];
  if (v) {
    // phóng gần: dời camera về phía điểm nhìn; dy nâng điểm nhìn (m)
    const z = num('zoom', 0);
    const pos = v.pos.clone().lerp(v.target, z);
    const target = v.target.clone();
    target.y += num('dy', 0);
    pos.y += num('dy', 0) * num('lift', 1);
    engine.setView({ pos, target });
  }
  const act = q.get('act');
  if (act === 'hold') void scene.holdItem({ id: 'hoa-sen', kind: 'flower', color: 0xf2a6b8 });
  else if (act) void scene.perform(act as Parameters<typeof scene.perform>[0], { hold: 60 });
  await frames(act ? num('wait', 240) : 30);
}

function poses(): void {
  const kit = new Kit({ noEnv: !engine.scene.environment, cheap: quality.tier === 'low' });
  const s = engine.scene;
  s.background = new THREE.Color(0x2a2522);
  s.add(new THREE.HemisphereLight(0xfff1dc, 0x3a2a20, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(3, 6, 5);
  s.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 10), kit.std(0x8a5a3c, { map: 'floor', repeat: 6 }));
  floor.rotation.x = -Math.PI / 2;
  s.add(floor);
  // set=lay: các nhịp của một lạy (quỳ thẳng, tay lên trán, cúi nửa chừng, trán chạm đất) + quỳ tụng kinh
  const list: [Pose, number, Carry?][] =
    q.get('set') === 'lay'
      ? [['kneel', 0.2], ['kneel', 1.5], ['kneel', 2.3], ['kneel', 2.6], ['kneel', 3.6], ['chant', 0], ['bow', 2.6]]
      : [['idle', 0], ['walk', 0.35], ['walk', 0.35, 'flowers'], ['offer', 0.6], ['bow', 1.3], ['kneel', 2.6], ['kneel', 3.6], ['sit', 0], ['sweep', 0.2]];
  const view = createProceduralPeople(s, kit, list.length, quality.shadows);
  const agents: Agent[] = list.map(([p, t, c], i) => {
    const a = makeAgent('p' + i, 'npc', (i - (list.length - 1) / 2) * 1.05, 0, num('yaw', 0.35));
    setPose(a, p);
    a.poseT = t;
    a.phase = t * 3;
    a.carry = c;
    const look: Avatar = { ...DEFAULT_AVATAR, gender: i % 2 ? 'female' : 'male', hair: i % 2 ? 'bun' : 'short' };
    view.setLook(a.id, look);
    return a;
  });
  engine.setUpdaters([(t) => view.update(agents, 0 * t)]);
  engine.setView({ pos: new THREE.Vector3(num('cx', 1.5), num('cy', 1.3), num('cz', 6.2)), target: new THREE.Vector3(0, 0.8, 0) });
  engine.camera.fov = 40;
  engine.camera.updateProjectionMatrix();
  engine.start();
}

(async () => {
  try {
    if (q.get('mode') === 'poses') {
      poses();
      await frames(20);
    } else await temple();
  } catch (e) {
    window.__error = String((e as Error)?.stack ?? e);
  }
  const r = engine.renderer.info.render;
  window.__stats = `${r.calls} draw call, ${Math.round(r.triangles / 1000)}k tam giác`;
  window.__ready = true;
})();
