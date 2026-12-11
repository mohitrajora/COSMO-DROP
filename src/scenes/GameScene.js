import Phaser from 'phaser';
import { GAME, COLORS } from '../config.js';

const LEVELS = [
  { radius: 25, color: 0x7b8cff, points: 2 },
  { radius: 34, color: 0x62c7ff, points: 4 },
  { radius: 45, color: 0x68dfc0, points: 8 },
  { radius: 58, color: 0xf5d16f, points: 16 },
  { radius: 72, color: 0xffa66b, points: 32 },
  { radius: 88, color: 0xf17dbb, points: 64 },
  { radius: 105, color: 0xb18cff, points: 128 },
];

export default class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
    this.planets = new Map();
    this.score = 0;
    this.nextLevel = 0;
    this.dropLocked = false;
  }

  create() {
    const { width, height } = GAME;
    this.matter.world.setBounds(58, 170, width - 116, height - 270, 48, true, true, true, false);
    this.add.rectangle(width / 2, height / 2, width, height, 0x0b1029).setDepth(-10);
    const stars = this.add.graphics().setDepth(-9);
    stars.fillStyle(0xffffff, 0.45);
    for (let i = 0; i < 100; i += 1) {
      stars.fillCircle(Phaser.Math.Between(10, width - 10), Phaser.Math.Between(100, height - 120), Math.random() * 1.7 + 0.5);
    }

    this.add.text(width / 2, 62, 'COSMO DROP', {
      fontFamily: 'Trebuchet MS, sans-serif', fontSize: '42px', fontStyle: 'bold',
      color: '#f7f8ff', stroke: '#29366f', strokeThickness: 5,
    }).setOrigin(0.5);
    this.scoreText = this.add.text(82, 115, 'SCORE  0', {
      fontSize: '25px', fontStyle: 'bold', color: '#ffd978',
    });
    this.add.text(width - 82, 115, 'MERGE MATCHING PLANETS', {
      fontSize: '16px', fontStyle: 'bold', color: '#aeb7dc',
    }).setOrigin(1, 0);

    this.createPlanetTextures();
    this.add.rectangle(width / 2, 1095, width - 116, 8, 0x6979d8, 0.85).setDepth(3);
    this.add.text(width / 2, 1160, 'TAP ANYWHERE IN THE BOX TO DROP', {
      fontSize: '18px', fontStyle: 'bold', color: '#aeb7dc', letterSpacing: 2,
    }).setOrigin(0.5);

    this.preview = this.add.image(width / 2, 215, this.textureKey(this.nextLevel)).setAlpha(0.9);
    this.preview.setDepth(5);
    this.add.text(width / 2, 270, 'NEXT', { fontSize: '16px', color: '#8feaff', fontStyle: 'bold' }).setOrigin(0.5);

    this.input.on('pointerdown', (pointer) => {
      if (pointer.y < 300 || pointer.y > 1090 || this.dropLocked) return;
      this.dropPlanet(Phaser.Math.Clamp(pointer.x, 100, width - 100));
    });
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start('MenuScene'));
    this.input.keyboard?.on('keydown-SPACE', () => {
      if (!this.dropLocked) this.dropPlanet(width / 2);
    });

    this.matter.world.on('collisionstart', (event) => {
      event.pairs.forEach(({ bodyA, bodyB }) => this.handleCollision(bodyA, bodyB));
    });
    this.add.text(62, 1225, 'ESC  •  MENU', { fontSize: '16px', color: '#65719f' });
    this.add.text(width - 62, 1225, 'COSMO DROP', { fontSize: '16px', color: '#65719f' }).setOrigin(1, 0);
  }

  createPlanetTextures() {
    LEVELS.forEach((level, index) => {
      const size = level.radius * 2 + 8;
      const g = this.make.graphics({ x: 0, y: 0, add: false });
      g.fillStyle(level.color, 1);
      g.fillCircle(size / 2, size / 2, level.radius);
      g.lineStyle(3, 0xffffff, 0.35);
      g.strokeCircle(size / 2, size / 2, level.radius - 1);
      g.fillStyle(0xffffff, 0.22);
      g.fillEllipse(size * 0.38, size * 0.32, level.radius * 0.85, level.radius * 0.42);
      g.generateTexture(this.textureKey(index), size, size);
      g.destroy();
    });
  }

  textureKey(level) { return `planet-${level}`; }

  dropPlanet(x) {
    const level = this.nextLevel;
    const radius = LEVELS[level].radius;
    const planet = this.matter.add.image(x, 325, this.textureKey(level), undefined, {
      restitution: 0.12, friction: 0.08, frictionAir: 0.006, density: 0.0012,
    });
    planet.setCircle(radius);
    planet.setDepth(4);
    planet.level = level;
    planet.merging = false;
    this.planets.set(planet.body.id, planet);
    this.dropLocked = true;
    this.time.delayedCall(420, () => { this.dropLocked = false; });
    this.nextLevel = Phaser.Math.Between(0, 2);
    this.preview.setTexture(this.textureKey(this.nextLevel));
    this.preview.setDisplaySize(LEVELS[this.nextLevel].radius * 2, LEVELS[this.nextLevel].radius * 2);
  }

  handleCollision(bodyA, bodyB) {
    const a = this.planets.get(bodyA.id);
    const b = this.planets.get(bodyB.id);
    if (!a || !b || a === b || a.level !== b.level || a.merging || b.merging) return;
    if (a.level >= LEVELS.length - 1) return;
    a.merging = true;
    b.merging = true;
    const nextLevel = a.level + 1;
    const x = (a.x + b.x) / 2;
    const y = (a.y + b.y) / 2;
    this.time.delayedCall(40, () => {
      this.planets.delete(a.body.id);
      this.planets.delete(b.body.id);
      a.destroy();
      b.destroy();
      const merged = this.matter.add.image(x, y, this.textureKey(nextLevel), undefined, {
        restitution: 0.12, friction: 0.08, frictionAir: 0.006, density: 0.0012,
      });
      merged.setCircle(LEVELS[nextLevel].radius);
      merged.setDepth(4);
      merged.level = nextLevel;
      merged.merging = false;
      this.planets.set(merged.body.id, merged);
      this.score += LEVELS[nextLevel].points;
      this.scoreText.setText(`SCORE  ${this.score}`);
      this.tweens.add({ targets: merged, scale: 1.18, duration: 110, yoyo: true, ease: 'Back.Out' });
    });
  }
}
