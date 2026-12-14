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
    this.audioSystem = null;
    this.loadingStartSent = false;
    this.loadingStopSent = false;
    this.portalGameplayActive = false;
    this.pendingHappyTimes = 0;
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

      // Replay lifecycle requests made while the game booted without waiting
      // for the SDK, then attach audio settings once the portal is available.
      this.bindAudioSystem(this.audioSystem);
      this.flushLoadingEvents();
      this.syncGameplayState();
      while (this.pendingHappyTimes > 0) {
        this.pendingHappyTimes -= 1;
        this.happyTime();
      }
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
    if (audioSystem) this.audioSystem = audioSystem;
    if (!this.isReady || !this.audioSystem || !this.sdk?.game) return;

    this.audioSystem.setPlatformMuted(Boolean(this.sdk.game.settings?.muteAudio));
    if (this.settingsListener || typeof this.sdk.game.addSettingsChangeListener !== 'function') return;

    this.settingsListener = (settings = {}) => {
      this.audioSystem?.setPlatformMuted(Boolean(settings.muteAudio));
    };
    try {
      this.sdk.game.addSettingsChangeListener(this.settingsListener);
    } catch (error) {
      this.settingsListener = null;
      this.lastError = errorMessage(error);
    }
  }

  flushLoadingEvents() {
    if (!this.isReady || !this.sdk?.game) return;

    if (this.loadingStarted && !this.loadingStartSent) {
      this.loadingStartSent = true;
      try { this.sdk.game.loadingStart?.(); } catch (error) { this.lastError = errorMessage(error); }
    }

    if (this.loadingStopped && !this.loadingStopSent) {
      // Keep the portal's loading lifecycle balanced even if SDK startup
      // finishes after Phaser has already reached the menu.
      if (!this.loadingStartSent) {
        this.loadingStartSent = true;
        try { this.sdk.game.loadingStart?.(); } catch (error) { this.lastError = errorMessage(error); }
      }
      this.loadingStopSent = true;
      try { this.sdk.game.loadingStop?.(); } catch (error) { this.lastError = errorMessage(error); }
    }
  }

  loadingStart() {
    if (this.loadingStarted) return;
    this.loadingStarted = true;
    this.flushLoadingEvents();
  }

  loadingStop() {
    if (this.loadingStopped) return;
    this.loadingStopped = true;
    this.flushLoadingEvents();
  }

  syncGameplayState() {
    if (!this.isReady || !this.sdk?.game) return;
    if (this.gameplayActive && !this.portalGameplayActive) {
      this.portalGameplayActive = true;
      try { this.sdk.game.gameplayStart?.(); } catch (error) { this.lastError = errorMessage(error); }
    } else if (!this.gameplayActive && this.portalGameplayActive) {
      this.portalGameplayActive = false;
      try { this.sdk.game.gameplayStop?.(); } catch (error) { this.lastError = errorMessage(error); }
    }
  }

  gameplayStart() {
    if (this.gameplayActive) return;
    this.gameplayActive = true;
    this.syncGameplayState();
  }

  gameplayStop() {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
    this.syncGameplayState();
  }

  happyTime() {
    if (!this.isReady) {
      this.pendingHappyTimes += 1;
      return;
    }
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
