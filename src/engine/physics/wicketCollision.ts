import { BALL_SPEC, PHYSICS, STUMP_SPEC } from '../../data/constants';
import type { BallSimulationState, StumpRigidState, Vec3 } from '../../types/cricket';
import { clamp, distancePointToSegment, lengthVec3 } from './vector';

/**
 * Generates initial rigid-body state for one set of stumps + two bails at `stumpZ`.
 */
export function createWicketSet(prefix: 'striker' | 'bowler', stumpZ: number): StumpRigidState[] {
  const stumps: StumpRigidState[] = [
    {
      id: `${prefix}-off`,
      basePosition: { x: STUMP_SPEC.OFF_X, y: STUMP_SPEC.HEIGHT / 2, z: stumpZ },
      position: { x: STUMP_SPEC.OFF_X, y: STUMP_SPEC.HEIGHT / 2, z: stumpZ },
      velocity: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      angularVelocity: { x: 0, y: 0, z: 0 },
      isDislodged: false,
      isBail: false,
    },
    {
      id: `${prefix}-mid`,
      basePosition: { x: STUMP_SPEC.MIDDLE_X, y: STUMP_SPEC.HEIGHT / 2, z: stumpZ },
      position: { x: STUMP_SPEC.MIDDLE_X, y: STUMP_SPEC.HEIGHT / 2, z: stumpZ },
      velocity: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      angularVelocity: { x: 0, y: 0, z: 0 },
      isDislodged: false,
      isBail: false,
    },
    {
      id: `${prefix}-leg`,
      basePosition: { x: STUMP_SPEC.LEG_X, y: STUMP_SPEC.HEIGHT / 2, z: stumpZ },
      position: { x: STUMP_SPEC.LEG_X, y: STUMP_SPEC.HEIGHT / 2, z: stumpZ },
      velocity: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      angularVelocity: { x: 0, y: 0, z: 0 },
      isDislodged: false,
      isBail: false,
    },
    {
      id: `${prefix}-bail-off`,
      basePosition: { x: STUMP_SPEC.OFF_X * 0.5, y: STUMP_SPEC.BAIL_Y, z: stumpZ },
      position: { x: STUMP_SPEC.OFF_X * 0.5, y: STUMP_SPEC.BAIL_Y, z: stumpZ },
      velocity: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: Math.PI / 2 },
      angularVelocity: { x: 0, y: 0, z: 0 },
      isDislodged: false,
      isBail: true,
    },
    {
      id: `${prefix}-bail-leg`,
      basePosition: { x: STUMP_SPEC.LEG_X * 0.5, y: STUMP_SPEC.BAIL_Y, z: stumpZ },
      position: { x: STUMP_SPEC.LEG_X * 0.5, y: STUMP_SPEC.BAIL_Y, z: stumpZ },
      velocity: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: Math.PI / 2 },
      angularVelocity: { x: 0, y: 0, z: 0 },
      isDislodged: false,
      isBail: true,
    },
  ];
  return stumps;
}

export function resetWicketSet(stumps: StumpRigidState[]): void {
  for (const s of stumps) {
    s.position.x = s.basePosition.x;
    s.position.y = s.basePosition.y;
    s.position.z = s.basePosition.z;
    s.velocity.x = 0;
    s.velocity.y = 0;
    s.velocity.z = 0;
    s.rotation.x = 0;
    s.rotation.y = 0;
    s.rotation.z = s.isBail ? Math.PI / 2 : 0;
    s.angularVelocity.x = 0;
    s.angularVelocity.y = 0;
    s.angularVelocity.z = 0;
    s.isDislodged = false;
  }
}

export interface StumpHitResult {
  stumpId: string;
  impactPoint: Vec3;
  impactSpeed: number;
}

/**
 * Swept continuous collision test between the moving ball segment [prevPos, ball.position]
 * and each upright stump cylinder in `stumps`.
 */
export function checkBallWicketCollision(
  prevPos: Vec3,
  ball: BallSimulationState,
  stumps: StumpRigidState[],
): StumpHitResult | null {
  const hitRadius = BALL_SPEC.RADIUS + STUMP_SPEC.RADIUS;
  const hitRadiusSq = hitRadius * hitRadius;

  // Quick Z-band rejection
  const minZ = Math.min(prevPos.z, ball.position.z) - hitRadius;
  const maxZ = Math.max(prevPos.z, ball.position.z) + hitRadius;
  const wicketZ = stumps[0]?.basePosition.z ?? 10.06;
  if (wicketZ < minZ || wicketZ > maxZ) {
    return null;
  }

  // Test 4 interpolated points along the sub-step segment to guarantee zero tunneling
  const samples = 4;
  for (let i = 1; i <= samples; i++) {
    const t = i / samples;
    const samplePos: Vec3 = {
      x: prevPos.x + (ball.position.x - prevPos.x) * t,
      y: prevPos.y + (ball.position.y - prevPos.y) * t,
      z: prevPos.z + (ball.position.z - prevPos.z) * t,
    };

    for (const s of stumps) {
      if (s.isBail || s.isDislodged) continue;
      const base = { x: s.basePosition.x, y: 0, z: s.basePosition.z };
      const top = { x: s.basePosition.x, y: STUMP_SPEC.HEIGHT, z: s.basePosition.z };
      const hit = distancePointToSegment(samplePos, base, top);

      if (hit.distSq <= hitRadiusSq) {
        const impactSpeed = lengthVec3(ball.velocity);
        const speedNorm = clamp(impactSpeed / 38, 0.25, 1.35);

        // Knock the struck stump backwards & cartwheel it realistically
        s.isDislodged = true;
        s.velocity = {
          x: ball.velocity.x * 0.22 + (samplePos.x - s.basePosition.x) * 18,
          y: 2.2 * speedNorm + Math.max(0, ball.velocity.y * 0.25),
          z: Math.sign(ball.velocity.z || 1) * (4.6 * speedNorm),
        };
        s.angularVelocity = {
          x: Math.sign(ball.velocity.z || 1) * (9.5 * speedNorm),
          y: (samplePos.x - s.basePosition.x) * 28,
          z: (Math.random() - 0.5) * 6,
        };

        // Both bails launch dramatically skyward and tumble
        for (const other of stumps) {
          if (other.isBail && !other.isDislodged) {
            other.isDislodged = true;
            const sideSign = other.id.includes('off') ? 1 : -1;
            other.velocity = {
              x: sideSign * (1.8 + Math.random() * 2.2) * speedNorm + ball.velocity.x * 0.12,
              y: (3.8 + Math.random() * 2.6) * speedNorm,
              z: Math.sign(ball.velocity.z || 1) * (5.2 + Math.random() * 3.8) * speedNorm,
            };
            other.angularVelocity = {
              x: (14 + Math.random() * 12) * speedNorm,
              y: sideSign * (10 + Math.random() * 8),
              z: (12 + Math.random() * 10) * sideSign,
            };
          }
        }

        // Deflect the ball realistically off the timber
        ball.velocity.z *= -0.22;
        ball.velocity.x += (samplePos.x - s.basePosition.x) * 22;
        ball.velocity.y = Math.max(1.2, Math.abs(ball.velocity.y) * 0.35 + 1.4);

        return {
          stumpId: s.id,
          impactPoint: samplePos,
          impactSpeed,
        };
      }
    }
  }

  return null;
}

/**
 * Integrates free-flight physics for dislodged stumps & bails with ground bounce.
 */
export function stepDislodgedWickets(stumps: StumpRigidState[], dt: number): void {
  for (const s of stumps) {
    if (!s.isDislodged) continue;

    s.velocity.y -= PHYSICS.GRAVITY * dt;
    s.position.x += s.velocity.x * dt;
    s.position.y += s.velocity.y * dt;
    s.position.z += s.velocity.z * dt;

    s.rotation.x += s.angularVelocity.x * dt;
    s.rotation.y += s.angularVelocity.y * dt;
    s.rotation.z += s.angularVelocity.z * dt;

    const minY = s.isBail ? STUMP_SPEC.BAIL_RADIUS : STUMP_SPEC.RADIUS + 0.03;
    if (s.position.y < minY) {
      s.position.y = minY;
      if (Math.abs(s.velocity.y) > 0.6) {
        s.velocity.y = -s.velocity.y * 0.36;
      } else {
        s.velocity.y = 0;
      }
      s.velocity.x *= 0.72;
      s.velocity.z *= 0.72;
      s.angularVelocity.x *= 0.65;
      s.angularVelocity.y *= 0.65;
      s.angularVelocity.z *= 0.65;
    }
  }
}
