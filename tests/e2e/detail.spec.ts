import { expect, test } from '@playwright/test';

test('books in view near a stack are all textured after orbiting and settling', async ({ page }) => {
  await page.goto('/demo');
  await page.waitForFunction(() => window.__rts?.ready === true, undefined, { timeout: 30_000 });

  await page.evaluate(() => window.__rts?.flyToStack?.(-2));
  await page.waitForTimeout(1800);

  const box = (await page.locator('canvas').first().boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  const untextured: number[] = [];
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(cx + i * 20, cy - i * 4);
    untextured.push(await page.evaluate(() => window.__rts!.detailStatus!().untextured));
  }
  await page.mouse.up();
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, 250);

  await expect
    .poll(() => page.evaluate(() => window.__rts!.detailStatus!()), { timeout: 8_000 })
    .toMatchObject({ onScreenInstanced: 0, untextured: 0 });
  const status = await page.evaluate(() => window.__rts!.detailStatus!());
  await page.screenshot({ path: 'test-results/demo-orbit-detail.png' });

  expect(untextured.every((n) => n === 0)).toBe(true);
  // The view must actually take in more than one stack for this to test anything.
  expect(status.onScreen).toBeGreaterThan(60);
});
