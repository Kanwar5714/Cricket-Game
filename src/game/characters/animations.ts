import type { BattingFSMRuntime } from '../../engine/batting/battingFSM';
import type { FielderActionState, ShotModifier, ShotType, Vec3 } from '../../types/cricket';

export interface JointEuler {
  x: number;
  y: number;
  z: number;
}

export interface CricketerPose {
  rootOffset: Vec3;
  rootYaw: number;
  pelvisTilt: JointEuler;
  spine: JointEuler;
  head: JointEuler;
  leftShoulder: JointEuler;
  leftElbow: number;
  rightShoulder: JointEuler;
  rightElbow: number;
  leftHip: JointEuler;
  leftKnee: number;
  rightHip: JointEuler;
  rightKnee: number;
  batPitch: number;
  batRoll: number;
  batYaw: number;
  /** Optional bat handle midpoint & euler in character-local space (used by TWO-HAND IK & swept OBB!) */
  batGripLocal?: Vec3;
  batEulerLocal?: Vec3;
  /** Subtle high-frequency impact recoil vibration after bat-ball contact */
  impactVibration?: number;
}

export function createNeutralPose(): CricketerPose {
  return {
    rootOffset: { x: 0, y: 0, z: 0 },
    rootYaw: 0,
    pelvisTilt: { x: 0, y: 0, z: 0 },
    spine: { x: 0, y: 0, z: 0 },
    head: { x: 0, y: 0, z: 0 },
    leftShoulder: { x: 0, y: 0, z: 0.12 },
    leftElbow: -0.25,
    rightShoulder: { x: 0, y: 0, z: -0.12 },
    rightElbow: -0.25,
    leftHip: { x: 0, y: 0, z: 0 },
    leftKnee: 0.08,
    rightHip: { x: 0, y: 0, z: 0 },
    rightKnee: 0.08,
    batPitch: 0,
    batRoll: 0,
    batYaw: 0,
  };
}

function lerpVal(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpEuler(a: JointEuler, b: JointEuler, t: number): JointEuler {
  return { x: lerpVal(a.x, b.x, t), y: lerpVal(a.y, b.y, t), z: lerpVal(a.z, b.z, t) };
}

function lerpVec(a: Vec3, b: Vec3, t: number): Vec3 {
  return { x: lerpVal(a.x, b.x, t), y: lerpVal(a.y, b.y, t), z: lerpVal(a.z, b.z, t) };
}

/**
 * Smooth pose interpolation across all joints, foot strides, and two-hand bat IK target.
 */
export function blendPoses(a: CricketerPose, b: CricketerPose, alpha: number): CricketerPose {
  const t = Math.max(0, Math.min(1, alpha));
  return {
    rootOffset: lerpVec(a.rootOffset, b.rootOffset, t),
    rootYaw: lerpVal(a.rootYaw, b.rootYaw, t),
    pelvisTilt: lerpEuler(a.pelvisTilt, b.pelvisTilt, t),
    spine: lerpEuler(a.spine, b.spine, t),
    head: lerpEuler(a.head, b.head, t),
    leftShoulder: lerpEuler(a.leftShoulder, b.leftShoulder, t),
    leftElbow: lerpVal(a.leftElbow, b.leftElbow, t),
    rightShoulder: lerpEuler(a.rightShoulder, b.rightShoulder, t),
    rightElbow: lerpVal(a.rightElbow, b.rightElbow, t),
    leftHip: lerpEuler(a.leftHip, b.leftHip, t),
    leftKnee: lerpVal(a.leftKnee, b.leftKnee, t),
    rightHip: lerpEuler(a.rightHip, b.rightHip, t),
    rightKnee: lerpVal(a.rightKnee, b.rightKnee, t),
    batPitch: lerpVal(a.batPitch, b.batPitch, t),
    batRoll: lerpVal(a.batRoll, b.batRoll, t),
    batYaw: lerpVal(a.batYaw, b.batYaw, t),
    batGripLocal:
      a.batGripLocal && b.batGripLocal
        ? lerpVec(a.batGripLocal, b.batGripLocal, t)
        : (b.batGripLocal ?? a.batGripLocal),
    batEulerLocal:
      a.batEulerLocal && b.batEulerLocal
        ? lerpVec(a.batEulerLocal, b.batEulerLocal, t)
        : (b.batEulerLocal ?? a.batEulerLocal),
    impactVibration: lerpVal(a.impactVibration ?? 0, b.impactVibration ?? 0, t),
  };
}

/**
 * Right-handed batsman natural athletic ready stance with organic breathing, subtle weight
 * shifts, bat tapping, minor stance adjustments, and eyes locked onto the bowler.
 */
export function getBatterStancePose(time: number, batTap = 0, shuffleSpeed = 0): CricketerPose {
  const breathe = Math.sin(time * 2.15) * 0.015;
  const microShift = Math.sin(time * 1.1) * 0.022 + Math.cos(time * 0.73) * 0.012;
  const tap = Math.max(0, Math.sin(time * 5.2)) * 0.06 * batTap;
  const moveAmp = Math.min(1, Math.abs(shuffleSpeed) / 1.4);
  const shuffleWave = Math.sin(time * 18) * moveAmp;
  const bounce = Math.abs(Math.cos(time * 18)) * 0.032 * moveAmp;

  return {
    rootOffset: { x: 0, y: -0.055 + breathe * 0.4 + bounce, z: microShift * 0.45 },
    rootYaw: Math.PI * 0.5,
    pelvisTilt: { x: 0.14, y: microShift * 1.4, z: -shuffleSpeed * 0.04 },
    spine: { x: 0.25 + breathe, y: -0.22 + microShift * 1.1, z: -0.04 },
    head: { x: 0.06, y: 0.96 + Math.sin(time * 0.8) * 0.03, z: 0.03 },
    leftShoulder: { x: -0.45, y: 0.22, z: 0.24 },
    leftElbow: -0.58,
    rightShoulder: { x: -0.38, y: -0.22, z: -0.22 },
    rightElbow: -0.78,
    leftHip: { x: -0.24 + shuffleWave * 0.24, y: 0.08, z: 0.2 + shuffleWave * 0.1 },
    leftKnee: 0.42 + Math.max(0, -shuffleWave) * 0.24,
    rightHip: { x: -0.18 - shuffleWave * 0.24, y: -0.08, z: -0.18 - shuffleWave * 0.1 },
    rightKnee: 0.36 + Math.max(0, shuffleWave) * 0.24,
    batPitch: 0.12,
    batRoll: 0.08,
    batYaw: 0.0,
    batGripLocal: { x: 0.04, y: 0.96 + tap + breathe * 0.5, z: 0.3 },
    batEulerLocal: { x: 0.12, y: 0.05, z: -0.34 - tap * 1.5 },
    impactVibration: 0,
  };
}

/**
 * Generates live reactive **Trigger / Front-Foot Prep / Back-Foot Prep** pose BEFORE the
 * player presses a shot button — reading the incoming ball's speed, line, length, and height!
 */
export function getBatterFSMPrepPose(
  fsm: BattingFSMRuntime,
  clock: number,
  shuffleSpeed: number,
  ballPos: Vec3,
): CricketerPose {
  const base = getBatterStancePose(clock, fsm.state === 'ready' ? 0.85 : 0.2, shuffleSpeed);
  const fw = fsm.footwork;

  // Live eye/head tracking toward the incoming cricket ball
  const ballYawAdjust = Math.max(-0.22, Math.min(0.22, (ballPos.x - 0.3) * 0.18));
  const ballPitchAdjust = Math.max(-0.18, Math.min(0.18, (ballPos.y - 1.0) * -0.1));
  base.head = {
    x: 0.06 + ballPitchAdjust,
    y: 0.96 + ballYawAdjust,
    z: 0.03,
  };

  if (fsm.state === 'ready') {
    return base;
  }

  if (fsm.state === 'trigger') {
    // Classic Test-match trigger press: tiny back-and-across weight shift, knees flex, hands cock up!
    const t = Math.min(1, fsm.stateTime / 0.35);
    const k = Math.sin(t * Math.PI * 0.5);
    base.rootOffset = {
      x: (fw?.lateralX ?? 0) * 0.28 * k,
      y: -0.095 - 0.02 * k,
      z: 0.08 * k,
    };
    base.spine = { x: 0.3 + 0.04 * k, y: -0.26, z: -0.04 };
    base.leftHip = { x: -0.34 * k - 0.18, y: 0.08, z: 0.2 };
    base.leftKnee = 0.54;
    base.rightHip = { x: -0.26 * k - 0.12, y: -0.08, z: -0.2 };
    base.rightKnee = 0.48;
    base.batGripLocal = { x: 0.03, y: 1.02 + 0.06 * k, z: 0.32 };
    base.batEulerLocal = { x: 0.1, y: 0.06, z: -0.52 - 0.18 * k };
    return base;
  }

  const p = Math.min(1, fsm.ballFlightProgress * 1.45);
  const smooth = 1 - Math.pow(1 - p, 2);

  if (fsm.state === 'front_foot_prep') {
    // Real front-foot stride toward pitch of ball, front knee bends, weight transfers forward, high backlift!
    const sz = (fw?.strideZ ?? -0.44) * smooth;
    const lx = (fw?.lateralX ?? 0) * smooth;
    const cy = (fw?.crouchY ?? -0.09) * smooth;
    const lift = fw?.backliftHeight ?? 1.05;

    base.rootOffset = { x: lx, y: -0.06 + cy, z: sz };
    base.pelvisTilt = { x: 0.16, y: -0.08 * smooth, z: 0 };
    base.spine = { x: 0.32 + 0.08 * smooth, y: -0.24, z: -0.05 };
    base.leftHip = { x: -0.58 * smooth - 0.16, y: 0.08, z: 0.16 };
    base.leftKnee = 0.42 + 0.38 * smooth;
    base.rightHip = { x: 0.24 * smooth - 0.1, y: -0.1, z: -0.16 };
    base.rightKnee = Math.max(0.18, 0.36 - 0.16 * smooth); // rear heel lifts naturally
    base.batGripLocal = {
      x: 0.02 - 0.06 * smooth,
      y: 1.06 + 0.1 * lift * smooth,
      z: 0.32 + lx * 0.2,
    };
    base.batEulerLocal = {
      x: 0.08,
      y: 0.08,
      z: -0.55 - 0.45 * smooth,
    };
    return base;
  }

  if (fsm.state === 'back_foot_prep') {
    // Decisive back-foot weight transfer: rear foot anchors deeper, front foot opens slightly, hands rise high!
    const sz = (fw?.strideZ ?? 0.36) * smooth;
    const lx = (fw?.lateralX ?? 0) * smooth;
    const lift = fw?.backliftHeight ?? 1.18;

    base.rootOffset = { x: lx, y: -0.04 + (fw?.crouchY ?? 0) * smooth, z: sz };
    base.rootYaw = Math.PI * 0.5 + 0.12 * smooth;
    base.pelvisTilt = { x: 0.08, y: 0.12 * smooth, z: 0 };
    base.spine = { x: 0.2 - 0.06 * smooth, y: -0.12 * smooth, z: 0 };
    base.leftHip = { x: -0.14 + 0.1 * smooth, y: 0.14, z: 0.22 };
    base.leftKnee = 0.36 - 0.08 * smooth;
    base.rightHip = { x: -0.34 - 0.14 * smooth, y: -0.1, z: -0.22 };
    base.rightKnee = 0.4 + 0.26 * smooth;
    base.batGripLocal = {
      x: 0.06,
      y: 1.14 + 0.12 * lift * smooth,
      z: 0.32,
    };
    base.batEulerLocal = {
      x: 0.14,
      y: -0.08,
      z: -0.68 - 0.38 * smooth,
    };
    return base;
  }

  return base;
}

/**
 * Distinct biomechanics for EVERY shot in cricket (front-foot, back-foot, & special strokes):
 *   Front-foot: defensive, straight_drive, cover_drive, on_drive, lofted_straight_drive, lofted_cover_drive, lofted_drive
 *   Back-foot:  back_foot_defensive, back_foot_punch, cut, late_cut, pull, hook
 *   Special:    sweep, reverse_sweep, paddle_sweep, flick, leg_glance
 */
export function getBatterShotPose(
  shot: ShotType,
  progress: number,
  modifier: ShotModifier = 'balanced',
  impactElapsed = -1,
): CricketerPose {
  const p = Math.max(0, Math.min(1, progress));
  const pose = getBatterStancePose(0, 0);

  let swingPhase = 0;
  if (p < 0.24) {
    swingPhase = -Math.sin((p / 0.24) * Math.PI * 0.5);
  } else if (p < 0.5) {
    const t = (p - 0.24) / 0.26;
    swingPhase = -1 + t * t;
  } else {
    swingPhase = Math.sin(((p - 0.5) / 0.5) * Math.PI * 0.5);
  }

  const lunge = Math.sin(Math.min(1, p * 1.38) * Math.PI * 0.5);
  const vib =
    impactElapsed >= 0 && impactElapsed < 0.14
      ? Math.sin(impactElapsed * 145) * Math.exp(-impactElapsed * 22) * 0.09
      : 0;
  pose.impactVibration = vib;

  // ==================== DEFENSIVE SHOTS ====================
  if (shot === 'defensive') {
    pose.rootOffset = { x: 0, y: -0.1, z: -0.46 * lunge };
    pose.spine = { x: 0.4 + 0.12 * lunge, y: -0.18, z: -0.04 };
    pose.leftHip = { x: -0.68 * lunge, y: 0.05, z: 0.18 };
    pose.leftKnee = 0.88 * lunge;
    pose.rightHip = { x: 0.24 * lunge, y: -0.08, z: -0.16 };
    pose.rightKnee = 0.26;
    pose.batGripLocal = { x: 0.2 + 0.12 * Math.max(0, swingPhase), y: 0.96 - 0.06 * lunge, z: 0.3 };
    pose.batEulerLocal = { x: 0.08, y: 0.05, z: -0.18 + 0.26 * swingPhase + vib };
    return pose;
  }

  if (shot === 'back_foot_defensive') {
    pose.rootOffset = { x: 0.06 * lunge, y: -0.02, z: 0.34 * lunge };
    pose.spine = { x: 0.18, y: -0.08, z: 0 };
    pose.leftHip = { x: -0.18, y: 0.12, z: 0.18 };
    pose.leftKnee = 0.28;
    pose.rightHip = { x: -0.42 * lunge, y: -0.08, z: -0.18 };
    pose.rightKnee = 0.56 * lunge;
    pose.batGripLocal = { x: 0.14 + 0.08 * Math.max(0, swingPhase), y: 1.08, z: 0.3 };
    pose.batEulerLocal = { x: 0.06, y: 0.04, z: -0.2 + 0.22 * swingPhase + vib };
    return pose;
  }

  // ==================== PULL & HOOK ====================
  if (shot === 'pull' || shot === 'hook') {
    const isHook = shot === 'hook';
    pose.rootOffset = { x: -0.2 * lunge, y: isHook ? -0.03 : -0.08, z: 0.36 * lunge };
    pose.rootYaw = Math.PI * 0.5 + 0.68 * lunge;
    pose.pelvisTilt = { x: 0.08, y: -0.35 * swingPhase, z: 0 };
    pose.spine = { x: isHook ? -0.12 * lunge : 0.15, y: -0.62 * swingPhase, z: 0.1 * lunge };
    pose.head = { x: isHook ? -0.08 : -0.02, y: 0.56 - 0.3 * swingPhase, z: 0 };
    pose.leftHip = { x: -0.36, y: 0.18, z: 0.22 };
    pose.leftKnee = 0.54;
    pose.rightHip = { x: -0.12, y: -0.12, z: -0.22 };
    pose.rightKnee = 0.38;
    pose.batGripLocal = {
      x: 0.1 - 0.28 * swingPhase,
      y: isHook ? 1.44 : 1.24,
      z: 0.3 + 0.12 * (1 - Math.abs(swingPhase)),
    };
    pose.batEulerLocal = { x: -1.18, y: -0.98 * swingPhase, z: -0.22 + vib };
    return pose;
  }

  // ==================== SQUARE CUT & LATE CUT ====================
  if (shot === 'cut' || shot === 'late_cut') {
    const isLate = shot === 'late_cut';
    pose.rootOffset = { x: (isLate ? 0.2 : 0.26) * lunge, y: -0.08, z: (isLate ? 0.44 : 0.38) * lunge };
    pose.rootYaw = Math.PI * 0.5 - (isLate ? 0.34 : 0.22) * swingPhase;
    pose.spine = { x: 0.25, y: (isLate ? 0.62 : 0.48) * swingPhase, z: -0.1 * lunge };
    pose.rightHip = { x: -0.5 * lunge, y: -0.15, z: -0.2 };
    pose.rightKnee = 0.72 * lunge;
    pose.batGripLocal = {
      x: 0.12 + (isLate ? 0.14 : 0.24) * swingPhase,
      y: isLate ? 1.06 : 1.18,
      z: 0.36 + 0.12 * (1 - Math.abs(swingPhase)),
    };
    pose.batEulerLocal = { x: isLate ? 0.92 : 1.14, y: (isLate ? 1.02 : 0.85) * swingPhase, z: -0.16 + vib };
    return pose;
  }

  // ==================== SWEEP, REVERSE SWEEP & PADDLE SWEEP ====================
  if (shot === 'sweep' || shot === 'reverse_sweep' || shot === 'paddle_sweep') {
    const isRev = shot === 'reverse_sweep';
    const isPaddle = shot === 'paddle_sweep';
    pose.rootOffset = {
      x: (isRev ? 0.22 : -0.22) * lunge,
      y: (isPaddle ? -0.34 : -0.29) * lunge,
      z: -0.44 * lunge,
    };
    pose.rootYaw = Math.PI * 0.5 + (isRev ? -0.48 : 0.52) * lunge;
    pose.spine = { x: 0.46 * lunge, y: (isRev ? 0.56 : -0.56) * swingPhase, z: isRev ? -0.08 : 0.08 };
    pose.leftHip = { x: -1.1 * lunge, y: 0.1, z: 0.2 };
    pose.leftKnee = 1.42 * lunge;
    pose.rightHip = { x: 0.2 * lunge, y: 0, z: -0.12 };
    pose.rightKnee = 1.24 * lunge;
    pose.batGripLocal = {
      x: 0.14 + (isRev ? 0.22 : -0.22) * swingPhase,
      y: isPaddle ? 0.84 : 0.9,
      z: 0.32 + 0.1 * (1 - Math.abs(swingPhase)),
    };
    pose.batEulerLocal = {
      x: isRev ? 1.15 : isPaddle ? -0.88 : -1.24,
      y: (isRev ? 0.78 : -0.78) * swingPhase,
      z: 0.08 + vib,
    };
    return pose;
  }

  // ==================== FLICK & LEG GLANCE ====================
  if (shot === 'flick' || shot === 'leg_glance') {
    const isGlance = shot === 'leg_glance';
    pose.rootOffset = { x: -0.16 * lunge, y: -0.08 * lunge, z: -0.48 * lunge };
    pose.rootYaw = Math.PI * 0.5 + (isGlance ? 0.26 : 0.42) * lunge;
    pose.spine = { x: 0.32, y: -0.36 * swingPhase, z: 0.04 };
    pose.leftHip = { x: -0.66 * lunge, y: 0.1, z: 0.16 };
    pose.leftKnee = 0.82 * lunge;
    pose.rightHip = { x: 0.3 * lunge, y: -0.08, z: -0.14 };
    pose.rightKnee = 0.22;
    pose.batGripLocal = {
      x: 0.08 - 0.18 * swingPhase,
      y: 0.98 + 0.12 * Math.max(0, swingPhase),
      z: 0.3,
    };
    pose.batEulerLocal = {
      x: -0.45,
      y: (isGlance ? -0.72 : -0.45) * swingPhase,
      z: -0.2 + (isGlance ? 0.7 : 1.3) * Math.max(0, swingPhase) + vib,
    };
    return pose;
  }

  // ==================== BACK-FOOT PUNCH ====================
  if (shot === 'back_foot_punch') {
    pose.rootOffset = { x: 0.08 * lunge, y: -0.03, z: 0.34 * lunge };
    pose.spine = { x: 0.18, y: 0.1 - 0.28 * swingPhase, z: -0.02 };
    pose.rightHip = { x: -0.4 * lunge, y: -0.05, z: -0.18 };
    pose.rightKnee = 0.56 * lunge;
    const isLoft = modifier === 'lofted';
    pose.batGripLocal = { x: 0.08 + 0.26 * swingPhase, y: 1.06 + 0.18 * swingPhase, z: 0.32 };
    pose.batEulerLocal = {
      x: 0.08,
      y: 0.12 * swingPhase,
      z: -0.45 + swingPhase * (isLoft ? 1.85 : 1.25) + vib,
    };
    return pose;
  }

  // ==================== FRONT-FOOT DRIVES & LOFTED DRIVES ====================
  const isLoft =
    modifier === 'lofted' ||
    shot === 'lofted_drive' ||
    shot === 'lofted_straight_drive' ||
    shot === 'lofted_cover_drive';
  const isCover = shot === 'cover_drive' || shot === 'lofted_cover_drive';
  const isOn = shot === 'on_drive';
  const sideStep = isCover ? 0.24 : isOn ? -0.2 : 0;
  const finishAngle = isLoft ? 2.15 : modifier === 'grounded' ? 1.16 : 1.56;

  pose.rootOffset = { x: sideStep * lunge, y: -0.1 * lunge, z: -0.6 * lunge };
  pose.rootYaw = Math.PI * 0.5 + (isOn ? 0.34 : isCover ? -0.28 : 0) * lunge;
  pose.pelvisTilt = { x: 0.16, y: -0.2 * swingPhase, z: 0 };
  pose.spine = { x: 0.34 - (isLoft ? 0.18 * Math.max(0, swingPhase) : 0), y: -0.32 * swingPhase, z: -0.05 };
  pose.head = { x: 0.06, y: 0.88, z: 0 };
  pose.leftHip = { x: -0.76 * lunge, y: 0.08, z: 0.16 };
  pose.leftKnee = 0.9 * lunge;
  pose.rightHip = { x: 0.4 * lunge, y: -0.1, z: -0.15 };
  pose.rightKnee = 0.16;

  const arcAngle = -0.78 * (1 - swingPhase) * 0.5 + finishAngle * Math.max(0, swingPhase);
  pose.batGripLocal = {
    x: 0.02 + 0.34 * Math.sin(swingPhase * 1.1),
    y: 1.02 + (swingPhase < 0 ? Math.abs(swingPhase) * 0.16 : swingPhase * (isLoft ? 0.38 : 0.18)),
    z: 0.3 + (isCover ? 0.1 : isOn ? -0.08 : 0.02),
  };
  pose.batEulerLocal = {
    x: isCover ? 0.18 : isOn ? -0.22 : 0.04,
    y: (isCover ? 0.28 : isOn ? -0.28 : 0) * swingPhase,
    z: arcAngle - 0.12 + vib,
  };
  return pose;
}

export function getBowlerPose(
  archetype: 'fast' | 'spin',
  phase: 'idle' | 'runup' | 'follow',
  t: number,
  clock: number,
): CricketerPose {
  const pose = createNeutralPose();
  pose.rootYaw = 0;

  if (phase === 'idle') {
    const bob = Math.sin(clock * 2.4) * 0.02;
    pose.rootOffset = { x: 0, y: bob, z: 0 };
    pose.spine = { x: 0.14, y: 0, z: 0 };
    pose.leftShoulder = { x: -0.35, y: 0, z: 0.18 };
    pose.rightShoulder = { x: -0.42, y: 0, z: -0.18 };
    pose.leftElbow = -0.9;
    pose.rightElbow = -0.85;
    return pose;
  }

  if (phase === 'runup') {
    const strideFreq = archetype === 'fast' ? 16 : 9;
    const stride = Math.sin(t * strideFreq);
    const bounce = Math.abs(Math.cos(t * strideFreq)) * (archetype === 'fast' ? 0.08 : 0.03);

    if (t < 0.78) {
      const lean = archetype === 'fast' ? 0.28 : 0.16;
      pose.rootOffset = { x: 0, y: bounce, z: 0 };
      pose.spine = { x: lean, y: -stride * 0.16, z: 0 };
      pose.leftHip = { x: stride * (archetype === 'fast' ? 0.78 : 0.45), y: 0, z: 0 };
      pose.leftKnee = Math.max(0.1, -stride * 0.9 + 0.45);
      pose.rightHip = { x: -stride * (archetype === 'fast' ? 0.78 : 0.45), y: 0, z: 0 };
      pose.rightKnee = Math.max(0.1, stride * 0.9 + 0.45);
      pose.leftShoulder = { x: -stride * 0.7 - 0.15, y: 0, z: 0.16 };
      pose.leftElbow = -1.15;
      pose.rightShoulder = { x: stride * 0.7 - 0.15, y: 0, z: -0.16 };
      pose.rightElbow = -1.15;
    } else {
      const g = (t - 0.78) / 0.22;
      pose.rootOffset = { x: 0, y: Math.sin(g * Math.PI) * (archetype === 'fast' ? 0.24 : 0.08), z: 0 };
      pose.rootYaw = -0.35 * (1 - g);
      pose.spine = { x: 0.12 + 0.32 * g, y: 0.45 * (1 - g), z: -0.18 * (1 - g) };
      pose.leftShoulder = { x: -1.9 * (1 - g) - 0.4 * g, y: 0, z: 0.22 };
      pose.leftElbow = -0.35;
      pose.rightShoulder = { x: -Math.PI * 1.45 * g - 0.9 * (1 - g), y: 0, z: -0.18 };
      pose.rightElbow = archetype === 'fast' ? -0.12 : -0.3;
      pose.leftHip = { x: -0.68 * g, y: 0, z: 0 };
      pose.leftKnee = 0.22;
      pose.rightHip = { x: 0.45 * g, y: 0, z: 0 };
      pose.rightKnee = 0.55;
    }
    return pose;
  }

  const f = Math.min(1, t);
  const decay = 1 - f;
  pose.rootOffset = { x: 0.12 * f, y: 0, z: 0 };
  pose.spine = { x: 0.38 * decay + 0.1, y: -0.3 * decay, z: 0 };
  pose.rightShoulder = { x: -0.6 * decay - 0.2, y: -0.3 * decay, z: -0.25 };
  pose.rightElbow = -0.55;
  pose.leftShoulder = { x: 0.35 * decay, y: 0, z: 0.28 };
  pose.leftKnee = 0.3 * decay;
  pose.rightKnee = 0.35 * decay;
  return pose;
}

export function getKeeperPose(clock: number): CricketerPose {
  const pulse = Math.sin(clock * 2.8) * 0.02;
  return {
    rootOffset: { x: 0, y: -0.28 + pulse, z: 0 },
    rootYaw: Math.PI,
    pelvisTilt: { x: 0.18, y: 0, z: 0 },
    spine: { x: 0.52, y: 0, z: 0 },
    head: { x: -0.35, y: 0, z: 0 },
    leftShoulder: { x: -0.82, y: 0.16, z: 0.28 },
    leftElbow: -0.65,
    rightShoulder: { x: -0.82, y: -0.16, z: -0.28 },
    rightElbow: -0.65,
    leftHip: { x: -0.98, y: 0.22, z: 0.24 },
    leftKnee: 1.48,
    rightHip: { x: -0.98, y: -0.22, z: -0.24 },
    rightKnee: 1.48,
    batPitch: 0,
    batRoll: 0,
    batYaw: 0,
  };
}

export function getFielderPose(
  action: FielderActionState,
  yaw: number,
  speedMs: number,
  clock: number,
  phaseSeed = 0,
): CricketerPose {
  const pose = createNeutralPose();
  pose.rootYaw = yaw;

  if (action === 'sprint' || action === 'backup') {
    const amp = Math.min(1, speedMs / 7.5);
    const freq = 10 + amp * 6;
    const stride = Math.sin(clock * freq + phaseSeed);
    const hop = Math.abs(Math.cos(clock * freq + phaseSeed)) * 0.08 * amp;
    pose.rootOffset = { x: 0, y: hop, z: 0 };
    pose.spine = { x: 0.24 * amp, y: -stride * 0.14 * amp, z: 0 };
    pose.leftHip = { x: stride * 0.72 * amp, y: 0, z: 0 };
    pose.leftKnee = Math.max(0.12, -stride * 0.85 * amp + 0.35);
    pose.rightHip = { x: -stride * 0.72 * amp, y: 0, z: 0 };
    pose.rightKnee = Math.max(0.12, stride * 0.85 * amp + 0.35);
    pose.leftShoulder = { x: -stride * 0.65 * amp - 0.12, y: 0, z: 0.16 };
    pose.leftElbow = -1.1;
    pose.rightShoulder = { x: stride * 0.65 * amp - 0.12, y: 0, z: -0.16 };
    pose.rightElbow = -1.1;
    return pose;
  }

  if (action === 'dive') {
    pose.rootOffset = { x: 0, y: -0.45, z: 0.22 };
    pose.pelvisTilt = { x: 1.25, y: 0, z: 0.35 };
    pose.spine = { x: 0.15, y: 0, z: 0 };
    pose.leftShoulder = { x: -2.4, y: 0.1, z: 0.25 };
    pose.rightShoulder = { x: -2.4, y: -0.1, z: -0.25 };
    pose.leftElbow = -0.15;
    pose.rightElbow = -0.15;
    pose.leftHip = { x: 0.2, y: 0, z: 0.15 };
    pose.rightHip = { x: 0.1, y: 0, z: -0.15 };
    return pose;
  }

  if (action === 'slide') {
    pose.rootOffset = { x: 0, y: -0.52, z: 0 };
    pose.pelvisTilt = { x: -0.55, y: 0, z: 0 };
    pose.spine = { x: 0.45, y: 0, z: 0 };
    pose.leftHip = { x: -1.15, y: 0.2, z: 0.2 };
    pose.leftKnee = 0.2;
    pose.rightHip = { x: -0.95, y: -0.2, z: -0.2 };
    pose.rightKnee = 1.45;
    pose.leftShoulder = { x: -0.8, y: 0.2, z: 0.35 };
    pose.rightShoulder = { x: -0.8, y: -0.2, z: -0.35 };
    return pose;
  }

  if (action === 'catch') {
    pose.rootOffset = { x: 0, y: 0.08, z: 0 };
    pose.spine = { x: -0.12, y: 0, z: 0 };
    pose.head = { x: -0.3, y: 0, z: 0 };
    pose.leftShoulder = { x: -2.45, y: -0.18, z: 0.16 };
    pose.rightShoulder = { x: -2.45, y: 0.18, z: -0.16 };
    pose.leftElbow = -0.45;
    pose.rightElbow = -0.45;
    return pose;
  }

  if (action === 'throw') {
    pose.rootOffset = { x: 0, y: -0.05, z: 0 };
    pose.spine = { x: 0.28, y: -0.42, z: -0.12 };
    pose.rightShoulder = { x: -2.25, y: -0.25, z: -0.32 };
    pose.rightElbow = -0.55;
    pose.leftShoulder = { x: -0.65, y: 0.2, z: 0.3 };
    pose.leftHip = { x: -0.42, y: 0, z: 0.15 };
    pose.rightHip = { x: 0.32, y: 0, z: -0.15 };
    return pose;
  }

  const pulse = Math.sin(clock * 2.5 + phaseSeed) * 0.015;
  pose.rootOffset = { x: 0, y: -0.12 + pulse, z: 0 };
  pose.spine = { x: 0.34, y: 0, z: 0 };
  pose.leftShoulder = { x: -0.55, y: 0.14, z: 0.24 };
  pose.rightShoulder = { x: -0.55, y: -0.14, z: -0.24 };
  pose.leftElbow = -0.68;
  pose.rightElbow = -0.68;
  pose.leftHip = { x: -0.38, y: 0.14, z: 0.2 };
  pose.leftKnee = 0.65;
  pose.rightHip = { x: -0.38, y: -0.14, z: -0.2 };
  pose.rightKnee = 0.65;
  return pose;
}

export function getUmpirePose(signal: 'none' | 'out' | 'six' | 'four' | 'wide', clock: number): CricketerPose {
  const pose = createNeutralPose();
  pose.rootYaw = 0;
  const breath = Math.sin(clock * 1.8) * 0.01;
  pose.spine = { x: 0.03 + breath, y: 0, z: 0 };

  if (signal === 'out') {
    pose.rightShoulder = { x: -2.85, y: 0, z: -0.18 };
    pose.rightElbow = -0.12;
  } else if (signal === 'six') {
    pose.leftShoulder = { x: -2.95, y: 0, z: 0.18 };
    pose.rightShoulder = { x: -2.95, y: 0, z: -0.18 };
    pose.leftElbow = -0.08;
    pose.rightElbow = -0.08;
  } else if (signal === 'wide') {
    pose.leftShoulder = { x: 0, y: 0, z: Math.PI * 0.5 };
    pose.rightShoulder = { x: 0, y: 0, z: -Math.PI * 0.5 };
  } else if (signal === 'four') {
    pose.rightShoulder = { x: -1.5, y: Math.sin(clock * 10) * 0.55, z: -0.25 };
    pose.rightElbow = -0.2;
  }
  return pose;
}
