import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  // The production build loads the SDK from a static head script. Keep browser
  // tests deterministic and let each test install its own SDK mock when needed.
  await page.route('https://sdk.crazygames.com/crazygames-sdk-v3.js', (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }),
  );
});

async function gamePoint(canvas, x, y) {
  return canvas.evaluate((node, point) => {
    const rect = node.getBoundingClientRect();
    return {
      x: rect.left + (point.x / 720) * rect.width,
      y: rect.top + (point.y / 1280) * rect.height,
    };
  }, { x, y });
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

test('release layout fits the common CrazyGames iframe sizes and phone orientations', async ({ page }) => {
  test.setTimeout(45000);
  const pageErrors = [];
  const consoleProblems = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      consoleProblems.push(message.type() + ': ' + message.text());
    }
  });

  await page.goto('/?e2e=1');
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();

  const viewports = [
    { width: 1920, height: 1080 },
    { width: 1366, height: 768 },
    { width: 1216, height: 684 },
    { width: 1080, height: 607 },
    { width: 907, height: 510 },
    { width: 800, height: 450 },
    { width: 768, height: 1024 },
    { width: 393, height: 873 },
    { width: 390, height: 844 },
    { width: 320, height: 568 },
    { width: 844, height: 390 },
  ];

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(80);
    const bounds = await canvas.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return {
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
      };
    });

    expect(bounds.width, 'canvas width at ' + viewport.width + 'x' + viewport.height).toBeGreaterThan(0);
    expect(bounds.height, 'canvas height at ' + viewport.width + 'x' + viewport.height).toBeGreaterThan(0);
    expect(bounds.left).toBeGreaterThanOrEqual(-1);
    expect(bounds.top).toBeGreaterThanOrEqual(-1);
    expect(bounds.right).toBeLessThanOrEqual(viewport.width + 1);
    expect(bounds.bottom).toBeLessThanOrEqual(viewport.height + 1);
  }

  expect(pageErrors).toEqual([]);
  expect(consoleProblems).toEqual([]);
});

test('compact mobile touch works and page zoom/context gestures are suppressed', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 320, height: 568 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  await context.route('https://sdk.crazygames.com/crazygames-sdk-v3.js', (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }),
  );
  const page = await context.newPage();
  const pageErrors = [];
  const externalRequests = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin !== 'http://127.0.0.1:4173' && url.hostname !== 'sdk.crazygames.com') {
      externalRequests.push(url.href);
    }
  });

  const canvas = page.locator('canvas');
  await enterGame(page, canvas, true);

  const drop = await gamePoint(canvas, 360, 390);
  await page.touchscreen.tap(drop.x, drop.y);
  await expect.poll(
    () => page.evaluate(() => window.__COSMO_TEST__.snapshot().planetCount),
  ).toBe(1);

  const gestureResults = await page.evaluate(() => {
    const events = [
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
      new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 50 }),
      new Event('gesturestart', { bubbles: true, cancelable: true }),
    ];
    return events.map((event) => {
      window.dispatchEvent(event);
      return event.defaultPrevented;
    });
  });

  expect(gestureResults).toEqual([true, true, true]);
  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
  await context.close();
});

test('high-DPI mobile portrait and landscape stay responsive and touch-playable', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 393, height: 873 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });
  await context.route('https://sdk.crazygames.com/crazygames-sdk-v3.js', (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }),
  );
  const page = await context.newPage();
  const pageErrors = [];
  const consoleProblems = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      consoleProblems.push(message.type() + ': ' + message.text());
    }
  });
  const canvas = page.locator('canvas');
  await enterGame(page, canvas, true);
  const drop = await gamePoint(canvas, 360, 390);
  await page.touchscreen.tap(drop.x, drop.y);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().planetCount)).toBe(1);
  await page.setViewportSize({ width: 873, height: 393 });
  await page.waitForTimeout(120);
  const bounds = await canvas.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
  });
  expect(bounds.left).toBeGreaterThanOrEqual(-1);
  expect(bounds.top).toBeGreaterThanOrEqual(-1);
  expect(bounds.right).toBeLessThanOrEqual(874);
  expect(bounds.bottom).toBeLessThanOrEqual(394);
  expect(pageErrors).toEqual([]);
  expect(consoleProblems).toEqual([]);
  await context.close();
});
test('80-planet performance smoke keeps the game update loop alive without runtime errors', async ({ page }) => {
  // Compare an empty playfield with the maximum supported body count inside
  // the same browser process. This separates game workload from CI host
  // scheduling/render throttling.
  test.setTimeout(45000);

  const pageErrors = [];
  const consoleProblems = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      consoleProblems.push(message.type() + ': ' + message.text());
    }
  });

  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  const baselineBefore = await page.evaluate(() => {
    const before = window.__COSMO_TEST__.getUpdateTicks();
    window.__COSMO_TEST__.resetPerformanceProfile();
    return before;
  });
  await expect.poll(
    () => page.evaluate(() => window.__COSMO_TEST__.getUpdateTicks()),
    { timeout: 10000, intervals: [250, 500, 750] },
  ).toBeGreaterThan(baselineBefore + 10);
  const baseline = await page.evaluate(() => window.__COSMO_TEST__.snapshot());

  const fixture = await page.evaluate(() => window.__COSMO_TEST__.spawnStressPlanets(80));
  expect(fixture.spawned).toBe(80);
  expect(fixture.total).toBe(80);

  const stressBefore = await page.evaluate(() => {
    const before = window.__COSMO_TEST__.getUpdateTicks();
    window.__COSMO_TEST__.resetPerformanceProfile();
    return before;
  });
  await expect.poll(
    () => page.evaluate(() => window.__COSMO_TEST__.getUpdateTicks()),
    { timeout: 10000, intervals: [250, 500, 750] },
  ).toBeGreaterThan(stressBefore + 10);

  const after = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  console.log('COSMO_PERFORMANCE_COMPARISON ' + JSON.stringify({
    baseline: baseline.performanceProfile,
    baselineBodies: baseline.planetCount,
    stress: after.performanceProfile,
    stressBodies: after.planetCount,
  }));

  expect(after.updateTicks).toBeGreaterThan(stressBefore + 10);
  expect(after.planetCount).toBe(80);
  expect(after.physicsSolverIterations).toEqual({ position: 6, velocity: 4 });
  expect(baseline.performanceProfile.metrics.matterUpdate.samples).toBeGreaterThan(0);
  expect(after.performanceProfile.metrics.matterUpdate.samples).toBeGreaterThan(0);
  expect(after.performanceProfile.metrics.matterUpdate.averageMs).toBeLessThan(5);
  expect(after.performanceProfile.raf.frames).toBeGreaterThan(10);
  expect(pageErrors).toEqual([]);
  expect(consoleProblems).toEqual([]);
});
