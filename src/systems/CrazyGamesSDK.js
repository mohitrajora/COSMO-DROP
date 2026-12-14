import { GAME } from '../config.js';

function withTimeout(promise, milliseconds, message) {
  let timeoutId = null;
  return Promise.race([
    Promise.resolve(promise),
    new Promise((_, reject) => {
      timeoutId = window.setTimeout(() => reject(new Error(message)), milliseconds);
    }),
  ]).finally(() => {
    if (timeoutId !== null) window.clearTimeout(timeoutId);
  });
}

function errorMessage(error) {
  if (typeof error === 'string') return error;
  return error?.message ?? error?.code ?? 'CrazyGames SDK request failed';
}

/**
 * Defensive wrapper for the official CrazyGames HTML5 SDK v3.
 * SDK absence, disabled progress saves, and ad failures must not stop gameplay.
 */
export default class CrazyGamesSDK {
  constructor() {
    this.sdk = null;
    this.isReady = false;
    this.environment = 'unavailable';
    this.gameplayActive = false;
    this.pendingAd = null;
    this.loadingStarted = false;
    this.loadingStopped = false;
    this.settingsListener = null;
    this.lastError = null;
  }

  async init() {
    try {
      const loadPromise = window.__CRAZY_GAMES_SDK_LOAD_PROMISE__ ?? Promise.resolve();
      await withTimeout(
        loadPromise,
        GAME.crazyGames.scriptLoadTimeoutMs,
        'CrazyGames SDK script load timed out',
      );
      const sdk = window.CrazyGames?.SDK;
      if (!sdk || typeof sdk.init !== 'function') {
        this.environment = 'unavailable';
        return false;
      }
      await withTimeout(
        sdk.init(),
        GAME.crazyGames.initTimeoutMs,
        'CrazyGames SDK initialization timed out',
      );
      const environment = sdk.environment ?? 'unknown';
      if (environment !== 'local' && environment !== 'crazygames') {
        this.environment = environment;
        return false;
      }
      this.sdk = sdk;
      this.environment = environment;
      this.isReady = true;
      return true;
    } catch (error) {
      this.lastError = errorMessage(error);
      this.isReady = false;
      this.sdk = null;
      this.environment = 'unavailable';
      return false;
    }
  }

  get isAdsAvailable() {
    return Boolean(this.isReady && this.sdk?.ad
      && typeof this.sdk.ad.requestAd === 'function');
  }

  getDataAdapter() {
    if (!this.isReady || !this.sdk?.data) return null;
    const data = this.sdk.data;
    if (typeof data.getItem !== 'function' || typeof data.setItem !== 'function') return null;
    return {
      getItem: (key) => data.getItem(key),
      setItem: (key, value) => data.setItem(key, String(value)),
      removeItem: (key) => data.removeItem?.(key),
    };
  }

  bindAudioSystem(audioSystem) {
    if (!this.isReady || !audioSystem || !this.sdk?.game) return;
    audioSystem.setPlatformMuted(Boolean(this.sdk.game.settings?.muteAudio));
    if (typeof this.sdk.game.addSettingsChangeListener === 'function') {
      this.settingsListener = (settings = {}) => {
        audioSystem.setPlatformMuted(Boolean(settings.muteAudio));
      };
      try {
        this.sdk.game.addSettingsChangeListener(this.settingsListener);
      } catch (error) {
        this.lastError = errorMessage(error);
      }
    }
  }

  loadingStart() {
    if (!this.isReady || this.loadingStarted) return;
    this.loadingStarted = true;
    try { this.sdk.game?.loadingStart?.(); } catch (error) { this.lastError = errorMessage(error); }
  }

  loadingStop() {
    if (!this.isReady || this.loadingStopped) return;
    this.loadingStopped = true;
    try { this.sdk.game?.loadingStop?.(); } catch (error) { this.lastError = errorMessage(error); }
  }

  gameplayStart() {
    if (!this.isReady || this.gameplayActive) return;
    this.gameplayActive = true;
    try { this.sdk.game?.gameplayStart?.(); } catch (error) { this.lastError = errorMessage(error); }
  }

  gameplayStop() {
    if (!this.isReady || !this.gameplayActive) return;
    this.gameplayActive = false;
    try { this.sdk.game?.gameplayStop?.(); } catch (error) { this.lastError = errorMessage(error); }
  }

  happyTime() {
    if (!this.isReady) return;
    try { this.sdk.game?.happytime?.(); } catch (error) { this.lastError = errorMessage(error); }
  }

  requestAd(type, { onStarted, onFinishedOrError } = {}) {
    if (!this.isAdsAvailable) {
      return Promise.resolve({ status: 'unavailable', error: 'CrazyGames ads are unavailable' });
    }
    if (this.pendingAd) {
      return Promise.resolve({ status: 'busy', error: 'Another ad request is already active' });
    }
    if (type !== 'midgame' && type !== 'rewarded') {
      return Promise.resolve({ status: 'error', error: 'Unsupported ad type' });
    }

    return new Promise((resolve) => {
      let settled = false;
      let started = false;
      const finalize = (status, error = null) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        this.pendingAd = null;
        try { onFinishedOrError?.({ status, error }); } catch { /* caller cleanup is best-effort */ }
        resolve({ status, error: error ? errorMessage(error) : null });
      };
      const timeoutId = window.setTimeout(() => {
        finalize('timeout', 'CrazyGames ad callbacks timed out');
      }, GAME.crazyGames.adCallbackTimeoutMs);
      const callbacks = {
        adStarted: () => {
          if (settled || started) return;
          started = true;
          try { onStarted?.(); } catch { /* allow the ad to finish */ }
        },
        adFinished: () => finalize('finished'),
        adError: (error) => finalize('error', error),
      };
      this.pendingAd = { type, finalize };
      try {
        this.sdk.ad.requestAd(type, callbacks);
      } catch (error) {
        finalize('error', error);
      }
    });
  }

  getSnapshot() {
    return {
      ready: this.isReady,
      environment: this.environment,
      adsAvailable: this.isAdsAvailable,
      gameplayActive: this.gameplayActive,
      loadingStarted: this.loadingStarted,
      loadingStopped: this.loadingStopped,
      pendingAdType: this.pendingAd?.type ?? null,
      lastError: this.lastError,
    };
  }
}
