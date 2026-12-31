import { FIELD } from '../../data/constants';
import type {
  BallSimulationState,
  FielderRuntimeState,
  PitchProfile,
  ShotModifier,
  Vec3,
} from '../../types/cricket';
import { predictPostHitTrajectory } from '../fielding/fieldingAI';
import { horizontalDistance, isOutsideBoundary, msToKmh } from '../physics/vector';

export type TrajectoryVisState =
  | 'idle'
  | 'contact'
  | 'travelling'
  | 'approaching'
  | 'landed'
  | 'completed';

export interface ShotTelemetrySnapshot {
  state: TrajectoryVisState;
  shotType: ShotModifier;
  directionLabel: 'Straight' | 'Off Side' | 'Leg Side';
  ballSpeedKmh: number;
  shotDistanceM: number;
  maxHeightM: number;
  landingDistanceM: number;
  projectedResult:
    | 'POSSIBLE SIX'
    | 'BOUNDARY LINE'
    | 'CATCH CHANCE'
    | 'FIELDED'
    | 'IN THE GAP'
    | 'DEAD BALL';
  projectedLanding: Vec3 | null;
  interceptionPoint: Vec3 | null;
  nearestFielderName: string | null;
  nearestFielderDistM: number;
  predictedPath: Vec3[];
}

function classifyDirectionFromVelocity(ball: BallSimulationState): 'Straight' | 'Off Side' | 'Leg Side' {
  const vx = ball.velocity.x;
  const vz = ball.velocity.z;
  const ref = ball.hitPoint ? { x: ball.position.x - ball.hitPoint.x, z: ball.position.z - ball.hitPoint.z } : { x: vx, z: vz };
  const useX = Math.hypot(ref.x, ref.z) > 1.0 ? ref.x : vx;
  const useZ = Math.hypot(ref.x, ref.z) > 1.0 ? ref.z : vz;
  const angleFromStraight = Math.atan2(useX, -useZ);
  if (Math.abs(angleFromStraight) <= 0.36) return 'Straight';
  return angleFromStraight > 0 ? 'Off Side' : 'Leg Side';
}

/**
 * Computes live, physics-derived broadcast trajectory telemetry & 5-state visualization phase
 * directly from the real ball simulation and active fielder AI.
 */
export function computeShotTelemetry(
  ball: BallSimulationState,
  fielders: FielderRuntimeState[],
  pitch: PitchProfile,
): ShotTelemetrySnapshot {
  if (!ball.wasHit || ball.phase === 'ready' || ball.phase === 'runup') {
    return {
      state: 'idle',
      shotType: 'balanced',
      directionLabel: 'Straight',
      ballSpeedKmh: 0,
      shotDistanceM: 0,
      maxHeightM: 0,
      landingDistanceM: 0,
      projectedResult: 'DEAD BALL',
      projectedLanding: null,
      interceptionPoint: null,
      nearestFielderName: null,
      nearestFielderDistM: 0,
      predictedPath: [],
    };
  }

  const timeSinceHit = Math.max(0, ball.elapsed - ball.hitTimeSec);
  const currentSpeedKmh = msToKmh(Math.hypot(ball.velocity.x, ball.velocity.y, ball.velocity.z));
  const shotDistanceM = ball.hitPoint
    ? Math.hypot(ball.position.x - ball.hitPoint.x, ball.position.z - ball.hitPoint.z)
    : horizontalDistance(ball.position.x, ball.position.z);

  const pred = predictPostHitTrajectory(ball, pitch);
  const projectedLanding =
    pred.firstLandingPoint ??
    (ball.bounceCount > 0 ? { x: ball.position.x, y: 0, z: ball.position.z } : pred.boundaryCrossPoint);

  const landingDistanceM = projectedLanding
    ? Math.hypot(projectedLanding.x, projectedLanding.z - (ball.hitPoint?.z ?? 8.8))
    : shotDistanceM;

  // Nearest fielder tracking interception
  let nearest: FielderRuntimeState | null = null;
  let nearestDist = Infinity;
  const checkPt = projectedLanding ?? ball.position;
  for (const f of fielders) {
    const d = Math.hypot(f.position.x - checkPt.x, f.position.z - checkPt.z);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = f;
    }
  }

  // Determine exact 5-state trajectory visualization phase
  let state: TrajectoryVisState = 'travelling';
  if (ball.phase === 'dead') {
    state = ball.deadTimer < 2.4 ? 'completed' : 'idle';
  } else if (timeSinceHit < 0.14) {
    state = 'contact';
  } else if (ball.bounceCount >= 1 && ball.position.y < 1.2) {
    state = 'landed';
  } else if (pred.firstLandingTimeSec !== null && pred.firstLandingTimeSec < 0.45) {
    state = 'approaching';
  }

  // Honest physics-based projected result
  let projectedResult: ShotTelemetrySnapshot['projectedResult'] = 'IN THE GAP';
  if (ball.outcome === 'caught') {
    projectedResult = 'CATCH CHANCE';
  } else if (ball.outcome === 'six') {
    projectedResult = 'POSSIBLE SIX';
  } else if (ball.outcome === 'four') {
    projectedResult = 'BOUNDARY LINE';
  } else if (ball.stoppedByFielderId) {
    projectedResult = 'FIELDED';
  } else if (
    pred.boundaryCrossPoint &&
    (ball.bounceCount === 0 &&
      isOutsideBoundary(
        pred.boundaryCrossPoint.x,
        pred.boundaryCrossPoint.z,
        FIELD.BOUNDARY_RADIUS_X,
        FIELD.BOUNDARY_RADIUS_Z,
      ) &&
      (!pred.firstLandingPoint ||
        isOutsideBoundary(
          pred.firstLandingPoint.x,
          pred.firstLandingPoint.z,
          FIELD.BOUNDARY_RADIUS_X,
          FIELD.BOUNDARY_RADIUS_Z,
        )))
  ) {
    projectedResult = 'POSSIBLE SIX';
  } else if (ball.bounceCount === 0 && nearest && nearestDist < 11.5 && ball.maxHeight > 2.2) {
    projectedResult = 'CATCH CHANCE';
  } else if (pred.boundaryCrossPoint) {
    projectedResult = 'BOUNDARY LINE';
  } else if (nearest && nearestDist < 8.5) {
    projectedResult = 'FIELDED';
  }

  const predictedPath: Vec3[] = [
    { ...ball.position },
    ...pred.points.filter((_, idx) => idx % 2 === 0).map((p) => ({ x: p.x, y: p.y, z: p.z })),
  ];

  return {
    state,
    shotType: ball.shotModifier,
    directionLabel: classifyDirectionFromVelocity(ball),
    ballSpeedKmh: Math.round((ball.exitSpeedKmh || currentSpeedKmh) * 10) / 10,
    shotDistanceM: Math.round(shotDistanceM * 10) / 10,
    maxHeightM: Math.round(ball.maxHeight * 10) / 10,
    landingDistanceM: Math.round(landingDistanceM * 10) / 10,
    projectedResult,
    projectedLanding,
    interceptionPoint: nearest?.isPrimary ? { ...nearest.targetPos } : null,
    nearestFielderName: nearest?.label ?? null,
    nearestFielderDistM: Math.round(nearestDist * 10) / 10,
    predictedPath,
  };
}
