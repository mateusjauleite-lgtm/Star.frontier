import test from 'node:test';
import assert from 'node:assert/strict';
import { createEnergyMatrixSystem } from './energyMatrixSystem.js';
import { createWarpCorePowerSystem } from './warpCorePowerSystem.js';
import { createShipShieldSystem } from './shieldSystem.js';
import { createDeflectorRuntimeSystem } from './deflectorRuntimeSystem.js';

test('matriz converte material refinado em plasma antes do ciclo do núcleo', () => {
  const state = { refinedDilithium: 5, plasma: 0 };
  const matrix = createEnergyMatrixSystem({ state });
  matrix.initialize();
  const snapshot = matrix.update(1);
  assert.ok(Math.abs(state.matrixDilithiumConsumedTotal - 0.18) < 1e-12);
  assert.ok(Math.abs(state.plasma - 0.18) < 1e-12);
  assert.equal(snapshot.online, true);
  assert.equal(snapshot.plasma.convertedThisFrame, 0.18);
  assert.equal(state.refinedDilithium, 4.82);
});

test('núcleo recebe plasma e devolve energia EPS à matriz de distribuição', () => {
  const state = { refinedDilithium: 5, plasma: 0 };
  const matrix = createEnergyMatrixSystem({ state });
  const core = createWarpCorePowerSystem({ state, matrixSystem: matrix });
  matrix.initialize();
  matrix.update(1);
  const generated = core.update(1);
  const distribution = matrix.snapshot();
  assert.equal(generated.generatedThisFrame, 16);
  assert.equal(distribution.generatedThisFrame, 16);
  assert.ok(distribution.buses.operations.energy > 0);
  assert.ok(distribution.buses.deflector.energy > 0);
  assert.ok(distribution.buses.shields.energy > 0);
  assert.ok(distribution.buses.auxiliary.energy > 0);
});

test('barramento dedicado do defletor não consome a reserva de dobra', () => {
  const state = { refinedDilithium: 5, plasma: 0 };
  const matrix = createEnergyMatrixSystem({ state });
  const core = createWarpCorePowerSystem({ state, matrixSystem: matrix });
  matrix.initialize();
  matrix.update(1);
  core.update(1);
  const warpBefore = matrix.powerBuses.warp.snapshot().energy;
  const deflectorBefore = matrix.powerBuses.deflector.snapshot().energy;
  const delivered = matrix.powerBuses.deflector.draw(0.5, 1);
  assert.equal(delivered, 0.5);
  assert.equal(matrix.powerBuses.warp.snapshot().energy, warpBefore);
  assert.equal(matrix.powerBuses.deflector.snapshot().energy, deflectorBefore - 0.5);
});

test('barramento de operações fornece energia real ao transporte e informa insuficiência', () => {
  const state = { refinedDilithium: 5, plasma: 0 };
  const matrix = createEnergyMatrixSystem({ state });
  const core = createWarpCorePowerSystem({ state, matrixSystem: matrix });
  matrix.initialize();
  matrix.update(1);
  core.update(1);
  const available = state.warpCoreOperationsBuffer;
  const delivered = state.requestOperationsPower(2, 1);
  assert.equal(delivered, 2);
  assert.equal(state.warpCoreOperationsBuffer, available - 2);
  const partial = state.requestOperationsPower(1000, 1);
  assert.ok(partial > 0 && partial < 1000);
  assert.equal(state.warpCoreOperationsBuffer, 0);
});

test('núcleo do defletor carrega pelo barramento dedicado da matriz, sem drenar WARP', () => {
  const state = { refinedDilithium: 5, plasma: 0 };
  const matrix = createEnergyMatrixSystem({ state });
  const core = createWarpCorePowerSystem({ state, matrixSystem: matrix });
  matrix.initialize();
  matrix.update(1);
  core.update(1);
  const warpBefore = matrix.powerBuses.warp.snapshot().energy;
  const deflectorBefore = matrix.powerBuses.deflector.snapshot().energy;
  const deflector = createDeflectorRuntimeSystem({
    state,
    powerBus: matrix.powerBuses.deflector,
    persist: () => {},
    readInputs: () => ({})
  });
  deflector.initialize();
  const telemetry = deflector.update(0.1);
  assert.ok(telemetry.transferAmount > 0);
  assert.equal(matrix.powerBuses.warp.snapshot().energy, warpBefore);
  assert.ok(matrix.powerBuses.deflector.snapshot().energy < deflectorBefore);
});

test('escudos consomem o barramento EPS próprio sem retirar energia das operações', () => {
  const state = { refinedDilithium: 5, plasma: 0, shield: 50 };
  const matrix = createEnergyMatrixSystem({ state });
  const core = createWarpCorePowerSystem({ state, matrixSystem: matrix });
  matrix.initialize();
  matrix.update(1);
  core.update(1);
  const operationsBefore = matrix.powerBuses.operations.snapshot().energy;
  state.requestShieldPower = (amount, dt) => matrix.powerBuses.shields.draw(amount, dt);
  const shields = createShipShieldSystem(state);
  const status = shields.update(0.1);
  assert.equal(status.powerAvailable, true);
  assert.equal(status.powerBus, 'shields');
  assert.ok(status.powerDrawThisFrame > 0);
  assert.equal(matrix.powerBuses.operations.snapshot().energy, operationsBefore);
});

test('matriz continua distribuindo a reserva EPS armazenada quando o núcleo de dobra é desligado', () => {
  const state = { refinedDilithium: 5, plasma: 0 };
  const matrix = createEnergyMatrixSystem({ state });
  const core = createWarpCorePowerSystem({ state, matrixSystem: matrix });
  matrix.initialize();
  matrix.update(1);
  core.update(1);
  const reserve = matrix.powerBuses.operations.snapshot().energy;
  core.setEnabled(false);
  const delivered = matrix.powerBuses.operations.draw(1, 1);
  assert.equal(delivered, 1);
  assert.equal(matrix.powerBuses.operations.snapshot().energy, reserve - 1);
});

test('matriz desligada interrompe novos fornecimentos sem apagar reservas já armazenadas', () => {
  const state = { refinedDilithium: 5, plasma: 0 };
  const matrix = createEnergyMatrixSystem({ state });
  const core = createWarpCorePowerSystem({ state, matrixSystem: matrix });
  matrix.initialize();
  matrix.update(1);
  core.update(1);
  const reserve = matrix.powerBuses.operations.snapshot().energy;
  matrix.setEnabled(false);
  assert.equal(matrix.powerBuses.operations.draw(1, 1), 0);
  assert.equal(matrix.powerBuses.operations.snapshot().energy, reserve);
});

test('migra os totais históricos do núcleo para a telemetria EPS da matriz', () => {
  const state = { warpCoreGeneratedTotal: 125, warpCoreDeliveredTotal: 42, refinedDilithium: 0, plasma: 0 };
  const matrix = createEnergyMatrixSystem({ state });
  matrix.initialize();
  const snapshot = matrix.snapshot();
  assert.equal(snapshot.generatedTotal, 125);
  assert.equal(snapshot.deliveredTotal, 42);
  assert.equal(state.energyMatrixGeneratedTotal, 125);
  assert.equal(state.energyMatrixDeliveredTotal, 42);
});
