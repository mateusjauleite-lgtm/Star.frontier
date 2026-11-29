import { state } from '../core/state.js';
import { saveState } from '../core/storage.js';
import { createCharacterManager } from './characterManager.js';

function dispatchCharacterSelection(profile, previous) {
  const documentRef = globalThis.document;
  if (!documentRef || typeof globalThis.CustomEvent !== 'function') return;
  documentRef.dispatchEvent(new globalThis.CustomEvent('starfrontier:character-selected', {
    detail: { profile, previous }
  }));
}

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

export const characterManager = createCharacterManager({
  profiles: initialProfiles,
  activeCharacterId: state.activeCharacterId || 'player-primary',
  persist(snapshot) {
    state.characterProfiles = snapshot.profiles;
    state.activeCharacterId = snapshot.activeCharacterId;
    state.character = snapshot.profiles.find(profile => profile.id === snapshot.activeCharacterId)?.name || 'Explorador';
    saveState();
  },
  onActiveCharacterChange: dispatchCharacterSelection
});

const initialSnapshot = characterManager.snapshot();
state.characterProfiles = initialSnapshot.profiles;
state.activeCharacterId = initialSnapshot.activeCharacterId;
state.character = characterManager.getActive()?.name || state.character || 'Explorador';
