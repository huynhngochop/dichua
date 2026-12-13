import * as THREE from 'three';
import { addLights, addSky, type EngineHost } from '../engine';
import type { ResolvedStyle } from '../styles';
import { DUSK, NIGHT, dayPhase, mixHex, type DayPhase } from './daylight';

/**
 * Bầu trời + nắng + ánh trời theo giờ thật trên máy (hoặc `hour` cố định để kiểm thử).
 * Đêm: trời xanh trăng, ánh trời giữ độ sáng (vẫn đủ nhìn trên điện thoại), đèn lồng / nến sáng hơn.
 * Gọi sau khi dựng xong vật thể (cần duyệt vật liệu phát sáng), trước optimizeStatic.
 */
export function applyDaylight(engine: EngineHost, style: ResolvedStyle, radius: number, hour?: number): DayPhase {
  const P = style.palette;
  const now = new Date();
  const day = dayPhase(hour ?? now.getHours() + now.getMinutes() / 60);
  const nt = day.night;
  const skyTop = mixHex(P.skyTop, NIGHT.skyTop, nt);
  const skyBottom = mixHex(mixHex(P.skyBottom, DUSK.skyBottom, day.dusk * 0.55), NIGHT.skyBottom, nt);
  const sunDir = addLights(engine.scene, engine.quality, {
    skyColor: mixHex(P.skyTop, NIGHT.hemiSky, nt * 0.6),
    groundColor: P.ground,
    sunColor: mixHex(mixHex(style.sun.color, DUSK.sun, day.dusk * 0.7), NIGHT.sun, nt),
    intensity: style.sun.intensity * (1 - nt * 0.5),
    elev: style.sun.elev * (1 - day.dusk * 0.55),
    azim: style.sun.azim,
    radius,
  });
  if (!engine.scene.environment) {
    // Không có bản đồ môi trường (điện thoại): thêm ánh sáng dội ấm thay phần sáng gián tiếp mà PMREM mang lại,
    // nếu không mặt khuất nắng, trần điện, bàn thờ đỏ thành mảng đen. Đèn bán cầu không tốn ngân sách đèn điểm.
    engine.scene.add(new THREE.HemisphereLight(mixHex(0xfff0dc, NIGHT.hemiSky, nt * 0.5), mixHex(0x9a8068, 0x403850, nt * 0.6), 1.5));
  }
  addSky(engine.scene, skyTop, skyBottom, sunDir, mixHex(P.fog, NIGHT.fog, nt), style.fogDensity * (1 + nt * 0.4));
  engine.scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m && !Array.isArray(m) && m.emissiveIntensity > 0 && m.emissive && m.emissive.getHex() !== 0) {
      // vật liệu dùng chung giữa các chùa ⇒ nhân từ giá trị gốc, không cộng dồn
      m.userData.baseEmissive ??= m.emissiveIntensity;
      m.emissiveIntensity = m.userData.baseEmissive * (1 + nt * 1.6);
    }
  });
  return day;
}
