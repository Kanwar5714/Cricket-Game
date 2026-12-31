import type { DeliverySpec, DifficultyLevel, PitchProfile, TimingZone } from '../../types/cricket';
import { clamp } from '../physics/vector';

export interface TimingThresholds {
  /** ±ms boundary for PERFECT zone (default ±60ms on Professional) */
  perfectMs: number;
  /** ±ms boundary for EARLY / LATE zones (default ±120ms on Professional) */
  earlyLateMs: number;
  /** Maximum displayed half-span on the horizontal timing meter (±ms) */
  meterHalfSpanMs: number;
  /** Multiplier applied from difficulty + pitch + delivery + skill */
  windowScale: number;
}

export const DIFFICULTY_SCALES: Record<DifficultyLevel, number> = {
  beginner: 1.32,
  amateur: 1.12,
  professional: 1.0,
  world_class: 0.78,
  legendary: 0.62,
};

export const BASE_TIMING_THRESHOLDS = {
  perfectMs: 60,
  earlyLateMs: 120,
  meterHalfSpanMs: 200,
};

export interface TimingClassification {
  zone: TimingZone;
  label: string;
  timingErrorMs: number;
  meterPct: number; // 0..100 (50% = exact 0ms PERFECT center)
  powerFactor: number;
  directionJitterRad: number;
  edgeProbability: number;
}

/**
 * Computes real, physics-scaled 5-zone timing thresholds from:
 *   - selected difficulty preset
 *   - incoming delivery pace, swing, seam movement & spin
 *   - active pitch archetype difficulty (green seam / dry turner)
 *   - striker's batting timing rating
 */
export function computeTimingThresholds(params: {
  difficulty?: DifficultyLevel;
  delivery?: DeliverySpec | null;
  pitch?: PitchProfile | null;
  batterTimingRating?: number;
}): TimingThresholds {
  const difficulty = params.difficulty ?? 'professional';
  const diffScale = DIFFICULTY_SCALES[difficulty];

  // Batter timing skill gently expands/shrinks window (0.86..1.14)
  const skillRating = params.batterTimingRating ?? 82;
  const skillScale = 0.86 + (skillRating / 100) * 0.28;

  // Delivery complexity narrows the sweet spot realistically
  let deliveryScale = 1.0;
  if (params.delivery) {
    const d = params.delivery;
    const paceFactor = clamp((d.speedKmh - 115) / 160, -0.08, 0.14); // 148 km/h tighter than 90 km/h
    const swingFactor = clamp(Math.abs(d.swingAccel) * 0.032, 0, 0.11);
    const seamFactor = clamp(Math.abs(d.seamKick) * 0.06, 0, 0.08);
    const spinFactor = clamp((Math.abs(d.spinRpm) / 2600) * 0.09, 0, 0.09);
    deliveryScale = clamp(1.0 - paceFactor - swingFactor - seamFactor - spinFactor, 0.68, 1.12);
  }

  // Pitch wear / movement factor
  let pitchScale = 1.0;
  if (params.pitch) {
    if (params.pitch.id === 'green' || params.pitch.id === 'dry') pitchScale = 0.94;
    else if (params.pitch.id === 'flat') pitchScale = 1.06;
  }

  const windowScale = clamp(diffScale * skillScale * deliveryScale * pitchScale, 0.45, 1.45);
  const perfectMs = Math.round(BASE_TIMING_THRESHOLDS.perfectMs * windowScale);
  const earlyLateMs = Math.round(BASE_TIMING_THRESHOLDS.earlyLateMs * windowScale);

  return {
    perfectMs: Math.max(24, perfectMs),
    earlyLateMs: Math.max(58, earlyLateMs),
    meterHalfSpanMs: BASE_TIMING_THRESHOLDS.meterHalfSpanMs,
    windowScale,
  };
}

/**
 * Converts actual timing error (`actualContactTimeMs - idealContactTimeMs`)
 * into a 0..100 horizontal bar percentage (50% = exact 0ms dead center).
 */
export function timingErrorToMeterPct(timingErrorMs: number, meterHalfSpanMs = 200): number {
  return clamp(50 + (timingErrorMs / meterHalfSpanMs) * 50, 2, 98);
}

/**
 * Classifies a real timing error (`actual - ideal` in ms) into one of the 5 broadcast zones:
 *   TOO EARLY | EARLY | PERFECT | LATE | TOO LATE
 */
export function classifyTimingZone(
  timingErrorMs: number,
  thresholds: TimingThresholds = {
    perfectMs: BASE_TIMING_THRESHOLDS.perfectMs,
    earlyLateMs: BASE_TIMING_THRESHOLDS.earlyLateMs,
    meterHalfSpanMs: BASE_TIMING_THRESHOLDS.meterHalfSpanMs,
    windowScale: 1,
  },
): TimingClassification {
  const meterPct = timingErrorToMeterPct(timingErrorMs, thresholds.meterHalfSpanMs);
  const absErr = Math.abs(timingErrorMs);

  if (absErr <= thresholds.perfectMs) {
    return {
      zone: 'perfect',
      label: 'PERFECT TIMING!',
      timingErrorMs,
      meterPct,
      powerFactor: 1.18,
      directionJitterRad: 0.0,
      edgeProbability: 0.0,
    };
  }

  if (timingErrorMs < 0) {
    if (absErr <= thresholds.earlyLateMs) {
      return {
        zone: 'early',
        label: 'EARLY!',
        timingErrorMs,
        meterPct,
        powerFactor: 0.85,
        directionJitterRad: -0.22,
        edgeProbability: 0.28,
      };
    }
    return {
      zone: 'too_early',
      label: 'TOO EARLY!',
      timingErrorMs,
      meterPct,
      powerFactor: 0.56,
      directionJitterRad: -0.42,
      edgeProbability: 0.62,
    };
  }

  if (absErr <= thresholds.earlyLateMs) {
    return {
      zone: 'late',
      label: 'LATE!',
      timingErrorMs,
      meterPct,
      powerFactor: 0.82,
      directionJitterRad: 0.24,
      edgeProbability: 0.3,
    };
  }

  return {
    zone: 'too_late',
    label: 'TOO LATE!',
    timingErrorMs,
    meterPct,
    powerFactor: 0.52,
    directionJitterRad: 0.45,
    edgeProbability: 0.68,
  };
}

/**
 * Returns exact percentage widths for the 5 contiguous visual zones on the timing bar
 * so UI segments ALWAYS match the real physics thresholds!
 */
export function getTimingBarZoneWidths(thresholds: TimingThresholds): {
  tooEarlyPct: number;
  earlyPct: number;
  perfectPct: number;
  latePct: number;
  tooLatePct: number;
} {
  const span = thresholds.meterHalfSpanMs * 2; // 400ms total width
  const perfectPct = clamp(((thresholds.perfectMs * 2) / span) * 100, 12, 46);
  const earlyWidthMs = Math.max(20, thresholds.earlyLateMs - thresholds.perfectMs);
  const earlyPct = clamp((earlyWidthMs / span) * 100, 8, 28);
  const sideOuterPct = Math.max(6, (100 - perfectPct - earlyPct * 2) / 2);

  return {
    tooEarlyPct: sideOuterPct,
    earlyPct,
    perfectPct,
    latePct: earlyPct,
    tooLatePct: sideOuterPct,
  };
}
