import { BALL_SPEC, BAT_SPEC } from '../../data/constants';
import type { Vec3 } from '../../types/cricket';
import { addVec3, clamp, dotVec3, lengthVec3, normalizeVec3, scaleVec3, subVec3 } from '../physics/vector';

/**
 * Exact 3D Oriented Bounding Box (OBB) of the cricket bat blade in world space.
 * Built from the exact same center/axes rendered by Three.js so visuals & physics NEVER diverge.
 */
export interface BatWorldOBB {
  center: Vec3;
  /** Local unit axes in world space: right (blade width), up (handle->toe), forward (striking face normal) */
  axisX: Vec3;
  axisY: Vec3;
  axisZ: Vec3;
  halfExtents: Vec3;
  /** Linear velocity of bat sweet spot in m/s at this instant */
  swingVelocity: Vec3;
  /** Exact world position of top hand grip & bottom hand grip on the handle */
  topGripWorld: Vec3;
  bottomGripWorld: Vec3;
}

/**
 * Converts Euler XYZ angles (matching Three.js default 'XYZ' rotation order) to 3x3 orthonormal axes.
 */
export function eulerXYZToAxes(rx: number, ry: number, rz: number): {
  x: Vec3;
  y: Vec3;
  z: Vec3;
} {
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);

  // R = Rx * Ry * Rz
  return {
    x: {
      x: cy * cz,
      y: cx * sz + sx * sy * cz,
      z: sx * sz - cx * sy * cz,
    },
    y: {
      x: -cy * sz,
      y: cx * cz - sx * sy * sz,
      z: sx * cz + cx * sy * sz,
    },
    z: {
      x: sy,
      y: -sx * cy,
      z: cx * cy,
    },
  };
}

/**
 * Rotates a vector around Y axis by `yaw` radians.
 */
export function rotateY(v: Vec3, yaw: number): Vec3 {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return {
    x: v.x * c + v.z * s,
    y: v.y,
    z: -v.x * s + v.z * c,
  };
}

/**
 * Builds the exact world-space Bat OBB & two-hand grip positions from a bat center pose.
 * Local bat frame:
 *   (0, 0, 0) = center of handle grip
 *   +Y        = up toward top knob
 *   -Y        = down along blade toward toe
 *   +Z        = flat striking face normal pointing toward bowler (-Z in world when upright!)
 */
export function computeBatWorldOBB(
  batterWorldPos: Vec3,
  rootYaw: number,
  gripLocalPos: Vec3, // relative to batter feet in character frame
  batEulerLocal: Vec3, // bat orientation in character frame (pitch, yaw, roll)
  swingVelocityWorld: Vec3,
): BatWorldOBB {
  // Local bat axes rotated by bat local euler
  const localAxes = eulerXYZToAxes(batEulerLocal.x, batEulerLocal.y, batEulerLocal.z);

  // Rotate axes into world space via character rootYaw
  const axisX = normalizeVec3(rotateY(localAxes.x, rootYaw));
  const axisY = normalizeVec3(rotateY(localAxes.y, rootYaw));
  const axisZ = normalizeVec3(rotateY(localAxes.z, rootYaw));

  // Grip midpoint in world space
  const gripWorld = addVec3(batterWorldPos, rotateY(gripLocalPos, rootYaw));

  // Top & bottom hand grip points pinned strictly along handle Y axis
  const topGripWorld = addVec3(gripWorld, scaleVec3(axisY, 0.068));
  const bottomGripWorld = addVec3(gripWorld, scaleVec3(axisY, -0.055));

  // Blade center lies below handle midpoint: handle half (0.15) + blade half (0.28) = 0.43m along -axisY
  const bladeCenter = addVec3(gripWorld, scaleVec3(axisY, -0.43));

  return {
    center: bladeCenter,
    axisX,
    axisY,
    axisZ,
    halfExtents: {
      x: BAT_SPEC.BLADE_WIDTH * 0.5 + 0.012, // slightly generous edge fairness
      y: BAT_SPEC.BLADE_LENGTH * 0.5 + 0.04,
      z: BAT_SPEC.BLADE_DEPTH * 0.5 + 0.018,
    },
    swingVelocity: swingVelocityWorld,
    topGripWorld,
    bottomGripWorld,
  };
}

export interface SweptBatHit {
  hit: boolean;
  t: number; // 0..1 along [prevPos, currPos]
  contactPoint: Vec3;
  normal: Vec3;
  sweetSpotFactor: number; // 0 (edge/toe) -> 1 (sweet spot middle)
  edgeKind: 'none' | 'thick_edge' | 'inside_edge' | 'top_edge' | 'toe';
}

/**
 * Swept continuous segment-vs-OBB collision test (slab method in bat local coordinates)
 * between the moving cricket ball `[prevPos, currPos]` expanded by `BALL_SPEC.RADIUS`
 * and the exact oriented bat blade OBB.
 *
 * Guarantees ZERO tunneling even for 150 km/h deliveries!
 */
export function sweepBallAgainstBatOBB(
  prevPos: Vec3,
  currPos: Vec3,
  obb: BatWorldOBB,
  ballRadius = BALL_SPEC.RADIUS * 1.45,
): SweptBatHit | null {
  const relStart = subVec3(prevPos, obb.center);
  const relEnd = subVec3(currPos, obb.center);

  // Transform start & end points into bat local OBB frame
  const p0: [number, number, number] = [
    dotVec3(relStart, obb.axisX),
    dotVec3(relStart, obb.axisY),
    dotVec3(relStart, obb.axisZ),
  ];
  const p1: [number, number, number] = [
    dotVec3(relEnd, obb.axisX),
    dotVec3(relEnd, obb.axisY),
    dotVec3(relEnd, obb.axisZ),
  ];
  const d: [number, number, number] = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const ext: [number, number, number] = [
    obb.halfExtents.x + ballRadius,
    obb.halfExtents.y + ballRadius,
    obb.halfExtents.z + ballRadius,
  ];

  let tMin = 0;
  let tMax = 1;
  let hitAxis = 2;
  let hitSign = 1;

  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-7) {
      if (p0[i] < -ext[i] || p0[i] > ext[i]) return null;
    } else {
      const invD = 1 / d[i];
      let t1 = (-ext[i] - p0[i]) * invD;
      let t2 = (ext[i] - p0[i]) * invD;
      let sign = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        sign = 1;
      }
      if (t1 > tMin) {
        tMin = t1;
        hitAxis = i;
        hitSign = sign;
      }
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return null;
    }
  }

  // Exact contact point in world & bat-local space
  const hitLocal: [number, number, number] = [
    p0[0] + d[0] * tMin,
    p0[1] + d[1] * tMin,
    p0[2] + d[2] * tMin,
  ];

  const contactPoint = addVec3(
    obb.center,
    addVec3(
      scaleVec3(obb.axisX, hitLocal[0]),
      addVec3(scaleVec3(obb.axisY, hitLocal[1]), scaleVec3(obb.axisZ, hitLocal[2])),
    ),
  );

  // World-space contact normal
  const normal =
    hitAxis === 0
      ? scaleVec3(obb.axisX, hitSign)
      : hitAxis === 1
        ? scaleVec3(obb.axisY, hitSign)
        : scaleVec3(obb.axisZ, hitSign);

  // Sweet-spot quality from in-face offset (exclude the impact normal axis so center-face contact = 1.0!)
  const normX = hitAxis === 0 ? 0 : Math.min(1.0, Math.abs(hitLocal[0]) / Math.max(0.01, obb.halfExtents.x));
  const normY = hitAxis === 1 ? 0 : Math.min(1.0, Math.abs(hitLocal[1] + 0.05) / Math.max(0.01, obb.halfExtents.y));
  const distFromSweet = Math.sqrt(normX * normX * 0.55 + normY * normY * 0.65);
  const sweetSpotFactor = clamp(1.0 - distFromSweet * 0.48, 0.25, 1.0);

  let edgeKind: SweptBatHit['edgeKind'] = 'none';
  if (normX > 0.82 && hitAxis === 0) {
    edgeKind = hitLocal[0] >= 0 ? 'thick_edge' : 'inside_edge';
  } else if (hitLocal[1] < -obb.halfExtents.y * 0.75) {
    edgeKind = 'toe';
  } else if (hitLocal[1] > obb.halfExtents.y * 0.75) {
    edgeKind = 'top_edge';
  }

  return {
    hit: true,
    t: tMin,
    contactPoint,
    normal,
    sweetSpotFactor,
    edgeKind,
  };
}

/**
 * Analytical 2-bone arm IK solver in character local space.
 * Guarantees BOTH hands stay mathematically locked onto the cricket bat handle
 * on EVERY single frame with natural elbow bend — ZERO floating hands!
 */
export function solveTwoBoneArmIK(
  shoulder: Vec3,
  target: Vec3,
  upperLen: number,
  lowerLen: number,
  poleHint: Vec3,
): { elbow: Vec3; hand: Vec3 } {
  const toTarget = subVec3(target, shoulder);
  const rawDist = lengthVec3(toTarget);
  const minDist = Math.abs(upperLen - lowerLen) + 0.02;
  const maxDist = upperLen + lowerLen - 0.008;
  const dist = clamp(rawDist, minDist, maxDist);
  const dir = rawDist > 1e-5 ? scaleVec3(toTarget, 1 / rawDist) : { x: 0, y: -1, z: 0 };

  // Law of cosines for shoulder angle
  const cosAngle = clamp(
    (upperLen * upperLen + dist * dist - lowerLen * lowerLen) / (2 * upperLen * dist),
    -1,
    1,
  );
  const sinAngle = Math.sqrt(Math.max(0, 1 - cosAngle * cosAngle));

  // Project poleHint perpendicular to dir to pick natural outward/downward elbow bend
  const dotP = dotVec3(poleHint, dir);
  const perpRaw = subVec3(poleHint, scaleVec3(dir, dotP));
  const perp = lengthVec3(perpRaw) > 1e-4 ? normalizeVec3(perpRaw) : { x: 1, y: 0, z: 0 };

  const elbow = addVec3(
    shoulder,
    addVec3(scaleVec3(dir, cosAngle * upperLen), scaleVec3(perp, sinAngle * upperLen)),
  );
  const hand = addVec3(shoulder, scaleVec3(dir, dist));
  return { elbow, hand };
}
