import { FIELD } from './constants';
import type {
  BowlerArchetype,
  FieldFormationId,
  FieldPositionId,
  FielderAttributes,
  FielderPlacement,
  FielderRole,
  Vec3,
} from '../types/cricket';

/**
 * ICC coordinate convention reminder:
 *   +Z = Striker end (stumps z = +10.06, popping crease z = +8.84)
 *   -Z = Bowler end (stumps z = -10.06, straight down ground)
 *   +X = Right-Handed Batsman off-side (slips, point, cover, extra cover, long-off)
 *   -X = Right-Handed Batsman leg-side (mid-on, square leg, fine leg, long-on)
 */
export const FIELD_POSITION_CATALOG: Record<
  FieldPositionId,
  { label: string; role: FielderRole; x: number; z: number }
> = {
  slip: { label: 'First Slip', role: 'slip', x: 3.1, z: 14.6 },
  gully: { label: 'Gully', role: 'close', x: 7.4, z: 12.1 },
  point: { label: 'Point', role: 'inner', x: 20.5, z: 8.6 },
  cover: { label: 'Cover', role: 'inner', x: 20.2, z: -2.2 },
  extra_cover: { label: 'Extra Cover', role: 'inner', x: 16.5, z: -13.2 },
  mid_off: { label: 'Mid-Off', role: 'inner', x: 8.4, z: -18.5 },
  mid_on: { label: 'Mid-On', role: 'inner', x: -8.6, z: -18.5 },
  square_leg: { label: 'Square Leg', role: 'inner', x: -20.5, z: 8.2 },
  fine_leg: { label: 'Fine Leg', role: 'boundary', x: -24.5, z: 36.5 },
  third_man: { label: 'Third Man', role: 'boundary', x: 26.0, z: 38.0 },
  deep_cover: { label: 'Deep Cover', role: 'boundary', x: 52.0, z: -6.5 },
  long_off: { label: 'Long-Off', role: 'boundary', x: 22.0, z: -58.5 },
  long_on: { label: 'Long-On', role: 'boundary', x: -22.5, z: -58.5 },
  deep_midwicket: { label: 'Deep Midwicket', role: 'boundary', x: -50.5, z: -16.5 },
  deep_square_leg: { label: 'Deep Square Leg', role: 'boundary', x: -54.0, z: 12.5 },
};

export interface FormationSpec {
  id: FieldFormationId;
  label: string;
  description: string;
  positions: FieldPositionId[]; // Always exactly 9 outfielders (+ bowler + keeper = 11)
}

export const FIELD_FORMATIONS: Record<FieldFormationId, FormationSpec> = {
  balanced: {
    id: 'balanced',
    label: 'Balanced',
    description: 'Standard ring with slip & 3 boundary protectors covering both sides.',
    positions: [
      'slip',
      'point',
      'cover',
      'mid_off',
      'mid_on',
      'square_leg',
      'deep_cover',
      'long_on',
      'deep_square_leg',
    ],
  },
  attacking: {
    id: 'attacking',
    label: 'Attacking',
    description: 'Slip & gully catching cordon with tight inner ring to hunt edges.',
    positions: [
      'slip',
      'gully',
      'point',
      'cover',
      'extra_cover',
      'mid_off',
      'mid_on',
      'square_leg',
      'fine_leg',
    ],
  },
  defensive: {
    id: 'defensive',
    label: 'Defensive',
    description: 'Spread boundary wall stopping fours & sixes straight and square.',
    positions: [
      'point',
      'extra_cover',
      'mid_off',
      'mid_on',
      'deep_cover',
      'long_off',
      'long_on',
      'deep_midwicket',
      'deep_square_leg',
    ],
  },
  powerplay: {
    id: 'powerplay',
    label: 'Powerplay',
    description: 'Only 2 fielders outside the 30-yard circle with catching slip.',
    positions: [
      'slip',
      'point',
      'cover',
      'extra_cover',
      'mid_off',
      'mid_on',
      'square_leg',
      'fine_leg',
      'third_man',
    ],
  },
  death: {
    id: 'death',
    label: 'Death Overs',
    description: '5 deep rope sweepers maximizing aerial catch & boundary defense.',
    positions: [
      'point',
      'cover',
      'mid_off',
      'mid_on',
      'deep_cover',
      'long_off',
      'long_on',
      'deep_midwicket',
      'deep_square_leg',
    ],
  },
};

export const FORMATION_LIST: FormationSpec[] = [
  FIELD_FORMATIONS.balanced,
  FIELD_FORMATIONS.attacking,
  FIELD_FORMATIONS.defensive,
  FIELD_FORMATIONS.powerplay,
  FIELD_FORMATIONS.death,
];

const FIELDER_ROSTER: {
  id: string;
  name: string;
  skinTone: string;
  hairColor: string;
  attributes: FielderAttributes;
}[] = [
  {
    id: 'fld-1',
    name: 'J. Mercer',
    skinTone: '#e2b290',
    hairColor: '#3a2618',
    attributes: {
      reactionDelaySec: 0.14,
      sprintSpeed: 8.2,
      acceleration: 17.5,
      throwingSpeed: 31,
      throwingAccuracy: 88,
      catchingAbility: 92,
      fieldingSkill: 90,
      awareness: 91,
    },
  },
  {
    id: 'fld-2',
    name: 'S. Patel',
    skinTone: '#a8724e',
    hairColor: '#16110e',
    attributes: {
      reactionDelaySec: 0.16,
      sprintSpeed: 8.5,
      acceleration: 18.5,
      throwingSpeed: 32,
      throwingAccuracy: 85,
      catchingAbility: 86,
      fieldingSkill: 92,
      awareness: 87,
    },
  },
  {
    id: 'fld-3',
    name: 'T. Brennan',
    skinTone: '#dfaa86',
    hairColor: '#5c3c24',
    attributes: {
      reactionDelaySec: 0.19,
      sprintSpeed: 8.1,
      acceleration: 16.5,
      throwingSpeed: 30,
      throwingAccuracy: 82,
      catchingAbility: 84,
      fieldingSkill: 85,
      awareness: 82,
    },
  },
  {
    id: 'fld-4',
    name: 'M. Hayes',
    skinTone: '#d39e79',
    hairColor: '#241812',
    attributes: {
      reactionDelaySec: 0.21,
      sprintSpeed: 7.9,
      acceleration: 15.8,
      throwingSpeed: 29,
      throwingAccuracy: 80,
      catchingAbility: 82,
      fieldingSkill: 83,
      awareness: 80,
    },
  },
  {
    id: 'fld-5',
    name: 'K. Okafor',
    skinTone: '#7c5136',
    hairColor: '#120e0b',
    attributes: {
      reactionDelaySec: 0.17,
      sprintSpeed: 8.6,
      acceleration: 18.8,
      throwingSpeed: 33.5,
      throwingAccuracy: 89,
      catchingAbility: 88,
      fieldingSkill: 89,
      awareness: 85,
    },
  },
  {
    id: 'fld-6',
    name: 'D. Walsh',
    skinTone: '#e6bc9d',
    hairColor: '#664526',
    attributes: {
      reactionDelaySec: 0.22,
      sprintSpeed: 7.7,
      acceleration: 15.0,
      throwingSpeed: 28,
      throwingAccuracy: 79,
      catchingAbility: 80,
      fieldingSkill: 79,
      awareness: 78,
    },
  },
  {
    id: 'fld-7',
    name: 'R. Verma',
    skinTone: '#b27a54',
    hairColor: '#1b1410',
    attributes: {
      reactionDelaySec: 0.18,
      sprintSpeed: 8.3,
      acceleration: 17.2,
      throwingSpeed: 31.5,
      throwingAccuracy: 86,
      catchingAbility: 85,
      fieldingSkill: 87,
      awareness: 86,
    },
  },
  {
    id: 'fld-8',
    name: 'L. Ford',
    skinTone: '#dfa983',
    hairColor: '#48311e',
    attributes: {
      reactionDelaySec: 0.2,
      sprintSpeed: 8.4,
      acceleration: 17.8,
      throwingSpeed: 32.5,
      throwingAccuracy: 84,
      catchingAbility: 83,
      fieldingSkill: 86,
      awareness: 83,
    },
  },
  {
    id: 'fld-9',
    name: 'E. Sato',
    skinTone: '#dfb897',
    hairColor: '#1c1714',
    attributes: {
      reactionDelaySec: 0.16,
      sprintSpeed: 8.5,
      acceleration: 18.2,
      throwingSpeed: 30.5,
      throwingAccuracy: 90,
      catchingAbility: 87,
      fieldingSkill: 91,
      awareness: 89,
    },
  },
];

/**
 * Generates exact 9-fielder placement array from a tactical formation.
 */
export function buildFormationPlacements(formationId: FieldFormationId): FielderPlacement[] {
  const spec = FIELD_FORMATIONS[formationId];
  return spec.positions.map((posId, idx) => {
    const def = FIELD_POSITION_CATALOG[posId];
    const p = FIELDER_ROSTER[idx % FIELDER_ROSTER.length];
    return {
      id: p.id,
      positionId: posId,
      name: p.name,
      label: def.label,
      role: def.role,
      x: def.x,
      z: def.z,
      attributes: p.attributes,
      skinTone: p.skinTone,
      hairColor: p.hairColor,
    };
  });
}

/**
 * Recommends a smart formation dynamically from match state, bowling style, and run rate.
 */
export function recommendFormation(params: {
  runs: number;
  ballsBowled: number;
  maxOvers: number;
  bowlerArchetype: BowlerArchetype;
  recentBoundaryCount: number;
}): FieldFormationId {
  const oversPlayed = params.ballsBowled / 6;
  const runRate = params.ballsBowled > 0 ? (params.runs / params.ballsBowled) * 6 : 0;
  const remainingOvers = Math.max(0, params.maxOvers - oversPlayed);

  if (oversPlayed < 1.0 && params.maxOvers >= 4) {
    return 'powerplay';
  }
  if (remainingOvers <= 1.0 && params.maxOvers >= 2) {
    return 'death';
  }
  if (runRate >= 10.5 || params.recentBoundaryCount >= 2) {
    return 'defensive';
  }
  if (params.bowlerArchetype === 'fast' && runRate < 6.5) {
    return 'attacking';
  }
  return 'balanced';
}

/**
 * Clamps a manually dragged fielder inside the boundary rope & outside the pitch square,
 * and pushes away slightly if too close to another fielder (prevents overlap).
 */
export function clampFielderPosition(
  target: Vec3,
  others: { id: string; x: number; z: number }[],
  movingId: string,
): { x: number; z: number } {
  let x = target.x;
  let z = target.z;

  // Keep inside elliptical boundary rope (-2m buffer)
  const rx = FIELD.BOUNDARY_RADIUS_X - 2.2;
  const rz = FIELD.BOUNDARY_RADIUS_Z - 2.2;
  const norm = Math.sqrt((x / rx) ** 2 + (z / rz) ** 2);
  if (norm > 1) {
    x /= norm;
    z /= norm;
  }

  // Keep off the active 22-yard clay pitch strip
  if (Math.abs(x) < 3.4 && Math.abs(z) < 12.2) {
    x = x >= 0 ? 3.8 : -3.8;
  }

  // Enforce minimum 3.8m separation from other fielders
  for (const o of others) {
    if (o.id === movingId) continue;
    const dx = x - o.x;
    const dz = z - o.z;
    const d = Math.hypot(dx, dz);
    if (d < 3.8) {
      const ang = d > 0.01 ? Math.atan2(dz, dx) : 0;
      x = o.x + Math.cos(ang) * 3.85;
      z = o.z + Math.sin(ang) * 3.85;
    }
  }

  return { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 };
}
