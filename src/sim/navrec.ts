import { NavGrid } from './navgrid';

/** Một chỗ để người đến đứng/lễ/ngồi (điểm tham quan cho NPC và hành động của người chơi). */
export interface Spot {
  kind: 'offer' | 'cushion' | 'donate' | 'view' | 'entry' | 'gate' | 'pray' | 'petition';
  /** Chỗ đứng trên lưới (luôn đi tới được). */
  x: number;
  z: number;
  yaw: number;
  /** Bước cuối lên đồ vật (bồ đoàn), nếu có. */
  snap?: { x: number; z: number; y: number };
  taken?: string | null;
}

type Op = (g: NavGrid) => void;

/**
 * Ghi lại mặt sàn & vật cản bằng toạ độ world trong lúc dựng cảnh,
 * rồi tạo NavGrid với khung vừa đủ sau khi biết kích thước khu chùa.
 */
export class NavRecorder {
  private floors: Op[] = [];
  private blocks: Op[] = [];
  readonly spots: Spot[] = [];

  private ox: number;
  private oz: number;
  private parent?: NavRecorder;

  constructor(ox = 0, oz = 0, parent?: NavRecorder) {
    this.ox = ox;
    this.oz = oz;
    this.parent = parent;
  }

  /** Recorder con với gốc toạ độ dời (x, z) — dùng trong nhóm chánh điện. */
  at(x: number, z: number): NavRecorder {
    return new NavRecorder(this.ox + x, this.oz + z, this.root());
  }
  private root(): NavRecorder {
    return this.parent ?? this;
  }

  floorRect(x: number, z: number, hw: number, hd: number, y: number, rot = 0): void {
    const X = this.ox + x;
    const Z = this.oz + z;
    this.root().floors.push((g) => g.floorRect(X, Z, hw, hd, y, rot));
  }
  floorCircle(x: number, z: number, r: number, y: number): void {
    const X = this.ox + x;
    const Z = this.oz + z;
    this.root().floors.push((g) => g.floorCircle(X, Z, r, y));
  }
  ramp(x: number, z: number, hw: number, hd: number, yMinZ: number, yMaxZ: number): void {
    const X = this.ox + x;
    const Z = this.oz + z;
    this.root().floors.push((g) => g.ramp(X, Z, hw, hd, yMinZ, yMaxZ));
  }
  circle(x: number, z: number, r: number): void {
    const X = this.ox + x;
    const Z = this.oz + z;
    this.root().blocks.push((g) => g.circle(X, Z, r));
  }
  rect(x: number, z: number, hw: number, hd: number, rot = 0): void {
    const X = this.ox + x;
    const Z = this.oz + z;
    this.root().blocks.push((g) => g.rect(X, Z, hw, hd, rot));
  }
  ellipse(x: number, z: number, rx: number, rz: number): void {
    const X = this.ox + x;
    const Z = this.oz + z;
    this.root().blocks.push((g) => g.ellipse(X, Z, rx, rz));
  }
  spot(s: Spot): void {
    const w: Spot = { ...s, x: s.x + this.ox, z: s.z + this.oz, snap: s.snap && { ...s.snap, x: s.snap.x + this.ox, z: s.snap.z + this.oz } };
    this.root().spots.push(w);
  }

  build(x0: number, z0: number, x1: number, z1: number, agentR = 0.3, cell = 0.25): NavGrid {
    const r = this.root();
    const g = new NavGrid(x0, z0, x1, z1, cell);
    r.floors.forEach((f) => f(g));
    r.blocks.forEach((b) => b(g));
    g.finalize(agentR);
    // điểm đứng phải trống: nếu bị kẹt (do phình vật cản) thì dời tới ô trống gần nhất
    for (const s of r.spots) {
      if (!g.walkable(s.x, s.z)) {
        const p = g.nearestFree(s.x, s.z, 1.5);
        if (p) {
          s.x = p.x;
          s.z = p.z;
        }
      }
    }
    return g;
  }
}
