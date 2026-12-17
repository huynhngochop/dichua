import { goTo, makeAgent, setPose, stepAgents, type Agent } from './agents';
import { LAY_PERIOD } from './pose';
import type { NavGrid } from './navgrid';
import type { Spot } from './navrec';
import type { Rng } from '../lib/rng';

const near = (a: { x: number; z: number }, p: { x: number; z: number }, tol: number) => Math.hypot(a.x - p.x, a.z - p.z) <= tol;

type Task =
  | { k: 'go'; spot: Spot }
  | { k: 'pose'; pose: Agent['pose']; secs: number; event?: 'incense' | 'donate' }
  | { k: 'leave' };

interface Brain {
  tasks: Task[];
  wait: number;
  held?: Spot;
}

export interface CrowdEvents {
  spawn(a: Agent): void;
  despawn(a: Agent): void;
  /** NPC vừa thắp hương / bỏ phước sương ⇒ cảnh có hiệu ứng tương ứng. */
  act?(a: Agent, what: 'incense' | 'donate'): void;
}

/**
 * Đám đông khách viếng: mỗi người có lịch trình (ngắm cảnh → vào chánh điện dâng hương,
 * lạy, ngồi thiền, bỏ phước sương → ra về). Mỗi chỗ đứng/ngồi chỉ 1 người giữ.
 */
export class Crowd {
  readonly agents: Agent[] = [];
  private brains = new Map<string, Brain>();
  private seq = 0;
  private dead: Agent[] = [];
  private spawnT = 0;
  private grid: NavGrid;
  private spots: Spot[];
  private rng: Rng;
  private max: number;
  private ev: CrowdEvents;

  constructor(grid: NavGrid, spots: Spot[], rng: Rng, max: number, ev: CrowdEvents) {
    this.grid = grid;
    this.spots = spots;
    this.rng = rng;
    this.max = max;
    this.ev = ev;
  }

  /** Thêm sẵn một nửa số khách rải trong sân cho cảnh có không khí ngay lúc vào. */
  populate(): void {
    const views = this.spots.filter((s) => s.kind === 'view' || s.kind === 'entry');
    for (let i = 0; i < Math.ceil(this.max / 2) && views.length; i++) {
      const s = this.rng.pick(views);
      const p = this.grid.nearestFree(s.x + this.rng.range(-2, 2), s.z + this.rng.range(-2, 2), 3);
      if (p) this.spawnAt(p.x, p.z);
    }
  }

  /** Thêm người do chương trình điều khiển (người chơi, người chơi khác) để cùng tránh va chạm. */
  add(a: Agent): void {
    this.agents.push(a);
  }

  removeAgent(id: string): void {
    const i = this.agents.findIndex((a) => a.id === id);
    if (i >= 0) this.agents.splice(i, 1);
  }

  free(kind: Spot['kind']): Spot[] {
    return this.spots.filter((s) => s.kind === kind && !s.taken);
  }

  /** Giữ chỗ cho 1 người (trả về null nếu hết chỗ). */
  claim(kind: Spot['kind'], who: string, near?: { x: number; z: number }): Spot | null {
    const list = this.free(kind);
    if (!list.length) return null;
    const s = near ? list.sort((a, b) => Math.hypot(a.x - near.x, a.z - near.z) - Math.hypot(b.x - near.x, b.z - near.z))[0] : this.rng.pick(list);
    s.taken = who;
    return s;
  }

  /**
   * Giờ công phu: khách đang rảnh (không đi, không giữ chỗ) vào ngồi bồ đoàn hoặc đứng chắp tay tại chỗ `secs` giây.
   * Trả về số người tham gia.
   */
  ceremony(secs: number): number {
    let n = 0;
    // chừa lại 2 bồ đoàn để người chơi luôn ngồi cùng được; ai không có chỗ thì đứng lễ tại chỗ
    let seats = Math.max(0, this.free('cushion').length - 2);
    for (const a of this.agents) {
      if (a.kind !== 'npc') continue;
      const b = this.brains.get(a.id);
      if (!b || a.pose === 'walk' || b.held) continue;
      if (seats-- > 0) b.tasks.unshift({ k: 'pose', pose: 'sit', secs }, { k: 'pose', pose: 'bow', secs: 0 });
      else b.tasks.unshift({ k: 'pose', pose: 'bow', secs: 6 });
      b.wait = this.rng.range(0, 1.5);
      n++;
    }
    return n;
  }

  release(who: string): void {
    for (const s of this.spots) if (s.taken === who) s.taken = null;
  }

  update(dt: number): void {
    this.spawnT -= dt;
    let npcs = 0;
    for (const a of this.agents) if (a.kind === 'npc') npcs++;
    if (npcs < this.max && this.spawnT <= 0) {
      const gate = this.spots.find((s) => s.kind === 'gate');
      if (gate) this.spawnAt(gate.x + this.rng.range(-1, 1), gate.z + this.rng.range(0, 2));
      this.spawnT = this.rng.range(4, 12);
    }
    // Mỗi khung chỉ cho tối đa 2 người tính việc kế tiếp (có thể phải tìm đường A*): dàn đều công việc,
    // không dồn nhiều lần tìm đường vào cùng một khung ⇒ không khựng hình.
    let budget = 2;
    for (const a of this.agents) {
      if (a.kind !== 'npc') continue;
      const b = this.brains.get(a.id)!;
      if (a.pose === 'walk') continue;
      if (b.wait > 0) {
        b.wait -= dt;
        continue;
      }
      if (budget-- > 0) this.next(a, b);
    }
    stepAgents(this.agents, this.grid, dt);
    for (const x of this.dead.splice(0)) {
      this.release(x.id);
      this.removeAgent(x.id);
      this.brains.delete(x.id);
      this.ev.despawn(x);
    }
  }

  private spawnAt(x: number, z: number): void {
    if (!this.grid.walkable(x, z)) return;
    const a = makeAgent('npc' + this.seq++, 'npc', x, z, Math.PI);
    a.y = this.grid.heightAt(x, z);
    this.agents.push(a);
    this.brains.set(a.id, { tasks: this.plan(), wait: this.rng.range(0, 2) });
    this.ev.spawn(a);
  }

  private plan(): Task[] {
    const r = this.rng;
    const t: Task[] = [];
    const views = this.spots.filter((s) => s.kind === 'view');
    for (let i = 0; i < r.int(1, 2) && views.length; i++) t.push({ k: 'go', spot: r.pick(views) });
    t.push({ k: 'go', spot: { kind: 'entry', x: 0, z: 0, yaw: 0 } }); // đích thật chọn lúc chạy
    t.push({ k: 'pose', pose: 'offer', secs: 0 }); // đánh dấu "dâng hương / lạy"
    if (r.chance(0.45)) t.push({ k: 'pose', pose: 'sit', secs: r.range(20, 50) });
    if (r.chance(0.3)) t.push({ k: 'pose', pose: 'bow', secs: 0, event: 'donate' });
    t.push({ k: 'leave' });
    return t;
  }

  private next(a: Agent, b: Brain): void {
    const task = b.tasks.shift();
    if (!task) return;
    // rời chỗ đang giữ (bồ đoàn, chỗ lễ) — trừ khi việc tiếp theo vẫn làm tại chỗ đó (lạy sau khi dâng hương)
    const stay = task.k === 'pose' && !task.event && (task.pose === 'kneel' || task.pose === 'bow');
    if (b.held && !stay) {
      b.held.taken = null;
      b.held = undefined;
    }
    const r = this.rng;
    switch (task.k) {
      case 'go': {
        let s = task.spot;
        if (s.kind === 'entry') {
          const e = this.spots.find((x) => x.kind === 'entry');
          if (!e) return;
          s = e;
        }
        const p = this.grid.nearestFree(s.x + r.range(-0.8, 0.8), s.z + r.range(-0.8, 0.8), 2) ?? s;
        goTo(a, this.grid, p, { yaw: s.yaw, onArrive: () => (b.wait = r.range(2, 6)) });
        break;
      }
      case 'pose': {
        if (task.pose === 'offer') {
          const spot = this.claim('offer', a.id) ?? this.claim('pray', a.id);
          if (!spot) {
            b.wait = 3;
            b.tasks.unshift(task); // chờ tới lượt
            return;
          }
          b.held = spot;
          const kneel = r.chance(0.5) || spot.kind === 'pray';
          goTo(a, this.grid, spot, {
            yaw: spot.yaw,
            onArrive: (x) => {
              if (!near(x, spot, 0.6)) return; // bị chắn lối, bỏ cuộc ⇒ không lạy giữa đường
              x.goalYaw = spot.yaw;
              if (spot.kind === 'offer') {
                setPose(x, 'offer');
                this.ev.act?.(x, 'incense');
                b.tasks.unshift({ k: 'pose', pose: kneel ? 'kneel' : 'bow', secs: kneel ? LAY_PERIOD * 3 : 9.6 }); // ba lạy / ba vái
                b.wait = 3;
              } else {
                setPose(x, kneel ? 'kneel' : 'bow');
                b.wait = kneel ? LAY_PERIOD * 3 : 9.6;
              }
            },
          });
          return;
        }
        if (task.pose === 'sit') {
          const c = this.claim('cushion', a.id, a);
          if (!c || !c.snap) return;
          b.held = c;
          goTo(a, this.grid, c, { yaw: c.yaw, snap: c.snap, onArrive: (x) => { if (!near(x, c.snap!, 0.06)) return; x.goalYaw = c.yaw; setPose(x, 'sit'); b.wait = task.secs; } });
          return;
        }
        if (task.event === 'donate') {
          const d = this.claim('donate', a.id);
          if (!d) return;
          b.held = d;
          goTo(a, this.grid, d, { yaw: d.yaw, onArrive: (x) => { if (!near(x, d, 0.6)) return; x.goalYaw = d.yaw; setPose(x, 'bow'); this.ev.act?.(x, 'donate'); b.wait = 3.2; } });
          return;
        }
        setPose(a, task.pose);
        b.wait = task.secs;
        break;
      }
      case 'leave': {
        const gate = this.spots.find((s) => s.kind === 'gate');
        if (!gate) return;
        const bye = (x: Agent) => this.dead.push(x); // xoá sau vòng cập nhật (không sửa mảng khi đang duyệt)
        if (!goTo(a, this.grid, gate, { onArrive: bye })) bye(a);
        break;
      }
    }
  }
}
