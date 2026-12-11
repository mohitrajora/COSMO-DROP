const SAVE_KEY = 'cosmo-save-v1';
const LEGACY_BEST_KEY = 'cosmo-best';

export const DEFAULT_SAVE = Object.freeze({
  version: 1,
  bestScore: 0,
  muted: false,
  musicEnabled: false,
  tutorialSeen: false,
});

function validScore(value) {
  const score = Number(value);
  return Number.isFinite(score) && score >= 0 ? Math.floor(score) : 0;
}

function storageAvailable() {
  try {
    return typeof window !== 'undefined' && window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Load a validated save. The legacy best-score key is migrated so existing
 * players keep their record after this update. Storage is optional: the game
 * remains playable in restricted/embedded browser contexts.
 */
export function loadSave() {
  const store = storageAvailable();
  let parsed = {};

  if (store) {
    try {
      const raw = store.getItem(SAVE_KEY);
      if (raw) parsed = JSON.parse(raw) ?? {};
    } catch {
      parsed = {};
    }
  }

  let legacyBest = 0;
  if (store) {
    try {
      legacyBest = validScore(store.getItem(LEGACY_BEST_KEY));
    } catch {
      legacyBest = 0;
    }
  }

  return {
    version: 1,
    bestScore: Math.max(validScore(parsed.bestScore), legacyBest),
    muted: typeof parsed.muted === 'boolean' ? parsed.muted : DEFAULT_SAVE.muted,
    musicEnabled: typeof parsed.musicEnabled === 'boolean'
      ? parsed.musicEnabled
      : DEFAULT_SAVE.musicEnabled,
    tutorialSeen: typeof parsed.tutorialSeen === 'boolean'
      ? parsed.tutorialSeen
      : DEFAULT_SAVE.tutorialSeen,
  };
}

export function saveData(patch = {}) {
  const current = loadSave();
  const next = {
    ...current,
    ...patch,
    version: 1,
    bestScore: validScore(patch.bestScore ?? current.bestScore),
    muted: typeof (patch.muted ?? current.muted) === 'boolean'
      ? (patch.muted ?? current.muted)
      : current.muted,
    musicEnabled: typeof (patch.musicEnabled ?? current.musicEnabled) === 'boolean'
      ? (patch.musicEnabled ?? current.musicEnabled)
      : current.musicEnabled,
    tutorialSeen: typeof (patch.tutorialSeen ?? current.tutorialSeen) === 'boolean'
      ? (patch.tutorialSeen ?? current.tutorialSeen)
      : current.tutorialSeen,
  };

  const store = storageAvailable();
  if (store) {
    try {
      store.setItem(SAVE_KEY, JSON.stringify(next));
      store.setItem(LEGACY_BEST_KEY, String(next.bestScore));
    } catch {
      // Quota, privacy mode and embedded portal restrictions must not crash play.
    }
  }
  return next;
}

export function saveBestScore(score) {
  const bestScore = validScore(score);
  const current = loadSave();
  return saveData({ bestScore: Math.max(current.bestScore, bestScore) });
}

export function saveAudioSettings({ muted, musicEnabled } = {}) {
  const patch = {};
  if (typeof muted === 'boolean') patch.muted = muted;
  if (typeof musicEnabled === 'boolean') patch.musicEnabled = musicEnabled;
  return saveData(patch);
}

export function markTutorialSeen() {
  return saveData({ tutorialSeen: true });
}
