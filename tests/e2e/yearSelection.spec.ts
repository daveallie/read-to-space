import { expect, test } from '@playwright/test';
import { cameraSettled } from './camera';

test('year selection: untick, Last 5 / All / Clear, and persistence', async ({ page }) => {
  test.slow();
  await page.goto('/demo');
  await page.waitForFunction(() => window.__rts?.ready === true, undefined, { timeout: 30_000 });

  const panel = page.getByTestId('stats-panel');
  await panel.getByRole('button', { name: 'Years', exact: true }).click();
  const total = await panel.getByRole('checkbox').count();
  const shown = Math.min(total, 5);
  const stackLabels = page.locator('[data-label=stack]');
  const sameDate = panel.getByText(/^By \d+ \w+ \d{4}/);
  await expect(stackLabels).toHaveCount(shown);

  const first = panel.getByRole('checkbox', { checked: true }).first();
  const name = (await first.getAttribute('aria-label'))!.replace('Compare ', '');
  await first.uncheck();
  await expect(stackLabels).toHaveCount(shown - 1);
  await expect(stackLabels.filter({ hasText: name })).toHaveCount(0);
  await expect(sameDate.filter({ hasText: `By ${new Date().getDate()} ` }).filter({ hasText: name })).toHaveCount(0);

  await page.reload();
  await page.waitForFunction(() => window.__rts?.ready === true, undefined, { timeout: 30_000 });
  await expect(panel.getByRole('checkbox', { name: `Compare ${name}` })).not.toBeChecked();
  await expect(stackLabels).toHaveCount(shown - 1);

  await panel.getByRole('button', { name: 'All', exact: true }).click();
  await expect(stackLabels).toHaveCount(total);
  await panel.getByRole('button', { name: 'Last 5', exact: true }).click();
  await expect(stackLabels).toHaveCount(shown);
  await panel.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(stackLabels).toHaveCount(0);
  await expect(page.getByText('Tick some years to compare').first()).toBeVisible();
  await expect(sameDate).toHaveCount(0);

  await panel.getByRole('button', { name: 'All', exact: true }).click();
  await panel.getByRole('button', { name: 'Years', exact: true }).click();
  await expect(stackLabels).toHaveCount(shown);
  await cameraSettled(page);
  await page.screenshot({ path: 'test-results/years-desktop.png' });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 780 } });

  test('year checkboxes work in the bottom sheet', async ({ page }) => {
    await page.goto('/demo');
    await page.waitForFunction(() => window.__rts?.ready === true, undefined, { timeout: 30_000 });
    await page.getByRole('button', { name: 'Show stats' }).click();
    const panel = page.getByTestId('stats-panel');
    await panel.getByRole('button', { name: 'Years', exact: true }).click();
    const stacks = page.locator('[data-label=stack]');
    const before = await stacks.count();
    await panel.getByRole('checkbox', { checked: true }).first().uncheck();
    await expect(stacks).toHaveCount(before - 1);
    await panel.getByRole('button', { name: 'Clear', exact: true }).scrollIntoViewIfNeeded();
    await cameraSettled(page);
    await page.screenshot({ path: 'test-results/years-phone.png' });
  });
});
