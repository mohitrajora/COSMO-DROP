import { GAME, PLANET_TIERS } from '../config.js';

/**
 * Merges are queued during Matter collision events and consumed only after the
 * physics engine has completed that step. Each planet can enter one merge pair
 * at a time, preventing multi-collision double-consumption.
 */
export default class MergeSystem {
  constructor(scene) {
    this.scene = scene;
    this.queue = [];
    this.queuedPairKeys = new Set();
    this.totalMerges = 0;
    this.totalSupernovas = 0;

    this.handleCollisionStart = (event) => this.enqueueContacts(event);
    // Matter can report an already-overlapping pair as active on the next
    // physics step (for example, a chain-reaction planet spawned post-step).
    this.handleCollisionActive = (event) => this.enqueueContacts(event);

    this.handleAfterUpdate = () => this.processAfterPhysicsStep();

    scene.matter.world.on('collisionstart', this.handleCollisionStart);
    scene.matter.world.on('collisionactive', this.handleCollisionActive);
    scene.matter.world.on('afterupdate', this.handleAfterUpdate);
  }

  enqueueContacts(event) {
    for (const pair of event.pairs ?? []) {
      this.enqueuePair(pair.bodyA, pair.bodyB);
    }
  }

  enqueuePair(bodyA, bodyB) {
    const a = this.scene.planets.get(bodyA?.id);
    const b = this.scene.planets.get(bodyB?.id);

    if (!a?.active || !b?.active || a === b) return false;
    if (a.level !== b.level || a.level < 0 || a.level >= PLANET_TIERS.length) return false;
    if (a.merging || b.merging || a.consumed || b.consumed) return false;

    const firstId = Math.min(bodyA.id, bodyB.id);
    const secondId = Math.max(bodyA.id, bodyB.id);
    const key = firstId + ':' + secondId;
    if (this.queuedPairKeys.has(key)) return false;

    // Reserve both planets immediately. Any other collision pair involving
    // either body in this same physics step is rejected.
    a.merging = true;
    b.merging = true;
    a.consumed = true;
    b.consumed = true;
    this.queuedPairKeys.add(key);
    this.queue.push({ a, b, key });
    return true;
  }

  processAfterPhysicsStep() {
    if (this.queue.length === 0) return;

    const batch = this.queue.splice(0, GAME.physics.maxMergesPerStep);

    for (const merge of batch) {
      this.queuedPairKeys.delete(merge.key);
      const { a, b } = merge;

      if (!a.active || !b.active || !a.body || !b.body) continue;
      if (this.scene.planets.get(a.body.id) !== a || this.scene.planets.get(b.body.id) !== b) continue;

      const level = a.level;
      const x = (a.x + b.x) * 0.5;
      const y = (a.y + b.y) * 0.5;
      const velocityX = (a.body.velocity.x + b.body.velocity.x) * 0.5;
      const velocityY = (a.body.velocity.y + b.body.velocity.y) * 0.5;

      this.scene.planets.delete(a.body.id);
      this.scene.planets.delete(b.body.id);
      a.destroy();
      b.destroy();

      if (level === PLANET_TIERS.length - 1) {
        this.totalSupernovas += 1;
        this.scene.onSupernova(x, y);
        continue;
      }

      const nextLevel = level + 1;
      const merged = this.scene.spawnPlanet(x, y, nextLevel, false, {
        x: velocityX,
        y: velocityY,
      });

      this.totalMerges += 1;
      this.scene.onPlanetMerged(x, y, nextLevel, merged);
    }
  }

  clear() {
    // Phaser may already have torn down the Matter world when SHUTDOWN fires
    // during restart/menu transitions. Cleanup must remain safe in that case.
    const world = this.scene?.matter?.world;
    world?.off?.('collisionstart', this.handleCollisionStart);
    world?.off?.('collisionactive', this.handleCollisionActive);
    world?.off?.('afterupdate', this.handleAfterUpdate);
    this.queue.length = 0;
    this.queuedPairKeys.clear();
  }

  get pendingCount() {
    return this.queue.length;
  }
}
