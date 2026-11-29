import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createProceduralShip, getProceduralShipProfiles } from './shipGenerator.js';

test('creates a ship group with stable metadata and a bounded mesh count', () => {
  const ship = createProceduralShip({ THREE, seed: 42, classId: 'escort' });
  assert.equal(ship.isGroup, true);
  assert.equal(ship.userData.proceduralShip.classId, 'escort');
  assert.equal(ship.userData.proceduralShip.seed, 42);
  assert.ok(ship.children.length >= 10);
  assert.ok(ship.children.length < 40);
  ship.userData.disposeProceduralShip();
});

test('same seed and profile produce the same detail layout', () => {
  const first = createProceduralShip({ THREE, seed: 1234, classId: 'scout' });
  const second = createProceduralShip({ THREE, seed: 1234, classId: 'scout' });
  const signature = ship => ship.children.map(child => [
    child.name,
    Number(child.position.x.toFixed(5)),
    Number(child.position.y.toFixed(5)),
    Number(child.position.z.toFixed(5))
  ]);
  assert.deepEqual(signature(first), signature(second));
  first.userData.disposeProceduralShip();
  second.userData.disposeProceduralShip();
});

test('unknown classes safely fall back to scout and profiles are copied', () => {
  const ship = createProceduralShip({ THREE, seed: 8, classId: 'unknown' });
  assert.equal(ship.userData.proceduralShip.classId, 'scout');
  const profiles = getProceduralShipProfiles();
  profiles.scout.length = 999;
  assert.equal(getProceduralShipProfiles().scout.length, 34);
  ship.userData.disposeProceduralShip();
});

test('rejects missing Three.js dependency', () => {
  assert.throws(() => createProceduralShip(), /Three.js/);
});
