import * as THREE from 'three';
import type { CameraRig } from '../engine';
import type { HallInfo } from '../halls';

/** Các góc nhìn thuộc chánh điện (camera cố định, không xoay). */
export const HALL_VIEW_SET = new Set(['hall', 'inside', 'guanyin', 'ksitigarbha']);

/**
 * Luật camera của cảnh chùa, tách khỏi templeScene:
 * - limits: giới hạn xoay / zoom theo góc nhìn (trong điện: đứng yên, chỉ zoom chút ít; theo người: gần; sân: rộng)
 * - fitFov: nới góc nhìn theo tỉ lệ màn (điện thoại dọc rất hẹp ngang)
 * - inHall / keepInHall: nhận biết và giữ camera trong lòng chánh điện
 */
export function cameraRules(o: { camera: THREE.PerspectiveCamera; controls: CameraRig; hall: HallInfo; hallZ: number; groundR: number }) {
  const { camera, controls: c, hall, hallZ } = o;
  const isHallView = (name: string) => HALL_VIEW_SET.has(name);
  return {
    isHallView,
    limits(name: string) {
      if (name === 'follow') {
        c.minDistance = 1.6;
        c.maxDistance = 14;
        c.enablePan = false;
      } else if (isHallView(name)) {
        const d = camera.position.distanceTo(c.target);
        c.minDistance = d * 0.6;
        c.maxDistance = d * 1.15;
        c.enablePan = false;
        c.enableRotate = false;
      } else {
        c.minDistance = 4;
        c.maxDistance = o.groundR * 0.9;
        c.enablePan = true;
      }
    },
    relax() {
      c.enableRotate = true;
      c.minDistance = 0.1;
      c.maxDistance = Infinity;
    },
    fitFov(name: string) {
      const inside = isHallView(name);
      const h = ((inside ? 84 : 66) * Math.PI) / 180;
      const v = (2 * Math.atan(Math.tan(h / 2) / Math.max(0.3, camera.aspect)) * 180) / Math.PI;
      camera.fov = Math.min(inside ? 100 : 82, Math.max(45, v));
      camera.updateProjectionMatrix();
    },
    inHall: (x: number, z: number) => Math.abs(x) < hall.width / 2 - 0.5 && z < hall.front - 2 && z > hallZ - hall.depth / 2,
    /** Giữ điểm trong lòng chánh điện, phía trước bàn thờ (không ra sau tượng, không xuyên vách). */
    keepInHall(v: THREE.Vector3) {
      const hw = hall.width / 2 - 0.7;
      v.x = Math.max(-hw, Math.min(hw, v.x));
      v.z = Math.max(hall.offering.z + 1.2, Math.min(hall.front - 0.4, v.z));
    },
  };
}
