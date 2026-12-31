import { create } from 'zustand';
import {
  buildFormationPlacements,
  clampFielderPosition,
  recommendFormation,
} from '../data/fielding';
import { TEAMS } from '../data/teams';
import { BASE_TIMING_THRESHOLDS, type TimingThresholds } from '../engine/batting/timingEngine';
import type { ShotTelemetrySnapshot } from '../engine/physics/trajectoryTelemetry';
import type {
  BallLogEntry,
  BallPhase,
  BatterStats,
  BowlerArchetype,
  BowlerStats,
  CameraMode,
  DeliveryKind,
  DeliveryOutcome,
  DeliverySpec,
  DifficultyLevel,
  FieldFormationId,
  FielderPlacement,
  GameMode,
  GameScreen,
  GraphicsQuality,
  PitchType,
  ShotDirection,
  ShotModifier,
  ShotType,
  TimingQuality,
  TimingZone,
  Vec3,
  WeatherType,
} from '../types/cricket';

export interface LiveFeedbackBanner {
  id: number;
  title: string;
  subtitle: string;
  tone: 'four' | 'six' | 'wicket' | 'perfect' | 'dot' | 'info';
  timestamp: number;
}

export interface GameState {
  screen: GameScreen;
  mode: GameMode;
  weather: WeatherType;
  pitchType: PitchType;
  difficulty: DifficultyLevel;
  graphics: GraphicsQuality;
  cameraMode: CameraMode;
  bowlerArchetype: BowlerArchetype;
  selectedShot: ShotType;
  shotDirection: ShotDirection;
  shotModifier: ShotModifier;
  fieldFormation: FieldFormationId;
  fieldPlacements: FielderPlacement[];
  showFieldMap: boolean;
  selectedDeliveryKind: DeliveryKind | 'auto';
  aimOffset: number; // -1..+1 (Z/X or AIM slider)
  batterOffsetX: number; // -0.85..+0.85 meters lateral crease guard (+ = off-side, - = leg-side)
  muted: boolean;
  volume: number;
  paused: boolean;
  showTrajectoryAid: boolean;
  maxOvers: number;

  // Match scorecard state
  runs: number;
  wickets: number;
  ballsBowled: number;
  extras: number;
  inningsComplete: boolean;
  strikerIndex: number;
  nonStrikerIndex: number;
  activeBowlerIndex: number;
  batterStats: BatterStats[];
  bowlerStats: BowlerStats[];
  recentBalls: BallLogEntry[];

  // Live ball UI telemetry (updated sparingly from engine)
  ballPhase: BallPhase;
  currentDelivery: DeliverySpec | null;
  lastSpeedKmh: number;
  lastExitSpeedKmh: number;
  lastTiming: TimingQuality | null;
  lastTimingErrorMs: number | null;
  commentary: string;
  timingGaugeProgress: number; // 0 = release, 1 = optimal arrival
  timingGaugeActive: boolean;
  timingMarkerPct: number; // 0..100 (50% = exact 0ms PERFECT center)
  timingFrozen: boolean;
  timingActiveZone: TimingZone | null;
  timingCallout: string | null;
  timingThresholds: TimingThresholds;
  banner: LiveFeedbackBanner | null;
  shotTelemetry: ShotTelemetrySnapshot | null;
  deliveryTriggerCounter: number;
  shotTriggerCounter: number;
  resetCounter: number;
  lastOutcomeBouncePoint: Vec3 | null;

  // Actions
  setScreen: (screen: GameScreen) => void;
  startGame: (mode: GameMode) => void;
  setWeather: (weather: WeatherType) => void;
  setPitchType: (pitch: PitchType) => void;
  setDifficulty: (difficulty: DifficultyLevel) => void;
  setGraphics: (graphics: GraphicsQuality) => void;
  setCameraMode: (mode: CameraMode) => void;
  setBowlerArchetype: (arch: BowlerArchetype) => void;
  setSelectedShot: (shot: ShotType) => void;
  setShotDirection: (dir: ShotDirection) => void;
  setShotModifier: (mod: ShotModifier) => void;
  setFieldFormation: (id: FieldFormationId) => void;
  moveFielderPlacement: (fielderId: string, x: number, z: number) => void;
  applyRecommendedFormation: () => void;
  toggleFieldMap: () => void;
  setSelectedDeliveryKind: (kind: DeliveryKind | 'auto') => void;
  setAimOffset: (val: number) => void;
  setBatterOffsetX: (val: number) => void;
  nudgeBatterX: (delta: number) => void;
  resetBatterGuard: () => void;
  toggleMute: () => void;
  setVolume: (val: number) => void;
  setPaused: (paused: boolean) => void;
  toggleTrajectoryAid: () => void;
  setMaxOvers: (overs: number) => void;

  // Match triggers & engine hooks
  requestNextDelivery: () => void;
  triggerShotInput: (shotOverride?: ShotType, dirOverride?: ShotDirection, modOverride?: ShotModifier) => void;
  resetMatch: () => void;
  setBallPhase: (phase: BallPhase) => void;
  setCurrentDelivery: (delivery: DeliverySpec | null) => void;
  setTimingGauge: (active: boolean, progress: number) => void;
  setTimingMeterLive: (active: boolean, markerPct: number, thresholds?: TimingThresholds) => void;
  freezeTimingResult: (zone: TimingZone, callout: string, errorMs: number, markerPct: number) => void;
  resetTimingMeter: () => void;
  setShotTelemetry: (snapshot: ShotTelemetrySnapshot | null) => void;
  setCommentary: (text: string) => void;
  pushBanner: (banner: Omit<LiveFeedbackBanner, 'id' | 'timestamp'>) => void;
  clearBanner: () => void;
  recordTimingFeedback: (timing: TimingQuality, errorMs: number, exitSpeedKmh: number) => void;
  recordBallOutcome: (payload: {
    outcome: DeliveryOutcome;
    runs: number;
    commentary: string;
    delivery: DeliverySpec;
    shot: ShotType | null;
    timing: TimingQuality | null;
    exitSpeedKmh: number;
    hitPoint: Vec3 | null;
    landingPoint: Vec3 | null;
    bouncePoint: Vec3 | null;
  }) => void;
}

function makeInitialBatters(): BatterStats[] {
  return TEAMS.albion.players.map((p) => ({
    playerId: p.id,
    name: p.shortName,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    isOut: false,
    dismissal: '',
  }));
}

function makeInitialBowlers(): BowlerStats[] {
  return [TEAMS.southern.players[0], TEAMS.southern.players[1]].map((p) => ({
    playerId: p.id,
    name: p.shortName,
    balls: 0,
    runsConceded: 0,
    wickets: 0,
  }));
}

let bannerId = 0;

export const useGameStore = create<GameState>((set, get) => ({
  screen: 'intro',
  mode: 'match',
  weather: 'evening',
  pitchType: 'green',
  difficulty: 'professional',
  graphics: 'high',
  cameraMode: 'broadcast',
  bowlerArchetype: 'fast',
  selectedShot: 'straight_drive',
  shotDirection: 'up',
  shotModifier: 'balanced',
  fieldFormation: 'balanced',
  fieldPlacements: buildFormationPlacements('balanced'),
  showFieldMap: false,
  selectedDeliveryKind: 'auto',
  aimOffset: 0,
  batterOffsetX: 0,
  muted: false,
  volume: 0.65,
  paused: false,
  showTrajectoryAid: true,
  maxOvers: 5,

  runs: 0,
  wickets: 0,
  ballsBowled: 0,
  extras: 0,
  inningsComplete: false,
  strikerIndex: 0,
  nonStrikerIndex: 1,
  activeBowlerIndex: 0,
  batterStats: makeInitialBatters(),
  bowlerStats: makeInitialBowlers(),
  recentBalls: [],

  ballPhase: 'ready',
  currentDelivery: null,
  lastSpeedKmh: 0,
  lastExitSpeedKmh: 0,
  lastTiming: null,
  lastTimingErrorMs: null,
  commentary: 'Stadium packed. Tap Bowl / SPACE to start the over!',
  timingGaugeProgress: 0,
  timingGaugeActive: false,
  timingMarkerPct: 5,
  timingFrozen: false,
  timingActiveZone: null,
  timingCallout: null,
  timingThresholds: { ...BASE_TIMING_THRESHOLDS, windowScale: 1 },
  banner: null,
  shotTelemetry: null,
  deliveryTriggerCounter: 0,
  shotTriggerCounter: 0,
  resetCounter: 0,
  lastOutcomeBouncePoint: null,

  setScreen: (screen) => set({ screen, paused: false }),

  startGame: (mode) => {
    set({
      screen: 'match',
      mode,
      paused: false,
      cameraMode: mode === 'nets' ? 'batsman' : 'broadcast',
      inningsComplete: false,
      runs: 0,
      wickets: 0,
      ballsBowled: 0,
      extras: 0,
      strikerIndex: 0,
      nonStrikerIndex: 1,
      activeBowlerIndex: 0,
      batterStats: makeInitialBatters(),
      bowlerStats: makeInitialBowlers(),
      recentBalls: [],
      selectedShot: 'straight_drive',
      shotDirection: 'up',
      shotModifier: 'balanced',
      aimOffset: 0,
      batterOffsetX: 0,
      ballPhase: 'ready',
      lastExitSpeedKmh: 0,
      lastTiming: null,
      lastTimingErrorMs: null,
      banner: null,
      commentary:
        mode === 'nets'
          ? 'Practice Nets active — select any delivery type or shot and dial in your timing!'
          : 'Welcome to the Crown Series! Albion Lions batting first.',
      resetCounter: get().resetCounter + 1,
    });
  },

  setWeather: (weather) => set({ weather }),
  setPitchType: (pitchType) => set({ pitchType }),
  setDifficulty: (difficulty) => set({ difficulty }),
  setGraphics: (graphics) => set({ graphics }),
  setCameraMode: (cameraMode) => set({ cameraMode }),
  setBowlerArchetype: (bowlerArchetype) =>
    set({
      bowlerArchetype,
      activeBowlerIndex: bowlerArchetype === 'fast' ? 0 : 1,
    }),
  setSelectedShot: (selectedShot) => set({ selectedShot }),
  setShotDirection: (shotDirection) => set({ shotDirection }),
  setShotModifier: (shotModifier) => set({ shotModifier }),
  setFieldFormation: (fieldFormation) =>
    set({
      fieldFormation,
      fieldPlacements: buildFormationPlacements(fieldFormation),
      commentary: `Captain changes field to ${fieldFormation.toUpperCase()} formation.`,
    }),
  moveFielderPlacement: (fielderId, x, z) =>
    set((s) => {
      const clamped = clampFielderPosition({ x, y: 0, z }, s.fieldPlacements, fielderId);
      return {
        fieldPlacements: s.fieldPlacements.map((f) =>
          f.id === fielderId ? { ...f, x: clamped.x, z: clamped.z } : f,
        ),
      };
    }),
  applyRecommendedFormation: () => {
    const s = get();
    const recentBoundaryCount = s.recentBalls
      .slice(0, 4)
      .filter((b) => b.outcome === 'four' || b.outcome === 'six').length;
    const rec = recommendFormation({
      runs: s.runs,
      ballsBowled: s.ballsBowled,
      maxOvers: s.maxOvers,
      bowlerArchetype: s.bowlerArchetype,
      recentBoundaryCount,
    });
    set({
      fieldFormation: rec,
      fieldPlacements: buildFormationPlacements(rec),
      commentary: `AI Captain adapts field to ${rec.toUpperCase()} based on match situation!`,
    });
  },
  toggleFieldMap: () => set({ showFieldMap: !get().showFieldMap }),
  setSelectedDeliveryKind: (selectedDeliveryKind) => set({ selectedDeliveryKind }),
  setAimOffset: (aimOffset) => set({ aimOffset: Math.max(-1, Math.min(1, aimOffset)) }),
  setBatterOffsetX: (val) => set({ batterOffsetX: Math.max(-0.85, Math.min(0.85, val)) }),
  nudgeBatterX: (delta) =>
    set((s) => ({
      batterOffsetX: Math.max(-0.85, Math.min(0.85, Math.round((s.batterOffsetX + delta) * 100) / 100)),
    })),
  resetBatterGuard: () => set({ batterOffsetX: 0 }),
  toggleMute: () => set({ muted: !get().muted }),
  setVolume: (volume) => set({ volume }),
  setPaused: (paused) => set({ paused }),
  toggleTrajectoryAid: () => set({ showTrajectoryAid: !get().showTrajectoryAid }),
  setMaxOvers: (maxOvers) => set({ maxOvers }),

  requestNextDelivery: () => {
    const s = get();
    if (s.inningsComplete && s.mode === 'match') return;
    if (s.ballPhase !== 'ready' && s.ballPhase !== 'dead') return;
    set({
      deliveryTriggerCounter: s.deliveryTriggerCounter + 1,
      banner: null,
      lastTiming: null,
      lastTimingErrorMs: null,
      lastExitSpeedKmh: 0,
    });
  },

  triggerShotInput: (shotOverride, dirOverride, modOverride) => {
    const s = get();
    set({
      selectedShot: shotOverride ?? s.selectedShot,
      shotDirection: dirOverride ?? s.shotDirection,
      shotModifier: modOverride ?? s.shotModifier,
      shotTriggerCounter: s.shotTriggerCounter + 1,
    });
  },

  resetMatch: () => {
    const mode = get().mode;
    get().startGame(mode);
  },

  setBallPhase: (ballPhase) => set({ ballPhase }),
  setCurrentDelivery: (currentDelivery) =>
    set({
      currentDelivery,
      lastSpeedKmh: currentDelivery ? currentDelivery.speedKmh : get().lastSpeedKmh,
    }),
  setTimingGauge: (timingGaugeActive, timingGaugeProgress) =>
    set({ timingGaugeActive, timingGaugeProgress }),
  setTimingMeterLive: (timingGaugeActive, timingMarkerPct, thresholds) =>
    set((s) => ({
      timingGaugeActive,
      timingMarkerPct,
      timingFrozen: false,
      timingThresholds: thresholds ?? s.timingThresholds,
    })),
  freezeTimingResult: (timingActiveZone, timingCallout, lastTimingErrorMs, timingMarkerPct) =>
    set({
      timingFrozen: true,
      timingGaugeActive: true,
      timingActiveZone,
      timingCallout,
      lastTimingErrorMs,
      timingMarkerPct,
    }),
  resetTimingMeter: () =>
    set({
      timingGaugeActive: false,
      timingFrozen: false,
      timingActiveZone: null,
      timingCallout: null,
      timingMarkerPct: 5,
    }),
  setShotTelemetry: (shotTelemetry) => set({ shotTelemetry }),
  setCommentary: (commentary) => set({ commentary }),

  pushBanner: (b) => {
    bannerId += 1;
    set({
      banner: {
        ...b,
        id: bannerId,
        timestamp: Date.now(),
      },
    });
  },
  clearBanner: () => set({ banner: null }),

  recordTimingFeedback: (lastTiming, lastTimingErrorMs, lastExitSpeedKmh) =>
    set({ lastTiming, lastTimingErrorMs, lastExitSpeedKmh }),

  recordBallOutcome: ({
    outcome,
    runs,
    commentary,
    delivery,
    shot,
    timing,
    exitSpeedKmh,
    hitPoint,
    landingPoint,
    bouncePoint,
  }) => {
    const s = get();
    const isLegal = outcome !== 'wide';
    const nextBalls = isLegal ? s.ballsBowled + 1 : s.ballsBowled;
    const isWicket = outcome === 'bowled' || outcome === 'caught';
    const nextWickets = isWicket && s.mode === 'match' ? s.wickets + 1 : s.wickets;
    const nextRuns = s.runs + runs;
    const nextExtras = outcome === 'wide' ? s.extras + runs : s.extras;

    const overNum = Math.floor(s.ballsBowled / 6);
    const ballInOver = (s.ballsBowled % 6) + (isLegal ? 1 : 0);
    const overBall = `${overNum}.${ballInOver}`;

    const batterStats = s.batterStats.map((b, idx) => {
      if (idx !== s.strikerIndex) return b;
      return {
        ...b,
        runs: b.runs + (isLegal ? runs : 0),
        balls: b.balls + (isLegal ? 1 : 0),
        fours: b.fours + (outcome === 'four' ? 1 : 0),
        sixes: b.sixes + (outcome === 'six' ? 1 : 0),
        isOut: isWicket && s.mode === 'match' ? true : b.isOut,
        dismissal: isWicket && s.mode === 'match' ? `b ${s.bowlerStats[s.activeBowlerIndex]?.name ?? 'Bowler'}` : b.dismissal,
      };
    });

    const bowlerStats = s.bowlerStats.map((bw, idx) => {
      if (idx !== s.activeBowlerIndex) return bw;
      return {
        ...bw,
        balls: bw.balls + (isLegal ? 1 : 0),
        runsConceded: bw.runsConceded + runs,
        wickets: bw.wickets + (isWicket && s.mode === 'match' ? 1 : 0),
      };
    });

    let strikerIndex = s.strikerIndex;
    let nonStrikerIndex = s.nonStrikerIndex;

    if (isWicket && s.mode === 'match') {
      const nextIdx = Math.max(strikerIndex, nonStrikerIndex) + 1;
      if (nextIdx < batterStats.length) {
        strikerIndex = nextIdx;
      }
    } else if (isLegal && runs % 2 === 1) {
      // Strike rotation on odd runs
      const tmp = strikerIndex;
      strikerIndex = nonStrikerIndex;
      nonStrikerIndex = tmp;
    }

    // End of over swap strike in match mode
    const overEnded = isLegal && nextBalls > 0 && nextBalls % 6 === 0;
    if (overEnded && s.mode === 'match') {
      const tmp = strikerIndex;
      strikerIndex = nonStrikerIndex;
      nonStrikerIndex = tmp;
    }

    const inningsComplete =
      s.mode === 'match' &&
      (nextWickets >= batterStats.length - 1 || nextBalls >= s.maxOvers * 6);

    const entry: BallLogEntry = {
      id: Date.now() + Math.random(),
      overBall,
      deliveryLabel: delivery.label,
      speedKmh: delivery.speedKmh,
      shotLabel: shot ?? 'none',
      timing,
      runs,
      outcome,
      exitSpeedKmh,
      hitPoint,
      landingPoint,
      bouncePoint,
      commentary,
    };

    const bannerInfo: Omit<LiveFeedbackBanner, 'id' | 'timestamp'> =
      outcome === 'six'
        ? { title: 'SIX!', subtitle: `${exitSpeedKmh.toFixed(0)} km/h off the willow`, tone: 'six' }
        : outcome === 'four'
          ? { title: 'FOUR!', subtitle: 'Raced past the boundary rope', tone: 'four' }
          : outcome === 'bowled'
            ? { title: 'BOWLED!', subtitle: `${delivery.speedKmh.toFixed(0)} km/h shattered the stumps`, tone: 'wicket' }
            : outcome === 'caught'
              ? { title: 'CAUGHT!', subtitle: commentary.slice(0, 48), tone: 'wicket' }
              : outcome === 'wide'
                ? { title: 'WIDE +1', subtitle: 'Outside the popping tramline', tone: 'info' }
                : runs > 0
                  ? { title: `${runs} ${runs === 1 ? 'RUN' : 'RUNS'}`, subtitle: timing ? `Timing: ${timing.toUpperCase()}` : 'Good placement', tone: 'perfect' }
                  : { title: 'DOT BALL', subtitle: delivery.label, tone: 'dot' };

    bannerId += 1;

    set({
      runs: nextRuns,
      wickets: nextWickets,
      ballsBowled: nextBalls,
      extras: nextExtras,
      inningsComplete,
      strikerIndex,
      nonStrikerIndex,
      batterStats,
      bowlerStats,
      recentBalls: [entry, ...s.recentBalls].slice(0, 36),
      commentary,
      lastOutcomeBouncePoint: bouncePoint,
      banner: { ...bannerInfo, id: bannerId, timestamp: Date.now() },
    });
  },
}));
