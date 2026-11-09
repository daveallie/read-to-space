import { expect, test } from '@playwright/test';
import { cameraSettled } from './camera';
import { todayLocal } from '../../src/lib/domain/dates';
import { sampleLibrary } from '../../src/lib/demo/sampleLibrary';

test('popping a book shows its card; Esc and clicking the sky put it back', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/demo');
  await page.waitForFunction(() => window.__rts?.ready === true, undefined, { timeout: 30_000 });

  const last = sampleLibrary(todayLocal()).books.at(-1)!;
  const card = page.getByTestId('book-card');
  const pop = () => page.evaluate((id) => window.__rts?.popBook?.(id), last.id);

  await pop();
  await expect(card).toBeVisible();
  await expect(card).toContainText(last.title);
  await expect(card.getByRole('link', { name: /Open in Hardcover/ })).toHaveAttribute('href', /^https:\/\/hardcover\.app\/books\/./);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/popout.png' });

  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();

  await page.waitForTimeout(900);
  await pop();
  await expect(card).toBeVisible();
  const sky = await page.evaluate(() => {
    const r = document.querySelector('canvas')!.getBoundingClientRect();
    return { x: r.left + 24, y: r.top + 24 };
  });
  await page.mouse.click(sky.x, sky.y);
  await expect(card).toBeHidden();

  expect(errors).toEqual([]);
});

test('a real click pops a book; changing view puts it back', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/demo');
  await page.waitForFunction(() => window.__rts?.ready === true, undefined, { timeout: 30_000 });
  await page.evaluate(() => window.__rts?.flyToStack?.(-1));
  await cameraSettled(page);
  // Books swap between instanced and detailed meshes as they come near; click only once that has settled.
  await expect.poll(() => page.evaluate(() => window.__rts!.detailStatus!().onScreenInstanced), { timeout: 15_000 }).toBe(0);
  const centre = await page.evaluate(() => {
    const r = document.querySelector('canvas')!.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    return { x, y, id: window.__rts?.screenToBook?.(x, y) ?? null };
  });
  const book = sampleLibrary(todayLocal()).books.find((b) => b.id === centre.id);
  expect(book).toBeTruthy();

  await page.mouse.move(centre.x, centre.y);
  await expect(page.getByTestId('book-tooltip')).toContainText(book!.title);
  const card = page.getByTestId('book-card');
  // Under CPU load the click is occasionally resolved against a stale hit; a real click should still pop the hovered book.
  await expect(async () => {
    if (await card.isVisible()) {
      await page.keyboard.press('Escape');
      await expect(card).toBeHidden();
      await page.mouse.move(centre.x + 1, centre.y);
      await page.mouse.move(centre.x, centre.y);
    }
    await page.mouse.click(centre.x, centre.y);
    await expect(card).toContainText(book!.title, { timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.locator('[data-label] > *').first()).toBeHidden();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'test-results/popout-click.png' });

  await page.getByTestId('stats-panel').getByRole('button', { name: 'All time' }).click();
  await expect(card).toBeHidden();

  expect(errors).toEqual([]);
});
