import test from 'node:test';
import assert from 'node:assert/strict';
import { createPositronicKernel } from './positronicKernel.js';

test('kernel positrônico calcula deslocamento normalizado e preserva a velocidade', () => {
  const kernel = createPositronicKernel();
  assert.equal(kernel.backend, 'javascript-fallback');
  assert.deepEqual(kernel.movementDelta(0, 1, 2, 0.5), [0, -1]);
  const diagonal = kernel.movementDelta(1, 1, 2, 1);
  assert.ok(Math.abs(Math.hypot(...diagonal) - 2) < 1e-12);
});

test('kernel rejeita entradas inválidas e encerra com segurança', () => {
  const kernel = createPositronicKernel();
  assert.equal(kernel.movementDelta(NaN, 0, 2, 1), null);
  assert.deepEqual(kernel.movementDelta(0, 0, 2, 1), [0, 0]);
  kernel.dispose();
  assert.equal(kernel.movementDelta(1, 0, 2, 1), null);
});
