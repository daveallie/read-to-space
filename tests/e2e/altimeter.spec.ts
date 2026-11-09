import { expect, test } from '@playwright/test';

test('altimeter notches fly the camera to each checkpoint altitude', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/demo');
  await page.waitForFunction(() => window.__rts?.ready === true, undefined, { timeout: 30_000 });

  const altimeter = page.locator('[data-testid=altimeter]');
  await expect(altimeter).toBeVisible();
  await expect(altimeter.locator('[data-checkpoint]')).toHaveCount(20);

  const altitude = () => page.evaluate(() => window.__rts?.cameraAltitude ?? NaN);

  await altimeter.locator('[data-checkpoint=statue-of-liberty]').click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/altimeter-liberty.png' });

  await altimeter.locator('[data-checkpoint=eiffel-tower]').click();
  await page.waitForTimeout(1500);
  const eiffel = await altitude();
  expect(eiffel).toBeGreaterThan(100);
  expect(eiffel).toBeLessThan(1000);

  await altimeter.locator('[data-checkpoint=karman-line]').click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/altimeter-karman.png' });
  expect(await altitude()).toBeGreaterThan(50000);

  await altimeter.locator('[data-checkpoint=coffee-table]').click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/altimeter-coffee-table.png' });
  expect(await altitude()).toBeLessThan(10);

  expect(errors).toEqual([]);
});
