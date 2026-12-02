import { createCharacterAIManager } from '../../../character/characterAIManager.js';

export function createCharacterAIManagerRuntimeSystem({
  manager = createCharacterAIManager(),
  alexiaProvider
} = {}) {
  if (!manager || typeof manager.register !== 'function' ||
      typeof manager.initialize !== 'function' || !alexiaProvider) {
    throw new TypeError('O Runtime de IA precisa do gerenciador e do adaptador da Alexia.');
  }

  let registered = false;

  return {
    priority: 36,
    initialize(context = {}) {
      context.characterAIManager = manager;
      const existingProvider = manager.getProvider?.('alexia-ai');
      if (!existingProvider) {
        const registration = manager.register({
          id: 'alexia-ai',
          name: 'Alexia',
          role: 'shipboard-ai',
          provider: alexiaProvider,
          metadata: { source: 'ship-computer', ownsMemory: false }
        });
        if (!registration.accepted) return registration;
      }
      registered = true;
      const provider = manager.getProvider('alexia-ai');
      if (!provider) return { accepted: false, reason: 'alexia-provider-not-registered' };
      context.alexiaAIProvider = provider;

      // Initialization failure is isolated to Alexia and never aborts Runtime boot.
      return manager.initialize('alexia-ai', { shipComputerAI: context.shipComputerAI });
    },
    update() {},
    async shutdown(context = {}) {
      if (registered) await manager.shutdown('alexia-ai');
      if (context.alexiaAIProvider) delete context.alexiaAIProvider;
      if (context.characterAIManager === manager) delete context.characterAIManager;
      registered = false;
    },
    getManager() {
      return manager;
    }
  };
}
