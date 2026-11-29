import test from 'node:test';
import assert from 'node:assert/strict';
import { createCharacterManager } from './characterManager.js';

function fixture() {
  const saved = [];
  let id = 0;
  const manager = createCharacterManager({
    now: () => '2026-11-29T00:00:00.000Z',
    createId: () => `generated-${++id}`,
    persist: value => saved.push(value)
  });
  return { manager, saved };
}

test('creates a default persistent profile when no roster exists', () => {
  const { manager } = fixture();
  assert.equal(manager.getActiveId(), 'player-primary');
  assert.equal(manager.getActive().name, 'Explorador');
});

test('creates and selects independent character profiles', () => {
  const { manager, saved } = fixture();
  const created = manager.create({ id: 'alexia', name: 'Alexia', kind: 'companion' });
  assert.equal(created.accepted, true);
  assert.equal(manager.select('alexia').accepted, true);
  assert.equal(manager.getActive().kind, 'companion');
  assert.equal(saved.at(-1).activeCharacterId, 'alexia');
  assert.equal(manager.get('player-primary').name, 'Explorador');
});

test('rejects duplicate IDs, missing profiles and removal of active/last profile', () => {
  const { manager } = fixture();
  assert.equal(manager.create({ id: 'player-primary', name: 'Duplicado' }).accepted, false);
  assert.equal(manager.select('missing').accepted, false);
  assert.equal(manager.remove('player-primary').reason, 'last-character');
  manager.create({ id: 'alexia', name: 'Alexia', kind: 'companion' });
  assert.equal(manager.remove('player-primary').reason, 'cannot-remove-active-character');
  assert.equal(manager.remove('alexia').accepted, true);
});

test('updates data without replacing identity and restores a saved roster', () => {
  const { manager } = fixture();
  manager.create({ id: 'alexia', name: 'Alexia', kind: 'companion', data: { outfit: 'standard' } });
  manager.update('alexia', { data: { outfit: 'science' } });
  const saved = manager.snapshot();
  const other = createCharacterManager();
  assert.equal(other.restore(saved), true);
  assert.equal(other.getActiveId(), 'player-primary');
  assert.deepEqual(other.get('alexia').data, { outfit: 'science' });
});
