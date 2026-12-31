import assert from 'node:assert/strict';
import { PITCH_PROFILES } from '../../data/pitches';
import { FIELD } from '../../data/constants';
import { SHOT_CATALOG } from '../batting/battingEngine';
import { resolveBatBallImpact } from '../batting/batCollision';
import { generateDelivery } from '../bowling/bowlingEngine';
import { createInitialBallState, launchDeliveryBall, stepSimulation } from '../physics/simulation';
import { predictDeliveryPath } from '../physics/trajectory';
import { createWicketSet } from '../physics/wicketCollision';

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
    edgeContact.timingQuality === 'edge' || edgeContact.timingQuality === 'missed',
    `Expected edge/missed on +128ms late swing, got ${edgeContact.timingQuality}`,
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

console.log('\nPhysics verification complete.');
