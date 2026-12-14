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
    this.createLogo();
    this.createMenu();
    this.createFooter();

    this.input.keyboard?.on('keydown-ENTER', () => this.startGame());
    this.input.keyboard?.on('keydown-SPACE', () => this.startGame());
    this.scale.on('resize', this.handleResize, this);
    this.crazyGamesSDK?.loadingStop();
  }

  createSpaceBackground() {
    const background = this.add.graphics().setDepth(-20);
    background.fillGradientStyle(0x0b1230, 0x0b1230, 0x1b1040, 0x1b1040, 1);
    background.fillRect(0, 0, GAME.width, GAME.height);

    const layers = [
      { count: GAME.backgroundStars.farCount, radius: 1.0, alpha: 0.34, speed: GAME.backgroundStars.farSpeed },
      { count: GAME.backgroundStars.midCount, radius: 1.55, alpha: 0.52, speed: GAME.backgroundStars.midSpeed },
      { count: GAME.backgroundStars.nearCount, radius: 2.1, alpha: 0.75, speed: GAME.backgroundStars.nearSpeed },
    ];

    layers.forEach((layer, layerIndex) => {
      const stars = [];
      for (let i = 0; i < layer.count; i += 1) {
        const star = this.add.circle(
          randomBetween(10, GAME.width - 10),
          randomBetween(0, GAME.height),
          layer.radius * randomBetween(0.7, 1.3),
          0xffffff,
          layer.alpha,
        ).setDepth(-15 + layerIndex);
        stars.push({
          object: star,
          speed: layer.speed * randomBetween(0.7, 1.35),
          phase: randomBetween(0, Math.PI * 2),
          baseAlpha: layer.alpha,
        });
      }
      this.starLayers.push(stars);
    });
  }

  createNebula() {
    const nebula = this.add.graphics().setDepth(-10);
    nebula.fillStyle(0x7651c8, 0.10);
    nebula.fillEllipse(175, 440, 470, 330);
    nebula.fillStyle(0x247eac, 0.075);
    nebula.fillEllipse(555, 735, 450, 340);
    nebula.fillStyle(0xc34b9b, 0.055);
    nebula.fillEllipse(360, 1040, 560, 260);

    const orbitalArcs = this.add.graphics().setDepth(-5);
    orbitalArcs.lineStyle(1, 0x8794ff, 0.085);
    orbitalArcs.strokeEllipse(360, 650, 650, 390);
    orbitalArcs.strokeEllipse(360, 650, 710, 450);
  }

  createDriftingPlanets() {
    const planets = [
      { x: 105, y: 220, radius: 34, color: 0x5b7cff, ring: false },
      { x: 610, y: 430, radius: 51, color: 0xd9aa70, ring: true },
      { x: 112, y: 920, radius: 44, color: 0x45a9f5, ring: true },
      { x: 620, y: 1080, radius: 27, color: 0xff805b, ring: false },
    ];

    planets.forEach((spec, index) => {
      const container = this.add.container(spec.x, spec.y).setDepth(2);
      const glow = this.add.circle(0, 0, spec.radius * 1.55, spec.color, 0.09);
      const body = this.add.circle(0, 0, spec.radius, spec.color, 1);
      body.setStrokeStyle(2, 0xffffff, 0.3);
      const highlight = this.add.ellipse(
        -spec.radius * 0.27, -spec.radius * 0.34,
        spec.radius * 0.75, spec.radius * 0.4, 0xffffff, 0.2,
      );
      container.add([glow, body, highlight]);

      if (spec.ring) {
        const ring = this.add.ellipse(0, 0, spec.radius * 3, spec.radius * 0.82, 0x000000, 0);
        ring.setStrokeStyle(Math.max(4, spec.radius * 0.13), 0xf0d18d, 0.82);
        ring.setAngle(-22);
        container.addAt(ring, 1);
      }

      this.driftingPlanets.push({
        container,
        originY: spec.y,
        phase: index * 1.55,
        speed: 0.00042 + index * 0.00007,
      });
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
      shadow: { offsetX: 0, offsetY: 12, color: '#000000', blur: 22, fill: true },
    }).setOrigin(0.5).setDepth(10);

    const tagline = this.add.text(360, GAME.menu.titleY + 145, 'A LITTLE DROP. A BIG UNIVERSE.', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '22px',
      fontStyle: 'bold',
      letterSpacing: 4,
      color: '#8feaff',
    }).setOrigin(0.5).setDepth(10);

    this.tweens.add({
      targets: [title, tagline],
      y: '+=9',
      duration: 2300,
      ease: 'Sine.inOut',
      yoyo: true,
      repeat: -1,
    });
  }

  createMenu() {
    this.createPlayButton();
    this.createBestScore();
    this.createSoundToggle();
    this.createMusicToggle();
  }

  createPlayButton() {
    const button = this.add.container(360, GAME.menu.playY).setDepth(20);
    const shadow = this.add.rectangle(0, 10, GAME.menu.buttonWidth, GAME.menu.buttonHeight, 0x050817, 0.7);
    const outer = this.add.rectangle(0, 0, GAME.menu.buttonWidth, GAME.menu.buttonHeight, 0x5965c8, 1);
    outer.setStrokeStyle(3, 0xb4c6ff, 0.85);
    const inner = this.add.rectangle(0, -4, GAME.menu.buttonWidth - 12, GAME.menu.buttonHeight - 12, 0x283b82, 1);
    const label = this.add.text(0, -5, 'PLAY', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '48px',
      fontStyle: 'bold',
      color: '#ffffff',
      stroke: '#17235c',
      strokeThickness: 4,
    }).setOrigin(0.5);
    button.add([shadow, outer, inner, label]);

    const hitArea = this.add.rectangle(
      360, GAME.menu.playY, GAME.menu.buttonWidth, GAME.menu.buttonHeight, 0xffffff, 0.001,
    ).setDepth(21).setInteractive({ useHandCursor: true });

    hitArea.on('pointerover', () => {
      this.tweens.add({ targets: button, scale: 1.035, duration: 130, ease: 'Quad.Out' });
    });
    hitArea.on('pointerout', () => {
      this.tweens.add({ targets: button, scale: 1, duration: 150, ease: 'Quad.Out' });
    });
    hitArea.on('pointerdown', () => this.startGame());
  }

  createBestScore() {
    const saved = loadSave();
    const bestPlanet = PLANET_TIERS[saved.bestTier]?.name ?? PLANET_TIERS[0].name;
    const nextGoalTier = getNextMilestoneTier(saved.bestTier);

    this.bestScoreText = this.add.text(360, GAME.menu.bestY, 'BEST  ' + saved.bestScore.toLocaleString(), {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '28px',
      fontStyle: 'bold',
      color: '#ffd978',
      letterSpacing: 3,
    }).setOrigin(0.5).setDepth(20);
    this.bestPlanetText = this.add.text(360, 1000, 'BEST PLANET  ·  ' + bestPlanet.toUpperCase(), {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '16px',
      fontStyle: 'bold',
      color: '#b8c8ff',
      letterSpacing: 1.5,
    }).setOrigin(0.5).setDepth(20);
    this.nextGoalText = this.add.text(
      360,
      1026,
      nextGoalTier === null
        ? 'ALL PLANETS DISCOVERED'
        : 'NEXT GOAL  ·  REACH ' + PLANET_TIERS[nextGoalTier].name.toUpperCase(),
      {
        fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#8feaff',
        letterSpacing: 1.3,
      },
    ).setOrigin(0.5).setDepth(20);
  }

  createSoundToggle() {
    const button = this.add.container(640, 92).setDepth(20);
    const circle = this.add.circle(0, 0, 36, COLORS.panel, 0.92)
      .setStrokeStyle(2, COLORS.panelEdge, 0.9);
    const icon = this.add.text(0, -1, this.soundEnabled ? '♪' : '×', {
      fontSize: '36px',
      color: this.soundEnabled ? '#ffffff' : '#ff8b9e',
      fontStyle: 'bold',
    }).setOrigin(0.5);
    button.add([circle, icon]);
    this.soundIcon = icon;

    const hitArea = this.add.circle(640, 92, 43, 0xffffff, 0.001)
      .setDepth(21).setInteractive({ useHandCursor: true });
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
    const circle = this.add.circle(0, 0, 32, COLORS.panel, 0.92)
      .setStrokeStyle(2, this.musicEnabled ? 0x62d8df : COLORS.panelEdge, 0.9);
    const icon = this.add.text(0, -1, '♫', {
      fontSize: '31px',
      color: this.musicEnabled ? '#8feaff' : '#8a94bc',
      fontStyle: 'bold',
    }).setOrigin(0.5);
    button.add([circle, icon]);
    this.musicToggleCircle = circle;
    this.musicIcon = icon;

    const hitArea = this.add.circle(545, 92, 40, 0xffffff, 0.001)
      .setDepth(21).setInteractive({ useHandCursor: true });
    hitArea.on('pointerdown', () => {
      this.audioSystem?.unlock();
      this.audioSystem?.uiClick();
      this.musicEnabled = !this.musicEnabled;
      this.saveData = saveAudioSettings({
        muted: !this.soundEnabled,
        musicEnabled: this.musicEnabled,
      });
      this.audioSystem?.setMusicEnabled(this.musicEnabled);
      circle.setStrokeStyle(2, this.musicEnabled ? 0x62d8df : COLORS.panelEdge, 0.9);
      icon.setColor(this.musicEnabled ? '#8feaff' : '#8a94bc');
    });
  }

  applySyncedSave(saveData) {
    this.saveData = saveData;
    this.soundEnabled = !saveData.muted;
    this.musicEnabled = Boolean(saveData.musicEnabled);
    this.audioSystem?.setMuted(saveData.muted);
    this.audioSystem?.setMusicEnabled(this.musicEnabled);

    this.bestScoreText?.setText('BEST  ' + saveData.bestScore.toLocaleString());
    const bestPlanet = PLANET_TIERS[saveData.bestTier]?.name ?? PLANET_TIERS[0].name;
    const nextGoalTier = getNextMilestoneTier(saveData.bestTier);
    this.bestPlanetText?.setText('BEST PLANET  ·  ' + bestPlanet.toUpperCase());
    this.nextGoalText?.setText(nextGoalTier === null
      ? 'ALL PLANETS DISCOVERED'
      : 'NEXT GOAL  ·  REACH ' + PLANET_TIERS[nextGoalTier].name.toUpperCase());
    this.soundIcon?.setText(this.soundEnabled ? '♪' : '×');
    this.soundIcon?.setColor(this.soundEnabled ? '#ffffff' : '#ff8b9e');
    this.musicToggleCircle?.setStrokeStyle(2, this.musicEnabled ? 0x62d8df : COLORS.panelEdge, 0.9);
    this.musicIcon?.setColor(this.musicEnabled ? '#8feaff' : '#8a94bc');
  }

  createFooter() {
    this.add.text(360, GAME.menu.instructionsY,
      'DROP PLANETS. MATCH TWO OF THE SAME TO MERGE THEM.\nDON’T OVERFLOW!', {
        fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
        fontSize: '20px',
        fontStyle: 'bold',
        align: 'center',
        color: '#b7c2e8',
        lineSpacing: 12,
      }).setOrigin(0.5).setDepth(10);

    this.add.text(360, 1208, 'A COSMIC PUZZLE ADVENTURE', {
      fontFamily: 'Trebuchet MS, Segoe UI, sans-serif',
      fontSize: '15px',
      letterSpacing: 4,
      color: '#65719f',
    }).setOrigin(0.5).setDepth(10);
  }

  startGame() {
    // The menu keeps the basic controls visible before play; remember that
    // the player has now seen the first-run instructions.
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
    // Phaser.Scale.FIT keeps the 720x1280 logical composition intact.
    // This hook is intentionally reserved for future layout-specific adjustments.
  }

  update(time) {
    this.starLayers.forEach((layer) => {
      layer.forEach(({ object, speed, phase, baseAlpha }) => {
        object.y += speed;
        object.alpha = baseAlpha * (0.72 + 0.28 * Math.sin(time * 0.0014 + phase));
        if (object.y > GAME.height + 8) object.y = -8;
      });
    });

    this.driftingPlanets.forEach(({ container, originY, phase, speed }) => {
      container.y = originY + Math.sin(time * speed + phase) * 13;
      container.rotation = Math.sin(time * speed * 0.7 + phase) * 0.045;
    });
  }
}
