import { BALL_SPEC, PHYSICS } from '../../data/constants';
import type { DeliverySpec, PitchProfile, Vec3 } from '../../types/cricket';
import { computeAeroAcceleration } from './ballPhysics';

/**
 * Predicts the exact bounce point (x, 0, z) and arrival time at the striker's crease (z = targetZ)
 * by running the real aerodynamic integrator forward (no fake straight-line markers!).
 */
export function predictDeliveryPath(
  delivery: DeliverySpec,
  pitch: PitchProfile,
  stopAtZ = 8.9,
): {
  bouncePoint: Vec3 | null;
  arrivalPoint: Vec3;
  arrivalTimeSec: number;
  points: Vec3[];
} {
  const pos: Vec3 = { ...delivery.releasePos };
  const vel: Vec3 = { ...delivery.releaseVelocity };
  const spin: Vec3 = {
    x: (delivery.topSpinRpm * Math.PI * 2) / 60,
    y: (delivery.spinRpm * Math.PI * 2) / 60,
    z: 0,
  };

  const dt = PHYSICS.FIXED_DT;
  let t = 0;
  let hasBounced = false;
  let bouncePoint: Vec3 | null = null;
  const points: Vec3[] = [{ ...pos }];

  for (let i = 0; i < 600; i++) {
    const a = computeAeroAcceleration(pos, vel, spin, delivery, false, hasBounced);
    vel.x += a.x * dt;
    vel.y += a.y * dt;
    vel.z += a.z * dt;
    pos.x += vel.x * dt;
    pos.y += vel.y * dt;
    pos.z += vel.z * dt;
    t += dt;

    if (!hasBounced && pos.y <= BALL_SPEC.RADIUS) {
      pos.y = BALL_SPEC.RADIUS;
      hasBounced = true;
      bouncePoint = { ...pos };
      vel.y = Math.abs(vel.y) * pitch.restitution;
      vel.x = vel.x * (1 - pitch.friction) - spin.y * 0.028 * pitch.spinGrip + delivery.seamKick * 0.62 * pitch.seamFactor;
      vel.z *= 1 - pitch.friction;
      spin.y *= 0.58;
    }

    if (i % 6 === 0) {
      points.push({ ...pos });
    }

    if (pos.z >= stopAtZ) {
      break;
    }
  }

  return {
    bouncePoint,
    arrivalPoint: { ...pos },
    arrivalTimeSec: t,
    points,
  };
}
