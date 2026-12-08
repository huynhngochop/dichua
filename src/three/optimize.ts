import * as THREE from 'three';

function isDynamic(o: THREE.Object3D, root: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p && p !== root; p = p.parent) if (p.userData.dynamic) return true;
  return false;
}

/**
 * Khối lớn hơn ngưỡng thì để riêng. Mặc định 20 000 đỉnh: tượng điêu khắc (6–9 nghìn đỉnh) cùng vật liệu vẫn gộp
 * ⇒ 3 tượng Tam Thế + đầu = 1 draw thay vì 6 (mỗi draw trên expo-gl là hàng chục lệnh qua cầu JSI).
 */
const BIG = 20000;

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
export function optimizeStatic(root: THREE.Object3D, big = BIG): { before: number; after: number } {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<string, { mat: THREE.Material; cast: boolean; color: boolean; parts: Part[]; verts: number; idx: number }>();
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
    const verts = pos.count;
    if (verts > big) return;
    const color = !!(mat as THREE.MeshStandardMaterial).vertexColors && !!g.attributes.color;
    const key = mat.uuid + (m.castShadow ? ':c' : ':n');
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { mat, cast: m.castShadow, color, parts: [], verts: 0, idx: 0 }));
    if (b.color !== color) return; // lẫn có / không màu đỉnh: để riêng cho an toàn
    b.parts.push({ geo: g, m: new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld) });
    b.verts += verts;
    b.idx += g.index ? g.index.count : verts;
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
    // giữ chỉ số (indexed): mỗi đỉnh chỉ biến đổi 1 lần, GPU dùng lại kết quả đỉnh ⇒ gộp nhanh hơn 3–6 lần,
    // ít bộ nhớ hơn và ít việc cho vertex shader hơn so với trải phẳng từng tam giác
    const I = b.verts > 65535 ? new Uint32Array(b.idx) : new Uint16Array(b.idx);
    let o = 0;
    let io = 0;
    for (const { geo, m } of b.parts) {
      const pa = geo.attributes.position.array as ArrayLike<number>;
      const na = geo.attributes.normal?.array as ArrayLike<number> | undefined;
      const ua = geo.attributes.uv?.array as ArrayLike<number> | undefined;
      const ca = C ? (geo.attributes.color.array as ArrayLike<number>) : null;
      const idx = geo.index?.array as ArrayLike<number> | undefined;
      const nv = geo.attributes.position.count;
      e.set(m.elements);
      nm.getNormalMatrix(m);
      const q = nm.elements;
      const e0 = e[0], e1 = e[1], e2 = e[2], e4 = e[4], e5 = e[5], e6 = e[6], e8 = e[8], e9 = e[9], e10 = e[10], e12 = e[12], e13 = e[13], e14 = e[14];
      const q0 = q[0], q1 = q[1], q2 = q[2], q3 = q[3], q4 = q[4], q5 = q[5], q6 = q[6], q7 = q[7], q8 = q[8];
      for (let v = 0; v < nv; v++) {
        const k = (o + v) * 3;
        const x = pa[v * 3], y = pa[v * 3 + 1], z = pa[v * 3 + 2];
        P[k] = e0 * x + e4 * y + e8 * z + e12;
        P[k + 1] = e1 * x + e5 * y + e9 * z + e13;
        P[k + 2] = e2 * x + e6 * y + e10 * z + e14;
        if (na) {
          const a = na[v * 3], c = na[v * 3 + 1], d = na[v * 3 + 2];
          const nx = q0 * a + q3 * c + q6 * d;
          const ny = q1 * a + q4 * c + q7 * d;
          const nz = q2 * a + q5 * c + q8 * d;
          const l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
          N[k] = nx * l;
          N[k + 1] = ny * l;
          N[k + 2] = nz * l;
        }
        if (ca && C) {
          C[k] = ca[v * 3];
          C[k + 1] = ca[v * 3 + 1];
          C[k + 2] = ca[v * 3 + 2];
        }
      }
      if (ua) U.set(ua as Float32Array, o * 2);
      if (idx) for (let i = 0; i < idx.length; i++) I[io++] = idx[i] + o;
      else for (let i = 0; i < nv; i++) I[io++] = i + o;
      o += nv;
      if (!disposed.has(geo)) {
        disposed.add(geo);
      }
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(P, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    merged.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    if (C) merged.setAttribute('color', new THREE.BufferAttribute(C, 3));
    merged.setIndex(new THREE.BufferAttribute(I, 1));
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
