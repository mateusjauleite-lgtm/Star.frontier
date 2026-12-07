import test from 'node:test';
import assert from 'node:assert/strict';
import { createCameraInputController } from './cameraInputController.js';

function fixture() {
  const state = { camera: 2, cameraZoom: 1, view: { x: 0, y: 0 }, aim: { x: 0, y: 0 } };
  const modes = { ship: 2, character: 'third-person' };
  const cameraState = {
    setShipMode(value) { modes.ship = value; },
    setCharacterMode(value) { modes.character = value; }
  };
  const THREE = {
    MathUtils: {
      clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
      euclideanModulo: (n, m) => ((n % m) + m) % m
    }
  };
  return { state, modes, input: createCameraInputController({ state, cameraState, THREE }) };
}

test('camera zoom input clamps external camera distance to safe bounds', () => {
  const { state, input } = fixture();
  assert.equal(input.setZoom(0.1), true);
  assert.equal(state.cameraZoom, 0.6);
  assert.equal(input.setZoom(9), true);
  assert.equal(state.cameraZoom, 4);
});

test('camera zoomBy applies pinch and wheel factors without accepting invalid values', () => {
  const { state, input } = fixture();
  assert.equal(input.zoomBy(0.5), true);
  assert.equal(state.cameraZoom, 0.6);
  assert.equal(input.zoomBy(2), true);
  assert.equal(state.cameraZoom, 1.2);
  assert.equal(input.zoomBy(0), false);
  assert.equal(input.setZoom(Number.NaN), false);
});
