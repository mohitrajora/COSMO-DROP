import Phaser from 'phaser';
import { GAME } from '../config.js';

const W = 720;
const H = 1280;
const BOX = { left: 120, right: 600, top: 465, bottom: 1020 };
const DANGER_Y = 440;
const LEVELS = [
  { r: 18, color: '#ffe36a', points: 2 },
  { r: 25, color: '#b69a75', points: 4 },
  { r: 31, color: '#d9dce8', points: 8 },
  { r: 39, color: '#f36d45', points: 16 },
  { r: 48, color: '#45a9f5', points: 32 },
  { r: 59, color: '#345de0', points: 64 },
  { r: 70, color: '#f0c76d', points: 128, ring: true },
  { r: 47, color: '#d99b70', points: 256 },
  { r: 52, color: '#ffb52e', points: 512 },
  { r: 58, color: '#72dff5', points: 1024 },
  { r: 66, color: '#171923', points: 2048 },
];

export default class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
    this.planets = new Map();
    this.isReady = false;
    this.keyDownCount = 0;
    this.lastKeyCode = null;
    this.score = 0;
    this.best = 0;
    try {
      this.best = Number(window.localStorage.getItem('cosmo-best') || 0);
      if (!Number.isFinite(this.best) || this.best < 0) this.best = 0;
    } catch {
      this.best = 0;
    }
    this.nextLevel = Phaser.Math.Between(0, 4);
    this.dropping = false;
    this.paused = false;
    this.shakes = 1;
    this.vacuums = 1;
    this.combo = 0;
    this.lastMergeAt = 0;
    this.muted = false;
  }

  create() {
    this.cameras.main.setBackgroundColor('#101033');
    this.drawBackground();
    this.createTextures();
    this.createHeader();
    this.createChamber();
    this.createEvolution();
    this.createPowerButtons();
    this.createPreview();
    this.bindControls();
    this.matter.world.on('collisionstart', (event) => {
      event.pairs.forEach(({ bodyA, bodyB }) => this.mergeCollision(bodyA, bodyB));
    });
    this.isReady = true;
  }

  drawBackground() {
    const g = this.add.graphics();
    g.fillGradientStyle(0x0b102d, 0x0b102d, 0x25124d, 0x25124d, 1);
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 115; i += 1) {
      const x = Phaser.Math.Between(8, W - 8);
      const y = Phaser.Math.Between(10, H - 10);
      this.add.circle(x, y, Phaser.Math.FloatBetween(0.7, 1.8), 0xffffff, Phaser.Math.FloatBetween(0.18, 0.5));
    }
    const haze = this.add.graphics();
    haze.fillStyle(0x49328b, 0.12);
    haze.fillEllipse(360, 940, 900, 620);
  }

  createTextures() {
    LEVELS.forEach((level, index) => {
      const key = 'cosmo-' + index;
      if (this.textures.exists(key)) return;
      const size = 2 * level.r + 30;
      const texture = this.textures.createCanvas('cosmo-' + index, size, size);
      const ctx = texture.getContext();
      const cx = size / 2;
      const cy = size / 2;
      const r = level.r;
      if (level.ring) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-0.2);
        ctx.strokeStyle = '#f5d37a';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.ellipse(0, 8, r * 1.55, r * 0.34, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      const glow = ctx.createRadialGradient(cx, cy, r * 0.35, cx, cy, r * 1.5);
      glow.addColorStop(0, level.color + '00');
      glow.addColorStop(0.7, level.color + '24');
      glow.addColorStop(1, level.color + '00');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.5, 0, Math.PI * 2);
      ctx.fill();
      const sphere = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.45, r * 0.05, cx, cy, r);
      sphere.addColorStop(0, '#ffffff');
      sphere.addColorStop(0.18, level.color);
      sphere.addColorStop(1, level.color);
      ctx.fillStyle = sphere;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.24;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(cx - r * 0.32, cy - r * 0.43, r * 0.34, r * 0.2, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      const eyeY = cy + r * 0.02;
      const eyeR = Math.max(2, r * 0.105);
      ctx.fillStyle = '#11152c';
      ctx.beginPath();
      ctx.arc(cx - r * 0.3, eyeY, eyeR, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.3, eyeY, eyeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#11152c';
      ctx.lineWidth = Math.max(1.5, r * 0.035);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.16, r * 0.28, 0.18, Math.PI - 0.18);
      ctx.stroke();
      if (level.ring) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-0.2);
        ctx.strokeStyle = '#f5d37a';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.ellipse(0, 8, r * 1.55, r * 0.34, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      texture.refresh();
    });
  }

  createHeader() {
    this.makeRoundButton(58, 54, 'Ⅱ', () => this.togglePause(), 27);
    this.add.text(360, 52, 'COSMO DROP', {
      fontFamily: 'Trebuchet MS, sans-serif', fontSize: '42px', fontStyle: 'bold',
      color: '#f7f8ff', letterSpacing: 4, shadow: { color: '#8794ff', blur: 18, fill: true },
    }).setOrigin(0.5);
    this.makeRoundButton(662, 54, '◖))', () => {
      this.muted = !this.muted;
      this.sound.mute = this.muted;
    }, 24);
    this.add.text(56, 130, 'BEST', { fontSize: '20px', fontStyle: 'bold', color: '#9aa9dc', letterSpacing: 4 });
    this.bestText = this.add.text(56, 164, this.best.toLocaleString(), { fontSize: '34px', fontStyle: 'bold', color: '#ffd84d' });
    this.add.text(360, 115, 'SCORE', { fontSize: '20px', fontStyle: 'bold', color: '#9aa9dc', letterSpacing: 4 }).setOrigin(0.5);
    this.scoreText = this.add.text(360, 145, '0', { fontSize: '72px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5, 0);
    this.add.text(560, 130, 'NEXT', { fontSize: '20px', fontStyle: 'bold', color: '#9aa9dc', letterSpacing: 4 }).setOrigin(0.5);
    this.nextIcon = this.add.image(560, 220, 'cosmo-' + this.nextLevel).setScale(0.82);
  }

  createChamber() {
    this.matter.world.setBounds(BOX.left, BOX.top, BOX.right - BOX.left, BOX.bottom - BOX.top, 22, true, true, false, true);
    this.add.rectangle(360, 735, 528, 555, 0x26275e, 0.36).setDepth(-2);
    this.add.rectangle(108, 735, 24, 555, 0x5965a6, 0.72).setDepth(7);
    this.add.rectangle(612, 735, 24, 555, 0x5965a6, 0.72).setDepth(7);
    this.add.rectangle(360, 1020, 528, 24, 0x5965a6, 0.72).setDepth(7);
    this.add.rectangle(360, DANGER_Y, 480, 2, 0x4f5ca8, 0.8).setDepth(2);
    const danger = this.add.graphics().setDepth(8);
    danger.lineStyle(2, 0xff536e, 1);
    for (let x = BOX.left; x < BOX.right; x += 12) danger.lineBetween(x, 440, x + 6, 440);
    this.add.text(598, 414, 'DANGER LINE', { fontSize: '15px', fontStyle: 'bold', color: '#ff6c83', letterSpacing: 3 }).setOrigin(1, 0);
    this.aimGuide = this.add.graphics().setDepth(6);
  }

  createEvolution() {
    this.add.text(360, 1050, 'EVOLUTION', { fontSize: '16px', fontStyle: 'bold', color: '#9aa9dc', letterSpacing: 4 }).setOrigin(0.5);
    this.evolutionIcons = [];
    const startX = 72;
    const gap = 57;
    LEVELS.forEach((level, i) => {
      const icon = this.add.image(startX + i * gap, 1100, 'cosmo-' + i);
      icon.setDisplaySize(34, 34);
      this.evolutionIcons.push(icon);
      if (i < LEVELS.length - 1) this.add.text(startX + i * gap + 28, 1100, '›', { fontSize: '28px', color: '#8794d6' }).setOrigin(0.5);
    });
  }

  createPowerButtons() {
    this.makePill(205, 1180, 'SHAKE', this.shakes, () => this.useShake());
    this.makePill(515, 1180, 'VACUUM', this.vacuums, () => this.useVacuum());
    this.add.text(360, 1250, 'DRAG TO AIM  ·  RELEASE TO DROP', {
      fontSize: '16px', fontStyle: 'bold', color: '#9aa9dc', letterSpacing: 2,
    }).setOrigin(0.5);
  }

  createPreview() {
    this.aimX = 360;
    this.preview = this.add.image(this.aimX, 300, 'cosmo-' + this.nextLevel).setDepth(10);
    this.preview.setAlpha(0.95);
    this.updateAimGuide();
  }

  bindControls() {
    // Use native Pointer Events on the actual Phaser canvas. This avoids
    // ambiguity between CSS-scaled canvas coordinates and scene input coords.
    const canvas = this.game.canvas;
    canvas.style.touchAction = 'none';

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

    const onPointerDown = (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (this.paused || this.dropping || this.activePointerId !== null) return;
      const point = toGamePoint(event);
      if (point.y < 250 || point.y > BOX.bottom + 40) return;

      event.preventDefault();
      this.isAiming = true;
      this.activePointerId = event.pointerId;
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture is not available in every embedded browser.
      }
      this.setAimX(point.x);
    };

    const onPointerMove = (event) => {
      if (!this.isAiming || event.pointerId !== this.activePointerId || this.paused) return;
      event.preventDefault();
      this.setAimX(toGamePoint(event).x);
    };

    const finishPointer = (event, shouldDrop) => {
      if (!this.isAiming || event.pointerId !== this.activePointerId) return;
      if (shouldDrop && !this.paused && !this.dropping) {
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
    };

    canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
    canvas.addEventListener('pointermove', onPointerMove, { passive: false });
    canvas.addEventListener('pointerup', onPointerUp, { passive: false });
    canvas.addEventListener('pointercancel', onPointerCancel, { passive: false });
    canvas.addEventListener('lostpointercapture', onLostCapture);
    window.addEventListener('blur', onWindowBlur);

    // Native key events are used for consistent behaviour when the canvas is
    // CSS-scaled, embedded, or running inside a mobile/desktop browser wrapper.
    const onKeyDown = (event) => {
      this.keyDownCount += 1;
      this.lastKeyCode = event.code;
      const code = event.code;
      const isDropKey = code === 'Space' || code === 'ArrowDown' || code === 'Enter';
      const isPauseKey = code === 'Escape' || code === 'KeyP';
      if (isDropKey) event.preventDefault();

      if (event.repeat && (isDropKey || isPauseKey)) return;

      if (isPauseKey) {
        this.togglePause();
        return;
      }
      if (this.paused) return;

      if (code === 'ArrowLeft' || code === 'KeyA') {
        this.setAimX(this.aimX - 24);
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        this.setAimX(this.aimX + 24);
      } else if (isDropKey) {
        this.dropPlanet(this.aimX);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('lostpointercapture', onLostCapture);
      window.removeEventListener('blur', onWindowBlur);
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

  dropPlanet(x) {
    if (this.dropping || this.paused) return;
    this.spawnPlanet(x, 330, this.nextLevel, false);
    this.dropping = true;
    this.time.delayedCall(450, () => { this.dropping = false; });
    this.nextLevel = Phaser.Math.Between(0, 4);
    this.nextIcon.setTexture('cosmo-' + this.nextLevel);
    this.preview.setTexture('cosmo-' + this.nextLevel);
  }

  spawnPlanet(x, y, level, initial = false) {
    const data = LEVELS[level];
    const sprite = this.matter.add.image(x, y, 'cosmo-' + level, undefined, {
      restitution: 0.16, friction: 0.04, frictionAir: 0.008, density: 0.0012,
      isStatic: initial,
    });
    sprite.setCircle(data.r);
    sprite.setDepth(5);
    sprite.level = level;
    sprite.merging = false;
    if (initial) sprite.setStatic(false);
    this.planets.set(sprite.body.id, sprite);
    return sprite;
  }

  mergeCollision(bodyA, bodyB) {
    const a = this.planets.get(bodyA.id);
    const b = this.planets.get(bodyB.id);
    if (!a || !b || a === b || a.level !== b.level || a.merging || b.merging || a.level >= LEVELS.length - 1) return;
    a.merging = true;
    b.merging = true;
    const level = a.level + 1;
    const x = (a.x + b.x) / 2;
    const y = (a.y + b.y) / 2;
    this.time.delayedCall(45, () => {
      if (!a.active || !b.active) return;
      this.planets.delete(a.body.id);
      this.planets.delete(b.body.id);
      a.destroy();
      b.destroy();
      const merged = this.spawnPlanet(x, y, level);
      const now = this.time.now;
      this.combo = now - this.lastMergeAt < 1600 ? this.combo + 1 : 1;
      this.lastMergeAt = now;
      const points = LEVELS[level].points * this.combo;
      this.score += points;
      this.scoreText.setText(this.score.toLocaleString());
      if (this.score > this.best) {
        this.best = this.score;
        this.bestText.setText(this.best.toLocaleString());
        try { window.localStorage.setItem('cosmo-best', String(this.best)); } catch { /* storage can be unavailable */ }
      }
      this.showFloatingText(x, y - LEVELS[level].r, this.combo > 1 ? 'COMBO x' + this.combo + '!' : '+' + points, this.combo > 1 ? '#ffd34d' : '#ffffff');
      this.tweens.add({ targets: merged, scale: 1.12, duration: 120, yoyo: true, ease: 'Back.Out' });
    });
  }

  showFloatingText(x, y, value, color) {
    const t = this.add.text(x, y, value, { fontSize: '28px', fontStyle: 'bold', color, shadow: { color, blur: 14, fill: true } }).setOrigin(0.5).setDepth(20);
    this.tweens.add({ targets: t, y: y - 55, alpha: 0, duration: 850, onComplete: () => t.destroy() });
  }

  makeRoundButton(x, y, label, callback, size) {
    const circle = this.add.circle(x, y, 26, 0x171d4a, 0.8).setStrokeStyle(2, 0x6578df, 1).setDepth(30);
    const text = this.add.text(x, y, label, { fontSize: size + 'px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5).setDepth(31);
    const hit = this.add.circle(x, y, 31, 0xffffff, 0.001).setDepth(32).setInteractive({ useHandCursor: true });
    hit.on('pointerdown', callback);
    return { circle, text, hit };
  }

  makePill(x, y, label, count, callback) {
    const bg = this.add.rectangle(x, y, 270, 76, 0x4434a0, 1).setStrokeStyle(2, 0x9079ff, 1).setDepth(20);
    bg.setRadius?.(38);
    const text = this.add.text(x - 12, y, label, { fontSize: '26px', fontStyle: 'bold', color: '#ffffff', letterSpacing: 2 }).setOrigin(0.5).setDepth(21);
    const badge = this.add.circle(x + 68, y, 18, 0xffd64e).setDepth(21);
    const number = this.add.text(x + 68, y, String(count), { fontSize: '20px', fontStyle: 'bold', color: '#28214c' }).setOrigin(0.5).setDepth(22);
    const hit = this.add.rectangle(x, y, 270, 76, 0xffffff, 0.001).setDepth(23).setInteractive({ useHandCursor: true });
    hit.on('pointerdown', callback);
    if (label === 'SHAKE') this.shakeCount = number;
    if (label === 'VACUUM') this.vacuumCount = number;
  }

  useShake() {
    if (this.shakes < 1 || this.paused) return;
    this.shakes -= 1;
    this.shakeCount.setText(String(this.shakes));
    this.planets.forEach((p) => p.setVelocity(Phaser.Math.Between(-8, 8), Phaser.Math.Between(-10, -3)));
  }

  useVacuum() {
    if (this.vacuums < 1 || this.paused) return;
    this.vacuums -= 1;
    this.vacuumCount.setText(String(this.vacuums));
    const candidates = [...this.planets.values()].filter((p) => p.active).sort((a, b) => a.level - b.level);
    candidates.slice(0, 3).forEach((p) => {
      this.planets.delete(p.body.id);
      this.tweens.add({ targets: p, alpha: 0, scale: 0, duration: 250, onComplete: () => p.destroy() });
    });
  }

  togglePause() {
    this.paused = !this.paused;
    if (this.paused) this.matter.world.pause();
    else this.matter.world.resume();
    if (this.pauseOverlay) {
      this.pauseOverlay.destroy(true);
      this.pauseOverlay = null;
      return;
    }
    const group = this.add.container(360, 640).setDepth(100);
    const shade = this.add.rectangle(0, 0, W, H, 0x050719, 0.78);
    const panel = this.add.rectangle(0, 0, 440, 260, 0x25235f, 1).setStrokeStyle(2, 0x8d7cff);
    const title = this.add.text(0, -55, 'PAUSED', { fontSize: '42px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5);
    const resume = this.add.text(0, 40, 'TAP TO RESUME', { fontSize: '24px', fontStyle: 'bold', color: '#ffe06a' }).setOrigin(0.5);
    group.add([shade, panel, title, resume]);
    shade.setInteractive().on('pointerdown', () => this.togglePause());
    this.pauseOverlay = group;
  }
}
