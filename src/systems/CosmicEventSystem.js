/**
 * Deterministic, timed gameplay events.
 *
 * Events are scheduled from the active gameplay clock, so they pause naturally
 * with the game and behave the same at different display refresh rates.
 */
export default class CosmicEventSystem {
  constructor(config) {
    this.config = { ...config };
    this.reset();
  }

  reset() {
    this.phase = 'idle';
    this.eventIndex = 0;
    this.nextEventAt = this.config.firstDelayMs;
    this.warningStartedAt = null;
    this.activeStartedAt = null;
    this.type = null;
    this.direction = 0;
    this.clockMs = 0;
  }

  update(clockMs) {
    const now = Number.isFinite(clockMs) ? Math.max(0, clockMs) : this.clockMs;
    this.clockMs = now;

    if (this.phase === 'idle' && now >= this.nextEventAt) {
      this.phase = 'warning';
      this.warningStartedAt = this.nextEventAt;
      this.type = this.eventIndex % 2 === 0 ? 'gravity-surge' : 'low-gravity';
      this.direction = this.type === 'gravity-surge'
        ? (Math.floor(this.eventIndex / 2) % 2 === 0 ? 1 : -1)
        : 0;
    }

    if (
      this.phase === 'warning'
      && now >= this.warningStartedAt + this.config.warningMs
    ) {
      this.phase = 'active';
      this.activeStartedAt = this.warningStartedAt + this.config.warningMs;
    }

    if (
      this.phase === 'active'
      && now >= this.activeStartedAt + this.config.durationMs
    ) {
      const eventEndedAt = this.activeStartedAt + this.config.durationMs;
      this.phase = 'idle';
      this.eventIndex += 1;
      this.nextEventAt = eventEndedAt + this.config.intervalMs;
      this.warningStartedAt = null;
      this.activeStartedAt = null;
      this.type = null;
      this.direction = 0;
    }

    return this.snapshot();
  }

  snapshot() {
    let remainingMs = Math.max(0, this.nextEventAt - this.clockMs);
    if (this.phase === 'warning') {
      remainingMs = Math.max(
        0,
        this.warningStartedAt + this.config.warningMs - this.clockMs,
      );
    } else if (this.phase === 'active') {
      remainingMs = Math.max(
        0,
        this.activeStartedAt + this.config.durationMs - this.clockMs,
      );
    }

    return {
      phase: this.phase,
      eventIndex: this.eventIndex,
      type: this.type,
      direction: this.direction,
      remainingMs,
      clockMs: this.clockMs,
      nextEventAt: this.nextEventAt,
    };
  }
}
