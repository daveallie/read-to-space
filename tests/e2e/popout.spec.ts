import { expect, test } from '@playwright/test';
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
