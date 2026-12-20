import Phaser from 'phaser';
import { GAME, PLANET_TIERS } from '../config.js';
import { createPlanetTextures } from '../systems/TextureFactory.js';
import MergeSystem from '../systems/MergeSystem.js';
import JuiceSystem from '../systems/JuiceSystem.js';
import ScoreSystem from '../systems/ScoreSystem.js';
import { loadSave, saveBestScore, saveBestTier, saveAudioSettings } from '../systems/Storage.js';
import { getSpawnTierWeights } from '../systems/ProgressionSystem.js';

const W = 720;
const H = 1280;
const BOX = { left: 120, right: 600, top: 465, bottom: 1020 };
const DANGER_Y = GAME.danger.lineY;
const DROP_INTERVAL_MS = 420;
const MAX_QUEUED_DROPS = 2;
const MAX_PLANETS = 80;

const COSMIC_EVENT_SEQUENCE = ['lowGravity', 'solarWind', 'gravitySurge'];
const COSMIC_EVENT_DEFINITIONS = {
  lowGravity: { label: 'LOW GRAVITY', color: '#85eaff' },
  solarWind: { label: 'SOLAR WIND', color: '#c2a5ff' },
  gravitySurge: { label: 'GRAVITY SURGE', color: '#ffb477' },
};


export default class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
    this.planets = new Map();
    this.isReady = false;
    this.keyDownCount = 0;
    this.lastKeyCode = null;
    this.saveData = loadSave();
    this.scoreSystem = new ScoreSystem({ score: 0, best: this.saveData.bestScore });
    this.score = this.scoreSystem.score;
    this.best = this.scoreSystem.best;
    this.displayedScore = 0;
    this.scoreDisplayValue = { value: 0 };
    this.scoreTween = null;
    this.highestTierReached = 0;
    this.firstRunHint = null;
    this.lastGeneratedTier = -1;
    this.generatedTierStreak = 0;
    this.currentLevel = this.randomNextLevel(-1);
    this.nextLevel = this.randomNextLevel(this.currentLevel);
    this.mergeCount = 0;
    this.supernovaCount = 0;
    this.mergeSystem = null;
    this.dropping = false;
    this.dropCooldownUntil = 0;
    this.pendingDrops = [];
    this.updateTicks = 0;
    this.gameplayClock = 0;
    this.cosmicEvent = null;
    this.cosmicEventSequenceIndex = 0;
    this.nextCosmicEventAt = GAME.cosmicEvents.firstDelayMs;
    this.nextSolarWindDirection = 1;
    this.cosmicEventDisplayCache = '';
    this.gameOver = false;
    this.newBestThisRun = false;
    this.newBestBadge = null;
    this.overflowingPlanetCount = 0;
    this.dangerWarningActive = false;
    this.longestOverflowMs = 0;
    this.gameOverOverlay = null;
    this.restartRequested = false;
    this.paused = false;
    this.shakes = GAME.powerUps.startingCharges;
    this.vacuums = GAME.powerUps.startingCharges;
    this.nextPowerUpRewardAt = GAME.powerUps.rewardIntervalPoints;
    this.powerUpRewardsEarned = 0;
    this.powerUpButtons = {};
    this.combo = 0;
    this.lastMergeAt = null;
    this.muted = this.saveData.muted;
    this.musicEnabled = this.saveData.musicEnabled;
    this.audioSystem = null;
    this.crazyGamesSDK = null;
    this.reviveUsedThisRun = false;
    this.reviveAttemptedThisRun = false;
    this.reviveAdPending = false;
    this.midgameAdPending = false;
    this.environmentPaused = false;
    this.reviveAdButton = null;
    this.reviveAdLabel = null;
    this.reviveStatusText = null;
    this.lastShakeAt = 0;
    this.floorContactCount = 0;
    this.hitStopTriggered = 0;
    this.hitStopDurationMs = 0;
    this.hitStopActive = false;
    this.hitStopTimer = null;
  }

  create() {
    const showFirstRunHint = this.registry.get('showFirstRunHint') === true;
    this.registry.set('showFirstRunHint', false);
    const resumeMatterAfterRestart = this.restartRequested;
    this.restartRequested = false;
    this.isReady = false;
    // Refresh storage at scene start so choices made on the menu are carried
    // into this run even though Phaser constructs scenes up front.
    this.saveData = loadSave();
    this.scoreSystem = new ScoreSystem({ score: 0, best: this.saveData.bestScore });
    this.score = this.scoreSystem.score;
    this.best = this.scoreSystem.best;
    this.displayedScore = 0;
    this.scoreDisplayValue.value = 0;
    this.combo = 0;
    this.lastMergeAt = null;
    this.muted = this.saveData.muted;
    this.musicEnabled = this.saveData.musicEnabled;
    this.audioSystem = this.registry.get('audioSystem') ?? this.audioSystem;
    this.crazyGamesSDK = this.registry.get('crazyGamesSDK') ?? this.crazyGamesSDK;
    this.audioSystem?.setMuted(this.muted);
    this.audioSystem?.setMusicEnabled(this.musicEnabled);

    // Reset all run-scoped state whenever Play Again restarts this scene.
    this.planets = new Map();
    this.pendingDrops = [];
    this.dropping = false;
    this.dropCooldownUntil = 0;
    this.paused = false;
    this.gameOver = false;
    this.newBestThisRun = false;
    this.newBestBadge = null;
    this.gameplayClock = 0;
    this.cosmicEvent = null;
    this.cosmicEventSequenceIndex = 0;
    this.nextCosmicEventAt = GAME.cosmicEvents.firstDelayMs;
    this.nextSolarWindDirection = 1;
    this.cosmicEventDisplayCache = '';
    this.matter.world.engine.world.gravity.x = 0;
    this.matter.world.engine.world.gravity.y = GAME.physics.gravityY;
    this.overflowingPlanetCount = 0;
    this.dangerWarningActive = false;
    this.longestOverflowMs = 0;
    this.gameOverOverlay = null;
    this.pauseOverlay = null;
    this.menuRequested = false;
    this.pendingSceneAction = null;
    this.lastGameOverTap = null;
    this.testDangerClockOverride = false;
    this.testDangerSpeedOverride = null;
    this.testDangerSpawnClock = 0;
    this.testDangerElapsedMs = 0;
    this.shakes = GAME.powerUps.startingCharges;
    this.vacuums = GAME.powerUps.startingCharges;
    this.nextPowerUpRewardAt = GAME.powerUps.rewardIntervalPoints;
    this.powerUpRewardsEarned = 0;
    this.powerUpButtons = {};
    this.reviveUsedThisRun = false;
    this.reviveAttemptedThisRun = false;
    this.reviveAdPending = false;
    this.midgameAdPending = false;
    this.environmentPaused = false;
    this.reviveAdButton = null;
    this.reviveAdLabel = null;
    this.reviveStatusText = null;
    this.mergeCount = 0;
    this.supernovaCount = 0;
    this.floorContactCount = 0;
    this.hitStopTriggered = 0;
    this.hitStopDurationMs = 0;
    this.hitStopActive = false;
    this.hitStopTimer?.remove(false);
    this.hitStopTimer = null;
    this.lastGeneratedTier = -1;
    this.generatedTierStreak = 0;
    this.currentLevel = this.randomNextLevel(-1);
    this.nextLevel = this.randomNextLevel(this.currentLevel);
    this.highestTierReached = 0;
    this.scoreTween = null;
    if (resumeMatterAfterRestart) this.matter.world.resume();

    this.cameras.main.setBackgroundColor('#101033');
    this.drawBackground();
    this.createTextures();
    this.juice = new JuiceSystem(this);
    this.createHeader();
    this.createCosmicEventDisplay();
    this.createChamber();
    this.createBottomHudShelf();
    this.createEvolution();
    this.createPowerButtons();
    this.createPreview();
    this.bindControls();
    this.mergeSystem = new MergeSystem(this);
    // Floor feedback must remain independent of the gameplay update's
    // paused/game-over early returns. Phaser emits POST_UPDATE every frame.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.mergeSystem?.clear();
      this.juice?.clear();
    });
    this.isReady = true;
    if (showFirstRunHint) this.showFirstRunHint();
    this.crazyGamesSDK?.gameplayStart();
  }

  drawBackground() {
    const g = this.add.graphics().setDepth(-30);
    g.fillGradientStyle(0x070b1c, 0x111936, 0x1b1740, 0x080d24, 1);
    g.fillRect(0, 0, W, H);

    const haze = this.add.graphics().setDepth(-22);
    haze.fillStyle(0x49328b, 0.1);
    haze.fillEllipse(360, 930, 900, 650);
    haze.fillStyle(0x246c9b, 0.075);
    haze.fillEllipse(85, 430, 520, 440);
    haze.fillStyle(0x8f3d9b, 0.055);
    haze.fillEllipse(640, 650, 470, 560);
    haze.fillStyle(0x4e77c8, 0.05);
    haze.fillEllipse(360, 180, 600, 280);

    const orbitalDepth = this.add.graphics().setDepth(-20);
    orbitalDepth.lineStyle(1, 0x8da0e8, 0.075);
    orbitalDepth.strokeEllipse(360, 650, 820, 430);
    orbitalDepth.strokeEllipse(360, 650, 920, 520);
    orbitalDepth.lineStyle(1, 0x53d6e9, 0.055);
    orbitalDepth.strokeEllipse(360, 650, 700, 600);

    this.starField = [];
    this.starWarpTimer = 0;
    this.starWarpIntensity = 0;
    this.starWarpOrigin = { x: W / 2, y: 720 };
    this.starWarpGraphics = this.add.graphics().setDepth(-12)
      .setBlendMode(Phaser.BlendModes.ADD);

    const settings = GAME.backgroundStars;
    const layers = [
      { count: settings.farCount, speed: settings.farSpeed, radius: 0.8, alpha: 0.28 },
      { count: settings.midCount, speed: settings.midSpeed, radius: 1.2, alpha: 0.38 },
      { count: settings.nearCount, speed: settings.nearSpeed, radius: 1.7, alpha: 0.5 },
    ];
    layers.forEach((layer, layerIndex) => {
      for (let index = 0; index < layer.count; index += 1) {
        const x = Phaser.Math.Between(8, W - 8);
        const y = Phaser.Math.Between(10, H - 10);
        const alpha = Phaser.Math.FloatBetween(layer.alpha * 0.55, layer.alpha);
        const dot = this.add.circle(x, y, layer.radius, 0xe7f3ff, alpha)
          .setDepth(-16 + layerIndex)
          .setBlendMode(Phaser.BlendModes.ADD);
        this.starField.push({
          dot, x, y, alpha,
          phase: Phaser.Math.FloatBetween(0, Math.PI * 2),
          speed: layer.speed,
          layerIndex,
          warpMultiplier: settings.warpDepthMultiplier[layerIndex],
        });
      }
    });
  }

  triggerStarWarp(x, y, intensity = 1) {
    this.starWarpOrigin.x = x;
    this.starWarpOrigin.y = y;
    this.starWarpTimer = GAME.juice.starWarpDurationMs;
    this.starWarpIntensity = Math.max(this.starWarpIntensity, intensity);
  }

  updateStarField(delta) {
    const step = Math.max(0, Math.min(50, Number(delta) || 16));
    const warpActive = this.starWarpTimer > 0;
    const warpProgress = warpActive ? this.starWarpTimer / GAME.juice.starWarpDurationMs : 0;
    const origin = this.starWarpOrigin;
    this.starWarpGraphics.clear();

    for (const star of this.starField) {
      const previousX = star.x;
      const previousY = star.y;
      if (warpActive) {
        const dx = star.x - origin.x;
        const dy = star.y - origin.y;
        const distance = Math.max(1, Math.hypot(dx, dy));
        const speed = GAME.juice.starWarpSpeed * star.warpMultiplier
          * this.starWarpIntensity * warpProgress * step;
        star.x += (dx / distance) * speed;
        star.y += (dy / distance) * speed;
        this.starWarpGraphics.lineStyle(1 + (star.layerIndex * 0.45), 0xb7d5ff, 0.15 + warpProgress * 0.42);
        this.starWarpGraphics.lineBetween(previousX, previousY, star.x, star.y);

        if (star.x < -12 || star.x > W + 12 || star.y < -12 || star.y > H + 12) {
          star.x = origin.x + Phaser.Math.FloatBetween(-24, 24);
          star.y = origin.y + Phaser.Math.FloatBetween(-24, 24);
        }
      } else {
        star.y += star.speed * step;
        if (star.y > H + 4) {
          star.y = -4;
          star.x = Phaser.Math.Between(8, W - 8);
        }
      }
      star.dot.setPosition(star.x, star.y);
      const twinkle = 0.78 + 0.22 * Math.sin((this.time.now / 760) + star.phase);
      star.dot.setAlpha(star.alpha * twinkle);
    }

    if (warpActive) {
      this.starWarpTimer = Math.max(0, this.starWarpTimer - step);
      if (this.starWarpTimer === 0) this.starWarpIntensity = 0;
    }
  }

  createTextures() {
    this.textureDefinitions = createPlanetTextures(this);
  }

  showFirstRunHint() {
    const overlay = this.add.container(W / 2, 405).setDepth(30);
    const panel = this.add.rectangle(0, 0, 500, 66, 0x111a3c, 0.96)
      .setStrokeStyle(1, 0x8feaff, 0.8);
    const heading = this.add.text(0, -12, 'FIRST DROP', {
      fontSize: '15px', fontStyle: 'bold', color: '#8feaff', letterSpacing: 3,
    }).setOrigin(0.5);
    const detail = this.add.text(0, 12, 'DRAG TO AIM  ·  RELEASE TO DROP  ·  MATCH PAIRS', {
      fontSize: '14px', fontStyle: 'bold', color: '#ffffff', letterSpacing: 0.5,
    }).setOrigin(0.5);
    overlay.add([panel, heading, detail]);
    this.firstRunHint = overlay;
    this.tweens.add({
      targets: overlay,
      alpha: 0,
      delay: 3600,
      duration: 550,
      onComplete: () => {
        if (this.firstRunHint === overlay) this.firstRunHint = null;
        overlay.destroy();
      },
    });
  }

  createHeader() {
    const headerChrome = this.add.graphics().setDepth(-1);
    headerChrome.fillStyle(0x101a39, 0.84);
    headerChrome.fillRoundedRect(28, 24, 664, 224, 28);
    headerChrome.lineStyle(1.5, 0x8a9bd8, 0.27);
    headerChrome.strokeRoundedRect(28, 24, 664, 224, 28);
    headerChrome.lineStyle(1, 0x65d7ed, 0.16);
    headerChrome.lineBetween(52, 101, 668, 101);
    headerChrome.lineBetween(52, 244, 668, 244);

    this.pauseButtonText = this.makeRoundButton(58, 54, 'Ⅱ', 27);
    this.add.text(360, 56, 'COSMO DROP', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '34px',
      fontStyle: 'bold',
      color: '#f4f7ff',
      letterSpacing: 4,
      shadow: { color: '#7f8fff', blur: 18, fill: true },
    }).setOrigin(0.5);
    this.soundButtonText = this.makeRoundButton(662, 54, this.muted ? '×' : '◖))', 24);

    this.add.text(62, 127, 'BEST RUN', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '14px',
      fontStyle: 'bold',
      color: '#9baedb',
      letterSpacing: 2.5,
    });
    this.bestText = this.add.text(62, 153, this.best.toLocaleString(), {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '32px',
      fontStyle: 'bold',
      color: '#ffe09a',
      shadow: { color: '#ffc55d', blur: 9, fill: true },
    });

    this.add.text(360, 119, 'SCORE', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '14px',
      fontStyle: 'bold',
      color: '#9baedb',
      letterSpacing: 3,
    }).setOrigin(0.5);
    this.scoreText = this.add.text(360, 139, '0', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '64px',
      fontStyle: 'bold',
      color: '#ffffff',
      shadow: { color: '#8feaff', blur: 14, fill: true },
    }).setOrigin(0.5, 0);

    this.comboText = this.add.text(360, 221, '', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '16px',
      fontStyle: 'bold',
      color: '#ffd34d',
      letterSpacing: 2,
      shadow: { color: '#ffd34d', blur: 12, fill: true },
    }).setOrigin(0.5).setVisible(false);

    this.add.text(570, 127, 'COMING UP', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '13px',
      fontStyle: 'bold',
      color: '#9baedb',
      letterSpacing: 2,
    }).setOrigin(0.5);
    this.nextIcon = this.add.image(570, 184, 'cosmo-' + this.nextLevel)
      .setDisplaySize(62, 62)
      .setDepth(2);
  }

    createChamber() {
    // Visual frame only: Matter bounds and the physical floor remain unchanged.
    const chamberChrome = this.add.graphics().setDepth(-5);
    chamberChrome.fillStyle(0x0b1430, 0.78);
    chamberChrome.fillRoundedRect(91, 448, 538, 590, 28);
    chamberChrome.lineStyle(2, 0x6e82c9, 0.42);
    chamberChrome.strokeRoundedRect(91, 448, 538, 590, 28);
    chamberChrome.lineStyle(1, 0x7be7f2, 0.2);
    chamberChrome.strokeRoundedRect(101, 458, 518, 570, 22);

    const innerGlow = this.add.graphics().setDepth(-4);
    innerGlow.fillStyle(0x35568f, 0.08);
    innerGlow.fillRoundedRect(112, 466, 496, 550, 18);
    innerGlow.fillStyle(0x8a63d2, 0.045);
    innerGlow.fillEllipse(360, 760, 470, 460);

    this.matter.world.setBounds(
      BOX.left, BOX.top, BOX.right - BOX.left, BOX.bottom - BOX.top,
      22, true, true, false, false,
    );
    this.floorBody = this.matter.add.rectangle(
      360, 1008, BOX.right - BOX.left, 28,
      { isStatic: true, friction: 0.85, restitution: 0.04 },
    );

    this.add.rectangle(360, 735, 528, 555, 0x202953, 0.3).setDepth(-2);
    this.add.rectangle(108, 735, 24, 555, 0x4c659b, 0.76)
      .setStrokeStyle(1, 0xa5caff, 0.4).setDepth(7);
    this.add.rectangle(612, 735, 24, 555, 0x4c659b, 0.76)
      .setStrokeStyle(1, 0xa5caff, 0.4).setDepth(7);
    this.add.rectangle(360, 1008, 528, 28, 0x49618f, 0.92)
      .setStrokeStyle(1.5, 0xc1e3ff, 0.48).setDepth(7);

    const floorLight = this.add.graphics().setDepth(8);
    floorLight.lineStyle(2, 0xbdeaff, 0.42);
    floorLight.lineBetween(112, 994, 608, 994);
    floorLight.lineStyle(1, 0x90a8e5, 0.24);
    floorLight.lineBetween(124, 1017, 596, 1017);

    this.add.rectangle(360, DANGER_Y, 480, 2, 0x4f5ca8, 0.8).setDepth(2);
    this.dangerGraphics = this.add.graphics().setDepth(8);
    this.dangerGraphics.lineStyle(2, 0xff6481, 0.96);
    for (let x = BOX.left; x < BOX.right; x += 12) {
      this.dangerGraphics.lineBetween(x, DANGER_Y, x + 6, DANGER_Y);
    }
    this.dangerLabel = this.add.text(598, DANGER_Y - 26, 'DANGER LINE', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '13px',
      fontStyle: 'bold',
      color: '#ff8296',
      letterSpacing: 2.5,
      shadow: { color: '#ff345f', blur: 8, fill: true },
    }).setOrigin(1, 0).setDepth(9);
    this.dangerWarningText = this.add.text(360, BOX.top + 24, 'TOO HIGH — DROP BELOW THE LINE', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '15px',
      fontStyle: 'bold',
      color: '#ff9aac',
      letterSpacing: 1.5,
      shadow: { color: '#ff345f', blur: 12, fill: true },
    }).setOrigin(0.5).setDepth(11).setVisible(false);
    this.aimGuide = this.add.graphics().setDepth(6);
  }

    createBottomHudShelf() {
    // A distinct control shelf separates the physical playfield from progress UI.
    this.hudShelf = this.add.rectangle(
      W / 2,
      (1034 + H) / 2,
      W,
      H - 1034,
      0x0b122c,
      0.985,
    ).setDepth(12).setStrokeStyle(1, 0x6278b7, 0.3);

    this.hudShelfTopLine = this.add.rectangle(
      W / 2, 1034, W, 2, 0x79dcf0, 0.48,
    ).setDepth(13);

    const shelfChrome = this.add.graphics().setDepth(13);
    shelfChrome.lineStyle(1, 0x7186c4, 0.18);
    shelfChrome.lineBetween(34, 1160, 686, 1160);
    shelfChrome.lineStyle(1, 0x6cd8ed, 0.12);
    shelfChrome.lineBetween(56, 1064, 664, 1064);
  }

    createEvolution() {
    const evolutionTrack = this.add.graphics().setDepth(14);
    evolutionTrack.fillStyle(0x121d3d, 0.76);
    evolutionTrack.fillRoundedRect(38, 1071, 644, 86, 18);
    evolutionTrack.lineStyle(1, 0x6e80bd, 0.28);
    evolutionTrack.strokeRoundedRect(38, 1071, 644, 86, 18);
    evolutionTrack.lineStyle(2, 0x778bc7, 0.2);
    evolutionTrack.lineBetween(91, 1100, 629, 1100);

    this.evolutionTitle = this.add.text(360, 1050, 'PLANET EVOLUTION', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '13px',
      fontStyle: 'bold',
      color: '#a8b8e5',
      letterSpacing: 3.5,
    }).setOrigin(0.5).setDepth(16);

    this.evolutionIcons = [];
    this.evolutionRings = [];
    const startX = 72;
    const gap = 57;
    PLANET_TIERS.forEach((level, i) => {
      const x = startX + i * gap;
      const ring = this.add.circle(x, 1100, 22, 0xffffff, 0)
        .setStrokeStyle(2, 0xffd978, i === 0 ? 0.95 : 0)
        .setVisible(i === 0)
        .setDepth(17);
      const icon = this.add.image(x, 1100, 'cosmo-' + i).setDepth(18);
      icon.setDisplaySize(34, 34);
      icon.setAlpha(i === 0 ? 1 : 0.42);
      this.evolutionIcons.push(icon);
      this.evolutionRings.push(ring);
      if (i < PLANET_TIERS.length - 1) {
        this.add.text(x + 28, 1100, '›', {
          fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
          fontSize: '22px',
          color: '#7889bf',
        }).setOrigin(0.5).setDepth(16);
      }
    });
    this.evolutionName = this.add.text(360, 1133, 'STARDUST', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#c0d2ff',
      letterSpacing: 2.5,
    }).setOrigin(0.5).setDepth(16);
  }

    updateEvolutionProgress(tierIndex) {
    if (!Number.isInteger(tierIndex) || tierIndex < 0 || tierIndex >= PLANET_TIERS.length) return;
    this.highestTierReached = Math.max(this.highestTierReached, tierIndex);
    if (this.highestTierReached > (this.saveData?.bestTier ?? 0)) {
      this.saveData = saveBestTier(this.highestTierReached);
    }
    this.evolutionIcons.forEach((icon, index) => {
      icon.setAlpha(index <= this.highestTierReached ? 1 : 0.48);
      // setScale() would restore the texture's native pixel dimensions,
      // which grow with planet tier. Keep the evolution strip icon-sized.
      const iconSize = index === tierIndex ? 38 : (index <= this.highestTierReached ? 34 : 30);
      icon.setDisplaySize(iconSize, iconSize);
    });
    this.evolutionRings.forEach((ring, index) => {
      ring.setVisible(index === tierIndex);
      ring.setStrokeStyle(2, 0xffd34d, index === tierIndex ? 0.95 : 0);
    });
    this.evolutionName.setText(PLANET_TIERS[tierIndex].name.toUpperCase());
    this.evolutionName.setColor(tierIndex >= 8 ? '#ffe28a' : '#b9c7ff');
  }

  createPowerButtons() {
    this.powerUpButtons = {};
    this.makePill(205, 1180, 'SHAKE', this.shakes);
    this.makePill(515, 1180, 'VACUUM', this.vacuums);
    this.updatePowerUpButtonStates();
    this.instructionText = this.add.text(360, 1250, 'DRAG TO AIM  ·  RELEASE TO DROP', {
      fontSize: '16px', fontStyle: 'bold', color: '#9aa9dc', letterSpacing: 2,
    }).setOrigin(0.5).setDepth(22);
  }

  createPreview() {
    this.aimX = 360;
    this.preview = this.add.image(this.aimX, 300, 'cosmo-' + this.currentLevel).setDepth(10);
    this.preview.setDisplaySize(PLANET_TIERS[this.currentLevel].r * 1.8, PLANET_TIERS[this.currentLevel].r * 1.8);
    this.preview.setAlpha(0.95);
    this.updateAimGuide();
  }

  bindControls() {
    const canvas = this.game.canvas;
    canvas.style.touchAction = 'none';
    canvas.style.outline = 'none';
    canvas.tabIndex = 0;
    this.isAiming = false;
    this.activePointerId = null;

    const toGamePoint = (event) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return { x: this.aimX, y: 0 };
      return {
        x: ((event.clientX - rect.left) / rect.width) * W,
        y: ((event.clientY - rect.top) / rect.height) * H,
      };
    };

    const handleUiTap = (event, point) => {
      if (this.gameOver) {
        this.lastGameOverTap = { x: point.x, y: point.y };
        event.preventDefault();
        if (point.y >= 730 && point.y < 795
          && point.x >= 115 && point.x <= 605) {
          this.watchAdToRevive();
        } else if (point.y >= 790 && point.y <= 920) {
          if (point.x >= 115 && point.x <= 345) this.restartGame();
          else if (point.x >= 375 && point.x <= 605) this.returnToMenu();
        }
        return true;
      }

      // A tap while the pause overlay is visible resumes the simulation.
      if (point.y <= 105 && point.x <= 110) {
        event.preventDefault();
        this.togglePause();
        return true;
      }
      if (point.y <= 105 && point.x >= 610) {
        event.preventDefault();
        this.toggleSound();
        return true;
      }

      // Explicit pause actions also have a native-pointer fallback. This
      // keeps the three controls reliable across mouse, touch and Phaser input
      // dispatch ordering without making arbitrary taps resume the game.
      if (this.paused) {
        event.preventDefault();
        if (point.x >= 195 && point.x <= 525) {
          if (point.y >= 558 && point.y <= 626) this.togglePause();
          else if (point.y >= 654 && point.y <= 722) this.restartGame();
          else if (point.y >= 750 && point.y <= 818) this.returnToMenu();
        }
        return true;
      }

      if (point.y >= 1135 && point.y <= 1230 && point.x >= 70 && point.x <= 345) {
        event.preventDefault();
        this.useShake();
        return true;
      }
      if (point.y >= 1135 && point.y <= 1230 && point.x >= 375 && point.x <= 650) {
        event.preventDefault();
        this.useVacuum();
        return true;
      }
      return false;
    };

    const onPointerDown = (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      this.audioSystem?.unlock();
      if (this.activePointerId !== null) return;
      const point = toGamePoint(event);
      if (handleUiTap(event, point)) return;
      if (this.paused) return;
      if (point.y < 250 || point.y > BOX.bottom + 40) return;

      event.preventDefault();
      canvas.focus({ preventScroll: true });
      this.isAiming = true;
      this.activePointerId = event.pointerId;
      try { canvas.setPointerCapture(event.pointerId); } catch { /* optional browser support */ }
      this.setAimX(point.x);
    };

    const onPointerMove = (event) => {
      if (!this.isAiming || event.pointerId !== this.activePointerId || this.paused) return;
      event.preventDefault();
      this.setAimX(toGamePoint(event).x);
    };

    const finishPointer = (event, shouldDrop) => {
      if (!this.isAiming || event.pointerId !== this.activePointerId) return;
      if (shouldDrop && !this.paused) {
        this.setAimX(toGamePoint(event).x);
        this.dropPlanet(this.aimX);
      }
      this.isAiming = false;
      this.activePointerId = null;
    };

    const onPointerUp = (event) => finishPointer(event, true);
    const onPointerCancel = (event) => finishPointer(event, false);
    const onLostCapture = (event) => finishPointer(event, false);
    const onWindowBlur = () => {
      this.isAiming = false;
      this.activePointerId = null;
      this.pauseForEnvironment();
    };
    const onVisibilityChange = () => {
      if (document.hidden) this.pauseForEnvironment();
    };

    canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
    canvas.addEventListener('pointermove', onPointerMove, { passive: false });
    canvas.addEventListener('pointerup', onPointerUp, { passive: false });
    canvas.addEventListener('pointercancel', onPointerCancel, { passive: false });
    canvas.addEventListener('lostpointercapture', onLostCapture);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);

    const onKeyDown = (event) => {
      this.audioSystem?.unlock();
      this.keyDownCount = (this.keyDownCount || 0) + 1;
      this.lastKeyCode = event.code;
      const code = event.code;
      const isDropKey = code === 'Space' || code === 'ArrowDown' || code === 'Enter';
      const isShakeKey = code === 'Digit1' || code === 'Numpad1';
      const isVacuumKey = code === 'Digit2' || code === 'Numpad2';
      // Escape belongs to the browser/portal (CrazyGames uses it to exit fullscreen).
      const isPauseKey = code === 'KeyP';
      const isMuteKey = code === 'KeyM';
      const isRestartKey = code === 'KeyR';
      const isMenuKey = code === 'KeyM';
      if (
        isDropKey || isShakeKey || isVacuumKey
        || (this.gameOver && code !== 'Escape')
        || (this.paused && code !== 'Escape')
      ) event.preventDefault();
      if (this.gameOver) {
        if (event.repeat) return;
        if (isRestartKey || code === 'Enter' || code === 'Space') this.restartGame();
        else if (isMenuKey) this.returnToMenu();
        return;
      }
      if (event.repeat && (isDropKey || isShakeKey || isVacuumKey || isPauseKey || isMuteKey || isRestartKey)) return;
      if (this.paused) {
        if (isPauseKey) this.togglePause();
        else if (isRestartKey) this.restartGame();
        else if (code === 'KeyM') this.returnToMenu();
        return;
      }
      if (isPauseKey) { this.togglePause(); return; }
      if (isMuteKey) { this.toggleSound(); return; }
      if (isShakeKey) { this.useShake(); return; }
      if (isVacuumKey) { this.useVacuum(); return; }
      if (code === 'ArrowLeft' || code === 'KeyA') this.setAimX(this.aimX - 24);
      else if (code === 'ArrowRight' || code === 'KeyD') this.setAimX(this.aimX + 24);
      else if (isDropKey) this.dropPlanet(this.aimX);
    };
    window.addEventListener('keydown', onKeyDown);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('lostpointercapture', onLostCapture);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('keydown', onKeyDown);
    });
  }

  setAimFromPointer(pointer) {
    this.setAimX(pointer.x);
  }

  setAimX(x) {
    this.aimX = Phaser.Math.Clamp(x, BOX.left + 35, BOX.right - 35);
    if (this.preview) this.preview.x = this.aimX;
    this.updateAimGuide();
  }

  updateAimGuide() {
    if (!this.aimGuide) return;
    this.aimGuide.clear();
    this.aimGuide.lineStyle(2, 0xaab3ef, 0.48);
    for (let y = 305; y < 930; y += 12) this.aimGuide.lineBetween(this.aimX, y, this.aimX, y + 6);
  }

  randomNextLevel(excludeLevel = -1) {
    const weights = getSpawnTierWeights(this.score ?? this.scoreSystem?.score ?? 0);
    let candidates = weights
      .map((weight, index) => ({ index, weight }))
      .filter((item) => item.index !== excludeLevel && item.weight > 0);

    // Never allow a fourth consecutive preview of the same tier. The next
    // tier is also kept different from the current one for clear readability.
    if (this.generatedTierStreak >= 3) {
      const withoutRepeatedTier = candidates.filter((item) => item.index !== this.lastGeneratedTier);
      if (withoutRepeatedTier.length > 0) candidates = withoutRepeatedTier;
    }

    const totalWeight = candidates.reduce((sum, item) => sum + item.weight, 0);
    let roll = Phaser.Math.Between(1, totalWeight);
    let selected = candidates[candidates.length - 1].index;
    for (const item of candidates) {
      roll -= item.weight;
      if (roll <= 0) {
        selected = item.index;
        break;
      }
    }

    if (selected === this.lastGeneratedTier) this.generatedTierStreak += 1;
    else {
      this.lastGeneratedTier = selected;
      this.generatedTierStreak = 1;
    }
    return selected;
  }

  dropPlanet(x) {
    if (this.paused || this.gameOver) return false;

    const minX = BOX.left + 35;
    const maxX = BOX.right - 35;
    const safeX = Phaser.Math.Clamp(x, minX, maxX);

    // Fast clicks are buffered instead of being discarded or spawning
    // overlapping planets in the same physics step.
    // The scene update loop owns cooldown timing. Keep this single flag as
    // the source of truth so mouse and keyboard cannot disagree on readiness.
    if (this.dropping) {
      if (this.pendingDrops.length >= MAX_QUEUED_DROPS) return false;
      this.pendingDrops.push(safeX);
      return true;
    }

    if (this.planets.size >= MAX_PLANETS) {
      this.showFloatingText(W / 2, 820, 'CLEAR SOME PLANETS FIRST', '#ffcf70');
      return false;
    }

    const levelToDrop = this.currentLevel;
    this.spawnPlanet(safeX, 330, levelToDrop, false);
    this.audioSystem?.dropWhoosh();

    this.dropping = true;
    this.dropCooldownUntil = this.time.now + DROP_INTERVAL_MS;

    // Advance the queue: today's NEXT becomes the new current dropper.
    this.currentLevel = this.nextLevel;
    this.nextLevel = this.randomNextLevel(this.currentLevel);
    this.preview.setTexture('cosmo-' + this.currentLevel);
    this.nextIcon.setTexture('cosmo-' + this.nextLevel);
    this.preview.setDisplaySize(PLANET_TIERS[this.currentLevel].r * 1.8, PLANET_TIERS[this.currentLevel].r * 1.8);

    return true;
  }

  spawnPlanet(x, y, level, initial = false, velocity = null) {
    const data = PLANET_TIERS[level];
    if (!data) throw new RangeError('Unknown planet tier: ' + level);

    const sprite = this.matter.add.image(x, y, 'cosmo-' + level, undefined, {
      restitution: GAME.physics.restitution,
      friction: GAME.physics.friction,
      frictionAir: GAME.physics.frictionAir,
      density: GAME.physics.densityPerRadius * data.r,
      isStatic: initial,
    });
    sprite.setCircle(data.r);
    sprite.setDepth(5);
    sprite.level = level;
    sprite.merging = false;
    sprite.consumed = false;
    sprite.spawnedAt = this.gameplayClock;
    sprite.dangerSince = null;
    sprite.floorContacted = false;
    if (initial) sprite.setStatic(false);
    if (velocity) sprite.setVelocity(velocity.x, velocity.y);
    this.planets.set(sprite.body.id, sprite);
    this.juice?.attachPlanet(sprite);
    return sprite;
  }

  applyScoreAward(award) {
    this.score = award.score;
    this.best = award.best;
    this.combo = this.scoreSystem.combo;
    this.awardPowerUpRewards(this.score);
    this.animateScoreCountUp();

    if (award.newBest) {
      this.newBestThisRun = true;
      this.bestText.setText(this.best.toLocaleString());
      this.saveData = saveBestScore(this.best);
      this.crazyGamesSDK?.happyTime();
    }

    if (this.combo > 1) {
      this.comboText.setText('COMBO  ×' + this.combo);
      this.comboText.setVisible(true);
    } else if (this.combo === 1) {
      this.comboText.setText('COMBO  ×1');
      this.comboText.setVisible(true);
    } else {
      this.comboText.setVisible(false);
    }
  }

  animateScoreCountUp() {
    this.scoreTween?.stop();
    this.scoreDisplayValue.value = this.displayedScore;
    this.scoreTween = this.tweens.add({
      targets: this.scoreDisplayValue,
      value: this.score,
      duration: GAME.scoring.countUpDurationMs,
      ease: 'Cubic.Out',
      onUpdate: () => {
        this.displayedScore = this.scoreDisplayValue.value;
        this.scoreText.setText(Math.round(this.displayedScore).toLocaleString());
      },
      onComplete: () => {
        this.displayedScore = this.score;
        this.scoreText.setText(this.score.toLocaleString());
        this.scoreTween = null;
      },
    });
  }

  onPlanetMerged(x, y, level, mergedPlanet) {
    this.mergeCount += 1;
    const award = this.scoreSystem.awardMerge(level, this.time.now);
    this.lastMergeAt = this.scoreSystem.lastMergeAt;
    this.applyScoreAward(award);
    this.updateEvolutionProgress(level);

    this.audioSystem?.mergePop(level);
    if (award.multiplier > 1) this.audioSystem?.comboChime(award.multiplier);
    const tier = PLANET_TIERS[level];
    this.juice?.onMerge(mergedPlanet, x, y, level, tier?.accent ?? '#ffffff');

    if (level >= 6) {
      this.triggerStarWarp(x, y, 0.8 + ((level - 6) * 0.12));
      this.cameraPunchTween?.stop();
      const camera = this.cameras.main;
      camera.setZoom(1);
      this.cameraPunchTween = this.tweens.add({
        targets: camera,
        zoom: GAME.juice.cameraPunchZoom,
        duration: GAME.juice.cameraPunchMs / 2,
        yoyo: true,
        hold: 35,
        ease: 'Sine.Out',
        onComplete: () => {
          camera.setZoom(1);
          this.cameraPunchTween = null;
        },
      });
    }
    if (level >= 7) {
      this.cameras.main.shake(170, 0.002 + ((level - 7) * 0.0014));
    }

    this.showFloatingText(
      x,
      y - PLANET_TIERS[level].r,
      '+' + award.points,
      '#ffffff',
    );
    if (award.multiplier > 1) {
      this.showFloatingText(
        x,
        y - PLANET_TIERS[level].r - 34,
        'COMBO ×' + award.multiplier + '!',
        '#ffd34d',
      );
    }
    // Matter-backed sprite scale is kept untouched: chain reactions can consume
    // a newly merged body on the following physics step.
  }

  triggerHitStop() {
    const duration = GAME.juice.supernovaHitStopMs;
    this.hitStopTriggered += 1;
    this.hitStopDurationMs = duration;
    this.hitStopActive = true;
    this.matter.world.pause();
    this.hitStopTimer?.remove(false);
    this.hitStopTimer = this.time.delayedCall(duration, () => {
      this.hitStopActive = false;
      this.hitStopTimer = null;
      if (!this.paused && !this.gameOver) this.matter.world.resume();
    });
  }

  onSupernova(x, y) {
    this.supernovaCount += 1;
    this.triggerHitStop();
    this.juice?.emitBurst(x, y, PLANET_TIERS.at(-1).accent, PLANET_TIERS.length - 1, 2);
    this.juice?.emitRing(x, y, PLANET_TIERS.at(-1).accent);
    this.triggerStarWarp(x, y, 1.65);
    const award = this.scoreSystem.awardSupernova();
    this.applyScoreAward(award);
    this.audioSystem?.supernovaBoom();
    this.crazyGamesSDK?.happyTime();
    this.cameras.main.flash(260, 255, 244, 224);
    this.cameras.main.shake(620, 0.032);

    const rays = this.add.graphics().setDepth(24);
    rays.lineStyle(5, 0xFFA6FF, 0.92);
    for (let index = 0; index < 18; index += 1) {
      const angle = (Math.PI * 2 * index) / 18;
      rays.lineBetween(
        x + Math.cos(angle) * 32,
        y + Math.sin(angle) * 32,
        x + Math.cos(angle) * 150,
        y + Math.sin(angle) * 150,
      );
    }
    const shockwave = this.add.circle(x, y, 26, 0xffffff, 0.08)
      .setStrokeStyle(12, 0xE5A5FF, 0.95)
      .setDepth(25);
    const core = this.add.circle(x, y, 34, 0xFFF3D6, 0.95).setDepth(26);

    this.tweens.add({
      targets: [rays, shockwave, core],
      scale: 4.5,
      alpha: 0,
      duration: 520,
      ease: 'Cubic.Out',
      onComplete: () => {
        rays.destroy();
        shockwave.destroy();
        core.destroy();
      },
    });
    this.showFloatingText(x, y - 150, 'SUPERNOVA +500', '#FFE9A8');
    this.updateEvolutionProgress(PLANET_TIERS.length - 1);
  }

  showFloatingText(x, y, value, color) {
    this.juice?.showFloatingText(x, y, value, color);
  }

  makeRoundButton(x, y, label, size) {
    const circle = this.add.circle(x, y, 26, 0x171d4a, 0.8).setStrokeStyle(2, 0x6578df, 1).setDepth(30);
    const text = this.add.text(x, y, label, { fontSize: size + 'px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5).setDepth(31);
    return text;
  }

  makePill(x, y, label, count) {
    const bg = this.add.rectangle(x, y, 270, 76, 0x4434a0, 1).setStrokeStyle(2, 0x9079ff, 1).setDepth(20);
    bg.setRadius?.(38);
    const labelText = this.add.text(x - 12, y, label, {
      fontSize: '26px', fontStyle: 'bold', color: '#ffffff', letterSpacing: 2,
    }).setOrigin(0.5).setDepth(21);
    const badge = this.add.circle(x + 68, y, 18, 0xffd64e).setDepth(21);
    const number = this.add.text(x + 68, y, String(count), {
      fontSize: '20px', fontStyle: 'bold', color: '#28214c',
    }).setOrigin(0.5).setDepth(22);
    const type = label === 'SHAKE' ? 'shake' : 'vacuum';
    this.powerUpButtons[type] = { background: bg, label: labelText, badge, count: number };
    if (type === 'shake') this.shakeCount = number;
    if (type === 'vacuum') this.vacuumCount = number;
  }

  updatePowerUpButtonStates() {
    const buttons = [
      { type: 'shake', charges: this.shakes },
      { type: 'vacuum', charges: this.vacuums },
    ];
    for (const item of buttons) {
      const button = this.powerUpButtons?.[item.type];
      if (!button) continue;
      const disabled = item.charges <= 0;
      button.count.setText(String(item.charges));
      button.background.setFillStyle(disabled ? 0x303650 : 0x4434a0, 1);
      button.background.setStrokeStyle(2, disabled ? 0x59617a : 0x9079ff, disabled ? 0.7 : 1);
      button.label.setColor(disabled ? '#8790aa' : '#ffffff');
      button.badge.setFillStyle(disabled ? 0x65708b : 0xffd64e, 1);
      button.count.setColor(disabled ? '#e0e3eb' : '#28214c');
      button.background.setAlpha(disabled ? 0.62 : 1);
      button.label.setAlpha(disabled ? 0.68 : 1);
      button.badge.setAlpha(disabled ? 0.62 : 1);
      button.count.setAlpha(disabled ? 0.72 : 1);
      button.disabled = disabled;
    }
  }

  getPowerUpSnapshot() {
    const buttonState = (type, charges) => ({
      disabled: charges <= 0,
      alpha: this.powerUpButtons?.[type]?.background?.alpha ?? null,
      backgroundColor: this.powerUpButtons?.[type]?.background?.fillColor ?? null,
    });
    return {
      shakes: this.shakes,
      vacuums: this.vacuums,
      maxCharges: GAME.powerUps.maxCharges,
      nextRewardAt: this.nextPowerUpRewardAt,
      rewardsEarned: this.powerUpRewardsEarned,
      buttons: {
        shake: buttonState('shake', this.shakes),
        vacuum: buttonState('vacuum', this.vacuums),
      },
    };
  }

  addPowerUpCharge(type) {
    if (type === 'shake') {
      if (this.shakes >= GAME.powerUps.maxCharges) return false;
      this.shakes += 1;
    } else if (type === 'vacuum') {
      if (this.vacuums >= GAME.powerUps.maxCharges) return false;
      this.vacuums += 1;
    } else {
      return false;
    }
    this.updatePowerUpButtonStates();
    return true;
  }

  awardPowerUpRewards(score) {
    const interval = GAME.powerUps.rewardIntervalPoints;
    while (score >= this.nextPowerUpRewardAt) {
      // Advance the threshold even when both power-ups are capped. Capped
      // rewards are discarded rather than banked for a later spend.
      this.nextPowerUpRewardAt += interval;
      const eligible = [];
      if (this.shakes < GAME.powerUps.maxCharges) eligible.push('shake');
      if (this.vacuums < GAME.powerUps.maxCharges) eligible.push('vacuum');
      if (eligible.length === 0) continue;

      const type = eligible[Phaser.Math.Between(0, eligible.length - 1)];
      if (!this.addPowerUpCharge(type)) continue;
      this.powerUpRewardsEarned += 1;
      const label = type === 'shake' ? 'SHAKE' : 'VACUUM';
      const color = type === 'shake' ? '#8feaff' : '#c5a4ff';
      this.showFloatingText(W / 2, 965, `${label} +1 CHARGE`, color);
    }
  }

  useShake() {
    if (this.shakes < 1 || this.paused || this.gameOver) return;
    const active = [...this.planets.values()].filter((planet) => planet?.active && planet.body);
    if (active.length === 0) {
      this.showFloatingText(W / 2, 820, 'DROP PLANETS FIRST', '#8feaff');
      return;
    }

    this.shakes -= 1;
    this.updatePowerUpButtonStates();
    this.lastShakeAt = this.time.now;
    this.cameras.main.shake(420, 0.012);
    this.juice?.emitBurst(W / 2, BOX.bottom - 80, '#8feaff', 3);
    active.forEach((planet) => {
      // setVelocity wakes sleeping Matter bodies and creates a clear burst.
      planet.setVelocity(
        Phaser.Math.Between(-11, 11),
        Phaser.Math.Between(-14, -9),
      );
      planet.setAngularVelocity(Phaser.Math.FloatBetween(-0.16, 0.16));
    });
    this.audioSystem?.powerUp('shake');
  }

  useVacuum() {
    if (this.vacuums < 1 || this.paused || this.gameOver) return;
    const candidates = [...this.planets.values()].filter((planet) =>
      planet?.active && planet.body && (planet.level === 0 || planet.level === 1),
    );
    if (candidates.length === 0) {
      this.showFloatingText(W / 2, 900, 'NO SMALL PLANETS TO VACUUM', '#c5a4ff');
      return;
    }

    this.vacuums -= 1;
    this.updatePowerUpButtonStates();
    this.audioSystem?.powerUp('vacuum');
    candidates.forEach((planet, index) => {
      planet.consumed = true;
      this.planets.delete(planet.body.id);
      planet.juiceTween?.stop();
      planet.juiceTween = null;
      planet.juiceAnimating = false;
      this.juice?.emitBurst(planet.x, planet.y, PLANET_TIERS[planet.level].accent, 4);

      // Remove the Matter body immediately; animate only its visual so it
      // cannot block other planets while being pulled into the Vacuum button.
      this.matter.world.remove(planet.body);
      const visual = planet.juiceVisual?.active ? planet.juiceVisual : planet;
      this.tweens.add({
        targets: visual,
        x: 515,
        y: 1180,
        alpha: 0,
        scale: 0.12,
        duration: GAME.powerUps.vacuumDurationMs,
        delay: index * GAME.powerUps.vacuumStaggerMs,
        ease: 'Cubic.In',
        onComplete: () => planet.destroy(),
      });
    });
  }

  toggleSound() {
    this.audioSystem?.unlock();
    this.muted = !this.muted;
    this.audioSystem?.setMuted(this.muted);
    this.soundButtonText?.setText(this.muted ? '×' : '◖))');
    this.soundButtonText?.setColor(this.muted ? '#ff8b9e' : '#ffffff');
    this.saveData = saveAudioSettings({
      muted: this.muted,
      musicEnabled: this.musicEnabled,
    });
    if (!this.muted) this.audioSystem?.uiClick();
  }

  pauseForEnvironment() {
    if (this.paused || this.gameOver || this.pendingSceneAction) return;
    this.environmentPaused = true;
    this.togglePause({ notifySDK: false, playSound: false });
  }

  togglePause({ notifySDK = true, playSound = true } = {}) {
    if (this.gameOver) return;
    if (playSound) this.audioSystem?.uiClick();

    if (this.paused) {
      this.paused = false;
      this.environmentPaused = false;
      if (!this.hitStopActive) this.matter.world.resume();
      if (notifySDK) this.crazyGamesSDK?.gameplayStart();
      this.pauseButtonText?.setText('Ⅱ');
      this.pauseOverlay?.destroy(true);
      this.pauseOverlay = null;
      return;
    }

    this.paused = true;
    this.matter.world.pause();
    if (notifySDK) this.crazyGamesSDK?.gameplayStop();
    this.pauseButtonText?.setText('▶');

    const group = this.add.container(360, 640).setDepth(120);
    const shade = this.add.rectangle(0, 0, W, H, 0x050719, 0.86)
      .setInteractive();
    shade.on('pointerdown', (_pointer, _localX, _localY, event) => {
      event?.stopPropagation?.();
    });
    const panel = this.add.rectangle(0, 0, 480, 500, 0x25235f, 1)
      .setStrokeStyle(2, 0x8d7cff);
    const title = this.add.text(0, -172, 'PAUSED', {
      fontSize: '46px', fontStyle: 'bold', color: '#ffffff', letterSpacing: 2,
    }).setOrigin(0.5);
    const subtitle = this.add.text(0, -112, 'YOUR ORBIT IS ON HOLD', {
      fontSize: '16px', fontStyle: 'bold', color: '#b7c2e8', letterSpacing: 1.5,
    }).setOrigin(0.5);

    const addPauseButton = (y, label, fill, action) => {
      const button = this.add.rectangle(0, y, 330, 68, fill, 1)
        .setStrokeStyle(2, 0xa9b4ff, 0.95)
        .setInteractive({ useHandCursor: true });
      const text = this.add.text(0, y, label, {
        fontSize: '23px', fontStyle: 'bold', color: '#ffffff', letterSpacing: 1.5,
      }).setOrigin(0.5);
      button.on('pointerdown', action);
      group.add([button, text]);
    };

    addPauseButton(-48, 'RESUME', 0x5543b5, () => this.togglePause());
    addPauseButton(48, 'RESTART', 0x344b8a, () => this.restartGame());
    addPauseButton(144, 'MENU', 0x283866, () => this.returnToMenu());

    const hint = this.add.text(0, 220, 'P  ·  RESUME     R  ·  RESTART     M  ·  MENU', {
      fontSize: '13px', fontStyle: 'bold', color: '#9ca9d6', letterSpacing: 0.7,
    }).setOrigin(0.5);
    group.add([shade, panel, title, subtitle, hint]);
    // Order the full-screen shade, panel, buttons and labels from back to front.
    this.pauseOverlay = group;
    group.sendToBack(panel);
    group.sendToBack(shade);
  }

  createCosmicEventDisplay() {
    // Compact status chip sits beside (not over) the current drop preview.
    this.cosmicEventPanel = this.add.container(210, 278).setDepth(8);
    this.cosmicEventPanelBackground = this.add.rectangle(0, 0, 210, 36, 0x101a39, 0.94)
      .setStrokeStyle(1, 0x7186c4, 0.42);
    this.cosmicEventTitleText = this.add.text(-96, -5, 'COSMIC EVENT', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '10px',
      fontStyle: 'bold',
      color: '#aebde6',
      letterSpacing: 1.3,
    }).setOrigin(0, 0.5);
    this.cosmicEventTimerText = this.add.text(96, -5, 'IN 15s', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#ffffff',
    }).setOrigin(1, 0.5);
    this.cosmicEventTrack = this.add.rectangle(-96, 13, 192, 3, 0x344365, 1)
      .setOrigin(0, 0.5);
    this.cosmicEventProgress = this.add.rectangle(-96, 13, 192, 3, 0x85eaff, 1)
      .setOrigin(0, 0.5);
    this.cosmicEventPanel.add([
      this.cosmicEventPanelBackground,
      this.cosmicEventTitleText,
      this.cosmicEventTimerText,
      this.cosmicEventTrack,
      this.cosmicEventProgress,
    ]);
    this.updateCosmicEventDisplay();
  }

  startCosmicEvent(type) {
    const definition = COSMIC_EVENT_DEFINITIONS[type];
    if (!definition || this.cosmicEvent || this.gameOver) return false;

    const now = this.gameplayClock;
    const durationMs = GAME.cosmicEvents.durationMs;
    const direction = type === 'solarWind' ? this.nextSolarWindDirection : 0;
    this.cosmicEvent = {
      type,
      label: definition.label,
      color: definition.color,
      startedAt: now,
      endsAt: now + durationMs,
      durationMs,
      direction,
    };
    if (type === 'lowGravity') {
      this.matter.world.engine.world.gravity.y = GAME.physics.gravityY * GAME.cosmicEvents.lowGravityMultiplier;
    } else if (type === 'gravitySurge') {
      this.matter.world.engine.world.gravity.y = GAME.physics.gravityY * GAME.cosmicEvents.gravitySurgeMultiplier;
    }
    if (type === 'solarWind') this.nextSolarWindDirection *= -1;

    this.nextCosmicEventAt = this.cosmicEvent.endsAt + GAME.cosmicEvents.cooldownMs;
    this.cosmicEventDisplayCache = '';
    this.updateCosmicEventDisplay();
    return true;
  }

  endCosmicEvent() {
    if (this.matter?.world?.engine?.world?.gravity) {
      this.matter.world.engine.world.gravity.x = 0;
      this.matter.world.engine.world.gravity.y = GAME.physics.gravityY;
    }
    this.cosmicEvent = null;
    this.cosmicEventDisplayCache = '';
    this.updateCosmicEventDisplay();
  }

  updateCosmicEvents() {
    if (this.cosmicEvent && this.gameplayClock >= this.cosmicEvent.endsAt) {
      this.endCosmicEvent();
    }
    if (!this.cosmicEvent && this.gameplayClock >= this.nextCosmicEventAt && !this.gameOver) {
      const type = COSMIC_EVENT_SEQUENCE[
        this.cosmicEventSequenceIndex % COSMIC_EVENT_SEQUENCE.length
      ];
      this.cosmicEventSequenceIndex += 1;
      this.startCosmicEvent(type);
    }
    this.updateCosmicEventDisplay();
  }

  applyCosmicWind() {
    const event = this.cosmicEvent;
    if (event?.type !== 'solarWind' || !event.direction) return;
    for (const planet of this.planets.values()) {
      const body = planet?.body;
      if (!planet?.active || !body || body.isStatic || body.isSleeping) continue;
      const velocity = body.velocity ?? { x: 0, y: 0 };
      const nextX = Phaser.Math.Clamp(
        (velocity.x ?? 0) + (event.direction * GAME.cosmicEvents.solarWindAccelerationPerFrame),
        -GAME.cosmicEvents.solarWindMaxVelocity,
        GAME.cosmicEvents.solarWindMaxVelocity,
      );
      if (Math.abs(nextX - (velocity.x ?? 0)) > 0.0001) {
        planet.setVelocity(nextX, velocity.y ?? 0);
      }
    }
  }

  getCosmicEventSnapshot() {
    const event = this.cosmicEvent;
    return {
      type: event?.type ?? null,
      label: event?.label ?? null,
      direction: event?.direction ?? 0,
      remainingMs: event ? Math.max(0, event.endsAt - this.gameplayClock) : 0,
      nextEventInMs: event ? 0 : Math.max(0, this.nextCosmicEventAt - this.gameplayClock),
      gravityY: this.matter?.world?.engine?.world?.gravity?.y ?? GAME.physics.gravityY,
    };
  }

  updateCosmicEventDisplay() {
    if (!this.cosmicEventPanel || !this.cosmicEventTitleText) return;
    const event = this.cosmicEvent;
    const remainingMs = event
      ? Math.max(0, event.endsAt - this.gameplayClock)
      : Math.max(0, this.nextCosmicEventAt - this.gameplayClock);
    const seconds = Math.ceil(remainingMs / 1000);
    const title = event ? event.label : 'NEXT COSMIC EVENT';
    const timer = event ? seconds + 's' : 'IN ' + seconds + 's';
    const cacheKey = title + '|' + timer;
    if (cacheKey !== this.cosmicEventDisplayCache) {
      this.cosmicEventTitleText.setText(title);
      this.cosmicEventTimerText.setText(timer);
      this.cosmicEventDisplayCache = cacheKey;
    }
    const cycleMs = event
      ? event.durationMs
      : (this.cosmicEventSequenceIndex === 0 ? GAME.cosmicEvents.firstDelayMs : GAME.cosmicEvents.cooldownMs);
    const progress = event
      ? Phaser.Math.Clamp(remainingMs / cycleMs, 0, 1)
      : Phaser.Math.Clamp(1 - (remainingMs / cycleMs), 0, 1);
    this.cosmicEventProgress.setScale(progress, 1);
    const tint = event ? Phaser.Display.Color.HexStringToColor(event.color).color : 0x85eaff;
    this.cosmicEventProgress.setFillStyle(tint, event ? 1 : 0.52);
    this.cosmicEventPanelBackground.setFillStyle(event ? 0x182044 : 0x101a39, event ? 0.98 : 0.94);
    this.cosmicEventPanelBackground.setStrokeStyle(1, tint, event ? 0.72 : 0.42);
    this.cosmicEventTitleText.setColor(event ? event.color : '#aebde6');
  }

  updatePhysicsSolverQuality() {
    const engine = this.matter?.world?.engine;
    if (!engine) return;

    const highLoad = this.planets.size >= GAME.physics.highLoadPlanetThreshold;
    const positionIterations = highLoad
      ? GAME.physics.highLoadPositionIterations
      : GAME.physics.positionIterations;
    const velocityIterations = highLoad
      ? GAME.physics.highLoadVelocityIterations
      : GAME.physics.velocityIterations;

    if (engine.positionIterations !== positionIterations) {
      engine.positionIterations = positionIterations;
    }
    if (engine.velocityIterations !== velocityIterations) {
      engine.velocityIterations = velocityIterations;
    }
  }

  update(time, delta) {
    this.updateTicks += 1;

    // Scene transitions are executed from the regular Scene update loop,
    // not from native browser pointer callbacks. This lets Phaser's Scene
    // Manager process restart/start requests in its normal frame lifecycle.
    if (this.pendingSceneAction) {
      const action = this.pendingSceneAction;
      this.pendingSceneAction = null;
      if (action === 'restart') {
        this.scene.restart();
        return;
      }
      if (action === 'menu') {
        this.scene.start('MenuScene');
        return;
      }
    }

    if (this.gameOver || this.paused || this.hitStopActive) return;

    this.updatePhysicsSolverQuality();

    const frameDelta = Math.max(0, Math.min(50, Number(delta) || this.game.loop.delta || 16));
    if (!this.testDangerClockOverride) {
      this.gameplayClock += Math.max(0, Math.min(100, frameDelta));
    }
    this.updateCosmicEvents();
    if (this.cosmicEvent?.type === 'solarWind') this.applyCosmicWind();
    this.updateStarField(frameDelta);
    this.juice?.update(frameDelta);
    this.updateFloorContacts();
    this.updateDangerState();

    if (this.gameOver) return;

    if (this.scoreSystem.update(this.time.now)) {
      this.combo = 0;
      this.lastMergeAt = null;
      this.comboText?.setVisible(false);
    }

    // Clamp the fastest bodies to protect collision stability at high energy.
    for (const planet of this.planets.values()) {
      if (!planet.active || !planet.body) continue;
      const { x, y } = planet.body.velocity;
      const speed = Math.hypot(x, y);
      if (speed > GAME.physics.maxVelocity) {
        const factor = GAME.physics.maxVelocity / speed;
        planet.setVelocity(x * factor, y * factor);
      }
    }

    // Recover the drop lock from the scene clock and drain one buffered click
    // at a time. This keeps rapid taps responsive without flooding Matter.
    if (this.dropping && this.time.now >= this.dropCooldownUntil) {
      this.dropping = false;
    }

    if (!this.paused && !this.gameOver && !this.dropping && this.pendingDrops.length > 0) {
      const nextX = this.pendingDrops.shift();
      this.dropPlanet(nextX);
    }
  }

  updateFloorContacts() {
    const floorTop = this.floorBody?.bounds?.min?.y;
    if (!Number.isFinite(floorTop)) return;

    for (const planet of this.planets.values()) {
      if (!planet?.active || !planet.body || planet.floorContacted) continue;

      const bounds = planet.body.bounds;
      const overlapsFloorX = bounds.max.x > this.floorBody.bounds.min.x
        && bounds.min.x < this.floorBody.bounds.max.x;
      // Use Matter's actual collision AABB. The solver can leave a small
      // resting gap above the floor, especially for the larger circular tiers.
      const bottomGap = floorTop - bounds.max.y;
      // Matter resolves the collision before this scene update. Detect against
      // its final AABB rather than a velocity threshold: a resting body can
      // jitter slightly while the solver settles, making a strict speed gate
      // miss the first-contact event entirely.
      if (
        !overlapsFloorX
        || bottomGap > GAME.juice.floorContactGapPx
        || bottomGap < -12
      ) continue;

      planet.floorContacted = true;
      this.floorContactCount += 1;
      this.juice?.onFloorContact(planet);

      const tierIndex = Math.max(0, planet.level);
      this.audioSystem?.floorThud(tierIndex);
    }
  }

  updateDangerState() {
    if (this.gameOver || this.paused) return;

    let activeOverflowCount = 0;
    let warningPlanetCount = 0;
    let longestOverflow = 0;
    let planetToEndRun = null;

    for (const planet of this.planets.values()) {
      if (!planet?.active || !planet.body || planet.consumed) continue;

      const radius = PLANET_TIERS[planet.level]?.r ?? 0;
      const planetTop = planet.y - radius;
      const isAboveDangerLine = planetTop < DANGER_Y;
      const age = this.gameplayClock - (planet.spawnedAt ?? this.gameplayClock);
      // Matter can leave non-zero velocity values on sleeping bodies.
      // A sleeping body is settled, so it must continue its overflow timer.
      const speed = this.testDangerClockOverride
        && Number.isFinite(this.testDangerSpeedOverride)
        ? Math.abs(this.testDangerSpeedOverride)
        : (planet.body.isSleeping
          ? 0
          : Math.hypot(
            planet.body.velocity?.x ?? 0,
            planet.body.velocity?.y ?? 0,
          ));

      // Overflow must remain continuously true: leaving the line, still being
      // in the grace period, or moving faster than the settling threshold
      // resets this planet's timer and warning animation.
      if (
        !isAboveDangerLine
        || age < GAME.danger.freshDropGraceMs
        || speed >= GAME.danger.slowSpeedThreshold
      ) {
        planet.dangerSince = null;
        if (planet.alpha !== 1) planet.setAlpha(1);
        continue;
      }

      if (planet.dangerSince === null || planet.dangerSince === undefined) {
        planet.dangerSince = this.gameplayClock;
      }

      const overflowMs = this.gameplayClock - planet.dangerSince;
      activeOverflowCount += 1;
      longestOverflow = Math.max(longestOverflow, overflowMs);

      if (overflowMs >= GAME.danger.warningDelayMs) {
        warningPlanetCount += 1;
        const blinkOn = Math.floor(
          this.gameplayClock / GAME.danger.warningBlinkIntervalMs,
        ) % 2 === 0;
        const warningAlpha = blinkOn ? 0.28 : 1;
        if (planet.alpha !== warningAlpha) planet.setAlpha(warningAlpha);
      } else if (planet.alpha !== 1) {
        planet.setAlpha(1);
      }

      if (overflowMs >= GAME.danger.overflowDurationMs) {
        planetToEndRun = planet;
        break;
      }
    }

    this.overflowingPlanetCount = activeOverflowCount;
    this.longestOverflowMs = longestOverflow;
    this.dangerWarningActive = warningPlanetCount > 0;

    if (this.dangerWarningActive) {
      const phase = (this.gameplayClock / GAME.danger.warningPulsePeriodMs) * Math.PI * 2;
      const pulse = 0.38 + (0.62 * (0.5 + 0.5 * Math.sin(phase)));
      this.dangerGraphics?.setAlpha(pulse);
      this.dangerLabel?.setAlpha(pulse);
      this.dangerWarningText?.setVisible(true).setAlpha(pulse);
    } else {
      this.dangerGraphics?.setAlpha(1);
      this.dangerLabel?.setAlpha(1);
      this.dangerWarningText?.setVisible(false).setAlpha(1);
    }

    if (planetToEndRun) this.triggerGameOver(planetToEndRun);
  }

  triggerGameOver(planet) {
    if (this.gameOver) return;

    this.gameOver = true;
    this.endCosmicEvent();
    this.crazyGamesSDK?.gameplayStop();
    this.dropping = false;
    this.pendingDrops.length = 0;
    this.isAiming = false;
    this.activePointerId = null;
    this.preview?.setVisible(false);
    this.aimGuide?.clear();
    this.matter.world.pause();

    this.scoreTween?.stop();
    this.scoreTween = null;
    this.displayedScore = this.score;
    this.scoreText?.setText(this.score.toLocaleString());
    this.comboText?.setVisible(false);

    this.audioSystem?.gameOver();
    this.cameras.main.shake(420, 0.018);

    const overlay = this.add.container(360, 640).setDepth(140);
    const shade = this.add.rectangle(0, 0, W, H, 0x030716, 0.88);
    const panel = this.add.rectangle(0, 0, 560, 600, 0x171d49, 1)
      .setStrokeStyle(3, 0x8d7cff, 0.95);
    const topGlow = this.add.rectangle(0, -286, 480, 3, 0xff708d, 0.9);
    const title = this.add.text(0, -176, 'GAME OVER', {
      fontSize: '52px', fontStyle: 'bold', color: '#ffffff',
      letterSpacing: 3, shadow: { color: '#ff5477', blur: 18, fill: true },
    }).setOrigin(0.5);
    const peakName = PLANET_TIERS[this.highestTierReached]?.name ?? PLANET_TIERS[0].name;
    const subtitle = this.add.text(0, -112, 'ORBIT OVERFLOWED  ·  PEAK: ' + peakName.toUpperCase(), {
      fontSize: '16px', fontStyle: 'bold', color: '#ff9aaa', letterSpacing: 1,
    }).setOrigin(0.5);
    const scoreLabel = this.add.text(0, -40, 'FINAL SCORE', {
      fontSize: '17px', fontStyle: 'bold', color: '#9eaddd', letterSpacing: 3,
    }).setOrigin(0.5);
    const scoreValue = this.add.text(0, 8, this.score.toLocaleString(), {
      fontSize: '58px', fontStyle: 'bold', color: '#ffffff',
    }).setOrigin(0.5);
    const bestValue = this.add.text(0, 42, 'BEST  ' + this.best.toLocaleString(), {
      fontSize: '23px', fontStyle: 'bold', color: '#ffd978', letterSpacing: 1.5,
    }).setOrigin(0.5);
    const newBestBadge = this.newBestThisRun
      ? this.add.rectangle(0, 82, 154, 32, 0x8a5c20, 1).setStrokeStyle(1, 0xffdf83, 1)
      : null;
    const newBestText = this.newBestThisRun
      ? this.add.text(0, 82, 'NEW BEST!', {
        fontSize: '17px', fontStyle: 'bold', color: '#fff1b8', letterSpacing: 1.5,
      }).setOrigin(0.5)
      : null;
    this.newBestBadge = newBestText;
    this.reviveAdButton = null;
    this.reviveAdLabel = null;
    this.reviveStatusText = null;
    if (this.crazyGamesSDK?.isAdsAvailable && !this.reviveAttemptedThisRun) {
      this.reviveAdButton = this.add.rectangle(0, 145, 470, 52, 0x176a78, 1)
        .setStrokeStyle(2, 0x8feaff, 1)
        .setInteractive({ useHandCursor: true });
      this.reviveAdButton.on('pointerdown', () => this.watchAdToRevive());
      this.reviveAdLabel = this.add.text(0, 145, 'WATCH AD TO REVIVE', {
        fontSize: '20px', fontStyle: 'bold', color: '#ffffff', letterSpacing: 1,
      }).setOrigin(0.5).setDepth(1);
      this.reviveStatusText = this.add.text(0, 182, 'CLEAR THE TOP TWO LAYERS', {
        fontSize: '13px', fontStyle: 'bold', color: '#8feaff', letterSpacing: 1.2,
      }).setOrigin(0.5);
    }

    const restartButton = this.add.rectangle(-130, 218, 230, 76, 0x5543b5, 1)
      .setStrokeStyle(2, 0xa897ff, 1)
      .setInteractive({ useHandCursor: true });
    restartButton.on('pointerdown', () => this.restartGame());
    restartButton.on('pointerover', () => restartButton.setFillStyle(0x6651cc, 1));
    restartButton.on('pointerout', () => restartButton.setFillStyle(0x5543b5, 1));
    const restartText = this.add.text(-130, 218, 'PLAY AGAIN', {
      fontSize: '22px', fontStyle: 'bold', color: '#ffffff', letterSpacing: 1,
    }).setOrigin(0.5).setDepth(1);
    const menuButton = this.add.rectangle(130, 218, 230, 76, 0x283866, 1)
      .setStrokeStyle(2, 0x7185c8, 1)
      .setInteractive({ useHandCursor: true });
    menuButton.on('pointerdown', () => this.returnToMenu());
    menuButton.on('pointerover', () => menuButton.setFillStyle(0x344b8a, 1));
    menuButton.on('pointerout', () => menuButton.setFillStyle(0x283866, 1));
    const menuText = this.add.text(130, 218, 'MAIN MENU', {
      fontSize: '22px', fontStyle: 'bold', color: '#ffffff', letterSpacing: 1,
    }).setOrigin(0.5).setDepth(1);
    const hint = this.add.text(0, 282, 'ENTER / SPACE / R  ·  PLAY AGAIN     ESC / M  ·  MENU', {
      fontSize: '14px', fontStyle: 'bold', color: '#9ca9d6', letterSpacing: 1,
    }).setOrigin(0.5);

    overlay.add([shade, panel, topGlow, title, subtitle, scoreLabel, scoreValue, bestValue,
      ...(newBestBadge ? [newBestBadge, newBestText] : []),
      ...(this.reviveAdButton ? [this.reviveAdButton, this.reviveAdLabel, this.reviveStatusText] : []),
      restartButton, restartText, menuButton, menuText, hint]);
    // Keep hit testing on the two actual buttons. A full-screen interactive
    // parent can steal pointer events from nested Phaser button objects.
    this.gameOverOverlay = overlay;
    this.gameOverPlanetId = planet?.body?.id ?? null;
  }

  watchAdToRevive() {
    if (!this.gameOver || this.reviveAttemptedThisRun || this.reviveAdPending
      || !this.crazyGamesSDK?.isAdsAvailable) return;
    this.reviveAttemptedThisRun = true;
    this.reviveAdPending = true;
    this.reviveAdButton?.disableInteractive().setFillStyle(0x303650, 1);
    this.reviveAdLabel?.setText('LOADING AD...');
    this.reviveStatusText?.setText('WAITING FOR REWARDED VIDEO');

    this.crazyGamesSDK.requestAd('rewarded', {
      onStarted: () => this.audioSystem?.setAdPlaying(true),
      onFinishedOrError: () => this.audioSystem?.setAdPlaying(false),
    }).then((result) => {
      this.reviveAdPending = false;
      if (result.status === 'finished') {
        this.reviveFromReward();
        return;
      }
      this.reviveStatusText?.setText('AD UNAVAILABLE — NO REVIVE GRANTED');
      this.reviveAdButton?.setVisible(false);
      this.reviveAdLabel?.setVisible(false);
    }).catch(() => {
      this.reviveAdPending = false;
      this.audioSystem?.setAdPlaying(false);
      this.reviveStatusText?.setText('AD UNAVAILABLE — NO REVIVE GRANTED');
      this.reviveAdButton?.setVisible(false);
      this.reviveAdLabel?.setVisible(false);
    });
  }

  getTopReviveLayers() {
    const candidates = [...this.planets.values()]
      .filter((planet) => {
        const radius = PLANET_TIERS[planet?.level]?.r ?? 0;
        return planet?.active && planet.body && !planet.consumed
          && planet.y - radius < DANGER_Y;
      })
      .sort((a, b) => a.y - b.y);

    const rows = [];
    for (const planet of candidates) {
      const radius = PLANET_TIERS[planet.level]?.r ?? 0;
      let row = rows.find((candidate) => {
        const tolerance = Math.min(
          GAME.powerUps.reviveRowMaxGapPx,
          Math.max(24, (candidate.radius + radius) * GAME.powerUps.reviveRowRadiusFactor * 2.5),
        );
        return Math.abs(candidate.y - planet.y) <= tolerance;
      });
      if (!row) {
        row = { y: planet.y, radius, planets: [] };
        rows.push(row);
      }
      row.planets.push(planet);
      row.y = row.planets.reduce((sum, item) => sum + item.y, 0) / row.planets.length;
      row.radius = Math.max(row.radius, radius);
    }
    return rows.slice(0, GAME.powerUps.reviveRows).flatMap((row) => row.planets);
  }

  reviveFromReward() {
    if (!this.gameOver || !this.reviveAttemptedThisRun || this.reviveUsedThisRun) return;
    this.reviveUsedThisRun = true;
    this.reviveAdPending = false;

    const targets = this.getTopReviveLayers();
    targets.forEach((planet, index) => {
      planet.consumed = true;
      this.planets.delete(planet.body.id);
      planet.juiceTween?.stop();
      planet.juiceTween = null;
      planet.juiceAnimating = false;
      this.matter.world.remove(planet.body);
      const visual = planet.juiceVisual?.active ? planet.juiceVisual : planet;
      this.tweens.add({
        targets: visual,
        x: W / 2,
        y: DANGER_Y - 28,
        alpha: 0,
        scale: 0.08,
        delay: index * 18,
        duration: GAME.powerUps.reviveAnimationMs,
        ease: 'Cubic.In',
        onComplete: () => planet.destroy(),
      });
    });

    this.gameOver = false;
    this.paused = false;
    this.pendingSceneAction = null;
    this.restartRequested = false;
    this.matter.world.resume();
    this.gameOverOverlay?.destroy(true);
    this.gameOverOverlay = null;
    this.reviveAdButton = null;
    this.reviveAdLabel = null;
    this.reviveStatusText = null;
    this.gameOverPlanetId = null;
    for (const planet of this.planets.values()) {
      planet.dangerSince = null;
      planet.setAlpha(1);
    }
    this.dangerWarningActive = false;
    this.overflowingPlanetCount = 0;
    this.longestOverflowMs = 0;
    this.dangerGraphics?.setAlpha(1);
    this.dangerLabel?.setAlpha(1);
    this.dangerWarningText?.setVisible(false).setAlpha(1);
    this.preview?.setVisible(true);
    this.updateAimGuide();
    this.audioSystem?.uiClick();
    this.showFloatingText(W / 2, 340, 'REVIVED!', '#8feaff');
    this.crazyGamesSDK?.gameplayStart();
  }

  restartGame() {
    if ((!this.gameOver && !this.paused) || this.restartRequested
      || this.pendingSceneAction || this.midgameAdPending || this.reviveAdPending) return;
    this.audioSystem?.uiClick();
    this.restartRequested = true;

    if (this.gameOver && this.crazyGamesSDK?.isAdsAvailable) {
      this.midgameAdPending = true;
      this.crazyGamesSDK.requestAd('midgame', {
        onStarted: () => this.audioSystem?.setAdPlaying(true),
        onFinishedOrError: () => this.audioSystem?.setAdPlaying(false),
      }).then(() => {
        this.midgameAdPending = false;
        if (this.gameOver && !this.pendingSceneAction) {
          this.pendingSceneAction = 'restart';
        }
      }).catch(() => {
        this.midgameAdPending = false;
        this.audioSystem?.setAdPlaying(false);
        if (this.gameOver && !this.pendingSceneAction) {
          this.pendingSceneAction = 'restart';
        }
      });
      return;
    }

    this.pendingSceneAction = 'restart';
  }

  returnToMenu() {
    if ((!this.gameOver && !this.paused) || this.menuRequested || this.pendingSceneAction
      || this.reviveAdPending) return;
    this.crazyGamesSDK?.gameplayStop();
    this.audioSystem?.uiClick();
    this.menuRequested = true;
    this.pendingSceneAction = 'menu';
  }
}
