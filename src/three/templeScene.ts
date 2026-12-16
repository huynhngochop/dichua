import * as THREE from 'three';
import type { EngineHost, View } from './engine';
import { applyDaylight } from './scene/lighting';
import { Kit } from './kit';
import { createRng } from '../lib/rng';
import { resolveStyle, type StyleOverrides } from './styles';
import { buildHall } from './halls';
import { buildGarden } from './garden';
import { Smoke } from './props';
import { optimizeStatic } from './optimize';
import { cameraRules } from './scene/camera';
import { addFestiveDecor, type YardDecor } from './yardFeatures';
import { updateDoors } from './scene/doors';
import type { BuildCtx } from './ctx';
import { NavRecorder, type Spot } from '../sim/navrec';
import { Crowd } from '../sim/crowd';
import { goTo, makeAgent, setPose, type Agent, type Pose } from '../sim/agents';
import { randomPilgrim, sanitizeAvatar, type Avatar } from '../sim/avatar';
import { MONASTIC } from '../data/catalog';
import { isChantHour } from '../data/teachings';
import { createProceduralPeople, type PeopleView } from './people';
import { createGlbPeople, hasGlb } from './glbPeople';
import { createChoreTools, createLeaves } from './chores';
import { ALTAR_SLOTS, buildOffering, flickerFlames, type OfferingKind } from './offerings';

export type ViewName = 'gate' | 'court' | 'garden' | 'hall' | 'inside' | 'guanyin' | 'ksitigarbha';
/** Góc nhìn trong chánh điện: camera đứng yên, không xoay. */
export interface OfferItem {
  id: string;
  kind: OfferingKind;
  color: number;
}

export const HALL_VIEWS: readonly ViewName[] = ['hall', 'inside', 'guanyin', 'ksitigarbha'];
/** Việc người chơi làm sau khi đi tới đúng chỗ. */
export type PlayerAct = 'offer' | 'donate' | 'kneel' | 'chant' | 'sit' | 'bow';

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
  /** Chạm màn hình: trúng bồ đoàn ⇒ đi tới ngồi ('sit'), bồ đoàn có người ('taken'), mặt đất ⇒ đi tới ('walk'). */
  /** 'hold' = đang cầm lễ vật trước bàn thờ, chạm trượt khỏi các ô ⇒ đứng yên, không đi. */
  tapScreen(nx: number, ny: number): 'sit' | 'walk' | 'taken' | 'door' | 'monk' | 'hold' | `slot:${string}` | null;
  /** Nhân vật đang tự đi tới đâu đó (để hiện "Đang đi tới…"). */
  isWalking(): boolean;
  /** Nhân vật đang trong chánh điện hay ngoài sân (để hiện đúng bộ nút). */
  zone(): 'hall' | 'yard';
  /** Buổi trong ngày theo giờ máy (ánh sáng cảnh dựng theo đó). */
  readonly daytime: string;
  /** Bắt đầu thời công phu ngay (khách ngồi xuống, thầy lễ). */
  ceremony(): void;
  readonly inCeremony: boolean;
  /** Nhân vật đi vào trong chánh điện (đứng giữa lối, nhìn về bàn thờ); đã ở trong thì thôi. */
  enterHall(): Promise<boolean>;
  /** Nhân vật ra sân (giữa sân trước chánh điện); đã ở ngoài thì thôi. */
  leaveHall(): Promise<boolean>;
  /** Có chuông để thỉnh ngoài sân (lầu chuông) / trong chánh điện. */
  readonly bells: { yard: boolean; hall: boolean };
  /** Đi tới quả chuông gần nhất của không gian đó rồi thỉnh; true khi đã thỉnh. */
  ringBellAt(where: 'hall' | 'yard'): Promise<boolean>;
  /** Các ô đặt lễ vật trên bàn lễ và ô nào đã có đồ. */
  altarSlots(): { id: string; label: string; taken: boolean }[];
  /** Cầm lễ vật trên tay đi tới bàn lễ, nâng lên rồi đặt vào ô đã chọn. */
  offerItem(item: OfferItem, slotId: string): Promise<boolean>;
  /** Cầm lễ vật trên tay (null = cất đi) rồi tự đi tới trước bàn lễ; true khi đã tới. */
  holdItem(item: OfferItem | null): Promise<boolean>;
  /** Chùa có án dâng sớ. */
  readonly hasPetition: boolean;
  /** Đi tới án dâng sớ, vái rồi đặt sớ lên khay (cuộn sớ cất vào hòm). */
  offerPetition(): Promise<boolean>;
  /** Lễ vật đang cầm trên tay. */
  heldItem(): OfferItem | null;
  /**
   * Đang cầm lễ vật và đứng sát bàn lễ ⇒ toạ độ màn hình (NDC) của các ô tròn đặt được trên bàn;
   * ngược lại null. Giao diện vẽ ô tròn tại đó để chạm chọn.
   */
  altarTargets(): { id: string; label: string; taken: boolean; nx: number; ny: number }[] | null;
  /** Nâng lễ vật đang cầm ngang trán rồi đặt vào ô; trả về lễ vật đã đặt. */
  placeHeld(slotId: string): Promise<OfferItem | null>;
  chores: Chores;
  dispose(): void;
  stats: { before: number; after: number };
}

/** Đứng ngoài cách ô cửa đang mở trong khoảng này (m, bình phương) thì vẫn vẽ nội thất để nhìn lọt vào. */
const INTERIOR_PEEK2 = 18 * 18;

const POSES: Pose[] = ['idle', 'walk', 'bow', 'kneel', 'chant', 'sit', 'offer', 'sweep', 'scoop'];

/** Dựng toàn cảnh một ngôi chùa: chánh điện + sân vườn + bầu trời + khách viếng. */
/** Nhường một nhịp cho giao diện (vẽ thanh tiến trình, nhận chạm) giữa các giai đoạn dựng. */
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

/**
 * Dựng chùa theo từng giai đoạn (điện → sân → gộp → lối đi → người → chuẩn bị đồ hoạ), mỗi giai đoạn nhường
 * một nhịp và báo tiến trình ⇒ màn chờ có thanh tiến trình, không đứng hình.
 */
export async function createTempleScene(
  engine: EngineHost,
  t: TempleSceneInput,
  startAt: ViewName = 'gate',
  opts: { player?: Avatar | null; onProgress?: (p: number, label: string) => void; festive?: boolean; decor?: YardDecor[]; hour?: number; onStep?: (hard: boolean) => void; onCeremony?: (on: boolean) => void } = {},
): Promise<TempleScene> {
  const progress = async (p: number, label: string) => {
    opts.onProgress?.(p, label);
    await tick();
  };
  await progress(0.05, 'Dựng chánh điện');
  const kit = new Kit({ noEnv: !engine.scene.environment, cheap: engine.quality.tier === 'low' });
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
    lite: low,
  };
  // Bản nhẹ vẫn giữ nội thất (tượng, lư hương) vì là trọng tâm trải nghiệm
  const interiorCtx: BuildCtx = { ...ctx, lod: 'high' };

  const root = new THREE.Group();
  engine.scene.add(root);
  // 2 vùng gộp riêng: trong chánh điện nhìn vào bàn thờ thì ẩn cả vùng sân (bớt hàng chục draw + hàng chục nghìn tam giác),
  // ngoài sân thì frustum culling loại được khối điện khi quay lưng lại.
  const hallRoot = new THREE.Group();
  const yardRoot = new THREE.Group();
  // Vùng thứ 3: nội thất chánh điện (5 pho tượng điêu khắc ≈ một nửa số tam giác của cả chùa).
  // Đứng ngoài sân, cửa đóng hoặc ở xa ⇒ ẩn hẳn (không thấy được bên trong mà vẫn tốn GPU vẽ).
  const interiorRoot = new THREE.Group();
  root.add(hallRoot, yardRoot, interiorRoot);
  const smoke = new Smoke(ctx);
  engine.scene.add(smoke.points);

  // đo từng giai đoạn dựng (log trên máy để tìm chỗ chậm)
  const T0 = Date.now();
  let Tl = T0;
  const phases: string[] = [];
  const mark = (n: string) => {
    const t = Date.now();
    phases.push(`${n} ${t - Tl}`);
    Tl = t;
  };
  const hallZ = -(8 + style.size * 3);
  const hall = buildHall(hallRoot, interiorCtx, smoke, 0, hallZ);
  // Đèn trong điện giữ ở vùng vỏ điện: ẩn / hiện đèn làm đổi số đèn ⇒ three.js biên dịch lại shader (giật)
  const lights: THREE.Light[] = [];
  hall.interior.traverse((o) => (o as THREE.Light).isLight && lights.push(o as THREE.Light));
  for (const l of lights) {
    hallRoot.attach(l);
    const tgt = (l as THREE.SpotLight).target;
    if (tgt && tgt.parent && tgt.parent !== hallRoot) hallRoot.attach(tgt);
  }
  interiorRoot.attach(hall.interior);
  mark('điện');
  await progress(0.4, 'Bày sân vườn, cây cối');
  const garden = buildGarden(yardRoot, ctx, hall, hallZ);
  // rằm / mùng một: đèn lồng đỏ; mùa lễ (src/data/events.ts): trang trí riêng của mùa
  const decor: YardDecor[] = [...(opts.decor ?? []), ...(opts.festive && !opts.decor?.length ? (['red-lanterns'] as YardDecor[]) : [])];
  if (decor.length) addFestiveDecor(yardRoot, ctx, hall.front + 2, garden.gateZ - 1, decor);
  mark('sân');
  await progress(0.65, 'Sắp đặt cảnh');

  const radius = Math.max(garden.groundR * 0.55, 40);
  // ánh sáng theo giờ thật (đêm trăng, bình minh / hoàng hôn) — scene/lighting.ts
  const day = applyDaylight(engine, style, radius, opts.hour);
  const sh = optimizeStatic(hallRoot);
  const sy = optimizeStatic(yardRoot);
  const si = optimizeStatic(interiorRoot);
  const stats = { before: sh.before + sy.before + si.before, after: sh.after + sy.after + si.after };
  mark('gộp');
  await progress(0.8, 'Mở lối đi, đón khách');

  // ───── Người: lưới đi lại, đám đông, nhân vật ─────
  const grid = nav.build(...garden.navBounds);
  const spots: Spot[] = nav.spots;
  mark('lưới');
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
  mark('người');
  await progress(0.9, 'Thắp đèn');
  console.warn(`[dichua] giai đoạn (ms): ${phases.join(' · ')} · tổng ${Date.now() - T0}`);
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

  // Thầy trụ trì đứng trước điện (chạm để nghe lời nhắc); đứng yên nên khai báo như người đứng cố định
  let monk: Agent | null = null;
  {
    const side = garden.courtW > 10 ? 3.4 : 2.4;
    const p = grid.nearestFree(side, hall.front + 2.6, 2);
    if (p) {
      monk = makeAgent('monk', 'remote', p.x, p.z, 0);
      monk.y = grid.heightAt(p.x, p.z);
      crowd.add(monk);
      const look = randomPilgrim(peopleRng, style.key);
      setLook('monk', { ...look, gender: 'male', hair: 'bald', height: 1.7, monk: MONASTIC[style.key] ?? MONASTIC['bac-tong'] });
    }
  }
  // Giờ công phu: khuya / chiều theo giờ máy thì bắt đầu ngay, ngoài ra cứ ~4 phút một thời ngắn
  const CEREMONY = 50;
  let ceremonyT = isChantHour(opts.hour ?? new Date().getHours()) ? 6 : 240;
  let ceremonyLeft = 0;
  const startCeremony = () => {
    ceremonyLeft = CEREMONY;
    crowd.ceremony(CEREMONY - 8);
    if (monk) setPose(monk, 'bow');
    opts.onCeremony?.(true);
  };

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
  /**
   * Trong chánh điện camera đứng cố định ở góc bao quát (cửa nhìn vào), chỉ lia nhẹ theo nhân vật:
   * không áp sát, không chúi xuống nền gạch khi đi lại.
   */
  let hallCam = false;
  const cam = cameraRules({ camera: engine.camera, controls: c, hall, hallZ, groundR: garden.groundR });
  const { limits, relax, fitFov, inHall, keepInHall } = cam;
  if (!available.includes(startAt)) startAt = 'inside';
  engine.setView(views[startAt]);
  fitFov(startAt);
  limits(startAt);

  // Vòng sáng tại chỗ vừa chạm (phản hồi chạm: tỏa ra rồi mờ dần)
  const tapRing = new THREE.Mesh(kit.track(new THREE.RingGeometry(0.22, 0.3, 28)), kit.std(0xffe2a0, { emissive: 0xffc060, emissiveIntensity: 1, transparent: true, opacity: 0, side: THREE.DoubleSide }));
  tapRing.rotation.x = -Math.PI / 2;
  tapRing.userData.dynamic = true;
  tapRing.visible = false;
  engine.scene.add(tapRing);
  let tapT = -1;
  let lastStep = 0;
  const showTapRing = (x: number, y: number, z: number) => {
    tapRing.position.set(x, y + 0.03, z);
    tapRing.visible = true;
    tapT = 0;
  };

  // ───── Cập nhật mỗi khung hình ─────
  const head = new THREE.Vector3();
  const tmpV = new THREE.Vector3();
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
      release();
      player.snap = undefined;
      player.onArrive = undefined;
      player.dest = undefined;
      player.path = [{ x: player.x + (dx / len) * 0.6, z: player.z + (dz / len) * 0.6 }];
      setPose(player, 'walk');
    }
    if (ceremonyLeft > 0) {
      ceremonyLeft -= dt;
      if (ceremonyLeft <= 0) {
        if (monk) setPose(monk, 'idle');
        opts.onCeremony?.(false);
        ceremonyT = 240;
      }
    } else if ((ceremonyT -= dt) <= 0) startCeremony();
    crowd.update(dt);
    if (player && opts.onStep) {
      // mỗi bước (phase tăng 1) phát 1 tiếng chân; trong điện sàn gỗ / gạch ⇒ tiếng cứng
      const st = Math.floor(player.phase);
      if (st !== lastStep) {
        if (player.pose === 'walk') opts.onStep(inHall(player.x, player.z));
        lastStep = st;
      }
    }
    view.update(crowd.agents, time);
    // ẩn vùng sân khi camera ở trong điện và nhìn vào trong (cửa ở sau lưng ⇒ sân không lọt vào khung hình)
    const cp = engine.camera.position;
    const camInHall = inHall(cp.x, cp.z);
    yardRoot.visible = !(camInHall && c.target.z - cp.z < -0.3 && Math.abs(c.target.x - cp.x) < Math.abs(c.target.z - cp.z) * 1.2);
    // nội thất: chỉ vẽ khi camera trong điện, hoặc đứng gần một ô cửa đang mở (nhìn lọt vào trong)
    interiorRoot.visible = camInHall || hall.doors.some((d) => d.open > 0.02 && cp.distanceToSquared(d.center) < INTERIOR_PEEK2);
    updateDoors(hall.doors, crowd.agents, dt);
    if (tapT >= 0) {
      tapT += dt;
      const k = Math.min(1, tapT / 0.7);
      tapRing.scale.setScalar(0.6 + k * 1.2);
      (tapRing.material as THREE.MeshStandardMaterial).opacity = 0.9 * (1 - k);
      if (k >= 1) {
        tapT = -1;
        tapRing.visible = false;
      }
    }
    if (player && hallCam) {
      if (!inHall(player.x, player.z)) {
        hallCam = false;
        void api.follow();
      } else {
        const ov = hall.overview;
        const tx = ov.target.x + (player.x - ov.target.x) * 0.35;
        c.target.x += (tx - c.target.x) * Math.min(1, dt * 2);
      }
    }
    if (player) {
      if (following) {
        head.set(player.x, player.y + 1.45, player.z);
        engine.camera.position.add(tmpV.subVectors(head, c.target));
        c.target.copy(head);
        // trong chánh điện: camera không lọt ra sau tượng / xuyên tường (màn đen)
        if (inHall(player.x, player.z)) keepInHall(engine.camera.position);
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
    chant: ['pray', 'offer'],
    donate: ['donate'],
    sit: ['cushion'],
  };

  // ───── Lễ vật trên bàn lễ: mỗi ô 1 món; đặt vào ô đã có đồ thì thay món cũ ─────
  const offerRoot = new THREE.Group();
  offerRoot.userData.dynamic = true;
  hall.interior.add(offerRoot);
  const slotObjs = new Map<string, THREE.Group>();
  let held: THREE.Group | null = null;
  let heldInfo: OfferItem | null = null;
  /** Đã tới trước bàn lễ và camera đã nhìn cận bàn ⇒ mới hiện ô đặt lễ vật (đang đi thì chưa). */
  let heldReady = false;
  /** Ôm hoa (bó hoa, bỏ bình) hay bưng bằng hai tay (mâm quả, đèn, chậu lan). */
  const carryOf = (item: OfferItem) => (item.kind === 'flower' && item.id !== 'hoa-lan' ? 'flowers' : 'tray');
  const takeInHand = (item: OfferItem | null) => {
    held?.removeFromParent();
    held = null;
    heldInfo = item;
    heldReady = false;
    if (player) player.carry = item ? carryOf(item) : undefined;
    if (!item) return;
    const obj = buildOffering(kit, item.id, item.kind, item.color);
    const wrap = new THREE.Group(); // khung để nghiêng / dời gốc bó hoa
    wrap.add(obj);
    if (carryOf(item) === 'flowers') {
      for (const c of obj.children) if (c.userData.vase) c.visible = false;
      obj.position.y = -(obj.userData.vaseTop ?? 0.25) - 0.05; // cuống hoa nằm trong tay
      obj.rotation.x = -0.35; // ngả vào vai
      wrap.scale.setScalar(1.05); // bó sen cầm tay to cỡ thật, nhìn rõ trong khung cận
    } else wrap.scale.setScalar(0.8);
    held = wrap;
    engine.scene.add(held);
  };
  /** Chỗ đứng trước bàn lễ (spot "offer" gần giữa nhất). */
  const altarStand = () => spots.filter((s) => s.kind === 'offer').sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0];
  const nearAltar = () => {
    if (!player || !heldInfo) return false;
    const off = hall.offering;
    return Math.hypot(player.x - off.x, player.z - off.z) < 2.8 && player.z > off.z;
  };
  const slotWorld = new THREE.Vector3();
  // Ô đặt lễ vật: vòng sáng nằm cố định trên mặt bàn lễ, chỉ hiện khi đang cầm lễ vật đứng sát bàn
  const markers = new THREE.Group();
  markers.userData.dynamic = true;
  markers.visible = false;
  hall.interior.add(markers);
  {
    const ringGeo = kit.track(new THREE.RingGeometry(0.1, 0.145, 32));
    const dotGeo = kit.track(new THREE.CircleGeometry(0.1, 24));
    const ringMat = kit.std(0xffd27a, { emissive: 0xffb840, emissiveIntensity: 1, transparent: true, opacity: 0.95, side: THREE.DoubleSide });
    const dotMat = kit.std(0xffe7b0, { emissive: 0xffc860, emissiveIntensity: 0.5, transparent: true, opacity: 0.3, side: THREE.DoubleSide });
    for (const sl of ALTAR_SLOTS) {
      const p = local(sl.x, 0.02, sl.z);
      for (const [geo, mat] of [[ringGeo, ringMat], [dotGeo, dotMat]] as const) {
        const m = new THREE.Mesh(geo, mat);
        m.position.copy(p);
        m.rotation.x = -Math.PI / 2;
        m.userData.slot = sl.id;
        m.renderOrder = 2;
        markers.add(m);
      }
    }
  }
  function place(item: { id: string; kind: OfferingKind; color: number }, slotId?: string): void {
    const sl = ALTAR_SLOTS.find((x) => x.id === slotId) ?? ALTAR_SLOTS.find((x) => !slotObjs.has(x.id)) ?? ALTAR_SLOTS[0];
    slotObjs.get(sl.id)?.removeFromParent();
    const g = buildOffering(kit, item.id, item.kind, item.color);
    g.position.copy(local(sl.x, 0, sl.z));
    slotObjs.set(sl.id, g);
    offerRoot.add(g);
  }
  const handFwd = new THREE.Vector3();
  const handPos = new THREE.Vector3();
  /** Đang đặt lễ vật: bay từ tay tới ô trên bàn (vòng cung thấp) rồi mới đặt hẳn xuống. */
  let placing: { to: THREE.Vector3; t0: number } | null = null;
  updaters.push((t) => {
    flickerFlames(offerRoot, t);
    markers.visible = heldReady && nearAltar();
    if (markers.visible) {
      const s = 1 + Math.sin(t * 3) * 0.07;
      for (const m of markers.children) m.scale.set(s, s, s);
    }
    if (!held || !player) return;
    handFwd.set(Math.sin(player.yaw), 0, Math.cos(player.yaw));
    // vị trí khớp với tay: ôm hoa áp ngực; bưng mâm trên hai bàn tay; đang nâng (offer) thì đưa ngang trán
    // khớp với thế tay trong pose.ts (BOUQUET / TRAY, nâng lên BROW khi dâng)
    const k = player.carry === 'flowers' ? { y: 1.1, f: 0.22 } : { y: 1.09, f: 0.38 };
    const lift = player.pose === 'offer' ? 0.4 : 0;
    handPos.set(player.x, player.y + k.y + lift, player.z).addScaledVector(handFwd, lift ? 0.22 : k.f);
    if (placing) {
      if (placing.t0 < 0) placing.t0 = t;
      const e = Math.min(1, (t - placing.t0) / 0.9);
      const s = e * e * (3 - 2 * e);
      held.position.lerpVectors(handPos, placing.to, s);
      held.position.y += Math.sin(Math.PI * s) * 0.12;
    } else held.position.copy(handPos);
    held.rotation.y = player.yaw;
    flickerFlames(held, t);
  });

  /** Đi tới đúng bồ đoàn đã chọn rồi ngồi. */
  function sitOn(sp: Spot): void {
    if (!player || !sp.snap) return;
    release();
    sp.taken = 'me';
    const snap = sp.snap;
    const ok = goTo(player, grid, sp, {
      yaw: sp.yaw,
      snap,
      onArrive: (a) => {
        if (Math.hypot(a.x - snap.x, a.z - snap.z) > 0.1) return release();
        a.goalYaw = sp.yaw;
        setPose(a, 'sit');
      },
    });
    if (!ok) release();
    if (!following) void api.follow();
  }

  // ───── Công quả quét sân ─────
  let phase: ChorePhase = 'idle';
  let carried = 0;
  let clock = 0;
  /** Đi tới (x, z); resolve true khi tới nơi (hoặc false nếu không có đường / bị kẹt quá lâu). */
  /** Đi tới (x, z). `cam` = camera chạy theo người (tắt khi người gọi tự đặt góc nhìn, ví dụ chọn góc Quan Âm). */
  const walkTo = (x: number, z: number, yaw?: number, cam = true) =>
    new Promise<boolean>((resolve) => {
      if (!player) return resolve(false);
      const p = player;
      release();
      p.snap = undefined;
      const dest = grid.walkable(x, z) ? { x, z } : grid.nearestFree(x, z, 3);
      if (!dest) return resolve(false);
      // xa (từ chánh điện ra góc sân, từ giữa điện tới chuông) ⇒ "đi nhanh" tới cách đích ~2 m rồi bước nốt,
      // để mọi việc phản hồi trong vài giây kể cả trên máy yếu
      const far = Math.hypot(p.x - dest.x, p.z - dest.z);
      if (far > 6) {
        const k = 2 / far;
        const near = grid.nearestFree(dest.x + (p.x - dest.x) * k, dest.z + (p.z - dest.z) * k, 2);
        if (near && Math.hypot(near.x - dest.x, near.z - dest.z) < 4) {
          p.x = near.x;
          p.z = near.z;
          p.y = grid.heightAt(near.x, near.z);
        }
      }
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
      if (cam && !following) void api.follow();
    });
  const atBin = () => walkTo(garden.bin.x - 0.9, garden.bin.z + 0.2, Math.PI / 2);
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  // Chổi / ky theo tay nhân vật:
  // - cầm chổi đi: dựng gần thẳng bên tay phải
  // - quét: đầu chổi sát đất trước mặt, đưa qua đưa lại
  // - hốt: ky đặt sát đất trước mặt, chổi lùa rác vào ky
  // - đang mang rác: ky xách bên tay trái, có đống lá trong ky
  let act: 'none' | 'sweep' | 'scoop' = 'none';
  const fwd = new THREE.Vector3();
  const left = new THREE.Vector3();
  const hand = new THREE.Vector3();
  const tip = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const UPV = new THREE.Vector3(0, 1, 0);
  updaters.push((_t, dt) => {
    clock += dt;
    const show = !!player && phase !== 'idle';
    tools.broom.visible = show;
    tools.pan.visible = show && (carried > 0 || act === 'scoop');
    if (!show || !player) return;
    const p = player;
    fwd.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    left.set(fwd.z, 0, -fwd.x);
    const gy = p.y;
    if (act === 'sweep') {
      const w = Math.sin(clock * 6);
      tip.set(p.x, gy + 0.06, p.z).addScaledVector(fwd, 0.8).addScaledVector(left, w * 0.45);
      hand.set(p.x, gy + 0.95, p.z).addScaledVector(fwd, 0.28).addScaledVector(left, -0.1);
    } else if (act === 'scoop') {
      tip.set(p.x, gy + 0.06, p.z).addScaledVector(fwd, 1.0 + Math.sin(clock * 4) * 0.15).addScaledVector(left, -0.15);
      hand.set(p.x, gy + 0.8, p.z).addScaledVector(fwd, 0.45).addScaledVector(left, -0.2);
    } else {
      tip.set(p.x, gy + 0.18, p.z).addScaledVector(left, -0.34).addScaledVector(fwd, 0.18);
      hand.set(p.x, gy + 1.0, p.z).addScaledVector(left, -0.3).addScaledVector(fwd, 0.22);
    }
    axis.subVectors(hand, tip).normalize();
    tools.broom.position.copy(tip);
    tools.broom.quaternion.setFromUnitVectors(UPV, axis);
    if (act === 'scoop') {
      tools.pan.position.set(p.x, gy + 0.01, p.z).addScaledVector(fwd, 0.62);
      tools.pan.rotation.set(0, p.yaw, 0);
    } else {
      tools.pan.position.set(p.x, gy + 0.42, p.z).addScaledVector(left, 0.32).addScaledVector(fwd, 0.08);
      tools.pan.rotation.set(0, p.yaw + Math.PI / 2, 0);
    }
    tools.heap.visible = carried > 0;
    tools.heap.scale.set(Math.min(1.4, 0.5 + carried / 40), Math.min(0.9, 0.25 + carried / 80), Math.min(1.3, 0.45 + carried / 40));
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
      player!.carry = 'broom';
      return true;
    },
    sweep: async () => {
      if (phase === 'idle' || !player) return 0;
      const pile = leaves.pile();
      const near = leaves.nearest(pile?.x ?? player.x, pile?.z ?? player.z);
      if (!near) return 0;
      if (!(await walkTo(near.x, near.z + 0.7, Math.PI))) return 0;
      act = 'sweep';
      setPose(player, 'sweep');
      const n = leaves.sweep(player.x, player.z - 0.5, 2.6);
      await wait(2400);
      act = 'none';
      if (player.pose === 'sweep') setPose(player, 'idle');
      return n;
    },
    scoop: async () => {
      const pile = leaves.pile();
      if (phase === 'idle' || !pile || !player) return 0;
      if (!(await walkTo(pile.x, pile.z + 0.75, Math.PI))) return 0;
      act = 'scoop';
      setPose(player, 'scoop');
      await wait(1800);
      const n = leaves.scoop();
      carried += n;
      act = 'none';
      if (player.pose === 'scoop') setPose(player, 'idle');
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
      if (player) player.carry = undefined;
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
      hallCam = name === 'hall';
      relax();
      fitFov(name);
      await engine.flyTo(views[name]);
      limits(name);
    },
    follow: async () => {
      if (!player) return;
      if (hallCam && inHall(player.x, player.z)) return; // đã ở góc bao quát chánh điện
      relax();
      if (inHall(player.x, player.z) || (player.dest && inHall(player.dest.x, player.dest.z))) {
        // trong điện: góc bao quát cố định từ cửa nhìn vào, chỉ lia nhẹ theo người
        following = false;
        hallCam = true;
        fitFov('hall');
        await engine.flyTo(views.hall, 1);
        limits('hall');
        return;
      }
      hallCam = false;
      const tgt = new THREE.Vector3(player.x, player.y + 1.45, player.z);
      let pos: THREE.Vector3;
      {
        const back = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw)).multiplyScalar(-5.5);
        pos = tgt.clone().add(back).setY(tgt.y + 2.2);
      }
      fitFov('follow');
      await engine.flyTo({ pos, target: tgt }, 1.2);
      following = true;
      limits('follow');
    },
    perform: (act, o = {}) =>
      new Promise((done) => {
        if (!player) return done(false);
        const p = player;
        // Không bao giờ treo: quá 15 s chưa tới chỗ (kẹt đông người, bị lệnh đi khác thay thế) ⇒ báo không được
        let settled = false;
        const resolve = (v: boolean) => {
          if (settled) return;
          settled = true;
          clearInterval(watch);
          done(v);
        };
        // kẹt = 6 s không nhích được 0.3 m (máy chậm đi lâu vẫn được, miễn là còn đi); trần 60 s
        const t0 = Date.now();
        let lastMove = t0;
        let lx = p.x;
        let lz = p.z;
        const watch = setInterval(() => {
          const now = Date.now();
          if (Math.hypot(p.x - lx, p.z - lz) > 0.3) {
            lx = p.x;
            lz = p.z;
            lastMove = now;
          }
          if (now - lastMove > 6000 || now - t0 > 60000 || (p.onArrive !== mine && !settled && p.pose === 'walk')) {
            release();
            resolve(false);
          }
        }, 400);
        let mine: ((a: Agent) => void) | undefined;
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
        mine = (a: Agent) => {
            if (Math.hypot(a.x - (s.snap?.x ?? s.x), a.z - (s.snap?.z ?? s.z)) > 0.7) {
              release();
              return resolve(false);
            }
            a.goalYaw = s.yaw;
            setPose(a, act === 'donate' ? 'bow' : act);
            if (o.hold) setTimeout(() => a.pose === (act === 'donate' ? 'bow' : act) && api.standUp(), o.hold * 1000);
            resolve(true);
        };
        const ok = goTo(p, grid, s, { yaw: s.yaw, snap: s.snap, onArrive: mine });
        if (!ok) {
          release();
          resolve(false);
        }
        if (!following) void api.follow();
      }),
    standUp: () => {
      if (!player) return;
      // giữ chỗ (bồ đoàn / chỗ lễ) tới khi đi chỗ khác ⇒ người khác không chen vào chỗ mình vừa đứng dậy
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
    offerFlower: (color = 0xf2a6b8) => place({ id: 'hoa-sen', kind: 'flower', color }),
    offerFruit: (color = 0xff8c1a) => place({ id: 'mam-ngu-qua', kind: 'fruit', color }),
    lightLamp: () => place({ id: 'den-sen', kind: 'lamp', color: 0xffb347 }),
    tapScreen: (nx, ny) => {
      if (!player) return null;
      // đang cầm lễ vật sát bàn: chạm gần ô nào trên bàn ⇒ đặt vào ô đó. Chạm trượt ra ngoài thì đứng yên
      // (trước đây chạm trượt = đi tới chỗ chạm ⇒ nhân vật bỏ bàn thờ đi ra, các ô biến mất)
      if (heldInfo && nearAltar()) {
        if (!heldReady) return 'hold';
        const t = api.altarTargets();
        let best: string | null = null;
        let bd = 0.32;
        for (const o of t ?? []) {
          const d = Math.hypot((o.nx - nx) * engine.camera.aspect, o.ny - ny);
          if (d < bd) {
            bd = d;
            best = o.id;
          }
        }
        return best ? `slot:${best}` : 'hold';
      }
      // chạm thầy ⇒ lại gần nghe lời nhắc
      if (monk) {
        const v = new THREE.Vector3(monk.x, monk.y + 1.1, monk.z).project(engine.camera);
        if (v.z < 1 && Math.hypot((v.x - nx) * engine.camera.aspect, v.y - ny) < 0.13) {
          release();
          const to = grid.nearestFree(monk.x, monk.z + 1.3, 1.5);
          if (to && Math.hypot(player.x - monk.x, player.z - monk.z) > 2) goTo(player, grid, to, { yaw: Math.PI });
          return 'monk';
        }
      }
      // chạm cửa chánh điện ⇒ bước vào điện
      if (hall.doors.length) {
        const ray = new THREE.Raycaster();
        ray.setFromCamera(new THREE.Vector2(nx, ny), engine.camera);
        const leaves = hall.doors.flatMap((d) => d.hinges);
        const h = ray.intersectObjects(leaves, true)[0];
        if (h) return 'door';
      }
      const hit = pick(nx, ny);
      if (!hit) return null;
      // trúng bồ đoàn? (tâm bồ đoàn trong ~0.45 m quanh điểm chạm)
      let best: Spot | null = null;
      let bd = 0.45;
      for (const sp of spots) {
        if (sp.kind !== 'cushion' || !sp.snap) continue;
        const d = Math.hypot(sp.snap.x - hit.x, sp.snap.z - hit.z);
        if (d < bd) {
          bd = d;
          best = sp;
        }
      }
      if (best) {
        if (best.taken && best.taken !== 'me') return 'taken';
        sitOn(best);
        return 'sit';
      }
      release();
      const ok = goTo(player, grid, hit);
      if (ok) showTapRing(hit.x, grid.heightAt(hit.x, hit.z), hit.z);
      if (ok && !following) void api.follow();
      return ok ? 'walk' : null;
    },
    daytime: day.label,
    ceremony: () => {
      if (ceremonyLeft <= 0) startCeremony();
    },
    get inCeremony() {
      return ceremonyLeft > 0;
    },
    isWalking: () => !!player && player.pose === 'walk' && player.path.length > 0,
    zone: () => (player && inHall(player.x, player.z) ? 'hall' : 'yard'),
    enterHall: async () => {
      if (!player) return false;
      if (inHall(player.x, player.z)) return true;
      const ok = await walkTo(0, hall.front - 3.5, Math.PI, false);
      return ok && inHall(player.x, player.z);
    },
    leaveHall: async () => {
      if (!player) return false;
      if (!inHall(player.x, player.z)) return true;
      return walkTo(0, hall.front + 3, Math.PI, false);
    },
    bells: { yard: !!garden.bell, hall: !!hall.bell },
    ringBellAt: async (where) => {
      const b = where === 'hall' ? hall.bell ?? garden.bell : garden.bell ?? hall.bell;
      if (!b || !player) return false;
      const p = b.group.getWorldPosition(new THREE.Vector3());
      // đứng chếch phía trước quả chuông, về phía giữa sân / giữa điện
      const toward = new THREE.Vector3(-p.x, 0, (where === 'hall' ? hallZ : garden.courtMidZ) - p.z).normalize();
      const spot = grid.nearestFree(p.x + toward.x * 1.3, p.z + toward.z * 1.3, 2.5);
      if (!spot) return false;
      if (!(await walkTo(spot.x, spot.z, Math.atan2(p.x - spot.x, p.z - spot.z)))) return false;
      setPose(player, 'offer');
      await wait(500);
      b.ring();
      await wait(1200);
      if (player.pose === 'offer') setPose(player, 'idle');
      return true;
    },
    altarSlots: () => ALTAR_SLOTS.map((x) => ({ id: x.id, label: x.label, taken: slotObjs.has(x.id) })),
    heldItem: () => heldInfo,
    hasPetition: !!garden.petition,
    offerPetition: async () => {
      const f = garden.petition;
      if (!f || !player) return false;
      if (!(await walkTo(f.stand.x, f.stand.z, f.yaw))) return false;
      const pl = player;
      pl.goalYaw = f.yaw;
      setPose(pl, 'offer');
      await wait(1200);
      f.place(4.5);
      await wait(1600);
      if (pl.pose === 'offer') setPose(pl, 'idle');
      return true;
    },
    holdItem: async (item) => {
      if (!player) return false;
      takeInHand(item);
      if (!item) return true;
      const mine = heldInfo;
      if (!(await api.enterHall())) return false;
      const st = altarStand();
      if (!st) return false;
      // bước sát mép bàn lễ (như người thật đặt lễ vật), không đứng xa như chỗ lạy
      const ok = (await walkTo(st.x, st.z - 0.45, st.yaw)) || (await walkTo(st.x, st.z, st.yaw));
      if (heldInfo && nearAltar()) {
        // nhìn qua vai phải người chơi, hơi cao: thấy tay cầm lễ vật, mặt bàn lễ và tượng phía sau;
        // người chơi nằm lệch trái khung hình nên không che các ô đặt lễ vật
        const off = hall.offering;
        following = false;
        hallCam = false;
        relax();
        fitFov('inside');
        await engine.flyTo({ pos: new THREE.Vector3(off.x + 1.15, off.y + 1.15, off.z + 2.05), target: new THREE.Vector3(off.x - 0.2, off.y + 0.05, off.z - 0.2) }, 0.8);
        if (heldInfo === mine) heldReady = true;
      } else if (!following) void api.follow();
      return ok;
    },
    altarTargets: () => {
      if (!heldReady || !nearAltar()) return null;
      const cam = engine.camera;
      return ALTAR_SLOTS.map((sl) => {
        slotWorld.copy(local(sl.x, 0.04, sl.z));
        hall.interior.localToWorld(slotWorld).project(cam);
        return { id: sl.id, label: sl.label, taken: slotObjs.has(sl.id), nx: slotWorld.x, ny: slotWorld.y };
      }).filter((t) => Math.abs(t.nx) < 1 && Math.abs(t.ny) < 1);
    },
    placeHeld: async (slotId) => {
      const item = heldInfo;
      if (!player || !item) return null;
      // dâng ngay tại chỗ đang đứng trước bàn lễ: quay mặt vào bàn, nâng ngang trán rồi đặt (không phải giành chỗ)
      const pl = player;
      pl.path = [];
      pl.dest = undefined;
      pl.onArrive = undefined;
      pl.goalYaw = Math.atan2(hall.offering.x - pl.x, hall.offering.z - pl.z);
      setPose(pl, 'offer');
      await wait(700); // nâng lễ vật ngang trán
      const sl = ALTAR_SLOTS.find((x) => x.id === slotId) ?? ALTAR_SLOTS.find((x) => !slotObjs.has(x.id)) ?? ALTAR_SLOTS[0];
      placing = { to: hall.interior.localToWorld(local(sl.x, 0, sl.z)), t0: -1 };
      await wait(950); // đưa lễ vật xuống đặt vào ô
      placing = null;
      setTimeout(() => pl.pose === 'offer' && setPose(pl, 'idle'), 900);
      takeInHand(null);
      place(item, sl.id);
      // lùi camera vừa đủ thấy người, lễ vật vừa đặt và tượng; không bay về góc cửa điện
      // (bay ra cửa trông như nhân vật bỏ đi ra ngoài)
      const off = hall.offering;
      void engine.flyTo({ pos: new THREE.Vector3(off.x + 0.7, off.y + 1.45, off.z + 3.6), target: new THREE.Vector3(off.x, off.y + 0.55, off.z - 0.8) }, 1.1);
      return item;
    },
    offerItem: async (item, slotId) => {
      if (!player) return false;
      takeInHand(item);
      const drop = () => takeInHand(null);
      const ok = await api.perform('offer', { hold: 3 });
      if (!ok) {
        drop();
        return false;
      }
      await wait(1300); // nâng lễ vật ngang trán rồi mới đặt
      drop();
      place(item, slotId);
      return true;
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
