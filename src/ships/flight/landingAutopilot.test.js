import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createShipLandingAutopilot,
  LANDING_BRAKING_ACCELERATION_MPS2,
  LANDING_MAX_APPROACH_SPEED_MPS,
  applyLandingBrakingEnvelope
} from './landingAutopilot.js';

function createFixture() {
  let received = null;
  const kernel = {
    calculateLandingGuidanceMeters(args) {
      received = args;
      return {
        altitudeMeters: 0,
        lateralErrorMeters: 0,
        desiredVelocityMetersPerSecond: [0, 0, 0],
        phase: 'flare'
      };
    }
  };
  const autopilot = createShipLandingAutopilot(kernel);
  assert.equal(autopilot.arm({ id: 'test-site' }), true);
  const sample = (altitudeMeters) => autopilot.update({
    positionMeters: [0, 23.94 + altitudeMeters, 0],
    velocityMetersPerSecond: [0, 0, 0],
    targetPositionMeters: [0, 23.94, 0],
    surfaceNormal: [0, 1, 0],
    shipForwardLocal: [0, 0, 1],
    shipUpLocal: [0, 1, 0],
    targetNorthLocal: [0, 0, 1],
    source: 'test',
    coordinateFrame: 'platform-local-metric'
  });
  return { sample, received: () => received };
}

test('landing autopilot uses a braking-distance speed envelope instead of a 40 m/s ceiling', () => {
  const fixture = createFixture();
  const guidance = fixture.sample(1000);
  const expected = Math.sqrt((1000 - 5) * 2 * LANDING_BRAKING_ACCELERATION_MPS2);
  assert.ok(Math.abs(fixture.received().maximumDescentSpeed - expected) < 1e-9);
  assert.ok(fixture.received().maximumDescentSpeed > 40);
  assert.equal(guidance.actuationEnabled, true);
  assert.equal(guidance.authority, 'closed-loop-actuation');
});

test('landing autopilot caps high-altitude approach speed while preserving braking margin', () => {
  const fixture = createFixture();
  fixture.sample(24000);
  assert.equal(fixture.received().maximumDescentSpeed, LANDING_MAX_APPROACH_SPEED_MPS);
  const stoppingDistance = LANDING_MAX_APPROACH_SPEED_MPS ** 2 /
    (2 * LANDING_BRAKING_ACCELERATION_MPS2);
  assert.ok(stoppingDistance < 24000 - 5);
});

test('landing autopilot reduces descent speed as it enters the flare', () => {
  const fixture = createFixture();
  fixture.sample(10);
  assert.ok(fixture.received().maximumDescentSpeed > 1.5);
  assert.ok(fixture.received().maximumDescentSpeed < 40);
  fixture.sample(2);
  assert.equal(fixture.received().maximumDescentSpeed, 1.5);
});

test('landing autopilot commands counter-thrust instead of disengaging outside the braking envelope', () => {
  const guidance = {
    altitudeMeters: 2000,
    desiredVelocityMetersPerSecond: [0, -300, 0],
    phase: 'approach'
  };
  const result = applyLandingBrakingEnvelope(guidance, [0, -300, 0]);
  assert.equal(result.safe, false);
  assert.equal(result.requiredBrakingDistanceMeters, 2502);
  assert.deepEqual(result.guidance.desiredVelocityMetersPerSecond, [0, 0, 0]);
  assert.equal(result.guidance.phase, 'braking');
});

test('landing autopilot leaves guidance unchanged inside the braking envelope', () => {
  const guidance = {
    altitudeMeters: 3000,
    desiredVelocityMetersPerSecond: [1, -100, 2],
    phase: 'approach'
  };
  const result = applyLandingBrakingEnvelope(guidance, [0, -100, 0]);
  assert.equal(result.safe, true);
  assert.equal(result.guidance, guidance);
});
