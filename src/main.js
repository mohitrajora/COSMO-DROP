import Phaser from 'phaser';
import { GAME, PLANET_TIERS } from './config.js';
import { loadSave, saveData, saveAudioSettings, setStorageAdapter } from './systems/Storage.js';
import ScoreSystem from './systems/ScoreSystem.js';
import AudioSystem from './systems/AudioSystem.js';
import CrazyGamesSDK from './systems/CrazyGamesSDK.js';
import { getSpawnTierWeights } from './systems/ProgressionSystem.js';
import BootScene from './scenes/BootScene.js';
import MenuScene from './scenes/MenuScene.js';
import GameScene from './scenes/GameScene.js';

const gameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME.width,
  height: GAME.height,
  backgroundColor: GAME.background,
  scale: {
    mode: Phaser.Scale.FIT,
    // CSS owns centering to avoid Phaser's margin-based centering offset.
    autoCenter: Phaser.Scale.NO_CENTER,
    width: GAME.width,
    height: GAME.height,
    expandParent: false,
  },
  render: {
    antialias: true,
    pixelArt: false,
    roundPixels: false,
    powerPreference: 'high-performance',
  },
  physics: {
    default: 'matter',
    matter: {
      gravity: { x: 0, y: GAME.physics.gravityY },
      positionIterations: GAME.physics.positionIterations,
      velocityIterations: GAME.physics.velocityIterations,
      enableSleeping: true,
      debug: false,
    },
  },
  scene: [BootScene, MenuScene, GameScene],
};

// Start the game immediately. SDK loading and initialization must never block
// Phaser's boot or the first playable menu.
const crazyGamesSDK = new CrazyGamesSDK();
const audioSystem = new AudioSystem(loadSave());
crazyGamesSDK.bindAudioSystem(audioSystem);
crazyGamesSDK.loadingStart();
const sdkInitialization = crazyGamesSDK.init();

const game = new Phaser.Game(gameConfig);
game.registry.set('audioSystem', audioSystem);
game.registry.set('crazyGamesSDK', crazyGamesSDK);

function applyPlatformSave(saved) {
  audioSystem.setMuted(saved.muted);
  audioSystem.setMusicEnabled(saved.musicEnabled);

  const activeScenes = game.scene.getScenes(true);
  const menuScene = activeScenes.find((scene) => scene.scene.key === 'MenuScene');
  menuScene?.applySyncedSave?.(saved);

  const activeGameScene = activeScenes.find((scene) => scene.scene.key === 'GameScene');
  if (activeGameScene?.isReady) {
    activeGameScene.saveData = saved;
    activeGameScene.best = Math.max(activeGameScene.best, saved.bestScore);
    activeGameScene.scoreSystem.best = activeGameScene.best;
    activeGameScene.bestText?.setText(activeGameScene.best.toLocaleString());
    activeGameScene.muted = saved.muted;
    activeGameScene.musicEnabled = saved.musicEnabled;
    activeGameScene.soundButtonText?.setText(saved.muted ? '×' : '◖))');
  }
}

// Connect cloud saves only after the menu/game already exists. Local progress
// remains available if the SDK or the Data Module is slow, disabled or absent.
sdkInitialization.then((sdkReady) => {
  if (!sdkReady) return;

  const dataAdapter = crazyGamesSDK.getDataAdapter();
  if (!dataAdapter) return;

  try {
    const localSave = loadSave();
    const remoteSaveRaw = dataAdapter.getItem('cosmo-save-v1');
    const remoteBest = Math.max(0, Math.floor(Number(dataAdapter.getItem('cosmo-best')) || 0));
    const remoteSave = remoteSaveRaw ? JSON.parse(remoteSaveRaw) : null;
    const remoteBestTier = Math.max(0, Math.min(PLANET_TIERS.length - 1, Math.floor(Number(remoteSave?.bestTier) || 0)));
    const saved = remoteSave
      ? {
        ...localSave,
        ...remoteSave,
        bestScore: Math.max(localSave.bestScore, remoteBest, Math.max(0, Math.floor(Number(remoteSave.bestScore) || 0))),
        bestTier: Math.max(localSave.bestTier, remoteBestTier),
      }
      : {
        ...localSave,
        bestScore: Math.max(localSave.bestScore, remoteBest),
        bestTier: Math.max(localSave.bestTier, remoteBestTier),
      };

    setStorageAdapter(dataAdapter);
    saveData(saved);
    applyPlatformSave(saved);
  } catch {
    // The portal may have Progress Save disabled. Keep local storage active.
    setStorageAdapter(null);
  }
}).catch(() => {
  // SDK initialization is optional; the game has already started locally.
});

// Lightweight profiling is enabled only by the E2E query flag. It measures
// Matter's own engine step separately from the scene's per-frame work.
function ensurePerformanceProbe(scene) {
  if (!scene) return null;
  if (scene.__cosmoPerformanceProbe) return scene.__cosmoPerformanceProbe;

  const metricNames = ['sceneUpdate', 'starField', 'juiceUpdate', 'floorContacts', 'dangerState', 'matterUpdate'];
  const metrics = Object.fromEntries(metricNames.map((name) => [name, { samples: 0, totalMs: 0, maxMs: 0 }]));
  let matterStartedAt = null;
  let matterEventsSupported = false;
  const record = (name, startedAt) => {
    const elapsed = Math.max(0, performance.now() - startedAt);
    const metric = metrics[name];
    metric.samples += 1;
    metric.totalMs += elapsed;
    metric.maxMs = Math.max(metric.maxMs, elapsed);
  };
  const wrap = (target, method, metricName) => {
    const original = target?.[method];
    if (typeof original !== 'function') return;
    target[method] = function (...args) {
      const startedAt = performance.now();
      try {
        return original.apply(this, args);
      } finally {
        record(metricName, startedAt);
      }
    };
  };

  wrap(scene, 'update', 'sceneUpdate');
  wrap(scene, 'updateStarField', 'starField');
  wrap(scene, 'updateFloorContacts', 'floorContacts');
  wrap(scene, 'updateDangerState', 'dangerState');
  if (scene.juice) wrap(scene.juice, 'update', 'juiceUpdate');

  const engine = scene.matter?.world?.engine;
  const matterEvents = Phaser.Physics.Matter?.Matter?.Events;
  if (engine && typeof matterEvents?.on === 'function') {
    matterEvents.on(engine, 'beforeUpdate', () => {
      matterStartedAt = performance.now();
    });
    matterEvents.on(engine, 'afterUpdate', () => {
      if (matterStartedAt !== null) record('matterUpdate', matterStartedAt);
      matterStartedAt = null;
    });
    matterEventsSupported = true;
  }

  const probe = {
    metrics,
    matterEventsSupported,
    rafFrames: 0,
    rafGaps: [],
    rafLastAt: null,
    rafActive: false,
    rafHandle: null,
    startRafMonitor() {
      this.rafFrames = 0;
      this.rafGaps = [];
      this.rafLastAt = null;
      this.rafActive = true;
      const sampleFrame = (timestamp) => {
        if (!this.rafActive) return;
        if (this.rafLastAt !== null) {
          this.rafGaps.push(timestamp - this.rafLastAt);
          if (this.rafGaps.length > 60) this.rafGaps.shift();
        }
        this.rafLastAt = timestamp;
        this.rafFrames += 1;
        this.rafHandle = window.requestAnimationFrame(sampleFrame);
      };
      this.rafHandle = window.requestAnimationFrame(sampleFrame);
    },
    reset() {
      for (const metric of Object.values(metrics)) {
        metric.samples = 0;
        metric.totalMs = 0;
        metric.maxMs = 0;
      }
      this.startRafMonitor();
    },
    snapshot() {
      const engineNow = scene.matter?.world?.engine;
      const measured = Object.fromEntries(Object.entries(metrics).map(([name, metric]) => [name, {
        samples: metric.samples,
        totalMs: Number(metric.totalMs.toFixed(2)),
        averageMs: metric.samples ? Number((metric.totalMs / metric.samples).toFixed(3)) : 0,
        maxMs: Number(metric.maxMs.toFixed(3)),
      }]));
      const bodies = engineNow?.world?.bodies ?? [];
      const loop = game.loop;
      const renderer = game.renderer;
      const rafGaps = probe.rafGaps;
      const rafSummary = {
        frames: probe.rafFrames,
        samples: rafGaps.length,
        averageGapMs: rafGaps.length ? Number((rafGaps.reduce((sum, value) => sum + value, 0) / rafGaps.length).toFixed(2)) : null,
        maxGapMs: rafGaps.length ? Number(Math.max(...rafGaps).toFixed(2)) : null,
      };
      probe.rafActive = false;
      if (probe.rafHandle !== null) window.cancelAnimationFrame(probe.rafHandle);
      return {
        elapsedMs: Number((performance.now() - probe.startedAt).toFixed(1)),
        raf: rafSummary,
        pageVisibility: document.visibilityState,
        devicePixelRatio: window.devicePixelRatio,
        canvasSize: { width: game.canvas?.width ?? null, height: game.canvas?.height ?? null },
        rendererType: renderer?.type ?? null,
        gameLoop: {
          actualFps: Number((loop?.actualFps ?? 0).toFixed(2)),
          delta: Number((loop?.delta ?? 0).toFixed(2)),
          rawDelta: Number((loop?.rawDelta ?? 0).toFixed(2)),
          targetFps: loop?.targetFps ?? null,
          frame: loop?.frame ?? null,
        },
        matterEventsSupported,
        bodyCount: bodies.length,
        activeBodyCount: bodies.filter((body) => !body.isStatic && !body.isSleeping).length,
        sleepingBodyCount: bodies.filter((body) => body.isSleeping).length,
        collisionPairCount: engineNow?.pairs?.list?.length ?? null,
        metrics: measured,
      };
    },
    startedAt: performance.now(),
  };
  scene.__cosmoPerformanceProbe = probe;
  return probe;
}

// Test-only state hook used by the CI browser smoke tests.
if (new URLSearchParams(window.location.search).get('e2e') === '1') {
  window.__COSMO_TEST__ = {
    // Side-effect-free tick accessor for polling performance smoke tests.
    // snapshot() finalizes the RAF profiler, so polling must not call it.
    getUpdateTicks() {
      const scene = game.scene.getScene('GameScene');
      return scene?.updateTicks ?? 0;
    },
    triggerCosmicEvent(type) {
      const scene = game.scene.getScene('GameScene');
      return scene?.startCosmicEvent(type) ?? false;
    },
    advanceCosmicEventClock(milliseconds) {
      const scene = game.scene.getScene('GameScene');
      if (!scene) return null;
      scene.gameplayClock += Math.max(0, Number(milliseconds) || 0);
      scene.updateCosmicEvents();
      return scene.getCosmicEventSnapshot();
    },
    applyCosmicWind() {
      const scene = game.scene.getScene('GameScene');
      scene?.applyCosmicWind();
      return scene?.getCosmicEventSnapshot?.() ?? null;
    },
    applyCosmicWindToTestPlanet() {
      const scene = game.scene.getScene('GameScene');
      if (!scene?.isReady || scene.cosmicEvent?.type !== 'solarWind') return null;
      const planet = scene.spawnPlanet(360, 650, 0, false);
      planet.setVelocity(0, 1);
      scene.applyCosmicWind();
      return {
        velocityX: planet.body?.velocity?.x ?? 0,
        event: scene.getCosmicEventSnapshot(),
      };
    },
    snapshot() {
      const scene = game.scene.getScene('GameScene');
      const performanceProbe = ensurePerformanceProbe(scene);
      const menuScene = game.scene.getScene('MenuScene');
      const planets = scene?.planets
        ? [...scene.planets.values()].filter((planet) => planet?.active && planet?.body?.position)
        : [];
      return {
        ready: scene?.isReady === true,
        bestTier: scene?.saveData?.bestTier ?? loadSave().bestTier,
        bestTierName: PLANET_TIERS[scene?.saveData?.bestTier ?? loadSave().bestTier]?.name ?? PLANET_TIERS[0].name,
        runPeakTier: scene?.highestTierReached ?? 0,
        runPeakTierName: PLANET_TIERS[scene?.highestTierReached ?? 0]?.name ?? PLANET_TIERS[0].name,
        firstRunHintVisible: Boolean(scene?.firstRunHint?.active),
        spawnTierWeights: getSpawnTierWeights(scene?.score ?? 0),
        menuBestPlanetText: menuScene?.bestPlanetText?.text ?? '',
        menuNextGoalText: menuScene?.nextGoalText?.text ?? '',
        planetCount: planets.length,
        planetXs: planets.map((planet) => planet.x),
        planetLevels: planets.map((planet) => planet.level),
        planetBodyBottoms: planets.map((planet) => planet.body.bounds.max.y),
        planetVisualCount: planets.filter((planet) => planet.juiceVisual?.active).length,
        planetVisualScales: planets.map((planet) => ({
          x: planet.juiceVisual?.scaleX ?? null,
          y: planet.juiceVisual?.scaleY ?? null,
          bodyScaleX: planet.scaleX,
          bodyScaleY: planet.scaleY,
          bodyVisible: planet.visible,
          radius: planet.body?.circleRadius ?? null,
        })),
        juice: scene?.juice?.getSnapshot?.() ?? null,
        starCount: scene?.starField?.length ?? 0,
        starWarpActive: (scene?.starWarpTimer ?? 0) > 0,
        starWarpTimer: scene?.starWarpTimer ?? 0,
        floorContactCount: scene?.floorContactCount ?? 0,
        hitStopTriggered: scene?.hitStopTriggered ?? 0,
        hitStopDurationMs: scene?.hitStopDurationMs ?? 0,
        hitStopActive: scene?.hitStopActive ?? false,
        tierCount: PLANET_TIERS.length,
        textureCount: PLANET_TIERS.filter((tier, index) => game.textures.exists('cosmo-' + index)).length,
        tiers: PLANET_TIERS.map(({ name, r, points }) => ({ name, radius: r, points })),
        pendingMerges: scene?.mergeSystem?.pendingCount ?? 0,
        mergeCount: scene?.mergeCount ?? 0,
        supernovaCount: scene?.supernovaCount ?? 0,
        combo: scene?.scoreSystem?.combo ?? 0,
        comboDisplay: scene?.comboText?.text ?? '',
        displayedScore: scene?.displayedScore ?? null,
        scoreDisplayText: scene?.scoreText?.text ?? null,
        highestTierReached: scene?.highestTierReached ?? 0,
        evolutionName: scene?.evolutionName?.text ?? '',
        planetDepths: planets.map((planet) => planet.depth),
        hudShelfDepth: scene?.hudShelf?.depth ?? null,
        hudShelfTop: scene?.hudShelf ? scene.hudShelf.y - scene.hudShelf.height / 2 : null,
        evolutionIconSizes: scene?.evolutionIcons?.map((icon) => ({ width: icon.displayWidth, height: icon.displayHeight })) ?? [],
        floorBodyStatic: scene?.floorBody?.isStatic ?? false,
        floorBodyTop: scene?.floorBody ? scene.floorBody.bounds.min.y : null,
        dangerSpeedThreshold: GAME.danger.slowSpeedThreshold,
        evolutionTitleDepth: scene?.evolutionTitle?.depth ?? null,
        evolutionIconDepth: scene?.evolutionIcons?.[0]?.depth ?? null,
        evolutionNameDepth: scene?.evolutionName?.depth ?? null,
        instructionDepth: scene?.instructionText?.depth ?? null,
        gameplayClock: scene?.gameplayClock ?? 0,
        cosmicEvent: scene?.getCosmicEventSnapshot?.() ?? null,
        gameOver: scene?.gameOver ?? false,
        gameOverOverlayVisible: Boolean(scene?.gameOverOverlay?.active),
        newBestThisRun: scene?.newBestThisRun ?? false,
        newBestBadgeVisible: Boolean(scene?.newBestBadge?.active),
        pauseOverlayVisible: Boolean(scene?.pauseOverlay?.active),
        planetAlphas: planets.map((planet) => planet.alpha),
        lastGameOverTap: scene?.lastGameOverTap ?? null,
        restartRequested: scene?.restartRequested ?? false,
        menuRequested: scene?.menuRequested ?? false,
        pendingSceneAction: scene?.pendingSceneAction ?? null,
        dangerWarningActive: scene?.dangerWarningActive ?? false,
        overflowingPlanetCount: scene?.overflowingPlanetCount ?? 0,
        longestOverflowMs: scene?.longestOverflowMs ?? 0,
        dangerGraphicsAlpha: scene?.dangerGraphics?.alpha ?? 1,
        dangerWarningTextVisible: Boolean(scene?.dangerWarningText?.visible),
        dangerLineY: GAME.danger.lineY,
        freshDropGraceMs: GAME.danger.freshDropGraceMs,
        overflowDurationMs: GAME.danger.overflowDurationMs,
        activeSceneKeys: game.scene.getScenes(true).map((activeScene) => activeScene.scene.key),
        saved: loadSave(),
        pendingDrops: scene?.pendingDrops?.length ?? 0,
        updateTicks: scene?.updateTicks ?? 0,
        physicsSolverIterations: {
          position: scene?.matter?.world?.engine?.positionIterations ?? null,
          velocity: scene?.matter?.world?.engine?.velocityIterations ?? null,
        },
        performanceProfile: performanceProbe?.snapshot() ?? null,
        keyDownCount: scene?.keyDownCount ?? 0,
        lastKeyCode: scene?.lastKeyCode ?? null,
        score: scene?.score ?? null,
        best: scene?.best ?? null,
        firstPlanetX: planets[0]?.x ?? null,
        firstPlanetY: planets[0]?.y ?? null,
        lastPlanetX: planets.at(-1)?.x ?? null,
        lastPlanetY: planets.at(-1)?.y ?? null,
        aimX: scene?.aimX ?? null,
        dropping: scene?.dropping ?? false,
        paused: scene?.paused ?? false,
        muted: scene?.muted ?? false,
        currentLevel: scene?.currentLevel ?? null,
        nextLevel: scene?.nextLevel ?? null,
        shakes: scene?.shakes ?? null,
        vacuums: scene?.vacuums ?? null,
        powerUps: scene?.getPowerUpSnapshot?.() ?? null,
        lastShakeAt: scene?.lastShakeAt ?? 0,
        audio: audioSystem.getSnapshot(),
        crazyGames: crazyGamesSDK.getSnapshot(),
        reviveUsedThisRun: scene?.reviveUsedThisRun ?? false,
        reviveAttemptedThisRun: scene?.reviveAttemptedThisRun ?? false,
        midgameAdPending: scene?.midgameAdPending ?? false,
        rewardedAdPending: scene?.reviveAdPending ?? false,
        audioContextCreated: audioSystem.getSnapshot().contextCreated,
        firstVelocityX: planets[0]?.body?.velocity?.x ?? 0,
        firstVelocityY: planets[0]?.body?.velocity?.y ?? 0,
      };
    },
    resetPerformanceProfile() {
      const scene = game.scene.getScene('GameScene');
      const probe = ensurePerformanceProbe(scene);
      if (!probe) return false;
      probe.reset();
      probe.startedAt = performance.now();
      return true;
    },
    simulateScoreSequence(tierIndex, timestamps, resetAt) {
      const scorer = new ScoreSystem();
      const awards = timestamps.map((timestamp) => scorer.awardMerge(tierIndex, timestamp));
      const reset = scorer.update(resetAt);
      const afterReset = scorer.awardMerge(tierIndex, resetAt + 1);
      return { awards, reset, afterReset };
    },
    setMusicEnabled(enabled) {
      const saved = saveAudioSettings({ musicEnabled: Boolean(enabled) });
      audioSystem.setMusicEnabled(saved.musicEnabled);
      return saved;
    },
    setAdPlaying(isPlaying) {
      audioSystem.setAdPlaying(Boolean(isPlaying));
      return audioSystem.getSnapshot();
    },
    notifySDKMute(muted) {
      crazyGamesSDK.settingsListener?.({ muteAudio: Boolean(muted) });
      return audioSystem.getSnapshot();
    },
    spawnStressPlanets(count = 80) {
      const scene = game.scene.getScene('GameScene');
      if (!scene?.isReady) return { spawned: 0, total: 0 };
      const safeCount = Math.max(0, Math.min(80, Math.floor(Number(count) || 0)));
      for (let index = 0; index < safeCount; index += 1) {
        const column = index % 10;
        const row = Math.floor(index / 10);
        // Alternating small tiers and generous spacing avoid intentional
        // overlaps while exercising the full supported body count.
        scene.spawnPlanet(142 + (column * 46), 510 + (row * 58), row % 2, false);
      }
      return { spawned: safeCount, total: scene.planets.size };
    },
    spawnReviveTestStack() {
      const scene = game.scene.getScene('GameScene');
      scene.testDangerClockOverride = true;
      scene.testDangerSpawnClock = scene.gameplayClock;
      scene.testDangerElapsedMs = 0;
      const layout = [
        { x: 210, y: 330 }, { x: 360, y: 330 }, { x: 510, y: 330 },
        { x: 210, y: 392 }, { x: 360, y: 392 }, { x: 510, y: 392 },
        { x: 360, y: 520 },
      ];
      return layout.map(({ x, y }, index) => {
        const planet = scene.spawnPlanet(x, y, 2, false);
        planet.setStatic(true);
        return { id: planet.body.id, level: planet.level, row: index < 3 ? 0 : (index < 6 ? 1 : 2) };
      });
    },
    setPowerUpCharges(shakes, vacuums) {
      const scene = game.scene.getScene('GameScene');
      scene.shakes = Math.max(0, Math.min(GAME.powerUps.maxCharges, Math.floor(Number(shakes) || 0)));
      scene.vacuums = Math.max(0, Math.min(GAME.powerUps.maxCharges, Math.floor(Number(vacuums) || 0)));
      scene.updatePowerUpButtonStates();
      return scene.getPowerUpSnapshot();
    },
    spawnPowerUpTestPlanets() {
      const scene = game.scene.getScene('GameScene');
      const layout = [
        { x: 165, level: 0 }, { x: 245, level: 1 },
        { x: 325, level: 0 }, { x: 405, level: 1 },
        { x: 485, level: 2 }, { x: 565, level: 3 },
      ];
      return layout.map(({ x, level }) => {
        const planet = scene.spawnPlanet(x, 800, level, false);
        return { id: planet.body.id, level };
      });
    },
    spawnOverflowPlanet() {
      const scene = game.scene.getScene('GameScene');
      scene.testDangerClockOverride = true;
      scene.testDangerSpawnClock = scene.gameplayClock;
      scene.testDangerElapsedMs = 0;
      const planet = scene.spawnPlanet(360, GAME.danger.lineY + 5, 0, false);
      planet.setStatic(true);
      return { id: planet.body.id, y: planet.y, spawnedAt: planet.spawnedAt };
    },
    setOverflowPlanetSpeed(speed) {
      const scene = game.scene.getScene('GameScene');
      const planet = [...(scene?.planets?.values?.() ?? [])]
        .find((item) => item?.active && item?.body && !item.consumed);
      if (!planet) return false;
      // Isolate the danger-rule test from real Matter integration timing.
      scene.testDangerSpeedOverride = Number(speed) || 0;
      return true;
    },
    awardTestPoints(points) {
      const scene = game.scene.getScene('GameScene');
      const award = scene.scoreSystem.addPoints(Math.max(0, Number(points) || 0));
      scene.applyScoreAward(award);
      return award;
    },
    advanceDangerClock(milliseconds) {
      const scene = game.scene.getScene('GameScene');
      if (!scene.paused && !scene.gameOver) {
        scene.testDangerElapsedMs += Math.max(0, milliseconds);
        scene.gameplayClock = scene.testDangerSpawnClock + scene.testDangerElapsedMs;
      }
      scene.updateDangerState();
      return {
        gameplayClock: scene.gameplayClock,
        gameOver: scene.gameOver,
        dangerWarningActive: scene.dangerWarningActive,
        overflowingPlanetCount: scene.overflowingPlanetCount,
        longestOverflowMs: scene.longestOverflowMs,
        gameOverOverlayVisible: Boolean(scene.gameOverOverlay?.active),
      };
    },
    spawnLargestPlanet() {
      const scene = game.scene.getScene('GameScene');
      scene.spawnPlanet(360, 900, PLANET_TIERS.length - 1, false);
    },
    spawnMatchingTierPair(level = 0) {
      const scene = game.scene.getScene('GameScene');
      const radius = PLANET_TIERS[level]?.r ?? 14;
      const offset = Math.max(8, radius * 0.9);
      scene.spawnPlanet(360 - offset, 870, level, false);
      scene.spawnPlanet(360 + offset, 870, level, false);
    },
    forcePlanetResting() {
      const scene = game.scene.getScene('GameScene');
      const planet = [...scene.planets.values()].find((item) => item?.active && item.body);
      if (!planet) return null;
      planet.setVelocity(0, 0);
      planet.body.isSleeping = true;
      planet.juiceRestMs = GAME.juice.idleDelayMs + 1;
      scene.juice.update(16);
      return {
        visualScaleX: planet.juiceVisual?.scaleX ?? null,
        visualScaleY: planet.juiceVisual?.scaleY ?? null,
        bodyScaleX: planet.scaleX,
        bodyScaleY: planet.scaleY,
        radius: planet.body.circleRadius ?? null,
      };
    },
    spawnFloorTestPlanet() {
      const scene = game.scene.getScene('GameScene');
      scene.spawnPlanet(360, 650, 7, false);
    },
    spawnMatchingPair() {
      const scene = game.scene.getScene('GameScene');
      scene.spawnPlanet(315, 900, 0, false);
      scene.spawnPlanet(340, 900, 0, false);
    },
    spawnParallelPairs() {
      const scene = game.scene.getScene('GameScene');
      scene.spawnPlanet(220, 900, 0, false);
      scene.spawnPlanet(244, 900, 0, false);
      scene.spawnPlanet(470, 900, 0, false);
      scene.spawnPlanet(494, 900, 0, false);
    },
    spawnChainReaction() {
      const scene = game.scene.getScene('GameScene');
      scene.spawnPlanet(300, 900, 0, false);
      scene.spawnPlanet(324, 900, 0, false);
      // This tier-2 ball is clear of both original tier-1 planets, but
      // overlaps the tier-2 result at the midpoint after the first merge.
      scene.spawnPlanet(312, 936, 1, false);
    },
    spawnSupernovaPair() {
      const scene = game.scene.getScene('GameScene');
      scene.spawnPlanet(250, 900, PLANET_TIERS.length - 1, false);
      scene.spawnPlanet(475, 900, PLANET_TIERS.length - 1, false);
    },
    burstDrops(xs, currentLevel = 10, nextLevel = 9) {
      const scene = game.scene.getScene('GameScene');
      scene.currentLevel = currentLevel;
      scene.nextLevel = nextLevel;
      xs.forEach((x) => scene.dropPlanet(x));
      return {
        planetCount: scene.planets.size,
        pendingDrops: scene.pendingDrops.length,
      };
    },
  };
}

window.addEventListener('contextmenu', (event) => event.preventDefault());
window.addEventListener('wheel', (event) => event.preventDefault(), { passive: false });
window.addEventListener('gesturestart', (event) => event.preventDefault(), { passive: false });

export default game;
