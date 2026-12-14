import Phaser from 'phaser';
import { GAME, PLANET_TIERS } from '../config.js';

/**
 * Bounded visual-only feedback pools.
 * Matter bodies remain hidden but untouched; separate Phaser images provide
 * pop, squash/stretch and breathing without changing collision geometry.
 */
export default class JuiceSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = Array.from({ length: GAME.juice.particlePoolSize }, () => {
      const item = scene.add.circle(-100, -100, 3, 0xffffff, 0)
        .setDepth(45).setVisible(false).setActive(false)
        .setBlendMode(Phaser.BlendModes.ADD);
      item.juiceBusy = false;
      item.juiceTween = null;
      return item;
    });
    this.rings = Array.from({ length: GAME.juice.ringPoolSize }, () => {
      const item = scene.add.circle(-100, -100, 12, 0xffffff, 0)
        .setDepth(44).setStrokeStyle(3, 0xffffff, 0)
        .setVisible(false).setActive(false);
      item.juiceBusy = false;
      item.juiceTween = null;
      return item;
    });
    this.floatingTexts = Array.from({ length: GAME.juice.floatingTextPoolSize }, () => {
      const item = scene.add.text(-100, -100, '', {
        fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
        fontSize: '28px',
        fontStyle: 'bold',
        color: '#ffffff',
      }).setOrigin(0.5).setDepth(50).setVisible(false).setActive(false);
      item.juiceBusy = false;
      item.juiceTween = null;
      return item;
    });
    this.particlesEmitted = 0;
    this.particlesDropped = 0;
    this.ringsEmitted = 0;
    this.floatingTextsShown = 0;
    this.dustPuffs = 0;
    this.dustParticlesEmitted = 0;
  }

  attachPlanet(planet) {
    const visual = this.scene.add.image(planet.x, planet.y, planet.texture.key)
      .setDepth(planet.depth + 0.01)
      .setScale(GAME.juice.spawnStartScale);

    planet.setVisible(false);
    planet.juiceVisual = visual;
    planet.juiceAnimating = true;
    planet.juiceRestMs = 0;
    planet.juiceBreathPhase = Phaser.Math.FloatBetween(0, Math.PI * 2);
    planet.juiceTween = null;

    planet.once('destroy', () => {
      planet.juiceTween?.stop();
      if (visual.active) visual.destroy();
      planet.juiceVisual = null;
    });

    planet.juiceTween = this.scene.tweens.add({
      targets: visual,
      scale: GAME.juice.spawnOvershootScale,
      duration: GAME.juice.spawnPopMs,
      ease: 'Back.Out',
      onComplete: () => {
        if (!visual.active || !planet.active) return;
        planet.juiceTween = this.scene.tweens.add({
          targets: visual,
          scale: 1,
          duration: GAME.juice.spawnSettleMs,
          ease: 'Cubic.Out',
          onComplete: () => {
            planet.juiceAnimating = false;
            planet.juiceTween = null;
            visual.setScale(1);
          },
        });
      },
    });
  }

  update(delta) {
    const step = Math.max(0, Math.min(50, Number(delta) || 16));
    const now = this.scene.time.now;
    for (const planet of this.scene.planets.values()) {
      const visual = planet?.juiceVisual;
      if (!planet?.active || !planet.body || !visual?.active) continue;
      // Sleeping Matter bodies cannot change transform until they are woken.
      // Avoid touching their visual transform, and skip unchanged alpha writes.
      const sleeping = planet.body.isSleeping;
      if (!sleeping) {
        if (visual.x !== planet.x || visual.y !== planet.y) {
          visual.setPosition(planet.x, planet.y);
        }
        if (visual.rotation !== planet.rotation) {
          visual.setRotation(planet.rotation);
        }
      }
      if (visual.alpha !== planet.alpha) visual.setAlpha(planet.alpha);
      if (planet.juiceAnimating) continue;

      const velocity = planet.body.velocity ?? { x: 0, y: 0 };
      const speed = sleeping ? 0 : Math.hypot(velocity.x ?? 0, velocity.y ?? 0);
      if (planet.body.isSleeping || speed <= GAME.juice.restSpeedThreshold) {
        planet.juiceRestMs = (planet.juiceRestMs ?? 0) + step;
      } else {
        planet.juiceRestMs = 0;
      }

      let targetScaleX = 1;
      let targetScaleY = 1;
      if (planet.juiceRestMs >= GAME.juice.idleDelayMs) {
        const phase = (now / GAME.juice.breathPeriodMs) * Math.PI * 2
          + (planet.juiceBreathPhase ?? 0);
        const breath = Math.sin(phase) * GAME.juice.breathAmplitude;
        targetScaleX += breath;
        targetScaleY -= breath * 0.55;
      }
      if (visual.scaleX !== targetScaleX || visual.scaleY !== targetScaleY) {
        visual.setScale(targetScaleX, targetScaleY);
      }
    }
  }

  onMerge(planet, x, y, level, color) {
    this.emitBurst(x, y, color, level);
    this.emitRing(x, y, '#ffffff');
    const visual = planet?.juiceVisual;
    if (!visual?.active) return;

    planet.juiceTween?.stop();
    planet.juiceAnimating = true;
    planet.juiceRestMs = 0;
    planet.juiceTween = this.scene.tweens.add({
      targets: visual,
      scaleX: GAME.juice.mergeStretchX,
      scaleY: GAME.juice.mergeSquashY,
      duration: GAME.juice.squashMs,
      yoyo: true,
      repeat: 1,
      ease: 'Sine.InOut',
      onComplete: () => {
        if (!visual.active) return;
        visual.setScale(1);
        planet.juiceAnimating = false;
        planet.juiceTween = null;
      },
    });
  }

  emitBurst(x, y, color, level = 0, multiplier = 1) {
    const count = Math.min(
      GAME.juice.particleCountMax,
      GAME.juice.particleCountBase + (Math.max(0, level) * GAME.juice.particleCountPerTier),
    ) * multiplier;
    const tint = Phaser.Display.Color.HexStringToColor(color).color;
    for (let index = 0; index < count; index += 1) {
      const particle = this.particles.find((item) => !item.juiceBusy);
      if (!particle) {
        this.particlesDropped += 1;
        continue;
      }
      particle.juiceBusy = true;
      particle.setActive(true).setVisible(true).setPosition(x, y);
      particle.setFillStyle(tint, 1).setAlpha(0.95);
      particle.setScale(Phaser.Math.FloatBetween(0.55, 1.2));
      const angle = (Math.PI * 2 * index / count) + Phaser.Math.FloatBetween(-0.18, 0.18);
      const distance = Phaser.Math.FloatBetween(
        GAME.juice.particleDistanceMin,
        GAME.juice.particleDistanceMax + (level * 2),
      );
      particle.juiceTween = this.scene.tweens.add({
        targets: particle,
        x: x + Math.cos(angle) * distance,
        y: y + Math.sin(angle) * distance,
        alpha: 0,
        scale: 0.08,
        duration: Phaser.Math.Between(GAME.juice.particleLifeMinMs, GAME.juice.particleLifeMaxMs),
        ease: 'Cubic.Out',
        onComplete: () => this.release(particle),
      });
      this.particlesEmitted += 1;
    }
  }

  onFloorContact(planet) {
    if (!planet?.active || planet.floorDustEmitted) return;
    planet.floorDustEmitted = true;
    const tier = PLANET_TIERS[planet.level];
    if (!tier) return;
    const count = Math.min(
      GAME.juice.floorDustMaxParticles,
      GAME.juice.floorDustMinParticles + Math.min(planet.level, 4),
    );
    this.emitFloorDust(planet.x, planet.y + tier.r * 0.72, count);
  }

  emitFloorDust(x, y, count) {
    const dustColor = Phaser.Display.Color.HexStringToColor('#aeb9df').color;
    for (let index = 0; index < count; index += 1) {
      const particle = this.particles.find((item) => !item.juiceBusy);
      if (!particle) {
        this.particlesDropped += 1;
        continue;
      }
      particle.juiceBusy = true;
      particle.setActive(true).setVisible(true).setPosition(x, y);
      particle.setFillStyle(dustColor, 1).setAlpha(0.72);
      particle.setScale(Phaser.Math.FloatBetween(0.35, 0.7));
      const angle = Math.PI + Phaser.Math.FloatBetween(0.14, Math.PI - 0.14);
      const distance = Phaser.Math.FloatBetween(12, 30);
      particle.juiceTween = this.scene.tweens.add({
        targets: particle,
        x: x + Math.cos(angle) * distance,
        y: y + Math.sin(angle) * distance,
        alpha: 0,
        scale: 0.05,
        duration: Phaser.Math.Between(170, 260),
        ease: 'Cubic.Out',
        onComplete: () => this.release(particle),
      });
      this.particlesEmitted += 1;
      this.dustParticlesEmitted += 1;
    }
    this.dustPuffs += 1;
  }

  emitRing(x, y, color) {
    const ring = this.rings.find((item) => !item.juiceBusy);
    if (!ring) return false;
    ring.juiceBusy = true;
    ring.setActive(true).setVisible(true).setPosition(x, y);
    ring.setScale(0.25).setAlpha(0.95);
    ring.setStrokeStyle(3, Phaser.Display.Color.HexStringToColor(color).color, 0.95);
    ring.juiceTween = this.scene.tweens.add({
      targets: ring,
      scale: GAME.juice.ringMaxScale,
      alpha: 0,
      duration: GAME.juice.ringDurationMs,
      ease: 'Cubic.Out',
      onComplete: () => this.release(ring),
    });
    this.ringsEmitted += 1;
    return true;
  }

  showFloatingText(x, y, value, color) {
    const label = this.floatingTexts.find((item) => !item.juiceBusy);
    if (!label) return false;
    label.juiceBusy = true;
    label.setActive(true).setVisible(true).setText(value).setPosition(x, y);
    label.setColor(color).setFontSize(28).setAlpha(1).setScale(0.92);
    label.setShadow(0, 0, color, 14, true, true);
    label.juiceTween = this.scene.tweens.add({
      targets: label,
      y: y - GAME.scoring.floatingTextRisePx,
      alpha: 0,
      scale: 1.08,
      duration: GAME.scoring.floatingTextDurationMs,
      ease: 'Cubic.Out',
      onComplete: () => this.release(label),
    });
    this.floatingTextsShown += 1;
    return true;
  }

  release(item) {
    item.juiceTween = null;
    item.juiceBusy = false;
    item.setVisible(false).setActive(false).setAlpha(0).setPosition(-100, -100).setScale(1);
  }

  getSnapshot() {
    return {
      particlePoolSize: this.particles.length,
      activeParticles: this.particles.filter((item) => item.juiceBusy).length,
      particlesEmitted: this.particlesEmitted,
      particlesDropped: this.particlesDropped,
      ringPoolSize: this.rings.length,
      activeRings: this.rings.filter((item) => item.juiceBusy).length,
      ringsEmitted: this.ringsEmitted,
      floatingTextPoolSize: this.floatingTexts.length,
      activeFloatingTexts: this.floatingTexts.filter((item) => item.juiceBusy).length,
      floatingTextsShown: this.floatingTextsShown,
      dustPuffs: this.dustPuffs,
      dustParticlesEmitted: this.dustParticlesEmitted,
    };
  }

  clear() {
    for (const pool of [this.particles, this.rings, this.floatingTexts]) {
      for (const item of pool) item.juiceTween?.stop();
    }
  }
}
