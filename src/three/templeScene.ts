import * as THREE from 'three';
import { addLights, addSky, type EngineHost, type View } from './engine';
import { Kit } from './kit';
import { createRng } from '../lib/rng';
import { resolveStyle, type StyleOverrides } from './styles';
import { buildHall } from './halls';
import { buildGarden } from './garden';
import { Smoke } from './props';
import { optimizeStatic } from './optimize';
import { cyl, mesh, sph, type BuildCtx } from './ctx';
import { NavRecorder, type Spot } from '../sim/navrec';
import { Crowd } from '../sim/crowd';
import { goTo, makeAgent, setPose, type Agent, type Pose } from '../sim/agents';
import { randomPilgrim, sanitizeAvatar, type Avatar } from '../sim/avatar';
import { createProceduralPeople, type PeopleView } from './people';
import { createGlbPeople, hasGlb } from './glbPeople';
import { createChoreTools, createLeaves } from './chores';

export type ViewName = 'gate' | 'court' | 'garden' | 'hall' | 'inside' | 'guanyin' | 'ksitigarbha';
/** Góc nhìn trong chánh điện: camera đứng yên, không xoay. */
export const HALL_VIEWS: readonly ViewName[] = ['hall', 'inside', 'guanyin', 'ksitigarbha'];
/** Việc người chơi làm sau khi đi tới đúng chỗ. */
export type PlayerAct = 'offer' | 'donate' | 'kneel' | 'sit' | 'bow';

/** Công quả quét sân: nhận chổi → quét lá thành đống → hốt → bỏ thùng rác → trả chổi. */
export type ChorePhase = 'idle' | 'broom' | 'carry';
export interface Chores {
  readonly phase: ChorePhase;
  /** Lá còn rải trên sân / trong đống / đang trên ky. */
  status(): { loose: number; pile: number; carried: number };
  take(): Promise<boolean>;
  /** Đi tới chỗ nhiều lá gần nhất và quét dồn về đống; trả về số lá quét được (0 = sân đã sạch). */
  sweep(): Promise<number>;
  /** Đi tới đống lá và hốt lên ky. */
  scoop(): Promise<number>;
  /** Đổ lá trên ky vào thùng rác; trả về số lá đã đổ. */
  dump(): Promise<number>;
  giveBack(): Promise<boolean>;
}

export interface TempleSceneInput {
  slug: string;
  name: string;
  size: number;
  style: string;
  style_overrides?: StyleOverrides | null;
}

export interface TempleScene {
  views: Record<ViewName, View>;
  /** Các góc nhìn có trong chùa này (chùa nhỏ có thể không có bàn thờ phụ). */
  readonly available: ViewName[];
  /** Bay camera tới góc nhìn cố định (thoát chế độ theo nhân vật). */
  go(name: ViewName): Promise<void>;
  /** Camera theo sau nhân vật của mình. */
  follow(): Promise<void>;
  readonly following: boolean;
  /** Người chơi đi tới chỗ phù hợp (tự giữ chỗ, không chen người khác) rồi làm tư thế; resolve khi tới nơi. */
  perform(act: PlayerAct, opts?: { hold?: number }): Promise<boolean>;
  /** Kết thúc tư thế đang giữ (đứng dậy, trả chỗ). */
  standUp(): void;
  /** Bấm lên mặt đất (toạ độ NDC) để đi tới. */
  walkToScreen(nx: number, ny: number): boolean;
  /** Điều khiển phím: tiến/lùi, trái/phải (-1..1). */
  setInput(forward: number, right: number): void;
  setAvatar(a: Avatar): void;
  addPeer(id: string, a: unknown): void;
  movePeer(id: string, s: { x: number; z: number; yaw: number; pose: string }): void;
  removePeer(id: string): void;
  onPlayerMove?: (s: { x: number; z: number; yaw: number; pose: Pose }) => void;
  lightIncense(): void;
  ringBell(): void;
  offerFlower(color?: number): void;
  offerFruit(color?: number): void;
  lightLamp(): void;
  dropCoin(): void;
  chores: Chores;
  dispose(): void;
  stats: { before: number; after: number };
}

const POSES: Pose[] = ['idle', 'walk', 'bow', 'kneel', 'sit', 'offer'];

/** Dựng toàn cảnh một ngôi chùa: chánh điện + sân vườn + bầu trời + khách viếng. */
export function createTempleScene(engine: EngineHost, t: TempleSceneInput, startAt: ViewName = 'gate', opts: { player?: Avatar | null } = {}): TempleScene {
  const kit = new Kit();
  const style = resolveStyle(t.style, t);
  const nav = new NavRecorder();
  const low = engine.quality.tier === 'low';
  const ctx: BuildCtx = {
    kit,
    rng: createRng(t.slug),
    lod: low ? 'low' : 'high',
    style,
    updaters: [],
    lightBudget: low ? 1 : 4,
    nav,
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

  // ───── Người: lưới đi lại, đám đông, nhân vật ─────
  const grid = nav.build(...garden.navBounds);
  const spots: Spot[] = nav.spots;
  const peopleRng = createRng(t.slug + ':people:' + Date.now());

  // Lá rụng trên sân lát (chỉ ô đi được, không lên nền chánh điện)
  const leafSpots: { x: number; z: number; y: number }[] = [];
  const leafTarget = low ? 70 : 110 + style.size * 40;
  const Y = garden.yard;
  for (let k = 0; leafSpots.length < leafTarget && k < leafTarget * 20; k++) {
    // lá rụng thành từng cụm dưới gió
    const cx = ctx.rng.range(Y.x0 + 1, Y.x1 - 1);
    const cz = ctx.rng.range(hall.front + 2, Y.z1 - 1);
    for (let j = 0; j < 6 && leafSpots.length < leafTarget; j++) {
      const lx = cx + ctx.rng.range(-1.2, 1.2);
      const lz = cz + ctx.rng.range(-1.2, 1.2);
      if (!grid.walkable(lx, lz) || grid.heightAt(lx, lz) > 0.3) continue;
      leafSpots.push({ x: lx, z: lz, y: grid.heightAt(lx, lz) + (Math.abs(lx) < 1.7 ? 0.11 : 0.07) }); // lối giữa lát cao hơn sân
    }
  }
  const leaves = createLeaves(engine.scene, kit, ctx.rng, ctx.updaters, leafSpots);
  const tools = createChoreTools(engine.scene, kit);
  // Khách viếng theo quy mô chùa (chánh điện lớn đông người hơn)
  const npcMax = low ? 3 + style.size * 2 : 6 + style.size * 8;
  let view: PeopleView = createProceduralPeople(engine.scene, kit, npcMax + 22, engine.quality.shadows);
  const looks = new Map<string, Avatar>();
  const setLook = (id: string, a: Avatar) => {
    looks.set(id, a);
    view.setLook(id, a);
  };
  const crowd = new Crowd(grid, spots, peopleRng, npcMax, {
    spawn: (a) => setLook(a.id, randomPilgrim(peopleRng, style.key)),
    despawn: (a) => {
      looks.delete(a.id);
      view.remove(a.id);
    },
    act: (_a, what) => {
      if (what === 'incense' && peopleRng.chance(0.5)) hall.burner?.addStick();
      if (what === 'donate') coin();
    },
  });
  crowd.populate();
  if (hasGlb()) {
    // model người thật: tải nền, xong thì thay bản dựng bằng code
    void createGlbPeople(engine.scene, engine.quality.shadows)
      .then((g) => {
        view.dispose();
        view = g;
        looks.forEach((a, id) => g.setLook(id, a));
      })
      .catch(() => {});
  }

  // Nhân vật của mình
  const gateSpot = spots.find((s) => s.kind === 'gate');
  let player: Agent | null = null;
  if (opts.player) {
    const start = grid.nearestFree(0, garden.gateZ - 2.5, 4) ?? { x: 0, z: garden.gateZ - 2.5 };
    player = makeAgent('me', 'player', start.x, start.z, Math.PI);
    player.y = grid.heightAt(start.x, start.z);
    crowd.add(player);
    setLook('me', opts.player);
  }
  const peers = new Map<string, Agent>();

  const inDir = new THREE.Vector3().subVectors(hall.altar, hall.inside).normalize();
  const views: Record<ViewName, View> = {
    gate: { pos: new THREE.Vector3(0, 2.4, garden.gateZ + 16), target: new THREE.Vector3(0, 4, hallZ) },
    court: { pos: new THREE.Vector3(garden.courtW * 0.32, 5, garden.courtMidZ + 4), target: new THREE.Vector3(0, 4, hallZ) },
    garden: { pos: new THREE.Vector3(-garden.groundR * 0.42, 24 + style.size * 4, garden.gateZ + 26), target: new THREE.Vector3(0, 2, garden.courtMidZ - 4) },
    hall: { pos: hall.overview.pos.clone(), target: hall.overview.target.clone() },
    inside: { pos: hall.inside.clone(), target: hall.inside.clone().addScaledVector(inDir, 4).setY(hall.altar.y - 0.3) },
    guanyin: { pos: hall.inside.clone(), target: hall.altar.clone() },
    ksitigarbha: { pos: hall.inside.clone(), target: hall.altar.clone() },
  };
  const available: ViewName[] = ['gate', 'court', 'garden', 'hall', 'inside'];
  for (const a of hall.sideAltars) {
    views[a.kind] = { pos: a.eye.clone(), target: a.face.clone() };
    available.push(a.kind);
  }

  const c = engine.controls;
  let following = false;
  const limits = (name: ViewName | 'follow') => {
    if (name === 'follow') {
      c.minDistance = 1.6;
      c.maxDistance = 14;
      c.enablePan = false;
    } else if ((HALL_VIEWS as readonly string[]).includes(name)) {
      // chánh điện: đứng yên theo góc đặt sẵn, chỉ cho lại gần/ra xa chút ít
      const d = engine.camera.position.distanceTo(c.target);
      c.minDistance = d * 0.6;
      c.maxDistance = d * 1.15;
      c.enablePan = false;
      c.enableRotate = false;
      return;
    } else {
      c.minDistance = 4;
      c.maxDistance = garden.groundR * 0.9;
      c.enablePan = true;
    }
  };
  const relax = () => {
    c.enableRotate = true;
    c.minDistance = 0.1;
    c.maxDistance = Infinity;
  };
  if (!available.includes(startAt)) startAt = 'inside';
  engine.setView(views[startAt]);
  limits(startAt);

  // ───── Cập nhật mỗi khung hình ─────
  const head = new THREE.Vector3();
  const input = { f: 0, r: 0 };
  const lastSent = { x: 0, z: 0, yaw: 0, pose: 'idle' as Pose };
  const updaters = ctx.updaters;
  updaters.push((time, dt) => {
    if (player && (input.f || input.r)) {
      // đi bằng phím, hướng theo camera
      const yaw = Math.atan2(engine.camera.position.x - c.target.x, engine.camera.position.z - c.target.z) + Math.PI;
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const dx = fx * input.f - fz * input.r;
      const dz = fz * input.f + fx * input.r;
      const len = Math.hypot(dx, dz) || 1;
      if (player.pose !== 'walk' && player.pose !== 'idle') release();
      player.snap = undefined;
      player.onArrive = undefined;
      player.dest = undefined;
      player.path = [{ x: player.x + (dx / len) * 0.6, z: player.z + (dz / len) * 0.6 }];
      setPose(player, 'walk');
    }
    crowd.update(dt);
    view.update(crowd.agents, time);
    if (player) {
      if (following) {
        head.set(player.x, player.y + 1.45, player.z);
        const d = head.clone().sub(c.target);
        engine.camera.position.add(d);
        c.target.copy(head);
      }
      const moved = Math.hypot(player.x - lastSent.x, player.z - lastSent.z) > 0.05 || player.pose !== lastSent.pose || Math.abs(player.yaw - lastSent.yaw) > 0.2;
      if (moved && api.onPlayerMove) {
        Object.assign(lastSent, { x: player.x, z: player.z, yaw: player.yaw, pose: player.pose });
        api.onPlayerMove({ ...lastSent });
      }
    }
  });
  engine.setUpdaters(updaters);

  // ───── Lễ vật (hiệu ứng tại chỗ) ─────
  const dyn = (o: THREE.Object3D) => {
    o.userData.dynamic = true;
    hall.interior.add(o);
  };
  let flowers = 0;
  let fruits = 0;
  let lamps = 0;
  const off = hall.offering;
  const local = (x: number, y: number, z: number) => hall.interior.worldToLocal(new THREE.Vector3(off.x + x, off.y + y, off.z + z));

  // Đồng tiền rơi vào thùng phước sương
  const coinGeo = kit.track(new THREE.CylinderGeometry(0.035, 0.035, 0.008, 14));
  const coinMat = kit.gold(0xe8c15a, 0.25);
  function coin(): void {
    const m = new THREE.Mesh(coinGeo, coinMat);
    const s = hall.donateSlot;
    m.position.set(s.x, s.y + 0.45, s.z + 0.05);
    m.rotation.x = Math.PI / 2;
    engine.scene.add(m);
    let life = 0;
    const u = (_t: number, dt: number) => {
      life += dt;
      m.position.y = s.y + 0.45 - life * life * 2.2;
      m.rotation.z += dt * 12;
      if (m.position.y <= s.y) {
        engine.scene.remove(m);
        updaters.splice(updaters.indexOf(u), 1);
      }
    };
    updaters.push(u);
  }

  // ───── Người chơi ─────
  function release(): void {
    crowd.release('me');
  }
  const pick = (ndcX: number, ndcY: number): { x: number; z: number } | null => {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(ndcX, ndcY), engine.camera);
    const o = ray.ray.origin;
    const d = ray.ray.direction;
    // dò dọc tia trên bản đồ độ cao của lưới (không raycast hàng chục nghìn tam giác)
    for (let s = 0.5; s < 160; s += 0.15) {
      const x = o.x + d.x * s;
      const y = o.y + d.y * s;
      const z = o.z + d.z * s;
      if (y <= grid.heightAt(x, z) + 0.02) return { x, z };
    }
    return null;
  };

  const kindFor: Record<PlayerAct, Spot['kind'][]> = {
    offer: ['offer', 'pray'],
    bow: ['offer', 'pray'],
    kneel: ['pray', 'offer'],
    donate: ['donate'],
    sit: ['cushion'],
  };

  // ───── Công quả quét sân ─────
  let phase: ChorePhase = 'idle';
  let carried = 0;
  let swingUntil = 0;
  let clock = 0;
  /** Đi tới (x, z); resolve true khi tới nơi (hoặc false nếu không có đường / bị kẹt quá lâu). */
  const walkTo = (x: number, z: number, yaw?: number) =>
    new Promise<boolean>((resolve) => {
      if (!player) return resolve(false);
      const p = player;
      release();
      p.snap = undefined;
      const dest = grid.walkable(x, z) ? { x, z } : grid.nearestFree(x, z, 3);
      if (!dest) return resolve(false);
      if (Math.hypot(p.x - dest.x, p.z - dest.z) < 0.4) {
        if (yaw !== undefined) p.goalYaw = yaw;
        return resolve(true);
      }
      let done = false;
      const finish = (ok: boolean) => {
        if (done) return;
        done = true;
        resolve(ok);
      };
      const ok = goTo(p, grid, dest, { yaw, onArrive: (a) => finish(Math.hypot(a.x - dest.x, a.z - dest.z) < 1) });
      if (!ok) return finish(false);
      setTimeout(() => finish(Math.hypot(p.x - dest.x, p.z - dest.z) < 1), 25000);
      if (!following) void api.follow();
    });
  const atBin = () => walkTo(garden.bin.x - 0.9, garden.bin.z + 0.2, Math.PI / 2);
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  // chổi / ky bám theo tay phải nhân vật
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  updaters.push((_t, dt) => {
    clock += dt;
    const show = !!player && phase !== 'idle';
    tools.broom.visible = show;
    tools.pan.visible = show && carried > 0;
    if (!show || !player) return;
    fwd.set(Math.sin(player.yaw), 0, Math.cos(player.yaw));
    right.set(fwd.z, 0, -fwd.x);
    const swing = clock < swingUntil ? Math.sin(clock * 9) * 0.55 : 0;
    tools.broom.position.set(player.x, player.y, player.z).addScaledVector(right, -0.32).addScaledVector(fwd, 0.35 + swing * 0.25);
    tools.broom.rotation.set(0.35, player.yaw, swing);
    tools.pan.position.set(player.x, player.y + 0.62, player.z).addScaledVector(right, 0.3).addScaledVector(fwd, 0.3);
    tools.pan.rotation.set(0, player.yaw, 0);
    tools.heap.scale.setScalar(Math.min(1.6, 0.4 + carried / 40));
    tools.heap.scale.y *= 0.4;
  });

  const chores: Chores = {
    get phase() {
      return phase;
    },
    status: () => ({ loose: leaves.loose(), pile: leaves.pile()?.n ?? 0, carried }),
    take: async () => {
      if (phase !== 'idle') return true;
      if (!(await atBin())) return false;
      setPose(player!, 'bow');
      await wait(700);
      setPose(player!, 'idle');
      phase = 'broom';
      return true;
    },
    sweep: async () => {
      if (phase === 'idle' || !player) return 0;
      const pile = leaves.pile();
      const near = leaves.nearest(pile?.x ?? player.x, pile?.z ?? player.z);
      if (!near) return 0;
      if (!(await walkTo(near.x, near.z + 0.6, Math.PI))) return 0;
      swingUntil = clock + 1.6;
      const n = leaves.sweep(player.x, player.z - 0.4, 2.6);
      await wait(1600);
      return n;
    },
    scoop: async () => {
      const pile = leaves.pile();
      if (phase === 'idle' || !pile || !player) return 0;
      if (!(await walkTo(pile.x, pile.z + 0.7, Math.PI))) return 0;
      setPose(player, 'bow');
      await wait(900);
      const n = leaves.scoop();
      carried += n;
      setPose(player, 'idle');
      return n;
    },
    dump: async () => {
      if (!carried || !player) return 0;
      if (!(await atBin())) return 0;
      setPose(player, 'bow');
      await wait(700);
      setPose(player, 'idle');
      const n = carried;
      carried = 0;
      return n;
    },
    giveBack: async () => {
      if (phase === 'idle') return true;
      if (!(await atBin())) return false;
      phase = 'idle';
      carried = 0;
      return true;
    },
  };

  const api: TempleScene = {
    chores,
    views,
    available,
    stats,
    get following() {
      return following;
    },
    go: async (name) => {
      following = false;
      relax();
      await engine.flyTo(views[name]);
      limits(name);
    },
    follow: async () => {
      if (!player) return;
      relax();
      const back = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw)).multiplyScalar(-5.5);
      const tgt = new THREE.Vector3(player.x, player.y + 1.45, player.z);
      await engine.flyTo({ pos: tgt.clone().add(back).setY(tgt.y + 2.2), target: tgt }, 1.2);
      following = true;
      limits('follow');
    },
    perform: (act, o = {}) =>
      new Promise((resolve) => {
        if (!player) return resolve(false);
        const p = player;
        release();
        let spot: Spot | null = null;
        for (const k of kindFor[act]) if ((spot = crowd.claim(k, 'me', p))) break;
        if (!spot) return resolve(false);
        // ở quá xa (ngoài sân) ⇒ "đi nhanh" tới cửa chánh điện rồi mới bước vào
        const entry = spots.find((s) => s.kind === 'entry');
        if (entry && Math.hypot(p.x - spot.x, p.z - spot.z) > 30) {
          p.x = entry.x;
          p.z = entry.z + 1.5;
          p.y = grid.heightAt(p.x, p.z);
        }
        const s = spot;
        const ok = goTo(p, grid, s, {
          yaw: s.yaw,
          snap: s.snap,
          onArrive: (a) => {
            if (Math.hypot(a.x - (s.snap?.x ?? s.x), a.z - (s.snap?.z ?? s.z)) > 0.7) {
              release();
              return resolve(false);
            }
            a.goalYaw = s.yaw;
            setPose(a, act === 'donate' ? 'bow' : act);
            if (o.hold) setTimeout(() => a.pose === (act === 'donate' ? 'bow' : act) && api.standUp(), o.hold * 1000);
            resolve(true);
          },
        });
        if (!ok) {
          release();
          resolve(false);
        }
        if (!following) void api.follow();
      }),
    standUp: () => {
      if (!player) return;
      release();
      if (player.pose !== 'walk') setPose(player, 'idle');
      if (player.snap) {
        // bước xuống khỏi bồ đoàn ra lối đi
        const out = grid.nearestFree(player.x, player.z + 0.8, 2);
        player.snap = undefined;
        if (out) goTo(player, grid, out);
      }
    },
    walkToScreen: (nx, ny) => {
      if (!player) return false;
      const hit = pick(nx, ny);
      if (!hit) return false;
      release();
      const ok = goTo(player, grid, hit);
      if (ok && !following) void api.follow();
      return ok;
    },
    setInput: (f, r) => {
      input.f = f;
      input.r = r;
      if (!f && !r && player && player.pose === 'walk' && !player.dest) {
        player.path = [];
        setPose(player, 'idle');
      }
      if ((f || r) && !following) void api.follow();
    },
    setAvatar: (a) => setLook('me', a),
    addPeer: (id, a) => {
      let ag = peers.get(id);
      if (!ag) {
        const g = gateSpot ?? { x: 0, z: garden.gateZ };
        ag = makeAgent('peer:' + id, 'remote', g.x, g.z, Math.PI);
        ag.net = { x: g.x, z: g.z, yaw: Math.PI, pose: 'idle' };
        peers.set(id, ag);
        crowd.add(ag);
      }
      setLook(ag.id, sanitizeAvatar(a));
    },
    movePeer: (id, st) => {
      const ag = peers.get(id);
      if (!ag) return;
      // không tin dữ liệu mạng: kẹp vào vùng đi được
      const p = grid.walkable(st.x, st.z) ? st : grid.nearestFree(st.x, st.z, 2) ?? { x: ag.x, z: ag.z };
      ag.net = { x: p.x, z: p.z, yaw: st.yaw, pose: (POSES as string[]).includes(st.pose) ? (st.pose as Pose) : 'idle' };
    },
    removePeer: (id) => {
      const ag = peers.get(id);
      if (!ag) return;
      peers.delete(id);
      crowd.removeAgent(ag.id);
      looks.delete(ag.id);
      view.remove(ag.id);
    },
    lightIncense: () => hall.burner?.addStick(),
    ringBell: () => (garden.bell ?? hall.bell)?.ring(),
    offerFlower: (color = 0xf2a6b8) => {
      if (flowers >= 6) return;
      const side = flowers % 2 ? 1 : -1;
      const p = local(side * (0.55 + Math.floor(flowers / 2) * 0.28), 0, -0.3);
      const g = new THREE.Group();
      g.position.copy(p);
      mesh(g, cyl(0.07, 0.1, 0.35, 10), kit.std(0x2f6fa8, { rough: 0.3 }), 0, 0.17, 0, { shadow: false });
      for (let k = 0; k < 6; k++) mesh(g, sph(0.075, 8, 6), kit.std(k % 3 === 2 ? 0x4f8a3a : color, { rough: 0.7 }), Math.cos(k * 1.1) * 0.09, 0.42 + (k % 2) * 0.07, Math.sin(k * 1.1) * 0.09, { shadow: false });
      dyn(g);
      flowers++;
    },
    offerFruit: (color = 0xff8c1a) => {
      if (fruits >= 3) return;
      const p = local(0.32 * (fruits - 1), 0, 0.35);
      const g = new THREE.Group();
      g.position.copy(p);
      mesh(g, cyl(0.2, 0.12, 0.06, 14), kit.gold(P.gold, 0.4), 0, 0.03, 0, { shadow: false });
      const colors = [color, 0xd8341f, 0x8cbf3f, 0xffd23f, 0xf2e6b0];
      for (let k = 0; k < 5; k++) mesh(g, sph(0.065, 8, 6), kit.std(colors[k], { rough: 0.5 }), Math.cos(k * 1.26) * 0.09, 0.1 + (k === 4 ? 0.08 : 0), Math.sin(k * 1.26) * 0.09, { shadow: false });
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
    dropCoin: () => coin(),
    // Hình học do Engine.dispose() giải phóng; ở đây giải phóng vật liệu/texture
    dispose: () => {
      view.dispose();
      kit.dispose();
    },
  };
  return api;
}
