import type { Vec3 } from '../../types/cricket';

export function vec3(x = 0, y = 0, z = 0): Vec3 {
  return { x, y, z };
}

export function cloneVec3(v: Vec3): Vec3 {
  return { x: v.x, y: v.y, z: v.z };
}

export function addVec3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function subVec3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function scaleVec3(v: Vec3, s: number): Vec3 {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

export function dotVec3(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function crossVec3(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function lengthSqVec3(v: Vec3): number {
  return v.x * v.x + v.y * v.y + v.z * v.z;
}

export function lengthVec3(v: Vec3): number {
  return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}

export function normalizeVec3(v: Vec3): Vec3 {
  const len = lengthVec3(v);
  if (len < 1e-8) return { x: 0, y: 0, z: 0 };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function kmhToMs(kmh: number): number {
  return kmh / 3.6;
}

export function msToKmh(ms: number): number {
  return ms * 3.6;
}

export function rpmToRadSec(rpm: number): number {
  return (rpm * Math.PI * 2) / 60;
}

/**
 * Checks whether (x, z) lies inside the elliptical cricket boundary.
 */
export function isOutsideBoundary(x: number, z: number, rx: number, rz: number): boolean {
  const nx = x / rx;
  const nz = z / rz;
  return nx * nx + nz * nz >= 1.0;
}

/**
 * Distance from the center of the ground in the horizontal plane.
 */
export function horizontalDistance(x: number, z: number): number {
  return Math.sqrt(x * x + z * z);
}

/**
 * Closest point on vertical segment [(sx, 0, sz), (sx, h, sz)] to point P,
 * plus exact distance squared. Used for continuous stump collision.
 */
export function distancePointToSegment(
  p: Vec3,
  a: Vec3,
  b: Vec3,
): { distSq: number; closest: Vec3; t: number } {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const apx = p.x - a.x;
  const apy = p.y - a.y;
  const apz = p.z - a.z;
  const abLenSq = abx * abx + aby * aby + abz * abz;
  const t = abLenSq > 1e-10 ? clamp((apx * abx + apy * aby + apz * abz) / abLenSq, 0, 1) : 0;
  const closest = {
    x: a.x + abx * t,
    y: a.y + aby * t,
    z: a.z + abz * t,
  };
  const dx = p.x - closest.x;
  const dy = p.y - closest.y;
  const dz = p.z - closest.z;
  return { distSq: dx * dx + dy * dy + dz * dz, closest, t };
}
