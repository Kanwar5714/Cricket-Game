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
  return {
    x: lerpVal(a.x, b.x, t),
    y: lerpVal(a.y, b.y, t),
    z: lerpVal(a.z, b.z, t),
  };
}

function lerpVec(a: Vec3, b: Vec3, t: number): Vec3 {
  return {
    x: lerpVal(a.x, b.x, t),
    y: lerpVal(a.y, b.y, t),
    z: lerpVal(a.z, b.z, t),
  };
}

/**
 * Smoothly blends between two skeletal poses (used for trigger movement, shot recovery,
 * and idle-to-backlift transitions so the batsman never snaps abruptly!).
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
 * Right-handed batsman natural athletic ready stance (side-on, chest facing +X off-side,
 * head turned straight toward -Z bowler). Includes subtle breathing, weight transfer,
 * stance adjustments, and pre-delivery bat taps!
 *
 * Character local frame (before rootYaw = +PI/2):
 *   +X = character's left (points straight at bowler -Z in world!)
 *   -X = character's right (points toward keeper +Z in world!)
 *   +Z = character's chest forward (points toward off-side +X in world!)
 */
export function getBatterStancePose(time: number, batTap = 0, shuffleSpeed = 0): CricketerPose {
  const breathe = Math.sin(time * 2.1) * 0.014;
  const weightShift = Math.sin(time * 1.35) * 0.025;
  const tap = Math.max(0, Math.sin(time * 5.0)) * 0.065 * batTap;
  const moveAmp = Math.min(1, Math.abs(shuffleSpeed) / 1.4);
  const shuffleWave = Math.sin(time * 18) * moveAmp;
  const bounce = Math.abs(Math.cos(time * 18)) * 0.032 * moveAmp;

  return {
    rootOffset: { x: 0, y: -0.055 + breathe * 0.4 + bounce, z: weightShift * 0.4 },
    rootYaw: Math.PI * 0.5,
    pelvisTilt: { x: 0.14, y: weightShift * 1.6, z: -shuffleSpeed * 0.04 },
    spine: { x: 0.25 + breathe, y: -0.22 + weightShift * 1.2, z: -0.04 },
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
    // Both hands grip handle comfortably in front of back thigh/right pad, blade angled near toe
    batGripLocal: { x: 0.04, y: 0.96 + tap + breathe * 0.5, z: 0.3 },
    batEulerLocal: { x: 0.12, y: 0.05, z: -0.34 - tap * 1.6 },
    impactVibration: 0,
  };
}

/**
 * Computes full-body synchronized batting shot pose + exact bat handle trajectory in
 * character-local space. Both hands stay IK-locked to this handle, AND the physics
 * engine runs swept OBB collision against the exact same bat blade!
 *
 * `progress`: 0.00-0.25 = trigger & backlift
 *             0.25-0.46 = explosive downswing accelerating into hitting zone
 *             0.46-0.56 = exact contact impact window (sweet spot right in front of pad!)
 *             0.56-1.00 = full balanced follow-through & recovery finish
 */
export function getBatterShotPose(
  shot: ShotType,
  progress: number,
  modifier: ShotModifier = 'balanced',
  impactElapsed = -1,
): CricketerPose {
  const p = Math.max(0, Math.min(1, progress));
  const pose = getBatterStancePose(0, 0);

  // Smooth S-curve swing phase (-1 = high backlift, 0 = impact, +1 = high follow-through)
  let swingPhase = 0;
  if (p < 0.24) {
    const t = p / 0.24;
    swingPhase = -Math.sin(t * Math.PI * 0.5);
  } else if (p < 0.5) {
    const t = (p - 0.24) / 0.26;
    swingPhase = -1 + t * t * 1.0; // accelerating whip into contact
  } else {
    const t = (p - 0.5) / 0.5;
    swingPhase = Math.sin(t * Math.PI * 0.5); // smooth deceleration into finish
  }

  const lunge = Math.sin(Math.min(1, p * 1.35) * Math.PI * 0.5);
  const vib =
    impactElapsed >= 0 && impactElapsed < 0.14
      ? Math.sin(impactElapsed * 145) * Math.exp(-impactElapsed * 22) * 0.09
      : 0;
  pose.impactVibration = vib;

  if (shot === 'defensive') {
    pose.rootOffset = { x: 0, y: -0.09, z: -0.44 * lunge };
    pose.spine = { x: 0.38 + 0.12 * lunge, y: -0.18, z: -0.04 };
    pose.leftHip = { x: -0.64 * lunge, y: 0.05, z: 0.18 };
    pose.leftKnee = 0.85 * lunge;
    pose.rightHip = { x: 0.24 * lunge, y: -0.08, z: -0.16 };
    pose.rightKnee = 0.28;
    // Vertical dead bat angled gently forward/down to smother bounce
    pose.batGripLocal = {
      x: 0.22 + 0.12 * Math.max(0, swingPhase),
      y: 0.94 - 0.08 * lunge,
      z: 0.34,
    };
    pose.batEulerLocal = {
      x: 0.1,
      y: 0.06,
      z: -0.18 + 0.28 * swingPhase + vib,
    };
    return pose;
  }

  if (shot === 'pull' || shot === 'hook') {
    const isHook = shot === 'hook';
    pose.rootOffset = { x: -0.18 * lunge, y: -0.07, z: 0.34 * lunge };
    pose.rootYaw = Math.PI * 0.5 + 0.62 * lunge;
    pose.spine = { x: isHook ? -0.1 * lunge : 0.16, y: -0.58 * swingPhase, z: 0.1 * lunge };
    pose.head = { x: -0.05, y: 0.58 - 0.28 * swingPhase, z: 0 };
    pose.leftHip = { x: -0.35, y: 0.18, z: 0.22 };
    pose.leftKnee = 0.54;
    pose.rightHip = { x: -0.1, y: -0.12, z: -0.22 };
    pose.rightKnee = 0.38;
    pose.batGripLocal = {
      x: 0.12 - 0.28 * swingPhase,
      y: isHook ? 1.48 : 1.24,
      z: 0.34 + 0.12 * (1 - Math.abs(swingPhase)),
    };
    pose.batEulerLocal = {
      x: -1.18,
      y: -0.95 * swingPhase,
      z: -0.22 + vib,
    };
    return pose;
  }

  if (shot === 'cut') {
    pose.rootOffset = { x: 0.24 * lunge, y: -0.08, z: 0.4 * lunge };
    pose.rootYaw = Math.PI * 0.5 - 0.24 * swingPhase;
    pose.spine = { x: 0.26, y: 0.48 * swingPhase, z: -0.1 * lunge };
    pose.rightHip = { x: -0.48 * lunge, y: -0.14, z: -0.2 };
    pose.rightKnee = 0.7 * lunge;
    pose.batGripLocal = {
      x: 0.14 + 0.22 * swingPhase,
      y: 1.18,
      z: 0.4 + 0.14 * (1 - Math.abs(swingPhase)),
    };
    pose.batEulerLocal = {
      x: 1.12,
      y: 0.85 * swingPhase,
      z: -0.18 + vib,
    };
    return pose;
  }

  if (shot === 'sweep') {
    pose.rootOffset = { x: -0.22 * lunge, y: -0.3 * lunge, z: -0.42 * lunge };
    pose.rootYaw = Math.PI * 0.5 + 0.5 * lunge;
    pose.spine = { x: 0.45 * lunge, y: -0.55 * swingPhase, z: 0.08 };
    pose.leftHip = { x: -1.08 * lunge, y: 0.1, z: 0.2 };
    pose.leftKnee = 1.42 * lunge;
    pose.rightHip = { x: 0.2 * lunge, y: 0, z: -0.12 };
    pose.rightKnee = 1.2 * lunge;
    pose.batGripLocal = {
      x: 0.18 - 0.24 * swingPhase,
      y: 0.78,
      z: 0.36 + 0.12 * (1 - Math.abs(swingPhase)),
    };
    pose.batEulerLocal = {
      x: -1.25,
      y: -0.78 * swingPhase,
      z: 0.08 + vib,
    };
    return pose;
  }

  if (shot === 'back_foot_punch') {
    pose.rootOffset = { x: 0.08 * lunge, y: -0.04, z: 0.32 * lunge };
    pose.spine = { x: 0.18, y: 0.1 - 0.28 * swingPhase, z: -0.02 };
    pose.rightHip = { x: -0.38 * lunge, y: -0.05, z: -0.18 };
    pose.rightKnee = 0.54 * lunge;
    const isLoft = modifier === 'lofted';
    pose.batGripLocal = {
      x: 0.1 + 0.28 * swingPhase,
      y: 1.05 + 0.18 * swingPhase,
      z: 0.38,
    };
    pose.batEulerLocal = {
      x: 0.08,
      y: 0.12 * swingPhase,
      z: -0.45 + swingPhase * (isLoft ? 1.8 : 1.25) + vib,
    };
    return pose;
  }

  // Front-foot drives (straight, cover, on_drive, lofted_drive) — full kinetic chain!
  const isLoft = modifier === 'lofted' || shot === 'lofted_drive';
  const sideStep = shot === 'cover_drive' ? 0.22 : shot === 'on_drive' ? -0.2 : 0;
  const finishAngle = isLoft ? 2.15 : modifier === 'grounded' ? 1.18 : 1.55;

  pose.rootOffset = { x: sideStep * lunge, y: -0.1 * lunge, z: -0.58 * lunge };
  pose.rootYaw =
    Math.PI * 0.5 +
    (shot === 'on_drive' ? 0.34 : shot === 'cover_drive' ? -0.26 : 0) * lunge;
  pose.pelvisTilt = { x: 0.16, y: -0.18 * swingPhase, z: 0 };
  pose.spine = { x: 0.34 - (isLoft ? 0.18 * Math.max(0, swingPhase) : 0), y: -0.32 * swingPhase, z: -0.05 };
  pose.head = { x: 0.06, y: 0.88, z: 0 };
  pose.leftHip = { x: -0.74 * lunge, y: 0.08, z: 0.16 };
  pose.leftKnee = 0.88 * lunge;
  pose.rightHip = { x: 0.4 * lunge, y: -0.1, z: -0.15 };
  pose.rightKnee = 0.18;

  // Classic pendulum bat arc sweeping straight down through the hitting zone right at swingPhase = 0!
  const arcAngle = -0.78 * (1 - swingPhase) * 0.5 + finishAngle * Math.max(0, swingPhase);
  pose.batGripLocal = {
    x: 0.02 + 0.36 * Math.sin(swingPhase * 1.1),
    y: 1.02 + (swingPhase < 0 ? Math.abs(swingPhase) * 0.16 : swingPhase * (isLoft ? 0.38 : 0.18)),
    z: 0.34 + (shot === 'cover_drive' ? 0.1 : shot === 'on_drive' ? -0.08 : 0.02),
  };
  pose.batEulerLocal = {
    x: shot === 'cover_drive' ? 0.18 : shot === 'on_drive' ? -0.22 : 0.04,
    y: (shot === 'cover_drive' ? 0.25 : shot === 'on_drive' ? -0.28 : 0) * swingPhase,
    z: arcAngle - 0.12 + vib,
  };
  return pose;
}

/**
 * Athletic bowler animation covering approach run-up, gather leap, release & follow-through.
 */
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
