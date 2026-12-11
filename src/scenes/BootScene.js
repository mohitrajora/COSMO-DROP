import Phaser from 'phaser';

export default class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  create() {
    // Milestone 1 has no external assets: all artwork is generated at runtime.
    this.scene.start('MenuScene');
  }
}
