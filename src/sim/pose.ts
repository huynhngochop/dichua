import type { Carry, Pose } from './agents';

/**
 * Góc khớp (radian) cho từng tư thế. Quy ước (nhân vật nhìn về +z):
 * - pitch dương ở đùi/cánh tay = vung ra SAU; âm = ra trước.
 * - pitch dương ở gối = gập gối; âm ở khuỷu = gập khuỷu đưa cẳng tay lên.
 * - pitch dương ở thân/đầu = cúi về trước.
 * - roll (z) dương ở tay trái (+x) = dang ra ngoài.
 */
export interface Joints {
  /** Độ cao hông so với chân (m) ở người cao 1.7m. */
  hipY: number;
  spine: number;
  head: number;
  thighL: number;
  thighR: number;
  thighRollL: number;
  thighRollR: number;
  kneeL: number;
  kneeR: number;
  armL: number;
  armR: number;
  armRollL: number;
  armRollR: number;
  elbowL: number;
  elbowR: number;
  /** Tỉ lệ chiều dài áo phủ (co lại khi ngồi/quỳ để không xuyên sàn). */
  robeScale: number;
}

const NEUTRAL: Joints = {
  hipY: 0.95, spine: 0, head: 0, thighL: 0, thighR: 0, thighRollL: 0, thighRollR: 0, kneeL: 0.04, kneeR: 0.04,
  armL: 0.04, armR: 0.04, armRollL: 0.08, armRollR: 0.08, elbowL: -0.15, elbowR: -0.15, robeScale: 1,
};

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
/** Nhịp lạy: 0 = đứng thẳng, 1 = cúi hẳn. Mỗi lạy ~3.2 giây. */
export const bowCycle = (t: number, period = 3.2) => {
  const p = (t % period) / period;
  return p < 0.3 ? 0 : p < 0.55 ? ease((p - 0.3) / 0.25) : p < 0.7 ? 1 : ease(1 - (p - 0.7) / 0.25);
};

/**
 * Chuyển tư thế mượt: kéo dần các khớp đang hiển thị (`cur`) về tư thế đích trong khoảng 0.2 s
 * (đứng → quỳ, đi → đứng…) thay vì nhảy tức thì. Sửa `cur` tại chỗ, không cấp phát.
 */
export function blendJoints(cur: Joints, target: Joints, dt: number, rate = 12): Joints {
  const a = 1 - Math.exp(-Math.max(0, dt) * rate);
  for (const k of Object.keys(target) as (keyof Joints)[]) {
    const v = target[k];
    if (typeof v === 'number') (cur as unknown as Record<string, number>)[k] += (v - (cur as unknown as Record<string, number>)[k]) * a;
  }
  return cur;
}

/** `out` (tuỳ chọn): ghi đè vào object có sẵn — vòng vẽ mỗi khung dùng lại 1 object, không tạo rác. */
export function poseJoints(pose: Pose, phase: number, poseT: number, t: number, carry?: Carry, out?: Joints): Joints {
  const j: Joints = out ? Object.assign(out, NEUTRAL) : { ...NEUTRAL };
  const breath = Math.sin(t * 1.7) * 0.015;
  switch (pose) {
    case 'walk': {
      const th = phase * Math.PI; // 1 bước = π
      const s = Math.sin(th);
      const c = Math.cos(th);
      j.thighL = -0.42 * s;
      j.thighR = 0.42 * s;
      j.kneeL = 0.08 + 0.65 * Math.max(0, c); // gập gối khi chân đang vung lên trước
      j.kneeR = 0.08 + 0.65 * Math.max(0, -c);
      j.armL = 0.32 * s;
      j.armR = -0.32 * s;
      j.elbowL = j.elbowR = -0.28;
      j.hipY = 0.95 + 0.022 * Math.cos(th * 2);
      j.spine = 0.04;
      break;
    }
    case 'idle':
      j.spine = breath;
      j.armL = j.armR = 0.04 + breath;
      break;
    case 'bow': {
      // Đứng chắp tay trước ngực, cúi vái
      const b = bowCycle(poseT);
      j.armL = j.armR = -0.75;
      j.armRollL = j.armRollR = -0.42;
      j.elbowL = j.elbowR = -1.75;
      j.spine = 0.08 + b * 0.55;
      j.head = 0.12 + b * 0.25;
      j.thighL = j.thighR = -b * 0.1;
      break;
    }
    case 'offer': {
      // Hai tay nâng nén hương ngang trán, khẽ cúi
      const b = Math.max(0, Math.sin(poseT * 2)) * 0.3;
      j.armL = j.armR = -1.25;
      j.armRollL = j.armRollR = -0.35;
      j.elbowL = j.elbowR = -1.0;
      j.spine = 0.05 + b * 0.5;
      j.head = 0.1 + b * 0.3;
      break;
    }
    case 'kneel': {
      // Quỳ, chắp tay rồi cúi lạy sát đất
      const b = bowCycle(poseT, 4.2);
      j.hipY = 0.53 - b * 0.12;
      j.thighL = j.thighR = -0.05 - b * 0.35;
      j.kneeL = j.kneeR = Math.PI / 2 + b * 0.35;
      j.spine = 0.1 + b * 1.15;
      j.head = 0.1 + b * 0.3;
      j.armL = j.armR = -0.7 - b * 0.85;
      j.armRollL = j.armRollR = -0.35 + b * 0.25;
      j.elbowL = j.elbowR = -1.6 + b * 1.4;
      j.robeScale = 0.66;
      break;
    }
    case 'sit': {
      // Ngồi thiền kiết già trên bồ đoàn, hai tay đặt trong lòng
      j.hipY = 0.2;
      j.thighL = j.thighR = -1.45;
      j.thighRollL = 0.75;
      j.thighRollR = -0.75;
      j.kneeL = j.kneeR = 2.35;
      j.spine = breath * 0.5;
      j.head = 0.12;
      j.armL = j.armR = -0.38;
      j.armRollL = j.armRollR = -0.12;
      j.elbowL = j.elbowR = -1.15;
      j.robeScale = 0.32;
      break;
    }
    case 'sweep': {
      // Cúi nhẹ, hai tay cầm cán chổi chéo trước người, đưa qua đưa lại
      const w = Math.sin(poseT * 6);
      j.spine = 0.32;
      j.head = 0.15;
      j.thighL = -0.12;
      j.thighR = 0.1;
      j.kneeL = j.kneeR = 0.22;
      j.armL = -0.55 + w * 0.15;
      j.armR = -0.35 - w * 0.15;
      j.armRollL = -0.35 + w * 0.25;
      j.armRollR = -0.15 + w * 0.25;
      j.elbowL = -0.55;
      j.elbowR = -0.3;
      break;
    }
    case 'scoop': {
      // Khom người, tay trái giữ ky sát đất, tay phải lùa rác vào
      const w = Math.max(0, Math.sin(poseT * 4));
      j.hipY = 0.86;
      j.spine = 0.85;
      j.head = 0.2;
      j.kneeL = j.kneeR = 0.45;
      j.thighL = j.thighR = -0.3;
      j.armL = -0.95;
      j.armR = -0.8 - w * 0.4;
      j.armRollL = j.armRollR = -0.1;
      j.elbowL = -0.2;
      j.elbowR = -0.3;
      break;
    }
  }
  // Tay đang cầm đồ (đứng hoặc đi): lễ vật nâng hai tay trước ngực; chổi cầm chéo bên phải
  if (carry && (pose === 'walk' || pose === 'idle')) {
    if (carry === 'tray') {
      // bưng mâm: hai cẳng tay đưa ngang ra trước ngang bụng trên, lòng bàn tay ngửa đỡ đáy mâm
      j.armL = j.armR = -0.3;
      j.armRollL = j.armRollR = -0.08;
      j.elbowL = j.elbowR = -1.25;
    } else if (carry === 'flowers') {
      // ôm hoa: tay trái vòng đỡ bó hoa áp ngực, tay phải giữ cuống hoa
      j.armL = -0.55;
      j.armRollL = -0.5;
      j.elbowL = -1.75;
      j.armR = -0.45;
      j.armRollR = -0.3;
      j.elbowR = -1.45;
    } else {
      j.armL = -0.45;
      j.armRollL = -0.4;
      j.elbowL = -0.9;
      j.armR = -0.25;
      j.elbowR = -0.35;
    }
  }
  return j;
}
