import * as THREE from 'three';
import type { Kit } from './kit';
import type { Rng } from '../lib/rng';
import type { ResolvedStyle } from './styles';
import type { NavRecorder } from '../sim/navrec';

export type Updater = (t: number, dt: number) => void;
export type Lod = 'high' | 'low';

/** Ngữ cảnh truyền qua mọi hàm dựng. */
export interface BuildCtx {
  kit: Kit;
  rng: Rng;
  lod: Lod;
  style: ResolvedStyle;
  updaters: Updater[];
  /** Ngân sách đèn điểm (point light) — giữ thấp cho máy yếu. */
  lightBudget: number;
  /** Máy yếu (mức đồ hoạ thấp) — nội thất vẫn dựng đủ nhưng độ mịn điêu khắc tượng giảm. */
  lite?: boolean;
  /** Đang dựng vật ở xa camera (tượng lộ thiên ngoài sân) ⇒ điêu khắc thô hơn một bậc. */
  far?: boolean;
  /** Ghi vật cản / mặt sàn cho người đi lại (bỏ trống ở bản đồ thu nhỏ). */
  nav?: NavRecorder;
}

/** Tạo mesh, đặt vị trí, gắn vào cha. Mesh tĩnh sẽ được gộp ở bước optimize. */
export function mesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  opts: { ry?: number; rx?: number; rz?: number; s?: number | [number, number, number]; shadow?: boolean; dynamic?: boolean } = {},
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (opts.rx) m.rotation.x = opts.rx;
  if (opts.ry) m.rotation.y = opts.ry;
  if (opts.rz) m.rotation.z = opts.rz;
  if (opts.s !== undefined) {
    if (typeof opts.s === 'number') m.scale.setScalar(opts.s);
    else m.scale.set(...opts.s);
  }
  m.castShadow = opts.shadow ?? true;
  m.receiveShadow = true;
  if (opts.dynamic) m.userData.dynamic = true;
  parent.add(m);
  return m;
}

export function group(parent: THREE.Object3D, x = 0, y = 0, z = 0, ry = 0): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  parent.add(g);
  return g;
}

// Hình học cơ bản dùng lại (mỗi lần gọi tạo mới vì sẽ bị gộp & bake matrix)
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt: number, rb: number, h: number, seg = 12) => new THREE.CylinderGeometry(rt, rb, h, seg);
export const sph = (r: number, ws = 16, hs = 12) => new THREE.SphereGeometry(r, ws, hs);
export const cone = (r: number, h: number, seg = 12) => new THREE.ConeGeometry(r, h, seg);
export const tube = (curve: THREE.Curve<THREE.Vector3>, r: number, seg = 24, rs = 6) =>
  new THREE.TubeGeometry(curve, seg, r, rs, false);
