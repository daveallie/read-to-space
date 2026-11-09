import { expect, test } from '@playwright/test';
import { todayLocal } from '../../src/lib/domain/dates';
import { sampleLibrary } from '../../src/lib/demo/sampleLibrary';

test('stats panel: periods, colour-by legend, same-date', async ({ page }) => {
  await page.goto('/demo');
  await page.waitForFunction(() => window.__rts?.ready === true, undefined, { timeout: 30_000 });

  const panel = page.getByTestId('stats-panel');
  await expect(panel.getByTestId('period-height')).toHaveText(/\d+(\.\d+)? (cm|m)/);

  const total = sampleLibrary(todayLocal()).books.length;
  await panel.getByRole('button', { name: 'Years' }).click();
  await panel.getByRole('button', { name: 'All time' }).click();
  await expect(panel.getByTestId('period-books')).toContainText(`${total} books`);

  await panel.getByRole('button', { name: 'Genre' }).click();
  await expect(panel.getByTestId('legend')).toBeVisible();
  expect(await panel.getByTestId('legend').locator('li').count()).toBeGreaterThanOrEqual(3);
  await panel.getByRole('button', { name: 'Cover' }).click();
  await expect(panel.getByTestId('legend')).toHaveCount(0);

  await panel.getByRole('button', { name: 'Years' }).click();
  const label = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  await expect(panel.getByText(new RegExp(`By ${label} \\d{4}`)).first()).toBeVisible();

  await page.waitForTimeout(2000);
  await page.screenshot({ path: 'test-results/panel.png' });
});
