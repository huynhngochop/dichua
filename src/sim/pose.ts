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
  /** Hông lùi (âm) / tiến (dương) so với chỗ đứng (m) — ngồi xuống gót khi lạy mà gối không trượt. */
  hipZ: number;
  /** Xoay vai ngược hông khi đi (radian, quanh trục đứng). */
  twist: number;
  /** Nghiêng hông sang bên khi dồn trọng lượng lên một chân. */
  sway: number;
  /** Xoay mặt phẳng vung tay quanh trục đứng của vai (tay trái/phải đối xứng). */
  armYawL: number;
  armYawR: number;
  /** Gập cổ tay (dương = lòng bàn tay ngửa lên khi tay duỗi trước). */
  wristL: number;
  wristR: number;
  /** Cộng thêm vào góc cổ chân (bàn chân duỗi ra sau khi quỳ). */
  ankle: number;
}

const NEUTRAL: Joints = {
  hipY: 0.95, spine: 0, head: 0, thighL: 0, thighR: 0, thighRollL: 0, thighRollR: 0, kneeL: 0.04, kneeR: 0.04,
  armL: 0.04, armR: 0.04, armRollL: 0.08, armRollR: 0.08, elbowL: -0.15, elbowR: -0.15, robeScale: 1,
  hipZ: 0, twist: 0, sway: 0, armYawL: 0, armYawR: 0, wristL: 0, wristR: 0, ankle: 0,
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

/** Một lạy (giây): crowd.ts tính thời gian lạy ba lạy theo số này. */
export const LAY_PERIOD = 5.6;
/** Độ cao tâm gối (m) khi quỳ — ống chân nằm trên sàn. */
const KNEE_Y = 0.07;
type ArmKeys = Pick<Joints, 'armL' | 'armR' | 'armRollL' | 'armRollR' | 'armYawL' | 'armYawR' | 'elbowL' | 'elbowR' | 'wristL' | 'wristR'>;
const arms = (arm: number, roll: number, yaw: number, elbow: number, wrist: number): ArmKeys => ({
  armL: arm, armR: arm, armRollL: roll, armRollR: roll, armYawL: yaw, armYawR: yaw, elbowL: elbow, elbowR: elbow, wristL: wrist, wristR: wrist,
});
// Các thế tay (tìm bằng động học ngược trên chính khung xương people.ts, xem scripts trong PR):
/** Chắp tay trước ngực (búp sen). */
const CHEST = arms(-0.75, -0.42, 0, -1.75, 0);
/** Chắp tay ngang trán. */
const BROW = arms(-1.2, -0.38, 0, -1.95, 0);
/** Cúi nửa chừng: hai tay trượt xuống trước gối. */
const REACH = arms(-1.08, 0.68, -0.2, -0.29, -1.16);
/** Trán chạm đất: hai cẳng tay đặt trên sàn hai bên đầu, lòng bàn tay úp. */
const FLOOR = arms(-1.19, 0.53, 0.62, -2.43, -0.03);
const ARM_KEYS = Object.keys(CHEST) as (keyof ArmKeys)[];
/** Ghi thế tay nội suy a→b (t: 0..1) vào j; a có thể chính là j. */
function mixArms(j: Joints, a: ArmKeys, b: ArmKeys, t: number): void {
  for (const k of ARM_KEYS) j[k] = a[k] + (b[k] - a[k]) * t;
}
/** Quỳ thẳng: gối chạm sàn, ống chân nằm ra sau, mu bàn chân áp sàn. */
function kneelBase(j: Joints): void {
  j.thighL = j.thighR = -0.05;
  j.kneeL = j.kneeR = Math.PI / 2 + 0.05;
  j.hipY = KNEE_Y + 0.03 + 0.43 * Math.cos(0.05);
  j.ankle = Math.PI - 0.12;
  j.robeScale = 0.66;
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
      // Lạy (ngũ thể đầu địa) theo nhịp LAY_PERIOD: quỳ thẳng chắp tay trước ngực → nâng tay lên trán →
      // ngồi xuống gót, cúi người, hai tay đặt xuống sàn → trán chạm đất (giữ) → trở lại quỳ thẳng.
      // Gối giữ nguyên chỗ trên sàn: hông lùi dần ra sau (hipZ) theo góc đùi.
      const p = (poseT % LAY_PERIOD) / LAY_PERIOD;
      let raise: number; // 0 = tay trước ngực, 1 = tay chắp ngang trán
      let down: number; // 0 = quỳ thẳng, 0.5 = cúi nửa chừng (tay trượt xuống gối), 1 = trán chạm đất
      if (p < 0.1) (raise = 0), (down = 0);
      else if (p < 0.24) (raise = ease((p - 0.1) / 0.14)), (down = 0);
      else if (p < 0.3) (raise = 1), (down = 0);
      else if (p < 0.52) (raise = 1 - ease((p - 0.3) / 0.12)), (down = ease((p - 0.3) / 0.22));
      else if (p < 0.74) (raise = 0), (down = 1);
      else (raise = 0), (down = 1 - ease((p - 0.74) / 0.22));
      kneelBase(j);
      const th = -0.05 - 1.2 * down; // đùi: thẳng đứng → nằm ra trước (ngồi lên gót)
      j.thighL = j.thighR = th;
      j.kneeL = j.kneeR = Math.PI / 2 - th; // ống chân luôn nằm sát sàn, mũi chân duỗi ra sau
      j.hipY = KNEE_Y + 0.03 + 0.43 * Math.cos(th);
      j.hipZ = 0.02 - 0.43 * Math.sin(-th);
      j.spine = 0.08 * (1 - down) + 1.72 * down;
      j.head = 0.08 + 0.22 * down - 0.1 * raise;
      // tay: chắp trước ngực → chắp ngang trán; khi cúi thì nội suy về tư thế giữa (tay trượt xuống gối) rồi úp xuống sàn
      mixArms(j, CHEST, BROW, raise);
      if (down > 0) {
        if (down < 0.5) mixArms(j, j, REACH, down * 2);
        else mixArms(j, REACH, FLOOR, (down - 0.5) * 2);
      }
      j.robeScale = 0.66 - 0.2 * down;
      break;
    }
    case 'chant': {
      // Quỳ thẳng tụng kinh: lưng thẳng, chắp tay trước ngực, thở đều, khẽ cúi đầu theo nhịp
      kneelBase(j);
      const nod = Math.max(0, Math.sin(poseT * 1.6)) ** 4;
      j.spine = 0.06 + breath * 0.6;
      j.head = 0.12 + nod * 0.12;
      mixArms(j, CHEST, CHEST, 0);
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
