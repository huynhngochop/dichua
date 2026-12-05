import * as THREE from 'three';

function isDynamic(o: THREE.Object3D, root: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p && p !== root; p = p.parent) if (p.userData.dynamic) return true;
  return false;
}

/** Khối đủ lớn (tượng điêu khắc…) thì để riêng: gộp chỉ tốn công chép mà không bớt được draw call đáng kể. */
const BIG = 6000;

interface Part {
  geo: THREE.BufferGeometry;
  m: THREE.Matrix4;
}

/**
 * Gộp mọi mesh tĩnh cùng vật liệu thành 1 mesh ⇒ một ngôi chùa vài nghìn khối
 * chỉ còn vài chục draw call. Mesh động (userData.dynamic) giữ nguyên.
 *
 * Gộp thủ công trong một lượt: đếm đỉnh → cấp phát mảng đích một lần → chép thẳng vị trí / pháp tuyến đã
 * nhân ma trận (không clone, không toNonIndexed, không mergeGeometries) ⇒ nhanh hơn nhiều lần trên Hermes.
 * Trả về số draw call trước/sau để debug.
 */
export function optimizeStatic(root: THREE.Object3D): { before: number; after: number } {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<string, { mat: THREE.Material; cast: boolean; color: boolean; parts: Part[]; verts: number }>();
  const victims: THREE.Mesh[] = [];
  let before = 0;

  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    before++;
    if ((m as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material) || isDynamic(m, root)) return;
    const mat = m.material as THREE.Material;
    if (mat.transparent) return;
    const g = m.geometry;
    const pos = g.attributes.position;
    if (!pos) return;
    const verts = g.index ? g.index.count : pos.count;
    if (verts > BIG) return;
    const color = !!(mat as THREE.MeshStandardMaterial).vertexColors && !!g.attributes.color;
    const key = mat.uuid + (m.castShadow ? ':c' : ':n');
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { mat, cast: m.castShadow, color, parts: [], verts: 0 }));
    if (b.color !== color) return; // lẫn có / không màu đỉnh: để riêng cho an toàn
    b.parts.push({ geo: g, m: new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld) });
    b.verts += verts;
    victims.push(m);
  });

  victims.forEach((m) => {
    m.parent?.remove(m);
  });
  const disposed = new Set<THREE.BufferGeometry>();
  let after = before - victims.length;
  const nm = new THREE.Matrix3();
  const e = new Float32Array(16);
  buckets.forEach((b) => {
    if (!b.parts.length) return;
    const P = new Float32Array(b.verts * 3);
    const N = new Float32Array(b.verts * 3);
    const U = new Float32Array(b.verts * 2);
    const C = b.color ? new Float32Array(b.verts * 3) : null;
    let o = 0;
    for (const { geo, m } of b.parts) {
      const pa = geo.attributes.position.array as ArrayLike<number>;
      const na = geo.attributes.normal?.array as ArrayLike<number> | undefined;
      const ua = geo.attributes.uv?.array as ArrayLike<number> | undefined;
      const ca = C ? (geo.attributes.color.array as ArrayLike<number>) : null;
      const idx = geo.index?.array as ArrayLike<number> | undefined;
      const n = idx ? idx.length : pa.length / 3;
      e.set(m.elements);
      nm.getNormalMatrix(m);
      const q = nm.elements;
      for (let i = 0; i < n; i++, o++) {
        const v = idx ? idx[i] : i;
        const x = pa[v * 3], y = pa[v * 3 + 1], z = pa[v * 3 + 2];
        P[o * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
        P[o * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        P[o * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        if (na) {
          const a = na[v * 3], c = na[v * 3 + 1], d = na[v * 3 + 2];
          let nx = q[0] * a + q[3] * c + q[6] * d;
          let ny = q[1] * a + q[4] * c + q[7] * d;
          let nz = q[2] * a + q[5] * c + q[8] * d;
          const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
          nx /= l;
          ny /= l;
          nz /= l;
          N[o * 3] = nx;
          N[o * 3 + 1] = ny;
          N[o * 3 + 2] = nz;
        }
        if (ua) {
          U[o * 2] = ua[v * 2];
          U[o * 2 + 1] = ua[v * 2 + 1];
        }
        if (C && ca) {
          C[o * 3] = ca[v * 3];
          C[o * 3 + 1] = ca[v * 3 + 1];
          C[o * 3 + 2] = ca[v * 3 + 2];
        }
      }
      if (!disposed.has(geo)) {
        disposed.add(geo);
      }
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(P, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    merged.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    if (C) merged.setAttribute('color', new THREE.BufferAttribute(C, 3));
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, b.mat);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    root.add(mesh);
    after++;
  });
  // hình gốc không còn mesh nào dùng (đã chép vào khối gộp) ⇒ giải phóng; hình dùng chung với mesh còn lại thì giữ
  const stillUsed = new Set<THREE.BufferGeometry>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) stillUsed.add(m.geometry);
  });
  disposed.forEach((g) => !stillUsed.has(g) && g.dispose());
  return { before, after };
}
