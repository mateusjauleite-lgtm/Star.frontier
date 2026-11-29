import { state } from '../core/state.js';
import { saveState } from '../core/storage.js';
import { createCharacterManager } from './characterManager.js';

let sharedManager = null;

function dispatchCharacterSelection(profile, previous) {
  const documentRef = globalThis.document;
  if (!documentRef || typeof globalThis.CustomEvent !== 'function') return;
  documentRef.dispatchEvent(new globalThis.CustomEvent('starfrontier:character-selected', {
    detail: { profile, previous }
  }));
}

function dispatchRosterChange(snapshot) {
  const documentRef = globalThis.document;
  if (!documentRef || typeof globalThis.CustomEvent !== 'function') return;
  documentRef.dispatchEvent(new globalThis.CustomEvent('starfrontier:character-roster-updated', {
    detail: { snapshot }
  }));
}

/**
 * Lazily constructed so the legacy save is loaded before the roster is hydrated.
 * Both the menu and gameplay receive this same manager instance.
 */
export function getCharacterManager() {
  if (sharedManager) return sharedManager;

  const initialProfiles = Array.isArray(state.characterProfiles)
    ? [...state.characterProfiles]
    : [{
        id: 'player-primary',
        kind: 'player',
        name: state.character || 'Explorador',
        data: {}
      }];

  if (!initialProfiles.some(profile => profile?.id === 'alexia-crew')) {
    initialProfiles.push({
      id: 'alexia-crew',
      kind: 'companion',
      name: 'Alexia',
      data: {
        identity: 'alexia-ai',
        runtimeRole: 'shipboard-ai',
        appearance: { gender: 'female', clothingColor: 0x2f7188, hairColor: 0x202b35 }
      }
    });
  }

  sharedManager = createCharacterManager({
    profiles: initialProfiles,
    activeCharacterId: state.activeCharacterId || 'player-primary',
    persist(snapshot) {
      state.characterProfiles = snapshot.profiles;
      state.activeCharacterId = snapshot.activeCharacterId;
      state.character = snapshot.profiles.find(profile => profile.id === snapshot.activeCharacterId)?.name || 'Explorador';
      saveState();
    },
    onActiveCharacterChange: dispatchCharacterSelection,
    onRosterChange: dispatchRosterChange
  });

  const initialSnapshot = sharedManager.snapshot();
  state.characterProfiles = initialSnapshot.profiles;
  state.activeCharacterId = initialSnapshot.activeCharacterId;
  state.character = sharedManager.getActive()?.name || state.character || 'Explorador';
  return sharedManager;
}
