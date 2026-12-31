import type { BallSimulationState, ShotModifier, ShotSpec, TimingQuality, Vec3 } from '../../types/cricket';
import { clamp, lerp, msToKmh } from '../physics/vector';

export interface BatContactEvaluation {
  contacted: boolean;
  timingQuality: TimingQuality;
  timingErrorMs: number;
  sweetSpotFactor: number; // 0 (edge) -> 1 (middle of the bat)
  exitVelocity: Vec3;
  exitSpin: Vec3;
  exitSpeedKmh: number;
  edgeType: 'none' | 'thick_edge' | 'inside_edge' | 'top_edge' | 'toe';
}

/**
 * Evaluates realistic bat-ball contact physics from:
 *   - timing offset relative to optimal impact zone (in ms)
 *   - chosen shot mechanics (direction, elevation, swing speed, power)
 *   - ball pitch line/length compatibility with the shot
 *   - striker skill ratings (timing & power)
 *
 * Output is an authentic initial velocity + spin vector that the 240 Hz
 * physics engine then carries through air drag, Magnus, bounce, and outfield roll.
 */
export function resolveBatBallImpact(
  ball: BallSimulationState,
  shot: ShotSpec,
  timingErrorMs: number, // negative = early, positive = late
  batterPowerRating: number,
  batterTimingRating: number,
  aimOffsetRad = 0, // player manual aim adjustment (-0.45..+0.45 rad)
  batterOffsetX = 0, // batsman lateral crease shift in meters (+ = off-side, - = leg-side)
  modifier: ShotModifier = 'balanced', // Z = lofted, X = grounded, none = balanced
  directionOverrideRad?: number, // exact directional angle from UP/DOWN/LEFT/RIGHT arrows
): BatContactEvaluation {
  if (shot.type === 'leave') {
    return {
      contacted: false,
      timingQuality: 'missed',
      timingErrorMs,
      sweetSpotFactor: 0,
      exitVelocity: { ...ball.velocity },
      exitSpin: { ...ball.spin },
      exitSpeedKmh: msToKmh(Math.hypot(ball.velocity.x, ball.velocity.y, ball.velocity.z)),
      edgeType: 'none',
    };
  }

  // Skill widens the crisp timing window realistically
  const skillScale = 0.8 + (batterTimingRating / 100) * 0.42; // 0.8..1.22
  const perfectWindow = 32 * skillScale; // ±38ms at 90 rating
  const goodWindow = 78 * skillScale; // ±95ms
  const edgeWindow = 138 * skillScale; // ±165ms

  const absErr = Math.abs(timingErrorMs);

  // Check shot-vs-line/length suitability (e.g., pulling a yorker or driving a bouncer loses sweet spot)
  const bz = ball.bouncePoint ? ball.bouncePoint.z : ball.position.z - 2.0;
  const bx = ball.bouncePoint ? ball.bouncePoint.x : ball.position.x;

  let lengthPenalty = 0;
  if (bz < shot.idealLengthMinZ) {
    lengthPenalty = clamp((shot.idealLengthMinZ - bz) / 5.5, 0, 0.55);
  } else if (bz > shot.idealLengthMaxZ) {
    lengthPenalty = clamp((bz - shot.idealLengthMaxZ) / 4.2, 0, 0.55);
  }

  // Shift reachable batting line window by the batsman's actual crease position!
  const effectiveLineMinX = shot.idealLineMinX + batterOffsetX * 0.85;
  const effectiveLineMaxX = shot.idealLineMaxX + batterOffsetX * 0.85;

  let linePenalty = 0;
  if (bx < effectiveLineMinX) {
    linePenalty = clamp((effectiveLineMinX - bx) / 0.75, 0, 0.45);
  } else if (bx > effectiveLineMaxX) {
    linePenalty = clamp((bx - effectiveLineMaxX) / 0.75, 0, 0.45);
  }

  const suitabilityPenalty = clamp(lengthPenalty + linePenalty, 0, 0.72);

  // Complete swing-and-miss
  if (absErr > edgeWindow * 1.18 || (absErr > edgeWindow * 0.85 && suitabilityPenalty > 0.5)) {
    return {
      contacted: false,
      timingQuality: 'missed',
      timingErrorMs,
      sweetSpotFactor: 0,
      exitVelocity: { ...ball.velocity },
      exitSpin: { ...ball.spin },
      exitSpeedKmh: msToKmh(Math.hypot(ball.velocity.x, ball.velocity.y, ball.velocity.z)),
      edgeType: 'none',
    };
  }

  // Classify timing & sweet-spot quality
  let timingQuality: TimingQuality;
  let sweetSpotFactor: number;
  let edgeType: BatContactEvaluation['edgeType'] = 'none';

  if (absErr <= perfectWindow && suitabilityPenalty < 0.28) {
    timingQuality = 'perfect';
    sweetSpotFactor = clamp(1.0 - (absErr / perfectWindow) * 0.12 - suitabilityPenalty * 0.35, 0.78, 1);
  } else if (absErr <= goodWindow) {
    timingQuality = timingErrorMs < -perfectWindow * 1.4 ? 'early' : timingErrorMs > perfectWindow * 1.4 ? 'late' : 'good';
    sweetSpotFactor = clamp(0.86 - (absErr / goodWindow) * 0.28 - suitabilityPenalty * 0.45, 0.38, 0.88);
  } else {
    timingQuality = 'edge';
    sweetSpotFactor = clamp(0.32 - (absErr - goodWindow) / (edgeWindow * 2.2), 0.1, 0.32);
    edgeType = timingErrorMs > 0 ? 'thick_edge' : timingErrorMs < -edgeWindow * 0.6 ? 'top_edge' : 'inside_edge';
  }

  // Direction angle: 0 rad = straight back past bowler (-Z), +rad = off-side (+X), -rad = leg-side (-X)
  let dirRad = (directionOverrideRad !== undefined ? directionOverrideRad : shot.baseDirectionRad) + aimOffsetRad;

  // Early contact drags slightly toward leg-side (-X); late contact pushes toward off-side (+X)
  // Keep directional shift tight so Arrow Keys ALWAYS drive ball toward the chosen sector!
  const timingDirShift = clamp(timingErrorMs / 180, -1, 1) * (directionOverrideRad !== undefined ? 0.16 : 0.34);
  dirRad += timingDirShift;

  // Edge deflections shoot behind square or pop straight up
  if (edgeType === 'thick_edge') {
    dirRad = 1.68 + (Math.random() - 0.5) * 0.65; // slip / gully / third-man corridor
  } else if (edgeType === 'inside_edge') {
    dirRad = -1.78 + (Math.random() - 0.5) * 0.65; // fine leg / backward square leg
  } else if (edgeType === 'top_edge') {
    dirRad += (Math.random() - 0.5) * 0.45;
  }

  // Horizontal exit unit vector
  const dirX = Math.sin(dirRad);
  const dirZ = -Math.cos(dirRad);

  // Incoming pace contributes elastic rebound energy (classic cricket pace-on-bat effect)
  const incomingSpeed = Math.hypot(ball.velocity.x, ball.velocity.y, ball.velocity.z);
  const powerSkill = 0.82 + (batterPowerRating / 100) * 0.32;

  let exitSpeedMs: number;
  let elevDeg: number;

  if (shot.type === 'defensive' && modifier !== 'lofted') {
    // Soft hands dead-bat: absorb pace and drop ball gently near the pitch
    exitSpeedMs = lerp(2.6, 6.8, sweetSpotFactor) * (0.85 + 0.15 * (incomingSpeed / 36));
    elevDeg = edgeType === 'top_edge' ? 38 : modifier === 'grounded' ? -1.5 : lerp(-4, 4, Math.random());
  } else if (edgeType !== 'none') {
    if (edgeType === 'top_edge') {
      exitSpeedMs = lerp(14, 21, sweetSpotFactor) + incomingSpeed * 0.12;
      elevDeg = modifier === 'grounded' ? 24 + Math.random() * 8 : 50 + Math.random() * 14;
    } else {
      exitSpeedMs = incomingSpeed * lerp(0.45, 0.72, sweetSpotFactor) + 5;
      elevDeg = modifier === 'grounded' ? 3 + Math.random() * 6 : 10 + Math.random() * 16;
    }
  } else {
    // Full cricket stroke: momentum transfer from swing speed + incoming ball restitution
    const modPowerBoost = modifier === 'lofted' ? 1.18 : modifier === 'grounded' ? 0.96 : 1.0;
    const baseSwingEnergy = shot.swingSpeed * shot.powerMultiplier * powerSkill * modPowerBoost;
    const timingPowerBoost =
      timingQuality === 'perfect' ? 1.18 : timingQuality === 'good' ? 0.97 : 0.74;
    const restitutionTerm = incomingSpeed * 0.36;

    // Slight variance so identical inputs never feel robotic
    const microVar = 0.96 + Math.random() * 0.08;
    exitSpeedMs =
      (baseSwingEnergy * 0.82 + restitutionTerm) *
      timingPowerBoost *
      clamp(0.62 + 0.45 * sweetSpotFactor, 0.42, 1.08) *
      microVar;
    exitSpeedMs = clamp(exitSpeedMs, 9.0, modifier === 'lofted' ? 44.0 : 39.5);

    // Explicit Z (Lofted) / X (Grounded) / Balanced launch-angle physics
    if (modifier === 'lofted') {
      // Attacking aerial shot with crisp hang time: clear inner ring, contestable by deep riders, SIX capable!
      elevDeg =
        timingQuality === 'perfect'
          ? lerp(26, 33, Math.random())
          : timingQuality === 'good'
            ? lerp(30, 39, Math.random())
            : lerp(38, 49, clamp(absErr / edgeWindow, 0, 1));
    } else if (modifier === 'grounded') {
      // Strictly grounded carpet drive hugging the turf to pierce gaps between inner-circle fielders
      elevDeg =
        timingQuality === 'perfect'
          ? lerp(0.4, 2.6, Math.random())
          : lerp(1.2, 4.8, clamp(absErr / goodWindow, 0, 1));
    } else {
      elevDeg = shot.baseElevationDeg;
      if (shot.category === 'loft') {
        elevDeg =
          timingQuality === 'perfect'
            ? lerp(25, 32, Math.random())
            : lerp(34, 48, clamp(absErr / edgeWindow, 0, 1));
      } else if (timingQuality === 'early') {
        elevDeg += 8 + Math.random() * 6;
      } else if (timingQuality === 'perfect') {
        elevDeg = clamp(elevDeg - 1.2, 0.5, 22);
      }
      elevDeg += lengthPenalty * 8;
    }
  }

  const elevRad = (elevDeg * Math.PI) / 180;
  const horizSpeed = exitSpeedMs * Math.cos(elevRad);
  const vertSpeed = exitSpeedMs * Math.sin(elevRad);

  const exitVelocity: Vec3 = {
    x: dirX * horizSpeed,
    y: vertSpeed,
    z: dirZ * horizSpeed,
  };

  // Realistic spin off the bat (backspin gives lofted shots authentic hang time & carry!)
  const exitSpin: Vec3 =
    modifier === 'lofted' || shot.category === 'loft'
      ? { x: -dirZ * -30, y: timingErrorMs * -0.05, z: dirX * -30 }
      : { x: 0, y: timingErrorMs * -0.08, z: 0 };

  return {
    contacted: true,
    timingQuality,
    timingErrorMs,
    sweetSpotFactor,
    exitVelocity,
    exitSpin,
    exitSpeedKmh: msToKmh(exitSpeedMs),
    edgeType,
  };
}
