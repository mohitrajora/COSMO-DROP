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
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GAME.width,
    height: GAME.height,
    expandParent: false,
  },
  render: GAME.render,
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
  scene: [BootScene, MenuScene, GameScene],
};

const game = new Phaser.Game(gameConfig);

window.addEventListener('contextmenu', (event) => event.preventDefault());
window.addEventListener('wheel', (event) => event.preventDefault(), { passive: false });

export default game;
