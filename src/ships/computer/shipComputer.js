import { createShipComputerAI } from './shipComputerAI.js';

const clone = value => value == null ? value : JSON.parse(JSON.stringify(value));

// Núcleo central do computador da nave — Star Frontier.
// Coordena sistemas, terminais e permissões sem duplicar a lógica das ramificações.
export function createShipComputer({
  shipId = 'aurora-7',
  displayName = 'COMPUTADOR DA NAVE',
  aiDatabaseAdapter = null,
  enableOnboardAI = true
} = {}) {
  const systems = new Map();
  const terminals = new Map();
  const listeners = new Set();
  const aiPermissions = new Map();
  const intelligenceSources = new Map();
  let online = false;
  let activeTerminalId = null;
  const connectedTerminalIds = new Set();
  let revision = 0;
  let onboardAI = null;

  const publish = () => {
    revision += 1;
    const snapshot = getSnapshot();
    for (const listener of listeners) listener(snapshot);
    return snapshot;
  };

  function getSnapshot() {
    return {
      shipId,
      displayName,
      online,
      activeTerminalId,
      revision,
      systems: [...systems.values()].map(system => ({
        id: system.id,
        name: system.name,
        status: system.getStatus ? system.getStatus() : 'standby'
      })),
      terminals: [...terminals.values()].map(terminal => ({
        id: terminal.id,
        name: terminal.name,
        connected: connectedTerminalIds.has(terminal.id)
      })),
      onboardAI: onboardAI?.snapshot?.() ?? { status: 'offline' },
      intelligenceSources: listIntelligenceSources()
    };
  }

  function registerSystem(id, { name = id, commands = {}, getStatus = null, getTelemetry = null } = {}) {
    if (!id || systems.has(id)) throw new Error('Sistema inválido ou já registrado.');
    systems.set(id, { id, name, commands: { ...commands }, getStatus, getTelemetry });
    publish();
    return true;
  }

  function registerTerminal({ id, name = id, systems: allowedSystems = [] } = {}) {
    if (!id || terminals.has(id)) throw new Error('Terminal inválido ou já registrado.');
    terminals.set(id, { id, name, systems: new Set(allowedSystems) });
    publish();
    return true;
  }

  function boot() {
    online = true;
    publish();
    return getSnapshot();
  }

  function shutdown() {
    onboardAI?.stopVoiceRecognition?.();
    activeTerminalId = null;
    connectedTerminalIds.clear();
    aiPermissions.clear();
    online = false;
    publish();
    return getSnapshot();
  }

  function connectTerminal(id, operator = 'PILOTO') {
    const terminal = terminals.get(id);
    if (!online || !terminal) return false;
    connectedTerminalIds.add(id);
    activeTerminalId = id;
    terminal.operator = String(operator || 'PILOTO').slice(0, 32);
    publish();
    return true;
  }

  function disconnectTerminal(id) {
    if (!connectedTerminalIds.has(id)) return false;
    connectedTerminalIds.delete(id);
    activeTerminalId = [...connectedTerminalIds].at(-1) ?? null;
    publish();
    return true;
  }

  function isTerminalConnected(id) {
    return online && connectedTerminalIds.has(id);
  }

  function dispatch(terminalId, systemId, command, payload) {
    if (!isTerminalConnected(terminalId)) return { ok: false, reason: 'terminal-disconnected' };
    const terminal = terminals.get(terminalId);
    if (!terminal?.systems.has(systemId)) return { ok: false, reason: 'access-denied' };
    const system = systems.get(systemId);
    const handler = system?.commands?.[command];
    if (typeof handler !== 'function') return { ok: false, reason: 'command-unavailable' };
    try {
      return { ok: true, result: handler(payload, { shipId, terminalId, operator: terminal.operator, authority: 'terminal' }) };
    } catch (error) {
      return { ok: false, reason: 'command-failed', error };
    }
  }

  // Somente o Ship Computer concede ou revoga permissões da IA.
  function grantAIPermission({ terminalId, systemId, commands = [] } = {}) {
    const terminal = terminals.get(terminalId);
    const system = systems.get(systemId);
    if (!online || !terminal || !system || !terminal.systems.has(systemId)) {
      return { granted: false, reason: 'terminal-system-link-unavailable' };
    }
    const registeredCommands = commands.filter(command =>
      !/^(create|add|register|build|construct|spawn)/i.test(String(command)) &&
      typeof system.commands?.[command] === 'function'
    );
    if (registeredCommands.length === 0) return { granted: false, reason: 'no-registered-commands' };
    let systemsForTerminal = aiPermissions.get(terminalId);
    if (!systemsForTerminal) {
      systemsForTerminal = new Map();
      aiPermissions.set(terminalId, systemsForTerminal);
    }
    systemsForTerminal.set(systemId, new Set(registeredCommands));
    publish();
    return { granted: true, terminalId, systemId, commands: registeredCommands };
  }

  function revokeAIPermission({ terminalId, systemId } = {}) {
    const systemsForTerminal = aiPermissions.get(terminalId);
    if (!systemsForTerminal) return false;
    const revoked = systemId ? systemsForTerminal.delete(systemId) : (aiPermissions.delete(terminalId), true);
    if (systemsForTerminal.size === 0) aiPermissions.delete(terminalId);
    if (revoked) publish();
    return Boolean(revoked);
  }

  function listAIPermissions() {
    return [...aiPermissions.entries()].flatMap(([terminalId, systemsForTerminal]) =>
      [...systemsForTerminal.entries()].map(([systemId, commands]) => ({
        terminalId, systemId, commands: [...commands]
      }))
    );
  }

  function dispatchAuthorizedAI({ terminalId, systemId, command, payload = {}, authority } = {}) {
    if (!online) return { ok: false, reason: 'ship-computer-offline' };
    const terminal = terminals.get(terminalId);
    const system = systems.get(systemId);
    const allowedCommands = aiPermissions.get(terminalId)?.get(systemId);
    if (!terminal || !system || !allowedCommands?.has(command)) {
      return { ok: false, reason: 'ai-permission-denied' };
    }
    const handler = system.commands?.[command];
    if (typeof handler !== 'function') return { ok: false, reason: 'command-unavailable' };
    try {
      const result = handler(payload, {
        shipId,
        terminalId,
        operator: authority === 'onboard-ai' ? 'ALEXIA' : String(authority || 'onboard-ai').toUpperCase(),
        authority: authority || 'onboard-ai'
      });
      return { ok: true, result };
    } catch (error) {
      return { ok: false, reason: 'command-failed', error };
    }
  }

  function registerIntelligenceSource({ id, name = id, role = 'companion', provider } = {}) {
    const sourceId = String(id || '').trim();
    if (!online) return { accepted: false, reason: 'ship-computer-offline' };
    if (!sourceId || !provider || typeof provider !== 'object') {
      return { accepted: false, reason: 'invalid-intelligence-source' };
    }
    const existing = intelligenceSources.get(sourceId);
    if (existing) {
      return existing.provider === provider
        ? { accepted: true, changed: false, id: sourceId }
        : { accepted: false, reason: 'intelligence-source-already-registered' };
    }
    intelligenceSources.set(sourceId, { id: sourceId, name: String(name || sourceId), role: String(role || 'companion'), provider });
    publish();
    return { accepted: true, changed: true, id: sourceId };
  }

  function unregisterIntelligenceSource(id, provider = null) {
    const sourceId = String(id || '').trim();
    const existing = intelligenceSources.get(sourceId);
    if (!existing || (provider && existing.provider !== provider)) return false;
    intelligenceSources.delete(sourceId);
    publish();
    return true;
  }

  function listIntelligenceSources() {
    return [...intelligenceSources.values()].map(source => {
      let status = 'unknown';
      try { status = source.provider.getStatus?.() || source.provider.getSnapshot?.()?.status || 'registered'; }
      catch { status = 'unknown'; }
      return { id: source.id, name: source.name, role: source.role, status };
    });
  }

  async function consultIntelligence({ sourceId, query, context = {} } = {}) {
    if (!online) return { ok: false, reason: 'ship-computer-offline' };
    const source = intelligenceSources.get(String(sourceId || '').trim());
    if (!source) return { ok: false, reason: 'intelligence-source-not-registered' };
    const status = source.provider.getStatus?.() || source.provider.getSnapshot?.()?.status;
    if (status && status !== 'online') return { ok: false, reason: 'intelligence-source-offline' };
    if (typeof source.provider.processMessage !== 'function') {
      return { ok: false, reason: 'intelligence-consultation-unavailable' };
    }
    try {
      const telemetry = context.telemetry || {
        ...getSnapshot(),
        systems: [...systems.keys()].map(inspectTelemetry)
      };
      const result = typeof source.provider.analyzeShipComputer === 'function'
        ? await source.provider.analyzeShipComputer({
            query: String(query || ''),
            telemetry: clone(telemetry)
          })
        : await source.provider.processMessage?.(String(query || ''), {
            source: 'ship-computer-internal',
            context: clone({ ...context, telemetry }),
            requireWakeWord: false
          });
      if (!result) return { ok: false, reason: 'intelligence-consultation-unavailable' };
      return { ok: true, sourceId: source.id, result };
    } catch (error) {
      return { ok: false, reason: 'intelligence-consultation-failed', error: String(error?.message || error) };
    }
  }

  function dispatchIntelligenceOperation({ sourceId, terminalId, systemId, command, payload = {} } = {}) {
    if (!online) return { ok: false, reason: 'ship-computer-offline' };
    const source = intelligenceSources.get(String(sourceId || '').trim());
    if (!source) return { ok: false, reason: 'intelligence-source-not-registered' };
    const status = source.provider.getStatus?.() || source.provider.getSnapshot?.()?.status;
    if (status && status !== 'online') return { ok: false, reason: 'intelligence-source-offline' };
    return dispatchAuthorizedAI({ terminalId, systemId, command, payload, authority: source.id });
  }

  function inspectTelemetry(id) {
    const system = systems.get(id);
    if (!system) return { systemId: id, status: 'unknown', reason: 'system-not-registered' };
    try {
      if (typeof system.getTelemetry === 'function') {
        return { systemId: id, name: system.name, ...clone(system.getTelemetry() || {}) };
      }
      const readOnlyCommand = system.commands?.telemetry || system.commands?.status;
      if (typeof readOnlyCommand === 'function') {
        return { systemId: id, name: system.name, telemetry: clone(readOnlyCommand(undefined, {
          shipId, terminalId: 'ship-computer-readonly', operator: 'ALEXIA', authority: 'telemetry-read'
        })) };
      }
      return { systemId: id, name: system.name, ...inspectSystem(id) };
    } catch (error) {
      return { systemId: id, name: system.name, status: 'error', error: String(error?.message || error) };
    }
  }

  function inspectSystem(id) {
    const system = systems.get(id);
    if (!system) return { status: 'unknown', reason: 'system-not-registered' };
    let status = 'standby';
    try { status = system.getStatus ? system.getStatus() : 'registered'; }
    catch (error) { return { status: 'error', error: String(error?.message || error) }; }
    return { status, name: system.name };
  }

  onboardAI = enableOnboardAI ? createShipComputerAI({
    shipId,
    getSnapshot,
    getSystemIds: () => [...systems.keys()],
    inspectSystem,
    getTelemetry: inspectTelemetry,
    dispatchAuthorized: dispatchAuthorizedAI,
    isOnline: () => online,
    databaseAdapter: aiDatabaseAdapter,
    onChange: publish
  }) : null;

  function subscribe(listener) {
    if (typeof listener !== 'function') throw new TypeError('Listener inválido.');
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return Object.freeze({
    boot,
    shutdown,
    registerSystem,
    registerTerminal,
    connectTerminal,
    disconnectTerminal,
    isTerminalConnected,
    dispatch,
    grantAIPermission,
    revokeAIPermission,
    listAIPermissions,
    registerIntelligenceSource,
    unregisterIntelligenceSource,
    listIntelligenceSources,
    consultIntelligence,
    dispatchIntelligenceOperation,
    inspectTelemetry,
    onboardAI,
    getSnapshot,
    subscribe
  });
}
