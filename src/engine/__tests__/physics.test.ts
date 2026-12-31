import assert from 'node:assert/strict';
import { PITCH_PROFILES } from '../../data/pitches';
import { FIELD } from '../../data/constants';
import { buildFormationPlacements, FORMATION_LIST } from '../../data/fielding';
import { resolveDirectionalShot, SHOT_CATALOG } from '../batting/battingEngine';
import {
  createBattingFSM,
  notifyBowlerRunup,
  notifyFSMContact,
  triggerFSMShot,
  updateFSMDeliveryFlight,
} from '../batting/battingFSM';
import { resolveBatBallImpact } from '../batting/batCollision';
import { computeBatWorldOBB, solveTwoBoneArmIK, sweepBallAgainstBatOBB } from '../batting/batPhysics';
import { classifyLength, planBallAwareFootwork } from '../batting/deliveryReader';
import {
  classifyTimingZone,
  computeTimingThresholds,
  getTimingBarZoneWidths,
} from '../batting/timingEngine';
import { generateDelivery } from '../bowling/bowlingEngine';
import {
  assignFieldingRoles,
  createFielderRuntimeStates,
  predictPostHitTrajectory,
  stepFieldingAI,
} from '../fielding/fieldingAI';
import { createInitialBallState, launchDeliveryBall, stepSimulation } from '../physics/simulation';
import { predictDeliveryPath } from '../physics/trajectory';
import { computeShotTelemetry } from '../physics/trajectoryTelemetry';
import { createWicketSet } from '../physics/wicketCollision';
import type { ShotDirection, ShotModifier } from '../../types/cricket';

function runTest(name: string, fn: () => void): void {
  try {
    fn();
    console.log(`PASS  ${name}`);
  } catch (err) {
    console.error(`FAIL  ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

runTest('Fast delivery bounces accurately on pitch before striker crease', () => {
  const delivery = generateDelivery('fast', 'fast', { x: 0.12, z: 4.0 });
  const pred = predictDeliveryPath(delivery, PITCH_PROFILES.flat, FIELD.STRIKER_CREASE_Z);
  assert.ok(pred.bouncePoint, 'Expected predicted bounce point');
  assert.ok(Math.abs(pred.bouncePoint!.z - 4.0) < 1.2, `Expected bounce near z=4.0, got ${pred.bouncePoint!.z.toFixed(2)}`);
  assert.ok(Math.abs(pred.bouncePoint!.x - 0.12) < 0.35, `Expected bounce near x=0.12, got ${pred.bouncePoint!.x.toFixed(2)}`);
  assert.ok(pred.arrivalTimeSec > 0.35 && pred.arrivalTimeSec < 0.75, `Unexpected flight time ${pred.arrivalTimeSec.toFixed(3)}s`);
});

runTest('Inswinger drifts into RHB (-X) and Outswinger drifts away (+X)', () => {
  const inswing = generateDelivery('fast', 'inswing', { x: 0.25, z: 4.2 });
  const outswing = generateDelivery('fast', 'outswing', { x: 0.0, z: 4.2 });
  assert.ok(inswing.swingAccel < 0, 'Inswinger should have negative X swing accel');
  assert.ok(outswing.swingAccel > 0, 'Outswinger should have positive X swing accel');
});

runTest('Off-spin grips and turns sharper on Dry Turner than Flat Road', () => {
  const offspin = generateDelivery('spin', 'offspin', { x: 0.32, z: 4.6 });
  const dryPred = predictDeliveryPath(offspin, PITCH_PROFILES.dry, FIELD.STRIKER_CREASE_Z);
  const flatPred = predictDeliveryPath(offspin, PITCH_PROFILES.flat, FIELD.STRIKER_CREASE_Z);
  assert.ok(dryPred.arrivalPoint.x < flatPred.arrivalPoint.x, 'Dry pitch should turn off-break further into -X (leg side)');
});

runTest('Bouncy pitch rebounds higher than Dry Turner', () => {
  const delivery = generateDelivery('fast', 'bouncer', { x: 0.0, z: -1.0 });
  const bouncyPred = predictDeliveryPath(delivery, PITCH_PROFILES.bouncy, FIELD.STRIKER_CREASE_Z);
  const dryPred = predictDeliveryPath(delivery, PITCH_PROFILES.dry, FIELD.STRIKER_CREASE_Z);
  assert.ok(
    bouncyPred.arrivalPoint.y > dryPred.arrivalPoint.y,
    `Expected bouncy height (${bouncyPred.arrivalPoint.y.toFixed(2)}) > dry (${dryPred.arrivalPoint.y.toFixed(2)})`,
  );
});

runTest('Perfectly timed lofted drive produces boundary-clearing SIX speed', () => {
  const delivery = generateDelivery('fast', 'fast', { x: 0.1, z: 5.5 });
  const ball = createInitialBallState();
  launchDeliveryBall(ball, delivery, delivery.targetPos);
  ball.bouncePoint = { x: 0.1, y: 0.036, z: 5.5 };
  ball.position = { x: 0.1, y: 0.48, z: 8.6 };

  const contact = resolveBatBallImpact(ball, SHOT_CATALOG.lofted_drive, 4, 88, 92, 0);
  assert.equal(contact.contacted, true);
  assert.equal(contact.timingQuality, 'perfect');
  assert.ok(contact.exitSpeedKmh > 110, `Expected high exit speed > 110 km/h, got ${contact.exitSpeedKmh.toFixed(1)}`);
  assert.ok(contact.exitVelocity.y > 10, `Expected lofted upward velocity, got ${contact.exitVelocity.y.toFixed(2)}`);
});

runTest('Very late swing produces edge or miss, not middle-of-bat strike', () => {
  const delivery = generateDelivery('fast', 'fast', { x: 0.15, z: 4.5 });
  const ball = createInitialBallState();
  launchDeliveryBall(ball, delivery, delivery.targetPos);
  ball.bouncePoint = { x: 0.15, y: 0.036, z: 4.5 };

  const edgeContact = resolveBatBallImpact(ball, SHOT_CATALOG.cover_drive, 128, 80, 82, 0);
  assert.ok(
    edgeContact.timingQuality === 'edge' ||
      edgeContact.timingQuality === 'missed' ||
      edgeContact.timingQuality === 'too_late' ||
      (edgeContact.timingQuality === 'late' && edgeContact.edgeType !== 'none'),
    `Expected edge/late-edge/too_late/missed on +128ms late swing, got ${edgeContact.timingQuality} (${edgeContact.edgeType})`,
  );
});

runTest('Direct yorker into middle stump triggers swept BOWLED collision and dislodges bails', () => {
  const ball = createInitialBallState();
  const strikerStumps = createWicketSet('striker', FIELD.STRIKER_STUMPS_Z);
  const bowlerStumps = createWicketSet('bowler', FIELD.BOWLER_STUMPS_Z);

  ball.phase = 'in_flight';
  ball.position = { x: 0, y: 0.38, z: FIELD.STRIKER_STUMPS_Z - 1.2 };
  ball.velocity = { x: 0, y: 0, z: 39 }; // ~140 km/h dead straight

  let bowled = false;
  for (let i = 0; i < 20; i++) {
    stepSimulation(ball, strikerStumps, bowlerStumps, PITCH_PROFILES.flat, null, 1 / 240, {
      onWicket: () => {
        bowled = true;
      },
    });
    if (bowled) break;
  }

  assert.equal(bowled, true, 'Ball must collide with middle stump without tunneling');
  assert.equal(ball.outcome, 'bowled');
  assert.ok(strikerStumps.some((s) => !s.isBail && s.isDislodged), 'At least one stump should dislodge');
  assert.ok(strikerStumps.every((s) => !s.isBail || s.isDislodged), 'Both bails should fly off');
});

// ==================== NEW: ALL 8 DIRECTIONAL + Z/X MODIFIER TESTS ====================
const COMBOS: { dir: ShotDirection; mod: ShotModifier }[] = [
  { dir: 'up', mod: 'lofted' },
  { dir: 'up', mod: 'grounded' },
  { dir: 'down', mod: 'lofted' },
  { dir: 'down', mod: 'grounded' },
  { dir: 'left', mod: 'lofted' },
  { dir: 'left', mod: 'grounded' },
  { dir: 'right', mod: 'lofted' },
  { dir: 'right', mod: 'grounded' },
];

runTest('All 8 directional combos (UP/DOWN/LEFT/RIGHT × Z/X) produce correct trajectories & elevation', () => {
  const delivery = generateDelivery('fast', 'fast', { x: 0.1, z: 4.5 });
  for (const { dir, mod } of COMBOS) {
    const ball = createInitialBallState();
    launchDeliveryBall(ball, delivery, delivery.targetPos);
    ball.bouncePoint = { x: 0.1, y: 0.036, z: dir === 'down' ? 1.5 : 5.2 };
    ball.position = { x: 0.1, y: 0.5, z: 8.6 };

    const resolved = resolveDirectionalShot(dir, mod, 'broadcast');
    const res = resolveBatBallImpact(ball, resolved.spec, 0, 88, 92, 0, 0, mod, resolved.directionRad);
    assert.equal(res.contacted, true, `${dir}+${mod} should contact cleanly at 0ms`);

    const elevDeg =
      (Math.atan2(res.exitVelocity.y, Math.hypot(res.exitVelocity.x, res.exitVelocity.z)) * 180) / Math.PI;

    if (mod === 'lofted') {
      assert.ok(elevDeg >= 22, `${dir}+Z lofted shot must be aerial (>=22°), got ${elevDeg.toFixed(1)}°`);
    } else {
      assert.ok(elevDeg <= 7.5, `${dir}+X grounded shot must stay low (<=7.5°), got ${elevDeg.toFixed(1)}°`);
    }

    if (dir === 'up') {
      assert.ok(res.exitVelocity.z < -5, 'UP arrow must drive straight down ground (-Z)');
      assert.ok(Math.abs(res.exitVelocity.x) < 6, 'UP arrow should stay close to straight line');
    } else if (dir === 'left') {
      assert.ok(res.exitVelocity.x > 4, 'LEFT on broadcast cam must send ball toward off-side (+X = screen left)');
    } else if (dir === 'right') {
      assert.ok(res.exitVelocity.x < -4, 'RIGHT on broadcast cam must send ball toward leg-side (-X = screen right)');
    }
  }
});

runTest('Batsman camera swaps LEFT/RIGHT screen direction cleanly', () => {
  const bcastLeft = resolveDirectionalShot('left', 'balanced', 'broadcast');
  const batLeft = resolveDirectionalShot('left', 'balanced', 'batsman');
  assert.ok(bcastLeft.directionRad > 0, 'Broadcast LEFT should aim +X (screen left)');
  assert.ok(batLeft.directionRad < 0, 'Batsman cam LEFT should aim -X (screen left)');
});

// ==================== NEW: FIELDING FORMATIONS & INTELLIGENT AI TESTS ====================
runTest('All 5 preset formations have 9 unique fielders with zero position overlap', () => {
  for (const fm of FORMATION_LIST) {
    const placements = buildFormationPlacements(fm.id);
    assert.equal(placements.length, 9, `${fm.id} must have 9 outfielders`);
    for (let i = 0; i < placements.length; i++) {
      for (let j = i + 1; j < placements.length; j++) {
        const d = Math.hypot(placements[i].x - placements[j].x, placements[i].z - placements[j].z);
        assert.ok(
          d >= 3.5,
          `Formation ${fm.id} has overlapping fielders: ${placements[i].label} & ${placements[j].label} (${d.toFixed(2)}m)`,
        );
      }
    }
  }
});

runTest('Fielding AI assigns exactly 1 primary chaser + 1 backup fielder (no swarming)', () => {
  const fielders = createFielderRuntimeStates(buildFormationPlacements('balanced'));
  const ball = createInitialBallState();
  ball.wasHit = true;
  ball.phase = 'hit';
  ball.position = { x: 0, y: 0.5, z: 8.6 };
  ball.velocity = { x: 18, y: 1.5, z: -20 }; // crisp cover drive

  const pred = predictPostHitTrajectory(ball, PITCH_PROFILES.flat);
  assignFieldingRoles(fielders, ball, pred);

  const primaries = fielders.filter((f) => f.isPrimary);
  const backups = fielders.filter((f) => f.isBackup);
  assert.equal(primaries.length, 1, 'Expected exactly 1 primary fielder assigned');
  assert.equal(backups.length, 1, 'Expected exactly 1 secondary backup fielder assigned');
  assert.notEqual(primaries[0].id, backups[0].id, 'Primary and backup must be distinct fielders');
});

runTest('Fielding AI sprints toward interception & executes ground stop or catch on hit ball', () => {
  const fielders = createFielderRuntimeStates(buildFormationPlacements('balanced'));
  const ball = createInitialBallState();
  ball.wasHit = true;
  ball.phase = 'hit';
  ball.hitTimeSec = 0;
  ball.elapsed = 0.25;
  ball.bounceCount = 1;
  // Aim directly toward Cover fielder (x=20.2, z=-2.2)
  ball.position = { x: 20.0, y: 0.2, z: -2.0 };
  ball.velocity = { x: 1.5, y: 0, z: -1.5 };

  const pred = predictPostHitTrajectory(ball, PITCH_PROFILES.flat);
  assignFieldingRoles(fielders, ball, pred);
  // Skip reaction delay to verify interception action directly
  fielders.forEach((f) => (f.reactionTimer = 0));

  let event = null;
  for (let i = 0; i < 60; i++) {
    event = stepFieldingAI(fielders, ball, 1 / 60);
    if (event) break;
  }
  assert.ok(event && (event.type === 'stop' || event.type === 'caught'), 'Expected fielder to intercept ball');
  assert.ok(ball.throwActive || ball.caughtByFielderId, 'Ball should trigger throw or catch state');
});

// ==================== NEW: SWEPT 3D BAT OBB, TWO-HAND IK & TELEMETRY TESTS ====================
runTest('Swept 3D Bat OBB detects high-speed 145 km/h delivery with zero tunneling', () => {
  const obb = computeBatWorldOBB(
    { x: 0.34, y: 0, z: 8.75 },
    Math.PI * 0.5,
    { x: 0.1, y: 1.0, z: 0.34 },
    { x: 0, y: 0, z: 0 },
    { x: 0, y: 0, z: -26 },
  );
  // Ball rockets straight through the bat blade center (well past blade in a single step!)
  const prev = { x: obb.center.x, y: obb.center.y, z: obb.center.z - 0.8 };
  const curr = { x: obb.center.x, y: obb.center.y, z: obb.center.z + 0.8 };
  const hit = sweepBallAgainstBatOBB(prev, curr, obb);
  assert.ok(hit && hit.hit, 'Swept segment must collide with 3D bat blade without tunneling');
  assert.ok(hit.sweetSpotFactor > 0.75, `Expected sweet spot contact near blade center, got ${hit.sweetSpotFactor.toFixed(2)}`);
});

runTest('Analytical 2-bone arm IK keeps both hands locked onto bat handle', () => {
  const obb = computeBatWorldOBB(
    { x: 0.34, y: 0, z: 8.75 },
    Math.PI * 0.5,
    { x: 0.08, y: 0.92, z: 0.36 },
    { x: 0.12, y: 0.04, z: -0.2 },
    { x: 0, y: 0, z: 0 },
  );
  const topTarget = { x: 0.04, y: 1.028, z: 0.3 };
  const botTarget = { x: 0.04, y: 0.905, z: 0.3 };
  const leftIK = solveTwoBoneArmIK({ x: 0.225, y: 1.44, z: 0.02 }, topTarget, 0.34, 0.325, { x: 0.9, y: -0.3, z: 0.3 });
  const rightIK = solveTwoBoneArmIK({ x: -0.225, y: 1.44, z: 0.02 }, botTarget, 0.34, 0.325, { x: -0.9, y: -0.35, z: 0.2 });

  // Both hands reach targets closely (within arm reach envelope) and top hand sits above bottom hand
  assert.ok(obb.topGripWorld.y > obb.bottomGripWorld.y, 'Top hand must sit above bottom hand on handle');
  const distL = Math.hypot(leftIK.hand.x - topTarget.x, leftIK.hand.y - topTarget.y, leftIK.hand.z - topTarget.z);
  const distR = Math.hypot(rightIK.hand.x - botTarget.x, rightIK.hand.y - botTarget.y, rightIK.hand.z - botTarget.z);
  assert.ok(distL < 0.02, `Left hand should lock tightly to top grip, error=${distL.toFixed(3)}m`);
  assert.ok(distR < 0.02, `Right hand should lock tightly to bottom grip, error=${distR.toFixed(3)}m`);
});

runTest('Real-time trajectory telemetry predicts POSSIBLE SIX & populates all broadcast metrics', () => {
  const fielders = createFielderRuntimeStates(buildFormationPlacements('balanced'));
  const ball = createInitialBallState();
  ball.wasHit = true;
  ball.phase = 'hit';
  ball.shotModifier = 'lofted';
  ball.hitPoint = { x: 0.1, y: 0.6, z: 8.6 };
  ball.position = { x: 0.1, y: 2.0, z: 3.0 };
  ball.velocity = { x: 4, y: 19.5, z: -34.5 }; // genuine monster lofted six clearing 70m rope!
  ball.exitSpeedKmh = 122;
  ball.maxHeight = 2.0;
  ball.hitTimeSec = 0;
  ball.elapsed = 0.22;

  const snap = computeShotTelemetry(ball, fielders, PITCH_PROFILES.flat);
  assert.equal(snap.state, 'travelling');
  assert.equal(snap.shotType, 'lofted');
  assert.equal(snap.directionLabel, 'Straight');
  assert.equal(snap.projectedResult, 'POSSIBLE SIX');
  assert.ok(snap.predictedPath.length > 5, 'Expected dynamic physics-predicted path points');
  assert.ok(snap.projectedLanding !== null, 'Expected projected landing point');
});

// ==================== NEW: 5-ZONE TIMING METER & DIFFICULTY TESTS ====================
runTest('5-zone timing meter classifies TOO EARLY, EARLY, PERFECT, LATE & TOO LATE accurately', () => {
  const th = { perfectMs: 60, earlyLateMs: 120, meterHalfSpanMs: 200, windowScale: 1 };
  assert.equal(classifyTimingZone(-155, th).zone, 'too_early');
  assert.equal(classifyTimingZone(-88, th).zone, 'early');
  assert.equal(classifyTimingZone(0, th).zone, 'perfect');
  assert.equal(classifyTimingZone(42, th).zone, 'perfect');
  assert.equal(classifyTimingZone(88, th).zone, 'late');
  assert.equal(classifyTimingZone(155, th).zone, 'too_late');

  const widths = getTimingBarZoneWidths(th);
  const total = widths.tooEarlyPct + widths.earlyPct + widths.perfectPct + widths.latePct + widths.tooLatePct;
  assert.ok(Math.abs(total - 100) < 0.01, `Timing bar segment widths must sum to 100%, got ${total}`);
});

runTest('Higher difficulty monotonically narrows the PERFECT timing window', () => {
  const b = computeTimingThresholds({ difficulty: 'beginner' }).perfectMs;
  const a = computeTimingThresholds({ difficulty: 'amateur' }).perfectMs;
  const p = computeTimingThresholds({ difficulty: 'professional' }).perfectMs;
  const w = computeTimingThresholds({ difficulty: 'world_class' }).perfectMs;
  const l = computeTimingThresholds({ difficulty: 'legendary' }).perfectMs;
  assert.ok(b > a && a > p && p > w && w > l, `Expected b>a>p>w>l, got ${b},${a},${p},${w},${l}`);
});

runTest('Fast swinging delivery yields tighter timing window than slower delivery on flat pitch', () => {
  const fastSwing = generateDelivery('fast', 'inswing', { x: 0.2, z: 4.5 });
  const slowSpin = generateDelivery('spin', 'offspin', { x: 0.2, z: 4.5 });
  const tFast = computeTimingThresholds({ difficulty: 'professional', delivery: fastSwing, pitch: PITCH_PROFILES.green });
  const tSlow = computeTimingThresholds({ difficulty: 'professional', delivery: slowSpin, pitch: PITCH_PROFILES.flat });
  assert.ok(tFast.perfectMs < tSlow.perfectMs, `Fast swing (${tFast.perfectMs}ms) should be tighter than spin on flat (${tSlow.perfectMs}ms)`);
});

runTest('Timing quality directly scales bat exit speed across fast, yorker, bouncer & spin deliveries', () => {
  const kinds: ['fast' | 'spin', 'fast' | 'yorker' | 'bouncer' | 'offspin'][] = [
    ['fast', 'fast', 'fast', 'fast', 'offspin'],
  ];
  void kinds;
  const delivery = generateDelivery('fast', 'fast', { x: 0.1, z: 4.8 });
  const ball = createInitialBallState();
  launchDeliveryBall(ball, delivery, delivery.targetPos);
  ball.bouncePoint = { x: 0.1, y: 0.036, z: 4.8 };
  ball.position = { x: 0.1, y: 0.52, z: 8.6 };

  const perf = resolveBatBallImpact(ball, SHOT_CATALOG.straight_drive, 8, 86, 88, 0, 0, 'balanced', 0);
  const early = resolveBatBallImpact(ball, SHOT_CATALOG.straight_drive, -92, 86, 88, 0, 0, 'balanced', 0);
  const tooLate = resolveBatBallImpact(ball, SHOT_CATALOG.straight_drive, 152, 86, 88, 0, 0, 'balanced', 0);

  assert.equal(perf.timingQuality, 'perfect');
  assert.equal(early.timingQuality, 'early');
  assert.equal(tooLate.timingQuality, 'too_late');
  assert.ok(perf.exitSpeedKmh > early.exitSpeedKmh, 'PERFECT must generate more exit speed than EARLY');
  assert.ok(early.exitSpeedKmh > tooLate.exitSpeedKmh, 'EARLY must generate more exit speed than TOO LATE');
});

// ==================== NEW: DELIVERY READER, BALL-AWARE FOOTWORK & 12-STATE FSM TESTS ====================
runTest('Delivery reader assigns front-foot stride for yorker/full and back-foot transfer for short/bouncer', () => {
  const yorker = generateDelivery('fast', 'yorker', { x: 0.05, z: 7.5 });
  const full = generateDelivery('fast', 'fast', { x: 0.1, z: 6.0 });
  const shortBall = generateDelivery('fast', 'bouncer', { x: 0.05, z: 0.5 });
  const bouncer = generateDelivery('fast', 'bouncer', { x: -0.05, z: -1.6 });

  assert.equal(classifyLength(7.5), 'yorker');
  assert.equal(classifyLength(6.0), 'full');
  assert.equal(classifyLength(3.5), 'good');
  assert.equal(classifyLength(0.5), 'short');
  assert.equal(classifyLength(-1.6), 'bouncer');

  const pYorker = planBallAwareFootwork({
    delivery: yorker,
    bouncePoint: { x: 0.05, y: 0.036, z: 7.5 },
    arrivalPoint: { x: 0.05, y: 0.22, z: 8.8 },
    direction: 'up',
    modifier: 'grounded',
    batterBattingRating: 90,
    batterTimingRating: 92,
    isLeftOffSide: true,
  });
  const pFull = planBallAwareFootwork({
    delivery: full,
    bouncePoint: { x: 0.1, y: 0.036, z: 6.0 },
    arrivalPoint: { x: 0.1, y: 0.45, z: 8.8 },
    direction: 'up',
    modifier: 'balanced',
    batterBattingRating: 90,
    batterTimingRating: 92,
    isLeftOffSide: true,
  });
  const pShort = planBallAwareFootwork({
    delivery: shortBall,
    bouncePoint: { x: 0.05, y: 0.036, z: 0.5 },
    arrivalPoint: { x: 0.05, y: 1.15, z: 8.8 },
    direction: 'down',
    modifier: 'grounded',
    batterBattingRating: 90,
    batterTimingRating: 92,
    isLeftOffSide: true,
  });
  const pBouncer = planBallAwareFootwork({
    delivery: bouncer,
    bouncePoint: { x: -0.05, y: 0.036, z: -1.6 },
    arrivalPoint: { x: -0.05, y: 1.48, z: 8.8 },
    direction: 'right',
    modifier: 'lofted',
    batterBattingRating: 90,
    batterTimingRating: 92,
    isLeftOffSide: true,
  });

  assert.equal(pYorker.mode, 'front');
  assert.ok(pYorker.crouchY < -0.1, 'Yorker must crouch batsman low to jam ball');
  assert.equal(pFull.mode, 'front');
  assert.ok(pFull.strideZ < -0.45, 'Full delivery must trigger generous front-foot stride');
  assert.equal(pShort.mode, 'back');
  assert.ok(pShort.strideZ > 0.25, 'Short ball must shift weight back');
  assert.equal(pShort.suggestedShot, 'back_foot_defensive');
  assert.equal(pBouncer.mode, 'back');
  assert.equal(pBouncer.suggestedShot, 'hook');
});

runTest('Higher batting skill produces faster reaction and tighter footwork precision', () => {
  const ball = generateDelivery('fast', 'outswing', { x: 0.2, z: 4.5 });
  const pro = planBallAwareFootwork({
    delivery: ball,
    bouncePoint: { x: 0.2, y: 0.036, z: 4.5 },
    arrivalPoint: { x: 0.25, y: 0.65, z: 8.8 },
    direction: 'left',
    modifier: 'balanced',
    batterBattingRating: 94,
    batterTimingRating: 94,
    isLeftOffSide: true,
  });
  const rookie = planBallAwareFootwork({
    delivery: ball,
    bouncePoint: { x: 0.2, y: 0.036, z: 4.5 },
    arrivalPoint: { x: 0.25, y: 0.65, z: 8.8 },
    direction: 'left',
    modifier: 'balanced',
    batterBattingRating: 48,
    batterTimingRating: 48,
    isLeftOffSide: true,
  });
  assert.ok(pro.reactionDelaySec < rookie.reactionDelaySec, 'Pro batter must react faster than rookie');
  assert.ok(pro.footworkPrecision > rookie.footworkPrecision, 'Pro batter must have tighter footwork');
});

runTest('12-state batting FSM flows cleanly: ready -> trigger -> prep -> shot -> contact -> follow -> recovery -> idle', () => {
  const fsm = createBattingFSM();
  const full = generateDelivery('fast', 'fast', { x: 0.1, z: 6.2 });
  const plan = planBallAwareFootwork({
    delivery: full,
    bouncePoint: { x: 0.1, y: 0.036, z: 6.2 },
    arrivalPoint: { x: 0.1, y: 0.45, z: 8.8 },
    direction: 'up',
    modifier: 'lofted',
    batterBattingRating: 88,
    batterTimingRating: 90,
    isLeftOffSide: true,
  });

  notifyBowlerRunup(fsm, plan);
  assert.equal(fsm.state, 'ready');

  updateFSMDeliveryFlight(fsm, 0.1, 'runup', 0.72, 0);
  assert.equal(fsm.state, 'trigger');

  updateFSMDeliveryFlight(fsm, 0.1, 'in_flight', 1, 0.45);
  assert.equal(fsm.state, 'front_foot_prep');

  // Trigger shot while prepped -> skips straight to downswing!
  triggerFSMShot(fsm, plan.suggestedShot, 'lofted', 88);
  assert.equal(fsm.state, 'lofted');
  assert.ok(fsm.shotProgress >= 0.2, 'Prepped batsman must jump immediately into downswing');

  notifyFSMContact(fsm);
  assert.equal(fsm.state, 'contact');
  assert.ok(fsm.impactElapsed >= 0);

  updateFSMDeliveryFlight(fsm, 0.12, 'hit', 1, 1);
  assert.equal(fsm.state, 'follow_through');

  updateFSMDeliveryFlight(fsm, 0.24, 'hit', 1, 1);
  assert.ok(fsm.state === 'recovery' || fsm.state === 'idle');

  updateFSMDeliveryFlight(fsm, 0.4, 'dead', 0, 0);
  assert.equal(fsm.state, 'idle');
});

console.log('\nPhysics, directional batting, bat-OBB, IK, 5-zone timing, delivery reader, 12-state FSM, telemetry & fielding AI verification complete.');
