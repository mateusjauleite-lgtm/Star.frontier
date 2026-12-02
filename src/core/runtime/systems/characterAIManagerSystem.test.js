import test from 'node:test';
import assert from 'node:assert/strict';
import { createCharacterAIManager } from '../../../character/characterAIManager.js';
import { createAlexiaAIProviderAdapter } from '../../../character/alexiaAIProviderAdapter.js';
import { createCharacterAIManagerRuntimeSystem } from './characterAIManagerSystem.js';

function makeAI(status = 'online') {
  return {
    snapshot: () => ({ id: 'alexia-onboard-ai', status }),
    getDatabase: () => ({ messages: [], knowledge: [] }),
    getConversationHistory: () => [],
    processMessage: () => ({ ok: true }),
    processUtterance: () => ({ ok: true }),
    startVoiceRecognition: () => ({ ok: true }),
    stopVoiceRecognition: () => ({ ok: true }),
    executeAuthorized: () => ({ ok: true }),
    bindCrewController: () => ({ accepted: true })
  };
}

test('Runtime registra Alexia depois do Ship Computer e inicializa o adaptador da mesma instância', async () => {
  const ai = makeAI();
  const manager = createCharacterAIManager();
  const provider = createAlexiaAIProviderAdapter({ getExistingAI: () => ai });
  const system = createCharacterAIManagerRuntimeSystem({ manager, alexiaProvider: provider });
  const context = { shipComputerAI: ai };
  const result = await system.initialize(context);
  assert.equal(result.accepted, true);
  assert.equal(context.characterAIManager, manager);
  assert.equal(manager.getProvider('alexia-ai'), provider);
  assert.equal(manager.get('alexia-ai').status, 'online');
});

test('falha da IA da Alexia é isolada e não lança erro de inicialização do Runtime', async () => {
  const ai = makeAI('offline');
  const manager = createCharacterAIManager();
  const provider = createAlexiaAIProviderAdapter({ getExistingAI: () => ai });
  const system = createCharacterAIManagerRuntimeSystem({ manager, alexiaProvider: provider });
  const context = { shipComputerAI: ai };
  const result = await system.initialize(context);
  assert.equal(result.accepted, false);
  assert.equal(manager.get('alexia-ai').status, 'failed');
  assert.equal(context.characterAIManager, manager);
});

test('encerrar e reinicializar o sistema mantém identidade do provedor', async () => {
  const ai = makeAI();
  const manager = createCharacterAIManager();
  const provider = createAlexiaAIProviderAdapter({ getExistingAI: () => ai });
  const system = createCharacterAIManagerRuntimeSystem({ manager, alexiaProvider: provider });
  const context = { shipComputerAI: ai };
  await system.initialize(context);
  await system.shutdown(context);
  assert.equal(manager.get('alexia-ai').status, 'offline');
  assert.equal(manager.getProvider('alexia-ai'), provider);
  await system.initialize(context);
  assert.equal(manager.get('alexia-ai').status, 'online');
});
