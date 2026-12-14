const SAVE_KEY = 'cosmo-save-v1';
const LEGACY_BEST_KEY = 'cosmo-best';

// CrazyGames Data Module adapter. When active, it is the primary save store.
let externalStorageAdapter = null;

export function setStorageAdapter(adapter = null) {
  externalStorageAdapter = adapter
    && typeof adapter.getItem === 'function'
    && typeof adapter.setItem === 'function'
    ? adapter
    : null;
}

function readItem(key) {
  if (externalStorageAdapter) {
    try {
      return externalStorageAdapter.getItem(key);
    } catch {
      externalStorageAdapter = null;
    }
  }
  const store = storageAvailable();
  if (!store) return null;
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}

function writeItem(key, value) {
  if (externalStorageAdapter) {
    try {
      externalStorageAdapter.setItem(key, String(value));
      return;
    } catch {
      externalStorageAdapter = null;
    }
  }
  const store = storageAvailable();
  if (!store) return;
  try {
    store.setItem(key, String(value));
  } catch {
    // Quota, privacy mode and embedded portal restrictions must not crash play.
  }
}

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
  let parsed = {};
  try {
    const raw = readItem(SAVE_KEY);
    if (raw) parsed = JSON.parse(raw) ?? {};
  } catch {
    parsed = {};
  }
  const legacyBest = validScore(readItem(LEGACY_BEST_KEY));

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

  writeItem(SAVE_KEY, JSON.stringify(next));
  writeItem(LEGACY_BEST_KEY, String(next.bestScore));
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
