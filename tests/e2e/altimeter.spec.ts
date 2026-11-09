import { expect, test, type Page } from '@playwright/test';

const altitude = (page: Page) => page.evaluate(() => window.__rts?.cameraAltitude ?? NaN);
const poll = (page: Page) => expect.poll(() => altitude(page), { timeout: 5_000 });

test('altimeter notches fly the camera to each checkpoint altitude and back to the stack', async ({ page }) => {
  test.setTimeout(90_000);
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
  const notch = (id: string) => altimeter.locator(`[data-checkpoint=${id}]`);
  const shot = async (name: string) => {
    await page.waitForTimeout(1300);
    await page.screenshot({ path: `test-results/altimeter-${name}.png` });
  };

  await notch('coffee-table').click();
  await shot('coffee-table');

  await notch('statue-of-liberty').click();
  await poll(page).toBeGreaterThan(60);
  await shot('liberty');

  await notch('eiffel-tower').click();
  await poll(page).toBeGreaterThan(100);
  await poll(page).toBeLessThan(1000);

  for (const id of ['empire-state-building', 'burj-khalifa', 'mount-everest']) {
    await notch(id).click();
    await shot(id);
  }

  await notch('karman-line').click();
  await poll(page).toBeGreaterThan(50000);
  await shot('karman');

  const pin = page.locator('[data-testid=stack-pin]').getByRole('button', { name: /Your stack/ });
  await expect(pin).toBeVisible();
  await expect(page.locator('[data-label=stack]').first()).toBeHidden();
  await pin.click();
  await poll(page).toBeLessThan(10);
  await expect(pin).toBeHidden();
  await expect(page.locator('[data-label=stack]').first()).toBeVisible();

  await notch('burj-khalifa').click();
  await poll(page).toBeGreaterThan(300);
  await page.locator('[data-testid=altimeter-you]').click();
  await poll(page).toBeLessThan(10);

  expect(errors).toEqual([]);
});
