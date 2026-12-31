import { BALL_SPEC, FIELD, PHYSICS } from '../../data/constants';
import type { BallSimulationState, DeliverySpec, PitchProfile, Vec3 } from '../../types/cricket';
import { clamp, crossVec3, lengthVec3 } from './vector';

/**
 * Computes instantaneous aerodynamic acceleration on the cricket ball:
 *   1. Gravity (-g y)
 *   2. Quadratic aerodynamic drag (-0.5 * rho * Cd * A * |v| * v / m)
 *   3. Magnus lift/drift/dip from ball spin (omega x v)
 *   4. Conventional or late reverse swing lateral force
 */
export function computeAeroAcceleration(
  pos: Vec3,
  vel: Vec3,
  spin: Vec3,
  delivery: DeliverySpec | null,
  wasHit: boolean,
  hasBounced: boolean,
): Vec3 {
  const speed = lengthVec3(vel);
  let ax = 0;
  let ay = -PHYSICS.GRAVITY;
  let az = 0;

  if (speed > 0.05) {
    // 1. Quadratic drag
    const dragFactor =
      (0.5 * PHYSICS.AIR_DENSITY * PHYSICS.DRAG_COEFFICIENT * BALL_SPEC.AREA * speed) /
      BALL_SPEC.MASS;
    ax -= vel.x * dragFactor;
    ay -= vel.y * dragFactor;
    az -= vel.z * dragFactor;

    // 2. Magnus force from spin (dip on topspin, drift on sidespin, carry on backspin)
    const spinCrossV = crossVec3(spin, vel);
    const spinMag = lengthVec3(spin);
    if (spinMag > 1e-2) {
      const spinParam = clamp((BALL_SPEC.RADIUS * spinMag) / speed, 0, 0.7);
      const liftCoeff = PHYSICS.MAGNUS_COEFFICIENT * (1.2 * spinParam + 0.06);
      const magnusForceMag = 0.5 * PHYSICS.AIR_DENSITY * BALL_SPEC.AREA * liftCoeff * speed * speed;
      const scvLen = lengthVec3(spinCrossV);
      if (scvLen > 1e-4) {
        const accelMag = magnusForceMag / BALL_SPEC.MASS;
        ax += (spinCrossV.x / scvLen) * accelMag;
        ay += (spinCrossV.y / scvLen) * accelMag;
        az += (spinCrossV.z / scvLen) * accelMag;
      }
    }

    // 3. Conventional & Reverse swing (pre-bounce, pre-hit only)
    if (delivery && !wasHit && !hasBounced && Math.abs(delivery.swingAccel) > 0.01) {
      const travelProgress = clamp((pos.z - delivery.releasePos.z) / 18, 0, 1);
      // Conventional swing ramps gently; reverse swing kicks late in flight
      const swingEnvelope = delivery.reverseSwing
        ? Math.pow(travelProgress, 2.2) * 1.45
        : 0.45 + 0.75 * travelProgress;
      ax += delivery.swingAccel * swingEnvelope;
    }
  }

  return { x: ax, y: ay, z: az };
}

export interface GroundBounceEvent {
  position: Vec3;
  isOnPitch: boolean;
  impactSpeed: number;
}

/**
 * Integrates one fixed physics sub-step (dt <= 1/240s) with semi-implicit RK2 midpoint
 * for crisp accuracy on aerodynamic trajectories and ground bounce response.
 */
export function stepBallMotion(
  ball: BallSimulationState,
  dt: number,
  pitch: PitchProfile,
  delivery: DeliverySpec | null,
): GroundBounceEvent | null {
  const prevPos = { ...ball.position };
  const prevVel = { ...ball.velocity };

  // Midpoint RK2 integration
  const a1 = computeAeroAcceleration(prevPos, prevVel, ball.spin, delivery, ball.wasHit, ball.hasBounced);
  const midPos: Vec3 = {
    x: prevPos.x + prevVel.x * (dt * 0.5),
    y: prevPos.y + prevVel.y * (dt * 0.5),
    z: prevPos.z + prevVel.z * (dt * 0.5),
  };
  const midVel: Vec3 = {
    x: prevVel.x + a1.x * (dt * 0.5),
    y: prevVel.y + a1.y * (dt * 0.5),
    z: prevVel.z + a1.z * (dt * 0.5),
  };
  const a2 = computeAeroAcceleration(midPos, midVel, ball.spin, delivery, ball.wasHit, ball.hasBounced);

  ball.velocity.x += a2.x * dt;
  ball.velocity.y += a2.y * dt;
  ball.velocity.z += a2.z * dt;

  ball.position.x += midVel.x * dt;
  ball.position.y += midVel.y * dt;
  ball.position.z += midVel.z * dt;

  // Spin decays subtly in air
  const spinDrag = Math.exp(-0.22 * dt);
  ball.spin.x *= spinDrag;
  ball.spin.y *= spinDrag;
  ball.spin.z *= spinDrag;

  // Visual orientation integration (authentic rolling/seam tumble)
  ball.orientation.x += (ball.spin.x + ball.velocity.z / BALL_SPEC.RADIUS) * dt * 0.35;
  ball.orientation.y += ball.spin.y * dt * 0.5;
  ball.orientation.z += (ball.spin.z - ball.velocity.x / BALL_SPEC.RADIUS) * dt * 0.35;

  if (ball.position.y > ball.maxHeight) {
    ball.maxHeight = ball.position.y;
  }

  // Ground collision check (with exact y-crossing interpolation)
  const groundY = BALL_SPEC.RADIUS;
  if (ball.position.y <= groundY) {
    const impactSpeed = Math.abs(ball.velocity.y);
    const prevYAbove = prevPos.y - groundY;
    const deltaY = prevPos.y - ball.position.y;
    const tHit = deltaY > 1e-6 ? clamp(prevYAbove / deltaY, 0, 1) : 0;

    ball.position.x = prevPos.x + (ball.position.x - prevPos.x) * tHit;
    ball.position.z = prevPos.z + (ball.position.z - prevPos.z) * tHit;
    ball.position.y = groundY;

    const isOnPitch =
      Math.abs(ball.position.x) <= FIELD.PITCH_WIDTH * 0.5 &&
      Math.abs(ball.position.z) <= FIELD.PITCH_LENGTH * 0.5;

    if (impactSpeed > 0.75) {
      // Bouncing impact
      const restitution = isOnPitch ? pitch.restitution : PHYSICS.OUTFIELD_RESTITUTION;
      const friction = isOnPitch ? pitch.friction : 0.24;

      // Topspin dips and shoots faster / steeper; backspin sits up
      const topSpinBonus = isOnPitch ? clamp(-ball.spin.x * 0.0022, -0.08, 0.1) : 0;
      ball.velocity.y = impactSpeed * clamp(restitution + topSpinBonus, 0.25, 0.82);

      // Horizontal pace retention
      const speedRetention = clamp(1 - friction, 0.55, 0.96);
      ball.velocity.x *= speedRetention;
      ball.velocity.z *= speedRetention;

      // Pitch seam deviation + spin grip on first bounce of a bowled delivery
      if (!ball.wasHit && isOnPitch && !ball.hasBounced && delivery) {
        // Spin turn: positive spin.y (off-spin) kicks toward -X (into RHB)
        const spinTurnVelocity =
          -ball.spin.y * 0.028 * pitch.spinGrip;
        // Seam movement off the pitch
        const seamVelocity =
          delivery.seamKick * 0.62 * pitch.seamFactor;
        ball.velocity.x += spinTurnVelocity + seamVelocity;

        // Sharp spin slows ball slightly but gives realistic kick
        if (Math.abs(delivery.spinRpm) > 600) {
          ball.velocity.y += Math.max(0, (delivery.topSpinRpm / 1800) * 0.75);
          ball.velocity.z *= 0.93;
        }
        // Damping of angular spin after gripping
        ball.spin.y *= 0.58;
        ball.spin.x *= 0.72;
      } else if (!isOnPitch) {
        // Outfield grass grabs spin quickly
        ball.spin.x *= 0.4;
        ball.spin.y *= 0.4;
      }

      ball.hasBounced = true;
      ball.bounceCount += 1;
      if (!ball.bouncePoint) {
        ball.bouncePoint = { ...ball.position };
      }

      return {
        position: { ...ball.position },
        isOnPitch,
        impactSpeed,
      };
    } else {
      // Rolling along the outfield grass
      ball.velocity.y = 0;
      const rollDecel = isOnPitch ? 0.35 : PHYSICS.OUTFIELD_ROLLING_FRICTION * 2.4;
      const horizSpeed = Math.hypot(ball.velocity.x, ball.velocity.z);
      if (horizSpeed > 0.01) {
        const drop = rollDecel * dt * Math.max(2.0, horizSpeed * 0.38);
        const nextSpeed = Math.max(0, horizSpeed - drop);
        const scale = nextSpeed / horizSpeed;
        ball.velocity.x *= scale;
        ball.velocity.z *= scale;
      }
      ball.spin.x = ball.velocity.z / BALL_SPEC.RADIUS;
      ball.spin.z = -ball.velocity.x / BALL_SPEC.RADIUS;
      ball.hasBounced = true;
    }
  }

  return null;
}
