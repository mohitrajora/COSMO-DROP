import { test, expect } from '@playwright/test';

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

test('new run is empty, mouse tap and drag drop real falling planets', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  const canvas = page.locator('canvas');
  await enterGame(page, canvas);

  const initial = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(initial.planetCount).toBe(0);
  expect(initial.score).toBe(0);

  // A simple tap in the drop area should create the first planet.
  const tap = await gamePoint(canvas, 360, 390);
  await page.mouse.click(tap.x, tap.y);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().planetCount)).toBe(1);

  // Confirm Matter gravity moves the new planet down, not just a static sprite.
  await page.waitForTimeout(250);
  const afterFall = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  expect(afterFall.firstPlanetY).toBeGreaterThan(330);

  // Wait for the configured drop cooldown, then drag to a different lane.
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

  // Keyboard controls must also spawn a planet.
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().dropping)).toBe(false);
  const beforeKeys = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Space');
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().keyDownCount)).toBeGreaterThan(beforeKeys.keyDownCount);
  const afterKeys = await page.evaluate(() => window.__COSMO_TEST__.snapshot());
  console.log('Keyboard diagnostic:', afterKeys);
  await expect.poll(() => page.evaluate(() => window.__COSMO_TEST__.snapshot().planetCount)).toBe(3);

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
