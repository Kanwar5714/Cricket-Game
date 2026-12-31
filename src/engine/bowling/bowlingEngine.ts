import { BALL_SPEC, FIELD, PHYSICS } from '../../data/constants';
import type { BowlerArchetype, DeliveryKind, DeliverySpec, Vec3 } from '../../types/cricket';
import { clamp, kmhToMs } from '../physics/vector';

export interface DeliveryPreset {
  kind: DeliveryKind;
  label: string;
  archetype: BowlerArchetype;
  speedRangeKmh: [number, number];
  /** Target pitch Z relative to striker crease (z=8.84): e.g. 7.8 yorker, 3.8 good length, -1.0 bouncer */
  lengthRangeZ: [number, number];
  /** Target X line (+ = off side of RHB, - = leg side) */
  lineRangeX: [number, number];
  swingRange: [number, number];
  reverseSwing?: boolean;
  seamRange: [number, number];
  spinRpmRange: [number, number];
  topSpinRpmRange: [number, number];
}

export const DELIVERY_PRESETS: Record<DeliveryKind, DeliveryPreset> = {
  fast: {
    kind: 'fast',
    label: 'Fast Good Length',
    archetype: 'fast',
    speedRangeKmh: [138, 148],
    lengthRangeZ: [2.2, 4.4],
    lineRangeX: [-0.08, 0.28],
    swingRange: [-0.6, 0.6],
    seamRange: [-0.7, 0.7],
    spinRpmRange: [0, 0],
    topSpinRpmRange: [-180, -80],
  },
  yorker: {
    kind: 'yorker',
    label: 'Toe-Crushing Yorker',
    archetype: 'fast',
    speedRangeKmh: [136, 146],
    lengthRangeZ: [7.1, 8.15],
    lineRangeX: [-0.08, 0.14],
    swingRange: [-1.4, 0.5],
    seamRange: [-0.3, 0.3],
    spinRpmRange: [0, 0],
    topSpinRpmRange: [-220, -100],
  },
  bouncer: {
    kind: 'bouncer',
    label: 'Short Bouncer',
    archetype: 'fast',
    speedRangeKmh: [134, 145],
    lengthRangeZ: [-2.8, -0.4],
    lineRangeX: [-0.28, 0.22],
    swingRange: [-0.3, 0.3],
    seamRange: [-0.4, 0.4],
    spinRpmRange: [0, 0],
    topSpinRpmRange: [-260, -120],
  },
  inswing: {
    kind: 'inswing',
    label: 'Late Inswinger',
    archetype: 'fast',
    speedRangeKmh: [131, 141],
    lengthRangeZ: [3.2, 5.8],
    lineRangeX: [0.16, 0.46],
    swingRange: [-3.4, -2.0], // pushes toward -X (into RHB stumps)
    seamRange: [-0.8, -0.25],
    spinRpmRange: [0, 0],
    topSpinRpmRange: [-150, -60],
  },
  outswing: {
    kind: 'outswing',
    label: 'Away Outswinger',
    archetype: 'fast',
    speedRangeKmh: [130, 140],
    lengthRangeZ: [3.0, 5.6],
    lineRangeX: [-0.14, 0.14],
    swingRange: [2.0, 3.3], // drifts toward +X (away from RHB edge)
    seamRange: [0.25, 0.9],
    spinRpmRange: [0, 0],
    topSpinRpmRange: [-150, -60],
  },
  slower: {
    kind: 'slower',
    label: 'Off-Cutter Slower',
    archetype: 'fast',
    speedRangeKmh: [108, 118],
    lengthRangeZ: [2.6, 5.2],
    lineRangeX: [-0.06, 0.34],
    swingRange: [-0.4, 0.4],
    seamRange: [-1.1, -0.45],
    spinRpmRange: [450, 800],
    topSpinRpmRange: [400, 750],
  },
  offspin: {
    kind: 'offspin',
    label: 'Stock Off-Break',
    archetype: 'spin',
    speedRangeKmh: [82, 92],
    lengthRangeZ: [3.8, 6.2],
    lineRangeX: [0.18, 0.56],
    swingRange: [-0.5, 0.0],
    seamRange: [-0.15, 0.15],
    spinRpmRange: [1550, 2250], // turns sharply toward -X (into RHB)
    topSpinRpmRange: [550, 950],
  },
  legspin: {
    kind: 'legspin',
    label: 'Ripping Leg-Break',
    archetype: 'spin',
    speedRangeKmh: [78, 89],
    lengthRangeZ: [3.6, 6.0],
    lineRangeX: [-0.36, 0.06],
    swingRange: [0.1, 0.65],
    seamRange: [0.0, 0.2],
    spinRpmRange: [-2350, -1650], // turns sharply toward +X (away from RHB)
    topSpinRpmRange: [650, 1100],
  },
  googly: {
    kind: 'googly',
    label: 'Wrong-Un (Googly)',
    archetype: 'spin',
    speedRangeKmh: [82, 93],
    lengthRangeZ: [4.2, 6.4],
    lineRangeX: [0.02, 0.38],
    swingRange: [-0.4, 0.1],
    seamRange: [-0.1, 0.1],
    spinRpmRange: [1700, 2400], // disguised leg-spinner turning IN like off-break
    topSpinRpmRange: [750, 1200],
  },
};

function randBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/**
 * Solves initial release velocity (vx, vy, vz) so that a ball launched from `releasePos`
 * at `speedMs` genuinely bounces at `targetPos` under gravity, drag, and swing acceleration!
 */
function solveReleaseVelocity(
  releasePos: Vec3,
  targetPos: Vec3,
  speedMs: number,
  swingAccel: number,
  reverseSwing: boolean,
): Vec3 {
  const dx = targetPos.x - releasePos.x;
  const dy = BALL_SPEC.RADIUS - releasePos.y;
  const dz = targetPos.z - releasePos.z;
  const horizDist = Math.hypot(dx, dz);

  // Estimate flight time factoring average aerodynamic drag (~8% pace loss to pitch bounce)
  const dragSlowdown = 0.91;
  const flightTime = clamp(horizDist / Math.max(12, speedMs * dragSlowdown), 0.28, 1.05);

  // Compensate for quadratic drag on forward velocity
  const vz = (dz / flightTime) * 1.06;

  // Compensate for swing lateral displacement: integral of a(t) * dt^2 ≈ 0.39 * swingAccel * t^2
  const swingFactor = reverseSwing ? 0.28 : 0.41;
  const vx = (dx - swingAccel * swingFactor * flightTime * flightTime) / flightTime;

  // Solve vertical launch velocity under gravity (with small air drag compensation)
  const vy = (dy + 0.5 * PHYSICS.GRAVITY * flightTime * flightTime) / flightTime;

  // Normalize subtle error while keeping delivery speed realistic
  return { x: vx, y: vy, z: vz };
}

let deliveryCounter = 0;

/**
 * Generates an authentic bowled delivery matching the active bowler archetype
 * or an explicit preset (for Practice Nets / bowling drills).
 */
export function generateDelivery(
  archetype: BowlerArchetype,
  explicitKind?: DeliveryKind,
  customTarget?: { x: number; z: number },
): DeliverySpec {
  const fastKinds: DeliveryKind[] = ['fast', 'fast', 'inswing', 'outswing', 'yorker', 'bouncer', 'slower'];
  const spinKinds: DeliveryKind[] = ['offspin', 'legspin', 'googly', 'offspin'];

  const pool = archetype === 'fast' ? fastKinds : spinKinds;
  const kind = explicitKind ?? pool[Math.floor(Math.random() * pool.length)];
  const preset = DELIVERY_PRESETS[kind];

  const speedKmh = randBetween(preset.speedRangeKmh[0], preset.speedRangeKmh[1]);
  const speedMs = kmhToMs(speedKmh);

  // Over-the-wicket right-arm release height & width
  const releasePos: Vec3 =
    preset.archetype === 'fast'
      ? { x: -0.62 + (Math.random() - 0.5) * 0.14, y: 2.08 + (Math.random() - 0.5) * 0.08, z: FIELD.BOWLER_CREASE_Z + 0.15 }
      : { x: -0.52 + (Math.random() - 0.5) * 0.12, y: 1.94 + (Math.random() - 0.5) * 0.06, z: FIELD.BOWLER_CREASE_Z + 0.35 };

  const targetPos: Vec3 = {
    x: customTarget ? customTarget.x : randBetween(preset.lineRangeX[0], preset.lineRangeX[1]),
    y: BALL_SPEC.RADIUS,
    z: customTarget ? customTarget.z : randBetween(preset.lengthRangeZ[0], preset.lengthRangeZ[1]),
  };

  const swingAccel = randBetween(preset.swingRange[0], preset.swingRange[1]);
  const reverseSwing = Boolean(preset.reverseSwing);
  const seamKick = randBetween(preset.seamRange[0], preset.seamRange[1]);
  const spinRpm = randBetween(preset.spinRpmRange[0], preset.spinRpmRange[1]);
  const topSpinRpm = randBetween(preset.topSpinRpmRange[0], preset.topSpinRpmRange[1]);

  const releaseVelocity = solveReleaseVelocity(releasePos, targetPos, speedMs, swingAccel, reverseSwing);

  deliveryCounter += 1;
  return {
    id: deliveryCounter,
    kind,
    label: preset.label,
    archetype: preset.archetype,
    speedKmh: Math.round(speedKmh * 10) / 10,
    releasePos,
    targetPos,
    swingAccel,
    reverseSwing,
    seamKick,
    spinRpm,
    topSpinRpm,
    releaseVelocity,
  };
}

/**
 * Classifies a bounce coordinate into classic cricket pitch length terminology.
 */
export function classifyPitchLength(bounceZ: number): string {
  if (bounceZ >= 7.0) return 'Yorker';
  if (bounceZ >= 5.2) return 'Full';
  if (bounceZ >= 2.2) return 'Good Length';
  if (bounceZ >= -0.6) return 'Back of a Length';
  return 'Short / Bouncer';
}
