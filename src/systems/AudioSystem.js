import { GAME } from '../config.js';

const PENTATONIC = [0, 2, 4, 7, 9];
const MUSIC_CHORDS = [
  [110.00, 130.81, 164.81, 196.00],
  [87.31, 110.00, 130.81, 164.81],
  [130.81, 164.81, 196.00, 246.94],
  [98.00, 123.47, 146.83, 196.00],
];
const midiToFrequency = (note) => 440 * (2 ** ((note - 69) / 12));

/**
 * Shared procedural Web Audio manager.
 * Context creation is deferred until a real user gesture.
 */
export default class AudioSystem {
  constructor(settings = {}) {
    this.muted = Boolean(settings.muted);
    this.platformMuted = false;
    this.musicEnabled = Boolean(settings.musicEnabled);
    this.context = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.musicNodes = [];
    this.musicTimer = null;
    this.musicStep = 0;
    this.windowBlurred = false;
    this.documentHidden = typeof document !== 'undefined' && document.hidden;
    this.adPlaying = false;

    this.eventCounts = {
      uiClick: 0,
      dropWhoosh: 0,
      floorThud: 0,
      mergePop: 0,
      comboChime: 0,
      powerUpShake: 0,
      powerUpVacuum: 0,
      supernovaBoom: 0,
      gameOver: 0,
    };

    this.onBlur = () => {
      this.windowBlurred = true;
      this.suspend();
    };
    this.onVisibilityChange = () => {
      this.documentHidden = Boolean(document.hidden);
      if (this.documentHidden) this.suspend();
    };

    if (typeof window !== 'undefined') window.addEventListener('blur', this.onBlur);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  get isEnvironmentPaused() {
    return this.windowBlurred || this.documentHidden || this.adPlaying;
  }

  createContextFromGesture() {
    if (this.context && this.context.state !== 'closed') return this.context;
    if (typeof window === 'undefined') return null;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;

    try {
      const context = new AudioContextClass();
      const master = context.createGain();
      const sfx = context.createGain();
      const music = context.createGain();
      master.gain.value = (this.muted || this.platformMuted) ? 0 : GAME.audio.masterVolume;
      sfx.gain.value = GAME.audio.sfxVolume;
      music.gain.value = this.musicEnabled ? GAME.audio.musicVolume : 0;
      sfx.connect(master);
      music.connect(master);
      master.connect(context.destination);
      this.context = context;
      this.masterGain = master;
      this.sfxGain = sfx;
      this.musicGain = music;
      return context;
    } catch {
      return null;
    }
  }

  unlock() {
    const context = this.createContextFromGesture();
    if (!context) return false;

    if (!this.documentHidden && !this.adPlaying) {
      this.windowBlurred = false;
      const resume = context.state === 'suspended' ? context.resume() : Promise.resolve();
      resume.then(() => {
        if (this.musicEnabled) this.startMusic();
      }).catch(() => {});
    }
    return true;
  }

  suspend() {
    if (this.context?.state === 'running') this.context.suspend().catch(() => {});
  }

  // CrazyGames requires audio muting to begin when the ad actually starts.
  setAdPlaying(isPlaying) {
    this.adPlaying = Boolean(isPlaying);
    if (this.adPlaying) {
      this.suspend();
      return;
    }

    if (this.context && !this.documentHidden && !this.windowBlurred
      && this.context.state === 'suspended') {
      this.context.resume()
        .then(() => {
          if (this.musicEnabled) this.startMusic();
        })
        .catch(() => {});
    }
  }

  setPlatformMuted(muted) {
    this.platformMuted = Boolean(muted);
    if (!this.masterGain || !this.context) return;
    const now = this.context.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(
      (this.muted || this.platformMuted) ? 0 : GAME.audio.masterVolume,
      now,
    );
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (!this.masterGain || !this.context) return;
    const now = this.context.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    // Mute/unmute is an explicit user control, so apply it immediately rather
    // than leaving a short audible tail during the mute transition.
    this.masterGain.gain.setValueAtTime(
      (this.muted || this.platformMuted) ? 0 : GAME.audio.masterVolume,
      now,
    );
  }

  setMusicEnabled(enabled) {
    const next = Boolean(enabled);
    if (next === this.musicEnabled) return;
    this.musicEnabled = next;
    if (this.musicGain && this.context) {
      const now = this.context.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setTargetAtTime(
        next ? GAME.audio.musicVolume : 0,
        now,
        GAME.audio.gainRampSeconds,
      );
    }
    if (next) this.startMusic();
    else this.stopMusic();
  }

  startMusic() {
    if (!this.musicEnabled || !this.context || this.context.state !== 'running'
      || this.isEnvironmentPaused || this.musicNodes.length > 0) return;

    const context = this.context;
    const now = context.currentTime;
    try {
      this.musicNodes = MUSIC_CHORDS[0].map((frequency, index) => {
        const oscillator = context.createOscillator();
        const voiceGain = context.createGain();
        oscillator.type = index === 0 ? 'triangle' : 'sine';
        oscillator.frequency.value = frequency;
        voiceGain.gain.value = index === 0 ? 0.035 : 0.024;
        oscillator.connect(voiceGain);
        voiceGain.connect(this.musicGain);
        oscillator.start(now);
        return { oscillator, voiceGain };
      });
      this.musicStep = 1;
      this.musicTimer = window.setInterval(() => this.advanceMusicChord(), GAME.audio.musicChordMs);
    } catch {
      this.stopMusic();
    }
  }

  advanceMusicChord() {
    if (!this.context || this.context.state !== 'running' || this.isEnvironmentPaused) return;
    const chord = MUSIC_CHORDS[this.musicStep % MUSIC_CHORDS.length];
    const now = this.context.currentTime;
    this.musicNodes.forEach(({ oscillator }, index) => {
      oscillator.frequency.cancelScheduledValues(now);
      oscillator.frequency.setTargetAtTime(chord[index], now, GAME.audio.musicChordRampSeconds);
    });
    this.musicStep += 1;
  }

  stopMusic() {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.musicNodes.forEach(({ oscillator, voiceGain }) => {
      try { oscillator.stop(); } catch { /* already stopped */ }
      try { oscillator.disconnect(); } catch { /* already disconnected */ }
      try { voiceGain.disconnect(); } catch { /* already disconnected */ }
    });
    this.musicNodes = [];
  }

  canPlaySfx() {
    return Boolean(this.context && this.context.state === 'running'
      && !this.muted && !this.platformMuted && !this.isEnvironmentPaused && this.sfxGain);
  }

  record(name) {
    this.eventCounts[name] = (this.eventCounts[name] ?? 0) + 1;
  }

  playTone(frequency, duration, type, volume, options = {}) {
    if (!this.canPlaySfx()) return false;
    const context = this.context;
    const startAt = Math.max(context.currentTime + 0.004, options.startAt ?? context.currentTime);
    const endFrequency = Math.max(30, options.endFrequency ?? frequency);
    const oscillator = context.createOscillator();
    const voiceGain = context.createGain();

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(Math.max(30, frequency), startAt);
    if (endFrequency !== frequency) {
      oscillator.frequency.exponentialRampToValueAtTime(endFrequency, startAt + duration);
    }
    voiceGain.gain.setValueAtTime(0.0001, startAt);
    voiceGain.gain.exponentialRampToValueAtTime(
      Math.max(0.0002, volume),
      startAt + Math.max(0.004, Math.min(duration * 0.35, options.attack ?? 0.012)),
    );
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    oscillator.connect(voiceGain);
    voiceGain.connect(this.sfxGain);
    oscillator.onended = () => {
      try { oscillator.disconnect(); } catch { /* already disconnected */ }
      try { voiceGain.disconnect(); } catch { /* already disconnected */ }
    };
    oscillator.start(startAt);
    oscillator.stop(startAt + duration + 0.025);
    return true;
  }

  playNoise(duration, volume, options = {}) {
    if (!this.canPlaySfx()) return false;
    const context = this.context;
    const startAt = Math.max(context.currentTime + 0.004, options.startAt ?? context.currentTime);
    const frameCount = Math.max(1, Math.floor(context.sampleRate * duration));
    const buffer = context.createBuffer(1, frameCount, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < frameCount; index += 1) {
      data[index] = (Math.random() * 2 - 1) * (1 - (index / frameCount));
    }

    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const voiceGain = context.createGain();
    source.buffer = buffer;
    filter.type = options.filterType ?? 'lowpass';
    filter.frequency.setValueAtTime(options.startFrequency ?? 1400, startAt);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, options.endFrequency ?? 180), startAt + duration);
    voiceGain.gain.setValueAtTime(0.0001, startAt);
    voiceGain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), startAt + 0.012);
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    source.connect(filter);
    filter.connect(voiceGain);
    voiceGain.connect(this.sfxGain);
    source.onended = () => {
      try { source.disconnect(); } catch { /* already disconnected */ }
      try { filter.disconnect(); } catch { /* already disconnected */ }
      try { voiceGain.disconnect(); } catch { /* already disconnected */ }
    };
    source.start(startAt);
    source.stop(startAt + duration + 0.02);
    return true;
  }

  uiClick() {
    this.record('uiClick');
    this.playTone(740, 0.055, 'triangle', 0.055, { endFrequency: 510, attack: 0.004 });
  }

  dropWhoosh() {
    this.record('dropWhoosh');
    this.playNoise(GAME.audio.dropDurationMs / 1000, GAME.audio.dropVolume, {
      startFrequency: 1250, endFrequency: 260, filterType: 'bandpass',
    });
    this.playTone(310, 0.13, 'sine', 0.032, { endFrequency: 150, attack: 0.018 });
  }

  floorThud(level = 0) {
    const tier = Math.max(0, Number(level) || 0);
    const volume = GAME.audio.floorThudVolume + (tier * GAME.audio.floorThudTierGain);
    const frequency = Math.max(55, GAME.audio.floorThudBaseHz - (tier * GAME.audio.floorThudPitchDropHz));
    this.record('floorThud');
    this.playTone(frequency, 0.16, 'triangle', volume, {
      endFrequency: frequency * 0.58, attack: 0.006,
    });
    this.playNoise(0.075, volume * 0.24, { startFrequency: 240, endFrequency: 95 });
  }

  mergePop(level = 0) {
    const tier = Math.max(0, Math.floor(Number(level) || 0));
    const midi = 60 + PENTATONIC[tier % PENTATONIC.length] + (Math.floor(tier / 5) * 12);
    const frequency = midiToFrequency(midi);
    this.record('mergePop');
    this.playTone(frequency, 0.14, 'triangle', GAME.audio.mergePopVolume, {
      endFrequency: frequency * 0.82, attack: 0.006,
    });
    this.playTone(frequency * 2, 0.085, 'sine', GAME.audio.mergeSparkleVolume, {
      endFrequency: frequency * 1.65, attack: 0.004,
    });
  }

  comboChime(multiplier = 2) {
    const step = Math.max(0, Math.min(4, Math.floor(Number(multiplier) || 2) - 2));
    const rootMidi = 72 + (step * 2);
    const now = this.context?.currentTime ?? 0;
    this.record('comboChime');
    [0, 4, 7].forEach((interval, index) => {
      const frequency = midiToFrequency(rootMidi + interval);
      this.playTone(frequency, 0.15, 'sine', GAME.audio.comboChimeVolume, {
        startAt: now + (index * GAME.audio.comboNoteGapMs / 1000),
        endFrequency: frequency * 1.04, attack: 0.008,
      });
    });
  }

  powerUp(kind = 'shake') {
    const isVacuum = kind === 'vacuum';
    this.record(isVacuum ? 'powerUpVacuum' : 'powerUpShake');
    const notes = isVacuum ? [330, 440, 659] : [392, 494, 587];
    const now = this.context?.currentTime ?? 0;
    notes.forEach((frequency, index) => {
      this.playTone(frequency, 0.12, 'triangle', GAME.audio.powerUpVolume, {
        startAt: now + (index * GAME.audio.powerUpNoteGapMs / 1000),
        endFrequency: frequency * 1.08, attack: 0.006,
      });
    });
    if (isVacuum) {
      this.playNoise(0.2, GAME.audio.vacuumWhooshVolume, {
        startFrequency: 1000, endFrequency: 120, filterType: 'lowpass',
      });
    }
  }

  supernovaBoom() {
    this.record('supernovaBoom');
    this.playTone(58, 0.56, 'sawtooth', GAME.audio.supernovaVolume, {
      endFrequency: 31, attack: 0.025,
    });
    this.playTone(92, 0.42, 'sine', GAME.audio.supernovaHarmonicVolume, {
      endFrequency: 42, attack: 0.018,
    });
    this.playNoise(0.48, GAME.audio.supernovaNoiseVolume, {
      startFrequency: 520, endFrequency: 48, filterType: 'lowpass',
    });
  }

  gameOver() {
    this.record('gameOver');
    const now = this.context?.currentTime ?? 0;
    [392, 311.13, 233.08, 174.61].forEach((frequency, index) => {
      this.playTone(frequency, 0.22, 'sawtooth', GAME.audio.gameOverVolume, {
        startAt: now + (index * GAME.audio.gameOverNoteGapMs / 1000),
        endFrequency: frequency * 0.88, attack: 0.018,
      });
    });
  }

  getSnapshot() {
    return {
      contextCreated: Boolean(this.context && this.context.state !== 'closed'),
      contextState: this.context?.state ?? 'not-created',
      muted: this.muted,
      platformMuted: this.platformMuted,
      effectiveMuted: this.muted || this.platformMuted,
      musicEnabled: this.musicEnabled,
      musicActive: this.musicNodes.length > 0,
      musicVoiceCount: this.musicNodes.length,
      environmentPaused: this.isEnvironmentPaused,
      adPlaying: this.adPlaying,
      masterGain: this.masterGain?.gain?.value ?? null,
      sfxGain: this.sfxGain?.gain?.value ?? null,
      musicGain: this.musicGain?.gain?.value ?? null,
      eventCounts: { ...this.eventCounts },
    };
  }

  destroy() {
    this.stopMusic();
    if (typeof window !== 'undefined') window.removeEventListener('blur', this.onBlur);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisibilityChange);
    if (this.context && this.context.state !== 'closed') this.context.close().catch(() => {});
    this.context = null;
  }
}
