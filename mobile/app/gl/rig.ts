import * as THREE from 'three';
import type { CameraRig } from '../../../src/three/engine';

/**
 * Rig camera kiểu quỹ đạo (giống OrbitControls) nhưng không cần DOM:
 * màn hình React Native gọi rotate / zoom / pan từ cử chỉ chạm.
 * update() giữ đúng ngữ nghĩa của OrbitControls: tính lại vị trí từ target,
 * kẹp khoảng cách và góc ngẩng, rồi nhìn vào target.
 */
export class OrbitRig implements CameraRig {
  target = new THREE.Vector3();
  minDistance = 0.1;
  maxDistance = Infinity;
  minPolarAngle = 0.15;
  maxPolarAngle = Math.PI * 0.49;
  enableRotate = true;
  enablePan = false;
  enabled = true;
  private dTheta = 0;
  private dPhi = 0;
  private scale = 1;
  private panOffset = new THREE.Vector3();
  private sph = new THREE.Spherical();
  private off = new THREE.Vector3();

  constructor(private camera: THREE.PerspectiveCamera) {}

  rotate(dx: number, dy: number): void {
    if (!this.enabled || !this.enableRotate) return;
    this.dTheta -= dx;
    this.dPhi -= dy;
  }

  /** k > 1: lại gần; k < 1: ra xa. */
  zoom(k: number): void {
    if (!this.enabled || k <= 0) return;
    this.scale /= k;
  }

  pan(dx: number, dy: number): void {
    if (!this.enabled || !this.enablePan) return;
    const dist = this.camera.position.distanceTo(this.target);
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 0);
    const fwd = new THREE.Vector3().subVectors(this.target, this.camera.position).setY(0).normalize();
    this.panOffset.addScaledVector(right, -dx * dist).addScaledVector(fwd, dy * dist);
  }

  update(): boolean {
    this.off.subVectors(this.camera.position, this.target);
    this.sph.setFromVector3(this.off);
    // Mượt nhưng KHÔNG khuếch đại: mỗi khung áp 30% phần còn lại ⇒ tổng góc xoay đúng bằng quãng ngón tay kéo
    // (bản cũ cộng dồn cả phần đã áp nên xoay gấp ~5 lần, quá nhanh).
    const kT = this.dTheta * 0.3;
    const kP = this.dPhi * 0.3;
    this.sph.theta += kT;
    this.sph.phi = THREE.MathUtils.clamp(this.sph.phi + kP, this.minPolarAngle, this.maxPolarAngle);
    this.sph.radius = THREE.MathUtils.clamp(this.sph.radius * this.scale, this.minDistance, this.maxDistance);
    this.sph.makeSafe();
    this.target.add(this.panOffset);
    this.off.setFromSpherical(this.sph);
    this.camera.position.copy(this.target).add(this.off);
    this.camera.lookAt(this.target);
    const moved = this.dTheta !== 0 || this.dPhi !== 0 || this.scale !== 1 || this.panOffset.lengthSq() > 0;
    this.dTheta -= kT;
    this.dPhi -= kP;
    if (Math.abs(this.dTheta) < 1e-4) this.dTheta = 0;
    if (Math.abs(this.dPhi) < 1e-4) this.dPhi = 0;
    this.scale = 1;
    this.panOffset.set(0, 0, 0);
    return moved;
  }

  dispose(): void {
    this.enabled = false;
  }
}
