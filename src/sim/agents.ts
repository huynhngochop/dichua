import type { NavGrid, P2 } from './navgrid';

/** Tư thế / hoạt động của một người trong chùa. */
/** kneel = lạy (ngũ thể đầu địa), chant = quỳ thẳng chắp tay tụng kinh, bow = đứng vái. */
export type Pose = 'idle' | 'walk' | 'bow' | 'kneel' | 'chant' | 'sit' | 'offer' | 'sweep' | 'scoop';
/** Đồ đang cầm trên tay: lễ vật (hai tay nâng trước ngực) hoặc chổi (cầm chéo). */
/** Đồ đang cầm: ôm bó hoa trước ngực, bưng mâm / đèn bằng hai tay, vác chổi. */
export type Carry = 'flowers' | 'tray' | 'broom';

export interface Agent {
  id: string;
  kind: 'player' | 'npc' | 'remote';
  x: number;
  z: number;
  y: number;
  yaw: number;
  r: number;
  speed: number;
  pose: Pose;
  /** Thời gian đã ở tư thế hiện tại (giây). */
  poseT: number;
  /** Pha bước chân (tăng theo quãng đường). */
  phase: number;
  path: P2[];
  /** Hướng mặt mong muốn khi tới nơi (rad). */
  goalYaw?: number;
  /** Điểm đứng/ngồi cuối cùng nằm trên đồ vật (bồ đoàn) — bước ngắn cuối, bỏ qua lưới. */
  snap?: P2 & { y: number };
  onArrive?: (a: Agent) => void;
  /** Mục tiêu nhận qua mạng (người chơi khác). */
  net?: { x: number; z: number; yaw: number; pose: Pose };
  stuckT: number;
  lastProgress: P2;
  replans: number;
  /** Đang đứng nhường đường (giây còn lại) khi kẹt với người khác. */
  waitT?: number;
  dest?: P2;
  /** Đang bước ra khỏi đồ vật (vừa đứng dậy khỏi bồ đoàn) — được phép đi qua ô bị chặn tới khi ra lối trống. */
  leaving?: boolean;
  /** Đồ đang cầm (ảnh hưởng tư thế tay khi đứng / đi). */
  carry?: Carry;
}

export function makeAgent(id: string, kind: Agent['kind'], x: number, z: number, yaw = 0): Agent {
  return { id, kind, x, z, y: 0, yaw, r: 0.3, speed: kind === 'player' ? 1.6 : 1.05 + Math.random() * 0.25, pose: 'idle', poseT: 0, phase: Math.random() * 10, path: [], stuckT: 0, lastProgress: { x, z }, replans: 0 };
}

export function setPose(a: Agent, p: Pose): void {
  if (a.pose !== p) {
    a.pose = p;
    a.poseT = 0;
  }
}

/** Đặt đích đi tới; trả về false nếu không có đường. */
export function goTo(a: Agent, grid: NavGrid, dest: P2, opts: { yaw?: number; snap?: P2 & { y: number }; onArrive?: (a: Agent) => void } = {}): boolean {
  const path = grid.findPath({ x: a.x, z: a.z }, dest);
  a.goalYaw = opts.yaw;
  a.snap = opts.snap;
  a.onArrive = opts.onArrive;
  a.dest = dest;
  a.replans = 0;
  a.waitT = 0;
  a.leaving = !grid.walkable(a.x, a.z);
  if (!path) {
    a.path = [];
    return false;
  }
  a.path = path;
  setPose(a, 'walk');
  return true;
}

const angleTo = (from: number, to: number) => {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

/**
 * Cập nhật vị trí mọi người: đi theo đường, tránh nhau, trượt dọc vật cản,
 * không bao giờ bước vào ô bị chặn hay leo nền cao không qua bậc.
 */
export function stepAgents(list: Agent[], grid: NavGrid, dt: number): void {
  for (const a of list) {
    a.poseT += dt;
    if (a.kind === 'remote') {
      stepRemote(a, grid, dt);
      continue;
    }
    let vx = 0;
    let vz = 0;
    if (a.pose === 'walk' && a.waitT && a.waitT > 0) {
      a.waitT -= dt; // đứng nhường: không tự đi, chỉ bị đẩy tách ra
    } else if (a.pose === 'walk') {
      if (a.path.length) {
        const n = a.path[0];
        const dx = n.x - a.x;
        const dz = n.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.08) a.path.shift();
        else {
          const sp = Math.min(a.speed, d / dt) * (a.path.length === 1 ? Math.min(1, 0.4 + d) : 1);
          vx = (dx / d) * sp;
          vz = (dz / d) * sp;
        }
      } else if (a.snap) {
        // bước cuối lên bồ đoàn / chỗ lễ (ngắn, có kiểm soát)
        const dx = a.snap.x - a.x;
        const dz = a.snap.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.04) {
          a.x = a.snap.x;
          a.z = a.snap.z;
          arrive(a);
        } else {
          const sp = Math.min(0.6, d / dt);
          a.x += (dx / d) * sp * dt;
          a.z += (dz / d) * sp * dt;
          a.phase += (sp * dt) / 0.7;
          a.yaw += angleTo(a.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 8);
        }
        a.y += (a.snap.y - a.y) * Math.min(1, dt * 6);
        continue;
      } else arrive(a);
    }

    // Tách nhau ra (người đang ngồi/quỳ là "cột" cố định, người khác phải né)
    let sx = 0;
    let sz = 0;
    if (!isFixed(a)) {
      const ra = rank(a);
      for (const b of list) {
        if (b === a || rank(b) < ra) continue; // người đứng yên không bị người đang đi xô
        const dx = a.x - b.x;
        const dz = a.z - b.z;
        const min = a.r + b.r + 0.08;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min && d2 > 1e-8) {
          const d = Math.sqrt(d2);
          const push = (min - d) / min;
          const w = b.kind === 'remote' || b.pose !== 'walk' ? 2.5 : 1.4;
          sx += (dx / d) * push * w;
          sz += (dz / d) * push * w;
        }
      }
    }

    const nx = a.x + (vx + sx) * dt;
    const nz = a.z + (vz + sz) * dt;
    const moved = tryMove(a, grid, nx, nz);
    if (moved > 0 && a.pose === 'walk') a.phase += moved / 0.72;

    // Hướng mặt
    if (vx * vx + vz * vz > 0.01) a.yaw += angleTo(a.yaw, Math.atan2(vx, vz)) * Math.min(1, dt * 7);
    else if (a.goalYaw !== undefined && a.pose !== 'walk') a.yaw += angleTo(a.yaw, a.goalYaw) * Math.min(1, dt * 4);

    // Kẹt (bị người khác chắn lối lâu): lần lẻ đứng nhường một quãng ngẫu nhiên (phá thế kẹt đối xứng
    // ở khe hẹp), lần chẵn tìm đường lại; kẹt quá lâu (~15 s) thì thôi.
    if (a.pose === 'walk' && !(a.waitT && a.waitT > 0)) {
      a.stuckT += dt;
      if (a.stuckT > 1.5) {
        const prog = Math.hypot(a.x - a.lastProgress.x, a.z - a.lastProgress.z);
        a.lastProgress = { x: a.x, z: a.z };
        a.stuckT = 0;
        if (prog < 0.25 && a.dest) {
          if (++a.replans > 8) {
            a.path = [];
            a.snap = undefined;
            arrive(a);
          } else if (a.replans % 2) a.waitT = 0.5 + Math.random() * 1.5;
          else a.path = grid.findPath({ x: a.x, z: a.z }, a.dest) ?? [];
        }
      }
    }
    a.y += (grid.heightAt(a.x, a.z) - a.y) * Math.min(1, dt * 10);
  }
  resolveOverlaps(list, grid);
}

const isFixed = (a: Agent) => a.kind === 'remote' || a.pose === 'sit' || a.pose === 'kneel' || a.pose === 'chant' || a.pose === 'bow' || a.pose === 'offer' || (!!a.snap && !a.path.length);

/**
 * Ai phải nhường khi chạm nhau: đang lễ / ngồi (2) > đứng yên (1) > đang đi (0).
 * Người hạng thấp hơn tự lùi ra hết; cùng hạng thì chia đôi; hai người cùng đang lễ thì giữ nguyên.
 * ⇒ người đứng trước bàn thờ không bị người đi tới đẩy đi.
 */
const rank = (a: Agent) => (isFixed(a) ? 2 : a.pose === 'walk' && (a.path.length || a.snap) ? 0 : 1);

/** Ràng buộc cứng: không 2 người nào chồng lên nhau (người đang ngồi/lạy/đứng yên không bị xô). */
function resolveOverlaps(list: Agent[], grid: NavGrid): void {
  for (let it = 0; it < 2; it++) {
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const min = a.r + b.r;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2) || 1e-4;
        const ux = d2 > 1e-8 ? dx / d : 1;
        const uz = d2 > 1e-8 ? dz / d : 0;
        const over = min - d + 0.005;
        const ra = rank(a);
        const rb = rank(b);
        if (ra === 2 && rb === 2) continue;
        const wa = ra > rb ? 0 : ra < rb ? 1 : 0.5;
        const wb = 1 - wa;
        if (wa) tryMove(a, grid, a.x - ux * over * wa, a.z - uz * over * wa);
        if (wb) tryMove(b, grid, b.x + ux * over * wb, b.z + uz * over * wb);
        // người phải nhường bị tường chặn ⇒ người kia nhích nốt phần còn chồng (trừ người đang lễ / ngồi)
        const rest = min - Math.hypot(b.x - a.x, b.z - a.z);
        if (rest > 0.01) {
          if (wa === 0 && ra < 2) tryMove(a, grid, a.x - ux * rest, a.z - uz * rest);
          else if (wb === 0 && rb < 2) tryMove(b, grid, b.x + ux * rest, b.z + uz * rest);
        }
      }
    }
  }
}

/** Di chuyển có trượt: thử thẳng, rồi từng trục. Trả về quãng đã đi. */
function tryMove(a: Agent, grid: NavGrid, nx: number, nz: number): number {
  const ox = a.x;
  const oz = a.z;
  if (a.leaving) {
    // bước xuống khỏi đồ vật: chỉ cần không chênh cao
    if (Math.abs(grid.heightAt(nx, nz) - grid.heightAt(ox, oz)) <= grid.maxStep) {
      a.x = nx;
      a.z = nz;
    }
    if (grid.walkable(a.x, a.z)) a.leaving = false;
    return Math.hypot(a.x - ox, a.z - oz);
  }
  if (grid.canStep(ox, oz, nx, nz)) {
    a.x = nx;
    a.z = nz;
  } else if (grid.canStep(ox, oz, nx, oz)) a.x = nx;
  else if (grid.canStep(ox, oz, ox, nz)) a.z = nz;
  return Math.hypot(a.x - ox, a.z - oz);
}

function arrive(a: Agent): void {
  a.path = [];
  a.dest = undefined;
  setPose(a, 'idle');
  const cb = a.onArrive;
  a.onArrive = undefined;
  cb?.(a);
}

function stepRemote(a: Agent, grid: NavGrid, dt: number): void {
  if (!a.net) return;
  const dx = a.net.x - a.x;
  const dz = a.net.z - a.z;
  const d = Math.hypot(dx, dz);
  if (d > 8) {
    a.x = a.net.x; // dịch chuyển xa ⇒ nhảy thẳng
    a.z = a.net.z;
  } else if (d > 0.02) {
    const sp = Math.min(d / dt, Math.max(1.6, d * 3));
    a.x += (dx / d) * sp * dt;
    a.z += (dz / d) * sp * dt;
    a.phase += (sp * dt) / 0.72;
  }
  setPose(a, d > 0.15 ? 'walk' : a.net.pose);
  a.yaw += angleTo(a.yaw, d > 0.15 ? Math.atan2(dx, dz) : a.net.yaw) * Math.min(1, dt * 6);
  a.y += (grid.heightAt(a.x, a.z) - a.y) * Math.min(1, dt * 10);
}
