import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  // The production build loads the SDK from a static head script. Keep browser
  // tests deterministic and let each test install its own SDK mock when needed.
  await page.route('https://sdk.crazygames.com/crazygames-sdk-v3.js', (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }),
  );
});

test.setTimeout(40000);

async function gamePoint(canvas, x, y) {
  return canvas.evaluate((node, point) => {
    const rect = node.getBoundingClientRect();
    return {
      x: rect.left + (point.x / 720) * rect.width,
      y: rect.top + (point.y / 1280) * rect.height,
    };
  }, { x, y });
}

async function tapGamePoint(page, canvas, x, y) {
  const point = await gamePoint(canvas, x, y);
  await page.mouse.click(point.x, point.y);
}

async function enterGame(page, canvas, useTouch = false) {
  await page.goto('/?e2e=1');
  await expect(canvas).toBeVisible();
  const play = await gamePoint(canvas, 360, 810);
  if (useTouch) await page.touchscreen.tap(play.x, play.y);
  else await page.mouse.click(play.x, play.y);
  await expect.poll(
    () => page.evaluate(() => window.__COSMO_TEST__?.snapshot()?.ready),
    { timeout: 10000 },
  ).toBe(true);
}

async function installCrazyGamesStub(page, { muteAudio = false, initDelayMs = 0 } = {}) {
  await page.addInitScript((settings) => {
    const mock = {
      calls: [],
      ads: [],
      dataStore: {},
      settingsListener: null,
    };
    window.__CRAZY_GAMES_MOCK__ = mock;
    window.CrazyGames = {
      SDK: {
        environment: 'local',
        init: async () => {
          mock.calls.push('init');
          if (settings.initDelayMs > 0) {
            await new Promise((resolve) => window.setTimeout(resolve, settings.initDelayMs));
          }
          mock.calls.push('init:finished');
        },
        game: {
          settings: { muteAudio: Boolean(settings.muteAudio) },
          loadingStart: () => mock.calls.push('loadingStart'),
          loadingStop: () => mock.calls.push('loadingStop'),
          gameplayStart: () => mock.calls.push('gameplayStart'),
          gameplayStop: () => mock.calls.push('gameplayStop'),
          happytime: () => mock.calls.push('happytime'),
          addSettingsChangeListener: (listener) => { mock.settingsListener = listener; },
        },
        data: {
          getItem: (key) => Object.prototype.hasOwnProperty.call(mock.dataStore, key)
            ? mock.dataStore[key] : null,
          setItem: (key, value) => { mock.dataStore[key] = String(value); },
          removeItem: (key) => { delete mock.dataStore[key]; },
        },
        ad: {
          requestAd: (type, callbacks) => {
            mock.calls.push('ad:' + type);
            mock.ads.push({ type, callbacks });
          },
        },
      },
    };
  }, { muteAudio, initDelayMs });
}

async function enterCrazyGamesGame(page, canvas, settings = {}) {
  await installCrazyGamesStub(page, settings);
  await enterGame(page, canvas);
}


test('music can be toggled independently from SFX mute and audio suspends for ads', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');
  await page.goto('/?e2e=1');
  await expect(canvas).toBeVisible();

  let audio = await page.evaluate(() => window.__COSMO_TEST__.snapshot().audio);
  expect(audio.contextCreated).toBe(false);
  expect(audio.musicEnabled).toBe(false);

  await tapGamePoint(page, canvas, 545, 92);
  audio = await page.evaluate(() => window.__COSMO_TEST__.snapshot().audio);
  expect(audio.contextCreated).toBe(true);
  expect(audio.musicEnabled).toBe(true);
  expect(audio.musicActive).toBe(true);
  expect(audio.musicVoiceCount).toBe(4);

  await tapGamePoint(page, canvas, 640, 92);
  audio = await page.evaluate(() => window.__COSMO_TEST__.snapshot().audio);
  expect(audio.muted).toBe(true);
  expect(audio.musicEnabled).toBe(true);
  expect(audio.masterGain).toBe(0);

  await page.evaluate(() => window.__COSMO_TEST__.setAdPlaying(true));
  audio = await page.evaluate(() => window.__COSMO_TEST__.snapshot().audio);
  expect(audio.adPlaying).toBe(true);
  expect(audio.environmentPaused).toBe(true);

  await page.evaluate(() => window.__COSMO_TEST__.setAdPlaying(false));
  await tapGamePoint(page, canvas, 640, 92);
  audio = await page.evaluate(() => window.__COSMO_TEST__.snapshot().audio);
  expect(audio.muted).toBe(false);
  expect(audio.musicEnabled).toBe(true);

  await tapGamePoint(page, canvas, 545, 92);
  audio = await page.evaluate(() => window.__COSMO_TEST__.snapshot().audio);
  expect(audio.musicEnabled).toBe(false);
  expect(audio.musicActive).toBe(false);
  expect(pageErrors).toEqual([]);
});

test('clean run, current/next queue, mouse drag, gravity and keyboard work', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  const initial = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(initial.planetCount).toBe(0);
  expect(initial.score).toBe(0);
  expect(initial.currentLevel).not.toBe(initial.nextLevel);

  // A tap drops the current planet; the previous NEXT becomes the dropper.
  const tap = await gamePoint(canvas, 360, 390);
  await page.mouse.click(tap.x, tap.y);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().planetCount)).toBe(1);
  const afterTap = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(afterTap.currentLevel).toBe(initial.nextLevel);
  expect(afterTap.currentLevel).not.toBe(afterTap.nextLevel);
  expect(afterTap.audio.eventCounts.dropWhoosh).toBe(1);
  expect(afterTap.audio.contextCreated).toBe(true);

  await page.waitForTimeout(250);
  const afterFall = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(afterFall.firstPlanetY).toBeGreaterThan(330);

  await page.waitForTimeout(350);
  const start = await gamePoint(canvas, 240, 380);
  const end = await gamePoint(canvas, 510, 560);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().planetCount)).toBe(2);
  const afterDrag = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(afterDrag.lastPlanetX).toBeGreaterThan(480);

  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().dropping)).toBe(false);
  const beforeKeys = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Space');
  const afterKeys = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().planetCount)).toBe(3);
  expect(pageErrors).toEqual([]);
});

test('pause freezes physics and resumes; sound button toggles real audio state', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);
  await tapGamePoint(page, canvas, 360, 390);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().planetCount)).toBe(1);
  await page.waitForTimeout(120);

  await tapGamePoint(page, canvas, 58, 54);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().paused)).toBe(true);
  const pausedAt = await page.evaluate(() => window.__COSMO_TEST__.snapshot().firstPlanetY);
  await page.waitForTimeout(350);
  const stillPausedAt = await page.evaluate(() => window.__COSMO_TEST__.snapshot().firstPlanetY);
  expect(Math.abs(stillPausedAt - pausedAt)).toBeLessThan(1);

  // Resume is an explicit control; tapping elsewhere no longer dismisses pause.
  await tapGamePoint(page, canvas, 360, 592);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().paused)).toBe(false);
  await page.waitForTimeout(250);
  const resumedAt = await page.evaluate(() => window.__COSMO_TEST__.snapshot().firstPlanetY);
  expect(resumedAt).toBeGreaterThan(stillPausedAt);

  await tapGamePoint(page, canvas, 662, 54);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().muted)).toBe(true);
  await tapGamePoint(page, canvas, 662, 54);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().muted)).toBe(false);
  const audio = await page.evaluate(() => window.__COSMO_TEST__.snapshot().audio);
  expect(audio.contextCreated).toBe(true);
  expect(audio.eventCounts.uiClick).toBeGreaterThan(0);
  expect(pageErrors).toEqual([]);
});

test('Escape is left to the portal while P pauses and resumes gameplay', async ({ page }) => {
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  await page.evaluate(() => {
    window.__escapeDefaultPrevented = null;
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Escape') window.__escapeDefaultPrevented = event.defaultPrevented;
    }, { once: true });
  });
  await page.keyboard.press('Escape');
  let state = await page.evaluate(() => ({
    paused: window.__COSMO_TEST__.snapshot().paused,
    defaultPrevented: window.__escapeDefaultPrevented,
  }));
  expect(state.paused).toBe(false);
  expect(state.defaultPrevented).toBe(false);

  await page.keyboard.press('P');
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().paused)).toBe(true);
  await page.evaluate(() => {
    window.__escapeDefaultPrevented = null;
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Escape') window.__escapeDefaultPrevented = event.defaultPrevented;
    }, { once: true });
  });
  await page.keyboard.press('Escape');
  state = await page.evaluate(() => ({
    paused: window.__COSMO_TEST__.snapshot().paused,
    defaultPrevented: window.__escapeDefaultPrevented,
  }));
  expect(state.paused).toBe(true);
  expect(state.defaultPrevented).toBe(false);

  await page.keyboard.press('P');
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().paused)).toBe(false);
});

test('Cosmic Events start on schedule, pause cleanly and restore normal gravity', async ({ page }) => {
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);
  const started = await page.evaluate(() => window.__COSMO_TEST__.advanceCosmicEventClock(15000));
  expect(started.type).toBe('lowGravity');
  expect(started.gravityY).toBeCloseTo(0.58, 2);
  expect(started.remainingMs).toBe(7000);
  await page.keyboard.press('P');
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().paused)).toBe(true);
  const pausedRemaining = await page.evaluate(() => window.__COSMO_TEST__.snapshot().cosmicEvent.remainingMs);
  await page.waitForTimeout(300);
  const stillPausedRemaining = await page.evaluate(() => window.__COSMO_TEST__.snapshot().cosmicEvent.remainingMs);
  expect(stillPausedRemaining).toBe(pausedRemaining);
  await page.keyboard.press('P');
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().paused)).toBe(false);
  const ended = await page.evaluate(() => window.__COSMO_TEST__.advanceCosmicEventClock(7001));
  expect(ended.type).toBe(null);
  expect(ended.gravityY).toBe(1);
  const surge = await page.evaluate(() => {
    const ok = window.__COSMO_TEST__.triggerCosmicEvent('gravitySurge');
    return { ok, event: window.__COSMO_TEST__.snapshot().cosmicEvent };
  });
  expect(surge.ok).toBe(true);
  expect(surge.event.type).toBe('gravitySurge');
  expect(surge.event.gravityY).toBeCloseTo(1.3, 2);
  const surgeEnded = await page.evaluate(() => window.__COSMO_TEST__.advanceCosmicEventClock(7001));
  expect(surgeEnded.type).toBe(null);
  expect(surgeEnded.gravityY).toBe(1);
});

test('Solar Wind nudges moving planets and alternates direction', async ({ page }) => {
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);
  const result = await page.evaluate(() => {
    const ok = window.__COSMO_TEST__.triggerCosmicEvent('solarWind');
    const applied = window.__COSMO_TEST__.applyCosmicWindToTestPlanet();
    return { ok, ...applied };
  });
  expect(result.ok).toBe(true);
  expect(result.event.type).toBe('solarWind');
  expect(result.event.direction).toBe(1);
  expect(result.event.gravityY).toBe(1);
  expect(result.velocityX).toBeGreaterThan(0);
  const ended = await page.evaluate(() => window.__COSMO_TEST__.advanceCosmicEventClock(7001));
  expect(ended.type).toBe(null);
  const nextWind = await page.evaluate(() => {
    const ok = window.__COSMO_TEST__.triggerCosmicEvent('solarWind');
    return { ok, event: window.__COSMO_TEST__.snapshot().cosmicEvent };
  });
  expect(nextWind.ok).toBe(true);
  expect(nextWind.event.direction).toBe(-1);
});
test('shake launches resting planets and does not consume charge when empty', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  await tapGamePoint(page, canvas, 205, 1180);
  const emptyUse = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(emptyUse.shakes).toBe(1);

  await tapGamePoint(page, canvas, 360, 390);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().planetCount)).toBe(1);
  await page.waitForTimeout(900);

  await tapGamePoint(page, canvas, 205, 1180);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().shakes)).toBe(0);
  const shaken = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(shaken.lastShakeAt).toBeGreaterThan(0);
  expect(shaken.audio.eventCounts.powerUpShake).toBe(1);
  expect(Math.hypot(shaken.firstVelocityX, shaken.firstVelocityY)).toBeGreaterThan(1);
  expect(pageErrors).toEqual([]);
});

test('matching planets merge, score increases and best score is saved', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  await page.evaluate(() => window.__COSMO_TEST__.spawnMatchingPair());
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().planetCount), { timeout: 10000 }).toBe(1);
  const afterMerge = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(afterMerge.score).toBeGreaterThan(0);
  expect(afterMerge.audio.eventCounts.mergePop).toBe(1);
  expect(afterMerge.best).toBeGreaterThanOrEqual(afterMerge.score);
  expect(await page.evaluate(() => Number(localStorage.getItem('cosmo-best') || 0))).toBeGreaterThan(0);
  const saved = JSON.parse(await page.evaluate(() => localStorage.getItem('cosmo-save-v1')));
  expect(saved.bestScore).toBeGreaterThanOrEqual(afterMerge.score);
  expect(pageErrors).toEqual([]);
});


test('lower HUD shelf and evolution controls stay above the largest planet artwork', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  await page.evaluate(() => window.__COSMO_TEST__.spawnLargestPlanet());
  const state = await page.evaluate(() => window.__COSMO_TEST__.snapshot());

  expect(state.planetCount).toBe(1);
  expect(state.planetLevels).toEqual([10]);
  expect(state.planetDepths.every((depth) => depth < state.hudShelfDepth)).toBe(true);
  expect(state.hudShelfDepth).toBeGreaterThan(7);
  expect(state.hudShelfTop).toBe(1034);
  expect(state.evolutionTitleDepth).toBeGreaterThan(state.hudShelfDepth);
  expect(state.evolutionIconDepth).toBeGreaterThan(state.hudShelfDepth);
  expect(state.evolutionNameDepth).toBeGreaterThan(state.hudShelfDepth);
  expect(state.instructionDepth).toBeGreaterThan(state.hudShelfDepth);
  expect(state.evolutionIconSizes).toHaveLength(state.tierCount);
  expect(state.evolutionIconSizes.every(({ width, height }) => width <= 38 && height <= 38)).toBe(true);
  expect(state.floorBodyStatic).toBe(true);
  expect(state.floorBodyTop).toBeLessThan(state.hudShelfTop);
  expect(pageErrors).toEqual([]);
});

test('large planets settle on the solid floor and stay above the HUD shelf', async ({ page }) => {
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);
  await page.evaluate(() => window.__COSMO_TEST__.spawnFloorTestPlanet());

  await expect.poll(
    () => page.evaluate(() => window.__COSMO_TEST__.snapshot().floorContactCount),
    { timeout: 18000, intervals: [100, 250, 500] },
  ).toBe(1);

  const state = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(state.planetCount).toBe(1);
  expect(state.floorBodyStatic).toBe(true);
  expect(state.planetBodyBottoms[0]).toBeLessThanOrEqual(state.floorBodyTop + 3);
  expect(state.planetBodyBottoms[0]).toBeLessThan(state.hudShelfTop);
  expect(state.floorContactCount).toBe(1);
  expect(state.audio.eventCounts.floorThud).toBe(1);
  expect(state.juice.dustPuffs).toBe(1);
  expect(state.juice.dustParticlesEmitted).toBeGreaterThan(0);
});

test('spawn pop and idle breathing are visual-only and preserve Matter collision size', async ({ page }) => {
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);
  await page.evaluate(() => window.__COSMO_TEST__.spawnLargestPlanet());

  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().planetVisualCount)).toBe(1);
  await page.waitForTimeout(320);
  let state = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(state.planetVisualCount).toBe(1);
  expect(state.planetVisualScales[0].bodyVisible).toBe(false);
  expect(state.planetVisualScales[0].bodyScaleX).toBe(1);
  expect(state.planetVisualScales[0].bodyScaleY).toBe(1);
  expect(state.planetVisualScales[0].radius).toBe(125);
  expect(state.planetVisualScales[0].x).toBeCloseTo(1, 1);
  expect(state.juice.particlePoolSize).toBe(128);
  expect(state.juice.floatingTextPoolSize).toBe(32);

  const resting = await page.evaluate(() => window.__COSMO_TEST__.forcePlanetResting());
  expect(resting.visualScaleX).not.toBe(1);
  expect(resting.bodyScaleX).toBe(1);
  expect(resting.bodyScaleY).toBe(1);
  expect(resting.radius).toBe(125);
});

test('merges emit pooled particles, ring flashes and reuse floating text objects', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);
  await page.evaluate(() => window.__COSMO_TEST__.spawnMatchingTierPair(1));
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().mergeCount)).toBe(1);

  const state = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(state.juice.particlesEmitted).toBeGreaterThan(0);
  expect(state.juice.particlePoolSize).toBe(128);
  expect(state.juice.ringsEmitted).toBeGreaterThan(0);
  expect(state.juice.ringPoolSize).toBe(16);
  expect(state.juice.floatingTextsShown).toBeGreaterThan(0);
  expect(state.juice.floatingTextPoolSize).toBe(32);
  expect(state.planetVisualCount).toBe(1);
  expect(state.planetVisualScales[0].bodyScaleX).toBe(1);
  expect(state.planetVisualScales[0].bodyScaleY).toBe(1);
  expect(pageErrors).toEqual([]);
});

test('tier 7+ merges warp the star field and use camera punch without resizing bodies', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);
  await page.evaluate(() => window.__COSMO_TEST__.spawnMatchingTierPair(6));
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().mergeCount)).toBe(1);

  const state = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(state.starCount).toBeGreaterThan(100);
  expect(state.starWarpActive).toBe(true);
  expect(state.juice.particlesEmitted).toBeGreaterThan(0);
  expect(state.planetVisualScales[0].bodyScaleX).toBe(1);
  expect(state.planetVisualScales[0].bodyScaleY).toBe(1);
  expect(pageErrors).toEqual([]);
});

test('tier points, 1.2-second combo window and x5 multiplier cap are exact', async ({ page }) => {
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  const result = await page.evaluate(() =>
    window.__COSMO_TEST__.simulateScoreSequence(1, [0, 100, 200, 300, 400, 500], 1701),
  );
  const awards = result.awards;
  expect(awards.map((award) => award.multiplier)).toEqual([1, 2, 3, 4, 5, 5]);
  expect(awards.map((award) => award.points)).toEqual([3, 6, 9, 12, 15, 15]);
  expect(awards.at(-1).score).toBe(60);
  expect(awards.at(-1).best).toBe(60);
  expect(result.reset).toBe(true);
  expect(result.afterReset.multiplier).toBe(1);
  expect(result.afterReset.points).toBe(3);
});

test('score HUD counts up and the evolution strip advances with merged tiers', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  await page.evaluate(() => window.__COSMO_TEST__.spawnParallelPairs());
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().mergeCount)).toBe(2);
  const duringCountUp = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(duringCountUp.score).toBe(9);
  expect(duringCountUp.combo).toBe(2);
  expect(duringCountUp.comboDisplay).toContain('2');
  expect(duringCountUp.highestTierReached).toBe(1);
  expect(duringCountUp.evolutionName).toBe('ASTEROID');

  await expect.poll(
    () => page.evaluate(() => window.__COSMO_TEST__.snapshot().displayedScore),
    { timeout: 2000 },
  ).toBe(9);
  const finalHud = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(finalHud.scoreDisplayText).toBe('9');
  expect(pageErrors).toEqual([]);
});

test('save data keeps best score, mute, music preference and tutorial-seen flag', async ({ page }) => {
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  let saved = await page.evaluate(() => window.__COSMO_TEST__.snapshot().saved);
  expect(saved.tutorialSeen).toBe(true);
  expect(saved.bestScore).toBe(0);
  expect(saved.bestTier).toBe(0);
  expect((await page.evaluate(() => window.__COSMO_TEST__.snapshot())).firstRunHintVisible).toBe(true);
  expect(saved.muted).toBe(false);
  expect(saved.musicEnabled).toBe(false);

  await tapGamePoint(page, canvas, 662, 54);
  saved = JSON.parse(await page.evaluate(() => localStorage.getItem('cosmo-save-v1')));
  expect(saved.muted).toBe(true);

  await page.evaluate(() => window.__COSMO_TEST__.setMusicEnabled(true));
  saved = JSON.parse(await page.evaluate(() => localStorage.getItem('cosmo-save-v1')));
  expect(saved.musicEnabled).toBe(true);
  expect(saved.muted).toBe(true);

  await enterGame(page, canvas);
  saved = await page.evaluate(() => window.__COSMO_TEST__.snapshot().saved);
  expect(saved.muted).toBe(true);
  expect(saved.musicEnabled).toBe(true);
  expect(saved.tutorialSeen).toBe(true);
  expect((await page.evaluate(() => window.__COSMO_TEST__.snapshot())).firstRunHintVisible).toBe(false);
});

test('spawn weights ramp with score and best planet milestone persists', async ({ page }) => {
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  let state = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(state.spawnTierWeights).toEqual([34, 28, 20, 12, 6]);

  await page.evaluate(() => window.__COSMO_TEST__.awardTestPoints(5000));
  state = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(state.spawnTierWeights).toEqual([24, 24, 22, 18, 12]);

  await page.evaluate(() => window.__COSMO_TEST__.spawnMatchingTierPair(5));
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().highestTierReached)).toBe(6);
  const saved = JSON.parse(await page.evaluate(() => localStorage.getItem('cosmo-save-v1')));
  expect(saved.bestTier).toBe(6);

  await page.reload();
  await expect.poll(() => page.evaluate(
    () => window.__COSMO_TEST__?.snapshot()?.activeSceneKeys?.includes('MenuScene'),
  )).toBe(true);
  const menuState = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(menuState.menuBestPlanetText).toContain('SATURN');
  expect(menuState.menuNextGoalText).toContain('SUN');
  expect(menuState.saved.bestTier).toBe(6);
});

test('all 11 procedural planet tier textures are generated with the requested progression', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  const state = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(state.tierCount).toBe(11);
  expect(state.textureCount).toBe(11);
  expect(state.tiers.map((tier) => tier.name)).toEqual([
    'Stardust', 'Asteroid', 'Moon', 'Mars', 'Earth', 'Neptune',
    'Saturn', 'Jupiter', 'Sun', 'Neutron Star', 'Black Hole',
  ]);
  expect(state.tiers.map((tier) => tier.radius)).toEqual([
    14, 20, 28, 36, 45, 56, 68, 82, 96, 110, 125,
  ]);
  expect(pageErrors).toEqual([]);
});

test('merge queue processes two separate pairs after one physics step without double-merging', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  await page.evaluate(() => window.__COSMO_TEST__.spawnParallelPairs());
  await expect.poll(
    () => page.evaluate(() => window.__COSMO_TEST__.snapshot().planetCount),
    { timeout: 10000 },
  ).toBe(2);

  const state = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(state.planetLevels).toEqual([1, 1]);
  expect(state.mergeCount).toBe(2);
  expect(state.pendingMerges).toBe(0);
  expect(state.score).toBe(9);
  // Score 9 confirms the second simultaneous merge received the x2 combo multiplier.
  // The live combo counter may already expire before a slow CI runner snapshots it.
  expect(pageErrors).toEqual([]);
});

test('a newly merged planet can trigger a chain reaction on the following physics step', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push({ message: error.message, stack: error.stack }));
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  await page.evaluate(() => window.__COSMO_TEST__.spawnChainReaction());
  await expect.poll(
    () => page.evaluate(() => window.__COSMO_TEST__.snapshot().planetCount),
    { timeout: 10000 },
  ).toBe(1);

  const state = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(state.planetLevels).toEqual([2]);
  expect(state.mergeCount).toBe(2);
  expect(state.score).toBe(15);
  expect(state.combo).toBe(2);
  expect(state.audio.eventCounts.comboChime).toBeGreaterThan(0);
  expect(pageErrors).toEqual([]);
});

test('two Black Holes are consumed by a Supernova and award 500 points', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  await page.evaluate(() => window.__COSMO_TEST__.spawnSupernovaPair());
  await expect.poll(
    () => page.evaluate(() => window.__COSMO_TEST__.snapshot().supernovaCount),
    { timeout: 10000 },
  ).toBe(1);

  const state = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(state.planetCount).toBe(0);
  expect(state.hitStopTriggered).toBe(1);
  expect(state.hitStopDurationMs).toBe(60);
  expect(state.audio.eventCounts.supernovaBoom).toBe(1);
  expect(state.mergeCount).toBe(0);
  expect(state.score).toBe(500);
  expect(state.best).toBeGreaterThanOrEqual(500);
  expect(pageErrors).toEqual([]);
});

test('rapid real mouse clicks and queued bursts do not stall the frame loop', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  // Real browser mouse clicks, deliberately issued back-to-back.
  const points = await Promise.all([
    gamePoint(canvas, 220, 390),
    gamePoint(canvas, 360, 390),
    gamePoint(canvas, 500, 390),
  ]);
  const ticksBeforeClicks = await page.evaluate(() => window.__COSMO_TEST__.snapshot().updateTicks);
  for (const point of points) {
    await page.mouse.click(point.x, point.y, { delay: 1 });
  }
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().planetCount), { timeout: 5000 }).toBe(3);
  const afterClicks = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(afterClicks.updateTicks).toBeGreaterThan(ticksBeforeClicks);

  // Restart cleanly and stress the queue with three calls in one JS turn.
  await enterGame(page, canvas);
  const burst = await page.evaluate(() => window.__COSMO_TEST__.burstDrops([200, 360, 520], 10, 9));
  expect(burst.planetCount).toBe(1);
  expect(burst.pendingDrops).toBe(2);

  const ticksBeforeDrain = await page.evaluate(() => window.__COSMO_TEST__.snapshot().updateTicks);
  await expect.poll(
    () => page.evaluate(() => window.__COSMO_TEST__.snapshot().planetCount),
    { timeout: 5000 },
  ).toBe(3);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().pendingDrops)).toBe(0);

  const afterDrain = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(afterDrain.planetXs).toHaveLength(3);
  expect(afterDrain.updateTicks).toBeGreaterThan(ticksBeforeDrain);
  expect(pageErrors).toEqual([]);
});


test('danger line gives a 1.5-second fresh-drop grace then requires 2.5 seconds of continuous overflow', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  await page.evaluate(() => window.__COSMO_TEST__.spawnOverflowPlanet());

  let state = await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(1499));
  expect(state.gameOver).toBe(false);
  expect(state.dangerWarningActive).toBe(false);
  expect(state.overflowingPlanetCount).toBe(0);

  state = await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(1));
  expect(state.gameOver).toBe(false);
  expect(state.dangerWarningActive).toBe(false);
  expect(state.overflowingPlanetCount).toBe(1);
  expect(state.longestOverflowMs).toBe(0);
  expect(state.gameOverOverlayVisible).toBe(false);
  expect(await page.evaluate(() => window.__COSMO_TEST__.snapshot().dangerWarningTextVisible)).toBe(false);

  await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(999));
  state = await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(1));
  expect(state.dangerWarningActive).toBe(true);
  expect(state.longestOverflowMs).toBe(1000);
  const firstPulse = await page.evaluate(() => window.__COSMO_TEST__.snapshot().dangerGraphicsAlpha);
  const firstBallAlpha = await page.evaluate(() => window.__COSMO_TEST__.snapshot().planetAlphas[0]);
  await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(180));
  const nextPulse = await page.evaluate(() => window.__COSMO_TEST__.snapshot().dangerGraphicsAlpha);
  const nextBallAlpha = await page.evaluate(() => window.__COSMO_TEST__.snapshot().planetAlphas[0]);
  expect(nextPulse).not.toBeCloseTo(firstPulse, 2);
  expect(nextBallAlpha).not.toBe(firstBallAlpha);
  expect(await page.evaluate(() => window.__COSMO_TEST__.snapshot().dangerWarningTextVisible)).toBe(true);

  state = await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(1319));
  expect(state.gameOver).toBe(false);
  expect(state.longestOverflowMs).toBe(2499);

  state = await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(1));
  expect(state.gameOver).toBe(true);
  expect(state.gameOverOverlayVisible).toBe(true);
  const audioAfterGameOver = await page.evaluate(() => window.__COSMO_TEST__.snapshot().audio);
  expect(audioAfterGameOver.eventCounts.gameOver).toBe(1);
  expect(pageErrors).toEqual([]);
});

test('pause freezes the overflow timer and resuming continues the same warning', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  await page.evaluate(() => window.__COSMO_TEST__.spawnOverflowPlanet());
  // Let the grace period elapse first so the overflow timer can start at 0.
  await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(1500));
  await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(1000));
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().dangerWarningActive)).toBe(true);

  await tapGamePoint(page, canvas, 58, 54);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().paused)).toBe(true);
  const duringPause = await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(3500));
  expect(duringPause.gameOver).toBe(false);
  expect(duringPause.longestOverflowMs).toBe(1000);

  await tapGamePoint(page, canvas, 360, 592);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().paused)).toBe(false);
  const beforeThreshold = await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(1499));
  expect(beforeThreshold.gameOver).toBe(false);
  const threshold = await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(1));
  expect(threshold.gameOver).toBe(true);
  expect(pageErrors).toEqual([]);
});

test('fast balls do not count as overflow and continuous slow overflow resets after a speed burst', async ({ page }) => {
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);
  await page.evaluate(() => window.__COSMO_TEST__.spawnOverflowPlanet());

  await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(1500));
  await page.evaluate(() => window.__COSMO_TEST__.setOverflowPlanetSpeed(4));
  let state = await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(400));
  expect(state.gameOver).toBe(false);
  expect(state.longestOverflowMs).toBe(400);

  await page.evaluate(() => window.__COSMO_TEST__.setOverflowPlanetSpeed(6));
  state = await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(800));
  expect(state.gameOver).toBe(false);
  expect(state.overflowingPlanetCount).toBe(0);
  expect(state.longestOverflowMs).toBe(0);

  await page.evaluate(() => window.__COSMO_TEST__.setOverflowPlanetSpeed(0));
  await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(0));
  state = await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(600));
  expect(state.gameOver).toBe(false);
  expect(state.longestOverflowMs).toBe(600);
  expect(state.dangerWarningActive).toBe(false);

  await page.evaluate(() => window.__COSMO_TEST__.setOverflowPlanetSpeed(6));
  state = await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(1));
  expect(state.longestOverflowMs).toBe(0);
  expect(state.dangerWarningActive).toBe(false);

  await page.evaluate(() => window.__COSMO_TEST__.setOverflowPlanetSpeed(0));
  await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(0));
  state = await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(2499));
  expect(state.gameOver).toBe(false);
  expect(state.longestOverflowMs).toBe(2499);
  state = await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(1));
  expect(state.gameOver).toBe(true);
});

test('pause overlay has explicit Resume, Restart and Menu actions', async ({ page }) => {
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);
  await page.evaluate(() => window.__COSMO_TEST__.spawnLargestPlanet());

  await tapGamePoint(page, canvas, 58, 54);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().pauseOverlayVisible)).toBe(true);
  await tapGamePoint(page, canvas, 360, 688);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().ready)).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().paused)).toBe(false);
  expect((await page.evaluate(() => window.__COSMO_TEST__.snapshot())).planetCount).toBe(0);

  await tapGamePoint(page, canvas, 58, 54);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().pauseOverlayVisible)).toBe(true);
  await tapGamePoint(page, canvas, 360, 784);
  await expect.poll(
    () => page.evaluate(() => window.__COSMO_TEST__.snapshot().activeSceneKeys.includes('MenuScene')),
  ).toBe(true);
  const scenes = await page.evaluate(() => window.__COSMO_TEST__.snapshot().activeSceneKeys);
  expect(scenes).toContain('MenuScene');
  expect(scenes).not.toContain('GameScene');
});

test('Game Over shows NEW BEST when the run beats the saved record', async ({ page }) => {
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);
  await page.evaluate(() => window.__COSMO_TEST__.awardTestPoints(25));
  await page.evaluate(() => window.__COSMO_TEST__.spawnOverflowPlanet());
  await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(1500));
  await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(2500));

  const state = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(state.gameOver).toBe(true);
  expect(state.newBestThisRun).toBe(true);
  expect(state.newBestBadgeVisible).toBe(true);
  expect(state.best).toBe(25);
});

test('Game Over Play Again restarts a clean run and preserves the saved best score', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cosmo-best', '1234'));
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  await page.evaluate(() => window.__COSMO_TEST__.spawnOverflowPlanet());
  await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(1500));
  await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(2500));
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().gameOver)).toBe(true);

  await tapGamePoint(page, canvas, 230, 810);
  // The tap may immediately restart the scene, which resets diagnostic tap state.
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().gameOver)).toBe(false);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().ready)).toBe(true);

  const restarted = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(restarted.planetCount).toBe(0);
  expect(restarted.score).toBe(0);
  expect(restarted.best).toBe(1234);
  expect(restarted.shakes).toBe(1);
  expect(restarted.vacuums).toBe(1);
  expect(restarted.activeSceneKeys).toContain('GameScene');

  // The new Matter world and pointer controls must be live after restarting.
  await tapGamePoint(page, canvas, 360, 390);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().planetCount)).toBe(1);
  expect(pageErrors).toEqual([]);
});

test('Game Over Main Menu button returns to the menu scene', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  await page.evaluate(() => window.__COSMO_TEST__.spawnOverflowPlanet());
  await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(1500));
  await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(2500));
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().gameOver)).toBe(true);

  await tapGamePoint(page, canvas, 490, 810);
  const menuTapState = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(menuTapState.lastGameOverTap).not.toBeNull();
  await expect.poll(
    () => page.evaluate(() => window.__COSMO_TEST__.snapshot().activeSceneKeys.includes('MenuScene')),
  ).toBe(true);
  const activeScenes = await page.evaluate(() => window.__COSMO_TEST__.snapshot().activeSceneKeys);
  expect(activeScenes).toContain('MenuScene');
  expect(activeScenes).not.toContain('GameScene');
  expect(pageErrors).toEqual([]);
});

test('touch tap creates a planet on a phone-sized viewport', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');

  await enterGame(page, canvas, true);
  const tap = await gamePoint(canvas, 360, 390);
  await page.touchscreen.tap(tap.x, tap.y);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().planetCount)).toBe(1);

  expect(pageErrors).toEqual([]);
  await context.close();
});

test('power-up rewards arrive at every 2,000-point threshold and never exceed three charges', async ({ page }) => {
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  let powerUps = await page.evaluate(() => window.__COSMO_TEST__.snapshot().powerUps);
  expect(powerUps.shakes).toBe(1);
  expect(powerUps.vacuums).toBe(1);
  expect(powerUps.nextRewardAt).toBe(2000);
  expect(powerUps.rewardsEarned).toBe(0);

  await page.evaluate(() => window.__COSMO_TEST__.awardTestPoints(1999));
  powerUps = await page.evaluate(() => window.__COSMO_TEST__.snapshot().powerUps);
  expect(powerUps.rewardsEarned).toBe(0);
  expect(powerUps.shakes + powerUps.vacuums).toBe(2);

  await page.evaluate(() => window.__COSMO_TEST__.awardTestPoints(1));
  powerUps = await page.evaluate(() => window.__COSMO_TEST__.snapshot().powerUps);
  expect(powerUps.rewardsEarned).toBe(1);
  expect(powerUps.shakes + powerUps.vacuums).toBe(3);
  expect(powerUps.nextRewardAt).toBe(4000);

  await page.evaluate(() => window.__COSMO_TEST__.awardTestPoints(4000));
  powerUps = await page.evaluate(() => window.__COSMO_TEST__.snapshot().powerUps);
  expect(powerUps.rewardsEarned).toBe(3);
  expect(powerUps.shakes + powerUps.vacuums).toBe(5);
  expect(powerUps.shakes).toBeLessThanOrEqual(3);
  expect(powerUps.vacuums).toBeLessThanOrEqual(3);
  expect(powerUps.nextRewardAt).toBe(8000);

  await page.evaluate(() => window.__COSMO_TEST__.setPowerUpCharges(3, 3));
  await page.evaluate(() => window.__COSMO_TEST__.awardTestPoints(2000));
  powerUps = await page.evaluate(() => window.__COSMO_TEST__.snapshot().powerUps);
  expect(powerUps.shakes).toBe(3);
  expect(powerUps.vacuums).toBe(3);
  expect(powerUps.rewardsEarned).toBe(3);
  expect(powerUps.nextRewardAt).toBe(10000);
  expect(powerUps.buttons.shake.disabled).toBe(false);
  expect(powerUps.buttons.vacuum.disabled).toBe(false);
});

test('VACUUM removes every Tier 1 and Tier 2 planet using the 2 keyboard shortcut', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  await page.evaluate(() => window.__COSMO_TEST__.spawnPowerUpTestPlanets());
  await canvas.evaluate((element) => element.focus());
  await page.keyboard.press('2');

  await expect.poll(
    () => page.evaluate(() => window.__COSMO_TEST__.snapshot().planetCount),
  ).toBe(2);
  await page.waitForTimeout(380);

  const state = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(state.planetLevels.sort()).toEqual([2, 3]);
  expect(state.score).toBe(0);
  expect(state.powerUps.vacuums).toBe(0);
  expect(state.powerUps.buttons.vacuum.disabled).toBe(true);
  expect(state.powerUps.buttons.vacuum.alpha).toBeLessThan(1);
  expect(pageErrors).toEqual([]);
});

test('SHAKE uses the 1 keyboard shortcut and empty power-up buttons are visibly disabled', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  await page.evaluate(() => window.__COSMO_TEST__.spawnPowerUpTestPlanets());
  await canvas.evaluate((element) => element.focus());
  await page.keyboard.press('1');

  let powerUps = await page.evaluate(() => window.__COSMO_TEST__.snapshot().powerUps);
  expect(powerUps.shakes).toBe(0);
  expect(powerUps.buttons.shake.disabled).toBe(true);
  expect(powerUps.buttons.shake.alpha).toBeLessThan(1);

  await page.keyboard.press('1');
  powerUps = await page.evaluate(() => window.__COSMO_TEST__.snapshot().powerUps);
  expect(powerUps.shakes).toBe(0);
  expect(pageErrors).toEqual([]);
});


test('gameplay starts before a slow CrazyGames SDK initialization completes', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await installCrazyGamesStub(page, { initDelayMs: 2200 });

  const canvas = page.locator('canvas');
  const navigationStartedAt = Date.now();
  await page.goto('/?e2e=1');
  await expect(canvas).toBeVisible();
  await expect.poll(
    () => page.evaluate(() => window.__COSMO_TEST__?.snapshot()?.activeSceneKeys?.includes('MenuScene')),
  ).toBe(true);

  expect(Date.now() - navigationStartedAt).toBeLessThan(1800);
  expect(await page.evaluate(
    () => window.__CRAZY_GAMES_MOCK__.calls.includes('init:finished'),
  )).toBe(false);

  await tapGamePoint(page, canvas, 360, 810);
  await expect.poll(
    () => page.evaluate(() => window.__COSMO_TEST__?.snapshot()?.ready),
    { timeout: 10000 },
  ).toBe(true);
  await page.evaluate(() => window.__COSMO_TEST__.awardTestPoints(10));

  await expect.poll(
    () => page.evaluate(() => window.__CRAZY_GAMES_MOCK__.calls.includes('init:finished')),
    { timeout: 5000 },
  ).toBe(true);
  await expect.poll(
    () => page.evaluate(() => window.__CRAZY_GAMES_MOCK__.calls.includes('gameplayStart')),
  ).toBe(true);

  const state = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  const calls = await page.evaluate(() => window.__CRAZY_GAMES_MOCK__.calls);
  const saved = JSON.parse(await page.evaluate(
    () => window.__CRAZY_GAMES_MOCK__.dataStore['cosmo-save-v1'],
  ));
  expect(state.crazyGames.ready).toBe(true);
  expect(state.crazyGames.gameplayActive).toBe(true);
  expect(calls.indexOf('loadingStart')).toBeGreaterThanOrEqual(0);
  expect(calls.indexOf('loadingStop')).toBeGreaterThan(calls.indexOf('loadingStart'));
  expect(saved.bestScore).toBeGreaterThanOrEqual(10);
  expect(pageErrors).toEqual([]);
});

test('CrazyGames SDK initializes, reports lifecycle events, saves through Data Module and enforces portal mute', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');
  await enterCrazyGamesGame(page, canvas);

  let state = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(state.crazyGames.ready).toBe(true);
  expect(state.crazyGames.environment).toBe('local');
  expect(state.crazyGames.loadingStarted).toBe(true);
  expect(state.crazyGames.loadingStopped).toBe(true);
  expect(state.crazyGames.gameplayActive).toBe(true);

  await page.evaluate(() => window.__COSMO_TEST__.awardTestPoints(10));
  const saved = await page.evaluate(() => JSON.parse(
    window.__CRAZY_GAMES_MOCK__.dataStore['cosmo-save-v1'],
  ));
  expect(saved.bestScore).toBe(10);
  expect(await page.evaluate(() => window.__CRAZY_GAMES_MOCK__.calls.filter((item) => item === 'happytime').length)).toBe(1);

  await page.evaluate(() => window.__COSMO_TEST__.notifySDKMute(true));
  state = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(state.audio.platformMuted).toBe(true);
  expect(state.audio.effectiveMuted).toBe(true);
  expect(state.audio.masterGain).toBe(0);

  await page.evaluate(() => window.__COSMO_TEST__.notifySDKMute(false));
  state = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(state.audio.platformMuted).toBe(false);
  expect(state.audio.effectiveMuted).toBe(false);
  expect(state.audio.masterGain).toBeGreaterThan(0);

  await page.evaluate(() => window.__COSMO_TEST__.spawnSupernovaPair());
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().supernovaCount)).toBe(1);
  expect(await page.evaluate(() => window.__CRAZY_GAMES_MOCK__.calls.filter((item) => item === 'happytime').length)).toBe(3);

  await tapGamePoint(page, canvas, 58, 54);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().paused)).toBe(true);
  expect(await page.evaluate(() => window.__CRAZY_GAMES_MOCK__.calls.filter((item) => item === 'gameplayStop').length)).toBe(1);
  await tapGamePoint(page, canvas, 360, 592);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().paused)).toBe(false);
  expect(await page.evaluate(() => window.__CRAZY_GAMES_MOCK__.calls.filter((item) => item === 'gameplayStart').length)).toBe(2);
  expect(pageErrors).toEqual([]);
});

test('Play Again requests a midgame ad only after Game Over and resumes even when the ad errors', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');
  await enterCrazyGamesGame(page, canvas);

  await page.evaluate(() => window.__COSMO_TEST__.spawnOverflowPlanet());
  await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(1500));
  await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(2500));
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().gameOver)).toBe(true);

  await tapGamePoint(page, canvas, 230, 810);
  await expect.poll(() => page.evaluate(() => window.__CRAZY_GAMES_MOCK__.ads.length)).toBe(1);
  expect(await page.evaluate(() => window.__CRAZY_GAMES_MOCK__.ads[0].type)).toBe('midgame');

  await page.evaluate(() => window.__CRAZY_GAMES_MOCK__.ads[0].callbacks.adStarted());
  let audio = await page.evaluate(() => window.__COSMO_TEST__.snapshot().audio);
  expect(audio.adPlaying).toBe(true);
  expect(audio.environmentPaused).toBe(true);

  await page.evaluate(() => window.__CRAZY_GAMES_MOCK__.ads[0].callbacks.adError({ code: 'unfilled' }));
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().gameOver)).toBe(false);
  const state = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  audio = state.audio;
  expect(audio.adPlaying).toBe(false);
  expect(state.crazyGames.gameplayActive).toBe(true);
  expect(pageErrors).toEqual([]);
});

test('a completed midgame ad resumes a clean new run', async ({ page }) => {
  const canvas = page.locator('canvas');
  await enterCrazyGamesGame(page, canvas);

  await page.evaluate(() => window.__COSMO_TEST__.spawnOverflowPlanet());
  await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(1500));
  await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(2500));
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().gameOver)).toBe(true);

  await tapGamePoint(page, canvas, 230, 810);
  await expect.poll(() => page.evaluate(() => window.__CRAZY_GAMES_MOCK__.ads.length)).toBe(1);
  await page.evaluate(() => window.__CRAZY_GAMES_MOCK__.ads[0].callbacks.adStarted());
  await page.evaluate(() => window.__CRAZY_GAMES_MOCK__.ads[0].callbacks.adFinished());

  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().gameOver)).toBe(false);
  const state = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(state.planetCount).toBe(0);
  expect(state.score).toBe(0);
  expect(state.audio.adPlaying).toBe(false);
  expect(state.crazyGames.gameplayActive).toBe(true);
});

test('rewarded revive removes the top two rows only after adFinished', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const canvas = page.locator('canvas');
  await enterCrazyGamesGame(page, canvas);

  await page.evaluate(() => window.__COSMO_TEST__.spawnReviveTestStack());
  await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(1500));
  await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(2500));
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().gameOver)).toBe(true);
  expect((await page.evaluate(() => window.__COSMO_TEST__.snapshot())).planetCount).toBe(7);

  await tapGamePoint(page, canvas, 360, 765);
  await expect.poll(() => page.evaluate(() => window.__CRAZY_GAMES_MOCK__.ads.length)).toBe(1);
  expect(await page.evaluate(() => window.__CRAZY_GAMES_MOCK__.ads[0].type)).toBe('rewarded');

  await page.evaluate(() => window.__CRAZY_GAMES_MOCK__.ads[0].callbacks.adStarted());
  expect((await page.evaluate(() => window.__COSMO_TEST__.snapshot())).audio.adPlaying).toBe(true);
  expect((await page.evaluate(() => window.__COSMO_TEST__.snapshot())).gameOver).toBe(true);

  await page.evaluate(() => window.__CRAZY_GAMES_MOCK__.ads[0].callbacks.adFinished());
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().gameOver)).toBe(false);
  const state = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(state.planetCount).toBe(1);
  expect(state.score).toBe(0);
  expect(state.reviveUsedThisRun).toBe(true);
  expect(state.reviveAttemptedThisRun).toBe(true);
  expect(state.audio.adPlaying).toBe(false);
  expect(state.crazyGames.gameplayActive).toBe(true);
  expect(pageErrors).toEqual([]);
});

test('a failed rewarded ad never grants revive or removes planets', async ({ page }) => {
  const canvas = page.locator('canvas');
  await enterCrazyGamesGame(page, canvas);

  await page.evaluate(() => window.__COSMO_TEST__.spawnReviveTestStack());
  await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(1500));
  await page.evaluate(() => window.__COSMO_TEST__.advanceDangerClock(2500));
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().gameOver)).toBe(true);

  await tapGamePoint(page, canvas, 360, 765);
  await expect.poll(() => page.evaluate(() => window.__CRAZY_GAMES_MOCK__.ads.length)).toBe(1);
  await page.evaluate(() => window.__CRAZY_GAMES_MOCK__.ads[0].callbacks.adError({ code: 'unfilled' }));

  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().rewardedAdPending)).toBe(false);
  const state = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(state.gameOver).toBe(true);
  expect(state.planetCount).toBe(7);
  expect(state.reviveAttemptedThisRun).toBe(true);
  expect(state.reviveUsedThisRun).toBe(false);
  expect(state.audio.adPlaying).toBe(false);
});
