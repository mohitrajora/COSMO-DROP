import { GAME, PLANET_TIERS } from '../config.js';

export const COMBO_WINDOW_MS = GAME.scoring.comboWindowMs;
export const MAX_COMBO_MULTIPLIER = GAME.scoring.maxComboMultiplier;
export const SUPERNOVA_BONUS = GAME.scoring.supernovaBonus;

/**
 * Score rules are kept separate from scene rendering so they can be tested
 * deterministically. A new combo starts at x1, grows to x5, and then stays
 * capped until the 1.2-second window expires.
 */
export default class ScoreSystem {
  constructor({ score = 0, best = 0 } = {}) {
    this.score = Math.max(0, Math.floor(Number(score) || 0));
    this.best = Math.max(this.score, Math.floor(Number(best) || 0));
    this.combo = 0;
    this.lastMergeAt = null;
  }

  awardMerge(resultTierIndex, timestamp) {
    const tier = PLANET_TIERS[resultTierIndex];
    if (!tier) throw new RangeError('Unknown result tier: ' + resultTierIndex);

    const inComboWindow = this.lastMergeAt !== null
      && timestamp - this.lastMergeAt <= COMBO_WINDOW_MS;
    this.combo = inComboWindow
      ? Math.min(MAX_COMBO_MULTIPLIER, this.combo + 1)
      : 1;
    this.lastMergeAt = timestamp;

    const multiplier = this.combo;
    const points = tier.points * multiplier;
    return this.addPoints(points, { basePoints: tier.points, multiplier, tierIndex: resultTierIndex });
  }

  awardSupernova() {
    return this.addPoints(SUPERNOVA_BONUS, { basePoints: SUPERNOVA_BONUS, multiplier: 1, supernova: true });
  }

  addPoints(points, details = {}) {
    this.score += points;
    const newBest = this.score > this.best;
    if (newBest) this.best = this.score;
    return {
      ...details,
      points,
      score: this.score,
      best: this.best,
      newBest,
      combo: this.combo,
    };
  }

  update(timestamp) {
    if (this.combo > 0 && this.lastMergeAt !== null
      && timestamp - this.lastMergeAt > COMBO_WINDOW_MS) {
      this.combo = 0;
      this.lastMergeAt = null;
      return true;
    }
    return false;
  }
}
