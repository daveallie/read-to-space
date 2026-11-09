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

  await expect(panel.getByText(/^By \d+ \w+ \d{4}/)).toHaveCount(3);
  await expect(panel.getByRole('button', { name: /^Show (all \d+ years|fewer)$/ })).toHaveCount(0);

  await page.waitForTimeout(2000);
  await page.screenshot({ path: 'test-results/panel.png' });
});

test('altimeter marker follows the selected period height', async ({ page }) => {
  await page.goto('/demo');
  await page.waitForFunction(() => window.__rts?.ready === true, undefined, { timeout: 30_000 });

  const panel = page.getByTestId('stats-panel');
  const marker = page.getByTestId('altimeter-you');
  const periodHeight = async () => (await panel.getByTestId('period-height').textContent())?.trim() ?? '';

  for (const tab of ['Years', 'All time']) {
    await panel.getByRole('button', { name: tab, exact: true }).click();
    const h = await periodHeight();
    await expect(marker).toHaveText(`Your stack ${h} ▸`);
  }

  await panel.getByRole('button', { name: 'Years', exact: true }).click();
  const years = panel.getByRole('button', { name: /^20\d\d/ });
  await years.first().click();
  const h = await periodHeight();
  await expect(marker).toHaveText(`Your stack ${h} ▸`);
});
