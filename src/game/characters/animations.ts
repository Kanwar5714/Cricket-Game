import type { FielderActionState, ShotType } from '../../types/cricket';

export interface JointEuler {
  x: number;
  y: number;
  z: number;
}

export interface CricketerPose {
  rootOffset: { x: number; y: number; z: number };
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

/**
 * Right-handed batsman relaxed ready stance (side-on facing +X off-side, head turned toward -Z bowler).
 */
export function getBatterStancePose(time: number, batTap = 0, shuffleSpeed = 0): CricketerPose {
  const breathe = Math.sin(time * 2.2) * 0.015;
  const tap = Math.max(0, Math.sin(time * 5.2)) * 0.16 * batTap;
  const moveAmp = Math.min(1, Math.abs(shuffleSpeed) / 1.4);
  const shuffleWave = Math.sin(time * 18) * moveAmp;
  const bounce = Math.abs(Math.cos(time * 18)) * 0.035 * moveAmp;
  return {
    rootOffset: { x: 0, y: -0.06 + breathe * 0.4 + bounce, z: 0 },
    rootYaw: Math.PI * 0.5, // chest faces +X (off-side), left shoulder toward -Z (bowler)
    pelvisTilt: { x: 0.12, y: 0, z: -shuffleSpeed * 0.04 },
    spine: { x: 0.24 + breathe, y: -0.28, z: -0.05 },
    head: { x: 0.08, y: 0.92, z: 0.04 }, // eyes locked straight down the pitch at the bowler
    leftShoulder: { x: -0.52 + tap * 0.5, y: 0.22, z: 0.22 },
    leftElbow: -0.55 - tap * 0.4,
    rightShoulder: { x: -0.42 + tap * 0.5, y: -0.26, z: -0.18 },
    rightElbow: -0.82 - tap * 0.3,
    leftHip: { x: -0.26 + shuffleWave * 0.26, y: 0.1, z: 0.18 + shuffleWave * 0.12 },
    leftKnee: 0.42 + Math.max(0, -shuffleWave) * 0.26,
    rightHip: { x: -0.18 - shuffleWave * 0.26, y: -0.08, z: -0.16 - shuffleWave * 0.12 },
    rightKnee: 0.34 + Math.max(0, shuffleWave) * 0.26,
    batPitch: 0.18 + tap,
    batRoll: 0.08,
    batYaw: 0.0,
  };
}

/**
 * Procedural shot animation blending backlift -> impact -> follow-through.
 */
export function getBatterShotPose(shot: ShotType, progress: number): CricketerPose {
  const p = Math.max(0, Math.min(1, progress));
  const swing = p < 0.35 ? -(p / 0.35) * 0.55 : ((p - 0.35) / 0.65) * 1.45 - 0.55;
  const lunge = Math.sin(Math.min(1, p * 1.25) * Math.PI * 0.5);

  const pose = getBatterStancePose(0, 0);

  if (shot === 'defensive') {
    pose.rootOffset = { x: 0, y: -0.1, z: -0.48 * lunge };
    pose.spine = { x: 0.4 + 0.12 * lunge, y: -0.15, z: -0.04 };
    pose.leftHip = { x: -0.68 * lunge, y: 0.05, z: 0.18 };
    pose.leftKnee = 0.88 * lunge;
    pose.rightHip = { x: 0.25 * lunge, y: -0.08, z: -0.15 };
    pose.rightKnee = 0.24;
    pose.leftShoulder = { x: -0.78 - 0.18 * lunge, y: 0.15, z: 0.18 };
    pose.leftElbow = -0.45;
    pose.rightShoulder = { x: -0.64 - 0.12 * lunge, y: -0.22, z: -0.14 };
    pose.rightElbow = -0.62;
    pose.batPitch = -0.12;
    return pose;
  }

  if (shot === 'pull' || shot === 'hook') {
    const isHook = shot === 'hook';
    pose.rootOffset = { x: -0.22 * lunge, y: -0.08, z: 0.36 * lunge };
    pose.rootYaw = Math.PI * 0.5 + 0.65 * lunge;
    pose.spine = { x: isHook ? -0.12 * lunge : 0.18, y: -0.75 * swing, z: 0.12 * lunge };
    pose.head = { x: -0.08, y: 0.52 - 0.3 * swing, z: 0 };
    pose.leftShoulder = { x: -1.18 - (isHook ? 0.35 : 0.12), y: -0.55 * swing, z: 0.65 };
    pose.leftElbow = -0.48;
    pose.rightShoulder = { x: -1.25 - (isHook ? 0.32 : 0.1), y: -0.48 * swing, z: -0.55 };
    pose.rightElbow = -0.55;
    pose.leftHip = { x: -0.35, y: 0.18, z: 0.24 };
    pose.leftKnee = 0.55;
    pose.rightHip = { x: -0.1, y: -0.12, z: -0.24 };
    pose.rightKnee = 0.38;
    pose.batPitch = -1.35 * (isHook ? 1.1 : 0.92);
    pose.batYaw = -0.95 * swing;
    return pose;
  }

  if (shot === 'cut') {
    pose.rootOffset = { x: 0.26 * lunge, y: -0.09, z: 0.42 * lunge };
    pose.rootYaw = Math.PI * 0.5 - 0.22 * swing;
    pose.spine = { x: 0.28, y: 0.52 * swing, z: -0.12 * lunge };
    pose.leftShoulder = { x: -0.92, y: 0.62 * swing, z: 0.48 };
    pose.rightShoulder = { x: -0.88, y: 0.55 * swing, z: -0.45 };
    pose.leftElbow = -0.45;
    pose.rightElbow = -0.55;
    pose.rightHip = { x: -0.52 * lunge, y: -0.15, z: -0.2 };
    pose.rightKnee = 0.72 * lunge;
    pose.batPitch = -1.1;
    pose.batYaw = 0.85 * swing;
    return pose;
  }

  if (shot === 'sweep') {
    pose.rootOffset = { x: -0.24 * lunge, y: -0.32 * lunge, z: -0.45 * lunge };
    pose.rootYaw = Math.PI * 0.5 + 0.52 * lunge;
    pose.spine = { x: 0.48 * lunge, y: -0.6 * swing, z: 0.1 };
    pose.leftHip = { x: -1.15 * lunge, y: 0.1, z: 0.2 };
    pose.leftKnee = 1.45 * lunge;
    pose.rightHip = { x: 0.2 * lunge, y: 0, z: -0.12 };
    pose.rightKnee = 1.25 * lunge;
    pose.leftShoulder = { x: -0.85, y: -0.65 * swing, z: 0.5 };
    pose.rightShoulder = { x: -0.8, y: -0.55 * swing, z: -0.4 };
    pose.batPitch = -1.25;
    pose.batYaw = -0.78 * swing;
    return pose;
  }

  if (shot === 'back_foot_punch') {
    pose.rootOffset = { x: 0.1 * lunge, y: -0.04, z: 0.38 * lunge };
    pose.spine = { x: 0.18, y: 0.15 - 0.32 * swing, z: 0 };
    pose.rightHip = { x: -0.4 * lunge, y: -0.05, z: -0.18 };
    pose.rightKnee = 0.58 * lunge;
    pose.leftShoulder = { x: -0.68 - 0.72 * swing, y: 0.25, z: 0.18 };
    pose.rightShoulder = { x: -0.58 - 0.78 * swing, y: -0.22, z: -0.18 };
    pose.leftElbow = -0.42;
    pose.rightElbow = -0.52;
    pose.batPitch = -0.42 * swing;
    return pose;
  }

  // Front-foot drives (straight, cover, on_drive, lofted_drive)
  const isLoft = shot === 'lofted_drive';
  const sideStep = shot === 'cover_drive' ? 0.24 : shot === 'on_drive' ? -0.22 : 0;
  const finishElev = isLoft ? 1.55 : 1.15;

  pose.rootOffset = { x: sideStep * lunge, y: -0.11 * lunge, z: -0.66 * lunge };
  pose.rootYaw =
    Math.PI * 0.5 +
    (shot === 'on_drive' ? 0.32 : shot === 'cover_drive' ? -0.26 : 0) * lunge;
  pose.spine = { x: 0.36 - (isLoft ? 0.18 * Math.max(0, swing) : 0), y: -0.28 * swing, z: -0.06 };
  pose.head = { x: 0.08, y: 0.85, z: 0 };
  pose.leftHip = { x: -0.78 * lunge, y: 0.08, z: 0.15 };
  pose.leftKnee = 0.92 * lunge;
  pose.rightHip = { x: 0.42 * lunge, y: -0.1, z: -0.15 };
  pose.rightKnee = 0.16;

  const armSwing = -0.78 - finishElev * swing;
  pose.leftShoulder = { x: armSwing, y: 0.22, z: 0.24 - 0.1 * swing };
  pose.leftElbow = -0.28 - Math.max(0, -swing) * 0.45;
  pose.rightShoulder = { x: armSwing + 0.12, y: -0.2, z: -0.18 };
  pose.rightElbow = -0.45 - Math.max(0, -swing) * 0.55;
  pose.batPitch = 0.35 - 1.18 * swing * (isLoft ? 1.15 : 0.92);
  pose.batYaw = (shot === 'cover_drive' ? 0.28 : shot === 'on_drive' ? -0.28 : 0) * swing;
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

/**
 * Athletic wicketkeeper crouch stance facing -Z toward bowler.
 */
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

/**
 * Dynamic athletic fielder animation for ready, sprint, dive, slide, catch, and throw.
 */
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

/**
 * Calm umpire standing pose with optional raised finger / six arms!
 */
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
