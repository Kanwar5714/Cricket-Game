import type { PitchProfile, PitchType } from '../types/cricket';

export const PITCH_PROFILES: Record<PitchType, PitchProfile> = {
  green: {
    id: 'green',
    label: 'Green Seamer',
    description: 'Live grass tinge. Extra seam movement and crisp carry for pace bowlers.',
    restitution: 0.61,
    friction: 0.095,
    seamFactor: 1.45,
    spinGrip: 0.72,
    color: '#a99e77',
    wearColor: '#8d835f',
    grassTint: '#5c7c40',
  },
  bouncy: {
    id: 'bouncy',
    label: 'Hard & Bouncy',
    description: 'Baked clay deck with true, steep bounce. Rewards pull and cut shots.',
    restitution: 0.7,
    friction: 0.075,
    seamFactor: 1.05,
    spinGrip: 0.8,
    color: '#c6ae82',
    wearColor: '#a78c5d',
    grassTint: '#7a8a52',
  },
  dry: {
    id: 'dry',
    label: 'Dry Turner',
    description: 'Dusty, cracked surface offering sharp turn and lower, gripping bounce.',
    restitution: 0.52,
    friction: 0.145,
    seamFactor: 0.85,
    spinGrip: 1.55,
    color: '#bfa174',
    wearColor: '#8d6c45',
    grassTint: '#8e8455',
  },
  flat: {
    id: 'flat',
    label: 'Flat Batting Road',
    description: 'Even pace and consistent bounce. Built for strokeplay and big totals.',
    restitution: 0.62,
    friction: 0.085,
    seamFactor: 0.65,
    spinGrip: 0.75,
    color: '#cbb68e',
    wearColor: '#b39a6d',
    grassTint: '#6c8b47',
  },
};

export const PITCH_LIST: PitchProfile[] = [
  PITCH_PROFILES.green,
  PITCH_PROFILES.bouncy,
  PITCH_PROFILES.dry,
  PITCH_PROFILES.flat,
];
