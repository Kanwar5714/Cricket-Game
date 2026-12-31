import type { CameraMode, ShotDirection, ShotModifier, ShotSpec, ShotType } from '../../types/cricket';

/**
 * Full Stage 1 shot catalog with ICC-inspired biomechanics, optimal pitch zones,
 * swing speeds, elevation profiles, and keyboard bindings.
 *
 * Direction angles (radians around Y from straight down the ground `-Z`):
 *   0.00 = straight past bowler (-Z)
 *  +0.65 = extra cover / cover (+X, -Z)
 *  +1.55 = square point (+X)
 *  -0.65 = mid-on / mid-wicket (-X, -Z)
 *  -1.45 = square leg (-X)
 */
export const SHOT_CATALOG: Record<ShotType, ShotSpec> = {
  leave: {
    type: 'leave',
    label: 'Leave',
    shortLabel: 'Leave',
    hotkey: '0',
    category: 'defense',
    baseDirectionRad: 0,
    baseElevationDeg: 0,
    footworkOffset: { x: 0.08, y: 0, z: -0.35 },
    swingSpeed: 0,
    windowSec: 0,
    powerMultiplier: 0,
    idealLengthMinZ: -6,
    idealLengthMaxZ: 9,
    idealLineMinX: -1.5,
    idealLineMaxX: 1.5,
  },
  defensive: {
    type: 'defensive',
    label: 'Forward Defense',
    shortLabel: 'Defend',
    hotkey: '1',
    category: 'defense',
    baseDirectionRad: 0.12,
    baseElevationDeg: -4,
    footworkOffset: { x: 0.0, y: 0, z: -0.62 },
    swingSpeed: 8.5,
    windowSec: 0.24,
    powerMultiplier: 0.35,
    idealLengthMinZ: -1.5,
    idealLengthMaxZ: 8.5,
    idealLineMinX: -0.45,
    idealLineMaxX: 0.55,
  },
  straight_drive: {
    type: 'straight_drive',
    label: 'Straight Drive',
    shortLabel: 'Straight',
    hotkey: '2',
    category: 'front',
    baseDirectionRad: 0.04,
    baseElevationDeg: 5,
    footworkOffset: { x: -0.05, y: 0, z: -0.78 },
    swingSpeed: 28.5,
    windowSec: 0.2,
    powerMultiplier: 1.02,
    idealLengthMinZ: 1.5,
    idealLengthMaxZ: 8.3,
    idealLineMinX: -0.25,
    idealLineMaxX: 0.32,
  },
  cover_drive: {
    type: 'cover_drive',
    label: 'Cover Drive',
    shortLabel: 'Cover',
    hotkey: '3',
    category: 'front',
    baseDirectionRad: 0.68,
    baseElevationDeg: 5,
    footworkOffset: { x: 0.28, y: 0, z: -0.76 },
    swingSpeed: 29.0,
    windowSec: 0.2,
    powerMultiplier: 1.05,
    idealLengthMinZ: 1.4,
    idealLengthMaxZ: 8.2,
    idealLineMinX: 0.05,
    idealLineMaxX: 0.78,
  },
  on_drive: {
    type: 'on_drive',
    label: 'On Drive / Flick',
    shortLabel: 'On Drive',
    hotkey: '4',
    category: 'front',
    baseDirectionRad: -0.68,
    baseElevationDeg: 5.5,
    footworkOffset: { x: -0.24, y: 0, z: -0.72 },
    swingSpeed: 28.0,
    windowSec: 0.2,
    powerMultiplier: 1.02,
    idealLengthMinZ: 1.6,
    idealLengthMaxZ: 8.3,
    idealLineMinX: -0.65,
    idealLineMaxX: 0.14,
  },
  back_foot_punch: {
    type: 'back_foot_punch',
    label: 'Back-Foot Punch',
    shortLabel: 'Back Foot',
    hotkey: '5',
    category: 'back',
    baseDirectionRad: 0.42,
    baseElevationDeg: 7,
    footworkOffset: { x: 0.14, y: 0, z: 0.44 },
    swingSpeed: 26.5,
    windowSec: 0.21,
    powerMultiplier: 0.96,
    idealLengthMinZ: -2.2,
    idealLengthMaxZ: 3.6,
    idealLineMinX: -0.18,
    idealLineMaxX: 0.58,
  },
  cut: {
    type: 'cut',
    label: 'Square Cut',
    shortLabel: 'Cut',
    hotkey: '6',
    category: 'back',
    baseDirectionRad: 1.38,
    baseElevationDeg: 6.5,
    footworkOffset: { x: 0.34, y: 0, z: 0.48 },
    swingSpeed: 29.5,
    windowSec: 0.19,
    powerMultiplier: 1.06,
    idealLengthMinZ: -2.8,
    idealLengthMaxZ: 2.8,
    idealLineMinX: 0.16,
    idealLineMaxX: 0.95,
  },
  pull: {
    type: 'pull',
    label: 'Pull Shot',
    shortLabel: 'Pull',
    hotkey: '7',
    category: 'back',
    baseDirectionRad: -1.18,
    baseElevationDeg: 11,
    footworkOffset: { x: -0.26, y: 0, z: 0.42 },
    swingSpeed: 31.0,
    windowSec: 0.2,
    powerMultiplier: 1.12,
    idealLengthMinZ: -3.5,
    idealLengthMaxZ: 2.4,
    idealLineMinX: -0.75,
    idealLineMaxX: 0.34,
  },
  hook: {
    type: 'hook',
    label: 'Hook Shot',
    shortLabel: 'Hook',
    hotkey: '8',
    category: 'loft',
    baseDirectionRad: -1.48,
    baseElevationDeg: 28,
    footworkOffset: { x: -0.32, y: 0, z: 0.5 },
    swingSpeed: 32.0,
    windowSec: 0.19,
    powerMultiplier: 1.18,
    idealLengthMinZ: -4.5,
    idealLengthMaxZ: 0.8,
    idealLineMinX: -0.75,
    idealLineMaxX: 0.28,
  },
  sweep: {
    type: 'sweep',
    label: 'Sweep Shot',
    shortLabel: 'Sweep',
    hotkey: '9',
    category: 'front',
    baseDirectionRad: -1.35,
    baseElevationDeg: 12,
    footworkOffset: { x: -0.3, y: -0.18, z: -0.58 },
    swingSpeed: 28.0,
    windowSec: 0.21,
    powerMultiplier: 1.05,
    idealLengthMinZ: 2.2,
    idealLengthMaxZ: 7.4,
    idealLineMinX: -0.68,
    idealLineMaxX: 0.32,
  },
  lofted_drive: {
    type: 'lofted_drive',
    label: 'Lofted Drive',
    shortLabel: 'Loft / Six',
    hotkey: 'E',
    category: 'loft',
    baseDirectionRad: 0.12,
    baseElevationDeg: 29,
    footworkOffset: { x: 0.0, y: 0, z: -0.85 },
    swingSpeed: 34.5,
    windowSec: 0.18,
    powerMultiplier: 1.26,
    idealLengthMinZ: 1.2,
    idealLengthMaxZ: 8.1,
    idealLineMinX: -0.42,
    idealLineMaxX: 0.58,
  },
  back_foot_defensive: {
    type: 'back_foot_defensive',
    label: 'Back-Foot Defense',
    shortLabel: 'BF Defend',
    hotkey: '1',
    category: 'defense',
    baseDirectionRad: 0.08,
    baseElevationDeg: -2,
    footworkOffset: { x: 0.06, y: 0, z: 0.36 },
    swingSpeed: 8.2,
    windowSec: 0.24,
    powerMultiplier: 0.36,
    idealLengthMinZ: -2.8,
    idealLengthMaxZ: 4.5,
    idealLineMinX: -0.45,
    idealLineMaxX: 0.55,
  },
  lofted_straight_drive: {
    type: 'lofted_straight_drive',
    label: 'Lofted Straight Drive',
    shortLabel: 'Loft Straight',
    hotkey: 'E',
    category: 'loft',
    baseDirectionRad: 0.02,
    baseElevationDeg: 29,
    footworkOffset: { x: -0.04, y: 0, z: -0.78 },
    swingSpeed: 34.5,
    windowSec: 0.19,
    powerMultiplier: 1.26,
    idealLengthMinZ: 1.5,
    idealLengthMaxZ: 8.3,
    idealLineMinX: -0.32,
    idealLineMaxX: 0.38,
  },
  lofted_cover_drive: {
    type: 'lofted_cover_drive',
    label: 'Lofted Cover Drive',
    shortLabel: 'Loft Cover',
    hotkey: 'E',
    category: 'loft',
    baseDirectionRad: 0.72,
    baseElevationDeg: 28,
    footworkOffset: { x: 0.28, y: 0, z: -0.72 },
    swingSpeed: 33.8,
    windowSec: 0.19,
    powerMultiplier: 1.24,
    idealLengthMinZ: 1.4,
    idealLengthMaxZ: 8.2,
    idealLineMinX: 0.02,
    idealLineMaxX: 0.85,
  },
  late_cut: {
    type: 'late_cut',
    label: 'Late Cut',
    shortLabel: 'Late Cut',
    hotkey: '6',
    category: 'back',
    baseDirectionRad: 1.92,
    baseElevationDeg: 4,
    footworkOffset: { x: 0.3, y: 0, z: 0.44 },
    swingSpeed: 24.5,
    windowSec: 0.2,
    powerMultiplier: 0.92,
    idealLengthMinZ: -2.2,
    idealLengthMaxZ: 4.0,
    idealLineMinX: 0.18,
    idealLineMaxX: 0.96,
  },
  reverse_sweep: {
    type: 'reverse_sweep',
    label: 'Reverse Sweep',
    shortLabel: 'Rev Sweep',
    hotkey: '9',
    category: 'front',
    baseDirectionRad: 1.55,
    baseElevationDeg: 9,
    footworkOffset: { x: 0.24, y: -0.18, z: -0.54 },
    swingSpeed: 27.5,
    windowSec: 0.2,
    powerMultiplier: 1.02,
    idealLengthMinZ: 2.0,
    idealLengthMaxZ: 7.5,
    idealLineMinX: -0.2,
    idealLineMaxX: 0.72,
  },
  paddle_sweep: {
    type: 'paddle_sweep',
    label: 'Paddle Sweep',
    shortLabel: 'Paddle',
    hotkey: '9',
    category: 'front',
    baseDirectionRad: -2.05,
    baseElevationDeg: 11,
    footworkOffset: { x: -0.26, y: -0.22, z: -0.48 },
    swingSpeed: 23.0,
    windowSec: 0.21,
    powerMultiplier: 0.88,
    idealLengthMinZ: 2.4,
    idealLengthMaxZ: 7.8,
    idealLineMinX: -0.68,
    idealLineMaxX: 0.22,
  },
  flick: {
    type: 'flick',
    label: 'Wristy Flick',
    shortLabel: 'Flick',
    hotkey: '4',
    category: 'front',
    baseDirectionRad: -0.95,
    baseElevationDeg: 6.5,
    footworkOffset: { x: -0.18, y: 0, z: -0.6 },
    swingSpeed: 27.8,
    windowSec: 0.21,
    powerMultiplier: 1.02,
    idealLengthMinZ: 2.2,
    idealLengthMaxZ: 8.4,
    idealLineMinX: -0.55,
    idealLineMaxX: 0.22,
  },
  leg_glance: {
    type: 'leg_glance',
    label: 'Leg Glance',
    shortLabel: 'Glance',
    hotkey: '4',
    category: 'front',
    baseDirectionRad: -1.85,
    baseElevationDeg: 3,
    footworkOffset: { x: -0.16, y: 0, z: -0.46 },
    swingSpeed: 23.5,
    windowSec: 0.21,
    powerMultiplier: 0.9,
    idealLengthMinZ: 2.0,
    idealLengthMaxZ: 8.2,
    idealLineMinX: -0.62,
    idealLineMaxX: 0.1,
  },
};

export const PLAYABLE_SHOT_ORDER: ShotType[] = [
  'defensive',
  'straight_drive',
  'cover_drive',
  'on_drive',
  'back_foot_punch',
  'cut',
  'pull',
  'sweep',
  'hook',
  'lofted_drive',
];

/**
 * Maps an aim vector (left/right arrow or A/D) + chosen shot to a subtle
 * directional offset so players can thread gaps manually.
 */
export function computeAimOffsetRad(aimInput: number): number {
  return Math.max(-0.42, Math.min(0.42, aimInput * 0.42));
}

export interface ResolvedDirectionalShot {
  shotType: ShotType;
  spec: ShotSpec;
  directionRad: number; // around Y from straight (-Z): + = off-side (+X), - = leg-side (-X)
  modifier: ShotModifier;
  label: string;
}

/**
 * Resolves Arrow-key directional batting input + Z (lofted) / X (grounded) modifier
 * into a concrete shot specification and exact exit direction angle.
 *
 * Camera-aware sign convention so LEFT always sends the ball toward the LEFT side
 * of the player's screen and RIGHT sends it toward the RIGHT side:
 *   - Broadcast / Bowler cam (looking +Z): screen-left = +X (off-side), screen-right = -X (leg-side)
 *   - Batsman cam (looking -Z): screen-left = -X (leg-side), screen-right = +X (off-side)
 */
export function resolveDirectionalShot(
  direction: ShotDirection,
  modifier: ShotModifier,
  cameraMode: CameraMode = 'broadcast',
): ResolvedDirectionalShot {
  // Determine whether screen-left is off-side (+X) or leg-side (-X)
  const isBatsmanPerspective = cameraMode === 'batsman';
  const leftIsOffSide = !isBatsmanPerspective;

  const modPrefix =
    modifier === 'lofted' ? 'Lofted ' : modifier === 'grounded' ? 'Grounded ' : '';

  if (direction === 'up') {
    const shotType: ShotType = modifier === 'lofted' ? 'lofted_drive' : 'straight_drive';
    return {
      shotType,
      spec: SHOT_CATALOG[shotType],
      directionRad: 0.0,
      modifier,
      label: `${modPrefix}Straight Drive`,
    };
  }

  if (direction === 'down') {
    if (modifier === 'grounded') {
      return {
        shotType: 'defensive',
        spec: SHOT_CATALOG.defensive,
        directionRad: 0.06,
        modifier,
        label: 'Grounded Back-Foot Defense',
      };
    }
    if (modifier === 'lofted') {
      return {
        shotType: 'back_foot_punch',
        spec: SHOT_CATALOG.back_foot_punch,
        directionRad: 0.14,
        modifier,
        label: 'Lofted Back-Foot Shot',
      };
    }
    return {
      shotType: 'back_foot_punch',
      spec: SHOT_CATALOG.back_foot_punch,
      directionRad: 0.18,
      modifier,
      label: 'Back-Foot Shot',
    };
  }

  // LEFT or RIGHT directional shots
  const hittingOffSide = direction === 'left' ? leftIsOffSide : !leftIsOffSide;
  const sideLabel = direction === 'left' ? 'Left' : 'Right';

  if (hittingOffSide) {
    // Off-side (+X): Cover Drive / Lofted Cover
    return {
      shotType: 'cover_drive',
      spec: SHOT_CATALOG.cover_drive,
      directionRad: 0.88, // crisp cover / extra-cover gap (+X, -Z)
      modifier,
      label: `${modPrefix}${sideLabel} Cover Drive`,
    };
  } else {
    // Leg-side (-X): On-Drive / Mid-wicket / Pull
    return {
      shotType: 'on_drive',
      spec: SHOT_CATALOG.on_drive,
      directionRad: -0.92, // crisp mid-wicket / on-drive gap (-X, -Z)
      modifier,
      label: `${modPrefix}${sideLabel} Leg Drive`,
    };
  }
}
