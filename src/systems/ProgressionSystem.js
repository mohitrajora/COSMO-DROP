import { GAME, PLANET_TIERS } from '../config.js';

/**
 * Return the configured planet-drop weights for the current score.
 * The base distribution stays in place until startScore, then moves linearly
 * toward larger tiers until fullScore. The values remain integers for Phaser's
 * weighted random selection.
 */
export function getSpawnTierWeights(score = 0) {
  const ramp = GAME.physics.spawnDifficultyRamp;
  const numericScore = Number(score);
  const safeScore = Number.isFinite(numericScore) ? Math.max(0, numericScore) : 0;
  const scoreRange = Math.max(1, ramp.fullScore - ramp.startScore);
  const progress = Math.max(0, Math.min(1, (safeScore - ramp.startScore) / scoreRange));

  return GAME.physics.spawnedTierWeights.map((weight, index) => {
    const adjustment = ramp.weightAdjustments[index] ?? 0;
    return Math.max(1, Math.round(weight + (adjustment * progress)));
  });
}

/**
 * Return the next planet index a player is working toward, or null after
 * discovering the final tier.
 */
export function getNextMilestoneTier(bestTier = 0) {
  const numericTier = Number(bestTier);
  const safeTier = Number.isFinite(numericTier)
    ? Math.max(0, Math.min(PLANET_TIERS.length - 1, Math.floor(numericTier)))
    : 0;

  return GAME.progression.milestoneTierIndices.find((tierIndex) => tierIndex > safeTier) ?? null;
}
