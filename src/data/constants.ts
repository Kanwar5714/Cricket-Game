/**
 * Official ICC-inspired cricket field dimensions (1 unit = 1 meter, Y-up).
 *
 * Coordinate convention:
 *   +Z = Striker / wicketkeeper end (stumps at z = +10.06, popping crease at z = +8.84)
 *   -Z = Bowler / non-striker end (stumps at z = -10.06, popping crease at z = -8.84)
 *   +X = Right-Handed Batsman off-side (left side of bowler's TV broadcast camera)
 *   -X = Right-Handed Batsman leg-side (right side of bowler's TV broadcast camera)
 */

export const FIELD = {
  PITCH_LENGTH: 22.56,
  PITCH_WIDTH: 3.05,
  STUMP_TO_STUMP: 20.12,
  STRIKER_STUMPS_Z: 10.06,
  BOWLER_STUMPS_Z: -10.06,
  STRIKER_CREASE_Z: 8.84,
  BOWLER_CREASE_Z: -8.84,
  RETURN_CREASE_HALF_WIDTH: 1.32,
  INNER_CIRCLE_RADIUS: 27.43, // 30-yard circle
  BOUNDARY_RADIUS_X: 64, // square boundary
  BOUNDARY_RADIUS_Z: 70, // straight boundary
  STADIUM_BOWL_INNER_X: 70,
  STADIUM_BOWL_INNER_Z: 76,
} as const;

export const STUMP_SPEC = {
  HEIGHT: 0.711,
  RADIUS: 0.0185,
  TOTAL_WIDTH: 0.2286,
  OFF_X: 0.0958,
  MIDDLE_X: 0,
  LEG_X: -0.0958,
  BAIL_LENGTH: 0.1095,
  BAIL_RADIUS: 0.012,
  BAIL_Y: 0.722,
} as const;

export const BALL_SPEC = {
  MASS: 0.163, // kg
  RADIUS: 0.036, // m
  AREA: Math.PI * 0.036 * 0.036, // cross-sectional area m^2
} as const;

export const BAT_SPEC = {
  BLADE_WIDTH: 0.108,
  BLADE_LENGTH: 0.56,
  BLADE_DEPTH: 0.042,
  HANDLE_LENGTH: 0.3,
} as const;

export const PHYSICS = {
  GRAVITY: 9.81,
  AIR_DENSITY: 1.225, // kg/m^3 at sea level
  DRAG_COEFFICIENT: 0.42, // dimpled/seamed leather ball
  MAGNUS_COEFFICIENT: 0.26,
  FIXED_DT: 1 / 240, // 240 Hz sub-stepped CCD simulation
  MAX_FRAME_DT: 0.05,
  OUTFIELD_ROLLING_FRICTION: 0.52,
  OUTFIELD_RESTITUTION: 0.38,
  GROUND_STOP_SPEED: 0.45,
} as const;

export const STRIKER_STANCE_POS = {
  x: 0.34,
  y: 0,
  z: 8.75,
} as const;

export const KEEPER_POS = {
  x: 0.18,
  y: 0,
  z: 13.6,
} as const;

export const NON_STRIKER_POS = {
  x: -0.95,
  y: 0,
  z: -8.6,
} as const;

export const UMPIRE_POS = {
  x: 0.0,
  y: 0,
  z: -12.6,
} as const;

export const SQUARE_LEG_UMPIRE_POS = {
  x: -17.5,
  y: 0,
  z: 8.9,
} as const;

export const SPONSOR_BRANDS = [
  { name: 'APEX MOTORS', sub: 'ELECTRIC', bg: '#0c192c', fg: '#f4c430' },
  { name: 'STRATFORD BANK', sub: 'PRIVATE WEALTH', bg: '#0f2e24', fg: '#f5f5f5' },
  { name: 'VELOX TELECOM', sub: 'ULTRA 5G', bg: '#4a0d1c', fg: '#ffffff' },
  { name: 'AURORA WATCHES', sub: 'GENEVA', bg: '#111622', fg: '#d4af37' },
  { name: 'NORTHSTAR AIR', sub: 'FIRST CLASS', bg: '#102542', fg: '#38bdf8' },
  { name: 'HELIOS ENERGY', sub: 'CLEAN GRID', bg: '#163020', fg: '#86efac' },
] as const;
