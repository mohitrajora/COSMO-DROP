import Phaser from 'phaser';
import { GAME, COLORS } from '../config.js';

const rand = (min, max) => Phaser.Math.FloatBetween(min, max);

export default class MenuScene extends Phaser.Scene {
  constructor() {
    super('MenuScene');
    this.starLayers = [];
    this.planets = [];
  }

  create() {
    this.createSpaceBackdrop();
    this.createNebula();
    this.createDriftingPlanets();
    this.createLogo();
    this.createMenuControls();
    this.createFooter();

    this.input.keyboard?.on('keydown-ENTER', () => this.startGame());
    this.input.keyboard?.on('keydown-SPACE', () => this.startGame());
  }

  createSpaceBackdrop() {
    const { width, height } = this.scale;
    const bg = this.add.graphics();
    bg.fillGradientStyle(0x111936, 0x111936, 0x080b20, 0x080b20, 1);
    bg.fillRect(0, 0, width, height);

    const layers = [
      { count: GAME.backgroundStars.farCount, radius: 1.1, alpha: 0.38, speed: GAME.backgroundStars.farSpeed },
      { count: GAME.backgroundStars.midCount, radius: 1.7, alpha: 0.58, speed: GAME.backgroundStars.midSpeed },
      { count: GAME.backgroundStars.nearCount, radius: 2.4, alpha: 0.82, speed: GAME.backgroundStars.nearSpeed },
    ];

    layers.forEach((layer, layerIndex) => {
      const dots = [];
      for (let i = 0; i < layer.count; i += 1) {
        const x = rand(12, width - 12);
        const y = rand(0, height);
        const dot = this.add.circle(x, y, layer.radius * rand(0.65, 1.35), 0xffffff, layer.alpha);
        dot.setDepth(layerIndex);
        dots.push({ dot, speed: layer.speed * rand(0.65, 1.4), phase: rand(0, Math.PI * 2) });
      }
      this.starLayers.push(dots);
    });
  }

  createNebula() {
    const haze = this.add.graphics().setDepth(2);
    haze.fillStyle(0x5b3b9c, 0.075);
    haze.fillEllipse(170, 440, 430, 300);
    haze.fillStyle(0x1b79a8, 0.065);
    haze.fillEllipse(570, 650, 390, 270);
    haze.fillStyle(0x9c397f, 0.045);
    haze.fillEllipse(380, 980, 500, 230);

    // Thin orbital arcs add depth without using external art assets.
    const arcs = this.add.graphics().setDepth(3);
    arcs.lineStyle(1, 0x8794ff, 0.08);
    arcs.strokeEllipse(360, 635, 620, 360);
    arcs.strokeEllipse(360, 635, 690, 430);
  }

  createDriftingPlanets() {
    const specs = [
      { x: 92, y: 205, r: 34, color: 0x5b7cff, ring: false, speed: 0.22 },
      { x: 620, y: 330, r: 48, color: 0xd6a66e, ring: true, speed: 0.15 },
      { x: 105, y: 965, r: 57, color: 0x4da3ff, ring: true, speed: 0.12 },
      { x: 620, y: 1090, r: 27, color: 0xff865e, ring: false, speed: 0.25 },
    ];

    specs.forEach((spec, index) => {
      const group = this.add.container(spec.x, spec.y).setDepth(4);
      const glow = this.add.circle(0, 0, spec.r * 1.55, spec.color, 0.08);
      const body = this.add.circle(0, 0, spec.r, spec.color, 1);
      body.setStrokeStyle(2, 0xffffff, 0.28);
      const highlight = this.add.ellipse(-spec.r * 0.28, -spec.r * 0.34, spec.r * 0.78, spec.r * 0.42, 0xffffff, 0.19);
      group.add([glow, body, highlight]);

      if (spec.ring) {
        const ring = this.add.ellipse(0, 0, spec.r * 2.9, spec.r * 0.82, 0x000000, 0);
        ring.setStrokeStyle(Math.max(5, spec.r * 0.16), 0xf3d08b, 0.8);
        ring.setAngle(-24);
        group.addAt(ring, 1);
      }

      this.planets.push({ group, baseY: spec.y, phase: index * 1.7, speed: spec.speed });
    });
  }

  createLogo() {
    const title = this.add.text(360, GAME.menu.titleY, 'COSMO\nDROP', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '112px',
      fontStyle: 'bold',
      align: 'center',
      lineSpacing: -8,
      color: '#f7f8ff',
      stroke: '#29366f',
      strokeThickness: 10,
      shadow: { offsetX: 0, offsetY: 12, color: '#000000', blur: 22, fill: true, stroke: false },
    }).setOrigin(0.5).setDepth(10);

    const accent = this.add.text(360, GAME.menu.titleY + 145, 'A LITTLE DROP. A BIG UNIVERSE.', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '22px',
      fontStyle: 'bold',
      letterSpacing: 4,
      color: '#8feaff',
    }).setOrigin(0.5).setDepth(10);

    this.tweens.add({
      targets: [title, accent],
      y: '+=10',
      duration: 2200,
      ease: 'Sine.inOut',
      yoyo: true,
      repeat: -1,
    });
  }

  createMenuControls() {
    const button = this.add.container(360, GAME.menu.playY).setDepth(20);
    const shadow = this.add.rectangle(0, 10, GAME.menu.buttonWidth, GAME.menu.buttonHeight, 0x050817, 0.75).setOrigin(0.5);
    const plate = this.add.rectangle(0, 0, GAME.menu.buttonWidth, GAME.menu.buttonHeight, 0x5965c8, 1).setOrigin(0.5);
    plate.setStrokeStyle(3, 0xb4c6ff, 0.8);
    const inner = this.add.rectangle(0, -5, GAME.menu.buttonWidth - 12, GAME.menu.buttonHeight - 12, 0x283b82, 1).setOrigin(0.5);
    const label = this.add.text(0, -5, 'PLAY', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '48px', fontStyle: 'bold', color: '#ffffff',
      stroke: '#17235c', strokeThickness: 4,
    }).setOrigin(0.5);
    button.add([shadow, plate, inner, label]);

    const hitArea = this.add.rectangle(360, GAME.menu.playY, GAME.menu.buttonWidth, GAME.menu.buttonHeight, 0xffffff, 0.001)
      .setDepth(21).setInteractive({ useHandCursor: true });
    hitArea.on('pointerover', () => this.tweens.add({ targets: button, scale: 1.035, duration: 120, ease: 'Quad.Out' }));
    hitArea.on('pointerout', () => this.tweens.add({ targets: button, scale: 1, duration: 140, ease: 'Quad.Out' }));
    hitArea.on('pointerdown', () => this.startGame());

    const best = this.add.text(360, GAME.menu.bestY, 'BEST  0', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '28px', fontStyle: 'bold', color: '#ffd978', letterSpacing: 3,
    }).setOrigin(0.5).setDepth(20);
    this.bestLabel = best;

    const mute = this.add.container(640, 95).setDepth(20);
    const muteBg = this.add.circle(0, 0, 36, COLORS.panel, 0.9).setStrokeStyle(2, COLORS.panelEdge, 0.8);
    const muteText = this.add.text(0, 0, '♪', { fontSize: '36px', color: '#ffffff' }).setOrigin(0.5);
    mute.add([muteBg, muteText]);
    const muteHit = this.add.circle(640, 95, 42, 0xffffff, 0.001).setDepth(21).setInteractive({ useHandCursor: true });
    let muted = false;
    muteHit.on('pointerdown', () => {
      muted = !muted;
      muteText.setText(muted ? '×' : '♪');
      muteText.setColor(muted ? '#ff8b9e' : '#ffffff');
    });
  }

  createFooter() {
    this.add.text(360, GAME.menu.instructionsY,
      'DROP PLANETS. MATCH TWO OF THE SAME TO MERGE THEM.\nDON’T OVERFLOW!', {
        fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
        fontSize: '20px', fontStyle: 'bold', align: 'center',
        color: '#b7c2e8', lineSpacing: 12,
      }).setOrigin(0.5).setDepth(10);

    this.add.text(360, 1208, 'A COSMIC PUZZLE ADVENTURE', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '15px', letterSpacing: 4, color: '#65719f',
    }).setOrigin(0.5).setDepth(10);
  }

  startGame() {\n    this.scene.start('GameScene');\n  }\n\n  showMilestoneNotice() {
    if (this.notice) return;
    const shade = this.add.rectangle(360, 640, 720, 1280, 0x030615, 0.72).setDepth(50);
    const panel = this.add.rectangle(360, 640, 540, 250, 0x171f49, 1).setDepth(51);
    panel.setStrokeStyle(2, 0x7f91ef, 0.9);
    const message = this.add.text(360, 610, 'THE UNIVERSE IS\nCOMING TOGETHER', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif', fontSize: '34px',
      fontStyle: 'bold', align: 'center', color: '#ffffff', lineSpacing: 10,
    }).setOrigin(0.5).setDepth(52);
    const detail = this.add.text(360, 710, 'Core gameplay arrives in Milestone 2.', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif', fontSize: '19px', color: '#aeb7dc',
    }).setOrigin(0.5).setDepth(52);
    this.notice = [shade, panel, message, detail];
    shade.setInteractive().on('pointerdown', () => this.dismissNotice());
    this.input.keyboard?.once('keydown', () => this.dismissNotice());
  }

  dismissNotice() {
    this.notice?.forEach((item) => item.destroy());
    this.notice = null;
  }

  update(time) {
    this.starLayers.forEach((layer) => {
      layer.forEach(({ dot, speed, phase }) => {
        dot.y += speed;
        dot.alpha = 0.35 + (Math.sin(time * 0.0015 + phase) + 1) * 0.24;
        if (dot.y > 1290) dot.y = -10;
      });
    });

    this.planets.forEach(({ group, baseY, phase, speed }) => {
      group.y = baseY + Math.sin(time * 0.00045 + phase) * 13;
      group.rotation = Math.sin(time * 0.0003 + phase) * 0.045;
    });
  }
}
