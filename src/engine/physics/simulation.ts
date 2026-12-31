import { BALL_SPEC, FIELD, PHYSICS } from '../../data/constants';
import type {
  BallSimulationState,
  DeliveryOutcome,
  DeliverySpec,
  PitchProfile,
  ShotDirection,
  ShotModifier,
  ShotSpec,
  StumpRigidState,
} from '../../types/cricket';
import { resolveBatBallImpact } from '../batting/batCollision';
import type { TimingThresholds } from '../batting/timingEngine';
import { stepBallMotion } from './ballPhysics';
import { horizontalDistance, isOutsideBoundary, msToKmh, rpmToRadSec } from './vector';
import { checkBallWicketCollision, stepDislodgedWickets } from './wicketCollision';

export interface SimulationCallbacks {
  onBounce?: (speed: number, isOnPitch: boolean) => void;
  onBatHit?: (exitSpeedKmh: number, timing: string, edgeType: string) => void;
  onWicket?: (impactSpeed: number) => void;
  onOutcome?: (outcome: DeliveryOutcome, runs: number, commentary: string) => void;
}

/**
 * Creates a fresh ball simulation state before delivery.
 */
export function createInitialBallState(): BallSimulationState {
  return {
    position: { x: -0.62, y: 1.4, z: -18.5 },
    velocity: { x: 0, y: 0, z: 0 },
    spin: { x: 0, y: 0, z: 0 },
    orientation: { x: 0, y: 0, z: 0 },
    phase: 'ready',
    elapsed: 0,
    hasBounced: false,
    bouncePoint: null,
    bounceCount: 0,
    wasHit: false,
    hitPoint: null,
    exitSpeedKmh: 0,
    hitStumps: false,
    stumpHitPoint: null,
    landingPrediction: null,
    maxHeight: 1.4,
    distanceFromCenter: 0,
    trail: [],
    outcome: 'none',
    runsScored: 0,
    timingQuality: null,
    timingErrorMs: null,
    shotPlayed: null,
    shotDirection: null,
    shotModifier: 'balanced',
    edgeType: 'none',
    hitTimeSec: 0,
    stoppedByFielderId: null,
    caughtByFielderId: null,
    throwActive: false,
    deadTimer: 0,
    commentary: 'Field is set. Bowler ready at the top of the mark.',
  };
}

/**
 * Transitions the ball state to live flight from the bowler's release point.
 */
export function launchDeliveryBall(
  ball: BallSimulationState,
  delivery: DeliverySpec,
  landingPrediction: { x: number; y: number; z: number } | null,
): void {
  ball.position = { ...delivery.releasePos };
  ball.velocity = { ...delivery.releaseVelocity };
  ball.spin = {
    x: rpmToRadSec(delivery.topSpinRpm),
    y: rpmToRadSec(delivery.spinRpm),
    z: 0,
  };
  ball.orientation = { x: 0, y: 0, z: 0 };
  ball.phase = 'in_flight';
  ball.elapsed = 0;
  ball.hasBounced = false;
  ball.bouncePoint = null;
  ball.bounceCount = 0;
  ball.wasHit = false;
  ball.hitPoint = null;
  ball.exitSpeedKmh = 0;
  ball.hitStumps = false;
  ball.stumpHitPoint = null;
  ball.landingPrediction = landingPrediction;
  ball.maxHeight = delivery.releasePos.y;
  ball.distanceFromCenter = 0;
  ball.trail = [{ ...delivery.releasePos }];
  ball.outcome = 'none';
  ball.runsScored = 0;
  ball.timingQuality = null;
  ball.timingErrorMs = null;
  ball.shotPlayed = null;
  ball.shotDirection = null;
  ball.shotModifier = 'balanced';
  ball.edgeType = 'none';
  ball.hitTimeSec = 0;
  ball.stoppedByFielderId = null;
  ball.caughtByFielderId = null;
  ball.throwActive = false;
  ball.deadTimer = 0;
}

/**
 * Attempts a player batting stroke on the active delivery at the exact moment of trigger.
 */
export function executePlayerShot(
  ball: BallSimulationState,
  shot: ShotSpec,
  expectedArrivalTimeSec: number,
  batterPowerRating: number,
  batterTimingRating: number,
  aimOffsetRad: number,
  callbacks?: SimulationCallbacks,
  batterOffsetX = 0,
  shotModifier: ShotModifier = 'balanced',
  directionOverrideRad?: number,
  shotDirection?: ShotDirection,
  timingThresholds?: TimingThresholds,
): {
  attempted: boolean;
  contacted: boolean;
  timingQuality: BallSimulationState['timingQuality'];
  timingErrorMs: number;
  exitSpeedKmh: number;
} {
  if ((ball.phase !== 'in_flight' && ball.phase !== 'bounced') || ball.wasHit || ball.hitStumps) {
    return {
      attempted: false,
      contacted: false,
      timingQuality: null,
      timingErrorMs: 0,
      exitSpeedKmh: 0,
    };
  }

  // Timing error: negative = swung early (before arrival), positive = swung late
  const timingErrorMs = (ball.elapsed - expectedArrivalTimeSec) * 1000;
  ball.shotPlayed = shot.type;
  ball.shotDirection = shotDirection ?? null;
  ball.shotModifier = shotModifier;
  ball.timingErrorMs = Math.round(timingErrorMs);

  const result = resolveBatBallImpact(
    ball,
    shot,
    timingErrorMs,
    batterPowerRating,
    batterTimingRating,
    aimOffsetRad,
    batterOffsetX,
    shotModifier,
    directionOverrideRad,
    timingThresholds,
  );

  ball.timingQuality = result.timingQuality;
  ball.edgeType = result.edgeType;

  if (!result.contacted) {
    return {
      attempted: true,
      contacted: false,
      timingQuality: result.timingQuality,
      timingErrorMs: Math.round(timingErrorMs),
      exitSpeedKmh: 0,
    };
  }

  // Apply realistic post-contact ball velocity & spin
  ball.wasHit = true;
  ball.phase = 'hit';
  ball.hitPoint = { ...ball.position };
  ball.hitTimeSec = ball.elapsed;
  ball.velocity = { ...result.exitVelocity };
  ball.spin = { ...result.exitSpin };
  ball.exitSpeedKmh = Math.round(result.exitSpeedKmh * 10) / 10;
  ball.bounceCount = 0; // reset bounce count post-hit to distinguish clean SIX from FOUR!
  ball.trail = [{ ...ball.position }];

  const modLabel = shotModifier === 'lofted' ? 'Lofted ' : shotModifier === 'grounded' ? 'Grounded ' : '';
  const dirLabel = shotDirection ? ` (${shotDirection.toUpperCase()})` : '';
  const commentary =
    result.edgeType !== 'none'
      ? `Thick ${result.edgeType.replace('_', ' ')}! Flies off the blade at ${ball.exitSpeedKmh.toFixed(0)} km/h.`
      : result.timingQuality === 'perfect'
        ? `CRACK! Pure middle — ${modLabel}${shot.label}${dirLabel} at ${ball.exitSpeedKmh.toFixed(0)} km/h!`
        : `${modLabel}${shot.label}${dirLabel} (${result.timingQuality}) — ${ball.exitSpeedKmh.toFixed(0)} km/h off the willow.`;

  ball.commentary = commentary;
  callbacks?.onBatHit?.(ball.exitSpeedKmh, result.timingQuality, result.edgeType);

  return {
    attempted: true,
    contacted: true,
    timingQuality: result.timingQuality,
    timingErrorMs: Math.round(timingErrorMs),
    exitSpeedKmh: ball.exitSpeedKmh,
  };
}

/**
 * Estimates run scoring for Stage 1 based on physics resting position / boundary cross
 * when full 11-man fielding AI arrives in Stage 2.
 */
function scoreShotFromPhysics(ball: BallSimulationState): { outcome: DeliveryOutcome; runs: number; commentary: string } {
  const dist = horizontalDistance(ball.position.x, ball.position.z);
  const crossedBoundary = isOutsideBoundary(
    ball.position.x,
    ball.position.z,
    FIELD.BOUNDARY_RADIUS_X,
    FIELD.BOUNDARY_RADIUS_Z,
  );

  if (crossedBoundary) {
    if (ball.bounceCount === 0) {
      return {
        outcome: 'six',
        runs: 6,
        commentary: `MAXIMUM! Huge strike soaring ${dist.toFixed(0)}m into the stands — SIX!`,
      };
    }
    return {
      outcome: 'four',
      runs: 4,
      commentary: `RACING TO THE ROPE! Crisp boundary — FOUR runs!`,
    };
  }

  if (dist >= 44) {
    return { outcome: 'runs_3', runs: 3, commentary: `Well-placed deep into the outfield — they hustle back for three!` };
  }
  if (dist >= 27) {
    return { outcome: 'runs_2', runs: 2, commentary: `Pierced the inner ring — comfortable two runs.` };
  }
  if (dist >= 14.5) {
    return { outcome: 'runs_1', runs: 1, commentary: `Worked into the gap for a sharp single.` };
  }
  return { outcome: 'dot', runs: 0, commentary: `Solidly stopped inside the circle. Dot ball.` };
}

/**
 * Advances the simulation by one fixed physics sub-step (dt = 1/240s).
 */
export function stepSimulation(
  ball: BallSimulationState,
  strikerStumps: StumpRigidState[],
  bowlerStumps: StumpRigidState[],
  pitch: PitchProfile,
  delivery: DeliverySpec | null,
  dt: number,
  callbacks?: SimulationCallbacks,
): void {
  // Always keep dislodged stumps tumbling smoothly even after ball is dead
  stepDislodgedWickets(strikerStumps, dt);
  stepDislodgedWickets(bowlerStumps, dt);

  if (ball.phase === 'dead') {
    ball.deadTimer += dt;
    return;
  }

  if (ball.phase !== 'in_flight' && ball.phase !== 'bounced' && ball.phase !== 'hit') {
    return;
  }

  const prevPos = { ...ball.position };
  ball.elapsed += dt;

  const bounceEvt = stepBallMotion(ball, dt, pitch, delivery);
  if (bounceEvt) {
    if (!ball.wasHit && ball.phase === 'in_flight') {
      ball.phase = 'bounced';
    }
    callbacks?.onBounce?.(bounceEvt.impactSpeed, bounceEvt.isOnPitch);
  }

  // Record high-resolution visual trail (keep last 85 points)
  const lastTrail = ball.trail[ball.trail.length - 1];
  if (
    !lastTrail ||
    Math.hypot(ball.position.x - lastTrail.x, ball.position.y - lastTrail.y, ball.position.z - lastTrail.z) > 0.35
  ) {
    ball.trail.push({ ...ball.position });
    if (ball.trail.length > 90) {
      ball.trail.shift();
    }
  }

  // Check swept collision against striker's stumps (BOWLED!)
  if (!ball.hitStumps && !ball.wasHit) {
    const stumpHit = checkBallWicketCollision(prevPos, ball, strikerStumps);
    if (stumpHit) {
      ball.hitStumps = true;
      ball.stumpHitPoint = { ...stumpHit.impactPoint };
      ball.phase = 'dead';
      ball.outcome = 'bowled';
      ball.runsScored = 0;
      ball.deadTimer = 0;
      ball.commentary = `TIMBER! Knocked over middle and off — BOWLED at ${delivery ? delivery.speedKmh.toFixed(0) : msToKmh(stumpHit.impactSpeed).toFixed(0)} km/h!`;
      callbacks?.onWicket?.(stumpHit.impactSpeed);
      callbacks?.onOutcome?.('bowled', 0, ball.commentary);
      return;
    }
  }

  // Also check bowler's stumps on fierce straight drives (visual drama!)
  if (ball.wasHit && ball.elapsed > 0.1) {
    checkBallWicketCollision(prevPos, ball, bowlerStumps);
  }

  ball.distanceFromCenter = horizontalDistance(ball.position.x, ball.position.z);

  // Check boundary crossing after bat contact (skip if fielder already caught or threw ball)
  if (ball.wasHit && !ball.caughtByFielderId && !ball.throwActive) {
    const outside = isOutsideBoundary(
      ball.position.x,
      ball.position.z,
      FIELD.BOUNDARY_RADIUS_X,
      FIELD.BOUNDARY_RADIUS_Z,
    );
    if (outside) {
      const scored = scoreShotFromPhysics(ball);
      ball.phase = 'dead';
      ball.outcome = scored.outcome;
      ball.runsScored = scored.runs;
      ball.deadTimer = 0;
      ball.commentary = scored.commentary;
      callbacks?.onOutcome?.(scored.outcome, scored.runs, scored.commentary);
      return;
    }

    // Settle dead once ball slows down or exceeds max chase time
    const speed = Math.hypot(ball.velocity.x, ball.velocity.y, ball.velocity.z);
    if (
      (ball.bounceCount >= 1 && ball.position.y <= BALL_SPEC.RADIUS + 0.08 && speed < PHYSICS.GROUND_STOP_SPEED * 2.2) ||
      ball.elapsed > 6.2
    ) {
      const scored = scoreShotFromPhysics(ball);
      ball.phase = 'dead';
      ball.outcome = scored.outcome;
      ball.runsScored = scored.runs;
      ball.deadTimer = 0;
      ball.commentary = scored.commentary;
      callbacks?.onOutcome?.(scored.outcome, scored.runs, scored.commentary);
      return;
    }
  } else {
    // Ball passed through to wicketkeeper
    if (ball.position.z >= 13.55) {
      const isWide = Math.abs(ball.position.x) > 0.92;
      ball.phase = 'dead';
      ball.outcome = isWide ? 'wide' : 'dot';
      ball.runsScored = isWide ? 1 : 0;
      ball.deadTimer = 0;
      ball.commentary = isWide
        ? `Wide ball outside the tramline! Extra run awarded.`
        : ball.timingQuality === 'missed'
          ? `Beaten! Whizzes past the outside edge into the keeper's gloves.`
          : `Left alone cleanly through to the wicketkeeper.`;
      callbacks?.onOutcome?.(ball.outcome, ball.runsScored, ball.commentary);
      return;
    }

    // Safety timeout
    if (ball.elapsed > 2.6) {
      ball.phase = 'dead';
      ball.outcome = 'dot';
      ball.runsScored = 0;
      ball.deadTimer = 0;
      ball.commentary = `Dot ball.`;
      callbacks?.onOutcome?.('dot', 0, ball.commentary);
    }
  }
}
