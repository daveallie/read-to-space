import { expect, test } from '@playwright/test';
import { cameraSettled } from './camera';

test('books in view near a stack are all textured after orbiting and settling', async ({ page }) => {
  // Detailed textures are built a few per frame within a time budget, which is slow on software GL.
  test.setTimeout(150_000);
  await page.goto('/demo');
  await page.waitForFunction(() => window.__rts?.ready === true, undefined, { timeout: 30_000 });

  await page.evaluate(() => window.__rts?.flyToStack?.(-2));
  await cameraSettled(page);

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

  // The detailed pool is 150 books on desktop; with closely spaced stacks more than that can be in view.
  const POOL = 150;
  await expect
    .poll(
      async () => {
        const s = await page.evaluate(() => window.__rts!.detailStatus!());
        return s.untextured === 0 && s.onScreenInstanced <= Math.max(0, s.onScreen - POOL);
      },
      { timeout: 90_000 },
    )
    .toBe(true);
  const status = await page.evaluate(() => window.__rts!.detailStatus!());
  await page.screenshot({ path: 'test-results/demo-orbit-detail.png' });

  expect(untextured.every((n) => n === 0)).toBe(true);
  // The view must actually take in more than one stack for this to test anything.
  expect(status.onScreen).toBeGreaterThan(60);
});
