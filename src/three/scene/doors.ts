import type { HallDoor } from '../halls';

/** Cửa chánh điện: mở dần khi có người trong `reach` mét, khép lại khi vắng (gọi mỗi khung hình). */
export function updateDoors(doors: HallDoor[], agents: readonly { x: number; z: number }[], dt: number, reach = 2.8): void {
  for (const d of doors) {
    const near = agents.some((a) => Math.hypot(a.x - d.center.x, a.z - d.center.z) < reach);
    d.open += ((near ? 1 : 0) - d.open) * Math.min(1, dt * 3);
    const ang = d.open * 1.45;
    d.hinges[0].rotation.y = ang;
    d.hinges[1].rotation.y = -ang;
  }
}
