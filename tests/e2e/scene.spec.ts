import { expect, test } from '@playwright/test';

test('demo scene renders stacks without console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/demo');
  await page.waitForFunction(() => window.__rts?.ready === true, undefined, { timeout: 30_000 });

  await page.screenshot({ path: 'test-results/demo-years.png' });

  await expect(page.locator('[data-label=stack]')).toHaveText([3, 2, 1, 0].map((n) => String(new Date().getFullYear() - n)));
  await expect(page.locator('[data-label=checkpoint]').first()).toContainText('Coffee table');

  const hits = await page.evaluate(() => {
    const ids = new Set<string>();
    for (let x = 0; x < innerWidth; x += 4) {
      for (let y = 0; y < innerHeight; y += 16) {
        const id = window.__rts?.screenToBook?.(x, y);
        if (id) ids.add(id);
      }
    }
    return ids.size;
  });
  expect(hits).toBeGreaterThan(20);

  await page.evaluate(() => window.__rts?.flyToStack?.(-1));
  await page.waitForTimeout(1800);
  await page.screenshot({ path: 'test-results/demo-spines.png' });
  const centre = await page.evaluate(() => {
    const r = document.querySelector('canvas')!.getBoundingClientRect();
    return window.__rts?.screenToBook?.(r.left + r.width / 2, r.top + r.height / 2);
  });
  expect(centre).toBeTruthy();

  expect(errors).toEqual([]);
});
