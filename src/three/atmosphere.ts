import * as THREE from 'three';
import type { BuildCtx } from './ctx';

/**
 * Không khí trong chánh điện: luồng sáng từ đèn rọi xuống tượng + bụi trầm lơ lửng trong luồng sáng.
 * Cả hai tính trong shader (không cập nhật đỉnh mỗi khung), mỗi thứ 1 draw call ⇒ chạy được trên điện thoại.
 */
export function addLightShaft(
  parent: THREE.Object3D,
  ctx: BuildCtx,
  from: THREE.Vector3,
  to: THREE.Vector3,
  radius: number,
  o: { motes?: number; strength?: number } = {},
): void {
  const { kit } = ctx;
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = dir.length();
  dir.normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
  const mid = new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5);

  // Luồng sáng: nón hở hai đầu, sáng ở giữa mặt cắt (theo góc nhìn), mờ dần về hai đầu
  const beamGeo = kit.track(new THREE.CylinderGeometry(radius * 0.18, radius, len, 20, 1, true));
  const beamMat = kit.track(
    new THREE.ShaderMaterial({
      uniforms: { uStrength: { value: o.strength ?? 0.055 } },
      vertexShader: /* glsl */ `
        varying float vY;
        varying vec3 vN;
        varying vec3 vV;
        varying float vD;
        void main() {
          vY = uv.y;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vV = normalize(-mv.xyz);
          vD = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uStrength;
        varying float vY;
        varying vec3 vN;
        varying vec3 vV;
        varying float vD;
        void main() {
          // đứng sát luồng sáng (cầm lễ vật cạnh bàn thờ) thì mờ đi, không thành một mảng trắng che tượng
          float near = smoothstep(1.2, 4.5, vD);
          float edge = pow(abs(dot(normalize(vN), normalize(vV))), 2.0);
          float along = smoothstep(0.0, 0.35, vY) * smoothstep(1.0, 0.75, vY);
          gl_FragColor = vec4(vec3(1.0, 0.86, 0.6) * edge * along * near * uStrength, 1.0);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    }),
  );
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.copy(mid);
  beam.quaternion.copy(q);
  beam.userData.dynamic = true; // trong suốt cộng sáng: không gộp
  beam.castShadow = false;
  beam.receiveShadow = false;
  beam.renderOrder = 2;
  parent.add(beam);

  // Bụi trầm: hạt trôi chậm lên xuống, lấp lánh khi đi qua luồng sáng
  const n = o.motes ?? 70;
  if (n <= 0) return;
  const pos = new Float32Array(n * 3);
  const seed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = ctx.rng();
    const r = radius * (0.18 + 0.82 * t) * Math.sqrt(ctx.rng()) * 0.85;
    const a = ctx.rng() * Math.PI * 2;
    // điểm trong nón, toạ độ cục bộ (trục nón dọc -y)
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = len / 2 - t * len;
    pos[i * 3 + 2] = Math.sin(a) * r;
    seed[i] = ctx.rng();
  }
  const geo = kit.track(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const uTime = { value: 0 };
  const mat = kit.track(
    new THREE.ShaderMaterial({
      uniforms: { uTime, uSize: { value: 0.03 } },
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uSize;
        attribute float seed;
        varying float vA;
        void main() {
          float s = seed * 6.2831;
          vec3 p = position + vec3(sin(uTime * 0.13 + s) * 0.18, sin(uTime * 0.09 + s * 1.7) * 0.25, cos(uTime * 0.11 + s * 1.3) * 0.18);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vA = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * (0.6 + seed) + s * 3.0));
          gl_PointSize = clamp(uSize * 700.0 / -mv.z, 1.0, 6.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = 1.0 - smoothstep(0.1, 0.5, length(c));
          gl_FragColor = vec4(vec3(1.0, 0.9, 0.7) * d * vA * 0.55, 1.0);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const pts = new THREE.Points(geo, mat);
  pts.position.copy(mid);
  pts.quaternion.copy(q);
  pts.userData.dynamic = true;
  pts.frustumCulled = false;
  pts.renderOrder = 2;
  parent.add(pts);
  ctx.updaters.push((t) => {
    uTime.value = t;
  });
}
