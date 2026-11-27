/**
 * Lưới điều hướng (navigation grid) thuần TypeScript — không phụ thuộc three.js, test được bằng node.
 *
 * - Mỗi ô có độ cao mặt sàn (nền chùa, bậc thềm…) và cờ "bị chặn".
 * - Vật cản được phình thêm bán kính người ⇒ thân người không bao giờ chạm/đè lên đồ vật.
 * - Chỉ đi được giữa 2 ô nếu chênh cao nhỏ ⇒ phải lên bằng bậc thềm, không "bay" lên nền.
 */

export interface P2 {
  x: number;
  z: number;
}

type Shape =
  | { k: 'circle'; x: number; z: number; r: number }
  | { k: 'rect'; x: number; z: number; hw: number; hd: number; rot: number }
  | { k: 'ellipse'; x: number; z: number; rx: number; rz: number };

export class NavGrid {
  readonly cols: number;
  readonly rows: number;
  readonly height: Float32Array;
  readonly blocked: Uint8Array;
  private shapes: Shape[] = [];
  /** Chênh cao tối đa giữa 2 ô kề nhau (m). */
  maxStep = 0.26;

  readonly x0: number;
  readonly z0: number;
  readonly cell: number;

  constructor(x0: number, z0: number, x1: number, z1: number, cell = 0.25) {
    this.x0 = x0;
    this.z0 = z0;
    this.cell = cell;
    this.cols = Math.ceil((x1 - x0) / cell);
    this.rows = Math.ceil((z1 - z0) / cell);
    this.height = new Float32Array(this.cols * this.rows);
    this.blocked = new Uint8Array(this.cols * this.rows);
  }

  // ───── Toạ độ ─────
  col(x: number): number {
    return Math.floor((x - this.x0) / this.cell);
  }
  row(z: number): number {
    return Math.floor((z - this.z0) / this.cell);
  }
  idx(c: number, r: number): number {
    return r * this.cols + c;
  }
  inside(c: number, r: number): boolean {
    return c >= 0 && r >= 0 && c < this.cols && r < this.rows;
  }
  cx(c: number): number {
    return this.x0 + (c + 0.5) * this.cell;
  }
  cz(r: number): number {
    return this.z0 + (r + 0.5) * this.cell;
  }

  // ───── Mặt sàn ─────
  private eachCell(minX: number, minZ: number, maxX: number, maxZ: number, fn: (c: number, r: number, x: number, z: number) => void): void {
    const c0 = Math.max(0, this.col(minX));
    const c1 = Math.min(this.cols - 1, this.col(maxX));
    const r0 = Math.max(0, this.row(minZ));
    const r1 = Math.min(this.rows - 1, this.row(maxZ));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) fn(c, r, this.cx(c), this.cz(r));
  }

  /** Mặt sàn chữ nhật (có thể xoay) cao y. */
  floorRect(x: number, z: number, hw: number, hd: number, y: number, rot = 0): void {
    const R = Math.hypot(hw, hd);
    const cs = Math.cos(rot);
    const sn = Math.sin(rot);
    this.eachCell(x - R, z - R, x + R, z + R, (c, r, px, pz) => {
      const dx = px - x;
      const dz = pz - z;
      const lx = dx * cs - dz * sn;
      const lz = dx * sn + dz * cs;
      if (Math.abs(lx) <= hw && Math.abs(lz) <= hd) this.height[this.idx(c, r)] = y;
    });
  }

  floorCircle(x: number, z: number, rad: number, y: number): void {
    this.eachCell(x - rad, z - rad, x + rad, z + rad, (c, r, px, pz) => {
      if ((px - x) ** 2 + (pz - z) ** 2 <= rad * rad) this.height[this.idx(c, r)] = y;
    });
  }

  /** Bậc thềm / dốc theo trục z: cao yNear ở z-hd, yFar ở z+hd. */
  ramp(x: number, z: number, hw: number, hd: number, yAtMinZ: number, yAtMaxZ: number): void {
    this.eachCell(x - hw, z - hd, x + hw, z + hd, (c, r, _px, pz) => {
      const t = (pz - (z - hd)) / (2 * hd);
      this.height[this.idx(c, r)] = yAtMinZ + (yAtMaxZ - yAtMinZ) * Math.min(1, Math.max(0, t));
    });
  }

  // ───── Vật cản (rasterize ở finalize) ─────
  circle(x: number, z: number, r: number): void {
    this.shapes.push({ k: 'circle', x, z, r });
  }
  rect(x: number, z: number, hw: number, hd: number, rot = 0): void {
    this.shapes.push({ k: 'rect', x, z, hw, hd, rot });
  }
  ellipse(x: number, z: number, rx: number, rz: number): void {
    this.shapes.push({ k: 'ellipse', x, z, rx, rz });
  }

  /** Vẽ vật cản lên lưới, phình theo bán kính người. Gọi 1 lần sau khi dựng xong cảnh. */
  finalize(agentR: number): void {
    for (const s of this.shapes) {
      if (s.k === 'circle') {
        const R = s.r + agentR;
        this.eachCell(s.x - R, s.z - R, s.x + R, s.z + R, (c, r, px, pz) => {
          if ((px - s.x) ** 2 + (pz - s.z) ** 2 <= R * R) this.blocked[this.idx(c, r)] = 1;
        });
      } else if (s.k === 'ellipse') {
        const ax = s.rx + agentR;
        const az = s.rz + agentR;
        this.eachCell(s.x - ax, s.z - az, s.x + ax, s.z + az, (c, r, px, pz) => {
          if (((px - s.x) / ax) ** 2 + ((pz - s.z) / az) ** 2 <= 1) this.blocked[this.idx(c, r)] = 1;
        });
      } else {
        const R = Math.hypot(s.hw, s.hd) + agentR;
        const cs = Math.cos(s.rot);
        const sn = Math.sin(s.rot);
        this.eachCell(s.x - R, s.z - R, s.x + R, s.z + R, (c, r, px, pz) => {
          const dx = px - s.x;
          const dz = pz - s.z;
          const lx = dx * cs - dz * sn;
          const lz = dx * sn + dz * cs;
          // khoảng cách từ điểm tới hình chữ nhật (bo góc theo bán kính người)
          const ex = Math.max(0, Math.abs(lx) - s.hw);
          const ez = Math.max(0, Math.abs(lz) - s.hd);
          if (ex * ex + ez * ez <= agentR * agentR) this.blocked[this.idx(c, r)] = 1;
        });
      }
    }
    this.shapes = [];
  }

  // ───── Truy vấn ─────
  heightAt(x: number, z: number): number {
    const c = this.col(x);
    const r = this.row(z);
    return this.inside(c, r) ? this.height[this.idx(c, r)] : 0;
  }

  walkable(x: number, z: number): boolean {
    const c = this.col(x);
    const r = this.row(z);
    return this.inside(c, r) && !this.blocked[this.idx(c, r)];
  }

  /** Bước từ ô a sang ô b có hợp lệ không (cả 2 trống và chênh cao nhỏ). */
  canStep(ax: number, az: number, bx: number, bz: number): boolean {
    if (!this.walkable(bx, bz)) return false;
    return Math.abs(this.heightAt(ax, az) - this.heightAt(bx, bz)) <= this.maxStep;
  }

  /** Ô trống gần nhất (tìm loang theo vòng). */
  nearestFree(x: number, z: number, maxR = 6): P2 | null {
    const c0 = this.col(x);
    const r0 = this.row(z);
    const steps = Math.ceil(maxR / this.cell);
    for (let d = 0; d <= steps; d++) {
      let best: P2 | null = null;
      let bestD = Infinity;
      for (let dr = -d; dr <= d; dr++) {
        for (let dc = -d; dc <= d; dc++) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== d) continue;
          const c = c0 + dc;
          const r = r0 + dr;
          if (!this.inside(c, r) || this.blocked[this.idx(c, r)]) continue;
          const dd = dc * dc + dr * dr;
          if (dd < bestD) {
            bestD = dd;
            best = { x: this.cx(c), z: this.cz(r) };
          }
        }
      }
      if (best) return best;
    }
    return null;
  }

  /** Đường thẳng a→b có đi được không (lấy mẫu dày hơn kích thước ô). */
  lineOfSight(a: P2, b: P2): boolean {
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.max(1, Math.ceil(d / (this.cell * 0.4)));
    let px = a.x;
    let pz = a.z;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      if (!this.canStep(px, pz, x, z)) return false;
      px = x;
      pz = z;
    }
    return true;
  }

  /** A* 8 hướng, không cắt góc vật cản; trả về đường đã làm mượt (bỏ điểm thừa). */
  findPath(from: P2, to: P2, maxNodes = 120000): P2[] | null {
    const s = this.walkable(from.x, from.z) ? from : this.nearestFree(from.x, from.z, 2);
    const g = this.walkable(to.x, to.z) ? to : this.nearestFree(to.x, to.z, 4);
    if (!s || !g) return null;
    const sc = this.col(s.x);
    const sr = this.row(s.z);
    const gc = this.col(g.x);
    const gr = this.row(g.z);
    const N = this.cols * this.rows;
    const start = this.idx(sc, sr);
    const goal = this.idx(gc, gr);
    if (start === goal) return [g];

    const gScore = new Float32Array(N).fill(Infinity);
    const came = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const heap = new MinHeap();
    const h = (c: number, r: number) => {
      const dx = Math.abs(c - gc);
      const dz = Math.abs(r - gr);
      return dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz);
    };
    gScore[start] = 0;
    heap.push(start, h(sc, sr));
    let visited = 0;
    const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]] as const;

    while (heap.size) {
      const cur = heap.pop();
      if (cur === goal) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (++visited > maxNodes) return null;
      const c = cur % this.cols;
      const r = (cur - c) / this.cols;
      const hy = this.height[cur];
      for (const [dc, dr, cost] of DIRS) {
        const nc = c + dc;
        const nr = r + dr;
        if (!this.inside(nc, nr)) continue;
        const ni = this.idx(nc, nr);
        if (this.blocked[ni] || closed[ni]) continue;
        if (Math.abs(this.height[ni] - hy) > this.maxStep) continue;
        if (dc && dr) {
          // không lách chéo qua góc vật cản
          const a = this.idx(c + dc, r);
          const b = this.idx(c, r + dr);
          if (this.blocked[a] || this.blocked[b]) continue;
        }
        const ng = gScore[cur] + cost;
        if (ng < gScore[ni]) {
          gScore[ni] = ng;
          came[ni] = cur;
          heap.push(ni, ng + h(nc, nr));
        }
      }
    }
    if (came[goal] < 0) return null;
    const raw: P2[] = [];
    for (let i = goal; i !== start; i = came[i]) {
      const c = i % this.cols;
      raw.push({ x: this.cx(c), z: this.cz((i - c) / this.cols) });
    }
    raw.reverse();
    raw[raw.length - 1] = g;
    return this.smooth(s, raw);
  }

  /** Làm mượt: nhảy thẳng tới điểm xa nhất còn nhìn thấy. */
  smooth(start: P2, pts: P2[]): P2[] {
    const out: P2[] = [];
    let anchor = start;
    let i = 0;
    while (i < pts.length) {
      let j = pts.length - 1;
      while (j > i && !this.lineOfSight(anchor, pts[j])) j--;
      out.push(pts[j]);
      anchor = pts[j];
      i = j + 1;
    }
    return out;
  }
}

class MinHeap {
  private ids: number[] = [];
  private keys: number[] = [];
  get size(): number {
    return this.ids.length;
  }
  push(id: number, key: number): void {
    const a = this.ids;
    const k = this.keys;
    a.push(id);
    k.push(key);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= k[i]) break;
      [a[p], a[i]] = [a[i], a[p]];
      [k[p], k[i]] = [k[i], k[p]];
      i = p;
    }
  }
  pop(): number {
    const a = this.ids;
    const k = this.keys;
    const top = a[0];
    const lastId = a.pop()!;
    const lastK = k.pop()!;
    if (a.length) {
      a[0] = lastId;
      k[0] = lastK;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && k[l] < k[m]) m = l;
        if (r < a.length && k[r] < k[m]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        [k[m], k[i]] = [k[i], k[m]];
        i = m;
      }
    }
    return top;
  }
}
