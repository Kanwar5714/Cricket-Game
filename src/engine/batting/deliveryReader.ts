import type { DeliverySpec, ShotDirection, ShotModifier, ShotType, Vec3 } from '../../types/cricket';
import { clamp } from '../physics/vector';

export type DeliveryLengthClass = 'yorker' | 'full' | 'good' | 'short' | 'bouncer';
export type FootworkMode = 'front' | 'back' | 'balanced';

export interface FootworkPlan {
  lengthClass: DeliveryLengthClass;
  mode: FootworkMode;
  /** World-space Z stride offset (+ = deeper toward stumps/back-foot, - = forward toward bowler/front-foot) */
  strideZ: number;
  /** World-space X reach offset (+ = off-side, - = leg-side) */
  lateralX: number;
  /** Recommended automatic vertical crouch/rise */
  crouchY: number;
  /** Suggested shot biomechanics based on delivery + player direction + modifier */
  suggestedShot: ShotType;
  /** Reaction delay in seconds scaled by batter skill (lower = sharper reaction!) */
  reactionDelaySec: number;
  /** Footwork placement accuracy (0.65..1.0) scaled by batter skill */
  footworkPrecision: number;
  /** Target bat backlift height bias (0.85..1.25) */
  backliftHeight: number;
}

/**
 * Classifies bounce Z coordinate (striker stumps at +10.06, popping crease at +8.84)
 * into authentic cricket delivery length terminology.
 */
export function classifyLength(bounceZ: number): DeliveryLengthClass {
  if (bounceZ >= 7.0) return 'yorker';
  if (bounceZ >= 5.2) return 'full';
  if (bounceZ >= 2.2) return 'good';
  if (bounceZ >= -0.6) return 'short';
  return 'bouncer';
}

/**
 * Analyses the incoming delivery (speed, line, length, bounce, swing, seam, spin, predicted arrival)
 * plus the striker's batting skill rating to produce a realistic, ball-aware footwork plan BEFORE
 * the ball even reaches the crease.
 */
export function planBallAwareFootwork(params: {
  delivery: DeliverySpec;
  bouncePoint: Vec3 | null;
  arrivalPoint: Vec3 | null;
  direction: ShotDirection;
  modifier: ShotModifier;
  batterBattingRating: number;
  batterTimingRating: number;
  isLeftOffSide: boolean; // true on Broadcast camera, false on Batsman camera
}): FootworkPlan {
  const {
    delivery,
    bouncePoint,
    arrivalPoint,
    direction,
    modifier,
    batterBattingRating,
    batterTimingRating,
    isLeftOffSide,
  } = params;

  const bz = bouncePoint ? bouncePoint.z : delivery.targetPos.z;
  const bx = arrivalPoint ? arrivalPoint.x : (bouncePoint ? bouncePoint.x : delivery.targetPos.x);
  const lengthClass = classifyLength(bz);

  // Skill determines how fast, crisp, and balanced the batsman reacts
  const avgSkill = clamp((batterBattingRating * 0.55 + batterTimingRating * 0.45) / 100, 0.35, 1.0);
  const reactionDelaySec = clamp(0.18 - avgSkill * 0.11, 0.05, 0.15);
  const footworkPrecision = clamp(0.68 + avgSkill * 0.32, 0.68, 1.0);

  // Account for late swing/seam/spin movement when reading lateral reach
  const lateMove =
    delivery.swingAccel * 0.04 + delivery.seamKick * 0.08 - (delivery.spinRpm / 2200) * 0.14;
  const readLineX = bx + lateMove * footworkPrecision;
  const lateralX = clamp(readLineX * 0.42 * footworkPrecision, -0.34, 0.42);

  // Decide Footwork Mode (front vs back) naturally from ball length & player intent
  let mode: FootworkMode = 'balanced';
  let strideZ = 0;
  let crouchY = 0;
  let backliftHeight = 1.0;

  if (direction === 'down') {
    mode = lengthClass === 'full' || lengthClass === 'yorker' ? 'front' : 'back';
  } else if (lengthClass === 'yorker' || lengthClass === 'full') {
    mode = 'front';
  } else if (lengthClass === 'short' || lengthClass === 'bouncer') {
    mode = 'back';
  } else {
    // Good length: front-foot attack for drives/lofts, balanced back for spin/defense
    mode = delivery.archetype === 'spin' && modifier === 'grounded' ? 'front' : 'front';
  }

  if (lengthClass === 'yorker') {
    strideZ = -0.36 * footworkPrecision;
    crouchY = -0.14; // drop low rapidly to jam down the toe-crusher!
    backliftHeight = 0.88;
  } else if (lengthClass === 'full') {
    strideZ = -0.56 * footworkPrecision;
    crouchY = -0.09;
    backliftHeight = 1.05;
  } else if (lengthClass === 'good') {
    strideZ = mode === 'front' ? -0.38 * footworkPrecision : 0.24 * footworkPrecision;
    crouchY = -0.06;
    backliftHeight = 1.02;
  } else if (lengthClass === 'short') {
    strideZ = 0.34 * footworkPrecision;
    crouchY = -0.02;
    backliftHeight = 1.18;
  } else {
    // bouncer
    strideZ = 0.44 * footworkPrecision;
    crouchY = 0.03; // tall balanced back-foot posture
    backliftHeight = 1.26;
  }

  // Context-aware shot choreography matching BOTH delivery length AND Arrow + Z/X input!
  const hittingOff = direction === 'left' ? isLeftOffSide : direction === 'right' ? !isLeftOffSide : false;
  let suggestedShot: ShotType = 'straight_drive';

  if (direction === 'up') {
    suggestedShot =
      modifier === 'lofted'
        ? 'lofted_straight_drive'
        : lengthClass === 'short' || lengthClass === 'bouncer'
          ? 'back_foot_punch'
          : 'straight_drive';
  } else if (direction === 'down') {
    if (modifier === 'grounded') {
      suggestedShot =
        lengthClass === 'short' || lengthClass === 'bouncer' ? 'back_foot_defensive' : 'defensive';
    } else if (modifier === 'lofted') {
      suggestedShot = lengthClass === 'bouncer' ? 'hook' : 'pull';
    } else {
      suggestedShot =
        lengthClass === 'short' || lengthClass === 'bouncer' ? 'back_foot_defensive' : 'back_foot_punch';
    }
  } else if (hittingOff) {
    if (modifier === 'lofted') {
      suggestedShot = lengthClass === 'short' || lengthClass === 'bouncer' ? 'cut' : 'lofted_cover_drive';
    } else if (lengthClass === 'bouncer') {
      suggestedShot = 'cut';
    } else if (lengthClass === 'short') {
      suggestedShot = readLineX > 0.32 ? 'late_cut' : 'cut';
    } else if (delivery.archetype === 'spin' && readLineX > 0.4 && modifier === 'balanced') {
      suggestedShot = 'reverse_sweep';
    } else {
      suggestedShot = 'cover_drive';
    }
  } else {
    // Leg side
    if (lengthClass === 'bouncer') {
      suggestedShot = 'hook';
    } else if (lengthClass === 'short') {
      suggestedShot = 'pull';
    } else if (delivery.archetype === 'spin' && modifier === 'grounded') {
      suggestedShot = readLineX < -0.1 ? 'paddle_sweep' : 'sweep';
    } else if (delivery.archetype === 'spin' && modifier === 'balanced') {
      suggestedShot = 'sweep';
    } else if (lengthClass === 'full' && modifier === 'grounded') {
      suggestedShot = readLineX < -0.05 ? 'leg_glance' : 'flick';
    } else {
      suggestedShot = 'on_drive';
    }
  }

  return {
    lengthClass,
    mode,
    strideZ,
    lateralX,
    crouchY,
    suggestedShot,
    reactionDelaySec,
    footworkPrecision,
    backliftHeight,
  };
}
