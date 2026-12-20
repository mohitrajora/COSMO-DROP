import Phaser from 'phaser';
import { GAME, COLORS, PLANET_TIERS } from '../config.js';
import { getNextMilestoneTier } from '../systems/ProgressionSystem.js';
import { loadSave, saveAudioSettings, markTutorialSeen } from '../systems/Storage.js';

const randomBetween = (min, max) => Phaser.Math.FloatBetween(min, max);

export default class MenuScene extends Phaser.Scene {
  constructor() {
    super('MenuScene');
    this.starLayers = [];
    this.driftingPlanets = [];
    this.saveData = loadSave();
    this.soundEnabled = !this.saveData.muted;
    this.musicEnabled = this.saveData.musicEnabled;
    this.audioSystem = null;
    this.notice = null;
  }

  create() {
    this.saveData = loadSave();
    this.soundEnabled = !this.saveData.muted;
    this.musicEnabled = this.saveData.musicEnabled;
    this.audioSystem = this.registry.get('audioSystem') ?? null;
    this.crazyGamesSDK = this.registry.get('crazyGamesSDK') ?? null;
    this.audioSystem?.setMuted(this.saveData.muted);
    this.audioSystem?.setMusicEnabled(this.musicEnabled);

    this.createSpaceBackground();
    this.createNebula();
    this.createDriftingPlanets();
    this.createBrandHeader();
    this.createLogo();
    this.createMenu();
    this.createFooter();

    this.input.keyboard?.on('keydown-ENTER', () => this.startGame());
    this.input.keyboard?.on('keydown-SPACE', () => this.startGame());
    this.scale.on('resize', this.handleResize, this);
    this.crazyGamesSDK?.loadingStop();
  }

  createSpaceBackground() {
    const background = this.add.graphics().setDepth(-30);
    background.fillGradientStyle(0x070b1c, 0x101833, 0x171437, 0x090d22, 1);
    background.fillRect(0, 0, GAME.width, GAME.height);

    const vignette = this.add.graphics().setDepth(-28);
    vignette.fillStyle(0x050817, 0.38);
    vignette.fillRect(0, 0, 22, GAME.height);
    vignette.fillRect(GAME.width - 22, 0, 22, GAME.height);
    vignette.fillStyle(0x050817, 0.22);
    vignette.fillRect(0, 0, GAME.width, 18);
    vignette.fillRect(0, GAME.height - 18, GAME.width, 18);

    const layers = [
      { count: 96, radius: 0.85, alpha: 0.28, speed: 0.035 },
      { count: 58, radius: 1.35, alpha: 0.46, speed: 0.075 },
      { count: 26, radius: 1.9, alpha: 0.68, speed: 0.13 },
    ];

    layers.forEach((layer, layerIndex) => {
      const stars = [];
      for (let i = 0; i < layer.count; i += 1) {
        const star = this.add.circle(
          randomBetween(10, GAME.width - 10),
          randomBetween(0, GAME.height),
          layer.radius * randomBetween(0.7, 1.3),
          0xdceaff,
          layer.alpha,
        ).setDepth(-20 + layerIndex);
        stars.push({
          object: star,
          speed: layer.speed * randomBetween(0.65, 1.35),
          phase: randomBetween(0, Math.PI * 2),
          baseAlpha: layer.alpha,
        });
      }
      this.starLayers.push(stars);
    });

    const distantStars = this.add.graphics().setDepth(-18);
    for (let i = 0; i < 18; i += 1) {
      const x = Phaser.Math.Between(24, GAME.width - 24);
      const y = Phaser.Math.Between(180, 900);
      const size = Phaser.Math.FloatBetween(2, 4);
      distantStars.fillStyle(0x8feaff, Phaser.Math.FloatBetween(0.08, 0.18));
      distantStars.fillCircle(x, y, size);
    }
  }

  createNebula() {
    const nebula = this.add.graphics().setDepth(-12);
    nebula.fillStyle(0x6544b7, 0.12);
    nebula.fillEllipse(360, 560, 650, 420);
    nebula.fillStyle(0x247eac, 0.09);
    nebula.fillEllipse(360, 760, 570, 360);
    nebula.fillStyle(0xb34c9b, 0.055);
    nebula.fillEllipse(360, 980, 620, 300);

    const orbitalArcs = this.add.graphics().setDepth(-8);
    orbitalArcs.lineStyle(1, 0x8f9cff, 0.13);
    orbitalArcs.strokeEllipse(360, 626, 590, 250);
    orbitalArcs.strokeEllipse(360, 626, 660, 330);
    orbitalArcs.lineStyle(1, 0x5bd7e9, 0.08);
    orbitalArcs.strokeEllipse(360, 626, 710, 390);
  }

  createOrbitalPlanet(spec, index) {
    const container = this.add.container(spec.x, spec.y).setDepth(3);
    const glow = this.add.circle(0, 0, spec.radius * 1.7, spec.color, 0.075);
    const shadow = this.add.circle(spec.radius * 0.08, spec.radius * 0.13, spec.radius, 0x020511, 0.32);
    const body = this.add.circle(-spec.radius * 0.04, -spec.radius * 0.04, spec.radius, spec.color, 1);
    body.setStrokeStyle(2, 0xffffff, 0.22);

    const atmosphere = this.add.circle(-spec.radius * 0.04, -spec.radius * 0.04, spec.radius * 0.92, 0xffffff, 0);
    atmosphere.setStrokeStyle(Math.max(2, spec.radius * 0.055), spec.highlight ?? 0xb8f5ff, 0.38);
    const highlight = this.add.ellipse(
      -spec.radius * 0.31,
      -spec.radius * 0.36,
      spec.radius * 0.76,
      spec.radius * 0.32,
      0xffffff,
      0.18,
    );

    container.add([glow, shadow, body, atmosphere, highlight]);
    if (spec.ring) {
      const backRing = this.add.ellipse(0, 0, spec.radius * 3.0, spec.radius * 0.82, 0x000000, 0);
      backRing.setStrokeStyle(Math.max(4, spec.radius * 0.12), spec.ring, 0.42);
      backRing.setAngle(-18);
      const frontRing = this.add.ellipse(0, 0, spec.radius * 3.0, spec.radius * 0.82, 0x000000, 0);
      frontRing.setStrokeStyle(Math.max(2, spec.radius * 0.055), 0xffe4b0, 0.68);
      frontRing.setAngle(-18);
      container.addAt(backRing, 1);
      container.add(frontRing);
    }

    this.driftingPlanets.push({
      container,
      originY: spec.y,
      phase: index * 1.55,
      speed: 0.00032 + index * 0.00005,
      amplitude: spec.amplitude ?? 12,
      rotation: spec.rotation ?? 0.035,
    });
  }

  createDriftingPlanets() {
    const planets = [
      { x: 155, y: 625, radius: 31, color: 0x5d8df8, highlight: 0xb5e7ff, ring: null, amplitude: 15 },
      { x: 565, y: 585, radius: 45, color: 0xd7a66f, highlight: 0xffe3b2, ring: 0xe7c88b, amplitude: 12 },
      { x: 360, y: 620, radius: 88, color: 0x287fc4, highlight: 0xb3e8ff, ring: 0x9bd3f0, amplitude: 7, rotation: 0.012 },
      { x: 220, y: 725, radius: 17, color: 0xff8a66, highlight: 0xffd2be, ring: null, amplitude: 9 },
      { x: 490, y: 725, radius: 22, color: 0x8d72df, highlight: 0xd2c8ff, ring: null, amplitude: 10 },
    ];
    planets.forEach((planet, index) => this.createOrbitalPlanet(planet, index));

    const orbit = this.add.graphics().setDepth(2);
    orbit.lineStyle(1.4, 0x8bdcf2, 0.24);
    orbit.strokeEllipse(360, 624, 430, 148);
    orbit.lineStyle(1, 0x9a8dff, 0.18);
    orbit.strokeEllipse(360, 624, 520, 192);
    const glint = this.add.circle(575, 625, 4, 0xbaf4ff, 0.88).setDepth(4);
    this.tweens.add({
      targets: glint,
      alpha: 0.25,
      scale: 0.55,
      duration: 1250,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });
  }

  createBrandHeader() {
    const line = this.add.graphics().setDepth(10);
    line.lineStyle(1, 0x8494cf, 0.24);
    line.lineBetween(54, 164, 666, 164);

    this.add.text(56, 132, 'ORBITAL ARCADE', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '15px',
      fontStyle: 'bold',
      letterSpacing: 3,
      color: '#a9b8e8',
    }).setOrigin(0, 0.5).setDepth(10);

    this.add.text(664, 132, 'PUZZLE SERIES  /  01', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '11px',
      fontStyle: 'bold',
      letterSpacing: 1.2,
      color: '#6676a8',
    }).setOrigin(1, 0.5).setDepth(10);

    this.createMusicToggle();
    this.createSoundToggle();
  }

  createLogo() {
    const eyebrow = this.add.text(360, GAME.menu.titleY - 115, 'THE NEXT EVOLUTION OF MERGE', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '13px',
      fontStyle: 'bold',
      letterSpacing: 4,
      color: '#8feaff',
    }).setOrigin(0.5).setDepth(10);

    const title = this.add.text(360, GAME.menu.titleY - 24, 'COSMO', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '92px',
      fontStyle: 'bold',
      letterSpacing: 3,
      color: '#f4f7ff',
      stroke: '#293b75',
      strokeThickness: 5,
      shadow: { offsetX: 0, offsetY: 10, color: '#000000', blur: 20, fill: true },
    }).setOrigin(0.5).setDepth(10);

    const secondLine = this.add.text(360, GAME.menu.titleY + 62, 'DROP', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '92px',
      fontStyle: 'bold',
      letterSpacing: 8,
      color: '#8feaff',
      stroke: '#20345f',
      strokeThickness: 5,
      shadow: { offsetX: 0, offsetY: 8, color: '#000000', blur: 18, fill: true },
    }).setOrigin(0.5).setDepth(10);

    const tagline = this.add.text(360, GAME.menu.titleY + 145, 'DROP PLANETS. BUILD A UNIVERSE.', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '17px',
      fontStyle: 'bold',
      letterSpacing: 2.5,
      color: '#aebbe6',
    }).setOrigin(0.5).setDepth(10);

    this.tweens.add({
      targets: [title, secondLine],
      y: '+=5',
      duration: 2600,
      ease: 'Sine.inOut',
      yoyo: true,
      repeat: -1,
    });
    this.tweens.add({
      targets: eyebrow,
      alpha: 0.65,
      duration: 1800,
      ease: 'Sine.inOut',
      yoyo: true,
      repeat: -1,
    });
    this.tweens.add({
      targets: tagline,
      alpha: 0.72,
      duration: 2200,
      ease: 'Sine.inOut',
      yoyo: true,
      repeat: -1,
    });
  }

  createMenu() {
    this.createPlayButton();
    this.createBestScore();
  }

  createPlayButton() {
    const button = this.add.container(360, GAME.menu.playY).setDepth(20);
    const halo = this.add.ellipse(0, 7, GAME.menu.buttonWidth * 1.08, GAME.menu.buttonHeight * 1.35, 0x54c9eb, 0.12);
    const shadow = this.add.rectangle(0, 12, GAME.menu.buttonWidth, GAME.menu.buttonHeight, 0x030611, 0.78);
    const outer = this.add.rectangle(0, 0, GAME.menu.buttonWidth, GAME.menu.buttonHeight, 0x5e9ee6, 1);
    outer.setStrokeStyle(2, 0xc8f5ff, 0.9);
    const inner = this.add.rectangle(0, -3, GAME.menu.buttonWidth - 8, GAME.menu.buttonHeight - 8, 0x173b69, 1);
    inner.setStrokeStyle(1, 0x8de7ff, 0.62);
    const topSheen = this.add.rectangle(0, -42, GAME.menu.buttonWidth - 26, 2, 0xd7fbff, 0.42);
    const label = this.add.text(0, -7, 'START MISSION', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '31px',
      fontStyle: 'bold',
      letterSpacing: 4,
      color: '#ffffff',
      shadow: { offsetX: 0, offsetY: 2, color: '#07162e', blur: 8, fill: true },
    }).setOrigin(0.5);
    const sublabel = this.add.text(0, 27, 'DROP YOUR FIRST PLANET', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '10px',
      fontStyle: 'bold',
      letterSpacing: 2.2,
      color: '#a8eaff',
    }).setOrigin(0.5);
    button.add([halo, shadow, outer, inner, topSheen, label, sublabel]);

    // Keep the original hit target stable for mouse, touch and release tests.
    const hitArea = this.add.rectangle(
      360, GAME.menu.playY, GAME.menu.buttonWidth, GAME.menu.buttonHeight, 0xffffff, 0.001,
    ).setDepth(21).setInteractive({ useHandCursor: true });

    hitArea.on('pointerover', () => {
      this.tweens.add({ targets: button, scale: 1.035, duration: 140, ease: 'Quad.Out' });
      halo.setAlpha(0.2);
    });
    hitArea.on('pointerout', () => {
      this.tweens.add({ targets: button, scale: 1, duration: 160, ease: 'Quad.Out' });
      halo.setAlpha(0.12);
    });
    hitArea.on('pointerdown', () => this.startGame());
  }

  createBestScore() {
    const saved = loadSave();
    const bestPlanet = PLANET_TIERS[saved.bestTier]?.name ?? PLANET_TIERS[0].name;
    const nextGoalTier = getNextMilestoneTier(saved.bestTier);

    const panel = this.add.rectangle(360, 965, 560, 112, 0x111a38, 0.82)
      .setStrokeStyle(1, 0x7485bf, 0.34)
      .setDepth(14);
    const accent = this.add.rectangle(82, 965, 3, 70, 0x75dff0, 0.8).setDepth(15);

    this.add.text(112, 929, 'PERSONAL RECORD', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '12px',
      fontStyle: 'bold',
      letterSpacing: 2.4,
      color: '#8798c5',
    }).setDepth(20);

    this.bestScoreText = this.add.text(112, 958, saved.bestScore.toLocaleString(), {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '34px',
      fontStyle: 'bold',
      color: '#ffe09a',
      shadow: { color: '#ffbd58', blur: 10, fill: true },
    }).setDepth(20);

    this.bestPlanetText = this.add.text(610, 950, 'BEST PLANET  ·  ' + bestPlanet.toUpperCase(), {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '13px',
      fontStyle: 'bold',
      align: 'right',
      color: '#d4e2ff',
      letterSpacing: 0.8,
    }).setOrigin(1, 0).setDepth(20);

    this.nextGoalText = this.add.text(
      610,
      979,
      nextGoalTier === null
        ? 'ALL PLANETS DISCOVERED'
        : 'NEXT GOAL  ·  REACH ' + PLANET_TIERS[nextGoalTier].name.toUpperCase(),
      {
        fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        align: 'right',
        color: '#8feaff',
        letterSpacing: 0.5,
      },
    ).setOrigin(1, 0).setDepth(20);
  }

  createSoundToggle() {
    const button = this.add.container(640, 92).setDepth(20);
    const circle = this.add.circle(0, 0, 30, 0x172342, 0.96)
      .setStrokeStyle(1.5, 0x91a5dd, 0.72);
    const icon = this.add.text(0, -1, this.soundEnabled ? '♪' : '×', {
      fontSize: '30px',
      color: this.soundEnabled ? '#ffffff' : '#ff8b9e',
      fontStyle: 'bold',
    }).setOrigin(0.5);
    button.add([circle, icon]);
    this.soundIcon = icon;

    const hitArea = this.add.circle(640, 92, 39, 0xffffff, 0.001)
      .setDepth(21).setInteractive({ useHandCursor: true });
    hitArea.on('pointerover', () => circle.setStrokeStyle(2, 0x8feaff, 1));
    hitArea.on('pointerout', () => circle.setStrokeStyle(1.5, 0x91a5dd, 0.72));
    hitArea.on('pointerdown', () => {
      this.audioSystem?.unlock();
      this.audioSystem?.uiClick();
      this.soundEnabled = !this.soundEnabled;
      this.saveData = saveAudioSettings({
        muted: !this.soundEnabled,
        musicEnabled: this.musicEnabled,
      });
      this.audioSystem?.setMuted(!this.soundEnabled);
      icon.setText(this.soundEnabled ? '♪' : '×');
      icon.setColor(this.soundEnabled ? '#ffffff' : '#ff8b9e');
    });
  }

  createMusicToggle() {
    const button = this.add.container(545, 92).setDepth(20);
    const circle = this.add.circle(0, 0, 27, 0x172342, 0.96)
      .setStrokeStyle(1.5, this.musicEnabled ? 0x62d8df : 0x65739f, 0.82);
    const icon = this.add.text(0, -1, '♫', {
      fontSize: '27px',
      color: this.musicEnabled ? '#8feaff' : '#8a94bc',
      fontStyle: 'bold',
    }).setOrigin(0.5);
    button.add([circle, icon]);
    this.musicToggleCircle = circle;
    this.musicIcon = icon;

    const hitArea = this.add.circle(545, 92, 36, 0xffffff, 0.001)
      .setDepth(21).setInteractive({ useHandCursor: true });
    hitArea.on('pointerover', () => circle.setStrokeStyle(2, 0x8feaff, 1));
    hitArea.on('pointerout', () => circle.setStrokeStyle(1.5, this.musicEnabled ? 0x62d8df : 0x65739f, 0.82));
    hitArea.on('pointerdown', () => {
      this.audioSystem?.unlock();
      this.audioSystem?.uiClick();
      this.musicEnabled = !this.musicEnabled;
      this.saveData = saveAudioSettings({
        muted: !this.soundEnabled,
        musicEnabled: this.musicEnabled,
      });
      this.audioSystem?.setMusicEnabled(this.musicEnabled);
      circle.setStrokeStyle(1.5, this.musicEnabled ? 0x62d8df : 0x65739f, 0.82);
      icon.setColor(this.musicEnabled ? '#8feaff' : '#8a94bc');
    });
  }

  applySyncedSave(saveData) {
    this.saveData = saveData;
    this.soundEnabled = !saveData.muted;
    this.musicEnabled = Boolean(saveData.musicEnabled);
    this.audioSystem?.setMuted(saveData.muted);
    this.audioSystem?.setMusicEnabled(this.musicEnabled);

    this.bestScoreText?.setText(saveData.bestScore.toLocaleString());
    const bestPlanet = PLANET_TIERS[saveData.bestTier]?.name ?? PLANET_TIERS[0].name;
    const nextGoalTier = getNextMilestoneTier(saveData.bestTier);
    this.bestPlanetText?.setText('BEST PLANET  ·  ' + bestPlanet.toUpperCase());
    this.nextGoalText?.setText(nextGoalTier === null
      ? 'ALL PLANETS DISCOVERED'
      : 'NEXT GOAL  ·  REACH ' + PLANET_TIERS[nextGoalTier].name.toUpperCase());
    this.soundIcon?.setText(this.soundEnabled ? '♪' : '×');
    this.soundIcon?.setColor(this.soundEnabled ? '#ffffff' : '#ff8b9e');
    this.musicToggleCircle?.setStrokeStyle(1.5, this.musicEnabled ? 0x62d8df : 0x65739f, 0.82);
    this.musicIcon?.setColor(this.musicEnabled ? '#8feaff' : '#8a94bc');
  }

  createFooter() {
    const instruction = this.add.text(360, GAME.menu.instructionsY, 'MATCH TWO PLANETS TO CREATE A BIGGER WORLD', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '14px',
      fontStyle: 'bold',
      align: 'center',
      letterSpacing: 1.2,
      color: '#c0cbe9',
    }).setOrigin(0.5).setDepth(10);

    const controls = this.add.text(360, GAME.menu.instructionsY + 28, 'AIM  ·  DROP  ·  MERGE  ·  REPEAT', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '11px',
      fontStyle: 'bold',
      align: 'center',
      letterSpacing: 3,
      color: '#7181b5',
    }).setOrigin(0.5).setDepth(10);

    const footerLine = this.add.graphics().setDepth(9);
    footerLine.lineStyle(1, 0x7385bb, 0.18);
    footerLine.lineBetween(150, 1172, 570, 1172);
    this.add.text(360, 1208, 'A COSMIC PUZZLE ADVENTURE', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '12px',
      fontStyle: 'bold',
      letterSpacing: 4,
      color: '#56658e',
    }).setOrigin(0.5).setDepth(10);

    this.tweens.add({
      targets: [instruction, controls],
      alpha: 0.78,
      duration: 2100,
      ease: 'Sine.inOut',
      yoyo: true,
      repeat: -1,
    });
  }

  startGame() {
    this.audioSystem?.unlock();
    this.audioSystem?.uiClick();
    this.registry.set('showFirstRunHint', !this.saveData.tutorialSeen);
    this.saveData = markTutorialSeen();
    this.scene.start('GameScene');
  }

  showMilestoneNotice() {
    if (this.notice) return;
    const overlay = this.add.container(360, 640).setDepth(100);
    const shade = this.add.rectangle(0, 0, GAME.width, GAME.height, 0x030615, 0.76)
      .setInteractive();
    const panel = this.add.rectangle(0, 0, 540, 250, 0x171f49, 1)
      .setStrokeStyle(2, 0x7f91ef, 0.95);
    const heading = this.add.text(0, -42, 'READY FOR LIFTOFF?', {
      fontSize: '31px', fontStyle: 'bold', color: '#ffffff',
    }).setOrigin(0.5);
    const detail = this.add.text(0, 25, 'The dropper and physics arrive\nin the next milestone.', {
      fontSize: '22px', align: 'center', color: '#b7c2e8', lineSpacing: 9,
    }).setOrigin(0.5);
    const close = this.add.text(0, 92, 'TAP TO CLOSE', {
      fontSize: '17px', fontStyle: 'bold', color: '#8feaff', letterSpacing: 2,
    }).setOrigin(0.5);
    overlay.add([shade, panel, heading, detail, close]);
    shade.on('pointerdown', () => overlay.destroy());
    this.notice = overlay;
    overlay.once(Phaser.GameObjects.Events.DESTROY, () => { this.notice = null; });
  }

  handleResize() {
    // Phaser.Scale.FIT preserves the tested 720x1280 logical composition.
  }

  update(time) {
    this.starLayers.forEach((layer) => {
      layer.forEach(({ object, speed, phase, baseAlpha }) => {
        object.y += speed;
        object.alpha = baseAlpha * (0.72 + 0.28 * Math.sin(time * 0.0014 + phase));
        if (object.y > GAME.height + 8) object.y = -8;
      });
    });

    this.driftingPlanets.forEach(({ container, originY, phase, speed, amplitude, rotation }) => {
      container.y = originY + Math.sin(time * speed + phase) * amplitude;
      container.rotation = Math.sin(time * speed * 0.7 + phase) * rotation;
    });
  }
}
