import { useCallback, useEffect, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import {
  FIELD,
  KEEPER_POS,
  NON_STRIKER_POS,
  PHYSICS,
  SQUARE_LEG_UMPIRE_POS,
  STRIKER_STANCE_POS,
  UMPIRE_POS,
} from '../data/constants';
import { PITCH_PROFILES } from '../data/pitches';
import { TEAMS } from '../data/teams';
import { audioEngine } from '../engine/audio/audioEngine';
import { computeAimOffsetRad, resolveDirectionalShot } from '../engine/batting/battingEngine';
import {
  createBattingFSM,
  notifyBowlerRunup,
  notifyFSMContact,
  triggerFSMShot,
  updateFSMDeliveryFlight,
  type BattingFSMRuntime,
} from '../engine/batting/battingFSM';
import { computeBatWorldOBB, sweepBallAgainstBatOBB } from '../engine/batting/batPhysics';
import { planBallAwareFootwork } from '../engine/batting/deliveryReader';
import {
  BASE_TIMING_THRESHOLDS,
  classifyTimingZone,
  computeTimingThresholds,
  timingErrorToMeterPct,
  type TimingThresholds,
} from '../engine/batting/timingEngine';
import { generateDelivery } from '../engine/bowling/bowlingEngine';
import {
  assignFieldingRoles,
  createFielderRuntimeStates,
  predictPostHitTrajectory,
  resetFieldersToFormation,
  stepFieldingAI,
} from '../engine/fielding/fieldingAI';
import {
  createInitialBallState,
  executePlayerShot,
  launchDeliveryBall,
  stepSimulation,
} from '../engine/physics/simulation';
import { predictDeliveryPath } from '../engine/physics/trajectory';
import { computeShotTelemetry, type ShotTelemetrySnapshot } from '../engine/physics/trajectoryTelemetry';
import { createWicketSet, resetWicketSet } from '../engine/physics/wicketCollision';
import { useGameStore } from '../store/gameStore';
import type {
  BallSimulationState,
  DeliverySpec,
  FielderRuntimeState,
  ShotModifier,
  ShotType,
  StumpRigidState,
  Vec3,
} from '../types/cricket';
import { CameraDirector } from './camera/CameraDirector';
import {
  blendPoses,
  getBatterFSMPrepPose,
  getBatterShotPose,
  getBatterStancePose,
  getBowlerPose,
  getKeeperPose,
  getUmpirePose,
  type CricketerPose,
} from './characters/animations';
import { CricketerModel } from './characters/CricketerModel';
import { FielderGroup } from './characters/FielderGroup';
import { BallRenderer } from './scene/BallRenderer';
import { BallTrajectoryFX } from './scene/BallTrajectoryFX';
import { CricketStadium } from './scene/CricketStadium';
import { EnvironmentRig } from './scene/EnvironmentRig';
import { Wickets } from './scene/Wickets';

interface InnerSceneProps {
  onIntroComplete: () => void;
}

function CricketSceneInner({ onIntroComplete }: InnerSceneProps) {
  const screen = useGameStore((s) => s.screen);
  const mode = useGameStore((s) => s.mode);
  const weather = useGameStore((s) => s.weather);
  const pitchType = useGameStore((s) => s.pitchType);
  const graphics = useGameStore((s) => s.graphics);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const bowlerArchetype = useGameStore((s) => s.bowlerArchetype);
  const fieldPlacements = useGameStore((s) => s.fieldPlacements);
  const showTrajectoryAid = useGameStore((s) => s.showTrajectoryAid);
  const paused = useGameStore((s) => s.paused);

  const runs = useGameStore((s) => s.runs);
  const wickets = useGameStore((s) => s.wickets);
  const ballsBowled = useGameStore((s) => s.ballsBowled);
  const recentBalls = useGameStore((s) => s.recentBalls);
  const strikerIndex = useGameStore((s) => s.strikerIndex);
  const activeBowlerIndex = useGameStore((s) => s.activeBowlerIndex);
  const deliveryTriggerCounter = useGameStore((s) => s.deliveryTriggerCounter);
  const shotTriggerCounter = useGameStore((s) => s.shotTriggerCounter);
  const resetCounter = useGameStore((s) => s.resetCounter);

  // High-frequency mutable physics & animation refs (zero React re-renders in 240Hz loop!)
  const ballRef = useRef<BallSimulationState>(createInitialBallState());
  const fieldersRef = useRef<FielderRuntimeState[]>(createFielderRuntimeStates(fieldPlacements));
  const strikerStumpsRef = useRef<StumpRigidState[]>(createWicketSet('striker', FIELD.STRIKER_STUMPS_Z));
  const bowlerStumpsRef = useRef<StumpRigidState[]>(createWicketSet('bowler', FIELD.BOWLER_STUMPS_Z));
  const activeDeliveryRef = useRef<DeliverySpec | null>(null);
  const expectedArrivalSecRef = useRef<number>(0.52);
  const timingThresholdsRef = useRef<TimingThresholds>({ ...BASE_TIMING_THRESHOLDS, windowScale: 1 });
  const battingFSMRef = useRef<BattingFSMRuntime>(createBattingFSM());
  const blendedBatterPoseRef = useRef<CricketerPose | null>(null);
  const lastArrivalPointRef = useRef<Vec3 | null>(null);

  const runupTimerRef = useRef<number>(0);
  const runupDurationRef = useRef<number>(1.35);
  const followTimerRef = useRef<number>(0);
  const bowlerPhaseRef = useRef<'idle' | 'runup' | 'follow'>('idle');
  const bowlerPosRef = useRef({ x: -0.62, y: 0, z: -18.5 });
  const batterPosRef = useRef<{ x: number; y: number; z: number }>({
    x: STRIKER_STANCE_POS.x,
    y: 0,
    z: STRIKER_STANCE_POS.z,
  });
  const batterShuffleSpeedRef = useRef<number>(0);
  const heldMoveRef = useRef<{ left: boolean; right: boolean }>({ left: false, right: false });

  // Sync live fielder coordinates whenever formation or drag-and-drop placement changes
  useEffect(() => {
    const b = ballRef.current;
    if (b.phase !== 'hit') {
      resetFieldersToFormation(fieldersRef.current, fieldPlacements);
    }
  }, [fieldPlacements]);

  // Track held A / D keys for smooth batsman crease movement (Arrow keys are directional batting!)
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'a' || e.key === 'A') heldMoveRef.current.left = true;
      if (e.key === 'd' || e.key === 'D') heldMoveRef.current.right = true;
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === 'a' || e.key === 'A') heldMoveRef.current.left = false;
      if (e.key === 'd' || e.key === 'D') heldMoveRef.current.right = false;
    };
    const onBlur = () => {
      heldMoveRef.current.left = false;
      heldMoveRef.current.right = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const shotAnimActiveRef = useRef<boolean>(false);
  const shotAnimTypeRef = useRef<ShotType>('straight_drive');
  const shotAnimModRef = useRef<ShotModifier>('balanced');
  const shotAnimTimerRef = useRef<number>(0);
  const shotAnimDurationRef = useRef<number>(0.56);
  const shotContactLockedRef = useRef<boolean>(false);
  const impactElapsedRef = useRef<number>(-1);
  const contactBurstRef = useRef<{ pos: Vec3; age: number; active: boolean }>({
    pos: { x: 0, y: 0, z: 0 },
    age: 0,
    active: false,
  });
  const impactBurstRef = useRef<{ pos: Vec3; age: number; active: boolean }>({
    pos: { x: 0, y: 0, z: 0 },
    age: 0,
    active: false,
  });
  const telemetryRef = useRef<ShotTelemetrySnapshot>({
    state: 'idle',
    shotType: 'balanced',
    directionLabel: 'Straight',
    ballSpeedKmh: 0,
    shotDistanceM: 0,
    maxHeightM: 0,
    landingDistanceM: 0,
    projectedResult: 'DEAD BALL',
    projectedLanding: null,
    interceptionPoint: null,
    nearestFielderName: null,
    nearestFielderDistM: 0,
    predictedPath: [],
  });
  const lastTelemetryPushRef = useRef<number>(0);

  const umpireSignalRef = useRef<'none' | 'out' | 'six' | 'four' | 'wide'>('none');
  const crowdExcitementRef = useRef<number>(0.12);
  const floodlightRef = useRef<number>(screen === 'intro' ? 0.1 : 1.0);
  const introProgressRef = useRef<number>(0);
  const introDoneRef = useRef<boolean>(false);
  const physicsAccumRef = useRef<number>(0);
  const lastGaugeUpdateRef = useRef<number>(0);

  const lastDeliveryTrigRef = useRef(deliveryTriggerCounter);
  const lastShotTrigRef = useRef(shotTriggerCounter);
  const lastResetRef = useRef(resetCounter);

  // Handle full match reset
  useEffect(() => {
    if (resetCounter === lastResetRef.current) return;
    lastResetRef.current = resetCounter;
    ballRef.current = createInitialBallState();
    resetWicketSet(strikerStumpsRef.current);
    resetWicketSet(bowlerStumpsRef.current);
    activeDeliveryRef.current = null;
    bowlerPhaseRef.current = 'idle';
    bowlerPosRef.current = { x: -0.62, y: 0, z: -18.5 };
    batterPosRef.current = { x: STRIKER_STANCE_POS.x, y: 0, z: STRIKER_STANCE_POS.z };
    batterShuffleSpeedRef.current = 0;
    umpireSignalRef.current = 'none';
    shotAnimActiveRef.current = false;
    crowdExcitementRef.current = 0.15;
    telemetryRef.current.state = 'idle';
    useGameStore.getState().setShotTelemetry(null);
    useGameStore.getState().resetTimingMeter();
  }, [resetCounter]);

  // Trigger new delivery run-up
  const beginDelivery = useCallback(() => {
    const state = useGameStore.getState();
    const pitch = PITCH_PROFILES[state.pitchType];
    const explicit = state.selectedDeliveryKind === 'auto' ? undefined : state.selectedDeliveryKind;
    const delivery = generateDelivery(state.bowlerArchetype, explicit);
    const pred = predictDeliveryPath(delivery, pitch, FIELD.STRIKER_CREASE_Z);

    const batter = TEAMS.albion.players[state.strikerIndex] ?? TEAMS.albion.players[0];
    const thresholds = computeTimingThresholds({
      difficulty: state.difficulty,
      delivery,
      pitch,
      batterTimingRating: batter.timingRating,
    });
    timingThresholdsRef.current = thresholds;

    activeDeliveryRef.current = delivery;
    expectedArrivalSecRef.current = pred.arrivalTimeSec;
    lastArrivalPointRef.current = pred.arrivalPoint;

    // Immediately read delivery & plan ball-aware front/back footwork BEFORE ball is even released!
    const footworkPlan = planBallAwareFootwork({
      delivery,
      bouncePoint: pred.bouncePoint,
      arrivalPoint: pred.arrivalPoint,
      direction: state.shotDirection,
      modifier: state.shotModifier,
      batterBattingRating: batter.battingRating,
      batterTimingRating: batter.timingRating,
      isLeftOffSide: state.cameraMode !== 'batsman',
    });
    notifyBowlerRunup(battingFSMRef.current, footworkPlan);

    resetWicketSet(strikerStumpsRef.current);
    resetWicketSet(bowlerStumpsRef.current);
    resetFieldersToFormation(fieldersRef.current, state.fieldPlacements);
    umpireSignalRef.current = 'none';
    shotAnimActiveRef.current = false;
    shotContactLockedRef.current = false;
    impactElapsedRef.current = -1;
    contactBurstRef.current.active = false;
    impactBurstRef.current.active = false;
    telemetryRef.current.state = 'idle';
    useGameStore.getState().setShotTelemetry(null);

    const b = ballRef.current;
    b.phase = 'runup';
    b.wasHit = false;
    b.hitStumps = false;
    b.caughtByFielderId = null;
    b.stoppedByFielderId = null;
    b.throwActive = false;
    b.outcome = 'none';
    b.trail = [];
    b.landingPrediction = pred.bouncePoint;
    b.position = { x: -0.62, y: 1.45, z: -18.5 };

    bowlerPhaseRef.current = 'runup';
    runupTimerRef.current = 0;
    runupDurationRef.current = delivery.archetype === 'fast' ? 1.38 : 0.92;
    followTimerRef.current = 0;

    state.setCurrentDelivery(delivery);
    state.setBallPhase('runup');
    state.setCommentary(`${TEAMS.southern.players[state.activeBowlerIndex]?.name ?? 'Bowler'} steaming in with a ${delivery.label}...`);
    state.setTimingMeterLive(true, 4, thresholds);
  }, []);

  useEffect(() => {
    if (deliveryTriggerCounter === lastDeliveryTrigRef.current) return;
    lastDeliveryTrigRef.current = deliveryTriggerCounter;
    audioEngine.unlock();
    beginDelivery();
  }, [deliveryTriggerCounter, beginDelivery]);

  // Trigger player batting shot
  useEffect(() => {
    if (shotTriggerCounter === lastShotTrigRef.current) return;
    lastShotTrigRef.current = shotTriggerCounter;
    audioEngine.unlock();

    const state = useGameStore.getState();
    const resolved = resolveDirectionalShot(state.shotDirection, state.shotModifier, state.cameraMode);
    const batter = TEAMS.albion.players[state.strikerIndex] ?? TEAMS.albion.players[0];

    // Pick context-aware shot matching BOTH delivery length AND Arrow + Z/X direction/modifier!
    const plan = activeDeliveryRef.current
      ? planBallAwareFootwork({
          delivery: activeDeliveryRef.current,
          bouncePoint: ballRef.current.bouncePoint ?? ballRef.current.landingPrediction,
          arrivalPoint: lastArrivalPointRef.current,
          direction: state.shotDirection,
          modifier: state.shotModifier,
          batterBattingRating: batter.battingRating,
          batterTimingRating: batter.timingRating,
          isLeftOffSide: state.cameraMode !== 'batsman',
        })
      : null;
    const chosenShotType = plan ? plan.suggestedShot : resolved.shotType;
    if (plan) {
      battingFSMRef.current.footwork = plan;
    }

    // Immediate zero-latency FSM shot execution (jumps right into downswing if prepped!)
    triggerFSMShot(battingFSMRef.current, chosenShotType, state.shotModifier, batter.battingRating);
    shotAnimActiveRef.current = true;
    shotAnimTypeRef.current = chosenShotType;
    shotAnimModRef.current = state.shotModifier;
    shotAnimTimerRef.current = battingFSMRef.current.shotProgress * battingFSMRef.current.shotDuration;
    shotAnimDurationRef.current = battingFSMRef.current.shotDuration;
    shotContactLockedRef.current = false;
    impactElapsedRef.current = -1;

    const shot = resolved.spec;
    const res = executePlayerShot(
      ballRef.current,
      shot,
      expectedArrivalSecRef.current,
      batter.powerRating,
      batter.timingRating,
      computeAimOffsetRad(state.aimOffset),
      {
        onBatHit: (exitSpeedKmh, _timing) => {
          shotContactLockedRef.current = true;
          impactElapsedRef.current = 0;
          notifyFSMContact(battingFSMRef.current);
          contactBurstRef.current = {
            pos: { ...ballRef.current.position },
            age: 0,
            active: true,
          };
          const errMs = Math.round((ballRef.current.elapsed - expectedArrivalSecRef.current) * 1000);
          const classified = classifyTimingZone(errMs, timingThresholdsRef.current);
          state.freezeTimingResult(classified.zone, classified.label, errMs, classified.meterPct);
          audioEngine.playBatCrack(exitSpeedKmh, classified.zone);
          if (classified.zone === 'perfect' && exitSpeedKmh > 105) {
            crowdExcitementRef.current = Math.max(crowdExcitementRef.current, 0.72);
          }
          const pitch = PITCH_PROFILES[state.pitchType];
          const pred = predictPostHitTrajectory(ballRef.current, pitch);
          assignFieldingRoles(fieldersRef.current, ballRef.current, pred);
        },
      },
      state.batterOffsetX,
      state.shotModifier,
      resolved.directionRad,
      state.shotDirection,
      timingThresholdsRef.current,
    );

    if (res.attempted) {
      state.recordTimingFeedback(
        res.timingQuality ?? 'missed',
        res.timingErrorMs,
        res.exitSpeedKmh,
      );
      if (res.contacted) {
        state.setBallPhase('hit');
        state.setTimingGauge(false, 1);
      } else {
        audioEngine.playCrowdReaction('ooh');
      }
    }
  }, [shotTriggerCounter]);

  // Main fixed-timestep simulation loop (240 Hz CCD physics + animations)
  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, PHYSICS.MAX_FRAME_DT);

    // 1. Cinematic intro sequence progress & progressive floodlight switch-on
    if (screen === 'intro') {
      introProgressRef.current = Math.min(1, introProgressRef.current + dt * 0.19);
      // Floodlights flicker/ramp on smoothly between 15% and 65% of intro
      floodlightRef.current = Math.max(0.08, Math.min(1, (introProgressRef.current - 0.12) * 2.1));
      if (introProgressRef.current >= 1 && !introDoneRef.current) {
        introDoneRef.current = true;
        onIntroComplete();
      }
    } else {
      floodlightRef.current = 1.0;
    }

    // Decay crowd excitement back to calm background buzz
    crowdExcitementRef.current = Math.max(0.12, crowdExcitementRef.current - dt * 0.18);

    if (paused) return;

    const store = useGameStore.getState();
    const b = ballRef.current;

    // 1b. Smooth screen-relative batsman crease movement (Left/Right or A/D)
    if (store.screen === 'match') {
      const moveInput = (heldMoveRef.current.right ? 1 : 0) - (heldMoveRef.current.left ? 1 : 0);
      if (moveInput !== 0 && !shotAnimActiveRef.current) {
        // On TV Broadcast / Bowler cam (looking +Z): screen-right = -X (leg side)
        // On Batsman cam (looking -Z): screen-right = +X (off side)
        const dirSign = store.cameraMode === 'batsman' ? 1 : -1;
        store.setBatterOffsetX(store.batterOffsetX + moveInput * dirSign * 1.95 * dt);
      }
      const targetX = STRIKER_STANCE_POS.x + useGameStore.getState().batterOffsetX;
      const prevX = batterPosRef.current.x;
      const nextX = prevX + (targetX - prevX) * Math.min(1, dt * 13);
      batterPosRef.current.x = nextX;
      batterShuffleSpeedRef.current = dt > 0.001 ? (nextX - prevX) / dt : 0;
    }

    // 2. Advance bowler run-up & trigger ball release at exact end of gather stride
    if (b.phase === 'runup' && activeDeliveryRef.current) {
      const startZ = activeDeliveryRef.current.archetype === 'fast' ? -18.5 : -13.2;
      const releaseZ = activeDeliveryRef.current.releasePos.z;
      runupTimerRef.current += dt;
      const t = Math.min(1, runupTimerRef.current / runupDurationRef.current);
      bowlerPosRef.current.x = activeDeliveryRef.current.releasePos.x;
      bowlerPosRef.current.z = startZ + (releaseZ - startZ) * t;
      b.position.x = bowlerPosRef.current.x + 0.16;
      b.position.y = 1.5 + Math.sin(t * Math.PI * 0.5) * 0.45;
      b.position.z = bowlerPosRef.current.z + 0.18;

      if (t >= 1) {
        bowlerPhaseRef.current = 'follow';
        followTimerRef.current = 0;
        launchDeliveryBall(b, activeDeliveryRef.current, b.landingPrediction);
        audioEngine.playBowlerRelease();
        store.setBallPhase('in_flight');
      }
    } else if (bowlerPhaseRef.current === 'follow') {
      followTimerRef.current += dt;
      bowlerPosRef.current.z += dt * (activeDeliveryRef.current?.archetype === 'fast' ? 3.2 : 1.1) * Math.max(0, 1 - followTimerRef.current * 0.85);
      if (followTimerRef.current > 1.25) {
        bowlerPhaseRef.current = 'idle';
      }
    }

    // 3. Advance 12-state batting FSM, ball-aware footwork preparation, and shot recoil timer!
    const runupProgress =
      b.phase === 'runup' ? Math.min(1, runupTimerRef.current / Math.max(0.1, runupDurationRef.current)) : 0;
    const flightProgress =
      b.phase === 'in_flight' || b.phase === 'bounced'
        ? Math.min(1, b.elapsed / Math.max(0.2, expectedArrivalSecRef.current))
        : 0;

    // Live-adapt footwork plan if player toggles Arrow/Z/X while ball is in flight
    if (
      activeDeliveryRef.current &&
      !battingFSMRef.current.isActiveSwing &&
      (b.phase === 'runup' || b.phase === 'in_flight' || b.phase === 'bounced')
    ) {
      const activeBat = TEAMS.albion.players[store.strikerIndex] ?? TEAMS.albion.players[0];
      battingFSMRef.current.footwork = planBallAwareFootwork({
        delivery: activeDeliveryRef.current,
        bouncePoint: b.bouncePoint ?? b.landingPrediction,
        arrivalPoint: lastArrivalPointRef.current,
        direction: store.shotDirection,
        modifier: store.shotModifier,
        batterBattingRating: activeBat.battingRating,
        batterTimingRating: activeBat.timingRating,
        isLeftOffSide: store.cameraMode !== 'batsman',
      });
    }

    updateFSMDeliveryFlight(battingFSMRef.current, dt, b.phase, runupProgress, flightProgress);

    if (shotAnimActiveRef.current) {
      shotAnimTimerRef.current += dt;
      if (shotAnimTimerRef.current >= shotAnimDurationRef.current || !battingFSMRef.current.isActiveSwing) {
        shotAnimActiveRef.current = false;
      }
    }
    if (impactElapsedRef.current >= 0) {
      impactElapsedRef.current += dt;
      if (impactElapsedRef.current > 0.25) {
        impactElapsedRef.current = -1;
      }
    }

    // 4. Fixed-timestep 240 Hz sub-stepped cricket physics + continuous swept 3D Bat OBB check!
    physicsAccumRef.current += dt;
    const pitch = PITCH_PROFILES[store.pitchType];
    let steps = 0;
    while (physicsAccumRef.current >= PHYSICS.FIXED_DT && steps < 16) {
      const prevBallPos = { ...b.position };

      stepSimulation(
        b,
        strikerStumpsRef.current,
        bowlerStumpsRef.current,
        pitch,
        activeDeliveryRef.current,
        PHYSICS.FIXED_DT,
        {
          onBounce: (speed, isOnPitch) => {
            audioEngine.playPitchBounce(speed, isOnPitch);
            if (!b.wasHit) {
              store.setBallPhase('bounced');
            } else {
              // Ground landing ripple & dust/grass particle burst!
              impactBurstRef.current = {
                pos: { x: b.position.x, y: 0.04, z: b.position.z },
                age: 0,
                active: true,
              };
            }
          },
          onWicket: () => {
            audioEngine.playWicketTimber();
            crowdExcitementRef.current = 1.0;
            umpireSignalRef.current = 'out';
          },
          onOutcome: (outcome, outcomeRuns, commentary) => {
            store.setBallPhase('dead');
            if (!b.wasHit) {
              store.resetTimingMeter();
            }
            if (outcome === 'six') {
              umpireSignalRef.current = 'six';
              crowdExcitementRef.current = 1.0;
              audioEngine.playCrowdReaction('six');
            } else if (outcome === 'four') {
              umpireSignalRef.current = 'four';
              crowdExcitementRef.current = 0.88;
              audioEngine.playCrowdReaction('four');
            } else if (outcome === 'wide') {
              umpireSignalRef.current = 'wide';
            } else if (outcome === 'bowled') {
              umpireSignalRef.current = 'out';
            } else if (outcomeRuns >= 2) {
              crowdExcitementRef.current = 0.45;
              audioEngine.playCrowdReaction('cheer');
            }

            if (activeDeliveryRef.current) {
              store.recordBallOutcome({
                outcome,
                runs: outcomeRuns,
                commentary,
                delivery: activeDeliveryRef.current,
                shot: b.shotPlayed,
                timing: b.timingQuality,
                exitSpeedKmh: b.exitSpeedKmh,
                hitPoint: b.hitPoint,
                landingPoint: { ...b.position },
                bouncePoint: b.bouncePoint,
              });
            }
          },
        },
      );
      // Step intelligent 9-fielder AI in Match mode (catches, dives, slides, stops & throws!)
      if (store.mode === 'match' || store.screen !== 'match') {
        const fldEvt = stepFieldingAI(fieldersRef.current, b, PHYSICS.FIXED_DT);
        if (fldEvt) {
          if (fldEvt.type === 'caught') {
            b.phase = 'dead';
            b.outcome = 'caught';
            b.runsScored = 0;
            b.deadTimer = 0;
            b.commentary = fldEvt.commentary;
            umpireSignalRef.current = 'out';
            crowdExcitementRef.current = 1.0;
            audioEngine.playCrowdReaction('wicket');
            store.setBallPhase('dead');
            store.setTimingGauge(false, 0);
            if (activeDeliveryRef.current) {
              store.recordBallOutcome({
                outcome: 'caught',
                runs: 0,
                commentary: fldEvt.commentary,
                delivery: activeDeliveryRef.current,
                shot: b.shotPlayed,
                timing: b.timingQuality,
                exitSpeedKmh: b.exitSpeedKmh,
                hitPoint: b.hitPoint,
                landingPoint: { ...b.position },
                bouncePoint: b.bouncePoint,
              });
            }
          } else if (fldEvt.type === 'stop') {
            b.phase = 'dead';
            b.outcome = fldEvt.outcome;
            b.runsScored = fldEvt.runs;
            b.deadTimer = 0;
            b.commentary = fldEvt.commentary;
            if (fldEvt.runs >= 2) {
              crowdExcitementRef.current = 0.55;
              audioEngine.playCrowdReaction('cheer');
            }
            store.setBallPhase('dead');
            store.setTimingGauge(false, 0);
            if (activeDeliveryRef.current) {
              store.recordBallOutcome({
                outcome: fldEvt.outcome,
                runs: fldEvt.runs,
                commentary: fldEvt.commentary,
                delivery: activeDeliveryRef.current,
                shot: b.shotPlayed,
                timing: b.timingQuality,
                exitSpeedKmh: b.exitSpeedKmh,
                hitPoint: b.hitPoint,
                landingPoint: { ...b.position },
                bouncePoint: b.bouncePoint,
              });
            }
          } else if (fldEvt.type === 'misfield') {
            store.setCommentary(fldEvt.commentary);
            audioEngine.playCrowdReaction('ooh');
          }
        }
      }

      // Swept 3D Bat OBB continuous collision guard: prevents ANY ball tunneling through the willow!
      if (
        shotAnimActiveRef.current &&
        !shotContactLockedRef.current &&
        !b.wasHit &&
        !b.hitStumps &&
        (b.phase === 'in_flight' || b.phase === 'bounced')
      ) {
        const swingProgress = shotAnimTimerRef.current / Math.max(0.1, shotAnimDurationRef.current);
        if (swingProgress >= 0.14 && swingProgress <= 0.78) {
          const swingPose = getBatterShotPose(shotAnimTypeRef.current, swingProgress, shotAnimModRef.current, -1);
          if (swingPose.batGripLocal && swingPose.batEulerLocal) {
            const obb = computeBatWorldOBB(
              batterPosRef.current,
              swingPose.rootYaw,
              swingPose.batGripLocal,
              swingPose.batEulerLocal,
              { x: 0, y: 0, z: -26 },
            );
            const sweptHit = sweepBallAgainstBatOBB(prevBallPos, b.position, obb);
            if (sweptHit && sweptHit.hit) {
              const resolved = resolveDirectionalShot(store.shotDirection, store.shotModifier, store.cameraMode);
              const batter = TEAMS.albion.players[store.strikerIndex] ?? TEAMS.albion.players[0];
              const res = executePlayerShot(
                b,
                resolved.spec,
                expectedArrivalSecRef.current,
                batter.powerRating,
                batter.timingRating,
                computeAimOffsetRad(store.aimOffset),
                {
                  onBatHit: (exitSpeedKmh, _timing) => {
                    shotContactLockedRef.current = true;
                    impactElapsedRef.current = 0;
                    notifyFSMContact(battingFSMRef.current);
                    contactBurstRef.current = {
                      pos: { ...sweptHit.contactPoint },
                      age: 0,
                      active: true,
                    };
                    const errMs = Math.round((b.elapsed - expectedArrivalSecRef.current) * 1000);
                    const classified = classifyTimingZone(errMs, timingThresholdsRef.current);
                    store.freezeTimingResult(classified.zone, classified.label, errMs, classified.meterPct);
                    audioEngine.playBatCrack(exitSpeedKmh, classified.zone);
                    const pred = predictPostHitTrajectory(b, pitch);
                    assignFieldingRoles(fieldersRef.current, b, pred);
                    store.setBallPhase('hit');
                    store.recordTimingFeedback(classified.zone, errMs, exitSpeedKmh);
                  },
                },
                store.batterOffsetX,
                store.shotModifier,
                resolved.directionRad,
                store.shotDirection,
                timingThresholdsRef.current,
              );
              if (!res.contacted) {
                shotContactLockedRef.current = true;
              }
            }
          }
        }
      }

      physicsAccumRef.current -= PHYSICS.FIXED_DT;
      steps++;
    }

    // 4b. Compute live real-time trajectory telemetry (throttled ~15Hz for zero React lag!)
    if (b.wasHit) {
      const snap = computeShotTelemetry(b, fieldersRef.current, pitch);
      telemetryRef.current = snap;
      if (state.clock.elapsedTime - lastTelemetryPushRef.current > 0.065) {
        lastTelemetryPushRef.current = state.clock.elapsedTime;
        store.setShotTelemetry(snap.state === 'idle' ? null : snap);
      }
    } else if (telemetryRef.current.state !== 'idle' && state.clock.elapsedTime - lastTelemetryPushRef.current > 0.12) {
      telemetryRef.current.state = 'idle';
      lastTelemetryPushRef.current = state.clock.elapsedTime;
      store.setShotTelemetry(null);
    }

    // 5. Update 5-zone timing meter needle synced to EXACT real ideal contact millisecond (~30Hz)
    if (
      (b.phase === 'in_flight' || b.phase === 'bounced') &&
      !b.wasHit &&
      !store.timingFrozen &&
      state.clock.elapsedTime - lastGaugeUpdateRef.current > 0.03
    ) {
      lastGaugeUpdateRef.current = state.clock.elapsedTime;
      const errMs = (b.elapsed - expectedArrivalSecRef.current) * 1000;
      const pct = timingErrorToMeterPct(errMs, timingThresholdsRef.current.meterHalfSpanMs);
      store.setTimingMeterLive(true, pct, timingThresholdsRef.current);
    }
  });

  const activeBatter = TEAMS.albion.players[strikerIndex] ?? TEAMS.albion.players[0];
  const nonStriker = TEAMS.albion.players[(strikerIndex + 1) % TEAMS.albion.players.length];
  const activeBowler = TEAMS.southern.players[activeBowlerIndex] ?? TEAMS.southern.players[0];
  const keeper = TEAMS.southern.players[2];

  const oversStr = `${Math.floor(ballsBowled / 6)}.${ballsBowled % 6}`;
  const lastEventText = recentBalls[0]
    ? recentBalls[0].outcome === 'six'
      ? 'MAXIMUM SIX!'
      : recentBalls[0].outcome === 'four'
        ? 'BOUNDARY FOUR!'
        : recentBalls[0].outcome === 'bowled'
          ? 'WICKET • BOWLED'
          : `${recentBalls[0].speedKmh.toFixed(0)} KM/H`
    : 'CROWN SERIES';

  const isWhiteBall = weather === 'night' || weather === 'evening';

  return (
    <>
      <EnvironmentRig
        weather={weather}
        graphics={graphics}
        floodlightIntensity={floodlightRef.current}
      />

      <CameraDirector
        screen={screen}
        cameraMode={cameraMode}
        ballRef={ballRef}
        introProgressRef={introProgressRef}
      />

      <CricketStadium
        pitchType={pitchType}
        weather={weather}
        graphics={graphics}
        floodlightIntensity={floodlightRef.current}
        crowdExcitement={crowdExcitementRef.current}
        scoreboard={{
          teamCode: TEAMS.albion.code,
          runs,
          wickets,
          oversStr,
          lastEvent: lastEventText,
        }}
        isNets={mode === 'nets' && screen === 'match'}
      />

      {/* Wicket assemblies with dynamic rigid-body tumbling bails & stumps */}
      <Wickets stumpsRef={strikerStumpsRef} />
      <Wickets stumpsRef={bowlerStumpsRef} />

      {/* Leather cricket ball + seam + trail + real aerodynamic landing marker */}
      <BallRenderer
        ballRef={ballRef}
        deliveryRef={activeDeliveryRef}
        showMarker={showTrajectoryAid}
        isWhiteBall={isWhiteBall}
      />

      {/* AAA Real-Time Ball Trajectory Arc, Landing Marker, Interception Ring & Particles */}
      <BallTrajectoryFX
        ballRef={ballRef}
        fieldersRef={fieldersRef}
        telemetryRef={telemetryRef}
        contactBurstRef={contactBurstRef}
        impactBurstRef={impactBurstRef}
      />

      {/* Striker Batsman */}
      <CricketerModel
        role="batter"
        jerseyColor={TEAMS.albion.secondaryColor}
        trouserColor={TEAMS.albion.secondaryColor}
        accentColor={TEAMS.albion.primaryColor}
        helmetColor={TEAMS.albion.primaryColor}
        skinTone={activeBatter.skinTone}
        hairColor={activeBatter.hairColor}
        hasPads
        hasHelmet
        hasBat
        hasGloves
        worldPos={batterPosRef}
        castShadow={graphics !== 'low'}
        poseGetter={(clock) => {
          const fsm = battingFSMRef.current;
          let targetPose: CricketerPose;
          if (fsm.isActiveSwing) {
            const shotPose = getBatterShotPose(
              fsm.shotType,
              fsm.shotProgress,
              fsm.modifier,
              fsm.impactElapsed,
            );
            const prepPose = getBatterFSMPrepPose(fsm, clock, batterShuffleSpeedRef.current, ballRef.current.position);
            if (fsm.shotProgress < 0.14) {
              targetPose = blendPoses(prepPose, shotPose, fsm.shotProgress / 0.14);
            } else if (fsm.shotProgress > 0.78) {
              const idlePose = getBatterStancePose(clock, 0.35, batterShuffleSpeedRef.current);
              targetPose = blendPoses(shotPose, idlePose, (fsm.shotProgress - 0.78) / 0.22);
            } else {
              targetPose = shotPose;
            }
          } else {
            targetPose = getBatterFSMPrepPose(fsm, clock, batterShuffleSpeedRef.current, ballRef.current.position);
          }

          // Smooth exponential skeletal pose blending between frames (liquid-smooth transitions!)
          if (!blendedBatterPoseRef.current) {
            blendedBatterPoseRef.current = targetPose;
            return targetPose;
          }
          const blendSpeed = fsm.isActiveSwing ? 0.52 : 0.22;
          blendedBatterPoseRef.current = blendPoses(blendedBatterPoseRef.current, targetPose, blendSpeed);
          return blendedBatterPoseRef.current;
        }}
      />

      {/* Non-Striker Batsman (hidden in Practice Nets) */}
      {(mode !== 'nets' || screen !== 'match') && (
        <CricketerModel
          role="batter"
          jerseyColor={TEAMS.albion.secondaryColor}
          trouserColor={TEAMS.albion.secondaryColor}
          accentColor={TEAMS.albion.primaryColor}
          helmetColor={TEAMS.albion.primaryColor}
          skinTone={nonStriker.skinTone}
          hairColor={nonStriker.hairColor}
          hasPads
          hasHelmet
          hasBat
          hasGloves
          worldPos={NON_STRIKER_POS}
          castShadow={graphics !== 'low'}
          poseGetter={(clock) => {
            const p = getBatterStancePose(clock + 1.3, 0.2);
            p.rootYaw = 0; // facing striker end
            p.head = { x: 0, y: 0, z: 0 };
            return p;
          }}
        />
      )}

      {/* Active Bowler */}
      <CricketerModel
        role="bowler"
        jerseyColor={TEAMS.southern.secondaryColor}
        trouserColor={TEAMS.southern.secondaryColor}
        accentColor={TEAMS.southern.primaryColor}
        helmetColor={TEAMS.southern.capColor}
        skinTone={activeBowler.skinTone}
        hairColor={activeBowler.hairColor}
        hasCap
        worldPos={bowlerPosRef}
        castShadow={graphics !== 'low'}
        poseGetter={(clock) => {
          const t =
            bowlerPhaseRef.current === 'runup'
              ? Math.min(1, runupTimerRef.current / runupDurationRef.current)
              : bowlerPhaseRef.current === 'follow'
                ? Math.min(1, followTimerRef.current / 1.25)
                : 0;
          return getBowlerPose(bowlerArchetype, bowlerPhaseRef.current, t, clock);
        }}
      />

      {/* Wicketkeeper */}
      <CricketerModel
        role="keeper"
        jerseyColor={TEAMS.southern.secondaryColor}
        trouserColor={TEAMS.southern.secondaryColor}
        accentColor={TEAMS.southern.primaryColor}
        helmetColor={TEAMS.southern.capColor}
        skinTone={keeper.skinTone}
        hairColor={keeper.hairColor}
        hasPads
        hasGloves
        hasCap
        worldPos={KEEPER_POS}
        castShadow={graphics !== 'low'}
        poseGetter={(clock) => getKeeperPose(clock)}
      />

      {/* All 9 Intelligent AI Outfielders */}
      {(mode === 'match' || screen !== 'match') && (
        <FielderGroup fieldersRef={fieldersRef} castShadow={graphics !== 'low'} />
      )}

      {/* Main Standing Umpire */}
      {(mode !== 'nets' || screen !== 'match') && (
        <>
          <CricketerModel
            role="umpire"
            jerseyColor="#2563eb"
            trouserColor="#1e293b"
            accentColor="#f8fafc"
            hasCap
            worldPos={UMPIRE_POS}
            castShadow={graphics !== 'low'}
            poseGetter={(clock) => getUmpirePose(umpireSignalRef.current, clock)}
          />
          <CricketerModel
            role="umpire"
            jerseyColor="#2563eb"
            trouserColor="#1e293b"
            accentColor="#f8fafc"
            hasCap
            worldPos={SQUARE_LEG_UMPIRE_POS}
            castShadow={false}
            poseGetter={(clock) => getUmpirePose('none', clock + 0.8)}
          />
        </>
      )}
    </>
  );
}

export function CricketCanvas() {
  const graphics = useGameStore((s) => s.graphics);
  const setScreen = useGameStore((s) => s.setScreen);

  const dpr: [number, number] =
    graphics === 'ultra' ? [1.5, 2] : graphics === 'high' ? [1, 1.75] : graphics === 'medium' ? [1, 1.25] : [0.8, 1];

  return (
    <div className="canvas-wrapper">
      <Canvas
        shadows={graphics !== 'low'}
        dpr={dpr}
        camera={{ fov: 42, near: 0.2, far: 480, position: [65, 36, -65] }}
        gl={{
          antialias: graphics !== 'low',
          powerPreference: 'high-performance',
          toneMappingExposure: 1.08,
        }}
      >
        <CricketSceneInner
          onIntroComplete={() => {
            if (useGameStore.getState().screen === 'intro') setScreen('menu');
          }}
        />
      </Canvas>
    </div>
  );
}
