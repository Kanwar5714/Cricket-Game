import { BALL_SPEC, FIELD, PHYSICS } from '../../data/constants';
import type {
  BallSimulationState,
  DeliveryOutcome,
  FielderPlacement,
  FielderRuntimeState,
  PitchProfile,
  Vec3,
} from '../../types/cricket';
import { computeAeroAcceleration } from '../physics/ballPhysics';
import { clamp, horizontalDistance, isOutsideBoundary } from '../physics/vector';

/**
 * Instantiates mutable runtime states for all 9 outfielders from placement config.
 */
export function createFielderRuntimeStates(placements: FielderPlacement[]): FielderRuntimeState[] {
  return placements.map((p) => ({
    id: p.id,
    positionId: p.positionId,
    label: p.label,
    role: p.role,
    homePos: { x: p.x, y: 0, z: p.z },
    position: { x: p.x, y: 0, z: p.z },
    velocity: { x: 0, y: 0, z: 0 },
    targetPos: { x: p.x, y: 0, z: p.z },
    yaw: Math.atan2(-p.x, FIELD.STRIKER_STUMPS_Z - p.z),
    action: 'ready',
    actionTimer: 0,
    reactionTimer: 0,
    isPrimary: false,
    isBackup: false,
    hasBall: false,
    attributes: { ...p.attributes },
    skinTone: p.skinTone,
    hairColor: p.hairColor,
  }));
}

/**
 * Resets fielders smoothly back toward their tactical formation positions between balls.
 */
export function resetFieldersToFormation(
  fielders: FielderRuntimeState[],
  placements: FielderPlacement[],
): void {
  placements.forEach((p, idx) => {
    const f = fielders[idx];
    if (!f) return;
    f.positionId = p.positionId;
    f.label = p.label;
    f.role = p.role;
    f.homePos = { x: p.x, y: 0, z: p.z };
    f.targetPos = { x: p.x, y: 0, z: p.z };
    f.position = { x: p.x, y: 0, z: p.z };
    f.velocity = { x: 0, y: 0, z: 0 };
    f.yaw = Math.atan2(-p.x, FIELD.STRIKER_STUMPS_Z - p.z);
    f.action = 'ready';
    f.actionTimer = 0;
    f.reactionTimer = 0;
    f.isPrimary = false;
    f.isBackup = false;
    f.hasBall = false;
    f.attributes = { ...p.attributes };
  });
}

export interface PredictedBallPoint {
  t: number;
  x: number;
  y: number;
  z: number;
  bounced: boolean;
}

export interface PostHitPrediction {
  points: PredictedBallPoint[];
  firstLandingPoint: Vec3 | null;
  firstLandingTimeSec: number | null;
  boundaryCrossPoint: Vec3 | null;
}

/**
 * Predicts the true aerodynamic future path of the struck ball (drag, gravity, Magnus, bounce)
 * so fielders sprint to the INTERCEPTION / LANDING point instead of naively chasing behind it!
 */
export function predictPostHitTrajectory(
  ball: BallSimulationState,
  pitch: PitchProfile,
): PostHitPrediction {
  const pos: Vec3 = { ...ball.position };
  const vel: Vec3 = { ...ball.velocity };
  const spin: Vec3 = { ...ball.spin };
  const dt = 1 / 60;
  let bounced = ball.bounceCount > 0;
  let firstLandingPoint: Vec3 | null = null;
  let firstLandingTimeSec: number | null = null;
  let boundaryCrossPoint: Vec3 | null = null;
  const points: PredictedBallPoint[] = [];

  for (let i = 1; i <= 300; i++) {
    const t = i * dt;
    const a = computeAeroAcceleration(pos, vel, spin, null, true, bounced);
    vel.x += a.x * dt;
    vel.y += a.y * dt;
    vel.z += a.z * dt;
    pos.x += vel.x * dt;
    pos.y += vel.y * dt;
    pos.z += vel.z * dt;

    if (pos.y <= BALL_SPEC.RADIUS) {
      pos.y = BALL_SPEC.RADIUS;
      if (!bounced) {
        bounced = true;
        firstLandingPoint = { x: pos.x, y: 0, z: pos.z };
        firstLandingTimeSec = t;
      }
      if (Math.abs(vel.y) > 0.75) {
        const onPitch =
          Math.abs(pos.x) <= FIELD.PITCH_WIDTH * 0.5 &&
          Math.abs(pos.z) <= FIELD.PITCH_LENGTH * 0.5;
        vel.y = Math.abs(vel.y) * (onPitch ? pitch.restitution : PHYSICS.OUTFIELD_RESTITUTION);
        vel.x *= onPitch ? 1 - pitch.friction : 0.76;
        vel.z *= onPitch ? 1 - pitch.friction : 0.76;
      } else {
        vel.y = 0;
        const hs = Math.hypot(vel.x, vel.z);
        if (hs > 0.1) {
          const drop = PHYSICS.OUTFIELD_ROLLING_FRICTION * 2.4 * dt * Math.max(2, hs * 0.38);
          const next = Math.max(0, hs - drop);
          vel.x *= next / hs;
          vel.z *= next / hs;
        }
      }
    }

    if (i % 3 === 0) {
      points.push({ t, x: pos.x, y: pos.y, z: pos.z, bounced });
    }

    if (
      !boundaryCrossPoint &&
      isOutsideBoundary(pos.x, pos.z, FIELD.BOUNDARY_RADIUS_X, FIELD.BOUNDARY_RADIUS_Z)
    ) {
      boundaryCrossPoint = { x: pos.x, y: pos.y, z: pos.z };
      break;
    }

    if (bounced && Math.hypot(vel.x, vel.z) < 0.8 && pos.y <= BALL_SPEC.RADIUS + 0.05) {
      break;
    }
  }

  return {
    points,
    firstLandingPoint,
    firstLandingTimeSec,
    boundaryCrossPoint,
  };
}

/**
 * Evaluates closest-player assignment + secondary backup using real ETA,
 * reaction delay, and role awareness (slips prioritize edges; boundary riders track aerials!).
 */
export function assignFieldingRoles(
  fielders: FielderRuntimeState[],
  ball: BallSimulationState,
  prediction: PostHitPrediction,
): void {
  let bestIdx = 0;
  let bestScore = Infinity;
  const etas: number[] = [];

  for (let i = 0; i < fielders.length; i++) {
    const f = fielders[i];
    f.isPrimary = false;
    f.isBackup = false;

    // Evaluate best reachable intercept point along predicted trajectory
    let bestIntercept: Vec3 = prediction.firstLandingPoint ?? { x: ball.position.x, y: 0, z: ball.position.z };
    let minEta = Infinity;

    if (prediction.points.length > 0) {
      for (const pt of prediction.points) {
        if (isOutsideBoundary(pt.x, pt.z, FIELD.BOUNDARY_RADIUS_X + 1.2, FIELD.BOUNDARY_RADIUS_Z + 1.2)) {
          continue;
        }
        const d = Math.hypot(pt.x - f.position.x, pt.z - f.position.z);
        const reachTime = f.attributes.reactionDelaySec + d / f.attributes.sprintSpeed;
        // Prefer intercept points reachable before ball leaves, slightly preferring aerial landing!
        const aerialBonus = !pt.bounced && pt.y <= 2.4 && ball.bounceCount === 0 ? -0.22 : 0;
        const slack = reachTime - pt.t;
        const score = slack <= 0.25 ? pt.t + Math.max(0, slack) * 1.4 + aerialBonus : reachTime + 1.8;
        if (score < minEta) {
          minEta = score;
          bestIntercept = { x: pt.x, y: 0, z: pt.z };
        }
      }
    } else {
      const d = Math.hypot(ball.position.x - f.position.x, ball.position.z - f.position.z);
      minEta = f.attributes.reactionDelaySec + d / f.attributes.sprintSpeed;
    }

    // Slip & Gully react with sharp priority to edges behind square
    let roleBias = 0;
    if (ball.edgeType !== 'none' && (f.role === 'slip' || f.role === 'close')) {
      roleBias = -0.35;
    } else if (ball.bounceCount === 0 && ball.position.y > 4 && f.role === 'boundary') {
      roleBias = -0.18;
    }

    const totalScore = minEta + roleBias;
    etas.push(totalScore);
    f.targetPos = bestIntercept;
    f.reactionTimer = Math.max(0.05, f.attributes.reactionDelaySec * (ball.edgeType !== 'none' && f.role === 'slip' ? 0.65 : 1.0));

    if (totalScore < bestScore) {
      bestScore = totalScore;
      bestIdx = i;
    }
  }

  // Assign primary chaser
  if (fielders[bestIdx]) {
    fielders[bestIdx].isPrimary = true;
    fielders[bestIdx].action = 'react';
  }

  // Assign exactly ONE secondary backup fielder (second closest, positioned 5.5m behind primary)
  let backupIdx = -1;
  let backupScore = Infinity;
  for (let i = 0; i < fielders.length; i++) {
    if (i === bestIdx) continue;
    if (etas[i] < backupScore) {
      backupScore = etas[i];
      backupIdx = i;
    }
  }
  if (backupIdx >= 0) {
    const primary = fielders[bestIdx];
    const backup = fielders[backupIdx];
    backup.isBackup = true;
    backup.action = 'backup';
    const dirX = primary.targetPos.x;
    const dirZ = primary.targetPos.z;
    const mag = Math.max(1, Math.hypot(dirX, dirZ));
    backup.targetPos = {
      x: clamp(primary.targetPos.x + (dirX / mag) * 6.5, -FIELD.BOUNDARY_RADIUS_X + 3, FIELD.BOUNDARY_RADIUS_X - 3),
      y: 0,
      z: clamp(primary.targetPos.z + (dirZ / mag) * 6.5, -FIELD.BOUNDARY_RADIUS_Z + 3, FIELD.BOUNDARY_RADIUS_Z - 3),
    };
  }
}

export interface FieldingEvent {
  type: 'caught' | 'stop' | 'misfield';
  fielder: FielderRuntimeState;
  runs: number;
  outcome: DeliveryOutcome;
  commentary: string;
}

/**
 * Steps smooth realistic momentum, diving/sliding animations, aerial catches,
 * ground stops, and relay throws for all 9 outfielders every physics step.
 */
export function stepFieldingAI(
  fielders: FielderRuntimeState[],
  ball: BallSimulationState,
  dt: number,
): FieldingEvent | null {
  if (!ball.wasHit && ball.phase !== 'dead') {
    // Calm anticipation bounce / ready facing striker
    for (const f of fielders) {
      f.yaw = Math.atan2(ball.position.x - f.position.x, ball.position.z - f.position.z);
    }
    return null;
  }

  for (const f of fielders) {
    if (f.actionTimer > 0) {
      f.actionTimer = Math.max(0, f.actionTimer - dt);
    }

    // Handle reaction delay cleanly before accelerating
    if (f.reactionTimer > 0 && (f.isPrimary || f.isBackup)) {
      f.reactionTimer = Math.max(0, f.reactionTimer - dt);
      f.yaw = Math.atan2(ball.position.x - f.position.x, ball.position.z - f.position.z);
      continue;
    }

    // Recover smoothly back to active chase after a completed dive/slide miss!
    if (
      f.actionTimer === 0 &&
      !f.hasBall &&
      (f.action === 'dive' || f.action === 'slide' || f.action === 'gather')
    ) {
      f.action = 'ready';
    }

    // If holding ball during throw follow-through or mid-dive/slide
    if (f.action === 'throw' || f.action === 'catch' || f.action === 'dive' || f.action === 'slide') {
      // Decelerate smoothly during dive/slide
      f.velocity.x *= Math.exp(-3.6 * dt);
      f.velocity.z *= Math.exp(-3.6 * dt);
      f.position.x += f.velocity.x * dt;
      f.position.z += f.velocity.z * dt;
      continue;
    }

    // Non-assigned fielders gently drift to cover inner ring or home position
    if (!f.isPrimary && !f.isBackup) {
      f.targetPos = f.homePos;
    }

    const dx = f.targetPos.x - f.position.x;
    const dz = f.targetPos.z - f.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.35 && (f.isPrimary || f.isBackup)) {
      const desiredSpeed = f.isPrimary
        ? f.attributes.sprintSpeed
        : Math.min(f.attributes.sprintSpeed * 0.78, dist * 2.2);
      const desiredVx = (dx / dist) * desiredSpeed;
      const desiredVz = (dz / dist) * desiredSpeed;
      const accelBlend = Math.min(1, f.attributes.acceleration * dt * 0.45);
      f.velocity.x += (desiredVx - f.velocity.x) * accelBlend;
      f.velocity.z += (desiredVz - f.velocity.z) * accelBlend;
      f.position.x += f.velocity.x * dt;
      f.position.z += f.velocity.z * dt;
      f.yaw = Math.atan2(f.velocity.x, f.velocity.z);
      f.action = f.isPrimary ? 'sprint' : 'backup';
    } else {
      f.velocity.x *= Math.exp(-8 * dt);
      f.velocity.z *= Math.exp(-8 * dt);
      f.position.x += f.velocity.x * dt;
      f.position.z += f.velocity.z * dt;
      f.yaw = Math.atan2(ball.position.x - f.position.x, ball.position.z - f.position.z);
      if (f.isPrimary && !ball.stoppedByFielderId && !ball.caughtByFielderId) {
        f.action = 'ready';
      }
    }

    // Only check interception for primary & backup while ball is live and not yet stopped
    if (
      ball.phase === 'hit' &&
      !ball.caughtByFielderId &&
      !ball.stoppedByFielderId &&
      (f.isPrimary || f.isBackup) &&
      ball.elapsed - ball.hitTimeSec > 0.14
    ) {
      const ballDist = Math.hypot(ball.position.x - f.position.x, ball.position.z - f.position.z);
      const ballSpeed = Math.hypot(ball.velocity.x, ball.velocity.y, ball.velocity.z);
      const isAerial = ball.bounceCount === 0 && ball.position.y > 0.25 && ball.position.y <= 2.35;
      const isGrounded = ball.position.y <= 1.25;

      // 1. Aerial CATCH check! (clean hands or dramatic dive!)
      if (isAerial && ballDist <= 2.05) {
        const isDive = ballDist > 1.05;
        const speedPenalty = clamp((ballSpeed - 18) / 48, 0, 0.36);
        const catchChance = clamp(
          (f.attributes.catchingAbility / 100) * (isDive ? 0.68 : 0.92) - speedPenalty,
          0.18,
          0.95,
        );
        if (Math.random() <= catchChance) {
          f.action = isDive ? 'dive' : 'catch';
          f.actionTimer = 1.2;
          f.hasBall = true;
          ball.caughtByFielderId = f.id;
          ball.velocity = { x: 0, y: 0, z: 0 };
          ball.position = { x: f.position.x, y: isDive ? 0.85 : 1.55, z: f.position.z };
          return {
            type: 'caught',
            fielder: f,
            runs: 0,
            outcome: 'caught',
            commentary: isDive
              ? `STUNNING DIVING CATCH! ${f.label} flies through the air and plucks it out of nowhere — OUT!`
              : `CAUGHT! Safe hands by ${f.label} — batsman has to walk!`,
          };
        } else {
          // Dropped / parried! Ball bounces down and rolls out
          f.action = isDive ? 'dive' : 'gather';
          f.actionTimer = 0.7;
          ball.velocity.x *= 0.42;
          ball.velocity.y = 1.8;
          ball.velocity.z *= 0.42;
          ball.bounceCount += 1;
          return {
            type: 'misfield',
            fielder: f,
            runs: 0,
            outcome: 'none',
            commentary: `Dropped! ${f.label} gets fingertips to it at ${f.label} — tough chance goes down!`,
          };
        }
      }

      // 2. Ground STOP / Sliding Boundary Save!
      if (isGrounded && ballDist <= 1.75) {
        const isBoundarySlide = horizontalDistance(f.position.x, f.position.z) > 42 && ballSpeed > 11;
        const isDiveStop = ballDist > 0.95 && ballSpeed > 9;
        const stopChance = clamp(
          (f.attributes.fieldingSkill / 100) * (isDiveStop ? 0.8 : 0.96) - clamp((ballSpeed - 24) / 70, 0, 0.25),
          0.45,
          0.97,
        );

        if (Math.random() <= stopChance) {
          f.action = isBoundarySlide ? 'slide' : isDiveStop ? 'dive' : 'throw';
          f.actionTimer = 1.0;
          f.hasBall = true;
          ball.stoppedByFielderId = f.id;

          // Authentic runs calculation from ball travel distance & time before interception
          const chaseDist = horizontalDistance(ball.position.x, ball.position.z);
          const chaseTime = ball.elapsed - ball.hitTimeSec;
          const runs =
            chaseDist >= 46 && chaseTime >= 2.2
              ? 3
              : chaseDist >= 30 && chaseTime >= 1.35
                ? 2
                : chaseDist >= 15 || chaseTime >= 0.78
                  ? 1
                  : 0;
          const outcome: DeliveryOutcome =
            runs === 3 ? 'runs_3' : runs === 2 ? 'runs_2' : runs === 1 ? 'runs_1' : 'dot';

          // Launch physical throw back toward striker/bowler wickets!
          const targetWicketZ = Math.abs(f.position.z - FIELD.STRIKER_STUMPS_Z) < Math.abs(f.position.z - FIELD.BOWLER_STUMPS_Z)
            ? FIELD.STRIKER_STUMPS_Z
            : FIELD.BOWLER_STUMPS_Z;
          const tx = -f.position.x;
          const tz = targetWicketZ - f.position.z;
          const td = Math.max(1, Math.hypot(tx, tz));
          const throwSpeed = Math.min(f.attributes.throwingSpeed, 14 + td * 0.45);
          ball.velocity = {
            x: (tx / td) * throwSpeed,
            y: clamp(td * 0.085 + 2.2, 2.2, 8.2),
            z: (tz / td) * throwSpeed,
          };
          ball.throwActive = true;
          f.yaw = Math.atan2(tx, tz);

          const verb = isBoundarySlide
            ? `Brilliant sliding stop on the rope by ${f.label}`
            : isDiveStop
              ? `Terrific diving stop by ${f.label}`
              : `Clean pickup & sharp throw by ${f.label}`;
          return {
            type: 'stop',
            fielder: f,
            runs,
            outcome,
            commentary:
              runs === 0
                ? `${verb} — straight to the fielder, dot ball.`
                : `${verb} — batsmen pick up ${runs} ${runs === 1 ? 'run' : 'runs'}.`,
          };
        } else {
          // Slight misfield deflects ball slower toward boundary
          f.action = 'dive';
          f.actionTimer = 0.65;
          ball.velocity.x *= 0.68;
          ball.velocity.z *= 0.68;
          return null;
        }
      }
    }
  }

  return null;
}
