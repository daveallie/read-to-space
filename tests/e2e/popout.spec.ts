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
  // Books may still be swapping from instanced to detailed meshes; the click must pick the hovered one regardless.
  await cameraSettled(page);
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
  await page.mouse.click(centre.x, centre.y);
  await expect(card).toContainText(book!.title);
  await expect(page.locator('[data-label] > *').first()).toBeHidden();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'test-results/popout-click.png' });

  await page.getByTestId('stats-panel').getByRole('button', { name: 'All time' }).click();
  await expect(card).toBeHidden();

  expect(errors).toEqual([]);
});

test('the tooltip follows the camera under a still pointer', async ({ page }) => {
  await page.goto('/demo');
  await page.waitForFunction(() => window.__rts?.ready === true, undefined, { timeout: 30_000 });
  await cameraSettled(page);
  const books = sampleLibrary(todayLocal()).books;
  const centre = await page.evaluate(() => {
    const r = document.querySelector('canvas')!.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  const tooltip = page.getByTestId('book-tooltip');
  await page.mouse.move(centre.x, centre.y);
  await expect(tooltip).toBeVisible();
  const before = await tooltip.innerText();

  await page.evaluate(() => window.__rts?.flyToStack?.(-1));
  await cameraSettled(page);
  const under = await page.evaluate(({ x, y }) => window.__rts?.screenToBook?.(x, y) ?? null, centre);
  const book = books.find((b) => b.id === under);
  expect(book).toBeTruthy();
  expect(before).not.toContain(book!.title);
  await expect(tooltip).toContainText(book!.title);
});
