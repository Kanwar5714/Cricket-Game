export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type GameScreen = 'intro' | 'menu' | 'match';
export type GameMode = 'match' | 'nets';
export type WeatherType = 'sunny' | 'cloudy' | 'overcast' | 'evening' | 'night';
export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';
export type PitchType = 'green' | 'bouncy' | 'dry' | 'flat';
export type CameraMode =
  | 'broadcast'
  | 'batsman'
  | 'side'
  | 'bowler'
  | 'follow'
  | 'orbit';

export type DeliveryKind =
  | 'fast'
  | 'yorker'
  | 'bouncer'
  | 'inswing'
  | 'outswing'
  | 'slower'
  | 'offspin'
  | 'legspin'
  | 'googly';

export type BowlerArchetype = 'fast' | 'spin';

export type ShotType =
  | 'leave'
  | 'defensive'
  | 'straight_drive'
  | 'cover_drive'
  | 'on_drive'
  | 'back_foot_punch'
  | 'cut'
  | 'pull'
  | 'hook'
  | 'sweep'
  | 'lofted_drive';

export type TimingQuality =
  | 'perfect'
  | 'good'
  | 'early'
  | 'late'
  | 'edge'
  | 'missed';

export type BallPhase =
  | 'ready'
  | 'runup'
  | 'in_flight'
  | 'bounced'
  | 'hit'
  | 'dead';

export type DeliveryOutcome =
  | 'none'
  | 'dot'
  | 'runs_1'
  | 'runs_2'
  | 'runs_3'
  | 'four'
  | 'six'
  | 'bowled'
  | 'caught'
  | 'wide';

export type Handedness = 'right' | 'left';

export interface PlayerProfile {
  id: string;
  name: string;
  shortName: string;
  jerseyNumber: number;
  role: 'batsman' | 'bowler' | 'allrounder' | 'keeper';
  battingHand: Handedness;
  bowlingStyle: BowlerArchetype;
  skinTone: string;
  hairColor: string;
  battingRating: number; // 0-100
  bowlingRating: number; // 0-100
  powerRating: number; // 0-100
  timingRating: number; // 0-100
}

export interface TeamProfile {
  id: string;
  name: string;
  code: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  capColor: string;
  players: PlayerProfile[];
}

export interface PitchProfile {
  id: PitchType;
  label: string;
  description: string;
  restitution: number; // Vertical bounce restitution (0.45 - 0.72)
  friction: number; // Horizontal speed damping on bounce
  seamFactor: number; // Lateral seam kick multiplier
  spinGrip: number; // Spin angular velocity -> lateral velocity conversion
  color: string;
  wearColor: string;
  grassTint: string;
}

export interface DeliverySpec {
  id: number;
  kind: DeliveryKind;
  label: string;
  archetype: BowlerArchetype;
  speedKmh: number;
  releasePos: Vec3;
  targetPos: Vec3; // Intended pitch bounce coordinate (x, 0, z)
  swingAccel: number; // Lateral m/s^2 in air (+X = away from RHB? controlled explicitly)
  reverseSwing: boolean;
  seamKick: number; // Lateral impulse multiplier on bounce
  spinRpm: number; // + = off-break (into RHB, toward -X after bounce), - = leg-break (toward +X)
  topSpinRpm: number; // + = dips & bounces steeper
  releaseVelocity: Vec3;
}

export interface ShotSpec {
  type: ShotType;
  label: string;
  shortLabel: string;
  hotkey: string;
  category: 'defense' | 'front' | 'back' | 'loft';
  /** Ideal direction angle in radians around Y from straight (-Z). + = off-side (+X), - = leg-side (-X). */
  baseDirectionRad: number;
  /** Target elevation angle in degrees */
  baseElevationDeg: number;
  /** Ideal footwork offset relative to crease */
  footworkOffset: Vec3;
  /** Bat swing speed in m/s */
  swingSpeed: number;
  /** Duration of active hit window in seconds */
  windowSec: number;
  /** Power multiplier */
  powerMultiplier: number;
  /** Optimal bounce length z-range for this shot */
  idealLengthMinZ: number;
  idealLengthMaxZ: number;
  /** Optimal line x-range for this shot */
  idealLineMinX: number;
  idealLineMaxX: number;
}

export interface StumpRigidState {
  id: string;
  position: Vec3;
  basePosition: Vec3;
  velocity: Vec3;
  rotation: Vec3;
  angularVelocity: Vec3;
  isDislodged: boolean;
  isBail: boolean;
}

export interface BallSimulationState {
  position: Vec3;
  velocity: Vec3;
  spin: Vec3; // rad/s (y = sidespin, x = topspin/backspin, z = rifle/gyro spin)
  orientation: Vec3; // visual rotation euler
  phase: BallPhase;
  elapsed: number;
  hasBounced: boolean;
  bouncePoint: Vec3 | null;
  bounceCount: number;
  wasHit: boolean;
  hitPoint: Vec3 | null;
  exitSpeedKmh: number;
  hitStumps: boolean;
  stumpHitPoint: Vec3 | null;
  landingPrediction: Vec3 | null;
  maxHeight: number;
  distanceFromCenter: number;
  trail: Vec3[];
  outcome: DeliveryOutcome;
  runsScored: number;
  timingQuality: TimingQuality | null;
  timingErrorMs: number | null;
  shotPlayed: ShotType | null;
  deadTimer: number;
  commentary: string;
}

export interface BallLogEntry {
  id: number;
  overBall: string;
  deliveryLabel: string;
  speedKmh: number;
  shotLabel: string;
  timing: TimingQuality | null;
  runs: number;
  outcome: DeliveryOutcome;
  exitSpeedKmh: number;
  hitPoint: Vec3 | null;
  landingPoint: Vec3 | null;
  bouncePoint: Vec3 | null;
  commentary: string;
}

export interface BatterStats {
  playerId: string;
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  isOut: boolean;
  dismissal: string;
}

export interface BowlerStats {
  playerId: string;
  name: string;
  balls: number;
  runsConceded: number;
  wickets: number;
}
