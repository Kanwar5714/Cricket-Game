import type { ShotModifier, ShotType } from '../../types/cricket';
import type { FootworkPlan } from './deliveryReader';

export type BattingAnimState =
  | 'idle'
  | 'ready'
  | 'trigger'
  | 'front_foot_prep'
  | 'back_foot_prep'
  | 'defensive'
  | 'attacking'
  | 'lofted'
  | 'grounded'
  | 'contact'
  | 'follow_through'
  | 'recovery';

export interface BattingFSMRuntime {
  state: BattingAnimState;
  stateTime: number;
  shotType: ShotType;
  modifier: ShotModifier;
  shotProgress: number; // 0..1 across shot execution
  shotDuration: number;
  impactElapsed: number; // >= 0 during contact recoil & bat vibration
  footwork: FootworkPlan | null;
  ballFlightProgress: number; // 0..1 from release -> arrival
  isActiveSwing: boolean;
}

export function createBattingFSM(): BattingFSMRuntime {
  return {
    state: 'idle',
    stateTime: 0,
    shotType: 'straight_drive',
    modifier: 'balanced',
    shotProgress: 0,
    shotDuration: 0.56,
    impactElapsed: -1,
    footwork: null,
    ballFlightProgress: 0,
    isActiveSwing: false,
  };
}

export function transitionFSM(fsm: BattingFSMRuntime, next: BattingAnimState): void {
  if (fsm.state === next) return;
  fsm.state = next;
  fsm.stateTime = 0;
}

/**
 * Called as soon as the bowler begins their run-up: moves batsman into focused READY -> TRIGGER.
 */
export function notifyBowlerRunup(fsm: BattingFSMRuntime, plan: FootworkPlan): void {
  fsm.footwork = plan;
  fsm.shotProgress = 0;
  fsm.impactElapsed = -1;
  fsm.isActiveSwing = false;
  fsm.ballFlightProgress = 0;
  transitionFSM(fsm, 'ready');
}

/**
 * Called on ball release & every frame while delivery travels down the 22 yards.
 * Automatically drives trigger movement -> front/back footwork preparation & backlift
 * BEFORE the player presses the swing button!
 */
export function updateFSMDeliveryFlight(
  fsm: BattingFSMRuntime,
  dt: number,
  phase: 'ready' | 'runup' | 'in_flight' | 'bounced' | 'hit' | 'dead',
  runupProgress: number,
  flightProgress: number,
): void {
  fsm.stateTime += dt;
  fsm.ballFlightProgress = Math.max(0, Math.min(1, flightProgress));

  if (fsm.impactElapsed >= 0) {
    fsm.impactElapsed += dt;
    if (fsm.impactElapsed > 0.28) {
      fsm.impactElapsed = -1;
    }
  }

  // Active shot execution lifecycle: swing -> contact -> follow_through -> recovery -> idle
  if (fsm.isActiveSwing) {
    fsm.shotProgress = Math.min(1, fsm.shotProgress + dt / Math.max(0.18, fsm.shotDuration));
    if (fsm.state === 'contact' && fsm.stateTime > 0.08) {
      transitionFSM(fsm, 'follow_through');
    } else if (
      (fsm.state === 'defensive' ||
        fsm.state === 'attacking' ||
        fsm.state === 'lofted' ||
        fsm.state === 'grounded') &&
      fsm.shotProgress >= 0.58
    ) {
      transitionFSM(fsm, 'follow_through');
    } else if (fsm.state === 'follow_through' && fsm.shotProgress >= 0.8) {
      transitionFSM(fsm, 'recovery');
    } else if (fsm.shotProgress >= 1.0) {
      fsm.isActiveSwing = false;
      fsm.shotProgress = 0;
      transitionFSM(fsm, 'idle');
    }
    return;
  }

  // Pre-shot reactive preparation synchronized with bowler run-up & incoming ball
  if (phase === 'runup') {
    if (runupProgress < 0.45) {
      transitionFSM(fsm, 'ready');
    } else {
      transitionFSM(fsm, 'trigger');
    }
  } else if (phase === 'in_flight' || phase === 'bounced') {
    const delay = fsm.footwork?.reactionDelaySec ?? 0.08;
    if (flightProgress < delay * 0.6) {
      transitionFSM(fsm, 'trigger');
    } else if (fsm.footwork?.mode === 'back') {
      transitionFSM(fsm, 'back_foot_prep');
    } else {
      transitionFSM(fsm, 'front_foot_prep');
    }
  } else if (phase === 'ready' || phase === 'dead') {
    if (fsm.state !== 'idle' && fsm.state !== 'recovery') {
      transitionFSM(fsm, 'recovery');
    } else if (fsm.state === 'recovery' && fsm.stateTime > 0.28) {
      transitionFSM(fsm, 'idle');
    }
  }
}

/**
 * Triggers IMMEDIATE, zero-latency shot execution from any pre-contact state!
 */
export function triggerFSMShot(
  fsm: BattingFSMRuntime,
  shotType: ShotType,
  modifier: ShotModifier,
  batterSkillRating = 85,
): void {
  fsm.shotType = shotType;
  fsm.modifier = modifier;
  fsm.isActiveSwing = true;
  fsm.impactElapsed = -1;

  // Higher skill swings slightly crisper & recovers smoother!
  const skillSpeed = 0.94 + (batterSkillRating / 100) * 0.14;
  const isDef = shotType === 'defensive' || shotType === 'back_foot_defensive';
  fsm.shotDuration = (isDef ? 0.44 : modifier === 'lofted' ? 0.6 : 0.54) / skillSpeed;

  // If player already prepared front/back foot & backlift, jump straight into downswing! (Huge responsiveness boost!)
  const prepped = fsm.state === 'front_foot_prep' || fsm.state === 'back_foot_prep';
  fsm.shotProgress = prepped ? 0.22 : 0.04;

  const targetState: BattingAnimState = isDef
    ? 'defensive'
    : modifier === 'lofted'
      ? 'lofted'
      : modifier === 'grounded'
        ? 'grounded'
        : 'attacking';

  transitionFSM(fsm, targetState);
}

/**
 * Fires sharp contact reaction & willow vibration at the EXACT collision millisecond.
 */
export function notifyFSMContact(fsm: BattingFSMRuntime): void {
  fsm.impactElapsed = 0;
  if (fsm.isActiveSwing) {
    fsm.shotProgress = Math.max(fsm.shotProgress, 0.48);
  }
  transitionFSM(fsm, 'contact');
}
