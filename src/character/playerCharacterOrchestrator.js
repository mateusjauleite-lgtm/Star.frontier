const ACCOUNT_AVATAR_PREFIX = 'account-avatar:';
const AI_FORBIDDEN_COMMANDS = new Set([
  'account', 'billing', 'delete-account', 'delete-character',
  'manage-account', 'manage-permissions', 'modify-account-profile',
  'modify-user-profile', 'purchase', 'reset-progress',
  'revoke-session', 'switch-character', 'transfer-ownership'
]);

function cleanText(value, maxLength = 80) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function sanitizePublicProfile(profile = {}) {
  return Object.freeze({
    displayName: cleanText(profile.displayName || profile.name, 48) || 'Explorador',
    locale: cleanText(profile.locale, 16) || null,
    country: cleanText(profile.country, 48) || null
  });
}

function normalizePermissions(value = {}) {
  return Object.freeze({
    controlAnyCharacter: value.controlAnyCharacter !== false,
    manageAccount: value.manageAccount === true
  });
}

/**
 * Connects an authenticated account to its one automatically provisioned avatar.
 * Account credentials and bearer tokens are deliberately never accepted or stored.
 * Character creation remains a trusted system operation, not a player-facing flow.
 */
export function createPlayerCharacterOrchestrator({ characterManager } = {}) {
  if (!characterManager ||
      typeof characterManager.get !== 'function' ||
      typeof characterManager.create !== 'function' ||
      typeof characterManager.update !== 'function' ||
      typeof characterManager.list !== 'function') {
    throw new TypeError('O gerenciador central precisa de um registro de personagens válido.');
  }

  let account = null;

  function bindAuthenticatedAccount(context = {}) {
    const userId = cleanText(context.userId, 160);
    const sessionId = cleanText(context.sessionId, 160);
    const suppliedCharacterId = cleanText(context.characterId, 180);
    if (context.verified !== true || !userId || !sessionId) {
      return { accepted: false, reason: 'verified-account-session-required' };
    }

    const ownedAvatar = characterManager.list().find(profile =>
      profile.data?.origin === 'account' && profile.data?.ownerUserId === userId
    ) || null;
    const characterId = ownedAvatar?.id || suppliedCharacterId || ACCOUNT_AVATAR_PREFIX + userId;
    if (ownedAvatar && suppliedCharacterId && suppliedCharacterId !== ownedAvatar.id) {
      return { accepted: false, reason: 'account-avatar-id-is-immutable' };
    }
    const publicProfile = sanitizePublicProfile(context.publicProfile);
    const permissions = normalizePermissions(context.permissions);
    const existing = characterManager.get(characterId);

    if (existing && existing.data?.ownerUserId !== userId) {
      return { accepted: false, reason: 'character-owned-by-another-account' };
    }
    if (existing && existing.data?.origin !== 'account') {
      return { accepted: false, reason: 'character-id-collision' };
    }

    const identityData = {
      origin: 'account',
      characterRole: 'account-avatar',
      ownerUserId: userId,
      coreId: existing?.data?.coreId || 'character-core:' + characterId,
      coreType: 'character',
      runtimeRole: 'account-avatar',
      memoryOwnerId: existing?.data?.memoryOwnerId || 'character-core:' + characterId
    };
    const profileData = {
      ...identityData,
      authorizedUserProfile: publicProfile
    };

    const result = existing
      ? characterManager.update(characterId, {
          name: publicProfile.displayName,
          data: { ...existing.data, ...profileData }
        })
      : characterManager.create({
          id: characterId,
          name: publicProfile.displayName,
          kind: 'player',
          data: profileData
        });

    if (!result?.accepted) {
      return { accepted: false, reason: result?.reason || 'avatar-provisioning-failed' };
    }

    account = Object.freeze({
      userId,
      sessionId,
      characterId,
      publicProfile,
      permissions
    });
    return { accepted: true, character: characterManager.get(characterId), snapshot: getSnapshot() };
  }

  function getSnapshot() {
    if (!account) return null;
    return {
      userId: account.userId,
      sessionId: account.sessionId,
      characterId: account.characterId,
      publicProfile: { ...account.publicProfile },
      permissions: { ...account.permissions }
    };
  }

  function getAIContext(characterId) {
    if (!account) return null;
    const character = characterManager.get(characterId);
    if (!character) return null;
    return Object.freeze({
      userId: account.userId,
      characterId: character.id,
      user: { ...account.publicProfile }
    });
  }

  function authorizeControl({ source, characterId, command } = {}) {
    if (!account || !characterManager.get(characterId)) return false;
    if (source === 'user') {
      return characterId === account.characterId || account.permissions.controlAnyCharacter;
    }
    if (source !== 'character-ai') return false;
    const character = characterManager.get(characterId);
    if (!character || AI_FORBIDDEN_COMMANDS.has(String(command || '').trim().toLowerCase())) return false;
    return character.data?.runtimeRole !== 'account-avatar';
  }

  function clearAccount() {
    account = null;
  }

  return Object.freeze({
    bindAuthenticatedAccount,
    getSnapshot,
    getAIContext,
    authorizeControl,
    clearAccount
  });
}
