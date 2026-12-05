import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function isDynamic(o: THREE.Object3D, root: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p && p !== root; p = p.parent) if (p.userData.dynamic) return true;
  return false;
}

/**
 * Gộp mọi mesh tĩnh cùng vật liệu thành 1 mesh ⇒ một ngôi chùa vài nghìn khối
 * chỉ còn vài chục draw call. Mesh động (userData.dynamic) giữ nguyên.
 * Trả về số draw call trước/sau để debug.
 */
export function optimizeStatic(root: THREE.Object3D): { before: number; after: number } {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<string, { mat: THREE.Material; cast: boolean; geos: THREE.BufferGeometry[] }>();
  const victims: THREE.Mesh[] = [];
  let before = 0;

  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    before++;
    if ((m as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material) || isDynamic(m, root)) return;
    const mat = m.material as THREE.Material;
    if (mat.transparent) return;
    let g = m.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    if (g.index) g = toNonIndexedOnce(g); // đồng nhất: mọi hình đều non-indexed
    // giữ màu đỉnh khi vật liệu dùng nó (bóng khuất nướng sẵn của tượng): xoá đi thì vertexColors ra màu đen
    const keepColor = (mat as THREE.MeshStandardMaterial).vertexColors && !!g.attributes.color;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv' && !(k === 'color' && keepColor)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    const key = mat.uuid + (m.castShadow ? ':c' : ':n');
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { mat, cast: m.castShadow, geos: [] }));
    b.geos.push(g);
    victims.push(m);
  });

  victims.forEach((m) => {
    m.parent?.remove(m);
    m.geometry.dispose();
  });
  let after = before - victims.length;
  buckets.forEach((b) => {
    const merged = mergeGeometries(b.geos, false);
    b.geos.forEach((g) => g.dispose());
    if (!merged) return;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, b.mat);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    root.add(mesh);
    after++;
  });
  return { before, after };
}

function toNonIndexedOnce(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.toNonIndexed();
  g.dispose();
  return n;
}
