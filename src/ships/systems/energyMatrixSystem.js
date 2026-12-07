import { ENERGY_IDS } from '../../core/resources/energyCatalog.js';

const DEFAULTS = Object.freeze({
  plasmaCapacity: 250,
  plasmaMatrixRate: 0.18,
  plasmaPerEnergy: 0.0025,
  criticalCapacity: 80,
  operationsCapacity: 50,
  warpCapacity: 80,
  deflectorCapacity: 40,
  shieldsCapacity: 40,
  auxiliaryCapacity: 30,
  criticalShare: 0.25,
  operationsShare: 0.20,
  warpShare: 0.25,
  deflectorShare: 0.125,
  shieldsShare: 0.125,
  auxiliaryShare: 0.05,
  maxTransferPerSecond: 18
});
const EPSILON = 1e-9;
const BUS_NAMES = Object.freeze(['critical', 'operations', 'warp', 'deflector', 'shields', 'auxiliary']);

export function createEnergyMatrixSystem(options = {}) {
  const state = options.state || {};
  const config = { ...DEFAULTS, ...(options.config || {}) };
  const persist = typeof options.persist === 'function' ? options.persist : () => {};
  state.plasmaCapacity = positive(state.plasmaCapacity) || positive(config.plasmaCapacity) || DEFAULTS.plasmaCapacity;
  // Preserve the legacy startup reserve when loading older saves without a plasma field.
  state.plasma = state.plasma === undefined
    ? (nonNegative(state.refinedDilithium) > EPSILON ? 100 : 0)
    : clamp(state.plasma, 0, state.plasmaCapacity);
  state.plasmaProducedTotal = nonNegative(state.plasmaProducedTotal);
  state.plasmaConsumedTotal = nonNegative(state.plasmaConsumedTotal);
  state.matrixDilithiumConsumedTotal = nonNegative(state.matrixDilithiumConsumedTotal);
  state.energyMatrixGeneratedTotal = nonNegative(state.energyMatrixGeneratedTotal ?? state.warpCoreGeneratedTotal);
  state.energyMatrixDeliveredTotal = nonNegative(state.energyMatrixDeliveredTotal ?? state.warpCoreDeliveredTotal);
  state.energyMatrixOverflowTotal = nonNegative(state.energyMatrixOverflowTotal);
  state.warpCoreMatrixEnabled = state.warpCoreMatrixEnabled !== false;
  state.warpCoreMatrixRegulation = clamp(state.warpCoreMatrixRegulation ?? 1, 0.1, 1);
  state.warpCorePowerBusConnected = false;

  const buffers = Object.fromEntries(BUS_NAMES.map(name => [
    name,
    clamp(state['warpCore' + capitalize(name) + 'Buffer'], 0, positive(config[name + 'Capacity']))
  ]));
  const frameDrawn = Object.fromEntries(BUS_NAMES.map(name => [name, 0]));
  const nacelleDeliveryThisFrame = { port: 0, starboard: 0 };
  let generatedThisFrame = 0;
  let deliveredThisFrame = 0;
  let conversionThisFrame = 0;
  let elapsed = 0;
  let telemetry = null;

  function matrixOnline() {
    return Boolean(state.warpCoreMatrixEnabled && state.warpCorePowerBusConnected);
  }
  function conversionAvailable() {
    return Boolean(state.warpCoreEnabled !== false && state.warpCoreContainmentStable !== false && state.warpCoreMatrixEnabled);
  }
  function draw(name, requestedValue, deltaValue, routeToNacelles = false) {
    if (!BUS_NAMES.includes(name)) return 0;
    const requested = Math.max(0, finite(requestedValue));
    const dt = Math.max(0, finite(deltaValue));
    if (requested <= EPSILON || dt <= 0 || !state.warpCoreMatrixEnabled || !state.warpCorePowerBusConnected) return 0;
    const allowance = Math.max(0, positive(config.maxTransferPerSecond) * dt - frameDrawn[name]);
    const delivered = Math.min(requested, buffers[name], allowance);
    if (delivered > 0) {
      buffers[name] = Math.max(0, buffers[name] - delivered);
      frameDrawn[name] += delivered;
      state.energyMatrixDeliveredTotal += delivered;
      deliveredThisFrame += delivered;
      if (name === 'warp' && routeToNacelles) {
        nacelleDeliveryThisFrame.port += delivered * 0.5;
        nacelleDeliveryThisFrame.starboard += delivered * 0.5;
      }
      syncState();
      publish();
    }
    return delivered;
  }
  function busFor(name) {
    return Object.freeze({
      draw(amount, dt) { return draw(name, amount, dt, false); },
      snapshot() { return busSnapshot(name); }
    });
  }
  const powerBuses = Object.freeze(Object.fromEntries(BUS_NAMES.map(name => [name, busFor(name)])));
  const warpPowerBus = Object.freeze({
    draw(amount, dt) { return draw('warp', amount, dt, true); },
    snapshot() { return busSnapshot('warp'); }
  });
  const publicBuses = Object.freeze({ ...powerBuses, warp: warpPowerBus });

  function receiveEnergy(amountValue) {
    const amount = Math.max(0, finite(amountValue));
    if (amount <= EPSILON || !state.warpCoreMatrixEnabled || !state.warpCorePowerBusConnected) return 0;
    const weights = BUS_NAMES.map(name => [name, positive(config[name + 'Share'])]);
    const totalWeight = weights.reduce((sum, [, weight]) => sum + weight, 0) || 1;
    let accepted = 0;
    for (const [name, weight] of weights) {
      const capacity = positive(config[name + 'Capacity']);
      const requested = amount * weight / totalWeight;
      const delivered = Math.min(requested, Math.max(0, capacity - buffers[name]));
      buffers[name] += delivered;
      accepted += delivered;
    }
    const overflow = Math.max(0, amount - accepted);
    generatedThisFrame += amount;
    state.energyMatrixGeneratedTotal += amount;
    state.energyMatrixOverflowTotal += overflow;
    syncState();
    publish();
    return accepted;
  }
  function update(deltaValue) {
    const dt = Math.max(0, finite(deltaValue));
    generatedThisFrame = 0;
    deliveredThisFrame = 0;
    conversionThisFrame = 0;
    for (const name of BUS_NAMES) frameDrawn[name] = 0;
    nacelleDeliveryThisFrame.port = 0;
    nacelleDeliveryThisFrame.starboard = 0;
    state.warpCorePowerBusConnected = true;
    state.requestCriticalPower = (amount, delta = dt) => draw('critical', amount, delta);
    state.requestOperationsPower = (amount, delta = dt) => draw('operations', amount, delta);
    state.requestWarpPower = (amount, delta = dt) => draw('warp', amount, delta, true);
    state.requestDeflectorPower = (amount, delta = dt) => draw('deflector', amount, delta);
    state.requestShieldPower = (amount, delta = dt) => draw('shields', amount, delta);
    state.requestAuxiliaryPower = (amount, delta = dt) => draw('auxiliary', amount, delta);
    if (dt > 0 && conversionAvailable() && nonNegative(state.plasma) < state.plasmaCapacity * 0.35) {
      const converted = Math.min(
        nonNegative(state.refinedDilithium),
        positive(config.plasmaMatrixRate) * dt,
        state.plasmaCapacity - nonNegative(state.plasma)
      );
      if (converted > 0) {
        state.refinedDilithium = Math.max(0, nonNegative(state.refinedDilithium) - converted);
        state.plasma = Math.min(state.plasmaCapacity, nonNegative(state.plasma) + converted);
        state.matrixDilithiumConsumedTotal += converted;
        state.plasmaProducedTotal += converted;
        conversionThisFrame = converted;
      }
    }
    elapsed += dt;
    if (elapsed >= 5) {
      elapsed %= 5;
      try { persist(); } catch {}
    }
    return publish();
  }
  function busSnapshot(name) {
    const capacity = positive(config[name + 'Capacity']);
    return Object.freeze({ energy: buffers[name], capacity, fill: capacity ? buffers[name] / capacity : 0 });
  }
  function syncState() {
    for (const name of BUS_NAMES) state['warpCore' + capitalize(name) + 'Buffer'] = buffers[name];
  }
  function snapshot() {
    const online = matrixOnline();
    return Object.freeze({
      available: true,
      enabled: Boolean(state.warpCoreMatrixEnabled),
      online,
      regulation: clamp(state.warpCoreMatrixRegulation, 0.1, 1),
      feedstock: nonNegative(state.refinedDilithium),
      dilithiumFeedstock: nonNegative(state.refinedDilithium),
      dilithiumConvertedTotal: nonNegative(state.matrixDilithiumConsumedTotal),
      plasma: Object.freeze({
        resourceId: ENERGY_IDS.STABILIZED_PLASMA,
        amount: nonNegative(state.plasma),
        capacity: positive(state.plasmaCapacity),
        producedTotal: nonNegative(state.plasmaProducedTotal),
        consumedTotal: nonNegative(state.plasmaConsumedTotal),
        consumptionRate: nonNegative(state.warpCorePlasmaConsumptionRate),
        convertedThisFrame: conversionThisFrame
      }),
      buses: Object.freeze(Object.fromEntries(BUS_NAMES.map(name => [name, busSnapshot(name)]))),
      energyResourceId: ENERGY_IDS.EPS,
      generatedThisFrame,
      generatedTotal: nonNegative(state.energyMatrixGeneratedTotal),
      deliveredThisFrame,
      deliveredTotal: nonNegative(state.energyMatrixDeliveredTotal),
      overflowTotal: nonNegative(state.energyMatrixOverflowTotal),
      nacelles: Object.freeze({
        port: Object.freeze({ available: online && buffers.warp > EPSILON, online: nacelleDeliveryThisFrame.port > EPSILON, deliveredThisFrame: nacelleDeliveryThisFrame.port }),
        starboard: Object.freeze({ available: online && buffers.warp > EPSILON, online: nacelleDeliveryThisFrame.starboard > EPSILON, deliveredThisFrame: nacelleDeliveryThisFrame.starboard })
      })
    });
  }
  function publish() { telemetry = snapshot(); state.energyMatrixTelemetry = telemetry; return telemetry; }
  function setEnabled(value) { state.warpCoreMatrixEnabled = Boolean(value); return publish(); }
  function setRegulation(value) {
    const regulation = Number(value);
    if (!Number.isFinite(regulation) || regulation < 0.1 || regulation > 1) return { accepted: false, reason: 'regulation-out-of-range' };
    state.warpCoreMatrixRegulation = regulation;
    return publish();
  }
  function initialize() { state.warpCorePowerBusConnected = true; syncState(); return publish(); }
  function shutdown() {
    syncState();
    state.warpCorePowerBusConnected = false;
    for (const key of ['requestCriticalPower','requestOperationsPower','requestWarpPower','requestDeflectorPower','requestShieldPower','requestAuxiliaryPower']) delete state[key];
    state.energyMatrixTelemetry = null;
    try { persist(); } catch {}
  }
  return Object.freeze({
    priority: 38, powerBuses: publicBuses, powerBus: warpPowerBus,
    initialize, update, shutdown, receiveEnergy, draw,
    snapshot: () => telemetry || snapshot(),
    setEnabled, setRegulation
  });
}
function finite(value) { const n = Number(value); return Number.isFinite(n) ? n : 0; }
function nonNegative(value) { return Math.max(0, finite(value)); }
function positive(value) { const n = Number(value); return Number.isFinite(n) && n > 0 ? n : 0; }
function clamp(value, min, max) { return Math.max(min, Math.min(max, finite(value))); }
function capitalize(value) { return value[0].toUpperCase() + value.slice(1); }
