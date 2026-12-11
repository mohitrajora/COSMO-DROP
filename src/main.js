import Phaser from 'phaser';
import { GAME } from './config.js';
import BootScene from './scenes/BootScene.js';
import MenuScene from './scenes/MenuScene.js';

const gameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME.width,
  height: GAME.height,
  backgroundColor: GAME.background,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GAME.width,
    height: GAME.height,
    expandParent: false,
  },
  render: GAME.render,
  // Matter is enabled from the first milestone so the project foundation is ready.
  // The actual physics world and bodies are introduced in Milestone 2.
  physics: {
    default: 'matter',
    matter: {
      gravity: { x: 0, y: 1 },
      positionIterations: 8,
      velocityIterations: 6,
      enableSleeping: true,
      debug: false,
    },
  },
  scene: [BootScene, MenuScene],
};

const game = new Phaser.Game(gameConfig);

// Prevent browser gestures and context menus from interfering with game controls.
window.addEventListener('contextmenu', (event) => event.preventDefault());
window.addEventListener('wheel', (event) => event.preventDefault(), { passive: false });
window.addEventListener('keydown', (event) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
    event.preventDefault();
  }
}, { passive: false });

export default game;
