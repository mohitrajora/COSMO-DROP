import Phaser from 'phaser';
import { GAME } from './config.js';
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

const game = new Phaser.Game(gameConfig);

// Test-only state hook used by the CI browser smoke tests.
if (new URLSearchParams(window.location.search).get('e2e') === '1') {
  window.__COSMO_TEST__ = {
    snapshot() {
      const scene = game.scene.getScene('GameScene');
      const planets = scene?.planets ? [...scene.planets.values()] : [];
      return {
        ready: scene?.isReady === true,
        planetCount: planets.length,
        planetXs: planets.map((planet) => planet.x),
        pendingDrops: scene?.pendingDrops?.length ?? 0,
        updateTicks: scene?.updateTicks ?? 0,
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
        lastShakeAt: scene?.lastShakeAt ?? 0,
        audioContextCreated: Boolean(scene?.audioContext),
        firstVelocityX: planets[0]?.body?.velocity?.x ?? 0,
        firstVelocityY: planets[0]?.body?.velocity?.y ?? 0,
      };
    },
    spawnMatchingPair() {
      const scene = game.scene.getScene('GameScene');
      scene.spawnPlanet(315, 900, 0, false);
      scene.spawnPlanet(340, 900, 0, false);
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
